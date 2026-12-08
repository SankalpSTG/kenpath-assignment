import { SESSION_COOKIE } from "@kya/shared";

/**
 * The api rejected the session (expired, or the user no longer exists, e.g. after a re-seed).
 * Clear the cookie here, then show the login page; proxy.ts would otherwise bounce a cookie that
 * still decodes as valid straight back to the home page.
 */
export function GET(req: Request): Response {
  const res = Response.redirect(new URL("/login?expired=1", req.url), 303);
  const headers = new Headers(res.headers);
  headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
  return new Response(null, { status: 303, headers });
}
