import { z } from "zod";
import {
  CATEGORIES,
  DOCUMENT_KINDS,
  GENDERS,
  OFFICER_ACTIONS,
  REJECT_CODES,
  type Action,
  type ActorRole,
  type AiDisposition,
  type AiKind,
  type AiSlot,
  type Category,
  type DocumentKind,
  type EventType,
  type Gender,
  type InspectionPart,
  type QueueFlag,
  type RejectCode,
  type Status,
  type WaitingOn,
} from "./enums";
import { aadhaarDigits, isValidAadhaar, UPLOAD_MAX_BYTES, UPLOAD_MIME_TYPES, VILLAGES, type SubsidyCalc } from "./constants";
import type { DocScrutinyResult, InspectionInvoiceResult, InspectionReportResult, PaymentResult } from "./ai-schemas";

/*
 * API contract (all paths under the api's global prefix /api; called only by the web server,
 * which forwards the kya_session cookie). Dev doc C2.
 *
 *  POST /auth/farmer/signup        SignupInput            -> 201 SignupResponse
 *  POST /auth/farmer/otp           OtpRequestInput        -> 200 OtpRequestResponse
 *  POST /auth/farmer/verify        OtpVerifyInput         -> 204 + Set-Cookie kya_session
 *  POST /auth/officer/login        OfficerLoginInput      -> 204 + Set-Cookie kya_session
 *  POST /auth/logout                                      -> 204 (clears cookie)
 *  GET  /me                                               -> MeDto
 *  GET  /master/components                                -> ComponentDto[]
 *  POST /applications              CreateApplicationInput -> 201 { id, appNo, status, waitlistPosition }
 *  GET  /applications/mine                                -> AppCardDto[]
 *  POST /applications/:id/cancel   { expectedStatus }     -> { status }
 *  GET  /applications/:id                                 -> ApplicationDetailDto (scoped by role)
 *  GET  /applications/:id/events                          -> EventDto[] (farmer: no AI events)
 *  POST /uploads/sign              UploadSignInput        -> UploadSignResponse
 *  POST /uploads/:documentId/complete                     -> UploadCompleteResponse
 *  GET  /documents/:id/url                                -> DocumentUrlResponse
 *  POST /applications/:id/submit-documents  SubmitInput   -> { status }
 *  POST /applications/:id/submit-invoice    SubmitInput   -> { status }
 *  GET  /officer/counts                                   -> OfficerCountsDto
 *  GET  /officer/queue?tab=&village=&q=                   -> QueueRowDto[]
 *  POST /applications/:id/ai/:kind  AiRequestInput        -> AiSuggestionDto
 *  PUT  /applications/:id/inspection InspectionInput      -> InspectionDto
 *  POST /applications/:id/actions   ActionInput           -> { status, eventId }
 *  POST /internal/deadlines   (Cloud Scheduler OIDC)      -> DeadlineRunResult
 *  GET  /healthz                                          -> { ok: true }
 *
 * Errors: { error: { code, messageKey } } (see ERROR_KEYS). Wrong role / jurisdiction -> 404.
 */

export const SESSION_COOKIE = "kya_session";
export const LANG_COOKIE = "lang";

const villageCodes = VILLAGES.map((v) => v.code) as [string, ...string[]];

// ---------- request schemas ----------

export const LandParcelInput = z.object({
  surveyNo: z.string().trim().min(1).max(20).regex(/^[0-9A-Za-z/\-. ]+$/),
  areaHa: z.number().positive().max(100),
});
export type LandParcel = z.infer<typeof LandParcelInput>;

/** Aadhaar number, spaces allowed; normalised to 12 digits and checksum-validated. */
export const AadhaarSchema = z
  .string()
  .transform((s) => aadhaarDigits(s))
  .refine((d) => isValidAadhaar(d), "Invalid Aadhaar number");
