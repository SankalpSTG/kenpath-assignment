"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useAtom, useAtomValue } from "jotai";
import { useLocale, useTranslations } from "next-intl";
import {
  DAY_MS,
  PRESANCTION_VALID_DAYS,
  REASON_MIN_LENGTH,
  REJECT_CODES,
  REJECT_REASON_LABELS,
  type Action,
  type AiSlot,
  type AiSuggestionDto,
  type DocScrutinyResult,
  type DocumentKind,
  type ErrorKey,
  type OfficerAction,
  type RejectCode,
  type Status,
} from "@kya/shared";
import { takeAction } from "@/actions/officer";
import { aiSuggestionAtom, newerSuggestion, openDialogAtom } from "@/state/atoms";
import { aiKey } from "./AiPanel";
import { buttonClass, ErrorText, Field, inputClass, type ButtonVariant } from "./ui";
import { useErrorText } from "./useErrorText";

type StepStatus = "DOCUMENT_SCRUTINY" | "SPOT_INSPECTION" | "PAYMENT_RECOMMENDATION";

export interface OfficerActionsProps {
  applicationId: string;
  status: StepStatus;
  allowedActions: Action[];
  slot: AiSlot | null;
  initialAi: AiSuggestionDto | null;
  /** Step 1: indicative subsidy; step 3: payable subsidy. */
  amount: number | null;
  /** Step 1 send back: which kinds the farmer can be asked to redo. */
  redoChoices?: DocumentKind[];
  /** When set, FORWARD is disabled and this message shown (inspection incomplete). */
  forwardBlocked?: string | null;
  /** Called before the action is sent (e.g. flush the inspection draft). Return false to stop. */
  beforeAction?: () => Promise<boolean>;
}

const ORDER: Record<StepStatus, OfficerAction[]> = {
  DOCUMENT_SCRUTINY: ["FORWARD", "SEND_BACK", "REJECT"],
  SPOT_INSPECTION: ["FORWARD", "SEND_BACK", "REJECT"],
  PAYMENT_RECOMMENDATION: ["APPROVE_PAYMENT", "RETURN_TO_INSPECTION", "REJECT"],
};

const rupees = (n: number | null) => (n === null ? "—" : `₹${n.toLocaleString("en-IN")}`);

