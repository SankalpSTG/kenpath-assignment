import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CATEGORY_LABELS, talukaLabel, villageLabel } from "@kya/shared";
import { ApplyForm } from "@/components/ApplyForm";
import { Card, PageShell } from "@/components/ui";
import { currentLocale } from "@/i18n/request";
import { getComponents, getMe } from "@/lib/api";

export default async function ApplyPage() {
  const [me, components] = await Promise.all([getMe(), getComponents()]);
  if (me.role !== "FARMER") notFound();
  const t = await getTranslations();
  const locale = await currentLocale();
  const p = me.farmer;
  return (
    <PageShell narrow>
      <h1 className="text-2xl font-bold text-brand-800">{t("apply.title")}</h1>
      <Card tone="grey">
        <h2 className="text-sm font-semibold text-stone-600">{t("apply.profileBox")}</h2>
        <p className="text-lg font-bold">
          {p.name} · {villageLabel(p.village, locale)}, {talukaLabel(p.taluka, locale)}
        </p>
        <p className="text-sm text-stone-700">
          {t("common.aadhaarLast4")}: <span className="font-mono">{p.aadhaarMasked}</span> · {p.totalAreaHa.toFixed(2)} {t("common.hectare")} ·{" "}
          {p.isSmallMarginal ? t("common.smallMarginal") : t("common.notSmallMarginal")} · {CATEGORY_LABELS[p.category][locale]}
        </p>
      </Card>
      <Card>
        <ApplyForm components={components} profile={p} />
      </Card>
    </PageShell>
  );
}
