import { getTranslations } from "next-intl/server";
import { CATEGORY_LABELS, GENDER_LABELS, talukaLabel, villageLabel, type ApplicationDetailDto } from "@kya/shared";
import { currentLocale } from "@/i18n/request";
import { money } from "@/lib/format";
import { componentPath } from "@/lib/labels";
import { Card } from "./ui";

/** Farmer profile + application fields (category and land drive rate and eligibility). */
export async function FileSummary({ app }: { app: ApplicationDetailDto }) {
  const t = await getTranslations();
  const locale = await currentLocale();
  const f = app.farmer;
  const land = f.landParcels.map((p) => `${t("officerFile.survey", { no: p.surveyNo })} (${p.areaHa} ${t("common.hectare")})`).join(", ");
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold text-stone-500">{t("officerFile.farmerSection")}</h3>
        <p className="font-semibold">
          {f.name} · {villageLabel(f.village, locale)}, {talukaLabel(f.taluka, locale)} · <span className="font-mono">{f.mobile}</span>
        </p>
        <p className="text-sm text-stone-700">
          {t("common.aadhaarLast4")}: <span className="font-mono">{f.aadhaarMasked}</span>
        </p>
        <p className="text-sm text-stone-700">
          {CATEGORY_LABELS[f.category][locale]} · {GENDER_LABELS[f.gender][locale]} · {f.isSmallMarginal ? t("common.smallMarginal") : t("common.notSmallMarginal")} ·{" "}
          {f.totalAreaHa.toFixed(2)} {t("common.hectare")}
        </p>
        <p className="text-sm text-stone-600">
          {t("officerFile.land")}: {land} · {t("officerFile.bank")}: <span className="font-mono">{f.bankMasked}</span>
        </p>
      </div>
      <div className="flex flex-col gap-1 border-t border-stone-100 py-2">
        <h3 className="text-sm font-semibold text-stone-500">{t("officerFile.applicationSection")}</h3>
        <p className="text-sm">{componentPath(app.component, locale)}</p>
        <p className="flex flex-wrap gap-x-3 text-sm text-stone-700">
          {app.indicativeSubsidy !== null ? <span>{t("officerFile.indicative", { amount: money(app.indicativeSubsidy) })}</span> : null}
          {app.presanctionNo ? <span className="font-mono">{t("officerFile.presanction", { no: app.presanctionNo })}</span> : null}
          {app.sendBackCount > 0 ? <span className="font-semibold text-amber-800">{t("officerFile.sendBacks", { count: app.sendBackCount })}</span> : null}
        </p>
        {app.lastSendBack ? (
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-stone-600">{t("officerFile.lastSendBack")}</span>
            <blockquote className="rounded-lg border-l-4 border-amber-400 bg-amber-50 px-3 py-1">{app.lastSendBack.reasonMr}</blockquote>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
