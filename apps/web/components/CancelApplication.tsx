"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ErrorKey, Status } from "@kya/shared";
import { cancelApplication } from "@/actions/applications";
import { buttonClass, ErrorText } from "./ui";
import { useErrorText } from "./useErrorText";

export function CancelApplication({ applicationId, status }: { applicationId: string; status: Status }) {
  const t = useTranslations("farmerApp");
  const tc = useTranslations("common");
  const errText = useErrorText();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, start] = useTransition();

  if (!confirming) {
    return (
      <button type="button" className={buttonClass("ghost", "self-center text-red-700")} onClick={() => setConfirming(true)}>
        {t("cancelApp")}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-3">
      <p className="text-sm text-red-900">{t("cancelConfirm")}</p>
      {error ? <ErrorText>{errText(error)}</ErrorText> : null}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={buttonClass("secondary")} onClick={() => setConfirming(false)}>
          {tc("cancel")}
        </button>
        <button
          type="button"
          disabled={pending}
          className={buttonClass("danger")}
          onClick={() =>
            start(async () => {
              const r = await cancelApplication(applicationId, status);
              if (!r.ok) setError(r.messageKey);
              else router.refresh();
            })
          }
        >
          {t("cancelYes")}
        </button>
      </div>
    </div>
  );
}
