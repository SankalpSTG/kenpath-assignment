import { CanActivate, createParamDecorator, ExecutionContext, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { SESSION_COOKIE, type Role } from "@kya/shared";
import type { Request } from "express";
import { jwtVerify, SignJWT } from "jose";
import { env } from "./env";
import { AppError } from "./errors";

export interface SessionUser {
  sub: string;
  role: Role;
}

export const SESSION_TTL_SECONDS = 12 * 60 * 60;

const key = (): Uint8Array => new TextEncoder().encode(env().JWT_SECRET);

export async function signSession(user: SessionUser): Promise<string> {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key());
}

export async function verifySession(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    const role = payload["role"];
    if (typeof payload.sub !== "string" || (role !== "FARMER" && role !== "OFFICER")) return null;
    return { sub: payload.sub, role };
  } catch {
    return null;
  }
}

export const IS_PUBLIC = "isPublic";
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC, true);
export const ROLES = "roles";
/** Restricts a route to roles. Any other role gets 404 (not 403), per Dev doc A4. */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator => SetMetadata(ROLES, roles);

type AuthedRequest = Request & { user?: SessionUser };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const cookies = req.cookies as Record<string, string> | undefined;
    const token = cookies?.[SESSION_COOKIE];
    const user = token ? await verifySession(token) : null;
    if (!user) throw new AppError(401, token ? "auth.sessionExpired" : "auth.required");
    req.user = user;
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(user.role)) throw new AppError(404, "common.notFound");
    return true;
  }
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): SessionUser => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  if (!req.user) throw new AppError(401, "auth.required");
  return req.user;
});
