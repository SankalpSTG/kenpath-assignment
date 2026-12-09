"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  LANG_COOKIE,
  OfficerLoginInput,
  OtpRequestInput,
  type OtpRequestResponse,
  OtpVerifyInput,
  SESSION_COOKIE,
  SignupInput,
  type SignupResponse,
} from "@kya/shared";
import { apiCall, sessionFromSetCookie } from "@/lib/api";
import { env } from "@/lib/env";
import type { ActionResult } from "@/lib/action-result";

const SESSION_MAX_AGE = 12 * 60 * 60;

async function storeSession(setCookie: string | null): Promise<boolean> {
  const token = sessionFromSetCookie(setCookie);
  if (!token) return false;
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().COOKIE_SECURE ? env().COOKIE_SECURE === "true" : process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
  return true;
}

export async function requestOtp(aadhaar: string): Promise<ActionResult<{ demoOtp: string | null; mobileMasked: string }>> {
  const parsed = OtpRequestInput.safeParse({ aadhaar });
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  const r = await apiCall<OtpRequestResponse>("POST", "/auth/farmer/otp", parsed.data);
  if (!r.ok) return { ok: false, status: r.status, messageKey: r.messageKey };
  return { ok: true, data: { demoOtp: r.data?.demoOtp ?? null, mobileMasked: r.data?.mobileMasked ?? "" } };
}

export async function verifyOtp(aadhaar: string, otp: string): Promise<ActionResult> {
  const parsed = OtpVerifyInput.safeParse({ aadhaar, otp });
  if (!parsed.success) return { ok: false, status: 400, messageKey: "auth.otpInvalid" };
  const r = await apiCall<null>("POST", "/auth/farmer/verify", parsed.data);
  if (!r.ok) return { ok: false, status: r.status, messageKey: r.messageKey };
  if (!(await storeSession(r.setCookie))) return { ok: false, status: 500, messageKey: "common.internal" };
  redirect("/farmer");
}

export async function officerLogin(loginId: string, password: string): Promise<ActionResult> {
  const parsed = OfficerLoginInput.safeParse({ loginId, password });
  if (!parsed.success) return { ok: false, status: 400, messageKey: "auth.invalid" };
  const r = await apiCall<null>("POST", "/auth/officer/login", parsed.data);
  if (!r.ok) return { ok: false, status: r.status, messageKey: r.messageKey };
  if (!(await storeSession(r.setCookie))) return { ok: false, status: 500, messageKey: "common.internal" };
  redirect("/officer");
}

export async function signup(input: SignupInput): Promise<ActionResult<SignupResponse>> {
  const parsed = SignupInput.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400, messageKey: "validation.invalid" };
  const r = await apiCall<SignupResponse>("POST", "/auth/farmer/signup", parsed.data);
  if (!r.ok) return { ok: false, status: r.status, messageKey: r.messageKey };
  return { ok: true, data: r.data };
}

export async function logout(): Promise<void> {
  await apiCall<null>("POST", "/auth/logout");
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}

export async function setLanguage(formData: FormData): Promise<void> {
  const lang = formData.get("lang") === "en" ? "en" : "mr";
  const store = await cookies();
  store.set(LANG_COOKIE, lang, { sameSite: "lax", maxAge: 365 * 24 * 60 * 60, path: "/" });
}
