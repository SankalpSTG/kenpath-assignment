import type { Action, ActorRole, DocumentKind, EventType, Status, WaitingOn } from "./enums";

/**
 * The state machine as data (Dev doc C1). WorkflowService in the api is the only code that
 * applies it; the web reads it to decide which buttons to show.
 */
export interface Transition {
  from: readonly Status[];
  action: Action;
  actor: ActorRole;
  to: Status;
  /** Events written, in order. Resubmission variants are chosen by the service (see resubmitEvent). */
  events: readonly EventType[];
  /** Human-readable guard, for documentation; enforced in WorkflowService. */
  guard: string;
}

export const TRANSITIONS: readonly Transition[] = [
  { from: ["WAITLISTED"], action: "SELECT", actor: "SYSTEM", to: "PENDING_DOCUMENT_UPLOAD", events: ["SELECTED"], guard: "taluka target slot free" },
  { from: ["PENDING_DOCUMENT_UPLOAD", "DOCUMENTS_SENT_BACK"], action: "SUBMIT_DOCUMENTS", actor: "FARMER", to: "DOCUMENT_SCRUTINY", events: ["DOCUMENTS_SUBMITTED"], guard: "required kinds uploaded; redoKinds re-uploaded after a send back" },
  { from: ["DOCUMENT_SCRUTINY"], action: "FORWARD", actor: "OFFICER", to: "PENDING_INVOICE_UPLOAD", events: ["FORWARDED", "PRESANCTION_ISSUED"], guard: "none" },
  { from: ["DOCUMENT_SCRUTINY"], action: "SEND_BACK", actor: "OFFICER", to: "DOCUMENTS_SENT_BACK", events: ["SENT_BACK"], guard: "reason, redoKinds >= 1" },
  { from: ["PENDING_INVOICE_UPLOAD", "INVOICE_SENT_BACK"], action: "SUBMIT_INVOICE", actor: "FARMER", to: "SPOT_INSPECTION", events: ["INVOICE_SUBMITTED"], guard: "INVOICE uploaded (new version if sent back)" },
  { from: ["SPOT_INSPECTION"], action: "FORWARD", actor: "OFFICER", to: "PAYMENT_RECOMMENDATION", events: ["INSPECTION_RECORDED", "FORWARDED"], guard: "photo with location, checklist complete, serial, report, confirmed bill amount" },
  { from: ["SPOT_INSPECTION"], action: "SEND_BACK", actor: "OFFICER", to: "INVOICE_SENT_BACK", events: ["SENT_BACK"], guard: "reason" },
  { from: ["PAYMENT_RECOMMENDATION"], action: "APPROVE_PAYMENT", actor: "OFFICER", to: "FUND_DISBURSED", events: ["PAYMENT_APPROVED", "FUND_DISBURSED"], guard: "none" },
  { from: ["PAYMENT_RECOMMENDATION"], action: "RETURN_TO_INSPECTION", actor: "OFFICER", to: "SPOT_INSPECTION", events: ["RETURNED_TO_INSPECTION"], guard: "reason" },
  { from: ["DOCUMENT_SCRUTINY", "SPOT_INSPECTION", "PAYMENT_RECOMMENDATION"], action: "REJECT", actor: "OFFICER", to: "REJECTED", events: ["REJECTED"], guard: "reason, rejectCode" },
  { from: ["PENDING_DOCUMENT_UPLOAD", "DOCUMENTS_SENT_BACK"], action: "LAPSE_DOCS", actor: "SYSTEM", to: "SLA_CANCELLED", events: ["SLA_CANCELLED"], guard: "now > docsDueAt" },
  { from: ["PENDING_INVOICE_UPLOAD", "INVOICE_SENT_BACK"], action: "LAPSE_PRESANCTION", actor: "SYSTEM", to: "PRESANCTION_LAPSED", events: ["PRESANCTION_LAPSED"], guard: "now > presanctionValidUntil" },
  { from: ["WAITLISTED", "PENDING_DOCUMENT_UPLOAD", "DOCUMENTS_SENT_BACK"], action: "CANCEL", actor: "FARMER", to: "CANCELLED_BY_APPLICANT", events: ["CANCELLED_BY_APPLICANT"], guard: "none" },
];

