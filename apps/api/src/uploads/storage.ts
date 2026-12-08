import { Storage } from "@google-cloud/storage";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { UPLOAD_MAX_BYTES } from "@kya/shared";
import { env } from "../common/env";

export interface SignedPut {
  url: string;
  headers: Record<string, string>;
}
export interface SignedGet {
  url: string;
  expiresAt: Date;
}
export interface ObjectMeta {
  size: number;
  contentType: string;
}

/** Storage for uploaded documents. Two implementations chosen by STORAGE_DRIVER (Dev doc B3). */
export interface StorageDriver {
  signPut(path: string, mimeType: string): Promise<SignedPut>;
  signGet(path: string, mimeType: string, fileName: string): Promise<SignedGet>;
  stat(path: string): Promise<ObjectMeta | null>;
  read(path: string): Promise<Buffer>;
  write(path: string, data: Buffer, mimeType: string): Promise<void>;
  remove(path: string): Promise<void>;
}

const PUT_TTL_MS = 10 * 60 * 1000;
const GET_TTL_MS = 5 * 60 * 1000;
const LENGTH_RANGE = `0,${UPLOAD_MAX_BYTES}`;

export class GcsStorage implements StorageDriver {
  private readonly storage = new Storage();
  constructor(private readonly bucketName: string) {}
  private file(path: string) {
    return this.storage.bucket(this.bucketName).file(path);
  }

  async signPut(path: string, mimeType: string): Promise<SignedPut> {
    // V4 signed URL bound to the exact Content-Type and a length range, so GCS itself refuses other types or bigger files.
    // On Cloud Run there is no key file: the library signs through IAM signBlob (needs serviceAccountTokenCreator on itself).
    const [url] = await this.file(path).getSignedUrl({
      version: "v4",
      action: "write",
      expires: Date.now() + PUT_TTL_MS,
      contentType: mimeType,
      extensionHeaders: { "x-goog-content-length-range": LENGTH_RANGE },
    });
    return { url, headers: { "Content-Type": mimeType, "x-goog-content-length-range": LENGTH_RANGE } };
  }

  async signGet(path: string, _mimeType: string, fileName: string): Promise<SignedGet> {
    const expires = Date.now() + GET_TTL_MS;
    const [url] = await this.file(path).getSignedUrl({
      version: "v4",
      action: "read",
      expires,
      responseDisposition: `inline; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
    });
    return { url, expiresAt: new Date(expires) };
  }

  async stat(path: string): Promise<ObjectMeta | null> {
    try {
      const [meta] = await this.file(path).getMetadata();
      return { size: Number(meta.size ?? 0), contentType: String(meta.contentType ?? "") };
    } catch {
      return null;
    }
  }

  async read(path: string): Promise<Buffer> {
    const [buf] = await this.file(path).download();
    return buf;
  }

  async write(path: string, data: Buffer, mimeType: string): Promise<void> {
    await this.file(path).save(data, { contentType: mimeType, resumable: false });
  }

  async remove(path: string): Promise<void> {
    await this.file(path).delete({ ignoreNotFound: true });
  }
}

interface LocalToken {
  op: "put" | "get";
  path: string;
  mime: string;
  exp: number;
}

/**
 * Local development driver: files under LOCAL_STORAGE_DIR, uploaded and read through
 * HMAC-signed tokens. URLs are paths on the web origin (/files/...), which the web proxies to
 * the api's /local-files endpoints, so the browser still talks only to the web.
 */
export class LocalStorage implements StorageDriver {
  private readonly root: string;
  constructor(dir: string) {
    this.root = resolve(dir);
  }

  private abs(path: string): string {
    const p = resolve(join(this.root, path));
    if (!p.startsWith(this.root)) throw new Error("path escapes storage root");
    return p;
  }

  private sign(t: LocalToken): string {
    const body = Buffer.from(JSON.stringify(t)).toString("base64url");
    const mac = createHmac("sha256", env().JWT_SECRET).update(body).digest("base64url");
    return `${body}.${mac}`;
  }

  verify(token: string, op: "put" | "get"): LocalToken | null {
    const [body, mac] = token.split(".");
    if (!body || !mac) return null;
    const expected = createHmac("sha256", env().JWT_SECRET).update(body).digest();
    const got = Buffer.from(mac, "base64url");
    if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
    const t = JSON.parse(Buffer.from(body, "base64url").toString()) as LocalToken;
    if (t.op !== op || t.exp < Date.now()) return null;
    return t;
  }

  async signPut(path: string, mimeType: string): Promise<SignedPut> {
    const token = this.sign({ op: "put", path, mime: mimeType, exp: Date.now() + PUT_TTL_MS });
    return { url: `/files/upload/${token}`, headers: { "Content-Type": mimeType, "x-goog-content-length-range": LENGTH_RANGE } };
  }

  async signGet(path: string, mimeType: string): Promise<SignedGet> {
    const exp = Date.now() + GET_TTL_MS;
    return { url: `/files/get/${this.sign({ op: "get", path, mime: mimeType, exp })}`, expiresAt: new Date(exp) };
  }

  async stat(path: string): Promise<ObjectMeta | null> {
    try {
      const s = await stat(this.abs(path));
      const ct = await readFile(`${this.abs(path)}.type`, "utf8").catch(() => "");
      return { size: s.size, contentType: ct };
    } catch {
      return null;
    }
  }

  read(path: string): Promise<Buffer> {
    return readFile(this.abs(path));
  }

  async write(path: string, data: Buffer, mimeType: string): Promise<void> {
    const p = this.abs(path);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, data);
    await writeFile(`${p}.type`, mimeType);
  }

  async remove(path: string): Promise<void> {
    await rm(this.abs(path), { force: true });
    await rm(`${this.abs(path)}.type`, { force: true });
  }
}

export const STORAGE = Symbol("STORAGE");

export function createStorage(): StorageDriver {
  const e = env();
  if (e.STORAGE_DRIVER === "gcs") return new GcsStorage(e.GCS_BUCKET ?? "");
  return new LocalStorage(e.LOCAL_STORAGE_DIR ?? "./.local-storage");
}
