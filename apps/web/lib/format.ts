import type { Locale } from "@/i18n/request";
import { DAY_MS } from "@kya/shared";

const TZ = "Asia/Kolkata";

/** ₹ with en-IN grouping, Latin digits in both languages. */
export function money(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function tag(locale: Locale): string {
  return locale === "mr" ? "mr-IN-u-nu-latn" : "en-IN";
}

export function shortDate(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(tag(locale), { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso));
}

export function fullDate(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(tag(locale), { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso));
}

export function dateTime(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(tag(locale), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TZ,
  }).format(new Date(iso));
}

/** Whole days left until a deadline (ceil). Negative when past. */
export function daysLeft(iso: string, now: number = Date.now()): number {
  return Math.ceil((new Date(iso).getTime() - now) / DAY_MS);
}

export function fileSize(bytes: number): { unit: "kb" | "mb"; size: string } {
  if (bytes < 1024 * 1024) return { unit: "kb", size: String(Math.max(1, Math.round(bytes / 1024))) };
  return { unit: "mb", size: (bytes / (1024 * 1024)).toFixed(1) };
}
