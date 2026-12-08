import "server-only";
import { env } from "../env";

/**
 * On Cloud Run the api is private (only the web's service account may invoke it). When
 * API_AUDIENCE is set, every call carries a Google ID token for that audience, fetched from the
 * metadata server and cached until shortly before it expires. Locally API_AUDIENCE is empty.
 */
let cached: { token: string; exp: number } | null = null;

export async function serviceAuthHeaders(): Promise<Record<string, string>> {
  const audience = env().API_AUDIENCE;
  if (!audience) return {};
  const now = Date.now();
  if (!cached || cached.exp - 5 * 60_000 < now) {
    const url = `http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=${encodeURIComponent(audience)}&format=full`;
    const res = await fetch(url, { headers: { "Metadata-Flavor": "Google" }, cache: "no-store" });
    if (!res.ok) throw new Error(`metadata identity token: ${res.status}`);
    const token = (await res.text()).trim();
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as { exp?: number };
    cached = { token, exp: (payload.exp ?? now / 1000 + 3000) * 1000 };
  }
  return { Authorization: `Bearer ${cached.token}` };
}
