import Link from "next/link";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { SESSION_COOKIE, villageLabel } from "@kya/shared";
import { logout } from "@/actions/auth";
import { currentLocale } from "@/i18n/request";
import { getMeOptional } from "@/lib/api";
import { LanguageToggle } from "./LanguageToggle";

export async function Header() {
  const t = await getTranslations("common");
  const locale = await currentLocale();
  const hasSession = !!(await cookies()).get(SESSION_COOKIE)?.value;
  const me = hasSession ? await getMeOptional() : null;
  const home = me ? (me.role === "OFFICER" ? "/officer" : "/farmer") : "/login";
  const subtitle = me
    ? me.role === "OFFICER"
      ? `${locale === "mr" ? me.officer.designationMr : me.officer.designationEn} · ${locale === "mr" ? me.officer.circleMr : me.officer.circleEn}`
      : `${me.farmerId} · ${villageLabel(me.farmer.village, locale)}`
    : t("appTagline");

  return (
    <header className="no-print sticky top-0 z-30 flex flex-col border-b border-brand-800 bg-brand-700 text-white">
      <div className="flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 self-center px-4 py-2">
        <Link href={home} className="flex min-h-11 items-center gap-2">
          <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-xl">🌾</span>
          <span className="flex flex-col leading-tight">
            <span className="text-base font-bold">{t("appName")}</span>
            <span className="text-xs text-brand-100">{me ? `${me.name} · ${subtitle}` : subtitle}</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageToggle locale={locale} />
          {me ? (
            <form action={logout}>
              <button type="submit" className="min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-white hover:bg-brand-800 cursor-pointer">
                {t("logout")}
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </header>
  );
}
