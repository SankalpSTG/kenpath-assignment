"use client";

import { useEffect, useRef, useState } from "react";
import { useAtom, useSetAtom } from "jotai";
import { useLocale, useTranslations } from "next-intl";
import type {
  AiKind,
  AiSlot,
  AiSuggestionDto,
  Check,
  DocScrutinyResult,
  DocumentKind,
  ErrorKey,
  InspectionInvoiceResult,
  InspectionPart,
  PaymentResult,
} from "@kya/shared";
import { requestAi } from "@/actions/officer";
import { aiSuggestionAtom, newerSuggestion, viewerKindAtom } from "@/state/atoms";
import { buttonClass } from "./ui";
import { useErrorText } from "./useErrorText";

const ICON = { PASS: "✅", FAIL: "❌", UNCLEAR: "⚠️" } as const;

type Row = { code: string; result: "PASS" | "FAIL" | "UNCLEAR"; evidence: string; documentKind: Check["documentKind"] | null; byCode?: boolean };

export interface AiPanelProps {
  applicationId: string;
  kind: AiKind;
  part?: InspectionPart;
  slot: AiSlot;
  initial: AiSuggestionDto | null;
  /** Request on mount (cached server-side when inputs are unchanged). */
  autoRun: boolean;
  title?: string;
}

export function aiKey(applicationId: string, slot: AiSlot): string {
  return `${applicationId}:${slot}`;
}

