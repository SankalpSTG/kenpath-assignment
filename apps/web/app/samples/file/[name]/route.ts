import { env } from "@/lib/env";
import { serviceAuthHeaders } from "@/lib/api/service-auth";

/** Proxies the api's public sample documents (fixed names only). */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }): Promise<Response> {
  const { name } = await ctx.params;
  if (!/^[a-z0-9-]+\.png$/.test(name)) return new Response("Not found", { status: 404 });
  const res = await fetch(`${env().API_URL}/samples/${name}`, { cache: "no-store", headers: await serviceAuthHeaders() });
  if (!res.ok) return new Response("Not found", { status: 404 });
  return new Response(res.body, {
    status: 200,
    headers: { "content-type": "image/png", "content-disposition": `inline; filename="${name}"`, "cache-control": "public, max-age=3600" },
  });
}
