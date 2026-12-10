import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@kya/shared";
import { env } from "@/lib/env";
import { serviceAuthHeaders } from "@/lib/api/service-auth";

/** Proxies the logged-in farmer's own sample documents (made out to their name). Fixed names only. */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }): Promise<Response> {
  const { name } = await ctx.params;
  if (!/^my-[a-z0-9-]+\.png$/.test(name)) return new Response("Not found", { status: 404 });
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return new Response("Not found", { status: 404 });
  const res = await fetch(`${env().API_URL}/samples/mine/${name}`, {
    cache: "no-store",
    headers: { Cookie: `${SESSION_COOKIE}=${token}`, ...(await serviceAuthHeaders()) },
  });
  if (!res.ok) return new Response("Not found", { status: 404 });
  return new Response(res.body, {
    status: 200,
    headers: { "content-type": "image/png", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" },
  });
}
