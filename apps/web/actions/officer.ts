"use server";

import { revalidatePath } from "next/cache";
import {
  ActionInput,
  AiRequestInput,
  InspectionInput,
  type AiKind,
  type AiSuggestionDto,
  type InspectionDto,
  type Status,
} from "@kya/shared";
import { apiCall, type ApiResult } from "@/lib/api";
import type { ActionResult } from "@/lib/action-result";

function toResult<T>(r: ApiResult<T>): ActionResult<T> {
  if (r.ok) return { ok: true, data: r.data };
  return { ok: false, status: r.status, messageKey: r.messageKey, details: r.details };
}

const enc = encodeURIComponent;

export async function requestAi(id: string, kind: AiKind, input: AiRequestInput): Promise<ActionResult<AiSuggestionDto>> {
  const parsed = AiRequestInput.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  return toResult(await apiCall<AiSuggestionDto>("POST", `/applications/${enc(id)}/ai/${enc(kind)}`, parsed.data, 150_000));
}

export async function saveInspection(id: string, input: InspectionInput): Promise<ActionResult<InspectionDto>> {
  const parsed = InspectionInput.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  return toResult(await apiCall<InspectionDto>("PUT", `/applications/${enc(id)}/inspection`, parsed.data));
}

export async function takeAction(id: string, input: ActionInput): Promise<ActionResult<{ status: Status; eventId: string }>> {
  const parsed = ActionInput.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  const r = toResult(await apiCall<{ status: Status; eventId: string }>("POST", `/applications/${enc(id)}/actions`, parsed.data));
  if (r.ok || r.messageKey === "workflow.stale") revalidatePath("/", "layout");
  return r;
}