export function AiPanel({ applicationId, kind, part, slot, initial, autoRun, title }: AiPanelProps) {
  const t = useTranslations("ai");
  const tc = useTranslations("check");
  const ts = useTranslations("suggested");
  const td = useTranslations("doc");
  const locale = useLocale();
  const errText = useErrorText();
  const [all, setAll] = useAtom(aiSuggestionAtom);
  const setViewer = useSetAtom(viewerKindAtom);
  const key = aiKey(applicationId, slot);
  const suggestion = newerSuggestion(all[key], initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const started = useRef(false);

  async function run(force: boolean) {
    setLoading(true);
    setError(null);
    try {
      const r = await requestAi(applicationId, kind, { force, part });
      if (r.ok) {
        setAll((m) => ({ ...m, [key]: r.data }));
        if (r.data.state === "FAILED") setError((r.data.errorKey as ErrorKey | null) ?? "ai.unavailable");
      } else setError(r.messageKey);
    } catch {
      setError("ai.unavailable");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initial) setAll((m) => (newerSuggestion(m[key], initial) === initial ? { ...m, [key]: initial } : m));
    if (autoRun && !started.current) {
      started.current = true;
      void run(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = suggestion && suggestion.state === "READY" && suggestion.output ? suggestion : null;
  const openDoc = (k: DocumentKind) => {
    setViewer((m) => ({ ...m, [applicationId]: k }));
    document.getElementById(`viewer-${applicationId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  let summary: string | null = null;
  let rows: Row[] = [];
  let suggested: string | null = null;
  let issues: string[] | null = null;
  let extracted: [string, string][] = [];
  if (ready && ready.output) {
    if (slot === "DOC_SCRUTINY") {
      const o = ready.output as DocScrutinyResult;
      summary = o.summaryMr;
      rows = o.checks.map((c) => ({ code: c.code, result: c.result, evidence: c.evidenceMr, documentKind: c.documentKind }));
      suggested = o.suggestedAction;
      extracted = [
        [`${td("QUOTATION")} · ${t("field.dealer")}`, o.quotation.dealerName],
        [`${td("QUOTATION")} · ${t("field.gstin")}`, o.quotation.dealerGstin],
        [`${td("QUOTATION")} · ${t("field.model")}`, `${o.quotation.maker} ${o.quotation.model}`],
        [`${td("QUOTATION")} · ${t("field.price")}`, o.quotation.priceInclGst ? `₹${o.quotation.priceInclGst.toLocaleString("en-IN")}` : "—"],
        [`${td("TEST_REPORT")} · ${t("field.institute")}`, o.testReport.institute],
        [`${td("TEST_REPORT")} · ${t("field.reportNo")}`, o.testReport.reportNumber],
        [`${td("TEST_REPORT")} · ${t("field.model")}`, `${o.testReport.maker} ${o.testReport.model}`],
        [`${td("TEST_REPORT")} · ${t("field.validUntil")}`, o.testReport.validUntil],
      ];
      if (o.tractorRc) {
        extracted.push([`${td("TRACTOR_RC")} · ${t("field.owner")}`, o.tractorRc.ownerName], [`${td("TRACTOR_RC")} · ${t("field.regNo")}`, o.tractorRc.registrationNo]);
      }
    } else if (slot === "INSPECTION_INVOICE") {
      const o = ready.output as InspectionInvoiceResult;
      summary = o.summaryMr;
      rows = [
        ...(ready.codeChecks ?? []).map((c) => ({
          code: c.code,
          result: c.result,
          evidence: locale === "en" ? c.evidenceEn : c.evidenceMr,
          documentKind: "INVOICE" as const,
          byCode: true,
        })),
        ...o.checks.map((c) => ({ code: c.code, result: c.result, evidence: c.evidenceMr, documentKind: c.documentKind })),
      ];
      suggested = o.suggestedAction;
      extracted = [
        [t("field.invoiceNo"), o.invoice.invoiceNumber],
        [t("field.invoiceDate"), o.invoice.invoiceDate],
        [t("field.dealer"), o.invoice.dealerName],
        [t("field.gstin"), o.invoice.dealerGstin],
        [t("field.model"), `${o.invoice.maker} ${o.invoice.model}`],
        [t("field.serial"), o.invoice.serialNumber],
        [t("field.amount"), o.invoice.amountInclGst ? `₹${o.invoice.amountInclGst.toLocaleString("en-IN")}` : "—"],
      ];
    } else if (slot === "PAYMENT") {
      const o = ready.output as PaymentResult;
      summary = o.summaryMr;
      issues = o.openIssuesMr;
      suggested = o.suggestedAction;
    }
  }
  // Failed checks first.
  const order = { FAIL: 0, UNCLEAR: 1, PASS: 2 } as const;
  rows.sort((a, b) => order[a.result] - order[b.result]);

  const failedState = !loading && (error || (suggestion && suggestion.state === "FAILED"));
  const loadingText = slot === "PAYMENT" ? t("summarising") : slot === "INSPECTION_INVOICE" ? t("readingInvoice") : t("reading");
  const time = ready ? new Intl.DateTimeFormat(locale === "en" ? "en-IN" : "mr-IN-u-nu-latn", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(ready.createdAt)) : null;

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-violet-200 bg-violet-50/60 px-4 py-4" aria-busy={loading}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-violet-900">
          {title ?? t("title")} <span className="text-xs font-normal text-violet-700">· Claude{time ? ` · ${time}` : ""}</span>
        </h2>
        <button type="button" disabled={loading} className={buttonClass("ghost", "min-h-9 px-2 text-violet-800")} onClick={() => void run(true)}>
          {ready || failedState ? t("rerun") : t("run")}
        </button>
      </div>

      {loading && !ready ? (
        <div className="flex flex-col gap-2" aria-live="polite">
          <p className="font-semibold text-violet-900">{loadingText}</p>
          <p className="text-xs text-violet-800">{t("readingHint")}</p>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-5 animate-pulse rounded bg-violet-100" />
          ))}
        </div>
      ) : null}
      {loading && ready ? <p className="text-xs text-violet-800" aria-live="polite">{loadingText}</p> : null}

      {failedState ? (
        <div role="alert" className="flex flex-col gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-semibold">{t("failed")}</span>
          {error && error !== "ai.unavailable" ? <span>{errText(error)}</span> : null}
        </div>
      ) : null}

      {!loading && !ready && !failedState ? <p className="text-sm text-violet-900">{t("notRun")}</p> : null}

      {ready ? (
        <>
          {summary ? (
            <p className="text-base">
              <span className="font-semibold">{t("summary")}:</span> {summary}
            </p>
          ) : null}
          {rows.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {rows.map((r, i) => (
                <li key={`${r.code}-${i}`} className="flex gap-2 rounded-lg bg-white px-2 py-2 text-sm">
                  <span aria-hidden>{ICON[r.result]}</span>
                  <span className="flex flex-1 flex-col">
                    <span className="font-semibold">
                      {tc.has(r.code) ? tc(r.code) : tc("OTHER")}
                      {r.byCode ? <span className="font-normal text-stone-500"> · {t("codeCheck")}</span> : null}
                    </span>
                    <span className="text-stone-700">{r.evidence}</span>
                    {r.documentKind && r.documentKind !== "APPLICATION" ? (
                      <button type="button" className="self-start text-xs font-semibold text-brand-700 underline cursor-pointer" onClick={() => openDoc(r.documentKind as DocumentKind)}>
                        {t("openDoc", { doc: td(r.documentKind) })}
                      </button>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {issues !== null ? (
            issues.length === 0 ? (
              <p className="text-sm font-semibold">{t("noOpenIssues")}</p>
            ) : (
              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold">{t("openIssues")}</p>
                <ul className="flex list-inside list-disc flex-col gap-1 text-sm">
                  {issues.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
            )
          ) : null}
          {suggested ? (
            <p className="rounded-lg bg-violet-100 px-3 py-2 font-semibold text-violet-900">{t("suggestedAction", { action: ts.has(suggested) ? ts(suggested) : suggested })}</p>
          ) : null}
          {extracted.length > 0 ? (
            <details className="text-sm">
              <summary className="font-semibold text-violet-900">{t("extracted")}</summary>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 py-2">
                {extracted.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-stone-600">{k}</dt>
                    <dd className="font-mono text-stone-900">{v || "—"}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : null}
          <p className="text-xs text-violet-800">{t("onlySuggests")}</p>
        </>
      ) : null}
    </section>
  );
}
