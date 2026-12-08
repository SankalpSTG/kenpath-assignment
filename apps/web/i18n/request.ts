import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { LANG_COOKIE } from "@kya/shared";

export type Locale = "mr" | "en";

export async function currentLocale(): Promise<Locale> {
  const store = await cookies();
  return store.get(LANG_COOKIE)?.value === "en" ? "en" : "mr";
}

export default getRequestConfig(async () => {
  const locale = await currentLocale();
  const messages = (await import(`../messages/${locale}.json`)).default as Record<string, unknown>;
  return { locale, messages, timeZone: "Asia/Kolkata" };
});
