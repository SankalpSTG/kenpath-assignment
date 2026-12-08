"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { groupAadhaar, isValidAadhaar, type ErrorKey } from "@kya/shared";
import { officerLogin, requestOtp, verifyOtp } from "@/actions/auth";
import { buttonClass, ErrorText, Field, inputClass } from "./ui";
import { useErrorText } from "./useErrorText";

type Tab = "farmer" | "officer";

export function LoginForm({ demoOtp }: { demoOtp: string }) {
  const t = useTranslations("login");
  const errText = useErrorText();
  const [tab, setTab] = useState<Tab>("farmer");
  /** Aadhaar digits only; shown grouped "2345 6789 0123". */
  const [aadhaar, setAadhaar] = useState("");
  const [mobileMasked, setMobileMasked] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  /** The api returns the demo OTP when it runs in demo mode; the web setting is only a fallback. */
  const [apiDemoOtp, setApiDemoOtp] = useState<string | null>(null);
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, start] = useTransition();

  const aadhaarOk = isValidAadhaar(aadhaar);
  /** All 12 digits typed but the checksum fails: almost always a typo. */
  const aadhaarBad = aadhaar.length === 12 && !aadhaarOk;

  const tabCls = (active: boolean) =>
    `flex-1 min-h-11 rounded-lg px-3 py-2 text-base font-semibold cursor-pointer ${active ? "bg-white text-brand-800 shadow" : "text-stone-600 hover:text-stone-900"}`;

  const sendOtp = () =>
    start(async () => {
      setError(null);
      const r = await requestOtp(aadhaar);
      if (r.ok) {
        setOtpSent(true);
        setApiDemoOtp(r.data.demoOtp);
        setMobileMasked(r.data.mobileMasked);
      }
      else setError(r.messageKey);
    });

  const loginFarmer = () =>
    start(async () => {
      setError(null);
      const r = await verifyOtp(aadhaar, otp);
      if (r && !r.ok) setError(r.messageKey);
    });

  const loginOfficer = () =>
    start(async () => {
      setError(null);
      const r = await officerLogin(loginId, password);
      if (r && !r.ok) setError(r.messageKey);
    });

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex gap-1 rounded-xl bg-stone-100 px-1 py-1">
        <button role="tab" type="button" aria-selected={tab === "farmer"} className={tabCls(tab === "farmer")} onClick={() => { setTab("farmer"); setError(null); }}>
          {t("farmerTab")}
        </button>
        <button role="tab" type="button" aria-selected={tab === "officer"} className={tabCls(tab === "officer")} onClick={() => { setTab("officer"); setError(null); }}>
          {t("officerTab")}
        </button>
      </div>

      {tab === "farmer" ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (otpSent) loginFarmer();
            else sendOtp();
          }}
        >
          <Field label={t("aadhaar")} hint={aadhaarBad ? undefined : t("aadhaarHint")}>
            <input
              className={`${inputClass} font-mono tracking-wider`}
              inputMode="numeric"
              autoComplete="username"
              maxLength={14}
              placeholder="XXXX XXXX XXXX"
              value={groupAadhaar(aadhaar)}
              aria-invalid={aadhaarBad}
              onChange={(e) => {
                setAadhaar(e.target.value.replace(/\D/g, "").slice(0, 12));
                setOtpSent(false);
              }}
            />
          </Field>
          {aadhaarBad ? <ErrorText>{t("aadhaarInvalid")}</ErrorText> : null}
          <button type="button" className={buttonClass("secondary")} disabled={!aadhaarOk || pending} onClick={sendOtp}>
            {otpSent ? `${t("otpSentTo", { mobile: mobileMasked })} ✓` : t("sendOtp")}
          </button>
          <Field label={t("otp")}>
            <input
              className={`${inputClass} tracking-[0.4em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="______"
              value={otp}
              disabled={!otpSent}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </Field>
          {apiDemoOtp || demoOtp ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{t("demoOtp", { otp: apiDemoOtp || demoOtp })}</p> : null}
          {error ? <ErrorText>{errText(error)}</ErrorText> : null}
          <button type="submit" className={buttonClass("primary")} disabled={!otpSent || otp.length !== 6 || pending}>
            {t("login")}
          </button>
          <p className="text-center text-sm text-stone-600">
            {t("newFarmer")}{" "}
            <Link href="/signup" className="font-semibold text-brand-700 underline">
              {t("signup")}
            </Link>
          </p>
        </form>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            loginOfficer();
          }}
        >
          <Field label={t("loginId")}>
            <input className={inputClass} autoComplete="username" placeholder="officer.saswad" value={loginId} onChange={(e) => setLoginId(e.target.value.trim())} />
          </Field>
          <Field label={t("password")}>
            <input className={inputClass} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error ? <ErrorText>{errText(error)}</ErrorText> : null}
          <button type="submit" className={buttonClass("primary")} disabled={!loginId || !password || pending}>
            {t("login")}
          </button>
          <p className="text-center text-sm text-stone-600">{t("officerNote")}</p>
        </form>
      )}
    </div>
  );
}
