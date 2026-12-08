import Link from "next/link";
import { getTranslations } from "next-intl/server";

export async function Footer() {
  const t = await getTranslations("footer");
  const ts = await getTranslations("samples");
  return (
    <footer className="no-print flex flex-col border-t border-stone-200 bg-white">
      <div className="flex w-full max-w-6xl flex-col gap-1 self-center px-4 py-4 text-xs text-stone-500">
        <p>{t("note")}</p>
        <p>{t("credit")}</p>
        <Link href="/samples" className="cursor-pointer self-start font-semibold text-brand-700 underline">
          {ts("link")}
        </Link>
      </div>
    </footer>
  );
}
