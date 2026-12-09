import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  API_URL: z.string().url("API_URL must be the api base URL, e.g. http://localhost:4000/api"),
  DEMO_OTP: z.string().default(""),
  /** Cloud Run: audience (api service URL) for the ID token the web sends to the private api. Empty locally. */
  API_AUDIENCE: z.string().default(""),
  /** "false" only for plain-http local runs of the production build (docker compose). Default: Secure in production. */
  COOKIE_SECURE: z.enum(["true", "false", ""]).default(""),
});
export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

/** Validated environment. Called at boot from instrumentation.ts, so a missing value stops the server. */
export function env(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid web environment:\n${lines}`);
  }
  cached = { ...parsed.data, API_URL: parsed.data.API_URL.replace(/\/$/, "") };
  return cached;
}
