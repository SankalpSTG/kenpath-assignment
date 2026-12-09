import { DAY_MS } from "@kya/shared";

export const addDays = (d: Date, days: number): Date => new Date(d.getTime() + days * DAY_MS);
export const daysBetween = (from: Date, to: Date): number => Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY_MS));
export const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

/** India Standard Time (UTC+05:30, no DST). Calendar dates and years in this app are IST. */
const IST_OFFSET_MS = 330 * 60_000;
export const istYear = (d: Date): number => new Date(d.getTime() + IST_OFFSET_MS).getUTCFullYear();
/** YYYY-MM-DD of the IST calendar day. */
export const istDate = (d: Date): string => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
/** "YYYY-MM-DD HH:MM IST" for facts sent to the AI, so its dates match what the officer sees. */
export const istDateTime = (d: Date): string => `${new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ")} IST`;
