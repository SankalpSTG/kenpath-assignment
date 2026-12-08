"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CATEGORIES, CATEGORY_LABELS, GENDERS, GENDER_LABELS, groupAadhaar, isValidAadhaar, VILLAGES, type Category, type ErrorKey, type Gender } from "@kya/shared";
import { signup } from "@/actions/auth";
import { ButtonLink, buttonClass, ErrorText, Field, inputClass } from "./ui";
import { useErrorText } from "./useErrorText";

interface ParcelRow {
  key: number;
  surveyNo: string;
  areaHa: string;
}

export function SignupForm() {
  const t = useTranslations("signup");
  const tc = useTranslations("common");
  const locale = useLocale() === "en" ? "en" : "mr";
  const errText = useErrorText();
  const [aadhaar, setAadhaar] = useState("");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [village, setVillage] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [category, setCategory] = useState<Category | "">("");
  const [smallMarginal, setSmallMarginal] = useState<"" | "yes" | "no">("");
  const [ownsTractor, setOwnsTractor] = useState<"" | "yes" | "no">("");
  const [parcels, setParcels] = useState<ParcelRow[]>([{ key: 1, surveyNo: "", areaHa: "" }]);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [registered, setRegistered] = useState(false);
  const [pending, start] = useTransition();

  const parcelsValid = parcels.every((p) => p.surveyNo.trim() && Number(p.areaHa) > 0);
  const aadhaarOk = isValidAadhaar(aadhaar);
  const aadhaarBad = aadhaar.length === 12 && !aadhaarOk;
  const valid =
    aadhaarOk &&
    name.trim().length >= 2 && /^[6-9][0-9]{9}$/.test(mobile) && village && gender && category && smallMarginal && ownsTractor && parcelsValid;

  const submit = () =>
    start(async () => {
      setError(null);
      if (!gender || !category) return;
      const r = await signup({
        aadhaar,
        name: name.trim(),
        mobile,
        village,
        gender,
        category,
        isSmallMarginal: smallMarginal === "yes",
        ownsTractor: ownsTractor === "yes",
        landParcels: parcels.map((p) => ({ surveyNo: p.surveyNo.trim(), areaHa: Number(p.areaHa) })),
      });
      if (r.ok) setRegistered(true);
      else setError(r.messageKey);
    });

  if (registered) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <span aria-hidden className="text-4xl">✅</span>
        <h2 className="text-xl font-bold">{t("successTitle")}</h2>
        <p className="text-stone-700">{t("loginWithAadhaar")}</p>
        <ButtonLink href="/login" className="w-full">
          {t("goLogin")}
        </ButtonLink>
      </div>
    );
  }

  const yesNo = (value: "" | "yes" | "no", set: (v: "" | "yes" | "no") => void) => (
    <select className={inputClass} value={value} onChange={(e) => set(e.target.value as "" | "yes" | "no")}>
      <option value="">{t("select")}</option>
      <option value="yes">{tc("yes")}</option>
      <option value="no">{tc("no")}</option>
    </select>
  );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) submit();
      }}
    >
      <Field label={t("aadhaar")} hint={aadhaarBad ? undefined : t("aadhaarHint")}>
        <input
          className={`${inputClass} font-mono tracking-wider`}
          inputMode="numeric"
          maxLength={14}
          placeholder="XXXX XXXX XXXX"
          value={groupAadhaar(aadhaar)}
          aria-invalid={aadhaarBad}
          onChange={(e) => setAadhaar(e.target.value.replace(/\D/g, "").slice(0, 12))}
        />
      </Field>
      {aadhaarBad ? <ErrorText>{t("aadhaarInvalid")}</ErrorText> : null}
      <Field label={t("name")}>
        <input className={inputClass} lang="en" autoComplete="name" placeholder="Sunita Pawar" value={name} onChange={(e) => setName(e.target.value.replace(/[^A-Za-z .'-]/g, ""))} />
      </Field>
      <Field label={t("mobile")}>
        <input className={inputClass} inputMode="numeric" autoComplete="tel" placeholder="98xxxxxxxx" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("village")}>
          <select className={inputClass} value={village} onChange={(e) => setVillage(e.target.value)}>
            <option value="">{t("select")}</option>
            {VILLAGES.map((v) => (
              <option key={v.code} value={v.code}>
                {v[locale]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("gender")}>
          <select className={inputClass} value={gender} onChange={(e) => setGender(e.target.value as Gender | "")}>
            <option value="">{t("select")}</option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {GENDER_LABELS[g][locale]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("category")}>
          <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value as Category | "")}>
            <option value="">{t("select")}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c][locale]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("smallMarginal")}>{yesNo(smallMarginal, setSmallMarginal)}</Field>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-stone-700">{t("land")}</legend>
        {parcels.map((p, i) => (
          <div key={p.key} className="flex items-end gap-2">
            <input
              aria-label={t("surveyNo")}
              className={inputClass}
              placeholder="112/2"
              value={p.surveyNo}
              onChange={(e) => setParcels((ps) => ps.map((x, j) => (j === i ? { ...x, surveyNo: e.target.value.replace(/[^0-9A-Za-z/\-. ]/g, "") } : x)))}
            />
            <input
              aria-label={t("area")}
              className={inputClass}
              inputMode="decimal"
              placeholder="0.80"
              value={p.areaHa}
              onChange={(e) => setParcels((ps) => ps.map((x, j) => (j === i ? { ...x, areaHa: e.target.value.replace(/[^0-9.]/g, "") } : x)))}
            />
            {parcels.length > 1 ? (
              <button type="button" className={buttonClass("ghost", "shrink-0")} onClick={() => setParcels((ps) => ps.filter((_, j) => j !== i))} aria-label={t("removeParcel")}>
                ✕
              </button>
            ) : null}
          </div>
        ))}
        {parcels.length < 10 ? (
          <button
            type="button"
            className={buttonClass("ghost", "self-start")}
            onClick={() => setParcels((ps) => [...ps, { key: Date.now(), surveyNo: "", areaHa: "" }])}
          >
            {t("addParcel")}
          </button>
        ) : null}
      </fieldset>

      <Field label={t("ownsTractor")}>{yesNo(ownsTractor, setOwnsTractor)}</Field>
      {error ? <ErrorText>{errText(error)}</ErrorText> : null}
      <button type="submit" className={buttonClass("primary")} disabled={!valid || pending}>
        {t("submit")}
      </button>
    </form>
  );
}
