import { getTranslations } from "next-intl/server";
import { currentLocale } from "@/i18n/request";
import { daysLeft, shortDate } from "@/lib/format";

/** "6 दिवस बाकी · 14 Dec" — amber when within warnDays, red when past. */
export async function Countdown({ dueAt, warnDays = 3 }: { dueAt: string; warnDays?: number }) {
  const t = await getTranslations("common");
  const locale = await currentLocale();
  const d = daysLeft(dueAt);
  const tone = d < 0 ? "text-red-700 bg-red-50 border-red-200" : d <= warnDays ? "text-amber-900 bg-amber-50 border-amber-300" : "text-stone-700 bg-stone-50 border-stone-200";
  const label = d < 0 ? t("overdue") : d === 0 ? t("lastDay") : t("daysLeft", { count: d });
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 rounded-md border px-2 py-0.5 text-sm font-semibold ${tone}`}>
      <span>{label}</span>
      <span aria-hidden>·</span>
      <span>{t("until", { date: shortDate(dueAt, locale) })}</span>
    </span>
  );
}