export const SignupInput = z.object({
  aadhaar: AadhaarSchema,
  name: z.string().trim().min(2).max(80).regex(/^[A-Za-z .'-]+$/, "English letters only"),
  mobile: z.string().regex(/^[6-9][0-9]{9}$/),
  village: z.enum(villageCodes),
  gender: z.enum(GENDERS),
  category: z.enum(CATEGORIES),
  isSmallMarginal: z.boolean(),
  ownsTractor: z.boolean(),
  landParcels: z.array(LandParcelInput).min(1).max(10),
});
export type SignupInput = z.infer<typeof SignupInput>;
export interface SignupResponse {
  registered: true;
}

export const OtpRequestInput = z.object({ aadhaar: AadhaarSchema });
export type OtpRequestInput = z.infer<typeof OtpRequestInput>;
export interface OtpRequestResponse {
  sent: true;
  /** Demo only: the OTP that would be sent by SMS. */
  demoOtp: string;
  /** "XXXXXXXX02": tells the farmer which phone the OTP went to (Aadhaar-linked mobile). */
  mobileMasked: string;
}
export const OtpVerifyInput = z.object({ aadhaar: AadhaarSchema, otp: z.string().regex(/^[0-9]{6}$/) });
export type OtpVerifyInput = z.infer<typeof OtpVerifyInput>;
export const OfficerLoginInput = z.object({ loginId: z.string().trim().min(3).max(60), password: z.string().min(1).max(200) });
export type OfficerLoginInput = z.infer<typeof OfficerLoginInput>;

export const CreateApplicationInput = z.object({
  componentId: z.string().min(1),
  declarationAccepted: z.literal(true),
});
export type CreateApplicationInput = z.infer<typeof CreateApplicationInput>;

export const StatusSchema = z.enum([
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
]);

export const CancelInput = z.object({ expectedStatus: StatusSchema });
export type CancelInput = z.infer<typeof CancelInput>;

export const CaptureInput = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(100000),
  capturedAt: z.string().datetime(),
});
export type CaptureInput = z.infer<typeof CaptureInput>;

