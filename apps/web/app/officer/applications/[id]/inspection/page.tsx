import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { villageLabel } from "@kya/shared";
import { DocViewer } from "@/components/DocViewer";
import { InspectionForm } from "@/components/InspectionForm";
import { Card, SectionTitle } from "@/components/ui";
import { currentLocale } from "@/i18n/request";
import { getApplication, getEvents } from "@/lib/api";
import { Timeline } from "@/components/Timeline";
import { componentName } from "@/lib/labels";

export default async function InspectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [app, events] = await Promise.all([getApplication(id), getEvents(id)]);
  if (app.status !== "SPOT_INSPECTION") redirect(`/officer/applications/${app.id}`);
  const t = await getTranslations();
  const locale = await currentLocale();
  const photos = app.documents.filter((d) => d.kind === "INSPECTION_PHOTO" && d.state === "UPLOADED" && !d.supersededAt);
  const survey = app.farmer.landParcels.map((p) => p.surveyNo).join(", ");

  return (
    <main className="flex w-full flex-1 flex-col">
      <div className="flex w-full max-w-2xl flex-col gap-4 self-center px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{t("inspection.title")}</h1>
          <Link href={`/officer/applications/${app.id}`} className="font-semibold text-brand-700">
            {t("inspection.backToFile")}
          </Link>
        </div>
        <p className="text-base">
          <span className="font-semibold">{app.farmer.name}</span> · {villageLabel(app.farmer.village, locale)} · {t("officerFile.survey", { no: survey })}
          <br />
          <span className="text-sm text-stone-700">
            {t("common.mobile")}: <span className="font-mono">{app.farmer.mobile}</span> · {t("common.aadhaarLast4")}:{" "}
            <span className="font-mono">{app.farmer.aadhaarMasked}</span>
          </span>
          <br />
          <span className="text-sm text-stone-600">
            {componentName(app.component, locale)} · <span className="font-mono">{app.appNo}</span> · <span className="font-mono">{app.presanctionNo}</span>
          </span>
        </p>
        <InspectionForm
          applicationId={app.id}
          allowedActions={app.allowedActions}
          inspection={app.inspection}
          photos={photos}
          invoiceAi={app.ai.INSPECTION_INVOICE ?? null}
          reportAi={app.ai.INSPECTION_REPORT ?? null}
        />
        <Card>
          <SectionTitle>{t("officerFile.documents")}</SectionTitle>
          <DocViewer applicationId={app.id} documents={app.documents} />
        </Card>
        <details className="rounded-xl border border-stone-200 bg-white px-4 py-3">
          <summary className="min-h-9 font-bold">{t("officerFile.history")}</summary>
          <div className="py-3">
            <Timeline events={events} viewer="OFFICER" />
          </div>
        </details>
      </div>
    </main>
  );
}
