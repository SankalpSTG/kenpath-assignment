import { existsSync } from "node:fs";
import { z } from "zod";

// Local development: load apps/api/.env when present. Deployed services get real env vars.
if (existsSync(".env")) process.loadEnvFile(".env");

const EnvSchema = z
  .object({
    NODE_ENV: z.string().default("development"),
    PORT: z.coerce.number().int().positive().default(8080),
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32),
    /** Key for the Aadhaar lookup hash. Separate from JWT_SECRET so session keys can rotate without breaking logins. */
    AADHAAR_HASH_KEY: z.string().min(32),
    ANTHROPIC_API_KEY: z.string().min(1),
    STORAGE_DRIVER: z.enum(["gcs", "local"]),
    GCS_BUCKET: z.string().optional(),
    LOCAL_STORAGE_DIR: z.string().optional(),
    DEMO_OTP: z.string().regex(/^[0-9]{6}$/),
    WEB_ORIGIN: z.string().url(),
    SCHEDULER_SA_EMAIL: z.string().min(1),
    SCHEDULER_AUDIENCE: z.string().min(1),
    STEP_TARGET_DAYS: z
      .string()
      .transform((s, ctx) => {
        try {
          return JSON.parse(s) as unknown;
        } catch {
          ctx.addIssue({ code: "custom", message: "STEP_TARGET_DAYS must be JSON" });
          return z.NEVER;
        }
      })
      .pipe(
        z.object({
          DOCUMENT_SCRUTINY: z.number().int().positive(),
          SPOT_INSPECTION: z.number().int().positive(),
          PAYMENT_RECOMMENDATION: z.number().int().positive(),
        }),
      ),
  })
  .superRefine((e, ctx) => {
    if (e.STORAGE_DRIVER === "gcs" && !e.GCS_BUCKET) ctx.addIssue({ code: "custom", path: ["GCS_BUCKET"], message: "required when STORAGE_DRIVER=gcs" });
    if (e.STORAGE_DRIVER === "local" && !e.LOCAL_STORAGE_DIR)
      ctx.addIssue({ code: "custom", path: ["LOCAL_STORAGE_DIR"], message: "required when STORAGE_DRIVER=local" });
  });

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

/** Every variable is required and validated at boot; a missing value stops the process with a clear message. */
export function env(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`);
    console.error(`Invalid configuration:\n${lines.join("\n")}`);
    process.exit(1);
  }
  cached = parsed.data;
  return cached;
}