export const UploadSignInput = z.object({
  applicationId: z.string().min(1),
  kind: z.enum(DOCUMENT_KINDS),
  mimeType: z.enum(UPLOAD_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  fileName: z.string().min(1).max(200),
  capture: CaptureInput.optional(),
});
export type UploadSignInput = z.infer<typeof UploadSignInput>;
export interface UploadSignResponse {
  documentId: string;
  /** Absolute URL (GCS) or a path on the web origin (local driver). PUT the bytes here. */
  uploadUrl: string;
  requiredHeaders: Record<string, string>;
}
export interface UploadCompleteResponse {
  documentId: string;
  kind: DocumentKind;
  version: number;
  sizeBytes: number;
  status: "UPLOADED";
}
export interface DocumentUrlResponse {
  /** Absolute URL (GCS) or a path on the web origin (local driver). */
  url: string;
  mimeType: string;
  expiresAt: string;
}

export const SubmitInput = z.object({
  expectedStatus: StatusSchema,
  noteMr: z.string().trim().max(1000).optional(),
});
export type SubmitInput = z.infer<typeof SubmitInput>;

export const ActionInput = z.object({
  action: z.enum(OFFICER_ACTIONS),
  expectedStatus: StatusSchema,
  reasonMr: z.string().trim().max(2000).optional(),
  rejectCode: z.enum(REJECT_CODES).optional(),
  redoKinds: z.array(z.enum(["QUOTATION", "TEST_REPORT", "TRACTOR_RC"])).optional(),
  aiSuggestionId: z.string().optional(),
  noteMr: z.string().trim().max(1000).optional(),
});
export type ActionInput = z.infer<typeof ActionInput>;

export const AiRequestInput = z.object({
  force: z.boolean().optional(),
  part: z.enum(["INVOICE", "REPORT"]).optional(),
});
export type AiRequestInput = z.infer<typeof AiRequestInput>;

export const InspectionChecklist = z.object({
  machinePresent: z.boolean().nullable(),
  originalBillSeen: z.boolean().nullable(),
  markingPresent: z.boolean().nullable(),
  paidFromOwnAccount: z.boolean().nullable(),
  goodCondition: z.boolean().nullable(),
});
export type InspectionChecklist = z.infer<typeof InspectionChecklist>;
export const CHECKLIST_KEYS = ["machinePresent", "originalBillSeen", "markingPresent", "paidFromOwnAccount", "goodCondition"] as const;

export const InspectionInput = z.object({
  visitedAt: z.string().datetime().nullable().optional(),
  checklist: InspectionChecklist,
  serialNumber: z.string().trim().max(60).nullable().optional(),
  notesMr: z.string().max(5000).nullable().optional(),
  reportMr: z.string().max(10000).nullable().optional(),
  confirmedBillAmount: z.number().int().positive().max(10_000_000).nullable().optional(),
});
export type InspectionInput = z.infer<typeof InspectionInput>;

export const QueueQuery = z.object({
  tab: z.enum(["DOCUMENT_SCRUTINY", "SPOT_INSPECTION", "PAYMENT_RECOMMENDATION", "WAITING_ON_FARMER"]).default("DOCUMENT_SCRUTINY"),
  village: z.string().optional(),
  q: z.string().max(80).optional(),
});
export type QueueQuery = z.infer<typeof QueueQuery>;

// ---------- response DTOs ----------

export interface FarmerProfileDto {
  /** AgriStack Farmer ID: internal, shown to officers only. Farmers log in with Aadhaar. */
  farmerId: string;
  /** "XXXX XXXX 1234" — the full Aadhaar number is never stored. */
  aadhaarMasked: string;
  name: string;
  mobile: string;
  gender: Gender;
  category: Category;
  isSmallMarginal: boolean;
  ownsTractor: boolean;
  village: string;
  taluka: string;
  district: string;
  bankMasked: string;
  landParcels: LandParcel[];
  totalAreaHa: number;
}

export interface OfficerProfileDto {
  loginId: string;
  designationMr: string;
  designationEn: string;
  circleMr: string;
  circleEn: string;
  villages: string[];
}

export type MeDto =
  | { role: "FARMER"; userId: string; name: string; farmerId: string; farmer: FarmerProfileDto }
  | { role: "OFFICER"; userId: string; name: string; officer: OfficerProfileDto };

export interface TestedModel {
  maker: string;
  model: string;
  institute: string;
  reportNo: string;
  validUntil: string;
}

export interface ComponentDto {
  id: string;
  mainMr: string;
  mainEn: string;
  itemMr: string;
  itemEn: string;
  wheelDrive: string | null;
  hpRange: string | null;
  typeMr: string;
  typeEn: string;
  nameMr: string;
  nameEn: string;
  tractorDrawn: boolean;
  ceilingPriority: number;
  ceilingGeneral: number;
  testedModels: TestedModel[];
}

export interface AppCardDto {
  id: string;
  appNo: string;
  component: ComponentDto;
  status: Status;
  waitingOn: WaitingOn;
  /** Farmer deadline (docsDueAt or presanctionValidUntil) when one applies. */
  dueAt: string | null;
  /** finalSubsidy when disbursed, else indicativeSubsidy, else null. */
  amount: number | null;
  appliedAt: string;
  waitlistPosition: number | null;
  /** Latest officer reason (send back / reject) for the farmer to read. */
  lastReasonMr: string | null;
}

export interface DocumentDto {
  id: string;
  kind: DocumentKind;
  version: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  state: "PENDING" | "UPLOADED";
  uploadedAt: string | null;
  supersededAt: string | null;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  capturedAt: string | null;
}

export interface InspectionDto {
  officerUserId: string;
  visitedAt: string | null;
  checklist: InspectionChecklist;
  serialNumber: string | null;
  notesMr: string | null;
  reportMr: string | null;
  confirmedBillAmount: number | null;
  updatedAt: string;
}

export type AiOutput = DocScrutinyResult | InspectionInvoiceResult | InspectionReportResult | PaymentResult;

export interface AiSuggestionDto {
  id: string;
  kind: AiKind;
  part: InspectionPart | null;
  slot: AiSlot;
  state: "READY" | "FAILED";
  output: AiOutput | null;
  errorKey: string | null;
  model: string;
  createdAt: string;
  latencyMs: number | null;
  disposition: AiDisposition | null;
  /** Checks computed in code (not AI), shown in the same list. INSPECTION_INVOICE only. */
  codeChecks?: { code: string; result: "PASS" | "FAIL" | "UNCLEAR"; evidenceMr: string; evidenceEn: string }[];
}

export interface SendBackInfo {
  at: string;
  reasonMr: string;
  redoKinds: DocumentKind[];
  /** Status the send back produced: DOCUMENTS_SENT_BACK or INVOICE_SENT_BACK. */
  toStatus: Status;
}

export interface ApplicationDetailDto {
  id: string;
  appNo: string;
  status: Status;
  waitingOn: WaitingOn;
  farmer: FarmerProfileDto;
  component: ComponentDto;
  appliedAt: string;
  selectedAt: string | null;
  stageEnteredAt: string;
  daysInStep: number;
  docsDueAt: string | null;
  presanctionNo: string | null;
  presanctionAt: string | null;
  presanctionValidUntil: string | null;
  indicativeSubsidy: number | null;
  billAmountInclGst: number | null;
  finalSubsidy: number | null;
  sendBackCount: number;
  lastResubmittedAt: string | null;
  waitlistPosition: number | null;
  /** Active and superseded documents (farmer: own documents; superseded included for history). */
  documents: DocumentDto[];
  inspection: InspectionDto | null;
  /** Latest AI suggestion per slot. Officer only; always {} for the farmer. */
  ai: Partial<Record<AiSlot, AiSuggestionDto>>;
  lastSendBack: SendBackInfo | null;
  lastRejectReasonMr: string | null;
  /** Subsidy computed by code on the confirmed bill (or quotation price before that). */
  subsidyCalc: SubsidyCalc | null;
  /** Actions the current user may take now (from the shared transition table). */
  allowedActions: Action[];
  /** Inspection quotation price the AI extracted at step 1, if any (to compare at step 2). */
  quotationPrice: number | null;
}

export interface EventDataDto {
  redoKinds?: DocumentKind[];
  documentKind?: DocumentKind;
  documentVersion?: number;
  documents?: { kind: DocumentKind; version: number }[];
  presanctionNo?: string;
  validUntil?: string;
  amount?: number;
  billAmount?: number;
  waitlistPosition?: number;
  rejectCode?: RejectCode;
  aiSlot?: AiSlot;
  aiSuggestedAction?: string;
  aiSummaryMr?: string;
  aiDisposition?: AiDisposition;
  errorKey?: string;
  noteMr?: string;
  feePaise?: number;
}

export interface EventDto {
  id: string;
  at: string;
  actorRole: ActorRole;
  actorName: string | null;
  type: EventType;
  fromStatus: Status | null;
  toStatus: Status | null;
  reasonMr: string | null;
  data: EventDataDto;
  aiSuggestionId: string | null;
}

export interface QueueRowDto {
  id: string;
  appNo: string;
  farmerName: string;
  village: string;
  componentLabelMr: string;
  componentLabelEn: string;
  status: Status;
  daysInStep: number;
  flags: QueueFlag[];
  aiSummaryMr: string | null;
  dueAt: string | null;
}

export interface OfficerCountsDto {
  DOCUMENT_SCRUTINY: { total: number; flagged: number };
  SPOT_INSPECTION: { total: number; flagged: number };
  PAYMENT_RECOMMENDATION: { total: number; flagged: number };
  WAITING_ON_FARMER: { total: number; dueSoon: number };
  /** Step target days the api uses for the OVERDUE flag (from its STEP_TARGET_DAYS setting). */
  stepTargetDays: Record<"DOCUMENT_SCRUTINY" | "SPOT_INSPECTION" | "PAYMENT_RECOMMENDATION", number>;
}

export interface DeadlineRunResult {
  slaCancelled: number;
  presanctionLapsed: number;
  selected: number;
  pendingUploadsDeleted: number;
}
