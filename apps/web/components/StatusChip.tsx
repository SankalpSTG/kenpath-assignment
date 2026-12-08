import { getTranslations } from "next-intl/server";
import type { Status } from "@kya/shared";

const TONE: Record<Status, string> = {
  WAITLISTED: "bg-stone-100 text-stone-700 border-stone-300",
  PENDING_DOCUMENT_UPLOAD: "bg-amber-100 text-amber-900 border-amber-300",
  DOCUMENT_SCRUTINY: "bg-sky-100 text-sky-900 border-sky-300",
  DOCUMENTS_SENT_BACK: "bg-amber-100 text-amber-900 border-amber-300",
  PENDING_INVOICE_UPLOAD: "bg-amber-100 text-amber-900 border-amber-300",
  SPOT_INSPECTION: "bg-sky-100 text-sky-900 border-sky-300",
  INVOICE_SENT_BACK: "bg-amber-100 text-amber-900 border-amber-300",
  PAYMENT_RECOMMENDATION: "bg-sky-100 text-sky-900 border-sky-300",
  FUND_DISBURSED: "bg-brand-100 text-brand-800 border-brand-200",
  REJECTED: "bg-red-100 text-red-800 border-red-300",
  SLA_CANCELLED: "bg-red-100 text-red-800 border-red-300",
  PRESANCTION_LAPSED: "bg-red-100 text-red-800 border-red-300",
  CANCELLED_BY_APPLICANT: "bg-stone-100 text-stone-700 border-stone-300",
};

export async function StatusChip({ status }: { status: Status }) {
  const t = await getTranslations("status");
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-0.5 text-sm font-semibold ${TONE[status]}`}>{t(status)}</span>
  );
}
