import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PRESANCTION_WARN_DAYS, requiredDocumentKinds, type ApplicationDetailDto, type DocumentKind } from "@kya/shared";
import { CancelApplication } from "@/components/CancelApplication";
import { Countdown } from "@/components/Countdown";
import { DocLink } from "@/components/DocViewer";
import { StatusChip } from "@/components/StatusChip";
import { SubmitStep } from "@/components/SubmitStep";
import { Timeline } from "@/components/Timeline";
import { ButtonLink, Card, PageShell, SectionTitle } from "@/components/ui";
import { currentLocale } from "@/i18n/request";
import { getApplication, getEvents } from "@/lib/api";
import { daysLeft, fullDate, money } from "@/lib/format";
import { componentName } from "@/lib/labels";

async function SentBackBox({ app }: { app: ApplicationDetailDto }) {
  if (!app.lastSendBack) return null;
  const t = await getTranslations("farmerApp");
  const locale = await currentLocale();
  return (
    <Card tone="amber">
      <h2 className="text-lg font-bold text-amber-900">{app.status === "INVOICE_SENT_BACK" ? t("invoiceSentBackTitle") : t("sentBackTitle")}</h2>
      <p className="text-sm text-amber-900">{t("sentBackBy", { date: fullDate(app.lastSendBack.at, locale) })}</p>
      <blockquote className="rounded-lg bg-white px-3 py-2 text-base">{app.lastSendBack.reasonMr}</blockquote>
    </Card>
  );
}

