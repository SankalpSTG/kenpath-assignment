import { getTranslations } from "next-intl/server";
import { SignupForm } from "@/components/SignupForm";
import { Card, PageShell } from "@/components/ui";

export default async function SignupPage() {
  const t = await getTranslations("signup");
  return (
    <PageShell narrow>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-brand-800">{t("title")}</h1>
        <p className="text-sm text-stone-600">{t("subtitle")}</p>
      </div>
      <Card>
        <SignupForm />
      </Card>
    </PageShell>
  );
}
