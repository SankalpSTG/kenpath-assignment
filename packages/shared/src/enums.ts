/** Application status codes. Each maps to a MahaDBT farmer-dashboard status (PRD section 4/6). */
export const STATUSES = [
  "WAITLISTED",
  "PENDING_DOCUMENT_UPLOAD",
  "DOCUMENT_SCRUTINY",
  "DOCUMENTS_SENT_BACK",
  "PENDING_INVOICE_UPLOAD",
  "SPOT_INSPECTION",
  "INVOICE_SENT_BACK",
  "PAYMENT_RECOMMENDATION",
  "FUND_DISBURSED",
  "REJECTED",
  "SLA_CANCELLED",
  "PRESANCTION_LAPSED",
  "CANCELLED_BY_APPLICANT",
] as const;
export type Status = (typeof STATUSES)[number];

export const ROLES = ["FARMER", "OFFICER"] as const;
export type Role = (typeof ROLES)[number];

export const ACTOR_ROLES = ["FARMER", "OFFICER", "SYSTEM"] as const;
export type ActorRole = (typeof ACTOR_ROLES)[number];

export const DOCUMENT_KINDS = ["QUOTATION", "TEST_REPORT", "TRACTOR_RC", "INVOICE", "INSPECTION_PHOTO"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const AI_KINDS = ["DOC_SCRUTINY", "INSPECTION", "PAYMENT"] as const;
export type AiKind = (typeof AI_KINDS)[number];

export const INSPECTION_PARTS = ["INVOICE", "REPORT"] as const;
export type InspectionPart = (typeof INSPECTION_PARTS)[number];

/** A single AI result slot shown on a file. INSPECTION has two parts. */
export const AI_SLOTS = ["DOC_SCRUTINY", "INSPECTION_INVOICE", "INSPECTION_REPORT", "PAYMENT"] as const;
export type AiSlot = (typeof AI_SLOTS)[number];

export const CATEGORIES = ["GENERAL", "OBC", "SC", "ST", "VJNT", "SBC", "EWS"] as const;
export type Category = (typeof CATEGORIES)[number];

export const GENDERS = ["F", "M", "O"] as const;
export type Gender = (typeof GENDERS)[number];

/** Every action that can change an application's status. */
export const ACTIONS = [
  // system
  "SELECT",
  "LAPSE_DOCS",
  "LAPSE_PRESANCTION",
  // farmer
  "SUBMIT_DOCUMENTS",
  "SUBMIT_INVOICE",
  "CANCEL",
  // officer
  "FORWARD",
  "SEND_BACK",
  "REJECT",
  "APPROVE_PAYMENT",
  "RETURN_TO_INSPECTION",
] as const;
export type Action = (typeof ACTIONS)[number];

export const OFFICER_ACTIONS = ["FORWARD", "SEND_BACK", "REJECT", "APPROVE_PAYMENT", "RETURN_TO_INSPECTION"] as const;
export type OfficerAction = (typeof OFFICER_ACTIONS)[number];

export const EVENT_TYPES = [
  "APPLIED",
  "FEE_PAID",
  "SELECTED",
  "WAITLISTED",
  "DOCUMENT_UPLOADED",
  "DOCUMENTS_SUBMITTED",
  "DOCUMENTS_RESUBMITTED",
  "FORWARDED",
  "PRESANCTION_ISSUED",
  "SENT_BACK",
  "INVOICE_SUBMITTED",
  "INVOICE_RESUBMITTED",
  "INSPECTION_RECORDED",
  "RETURNED_TO_INSPECTION",
  "PAYMENT_APPROVED",
  "FUND_DISBURSED",
  "REJECTED",
  "SLA_CANCELLED",
  "PRESANCTION_LAPSED",
  "CANCELLED_BY_APPLICANT",
  "AI_SUGGESTION_READY",
  "AI_SUGGESTION_FAILED",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Events only officers see in the timeline (internal AI output). */
export const OFFICER_ONLY_EVENTS: readonly EventType[] = ["AI_SUGGESTION_READY", "AI_SUGGESTION_FAILED"];

export const REJECT_CODES = [
  "INELIGIBLE_CATEGORY",
  "PRIOR_BENEFIT",
  "UNAPPROVED_MODEL",
  "FALSE_DOCUMENTS",
  "MACHINE_NOT_FOUND",
  "OTHER",
] as const;
export type RejectCode = (typeof REJECT_CODES)[number];

export const AI_DISPOSITIONS = ["USED", "EDITED", "IGNORED"] as const;
export type AiDisposition = (typeof AI_DISPOSITIONS)[number];

export const QUEUE_TABS = ["DOCUMENT_SCRUTINY", "SPOT_INSPECTION", "PAYMENT_RECOMMENDATION", "WAITING_ON_FARMER"] as const;
export type QueueTab = (typeof QUEUE_TABS)[number];

export const QUEUE_FLAGS = ["AI_ISSUE", "RESUBMITTED", "OVERDUE", "DUE_SOON"] as const;
export type QueueFlag = (typeof QUEUE_FLAGS)[number];

export const WAITING_ON = ["FARMER", "OFFICER", "SYSTEM", "NONE"] as const;
export type WaitingOn = (typeof WAITING_ON)[number];
