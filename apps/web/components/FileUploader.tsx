"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSetAtom } from "jotai";
import { useTranslations } from "next-intl";
import type { DocumentDto, DocumentKind, ErrorKey } from "@kya/shared";
import { completeUpload, signUpload } from "@/actions/applications";
import { getLocation, prepareFile, putWithProgress, sha256Hex, type Capture } from "@/lib/client-upload";
import { uploadProgressAtom } from "@/state/atoms";
import { DocLink } from "./DocViewer";
import { buttonClass } from "./ui";
import { useErrorText } from "./useErrorText";

type Phase =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "locating" }
  | { kind: "uploading"; pct: number }
  | { kind: "error"; message: string; retryable: boolean };

export interface FileUploaderProps {
  applicationId: string;
  kind: DocumentKind;
  /** Current active document of this kind, if any. */
  current: DocumentDto | null;
  /** Highlight: this document must be replaced (send back). */
  mustReplace?: boolean;
  /** Already satisfied (e.g. replaced after send back). */
  satisfied?: boolean;
  /** Inspection photos: geotag required, list mode (no "current" card). */
  requireLocation?: boolean;
  index?: number;
  compact?: boolean;
  onUploaded?: (capture: Capture | null) => void;
}

function sizeLabel(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileUploader({ applicationId, kind, current, mustReplace, satisfied, requireLocation, index, compact, onUploaded }: FileUploaderProps) {
  const t = useTranslations("upload");
  const td = useTranslations("doc");
  const tc = useTranslations("common");
  const errText = useErrorText();
  const router = useRouter();
  const setProgress = useSetAtom(uploadProgressAtom);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastFile = useRef<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const key = `${applicationId}:${kind}`;

  const progress = (pct: number | null) =>
    setProgress((p) => {
      const next = { ...p };
      if (pct === null) delete next[key];
      else next[key] = pct;
      return next;
    });

  const fail = (message: string, retryable = true) => {
    progress(null);
    setPhase({ kind: "error", message, retryable });
  };

  async function run(file: File) {
    lastFile.current = file;
    let capture: Capture | null = null;
    if (requireLocation) {
      setPhase({ kind: "locating" });
      capture = await getLocation();
      if (!capture) return fail(t("locationNeeded"), true);
    }
    setPhase({ kind: "preparing" });
    const prepared = await prepareFile(file);
    if (typeof prepared === "string") return fail(t(prepared), false);
    const sha256 = await sha256Hex(prepared.blob);
    const signed = await signUpload({
      applicationId,
      kind,
      mimeType: prepared.mimeType,
      sizeBytes: prepared.blob.size,
      sha256,
      fileName: prepared.fileName,
      capture: capture ?? undefined,
    });
    if (!signed.ok) return fail(errText(signed.messageKey as ErrorKey), signed.status >= 500);
    setPhase({ kind: "uploading", pct: 0 });
    progress(0);
    const ok = await putWithProgress(
      signed.data.uploadUrl,
      prepared.blob,
      { "Content-Type": prepared.mimeType, ...signed.data.requiredHeaders },
      (pct) => {
        progress(pct);
        setPhase({ kind: "uploading", pct });
      },
    );
    if (!ok) return fail(t("failed"));
    const done = await completeUpload(signed.data.documentId);
    if (!done.ok) return fail(errText(done.messageKey));
    progress(null);
    setPhase({ kind: "idle" });
    lastFile.current = null;
    onUploaded?.(capture);
    router.refresh();
  }

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) void run(f);
  };

  const busy = phase.kind === "preparing" || phase.kind === "uploading" || phase.kind === "locating";
  const done = !!current && current.state === "UPLOADED";
  const tone = mustReplace && !satisfied ? "border-amber-400 bg-amber-50" : done ? "border-brand-200 bg-brand-50" : "border-stone-200 bg-white";
  const title = `${index ? `${index}. ` : ""}${td(kind)}`;

  return (
    <div className={`flex flex-col gap-2 rounded-xl border px-3 py-3 ${tone}`}>
      {!compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">
            {title} {done && (!mustReplace || satisfied) ? <span className="text-brand-700">✓</span> : null}
          </span>
          {mustReplace ? (
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${satisfied ? "bg-brand-100 text-brand-800" : "bg-amber-200 text-amber-900"}`}>
              {satisfied ? t("uploaded") : t("mustReplace")}
            </span>
          ) : null}
        </div>
      ) : null}
      {!compact ? <span className="text-xs text-stone-600">{td(`hint.${kind}`)}</span> : null}
      {current && !compact ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-stone-700">
          <span className="truncate">
            {current.fileName} · {sizeLabel(current.sizeBytes)} · {tc("version", { version: current.version })}
          </span>
          <DocLink documentId={current.id} mimeType={current.mimeType} label={tc("view")} />
        </div>
      ) : null}

      {phase.kind === "uploading" ? (
        <div className="flex flex-col gap-1" aria-live="polite">
          <div className="h-3 w-full overflow-hidden rounded-full bg-stone-200">
            <div className="h-full bg-brand-600 transition-all" style={{ width: `${phase.pct}%` }} />
          </div>
          <span className="text-sm">{t("uploading", { percent: phase.pct })}</span>
        </div>
      ) : phase.kind === "preparing" ? (
        <span className="text-sm" aria-live="polite">{t("preparing")}</span>
      ) : phase.kind === "locating" ? (
        <span className="text-sm" aria-live="polite">{t("gettingLocation")}</span>
      ) : null}

      {phase.kind === "error" ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <span className="flex-1">{phase.message}</span>
          {phase.retryable && lastFile.current ? (
            <button type="button" className={buttonClass("danger", "min-h-9")} onClick={() => lastFile.current && void run(lastFile.current)}>
              {tc("retry")}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} className={buttonClass(done && !mustReplace ? "secondary" : "primary", requireLocation ? "col-span-2" : "")} onClick={() => cameraRef.current?.click()}>
          <span aria-hidden>📷</span> {done && !requireLocation ? tc("replace") : t("takePhoto")}
        </button>
        {!requireLocation ? (
          <button type="button" disabled={busy} className={buttonClass("secondary")} onClick={() => fileRef.current?.click()}>
            <span aria-hidden>📄</span> {t("chooseFile")}
          </button>
        ) : null}
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,application/pdf,image/heic,image/heif" className="hidden" onChange={onPick} />
    </div>
  );
}
