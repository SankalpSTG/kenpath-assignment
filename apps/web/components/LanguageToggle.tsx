import { getTranslations } from "next-intl/server";
import { setLanguage } from "@/actions/auth";
import type { Locale } from "@/i18n/request";

export async function LanguageToggle({ locale }: { locale: Locale }) {
  const t = await getTranslations("lang");
  const cls = (active: boolean) =>
    `min-h-9 rounded-md px-2 py-1 text-sm font-semibold cursor-pointer ${active ? "bg-brand-600 text-white" : "text-brand-800 hover:bg-brand-50"}`;
  return (
    <form action={setLanguage} className="flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-1 py-1">
      <button type="submit" name="lang" value="mr" className={cls(locale === "mr")} aria-pressed={locale === "mr"}>
        {t("mr")}
      </button>
      <button type="submit" name="lang" value="en" className={cls(locale === "en")} aria-pressed={locale === "en"} lang="en">
        {t("en")}
      </button>
    </form>
  );
}
