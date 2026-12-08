import { z } from "zod";

/** Structured-output schemas for every Claude call (Dev doc C3). */

export const CheckResult = z.enum(["PASS", "FAIL", "UNCLEAR"]);
export type CheckResult = z.infer<typeof CheckResult>;

export const CheckDocumentKind = z.enum(["QUOTATION", "TEST_REPORT", "TRACTOR_RC", "INVOICE", "APPLICATION"]);

export const Check = z.object({
  code: z.string(),
  result: CheckResult,
  evidenceMr: z.string(),
  documentKind: CheckDocumentKind,
});
export type Check = z.infer<typeof Check>;

export const DocScrutinyResult = z.object({
  quotation: z.object({
    legible: z.boolean(),
    dealerName: z.string(),
    dealerGstin: z.string(),
    quotationDate: z.string(),
    maker: z.string(),
    model: z.string(),
    hp: z.string(),
    priceInclGst: z.number(),
  }),
  testReport: z.object({
    legible: z.boolean(),
    institute: z.string(),
    reportNumber: z.string(),
    maker: z.string(),
    model: z.string(),
    issueDate: z.string(),
    validUntil: z.string(),
  }),
  tractorRc: z
    .object({ legible: z.boolean(), ownerName: z.string(), registrationNo: z.string() })
    .nullable(),
  checks: z.array(Check),
  summaryMr: z.string(),
  suggestedAction: z.enum(["FORWARD", "SEND_BACK", "REJECT"]),
  redoKinds: z.array(z.enum(["QUOTATION", "TEST_REPORT", "TRACTOR_RC"])),
  draftReasonMr: z.string(),
});
export type DocScrutinyResult = z.infer<typeof DocScrutinyResult>;

export const InspectionInvoiceResult = z.object({
  invoice: z.object({
    legible: z.boolean(),
    invoiceNumber: z.string(),
    invoiceDate: z.string(),
    dealerName: z.string(),
    dealerGstin: z.string(),
    maker: z.string(),
    model: z.string(),
    serialNumber: z.string(),
    amountInclGst: z.number(),
  }),
  checks: z.array(Check),
  summaryMr: z.string(),
  suggestedAction: z.enum(["FORWARD", "SEND_BACK", "REJECT"]),
  draftReasonMr: z.string(),
});
export type InspectionInvoiceResult = z.infer<typeof InspectionInvoiceResult>;

export const InspectionReportResult = z.object({
  reportMr: z.string(),
  concernsMr: z.array(z.string()),
});
export type InspectionReportResult = z.infer<typeof InspectionReportResult>;

export const PaymentResult = z.object({
  summaryMr: z.string(),
  openIssuesMr: z.array(z.string()),
  suggestedAction: z.enum(["APPROVE_PAYMENT", "RETURN_TO_INSPECTION", "REJECT"]),
  draftReasonMr: z.string(),
});
export type PaymentResult = z.infer<typeof PaymentResult>;

/** Check codes, for translating the check title in the UI (evidence is always Marathi from the model). */
export const CHECK_CODES = [
  "QUOTATION_MATCHES_APPLICATION",
  "TEST_REPORT_MATCHES_QUOTATION",
  "MODEL_ON_TESTED_LIST",
  "TEST_REPORT_VALID",
  "INSTITUTE_APPROVED",
  "DEALER_GSTIN_PRESENT",
  "PRICE_PRESENT",
  "RC_OWNER_IS_FARMER_OR_FAMILY",
  "DOCUMENTS_LEGIBLE",
  "NO_PRIOR_BENEFIT",
  "INVOICE_MODEL_MATCHES_QUOTATION",
  "INVOICE_DEALER_MATCHES_QUOTATION",
  "GSTIN_PRESENT",
  "AMOUNT_CLOSE_TO_QUOTATION",
  "INVOICE_AFTER_PRESANCTION",
  "INVOICE_WITHIN_VALIDITY",
] as const;
export type CheckCode = (typeof CHECK_CODES)[number];
