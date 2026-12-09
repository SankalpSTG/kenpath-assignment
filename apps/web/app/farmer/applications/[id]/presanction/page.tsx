import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { talukaLabel, villageLabel } from "@kya/shared";
import { PrintButton } from "@/components/PrintButton";
import { PageShell } from "@/components/ui";
import { currentLocale } from "@/i18n/request";
import { getApplication } from "@/lib/api";
import { fullDate, money } from "@/lib/format";
import { componentName } from "@/lib/labels";

export default async function PresanctionLetter({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const app = await getApplication(id);
  if (!app.presanctionNo) notFound();
  const t = await getTranslations("letter");
  const tc = await getTranslations("common");
  const locale = await currentLocale();
  const models = app.component.testedModels.map((m) => `${m.maker} ${m.model}`).join(" / ");
  const rows: [string, string][] = [
    [t("beneficiary"), `${app.farmer.name}, ${villageLabel(app.farmer.village, locale)}, ${talukaLabel(app.farmer.taluka, locale)}`],
    [tc("aadhaarLast4"), app.farmer.aadhaarMasked],
    [t("item"), componentName(app.component, locale)],
    [t("model"), models || "—"],
    [t("indicative"), money(app.indicativeSubsidy)],
    [t("validity"), fullDate(app.presanctionValidUntil, locale)],
  ];
  return (
    <PageShell narrow>
      <div className="no-print flex items-center justify-between gap-2">
        <Link href={`/farmer/applications/${app.id}`} className="text-sm font-semibold text-brand-700">
          {t("back")}
        </Link>
        <PrintButton label={tc("print")} />
      </div>
      <article className="relative flex flex-col gap-4 overflow-hidden rounded-xl border-2 border-stone-300 bg-white px-6 py-6">
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="-rotate-30 text-7xl font-black text-red-200/60">{locale === "mr" ? "डेमो" : "DEMO"}</span>
        </div>
        <header className="flex flex-col items-center gap-1 border-b border-stone-200 py-2 text-center">
          <p className="text-sm font-semibold">{t("gov")}</p>
          <h1 className="text-xl font-bold">{t("title")}</h1>
          <p className="font-mono text-sm">
            {app.presanctionNo} · {fullDate(app.presanctionAt, locale)}
          </p>
          <p className="text-lg font-bold">
            {t("appNo")}: <span className="font-mono">{app.appNo}</span>
          </p>
        </header>
        <dl className="relative grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-semibold text-stone-600">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="relative text-sm">{t("final")}</p>
        <p className="relative text-sm text-stone-700">{t("conditions")}</p>
        <p className="relative rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-center text-sm font-bold text-red-800">{t("demoStamp")}</p>
      </article>
    </PageShell>
  );
}
