import { getTranslations } from "next-intl/server";
import { LanguageToggle } from "@/components/LanguageToggle";
import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";
import { LoginShell } from "@/components/LoginShell";
import { Card } from "@/components/ui";
import { currentLocale } from "@/i18n/request";
import { env } from "@/lib/env";

/**
 * Full-screen split login (no app header/footer, see globals.css): image on the left half (per breakpoint);
 * on the right the language toggle, the form, a sample-documents hint, and a small footer.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await currentLocale();
  return (
    <LoginShell alt={t("login.heroAlt")}>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-lg font-bold text-brand-800">
            <span aria-hidden>🌾</span>
            {t("common.appName")}
          </span>
          <LanguageToggle locale={locale} />
        </div>

        <div className="flex w-full flex-1 items-center justify-center gap-4 self-center md:gap-8 group-data-[layout=boxed]:max-w-5xl">
          {/* "boxed" layout only: the 1:1 image as a card beside the form card. On narrowing, the form shrinks first
              (down to 300 px, flex-shrink 1000), then the image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/login-1x1.webp"
            alt={t("login.heroAlt")}
            loading="lazy"
            className="hidden aspect-square min-w-0 flex-[0_1_512px] rounded-2xl border border-stone-200 shadow-sm group-data-[layout=boxed]:block"
          />
          <div className="flex w-full max-w-md flex-col gap-4 group-data-[layout=boxed]:min-w-[300px] group-data-[layout=boxed]:flex-[0_1000_28rem]">
          <h1 className="text-2xl font-bold text-stone-900 group-data-[layout=boxed]:sr-only">{t("login.title")}</h1>
          {sp.expired ? (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              {t("common.sessionExpired")}
            </p>
          ) : null}
          <Card>
            <LoginForm demoOtp={env().DEMO_OTP} />
          </Card>
          <div className="flex flex-col gap-1 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
            <span className="font-semibold">{t("login.samplesHint")}</span>
            <Link href="/samples" className="cursor-pointer self-start font-semibold underline">
              {t("samples.link")} →
            </Link>
          </div>
          </div>
        </div>

        <footer className="border-t border-stone-200 py-3 text-xs text-stone-500">
          © {t("common.appName")}
        </footer>
    </LoginShell>
  );
}
