import { getTranslations } from "next-intl/server";
import { ButtonLink, PageShell } from "@/components/ui";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <PageShell narrow>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
        <span className="text-6xl font-bold text-brand-700">404</span>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-stone-600">{t("body")}</p>
        <ButtonLink href="/">{t("home")}</ButtonLink>
      </div>
    </PageShell>
  );
}
