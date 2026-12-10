import { getTranslations } from "next-intl/server";
import { Card, PageShell } from "@/components/ui";
import { getMeOptional } from "@/lib/api";

/** Made out to the logged-in farmer (their name, village, taluka): see apps/api/src/samples/samples.ts. */
const MY_FILES = [
  { name: "my-quotation.png", key: "myQuotation" },
  { name: "my-test-report.png", key: "myTestReport" },
  { name: "my-tractor-rc.png", key: "myRc" },
  { name: "my-invoice.png", key: "myInvoice" },
  { name: "my-test-report-wrong-model.png", key: "myTestReportWrong" },
] as const;

const FILES = [
  { name: "quotation-rv6.png", key: "quotation" },
  { name: "test-report-rv6.png", key: "testReport" },
  { name: "tractor-rc.png", key: "rc" },
  { name: "invoice-rv6.png", key: "invoice" },
  { name: "machine-photo.png", key: "machinePhoto" },
  { name: "test-report-rv6x-wrong-model.png", key: "testReportWrong" },
  { name: "quotation-no-gstin.png", key: "quotationNoGstin" },
  { name: "invoice-ramesh-rv6.png", key: "invoiceRamesh" },
] as const;

function FileList({ files, base }: { files: readonly { name: string; label: string }[]; base: string }) {
  return (
    <ul className="flex flex-col gap-2">
      {files.map((f) => (
        <li key={f.name}>
          <a
            href={`${base}/${f.name}`}
            download={f.name}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-stone-200 px-3 py-2 hover:bg-stone-50"
          >
            <span className="font-semibold text-stone-800">{f.label}</span>
            <span className="text-xs text-stone-500">{f.name}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Renders **bold** spans (button and field names) in a guide step. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\*\*(.+?)\*\*/g).map((chunk, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold text-stone-950">
            {chunk}
          </strong>
        ) : (
          chunk
        ),
      )}
    </>
  );
}

interface GuidePart {
  title: string;
  steps: string[];
}

/** Public page: the step-by-step demo guide and the sample documents (stamped "नमुना / SAMPLE"). */
export default async function SamplesPage() {
  const t = await getTranslations("samples");
  const me = await getMeOptional();
  const farmerName = me?.role === "FARMER" ? me.name : null;
  const guide = t.raw("guide.parts") as GuidePart[];
  return (
    <PageShell>
      <div className="flex w-full max-w-3xl flex-col gap-6 self-center">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-brand-800">{t("title")}</h1>
          <p className="text-sm text-stone-600">{t("intro")}</p>
          <a href="#guide" className="cursor-pointer text-sm font-semibold text-brand-700 underline">
            {t("guideLink")}
          </a>
        </div>

        <Card tone={farmerName ? "green" : "default"}>
          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-bold text-brand-800">{t("mine.title")}</h2>
            {farmerName ? (
              <>
                <p className="text-sm text-stone-700">{t("mine.intro", { name: farmerName })}</p>
                <FileList base="/samples/mine" files={MY_FILES.map((f) => ({ name: f.name, label: t(`files.${f.key}`) }))} />
              </>
            ) : (
              <p className="text-sm text-stone-700">{t("mine.loginHint")}</p>
            )}
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-bold text-brand-800">{t("demoFiles.title")}</h2>
            <p className="text-sm text-stone-700">{t("demoFiles.intro")}</p>
            <FileList base="/samples/file" files={FILES.map((f) => ({ name: f.name, label: t(`files.${f.key}`) }))} />
          </div>
        </Card>

        <section id="guide" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-bold text-brand-800">{t("guide.title")}</h2>
            <p className="text-sm text-stone-600">
              <Rich text={t.raw("guide.intro") as string} />
            </p>
          </div>
          {guide.map((part, i) => (
            <Card key={part.title}>
              <div className="flex flex-col gap-2">
                <h3 className="font-bold text-stone-900">
                  {i + 1}. {part.title}
                </h3>
                <ol className="flex list-decimal flex-col gap-1.5 px-5 text-sm text-stone-800">
                  {part.steps.map((s) => (
                    <li key={s}>
                      <Rich text={s} />
                    </li>
                  ))}
                </ol>
              </div>
            </Card>
          ))}
        </section>
      </div>
    </PageShell>
  );
}
