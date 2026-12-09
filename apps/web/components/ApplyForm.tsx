"use client";

import { useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { APPLICATION_FEE_PAISE, GENERAL_RATE_PERCENT, isPriorityGroup, PRIORITY_RATE_PERCENT, type ComponentDto, type ErrorKey, type FarmerProfileDto } from "@kya/shared";
import { createApplication, type CreatedApplication } from "@/actions/applications";
import { ButtonLink, buttonClass, Card, ErrorText, Field, inputClass } from "./ui";
import { useErrorText } from "./useErrorText";

const NA = "__NA__";
const LEVELS = ["main", "item", "wheelDrive", "hp", "type", "name"] as const;
type Level = (typeof LEVELS)[number];

function keyOf(c: ComponentDto, level: Level): string {
  switch (level) {
    case "main":
      return c.mainEn;
    case "item":
      return c.itemEn;
    case "wheelDrive":
      return c.wheelDrive ?? NA;
    case "hp":
      return c.hpRange ?? NA;
    case "type":
      return c.typeEn;
    case "name":
      return c.id;
  }
}

function labelOf(c: ComponentDto, level: Level, mr: boolean): string {
  switch (level) {
    case "main":
      return mr ? c.mainMr : c.mainEn;
    case "item":
      return mr ? c.itemMr : c.itemEn;
    case "wheelDrive":
      return c.wheelDrive ?? "";
    case "hp":
      return c.hpRange ?? "";
    case "type":
      return mr ? c.typeMr : c.typeEn;
    case "name":
      return mr ? c.nameMr : c.nameEn;
  }
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function ApplyForm({ components, profile }: { components: ComponentDto[]; profile: FarmerProfileDto }) {
  const t = useTranslations("apply");
  const mr = useLocale() !== "en";
  const errText = useErrorText();
  const [sel, setSel] = useState<Partial<Record<Level, string>>>({});
  const [declared, setDeclared] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [created, setCreated] = useState<CreatedApplication | null>(null);
  const [pending, start] = useTransition();

  const levels = useMemo(() => {
    const out: { level: Level; options: { key: string; label: string; disabled: boolean }[]; value: string; na: boolean }[] = [];
    let candidates = components;
    for (const level of LEVELS) {
      const seen = new Map<string, { key: string; label: string; disabled: boolean }>();
      for (const c of candidates) {
        const k = keyOf(c, level);
        const blocked = c.tractorDrawn && !profile.ownsTractor;
        const prev = seen.get(k);
        if (prev) prev.disabled = prev.disabled && blocked;
        else seen.set(k, { key: k, label: labelOf(c, level, mr), disabled: blocked });
      }
      const options = [...seen.values()];
      const na = options.length === 1 && options[0].key === NA;
      const single = options.length === 1 && !options[0].disabled ? options[0].key : "";
      const value = na ? NA : sel[level] ?? single;
      out.push({ level, options, value, na });
      if (!value) break;
      candidates = candidates.filter((c) => keyOf(c, level) === value);
    }
    return out;
  }, [components, sel, mr, profile.ownsTractor]);

  const last = levels[levels.length - 1];
  const chosen = last && last.level === "name" && last.value ? components.find((c) => c.id === last.value) ?? null : null;
  const priority = isPriorityGroup(profile);

  const choose = (level: Level, value: string) => {
    const idx = LEVELS.indexOf(level);
    const next: Partial<Record<Level, string>> = {};
    for (const l of LEVELS.slice(0, idx)) if (sel[l]) next[l] = sel[l];
    if (value) next[level] = value;
    setSel(next);
  };

  const labels: Record<Level, string> = {
    main: t("main"),
    item: t("item"),
    wheelDrive: t("wheelDrive"),
    hp: t("hp"),
    type: t("type"),
    name: t("name"),
  };

  const submit = () =>
    start(async () => {
      if (!chosen) return;
      setError(null);
      const r = await createApplication(chosen.id);
      if (r.ok) setCreated(r.data);
      else setError(r.messageKey);
    });

  if (created) {
    const selected = created.status !== "WAITLISTED";
    return (
      <Card tone={selected ? "green" : "grey"}>
        <h2 className="text-xl font-bold">{t("submitted")}</h2>
        <div className="flex flex-col gap-1 rounded-lg border border-stone-200 bg-white px-3 py-2">
          <p className="font-mono text-lg font-bold">{t("appNo", { no: created.appNo })}</p>
          <p className="text-sm text-stone-600">{t("tellOfficer")}</p>
        </div>
        {selected ? (
          <>
            <p className="text-lg font-semibold text-brand-800">{t("selected")}</p>
            <p>{t("nextStep")}</p>
            <ButtonLink href={`/farmer/applications/${created.id}`}>{t("uploadNow")}</ButtonLink>
          </>
        ) : (
          <>
            <p className="text-lg font-semibold">{t("waitlisted", { pos: created.waitlistPosition ?? "—" })}</p>
            <p>{t("waitlistedBody")}</p>
            <ButtonLink href="/farmer" variant="secondary">{t("home")}</ButtonLink>
          </>
        )}
      </Card>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {levels.map(({ level, options, value, na }) => (
        <Field key={level} label={labels[level]}>
          <select className={inputClass} value={value} disabled={na} onChange={(e) => choose(level, e.target.value)}>
            {na ? <option value={NA}>{t("notApplicable")}</option> : <option value="">{t("select")}</option>}
            {!na &&
              options.map((o) => (
                <option key={o.key} value={o.key} disabled={o.disabled}>
                  {o.disabled ? `${o.label} (${t("tractorNeeded")})` : o.label}
                </option>
              ))}
          </select>
        </Field>
      ))}

      {chosen ? (
        <div className="flex flex-col gap-1 rounded-lg border border-brand-200 bg-brand-50 px-3 py-3">
          <p className="font-semibold text-brand-800">
            {t("indicative", { rate: priority ? PRIORITY_RATE_PERCENT : GENERAL_RATE_PERCENT, ceiling: rupees(priority ? chosen.ceilingPriority : chosen.ceilingGeneral) })}
          </p>
          <p className="text-sm text-stone-600">
            {t("indicativeGroup", {
              group: priority ? t("priority") : t("general"),
              rate: priority ? PRIORITY_RATE_PERCENT : GENERAL_RATE_PERCENT,
              ceiling: rupees(priority ? chosen.ceilingPriority : chosen.ceilingGeneral),
            })}
          </p>
          {chosen.testedModels.length > 0 ? (
            <p className="text-sm text-stone-600">
              {t("testedModels")}: {chosen.testedModels.map((m) => `${m.maker} ${m.model}`).join(", ")}
            </p>
          ) : null}
        </div>
      ) : null}

      <label className="flex min-h-11 items-start gap-3 rounded-lg border border-stone-200 bg-white px-3 py-3">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-600" checked={declared} onChange={(e) => setDeclared(e.target.checked)} />
        <span>{t("declaration")}</span>
      </label>
      <p className="text-xs text-stone-500">{t("feeNote")}</p>
      {error ? <ErrorText>{errText(error)}</ErrorText> : null}
      <button type="submit" className={buttonClass("primary")} disabled={!chosen || !declared || pending}>
        {t("submit", { fee: `₹${(APPLICATION_FEE_PAISE / 100).toFixed(2)}` })}
      </button>
    </form>
  );
}
