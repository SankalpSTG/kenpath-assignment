import type { ErrorKey } from "@kya/shared";

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; status: number; messageKey: ErrorKey; details?: Record<string, unknown> };
