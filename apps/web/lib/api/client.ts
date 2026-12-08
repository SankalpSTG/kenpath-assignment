import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ERROR_KEYS, SESSION_COOKIE, type ErrorKey } from "@kya/shared";
import { env } from "../env";
import { serviceAuthHeaders } from "./service-auth";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly messageKey: ErrorKey,
    public readonly details?: Record<string, unknown>,
  ) {
    super(`api ${status} ${code} ${messageKey}`);
  }
}

export interface ApiOk<T> {
  ok: true;
  status: number;
  data: T;
  setCookie: string | null;
}
export interface ApiFail {
  ok: false;
  status: number;
  code: string;
  messageKey: ErrorKey;
  details?: Record<string, unknown>;
}
export type ApiResult<T> = ApiOk<T> | ApiFail;

function isErrorKey(v: unknown): v is ErrorKey {
  return typeof v === "string" && (ERROR_KEYS as readonly string[]).includes(v);
}

interface ErrorEnvelope {
  error?: { code?: unknown; messageKey?: unknown; details?: unknown };
}

function fallbackKey(status: number): ErrorKey {
  if (status === 401) return "auth.required";
  if (status === 404) return "common.notFound";
  if (status === 400 || status === 422) return "validation.invalid";
  return "common.internal";
}

/** Low-level call to the api. Forwards the session cookie. Never throws for HTTP errors. */
export async function apiCall<T>(method: HttpMethod, path: string, body?: unknown, timeoutMs = 120_000): Promise<ApiResult<T>> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Cookie = `${SESSION_COOKIE}=${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    Object.assign(headers, await serviceAuthHeaders());
    res = await fetch(`${env().API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false, status: 503, code: "UNAVAILABLE", messageKey: "common.internal" };
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const env_ = (json ?? {}) as ErrorEnvelope;
    const key = isErrorKey(env_.error?.messageKey) ? env_.error.messageKey : fallbackKey(res.status);
    const code = typeof env_.error?.code === "string" ? env_.error.code : String(res.status);
    const details =
      env_.error?.details && typeof env_.error.details === "object" ? (env_.error.details as Record<string, unknown>) : undefined;
    return { ok: false, status: res.status, code, messageKey: key, details };
  }
  return { ok: true, status: res.status, data: json as T, setCookie: res.headers.get("set-cookie") };
}

/** For server-component page loads: 404 → not-found page, 401 → login, other errors throw. */
export async function apiLoad<T>(path: string): Promise<T> {
  const r = await apiCall<T>("GET", path);
  if (r.ok) return r.data;
  if (r.status === 404) notFound();
  if (r.status === 401) redirect("/session-expired");
  throw new ApiError(r.status, r.code, r.messageKey, r.details);
}

/** Extract the session token value from an api Set-Cookie header. */
export function sessionFromSetCookie(setCookie: string | null): string | null {
  if (!setCookie) return null;
  const m = new RegExp(`(?:^|[,;\\s])${SESSION_COOKIE}=([^;,\\s]+)`).exec(setCookie);
  return m ? m[1] : null;
}