async function DocumentsList({ app }: { app: ApplicationDetailDto }) {
  const t = await getTranslations();
  const docs = app.documents.filter((d) => d.state === "UPLOADED" && !d.supersededAt && d.kind !== "INSPECTION_PHOTO");
  if (docs.length === 0) return null;
  return (
    <Card>
      <SectionTitle>{t("farmerApp.documents")}</SectionTitle>
      <ul className="flex flex-col gap-2">
        {docs.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 py-1">
            <span>
              {t(`doc.${d.kind}`)} · {t("common.version", { version: d.version })}
            </span>
            <DocLink documentId={d.id} label={t("common.view")} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function FarmerApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [app, events] = await Promise.all([getApplication(id), getEvents(id)]);
  const t = await getTranslations();
  const locale = await currentLocale();
  const s = app.status;
  const docKinds: DocumentKind[] = requiredDocumentKinds(app.component.tractorDrawn);
  const canCancel = app.allowedActions.includes("CANCEL");

  return (
    <PageShell narrow>
      <Link href="/farmer" className="text-sm font-semibold text-brand-700">
        ← {t("apply.home")}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{componentName(app.component, locale)}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-base font-bold text-stone-900">
            {t("farmerHome.appNoLabel")}: {app.appNo}
          </span>
          <StatusChip status={s} />
        </div>
      </div>

      {s === "WAITLISTED" ? (
        <Card tone="grey">
          <h2 className="text-lg font-bold">{t("farmerApp.waitlistedTitle")}</h2>
          {app.waitlistPosition ? <p className="text-lg font-semibold">{t("farmerHome.waitlistPos", { pos: app.waitlistPosition })}</p> : null}
          <p>{t("farmerHome.need.WAITLISTED")}</p>
        </Card>
      ) : null}

      {s === "PENDING_DOCUMENT_UPLOAD" || s === "DOCUMENTS_SENT_BACK" ? (
        <>
          {s === "DOCUMENTS_SENT_BACK" ? <SentBackBox app={app} /> : null}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionTitle>{t("farmerApp.uploadTitle")}</SectionTitle>
              {app.docsDueAt ? <Countdown dueAt={app.docsDueAt} /> : null}
            </div>
            <SubmitStep
              applicationId={app.id}
              status={s}
              mode="documents"
              kinds={docKinds}
              documents={app.documents}
              redoKinds={s === "DOCUMENTS_SENT_BACK" ? app.lastSendBack?.redoKinds ?? [] : []}
              sentBackAt={s === "DOCUMENTS_SENT_BACK" ? app.lastSendBack?.at ?? null : null}
            />
          </Card>
        </>
      ) : null}

      {s === "DOCUMENT_SCRUTINY" ? (
        <Card tone="blue">
          <p>{t("farmerApp.scrutinyInfo")}</p>
        </Card>
      ) : null}

      {s === "PENDING_INVOICE_UPLOAD" || s === "INVOICE_SENT_BACK" ? (
        <>
          {s === "INVOICE_SENT_BACK" ? <SentBackBox app={app} /> : null}
          <Card tone={app.presanctionValidUntil && daysLeft(app.presanctionValidUntil) <= PRESANCTION_WARN_DAYS ? "amber" : "green"}>
            <h2 className="text-lg font-bold text-brand-800">{t("farmerApp.presanctionTitle")}</h2>
            <p className="font-mono text-sm">{t("farmerApp.presanctionNo", { no: app.presanctionNo ?? "—" })}</p>
            <p className="text-xl font-bold">{t("farmerApp.indicative", { amount: money(app.indicativeSubsidy) })}</p>
            {app.presanctionValidUntil ? <Countdown dueAt={app.presanctionValidUntil} warnDays={PRESANCTION_WARN_DAYS} /> : null}
            <ol className="flex list-inside list-decimal flex-col gap-1 text-base">
              <li>{t("farmerApp.presanctionSteps1")}</li>
              <li>{t("farmerApp.presanctionSteps2")}</li>
              <li>{t("farmerApp.presanctionSteps3")}</li>
            </ol>
            <ButtonLink href={`/farmer/applications/${app.id}/presanction`} variant="secondary">
              {t("farmerApp.viewLetter")}
            </ButtonLink>
          </Card>
          <Card>
            <SubmitStep
              applicationId={app.id}
              status={s}
              mode="invoice"
              kinds={["INVOICE"]}
              documents={app.documents}
              redoKinds={s === "INVOICE_SENT_BACK" ? ["INVOICE"] : []}
              sentBackAt={s === "INVOICE_SENT_BACK" ? app.lastSendBack?.at ?? null : null}
            />
          </Card>
        </>
      ) : null}

      {s === "SPOT_INSPECTION" ? (
        <Card tone="blue">
          <p>{t("farmerApp.inspectionInfo")}</p>
          {app.presanctionNo ? (
            <Link href={`/farmer/applications/${app.id}/presanction`} className="text-sm font-semibold text-brand-700 underline">
              {t("farmerApp.viewLetter")}
            </Link>
          ) : null}
        </Card>
      ) : null}

      {s === "PAYMENT_RECOMMENDATION" ? (
        <Card tone="blue">
          <p>{t("farmerApp.paymentInfo")}</p>
        </Card>
      ) : null}

      {s === "FUND_DISBURSED" ? (
        <Card tone="green">
          <h2 className="text-lg font-bold text-brand-800">{t("farmerApp.disbursedTitle")}</h2>
          <p className="text-3xl font-bold text-brand-800">{money(app.finalSubsidy)}</p>
          <p>{t("farmerApp.disbursedBody")}</p>
        </Card>
      ) : null}

      {s === "REJECTED" ? (
        <Card tone="red">
          <h2 className="text-lg font-bold text-red-800">{t("farmerApp.rejectedTitle")}</h2>
          {app.lastRejectReasonMr ? <blockquote className="rounded-lg bg-white px-3 py-2">{app.lastRejectReasonMr}</blockquote> : null}
        </Card>
      ) : null}

      {s === "SLA_CANCELLED" || s === "CANCELLED_BY_APPLICANT" ? (
        <Card tone="grey">
          <p>{t(`farmerHome.need.${s}`)}</p>
        </Card>
      ) : null}

      {s === "PRESANCTION_LAPSED" ? (
        <Card tone="grey">
          <p>{t("farmerApp.lapsedBody")}</p>
          <ButtonLink href="/farmer/apply">{t("farmerHome.newApplication")}</ButtonLink>
        </Card>
      ) : null}

      {s !== "PENDING_DOCUMENT_UPLOAD" && s !== "DOCUMENTS_SENT_BACK" ? <DocumentsList app={app} /> : null}

      <Card>
        <SectionTitle>{t("farmerApp.history")}</SectionTitle>
        <Timeline events={events} viewer="FARMER" />
      </Card>

      {canCancel ? <CancelApplication applicationId={app.id} status={s} /> : null}
    </PageShell>
  );
}
