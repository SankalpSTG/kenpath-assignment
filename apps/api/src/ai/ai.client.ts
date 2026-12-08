import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ZodType } from "zod";
import { env } from "../common/env";

/** The one place the model id lives. Claude Sonnet 5.5 (PRD section 2). */
export const MODEL = "claude-sonnet-5-5";

const TIMEOUT_MS = 90_000;

export type ContentBlock = Anthropic.Beta.BetaContentBlockParam;

export interface AiCallResult<T> {
  ok: true;
  output: T;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  model: string;
}
export interface AiCallFailure {
  ok: false;
  errorKey: "ai.unavailable" | "ai.rateLimited" | "ai.refused";
  latencyMs: number;
  detail: string;
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, timeout: TIMEOUT_MS, maxRetries: 1 });
  return client;
}

export function fileBlock(mimeType: string, data: Buffer): ContentBlock {
  const b64 = data.toString("base64");
  if (mimeType === "application/pdf") return { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } };
  const media = mimeType === "image/png" ? "image/png" : "image/jpeg";
  return { type: "image", source: { type: "base64", media_type: media, data: b64 } };
}

/**
 * One structured-output call. Effort medium: enough to read and cross-check a few documents,
 * fast enough for an officer waiting on the panel. Server-side fallback on refusal is on; a final
 * refusal or an unparseable output is a failure the officer sees (they work the file manually).
 */
export async function callStructured<T>(system: string, content: ContentBlock[], schema: ZodType<T>): Promise<AiCallResult<T> | AiCallFailure> {
  const started = Date.now();
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: zodOutputFormat(schema) },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
    });
    const latencyMs = Date.now() - started;
    if (response.stop_reason === "refusal") return { ok: false, errorKey: "ai.refused", latencyMs, detail: "refusal" };
    const parsed = response.parsed_output as T | null | undefined;
    if (parsed === null || parsed === undefined) return { ok: false, errorKey: "ai.unavailable", latencyMs, detail: `no parsed output (stop_reason ${response.stop_reason})` };
    return { ok: true, output: parsed, latencyMs, inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens, model: response.model };
  } catch (err) {
    const latencyMs = Date.now() - started;
    if (err instanceof Anthropic.RateLimitError) return { ok: false, errorKey: "ai.rateLimited", latencyMs, detail: err.message };
    if (err instanceof Anthropic.APIError) return { ok: false, errorKey: "ai.unavailable", latencyMs, detail: `${err.status ?? ""} ${err.message}` };
    return { ok: false, errorKey: "ai.unavailable", latencyMs, detail: err instanceof Error ? err.message : String(err) };
  }
}
