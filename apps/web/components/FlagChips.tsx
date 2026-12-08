import { getTranslations } from "next-intl/server";
import type { QueueFlag } from "@kya/shared";

const TONE: Record<QueueFlag, string> = {
  AI_ISSUE: "bg-violet-100 text-violet-900 border-violet-300",
  RESUBMITTED: "bg-sky-100 text-sky-900 border-sky-300",
  OVERDUE: "bg-red-100 text-red-800 border-red-300",
  DUE_SOON: "bg-amber-100 text-amber-900 border-amber-300",
};

export async function FlagChips({ flags, daysInStep, target }: { flags: QueueFlag[]; daysInStep: number; target: number | null }) {
  const t = await getTranslations("queue");
  return (
    <span className="flex flex-wrap gap-1">
      {flags.map((f) => (
        <span key={f} className={`rounded-full border px-2 py-0.5 text-xs font-bold ${TONE[f]}`}>
          {f === "OVERDUE" && target ? t("overdueBy", { days: daysInStep, target }) : t(`flag.${f}`)}
        </span>
      ))}
    </span>
  );
}
