import { SESSION_COOKIE } from "@kya/shared";

/**
 * The api rejected the session (expired, or the user no longer exists, e.g. after a re-seed).
 * Clear the cookie here, then show the login page; proxy.ts would otherwise bounce a cookie that
 * still decodes as valid straight back to the home page.
 */
export function GET(): Response {
  // Relative Location: behind Docker or Cloud Run, req.url carries the server's bind address (0.0.0.0:8080).
  const headers = new Headers({ location: "/login?expired=1" });
  headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
  return new Response(null, { status: 303, headers });
}
