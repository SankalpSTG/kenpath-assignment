"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslations } from "next-intl";
import {
  CHECKLIST_KEYS,
  INSPECTION_PHOTOS_MAX,
  type Action,
  type AiSuggestionDto,
  type DocumentDto,
  type ErrorKey,
  type InspectionChecklist,
  type InspectionDto,
  type InspectionInput,
  type InspectionInvoiceResult,
  type InspectionReportResult,
} from "@kya/shared";
import { requestAi, saveInspection } from "@/actions/officer";
import { aiSuggestionAtom, newerSuggestion, uploadProgressAtom } from "@/state/atoms";
import { AiPanel, aiKey } from "./AiPanel";
import { DocLink } from "./DocViewer";
import { FileUploader } from "./FileUploader";
import { OfficerActions } from "./OfficerActions";
import { VoiceInput } from "./VoiceInput";
import { buttonClass, Card, ErrorText, Field, inputClass } from "./ui";
import { useErrorText } from "./useErrorText";

export interface InspectionFormProps {
  applicationId: string;
  allowedActions: Action[];
  inspection: InspectionDto | null;
  photos: DocumentDto[];
  invoiceAi: AiSuggestionDto | null;
  reportAi: AiSuggestionDto | null;
}

const EMPTY: InspectionChecklist = { machinePresent: null, originalBillSeen: null, markingPresent: null, paidFromOwnAccount: null, goodCondition: null };
type SaveState = "idle" | "saving" | "saved" | "error";

