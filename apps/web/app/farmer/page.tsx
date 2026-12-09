import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { AppCardDto } from "@kya/shared";
import { Countdown } from "@/components/Countdown";
import { StatusChip } from "@/components/StatusChip";
import { ButtonLink, Card, PageShell } from "@/components/ui";
import { currentLocale, type Locale } from "@/i18n/request";
import { getMe, getMyApplications } from "@/lib/api";
import { money } from "@/lib/format";
import { componentName } from "@/lib/labels";

const ACTION_STATUSES = new Set(["PENDING_DOCUMENT_UPLOAD", "DOCUMENTS_SENT_BACK", "PENDING_INVOICE_UPLOAD", "INVOICE_SENT_BACK"]);

/** The application number is the one reference the farmer and the officer share. */
function AppNoBox({ appNo, label, hint }: { appNo: string; label: string; hint: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-stone-200 bg-white px-3 py-2">
      <span className="text-sm text-stone-600">{label}</span>
      <span className="font-mono text-lg font-bold tracking-wide text-stone-900">{appNo}</span>
      <span className="text-sm text-stone-600">{hint}</span>
    </div>
  );
}

async function AppCard({ app, locale }: { app: AppCardDto; locale: Locale }) {
  const t = await getTranslations("farmerHome");
  const tone = app.status === "FUND_DISBURSED" ? "green" : ACTION_STATUSES.has(app.status) ? "amber" : app.status === "REJECTED" ? "red" : "default";
  return (
    <Card tone={tone}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col">
          <Link href={`/farmer/applications/${app.id}`} className="text-lg font-bold text-stone-900 hover:underline">
            {componentName(app.component, locale)}
          </Link>
        </div>
        <StatusChip status={app.status} />
      </div>
      <AppNoBox appNo={app.appNo} label={t("appNoLabel")} hint={t("tellOfficer")} />
      <p className="text-base text-stone-800">{t(`need.${app.status}`)}</p>
      {app.status === "WAITLISTED" && app.waitlistPosition ? <p className="text-sm font-semibold">{t("waitlistPos", { pos: app.waitlistPosition })}</p> : null}
      {(app.status === "REJECTED" || app.status === "DOCUMENTS_SENT_BACK" || app.status === "INVOICE_SENT_BACK") && app.lastReasonMr ? (
        <blockquote className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800">“{app.lastReasonMr}”</blockquote>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {app.dueAt && ACTION_STATUSES.has(app.status) ? <Countdown dueAt={app.dueAt} /> : null}
        {app.amount !== null ? <span className="text-sm font-semibold text-stone-700">{money(app.amount)}</span> : null}
      </div>
      <ButtonLink href={`/farmer/applications/${app.id}`} variant={ACTION_STATUSES.has(app.status) ? "primary" : "secondary"}>
        {t(`cta.${app.status}`)}
      </ButtonLink>
    </Card>
  );
}

export default async function FarmerHome() {
  const [me, apps] = await Promise.all([getMe(), getMyApplications()]);
  const t = await getTranslations("farmerHome");
  const locale = await currentLocale();
  return (
    <PageShell narrow>
      <h1 className="text-2xl font-bold text-brand-800">{t("hello", { name: me.name })}</h1>
      {apps.length === 0 ? <Card tone="grey"><p>{t("empty")}</p></Card> : null}
      <div className="flex flex-col gap-3">
        {apps.map((a) => (
          <AppCard key={a.id} app={a} locale={locale} />
        ))}
      </div>
      <ButtonLink href="/farmer/apply" variant={apps.length === 0 ? "primary" : "secondary"}>
        {t("newApplication")}
      </ButtonLink>
    </PageShell>
  );
}