export function OfficerActions(props: OfficerActionsProps) {
  const { applicationId, status, allowedActions, slot, initialAi, amount, forwardBlocked } = props;
  const t = useTranslations("action");
  const all = useAtomValue(aiSuggestionAtom);
  const [open, setOpen] = useAtom(openDialogAtom);
  const ai = slot ? newerSuggestion(all[aiKey(applicationId, slot)], initialAi) : null;
  const ready = ai && ai.state === "READY" && ai.output ? ai : null;
  const suggested = ready && "suggestedAction" in ready.output! ? (ready.output as { suggestedAction: string }).suggestedAction : null;
  const actions = ORDER[status].filter((a) => allowedActions.includes(a));
  const dialogKey = (a: OfficerAction) => `${applicationId}:${a}`;
  const openAction = actions.find((a) => open === dialogKey(a)) ?? null;

  const variantFor = (a: OfficerAction, i: number): ButtonVariant => (i === 0 ? "primary" : a === "REJECT" ? "danger" : "warn");

  return (
    <>
      <div className="no-print sticky bottom-0 z-20 flex flex-col gap-2 border-t border-stone-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] backdrop-blur">
        {forwardBlocked ? <p className="text-center text-sm font-semibold text-amber-800">{forwardBlocked}</p> : null}
        <div className="grid grid-cols-2 gap-2 md:flex md:flex-row-reverse md:justify-start">
          {actions.map((a, i) => {
            const label =
              status === "PAYMENT_RECOMMENDATION" && a === "APPROVE_PAYMENT"
                ? t(`step.${status}.${a}`, { amount: rupees(amount) })
                : t(`step.${status}.${a}`);
            const isSuggested = suggested === a;
            return (
              <button
                key={a}
                type="button"
                disabled={a === "FORWARD" && !!forwardBlocked}
                onClick={() => setOpen(dialogKey(a))}
                className={buttonClass(variantFor(a, i), `${i === 0 ? "col-span-2" : ""} ${isSuggested ? "ring-4 ring-violet-400 ring-offset-2" : ""}`)}
              >
                {isSuggested ? <span aria-hidden>✦</span> : null}
                {label}
              </button>
            );
          })}
        </div>
      </div>
      {openAction ? <ActionDialog {...props} action={openAction} ai={ready} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function ActionDialog({
  applicationId,
  status,
  action,
  ai,
  amount,
  redoChoices,
  beforeAction,
  onClose,
}: OfficerActionsProps & { action: OfficerAction; ai: AiSuggestionDto | null; onClose: () => void }) {
  const t = useTranslations("dialog");
  const td = useTranslations("doc");
  const tc = useTranslations("common");
  const locale = useLocale() === "en" ? "en" : "mr";
  const errText = useErrorText();
  const router = useRouter();
  const out = ai?.output as (Partial<DocScrutinyResult> & { draftReasonMr?: string; suggestedAction?: string }) | undefined;
  const needsReason = action === "SEND_BACK" || action === "REJECT" || action === "RETURN_TO_INSPECTION";
  const draft = needsReason && out?.draftReasonMr ? out.draftReasonMr : "";
  const [reason, setReason] = useState(draft);
  const [redo, setRedo] = useState<DocumentKind[]>(() => {
    const fromAi = (out?.redoKinds ?? []) as DocumentKind[];
    return (redoChoices ?? []).filter((k) => fromAi.includes(k));
  });
  const [rejectCode, setRejectCode] = useState<RejectCode | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [stale, setStale] = useState(false);
  const [pending, start] = useTransition();

  const step1SendBack = action === "SEND_BACK" && status === "DOCUMENT_SCRUTINY";
  const reasonOk = !needsReason || reason.trim().length >= REASON_MIN_LENGTH;
  const valid = reasonOk && (!step1SendBack || redo.length > 0) && (action !== "REJECT" || !!rejectCode);
  const validUntil = new Date(Date.now() + PRESANCTION_VALID_DAYS * DAY_MS);
  const validDate = new Intl.DateTimeFormat(locale === "en" ? "en-IN" : "mr-IN-u-nu-latn", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(validUntil);

  const titles: Record<OfficerAction, string> = {
    FORWARD: t("forwardTitle"),
    SEND_BACK: status === "SPOT_INSPECTION" ? t("sendBackInvoiceTitle") : t("sendBackTitle"),
    REJECT: t("rejectTitle"),
    APPROVE_PAYMENT: t("approveTitle"),
    RETURN_TO_INSPECTION: t("returnTitle"),
  };
  const confirmLabel: Record<OfficerAction, string> = {
    FORWARD: status === "DOCUMENT_SCRUTINY" ? t("confirmForward") : t("confirmForwardInspection"),
    SEND_BACK: t("confirmSendBack"),
    REJECT: t("confirmReject"),
    APPROVE_PAYMENT: t("confirmApprove"),
    RETURN_TO_INSPECTION: t("confirmReturn"),
  };

  const submit = () =>
    start(async () => {
      setError(null);
      if (beforeAction && !(await beforeAction())) {
        // The inspection draft could not be saved: say so here, not only behind the dialog.
        setError("validation.invalid");
        return;
      }
      const r = await takeAction(applicationId, {
        action,
        expectedStatus: status as Status,
        reasonMr: needsReason ? reason.trim() : undefined,
        rejectCode: action === "REJECT" && rejectCode ? rejectCode : undefined,
        redoKinds: step1SendBack ? (redo as ("QUOTATION" | "TEST_REPORT" | "TRACTOR_RC")[]) : undefined,
        aiSuggestionId: ai?.id,
        noteMr: note.trim() || undefined,
      });
      if (r.ok) {
        onClose();
        router.push("/officer");
        router.refresh();
        return;
      }
      if (r.messageKey === "workflow.stale") {
        setStale(true);
        setTimeout(() => {
          onClose();
          router.refresh();
        }, 1500);
        return;
      }
      setError(r.messageKey);
    });

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="action-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col gap-4 overflow-auto rounded-t-2xl bg-white px-4 py-4 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="action-title" className="text-lg font-bold">
            {titles[action]}
          </h2>
          <button type="button" aria-label={tc("close")} className={buttonClass("ghost", "min-h-9 px-3")} onClick={onClose}>
            ✕
          </button>
        </div>

        {action === "FORWARD" && status === "DOCUMENT_SCRUTINY" ? (
          <div className="flex flex-col gap-1 rounded-lg bg-brand-50 px-3 py-3">
            <p className="font-semibold">{t("presanctionWillIssue")}</p>
            <p>{t("indicativeSubsidy", { amount: rupees(amount) })}</p>
            <p>{t("validity", { days: PRESANCTION_VALID_DAYS, date: validDate })}</p>
          </div>
        ) : null}
        {action === "FORWARD" && status === "SPOT_INSPECTION" ? <p className="rounded-lg bg-brand-50 px-3 py-3">{t("forwardInspection")}</p> : null}
        {action === "APPROVE_PAYMENT" ? <p className="rounded-lg bg-brand-50 px-3 py-3 font-semibold">{t("approveBody", { amount: rupees(amount) })}</p> : null}

        {action === "REJECT" ? (
          <Field label={t("rejectReason")}>
            <select className={inputClass} value={rejectCode} onChange={(e) => setRejectCode(e.target.value as RejectCode | "")}>
              <option value="">{t("chooseReason")}</option>
              {REJECT_CODES.map((c) => (
                <option key={c} value={c}>
                  {REJECT_REASON_LABELS[c][locale]}
                </option>
              ))}
            </select>
          </Field>
        ) : null}

        {needsReason ? (
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-stone-700">{action === "REJECT" ? t("explanation") : action === "RETURN_TO_INSPECTION" ? t("reasonInternal") : t("reasonFarmer")}</span>
            {draft ? <span className="self-start rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-900">{t("aiDraft")}</span> : null}
            <textarea className={inputClass} rows={5} value={reason} onChange={(e) => setReason(e.target.value)} />
            {!reasonOk ? <span className="text-xs text-amber-800">{t("reasonMin", { min: REASON_MIN_LENGTH, count: reason.trim().length })}</span> : null}
          </div>
        ) : null}

        {step1SendBack ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold text-stone-700">{t("redoKinds")}</legend>
            <div className="flex flex-wrap gap-2">
              {(redoChoices ?? []).map((k) => (
                <label key={k} className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-300 px-3 py-2">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-brand-600"
                    checked={redo.includes(k)}
                    onChange={(e) => setRedo((r) => (e.target.checked ? [...r, k] : r.filter((x) => x !== k)))}
                  />
                  {td(k)}
                </label>
              ))}
            </div>
            {redo.length === 0 ? <span className="text-xs text-amber-800">{t("redoRequired")}</span> : null}
          </fieldset>
        ) : null}

        {!needsReason ? (
          <Field label={t("note")}>
            <textarea className={inputClass} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        ) : null}

        {action === "REJECT" ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{t("finalWarning")}</p> : null}
        {stale ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{t("stale")}</p> : null}
        {error ? <ErrorText>{errText(error)}</ErrorText> : null}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            {tc("cancel")}
          </button>
          <button
            type="button"
            disabled={!valid || pending || stale}
            className={buttonClass(action === "REJECT" ? "danger" : action === "SEND_BACK" || action === "RETURN_TO_INSPECTION" ? "warn" : "primary")}
            onClick={submit}
          >
            {pending ? tc("submitting") : confirmLabel[action]}
          </button>
        </div>
      </div>
    </div>
  );
}
