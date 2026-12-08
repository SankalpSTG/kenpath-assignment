"use server";

import { revalidatePath } from "next/cache";
import {
  CancelInput,
  CreateApplicationInput,
  SubmitInput,
  UploadSignInput,
  type DocumentUrlResponse,
  type Status,
  type UploadCompleteResponse,
  type UploadSignResponse,
} from "@kya/shared";
import { apiCall, type ApiResult } from "@/lib/api";
import type { ActionResult } from "@/lib/action-result";

function toResult<T>(r: ApiResult<T>): ActionResult<T> {
  if (r.ok) return { ok: true, data: r.data };
  return { ok: false, status: r.status, messageKey: r.messageKey, details: r.details };
}

const enc = encodeURIComponent;

export interface CreatedApplication {
  id: string;
  appNo: string;
  status: Status;
  waitlistPosition: number | null;
}

export async function createApplication(componentId: string): Promise<ActionResult<CreatedApplication>> {
  const parsed = CreateApplicationInput.safeParse({ componentId, declarationAccepted: true });
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  const r = toResult(await apiCall<CreatedApplication>("POST", "/applications", parsed.data));
  if (r.ok) revalidatePath("/farmer");
  return r;
}

export async function cancelApplication(id: string, expectedStatus: Status): Promise<ActionResult<{ status: Status }>> {
  const parsed = CancelInput.safeParse({ expectedStatus });
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  const r = toResult(await apiCall<{ status: Status }>("POST", `/applications/${enc(id)}/cancel`, parsed.data));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

export async function submitDocuments(id: string, expectedStatus: Status, noteMr: string): Promise<ActionResult<{ status: Status }>> {
  const parsed = SubmitInput.safeParse({ expectedStatus, noteMr: noteMr.trim() || undefined });
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  const r = toResult(await apiCall<{ status: Status }>("POST", `/applications/${enc(id)}/submit-documents`, parsed.data));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

export async function submitInvoice(id: string, expectedStatus: Status, noteMr: string): Promise<ActionResult<{ status: Status }>> {
  const parsed = SubmitInput.safeParse({ expectedStatus, noteMr: noteMr.trim() || undefined });
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  const r = toResult(await apiCall<{ status: Status }>("POST", `/applications/${enc(id)}/submit-invoice`, parsed.data));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

export async function signUpload(input: UploadSignInput): Promise<ActionResult<UploadSignResponse>> {
  const parsed = UploadSignInput.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  return toResult(await apiCall<UploadSignResponse>("POST", "/uploads/sign", parsed.data));
}

export async function completeUpload(documentId: string): Promise<ActionResult<UploadCompleteResponse>> {
  const r = toResult(await apiCall<UploadCompleteResponse>("POST", `/uploads/${enc(documentId)}/complete`));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

export async function documentUrl(documentId: string): Promise<ActionResult<DocumentUrlResponse>> {
  return toResult(await apiCall<DocumentUrlResponse>("GET", `/documents/${enc(documentId)}/url`));
}
