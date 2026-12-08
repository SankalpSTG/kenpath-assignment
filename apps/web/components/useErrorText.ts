"use client";

import { useTranslations } from "next-intl";
import type { ErrorKey } from "@kya/shared";

/** Translate an api messageKey (never show raw English errors in Marathi mode). */
export function useErrorText(): (key: ErrorKey) => string {
  const t = useTranslations("error");
  return (key) => (t.has(key) ? t(key) : t("common.internal"));
}
