"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useAtomValue } from "jotai";
import { useTranslations } from "next-intl";
import type { DocumentDto, DocumentKind, ErrorKey, Status } from "@kya/shared";
import { submitDocuments, submitInvoice } from "@/actions/applications";
import { activeDoc, uploadedAfter } from "@/lib/docs";
import { uploadProgressAtom } from "@/state/atoms";
import { FileUploader } from "./FileUploader";
import { buttonClass, ErrorText, Field, inputClass } from "./ui";
import { useErrorText } from "./useErrorText";

export interface SubmitStepProps {
  applicationId: string;
  status: Status;
  mode: "documents" | "invoice";
  kinds: DocumentKind[];
  documents: DocumentDto[];
  /** Kinds the officer asked to redo (send back); must have a version uploaded after sentBackAt. */
  redoKinds: DocumentKind[];
  sentBackAt: string | null;
}

/** Upload cards for the required kinds + optional note + one submit button (B3/B7/B8). */
export function SubmitStep({ applicationId, status, mode, kinds, documents, redoKinds, sentBackAt }: SubmitStepProps) {
  const t = useTranslations("farmerApp");
  const errText = useErrorText();
  const router = useRouter();
  const inFlight = useAtomValue(uploadProgressAtom);
  const [note, setNote] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, start] = useTransition();
  const resubmission = status === "DOCUMENTS_SENT_BACK" || status === "INVOICE_SENT_BACK";

  const rows = kinds.map((kind) => {
    const current = activeDoc(documents, kind);
    const mustReplace = resubmission && redoKinds.includes(kind);
    const satisfied = mustReplace ? uploadedAfter(current, sentBackAt) : !!current;
    return { kind, current, mustReplace, satisfied };
  });
  // Redo kinds first so the farmer sees exactly what to fix.
  rows.sort((a, b) => Number(b.mustReplace) - Number(a.mustReplace));

  const uploading = Object.keys(inFlight).some((k) => k.startsWith(`${applicationId}:`));
  const ready = rows.every((r) => r.satisfied && r.current) && !uploading;

  const submit = () =>
    start(async () => {
      setError(null);
      const fn = mode === "documents" ? submitDocuments : submitInvoice;
      const r = await fn(applicationId, status, note);
      if (!r.ok) {
        setError(r.messageKey);
        if (r.messageKey === "workflow.stale") router.refresh();
        return;
      }
      router.refresh();
    });

  const label = mode === "invoice" ? t("submitInvoice") : resubmission ? t("resubmit") : t("submitDocs");

  return (
    <div className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <FileUploader
          key={r.kind}
          applicationId={applicationId}
          kind={r.kind}
          current={r.current}
          mustReplace={r.mustReplace}
          satisfied={r.satisfied}
          index={kinds.length > 1 ? i + 1 : undefined}
        />
      ))}
      <Field label={t("noteForOfficer")}>
        <textarea className={inputClass} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error ? <ErrorText>{errText(error)}</ErrorText> : null}
      <button type="button" className={buttonClass("primary", "w-full")} disabled={!ready || pending} onClick={submit}>
        {label}
      </button>
      {!ready ? <p className="text-center text-sm text-stone-600">{resubmission ? t("resubmitHint") : t("submitHint")}</p> : null}
    </div>
  );
}
