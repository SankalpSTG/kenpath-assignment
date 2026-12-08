import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "kya_session";

interface SessionClaims {
  role?: string;
  exp?: number;
}

/** Decode (not verify; the api verifies) the JWT payload to route by role. */
function decode(token: string): SessionClaims | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const parsed: unknown = JSON.parse(atob(b64));
    return parsed && typeof parsed === "object" ? (parsed as SessionClaims) : null;
  } catch {
    return null;
  }
}

export function proxy(req: NextRequest): NextResponse {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const claims = token ? decode(token) : null;
  const expired = !!claims?.exp && claims.exp * 1000 < Date.now();
  const signedIn = !!claims && !expired;

  const isAuthPage = pathname === "/login" || pathname === "/signup";


  const isFarmer = pathname === "/farmer" || pathname.startsWith("/farmer/");
  const isOfficer = pathname === "/officer" || pathname.startsWith("/officer/");

  if (!signedIn && (isFarmer || isOfficer || pathname === "/")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = expired ? "?expired=1" : "";
    const res = NextResponse.redirect(url);
    if (token) res.cookies.delete(SESSION_COOKIE);
    return res;
  }

  if (signedIn) {
    const home = claims.role === "OFFICER" ? "/officer" : "/farmer";
    if (pathname === "/" || isAuthPage) {
      const url = req.nextUrl.clone();
      url.pathname = home;
      url.search = "";
      return NextResponse.redirect(url);
    }
    // Wrong-role paths render the full 404 page (never 403).
    if ((isFarmer && claims.role !== "FARMER") || (isOfficer && claims.role !== "OFFICER")) {
      const url = req.nextUrl.clone();
      url.pathname = "/_not-found-role";
      return NextResponse.rewrite(url);
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/signup", "/farmer/:path*", "/officer/:path*"],
};
