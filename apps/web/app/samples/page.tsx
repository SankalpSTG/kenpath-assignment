import { getTranslations } from "next-intl/server";
import { Card, PageShell } from "@/components/ui";

const FILES = [
  { name: "quotation-rv6.png", key: "quotation" },
  { name: "test-report-rv6.png", key: "testReport" },
  { name: "tractor-rc.png", key: "rc" },
  { name: "invoice-rv6.png", key: "invoice" },
  { name: "test-report-rv6x-wrong-model.png", key: "testReportWrong" },
  { name: "quotation-no-gstin.png", key: "quotationNoGstin" },
  { name: "invoice-ramesh-rv6.png", key: "invoiceRamesh" },
] as const;

/** Public page: sample documents (stamped "नमुना / SAMPLE") reviewers can save and upload. */
export default async function SamplesPage() {
  const t = await getTranslations("samples");
  return (
    <PageShell narrow>
      <div className="flex flex-col gap-4 py-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-brand-800">{t("title")}</h1>
          <p className="text-sm text-stone-600">{t("intro")}</p>
        </div>
        <Card>
          <ul className="flex flex-col gap-2">
            {FILES.map((f) => (
              <li key={f.name}>
                <a
                  href={`/samples/file/${f.name}`}
                  download={f.name}
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-stone-200 px-3 py-2 hover:bg-stone-50"
                >
                  <span className="font-semibold text-stone-800">{t(`files.${f.key}`)}</span>
                  <span className="text-xs text-stone-500">{f.name}</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </PageShell>
  );
}
