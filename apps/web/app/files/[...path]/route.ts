import { env } from "@/lib/env";
import { serviceAuthHeaders } from "@/lib/api/service-auth";
import { apiCall } from "@/lib/api/client";
import type { DocumentUrlResponse } from "@kya/shared";

/**
 * Local storage driver only: the api returns upload/view URLs as paths on the web origin
 * (/files/upload/<token>, /files/get/<token>); this proxies them to the api's local-files endpoints.
 * In deployment the browser talks to Cloud Storage directly via signed URLs.
 */
const FORWARD_HEADERS = ["content-type", "content-length", "x-goog-content-length-range"];

function target(path: string[]): string | null {
  if (path.length !== 2 || (path[0] !== "upload" && path[0] !== "get")) return null;
  if (!/^[A-Za-z0-9._~-]+$/.test(path[1])) return null;
  return `${env().API_URL}/local-files/${path[0]}/${path[1]}`;
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function PUT(req: Request, ctx: Ctx): Promise<Response> {
  const { path } = await ctx.params;
  const url = target(path);
  if (!url || path[0] !== "upload") return new Response("Not found", { status: 404 });
  const headers = new Headers();
  for (const h of FORWARD_HEADERS) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  for (const [k, v] of Object.entries(await serviceAuthHeaders())) headers.set(k, v);
  const init: RequestInit & { duplex: "half" } = { method: "PUT", headers, body: req.body, duplex: "half" };
  const res = await fetch(url, init);
  return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "text/plain" } });
}

export async function GET(req: Request, ctx: Ctx): Promise<Response> {
  const { path } = await ctx.params;
  // /files/doc/<documentId>: a stable link ("open in new tab") that asks the api for a fresh
  // short-lived URL on every click, so it never points at an expired signed URL.
  if (path.length === 2 && path[0] === "doc" && /^[A-Za-z0-9_-]+$/.test(path[1])) {
    const r = await apiCall<DocumentUrlResponse>("GET", `/documents/${path[1]}/url`);
    if (!r.ok) return new Response("Not found", { status: 404 });
    // Signed storage URLs are absolute; local-storage URLs are paths, kept relative (req.url has the bind address).
    return new Response(null, { status: 302, headers: { location: r.data.url } });
  }
  const url = target(path);
  if (!url || path[0] !== "get") return new Response("Not found", { status: 404 });
  const res = await fetch(url, { cache: "no-store", headers: await serviceAuthHeaders() });
  const headers = new Headers();
  for (const h of ["content-type", "content-length", "content-disposition"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  headers.set("cache-control", "private, max-age=300");
  return new Response(res.body, { status: res.status, headers });
}