export function findTransition(from: Status, action: Action, actor: ActorRole): Transition | undefined {
  return TRANSITIONS.find((t) => t.action === action && t.actor === actor && t.from.includes(from));
}

export function allowedActions(status: Status, actor: ActorRole): Action[] {
  return TRANSITIONS.filter((t) => t.actor === actor && t.from.includes(status)).map((t) => t.action);
}

/** Actions that must carry a reason (min REASON_MIN_LENGTH chars). */
export const REASON_REQUIRED: readonly Action[] = ["SEND_BACK", "REJECT", "RETURN_TO_INSPECTION"];

export const TERMINAL_STATUSES: readonly Status[] = [
  "FUND_DISBURSED",
  "REJECTED",
  "SLA_CANCELLED",
  "PRESANCTION_LAPSED",
  "CANCELLED_BY_APPLICANT",
];

/** Statuses that hold a taluka target slot (selected and not finished badly). */
export const SLOT_FREEING_STATUSES: readonly Status[] = ["REJECTED", "SLA_CANCELLED", "PRESANCTION_LAPSED", "CANCELLED_BY_APPLICANT"];

export const OFFICER_STEP_STATUSES = ["DOCUMENT_SCRUTINY", "SPOT_INSPECTION", "PAYMENT_RECOMMENDATION"] as const;
export type OfficerStepStatus = (typeof OFFICER_STEP_STATUSES)[number];

export const WAITING_ON_FARMER_STATUSES: readonly Status[] = [
  "PENDING_DOCUMENT_UPLOAD",
  "DOCUMENTS_SENT_BACK",
  "PENDING_INVOICE_UPLOAD",
  "INVOICE_SENT_BACK",
];

export function waitingOn(status: Status): WaitingOn {
  if (status === "WAITLISTED") return "SYSTEM";
  if (WAITING_ON_FARMER_STATUSES.includes(status)) return "FARMER";
  if ((OFFICER_STEP_STATUSES as readonly Status[]).includes(status)) return "OFFICER";
  return "NONE";
}

/** Document kinds a farmer may upload in a status (officer: INSPECTION_PHOTO in SPOT_INSPECTION). */
export function uploadableKinds(status: Status, role: "FARMER" | "OFFICER", tractorDrawn: boolean): DocumentKind[] {
  if (role === "FARMER") {
    if (status === "PENDING_DOCUMENT_UPLOAD" || status === "DOCUMENTS_SENT_BACK") {
      return tractorDrawn ? ["QUOTATION", "TEST_REPORT", "TRACTOR_RC"] : ["QUOTATION", "TEST_REPORT"];
    }
    if (status === "PENDING_INVOICE_UPLOAD" || status === "INVOICE_SENT_BACK") return ["INVOICE"];
    return [];
  }
  return status === "SPOT_INSPECTION" ? ["INSPECTION_PHOTO"] : [];
}

/** Required kinds for the farmer's documents submission. */
export function requiredDocumentKinds(tractorDrawn: boolean): DocumentKind[] {
  return tractorDrawn ? ["QUOTATION", "TEST_REPORT", "TRACTOR_RC"] : ["QUOTATION", "TEST_REPORT"];
}

/** Which officer step uses which AI slot(s). */
export const STEP_AI_SLOTS: Record<OfficerStepStatus, readonly ("DOC_SCRUTINY" | "INSPECTION_INVOICE" | "INSPECTION_REPORT" | "PAYMENT")[]> = {
  DOCUMENT_SCRUTINY: ["DOC_SCRUTINY"],
  SPOT_INSPECTION: ["INSPECTION_INVOICE", "INSPECTION_REPORT"],
  PAYMENT_RECOMMENDATION: ["PAYMENT"],
};