export function InspectionForm({ applicationId, allowedActions, inspection, photos, invoiceAi, reportAi }: InspectionFormProps) {
  const t = useTranslations("inspection");
  const tc = useTranslations("common");
  const tu = useTranslations("upload");
  const ta = useTranslations("ai");
  const errText = useErrorText();
  const [aiAll, setAiAll] = useAtom(aiSuggestionAtom);
  const inFlight = useAtomValue(uploadProgressAtom);

  const [checklist, setChecklist] = useState<InspectionChecklist>(inspection?.checklist ?? EMPTY);
  const [serial, setSerial] = useState(inspection?.serialNumber ?? "");
  const [bill, setBill] = useState(inspection?.confirmedBillAmount ? String(inspection.confirmedBillAmount) : "");
  const [notes, setNotes] = useState(inspection?.notesMr ?? "");
  const [report, setReport] = useState(inspection?.reportMr ?? "");
  const [visitedAt] = useState(inspection?.visitedAt ?? new Date().toISOString());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<ErrorKey | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Pre-fill the bill amount from the AI invoice reading (officer confirms / edits).
  const invoiceSuggestion = newerSuggestion(aiAll[aiKey(applicationId, "INSPECTION_INVOICE")], invoiceAi);
  useEffect(() => {
    if (bill) return;
    const out = invoiceSuggestion?.state === "READY" ? (invoiceSuggestion.output as InspectionInvoiceResult | null) : null;
    if (out?.invoice.amountInclGst) {
      setBill(String(Math.round(out.invoice.amountInclGst)));
      dirty.current = true;
    }
    if (!serial && out?.invoice.serialNumber) setSerial(out.invoice.serialNumber);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceSuggestion]);

  const payload = useCallback((): InspectionInput => {
    const n = Number(bill);
    return {
      visitedAt,
      checklist,
      serialNumber: serial.trim() || null,
      notesMr: notes || null,
      reportMr: report || null,
      confirmedBillAmount: Number.isInteger(n) && n > 0 ? n : null,
    };
  }, [bill, visitedAt, checklist, serial, notes, report]);

  const save = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    setSaveState("saving");
    const r = await saveInspection(applicationId, payload());
    setSaveState(r.ok ? "saved" : "error");
    if (r.ok) dirty.current = false;
    return r.ok;
  }, [applicationId, payload]);

  // Leaving the page within the 1 s debounce must not lose the last edit: flush it on unmount.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(
    () => () => {
      if (dirty.current) void saveRef.current();
    },
    [],
  );

  // Autosave, debounced 1 s.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (!dirty.current) return;
    }
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 1000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [checklist, serial, bill, notes, report, save]);

  const generateReport = async () => {
    setReportError(null);
    setReportLoading(true);
    await save();
    const r = await requestAi(applicationId, "INSPECTION", { part: "REPORT", force: true });
    setReportLoading(false);
    if (!r.ok) return setReportError(r.messageKey);
    setAiAll((m) => ({ ...m, [aiKey(applicationId, "INSPECTION_REPORT")]: r.data }));
    if (r.data.state !== "READY" || !r.data.output) return setReportError((r.data.errorKey as ErrorKey | null) ?? "ai.unavailable");
    setReport((r.data.output as InspectionReportResult).reportMr);
  };

  const reportSuggestion = aiAll[aiKey(applicationId, "INSPECTION_REPORT")] ?? reportAi;
  const concerns = reportSuggestion?.state === "READY" ? (reportSuggestion.output as InspectionReportResult | null)?.concernsMr ?? [] : [];

  const geoPhotos = photos.filter((p) => p.lat !== null && p.lng !== null);
  const checklistDone = CHECKLIST_KEYS.every((k) => checklist[k] !== null);
  const billOk = Number.isInteger(Number(bill)) && Number(bill) > 0;
  const missing = [
    geoPhotos.length === 0 ? t("missingPhoto") : null,
    !checklistDone ? t("missingChecklist") : null,
    !serial.trim() ? t("missingSerial") : null,
    !billOk ? t("missingBill") : null,
    !report.trim() ? t("missingReport") : null,
  ].filter((x): x is string => !!x);
  const uploading = Object.keys(inFlight).some((k) => k.startsWith(`${applicationId}:`));
  const forwardBlocked = missing.length > 0 ? `${geoPhotos.length === 0 ? `${t("forwardBlocked")} · ` : ""}${t("missing", { items: missing.join(", ") })}` : uploading ? tu("uploading", { percent: "…" }) : null;

  const yesNo = (k: (typeof CHECKLIST_KEYS)[number]) => (
    <div key={k} className="flex flex-col gap-2 border-b border-stone-100 py-2">
      <span className="text-base">{t(`checklist.${k}`)}</span>
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map((v) => {
          const active = checklist[k] === v;
          return (
            <button
              key={String(v)}
              type="button"
              aria-pressed={active}
              onClick={() => setChecklist((c) => ({ ...c, [k]: v }))}
              className={`min-h-12 rounded-lg border-2 px-3 py-2 text-base font-bold cursor-pointer ${active ? (v ? "border-brand-600 bg-brand-600 text-white" : "border-red-600 bg-red-600 text-white") : "border-stone-300 bg-white text-stone-800"}`}
            >
              {v ? tc("yes") : tc("no")}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <div className="flex flex-col gap-4">
        <AiPanel applicationId={applicationId} kind="INSPECTION" part="INVOICE" slot="INSPECTION_INVOICE" initial={invoiceAi} autoRun title={ta("invoiceCheck")} />

        <Card>
          <h2 className="font-bold">{t("photos")}</h2>
          {photos.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {photos.map((p, i) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 text-sm">
                  <span className="font-semibold">📷 {i + 1}</span>
                  {p.lat !== null && p.lng !== null ? (
                    <>
                      <span className="font-mono">
                        📍 {p.lat.toFixed(4)}, {p.lng.toFixed(4)} ±{Math.round(p.accuracyM ?? 0)} m
                      </span>
                      <a className="font-semibold text-brand-700 underline" href={`https://www.google.com/maps?q=${p.lat},${p.lng}`} target="_blank" rel="noreferrer">
                        {tu("viewOnMap")}
                      </a>
                    </>
                  ) : null}
                  <DocLink documentId={p.id} label={tc("view")} />
                </li>
              ))}
            </ul>
          ) : null}
          {photos.length < INSPECTION_PHOTOS_MAX ? (
            <FileUploader applicationId={applicationId} kind="INSPECTION_PHOTO" current={null} requireLocation compact />
          ) : null}
        </Card>

        <Card>
          <h2 className="font-bold">{t("checklistTitle")}</h2>
          <div className="flex flex-col">{CHECKLIST_KEYS.map(yesNo)}</div>
          <Field label={t("serial")}>
            <input className={`${inputClass} font-mono`} lang="en" value={serial} placeholder="RV6-24-55102" onChange={(e) => setSerial(e.target.value.toUpperCase())} />
          </Field>
          <Field label={t("billAmount")} hint={t("billAmountHint")}>
            <input className={`${inputClass} font-mono`} inputMode="numeric" value={bill} onChange={(e) => setBill(e.target.value.replace(/\D/g, "").slice(0, 7))} />
          </Field>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-stone-700">{t("notes")}</span>
            <textarea className={inputClass} rows={4} value={notes} placeholder={t("notesPlaceholder")} onChange={(e) => setNotes(e.target.value)} />
            <VoiceInput onText={(text) => setNotes((n) => (n ? `${n} ${text}` : text))} />
          </div>
        </Card>

        <Card>
          <button type="button" className={buttonClass("secondary", "border-violet-300 text-violet-900")} disabled={reportLoading} onClick={() => void generateReport()}>
            ✦ {reportLoading ? t("generating") : t("generateReport")}
          </button>
          {reportError ? <ErrorText>{errText(reportError)}</ErrorText> : null}
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-stone-700">
              {t("report")} <span className="font-normal text-stone-500">· {t("reportEditable")}</span>
            </span>
            <textarea className={inputClass} rows={8} value={report} onChange={(e) => setReport(e.target.value)} />
          </div>
          {concerns.length > 0 ? (
            <div className="flex flex-col gap-1 rounded-lg bg-amber-50 px-3 py-2 text-sm">
              <span className="font-semibold text-amber-900">{ta("concerns")}</span>
              <ul className="flex list-inside list-disc flex-col gap-1">
                {concerns.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="text-xs text-stone-500" aria-live="polite">
            {saveState === "saving" ? tc("saving") : saveState === "saved" ? tc("saved") + " ✓" : saveState === "error" ? tc("saveFailed") : ""}
          </p>
        </Card>
      </div>
      <OfficerActions
        applicationId={applicationId}
        status="SPOT_INSPECTION"
        allowedActions={allowedActions}
        slot="INSPECTION_INVOICE"
        initialAi={invoiceAi}
        amount={null}
        forwardBlocked={forwardBlocked}
        beforeAction={save}
      />
    </>
  );
}
