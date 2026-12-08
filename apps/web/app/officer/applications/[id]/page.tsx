import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CHECKLIST_KEYS, requiredDocumentKinds, villageLabel, type ApplicationDetailDto } from "@kya/shared";
import { AiPanel } from "@/components/AiPanel";
import { DocViewer } from "@/components/DocViewer";
import { FileSummary } from "@/components/FileSummary";
import { OfficerActions } from "@/components/OfficerActions";
import { StatusChip } from "@/components/StatusChip";
import { Timeline } from "@/components/Timeline";
import { ButtonLink, Card, SectionTitle } from "@/components/ui";
import { currentLocale } from "@/i18n/request";
import { getApplication, getEvents } from "@/lib/api";
import { money } from "@/lib/format";

async function FileHeader({ app }: { app: ApplicationDetailDto }) {
  const t = await getTranslations();
  const locale = await currentLocale();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Link href="/officer" className="font-semibold text-brand-700">
          {t("officerFile.backToQueue")}
        </Link>
        <span className="font-mono text-sm text-stone-600">{app.appNo}</span>
        <span className="font-semibold">
          {app.farmer.name} · {villageLabel(app.farmer.village, locale)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <StatusChip status={app.status} />
        <span className="text-sm font-semibold text-stone-600">{t("officerFile.inStep", { days: app.daysInStep })}</span>
      </div>
    </div>
  );
}

async function PaymentCalc({ app }: { app: ApplicationDetailDto }) {
  const t = await getTranslations("payment");
  const ta = await getTranslations("apply");
  const c = app.subsidyCalc;
  return (
    <Card tone="green">
      <h2 className="font-bold text-brand-800">{t("calcTitle")}</h2>
      {c ? (
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-base">
          <dt>{t("bill")}</dt>
          <dd className="text-right font-mono">{money(c.baseAmount)}</dd>
          <dt>{t("rate", { group: c.priority ? ta("priority") : ta("general") })}</dt>
          <dd className="text-right font-mono">
            {c.ratePercent}% = {money(c.rateAmount)}
          </dd>
          <dt>{t("ceiling")}</dt>
          <dd className="text-right font-mono">{money(c.ceiling)}</dd>
          <dt className="border-t border-brand-200 py-1 font-bold">{t("payable")}</dt>
          <dd className="border-t border-brand-200 py-1 text-right font-mono text-xl font-bold">{money(c.subsidy)}</dd>
        </dl>
      ) : (
        <p>{t("noCalc")}</p>
      )}
    </Card>
  );
}

async function InspectionSummary({ app }: { app: ApplicationDetailDto }) {
  const t = await getTranslations();
  const i = app.inspection;
  if (!i) return null;
  return (
    <Card>
      <SectionTitle>{t("inspection.title")}</SectionTitle>
      <ul className="flex flex-col gap-1 text-sm">
        {CHECKLIST_KEYS.map((k) => (
          <li key={k} className="flex justify-between gap-2">
            <span>{t(`inspection.checklist.${k}`)}</span>
            <span className="font-semibold">{i.checklist[k] === null ? "—" : i.checklist[k] ? t("common.yes") : t("common.no")}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm">
        {t("inspection.serial")}: <span className="font-mono">{i.serialNumber ?? "—"}</span> · {t("inspection.billAmount")}: {money(i.confirmedBillAmount)}
      </p>
      {i.reportMr ? <p className="whitespace-pre-wrap rounded-lg bg-stone-50 px-3 py-2 text-sm">{i.reportMr}</p> : null}
    </Card>
  );
}

export default async function OfficerFilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [app, events] = await Promise.all([getApplication(id), getEvents(id)]);
  const t = await getTranslations();
  const s = app.status;
  const history = (
    <details className="rounded-xl border border-stone-200 bg-white px-4 py-3" open={s !== "DOCUMENT_SCRUTINY" && s !== "PAYMENT_RECOMMENDATION"}>
      <summary className="min-h-9 font-bold">{t("officerFile.history")}</summary>
      <div className="py-3">
        <Timeline events={events} viewer="OFFICER" />
      </div>
    </details>
  );

  if (s === "DOCUMENT_SCRUTINY") {
    return (
      <main className="flex w-full flex-1 flex-col">
        <div className="flex w-full max-w-7xl flex-col gap-4 self-center px-4 py-4">
          <FileHeader app={app} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="flex flex-col gap-4 lg:order-2">
              <AiPanel applicationId={app.id} kind="DOC_SCRUTINY" slot="DOC_SCRUTINY" initial={app.ai.DOC_SCRUTINY ?? null} autoRun />
            </div>
            <div className="flex min-w-0 flex-col gap-4 lg:order-1">
              <FileSummary app={app} />
              <Card>
                <SectionTitle>{t("officerFile.documents")}</SectionTitle>
                <DocViewer applicationId={app.id} documents={app.documents} />
              </Card>
            </div>
          </div>
          {history}
        </div>
        <OfficerActions
          applicationId={app.id}
          status="DOCUMENT_SCRUTINY"
          allowedActions={app.allowedActions}
          slot="DOC_SCRUTINY"
          initialAi={app.ai.DOC_SCRUTINY ?? null}
          amount={app.subsidyCalc?.subsidy ?? app.indicativeSubsidy}
          redoChoices={requiredDocumentKinds(app.component.tractorDrawn)}
        />
      </main>
    );
  }

  if (s === "PAYMENT_RECOMMENDATION") {
    return (
      <main className="flex w-full flex-1 flex-col">
        <div className="flex w-full max-w-7xl flex-col gap-4 self-center px-4 py-4">
          <FileHeader app={app} />
          <h1 className="text-xl font-bold">{t("payment.title")}</h1>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="flex flex-col gap-4 lg:order-2">
              <PaymentCalc app={app} />
              <AiPanel applicationId={app.id} kind="PAYMENT" slot="PAYMENT" initial={app.ai.PAYMENT ?? null} autoRun title={t("ai.paymentSummary")} />
            </div>
            <div className="flex min-w-0 flex-col gap-4 lg:order-1">
              <InspectionSummary app={app} />
              <FileSummary app={app} />
              <Card>
                <SectionTitle>{t("officerFile.documents")}</SectionTitle>
                <DocViewer applicationId={app.id} documents={app.documents} />
              </Card>
            </div>
          </div>
          {history}
        </div>
        <OfficerActions
          applicationId={app.id}
          status="PAYMENT_RECOMMENDATION"
          allowedActions={app.allowedActions}
          slot="PAYMENT"
          initialAi={app.ai.PAYMENT ?? null}
          amount={app.subsidyCalc?.subsidy ?? null}
        />
      </main>
    );
  }

  return (
    <main className="flex w-full flex-1 flex-col">
      <div className="flex w-full max-w-5xl flex-col gap-4 self-center px-4 py-4">
        <FileHeader app={app} />
        {s === "SPOT_INSPECTION" ? (
          <Card tone="blue">
            <p>{t("officerFile.inspectionIntro")}</p>
            <ButtonLink href={`/officer/applications/${app.id}/inspection`}>{t("officerFile.startInspection")}</ButtonLink>
          </Card>
        ) : (
          <Card tone="grey">
            <p>{t("officerFile.readOnlyNote")}</p>
          </Card>
        )}
        {s === "FUND_DISBURSED" ? <PaymentCalc app={app} /> : null}
        <FileSummary app={app} />
        <InspectionSummary app={app} />
        <Card>
          <SectionTitle>{t("officerFile.documents")}</SectionTitle>
          <DocViewer applicationId={app.id} documents={app.documents} />
        </Card>
        {history}
      </div>
    </main>
  );
}
