import type { Category, DocumentKind, Gender, RejectCode } from "./enums";

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Farmer must upload documents within this many days of selection (and of a send back). */
export const DOCS_DUE_DAYS = 10;
/** Pre-sanction validity: buy and upload the invoice within this many days. */
export const PRESANCTION_VALID_DAYS = 30;
/** "मुदत जवळ" flag: farmer deadline within this many days. */
export const DUE_SOON_DAYS = 3;
/** Invoice card turns amber when this close to pre-sanction expiry. */
export const PRESANCTION_WARN_DAYS = 5;
/** A farmer may not get the same item twice within this many years. */
export const PRIOR_BENEFIT_YEARS = 10;

/** Application fee shown on submit (simulated payment), in paise to avoid floats. */
export const APPLICATION_FEE_PAISE = 2360;

export const REASON_MIN_LENGTH = 15;

export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const UPLOAD_MIME_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;
export type UploadMimeType = (typeof UPLOAD_MIME_TYPES)[number];
export const INSPECTION_PHOTOS_MIN = 1;
export const INSPECTION_PHOTOS_MAX = 4;

/** Image compression parameters used in the browser before upload. */
export const COMPRESS_LONG_SIDE_PX = 1600;
export const COMPRESS_JPEG_QUALITY = 0.8;

export const DEFAULT_STEP_TARGET_DAYS = {
  DOCUMENT_SCRUTINY: 7,
  SPOT_INSPECTION: 7,
  PAYMENT_RECOMMENDATION: 3,
} as const;

export interface Labelled {
  code: string;
  mr: string;
  en: string;
}

/**
 * Seeded area, Pune district: Purandar taluka (the main demo, officer.saswad) and three villages of
 * Baramati taluka (officer.morgaon), whose yearly target is full so the waiting list can be seen.
 */
/** Application number: KYA-YYYY-NNNNNN, the one reference the farmer and the officer share. */
export const APP_NO_PREFIX = "KYA";
export const appNoSequence = (year: number): string => `${APP_NO_PREFIX}-${year}`;
export const formatAppNo = (year: number, seq: number): string => `${APP_NO_PREFIX}-${year}-${String(seq).padStart(6, "0")}`;

export const DISTRICT: Labelled = { code: "PUNE", mr: "पुणे", en: "Pune" };
export const TALUKAS: readonly Labelled[] = [
  { code: "PURANDAR", mr: "पुरंदर", en: "Purandar" },
  { code: "BARAMATI", mr: "बारामती", en: "Baramati" },
];
export interface Village extends Labelled {
  taluka: string;
}
export const VILLAGES: readonly Village[] = [
  { code: "SASWAD", mr: "सासवड", en: "Saswad", taluka: "PURANDAR" },
  { code: "JEJURI", mr: "जेजुरी", en: "Jejuri", taluka: "PURANDAR" },
  { code: "WALHE", mr: "वाल्हे", en: "Walhe", taluka: "PURANDAR" },
  { code: "NIRA", mr: "नीरा", en: "Nira", taluka: "PURANDAR" },
  { code: "PISARVE", mr: "पिसर्वे", en: "Pisarve", taluka: "PURANDAR" },
  { code: "KODIT", mr: "कोडीत", en: "Kodit", taluka: "PURANDAR" },
  { code: "MORGAON", mr: "मोरगाव", en: "Morgaon", taluka: "BARAMATI" },
  { code: "SUPE", mr: "सुपे", en: "Supe", taluka: "BARAMATI" },
  { code: "LONI_BHAPKAR", mr: "लोणी भापकर", en: "Loni Bhapkar", taluka: "BARAMATI" },
];

export function villageLabel(code: string, locale: "mr" | "en"): string {
  const v = VILLAGES.find((x) => x.code === code);
  return v ? v[locale] : code;
}

/** Taluka code of a village (sign-up derives the farmer's taluka from it). */
export function talukaOfVillage(villageCode: string): string | null {
  return VILLAGES.find((v) => v.code === villageCode)?.taluka ?? null;
}

export function talukaLabel(code: string, locale: "mr" | "en"): string {
  const t = TALUKAS.find((x) => x.code === code);
  return t ? t[locale] : code;
}

export const CATEGORY_LABELS: Record<Category, { mr: string; en: string }> = {
  GENERAL: { mr: "सर्वसाधारण", en: "General" },
  OBC: { mr: "इतर मागास वर्ग (ओबीसी)", en: "OBC" },
  SC: { mr: "अनुसूचित जाती", en: "Scheduled Caste" },
  ST: { mr: "अनुसूचित जमाती", en: "Scheduled Tribe" },
  VJNT: { mr: "वि.जा./भ.ज.", en: "VJNT" },
  SBC: { mr: "विशेष मागास प्रवर्ग", en: "SBC" },
  EWS: { mr: "आर्थिक दुर्बल घटक", en: "EWS" },
};

export const GENDER_LABELS: Record<Gender, { mr: string; en: string }> = {
  F: { mr: "स्त्री", en: "Female" },
  M: { mr: "पुरुष", en: "Male" },
  O: { mr: "इतर", en: "Other" },
};

export const REJECT_REASON_LABELS: Record<RejectCode, { mr: string; en: string }> = {
  INELIGIBLE_CATEGORY: { mr: "अपात्र प्रवर्ग", en: "Ineligible category" },
  PRIOR_BENEFIT: { mr: "१० वर्षांत लाभ घेतला", en: "Benefit taken within 10 years" },
  UNAPPROVED_MODEL: { mr: "मान्य नसलेले मॉडेल", en: "Model not approved" },
  FALSE_DOCUMENTS: { mr: "खोटी कागदपत्रे", en: "False documents" },
  MACHINE_NOT_FOUND: { mr: "यंत्र आढळले नाही", en: "Machine not found" },
  OTHER: { mr: "इतर", en: "Other" },
};

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, { mr: string; en: string }> = {
  QUOTATION: { mr: "दरपत्रक", en: "Dealer quotation" },
  TEST_REPORT: { mr: "यंत्र तपासणी अहवाल", en: "Machine test report" },
  TRACTOR_RC: { mr: "ट्रॅक्टर आरसी", en: "Tractor RC" },
  INVOICE: { mr: "खरेदी देयक (GST बिल)", en: "Purchase invoice (GST bill)" },
  INSPECTION_PHOTO: { mr: "यंत्राचा फोटो (स्थानासह)", en: "Machine photo (with location)" },
};

/** Subsidy rules (Dev doc B10). Priority group gets 50%, others 40%. */
export interface SubsidyProfile {
  category: Category;
  isSmallMarginal: boolean;
  gender: Gender;
}

export function isPriorityGroup(p: SubsidyProfile): boolean {
  return p.category === "SC" || p.category === "ST" || p.isSmallMarginal || p.gender === "F";
}

export interface SubsidyCalc {
  priority: boolean;
  ratePercent: number;
  baseAmount: number;
  rateAmount: number;
  ceiling: number;
  subsidy: number;
}

/** Subsidy rate (percent of the bill incl. GST) for the priority group and for everyone else. */
export const PRIORITY_RATE_PERCENT = 50;
export const GENERAL_RATE_PERCENT = 40;

/** Subsidy = min(round(rate × amount), ceiling). Money in integer rupees. Pure code, never AI. */
export function computeSubsidy(
  profile: SubsidyProfile,
  ceilings: { ceilingPriority: number; ceilingGeneral: number },
  amountInclGst: number,
): SubsidyCalc {
  const priority = isPriorityGroup(profile);
  const ratePercent = priority ? PRIORITY_RATE_PERCENT : GENERAL_RATE_PERCENT;
  const ceiling = priority ? ceilings.ceilingPriority : ceilings.ceilingGeneral;
  const rateAmount = Math.round((amountInclGst * ratePercent) / 100);
  return { priority, ratePercent, baseAmount: amountInclGst, rateAmount, ceiling, subsidy: Math.min(rateAmount, ceiling) };
}

/** Error message keys returned by the api as { error: { code, messageKey } }. The web translates `error.<messageKey>`. */
export const ERROR_KEYS = [
  "auth.farmerNotFound",
  "auth.otpInvalid",
  "auth.otpRateLimited",
  "auth.invalid",
  "auth.mobileTaken",
  "auth.aadhaarTaken",
  "auth.sessionExpired",
  "auth.required",
  "apply.duplicate",
  "apply.priorBenefit",
  "apply.tractorRequired",
  "apply.declarationRequired",
  "apply.componentNotFound",
  "upload.kindNotAllowed",
  "upload.typeNotAllowed",
  "upload.tooLarge",
  "upload.verifyFailed",
  "upload.tooManyPhotos",
  "upload.locationRequired",
  "submit.missingDocuments",
  "submit.redoMissing",
  "workflow.stale",
  "workflow.notAllowed",
  "workflow.reasonRequired",
  "workflow.redoKindsRequired",
  "workflow.rejectCodeRequired",
  "workflow.inspectionIncomplete",
  "ai.unavailable",
  "ai.rateLimited",
  "ai.refused",
  "ai.notApplicable",
  "ai.noDocuments",
  "validation.invalid",
  "common.notFound",
  "common.internal",
] as const;
export type ErrorKey = (typeof ERROR_KEYS)[number];

export interface ApiErrorBody {
  error: { code: string; messageKey: ErrorKey; details?: Record<string, unknown> };
}

// ---------- Aadhaar (farmer login) ----------
// Farmers log in with Aadhaar + OTP to the Aadhaar-linked mobile. The number is never stored in full:
// the api keeps a keyed hash (lookup) and the last 4 digits (display).

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];
const VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

/** Verhoeff check digit for a digit string (Aadhaar's 12th digit). */
export function verhoeffDigit(digits: string): number {
  let c = 0;
  const r = digits.split("").reverse().map(Number);
  for (let i = 0; i < r.length; i++) c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][r[i]]];
  return VERHOEFF_INV[c];
}

/** Digits only ("2345 6789 0123" → "234567890123"). */
export const aadhaarDigits = (s: string): string => s.replace(/\D/g, "");

/** 12 digits, first digit 2–9, valid Verhoeff checksum (the format UIDAI issues). */
export function isValidAadhaar(s: string): boolean {
  const d = aadhaarDigits(s);
  if (!/^[2-9][0-9]{11}$/.test(d)) return false;
  return verhoeffDigit(d.slice(0, 11)) === Number(d[11]);
}

/** "XXXXXXXX02": only the last 2 digits of a mobile number. */
export const maskMobile = (mobile: string): string => `XXXXXXXX${mobile.slice(-2)}`;

/** "XXXX XXXX 0123" from the last 4 digits. */
export const maskAadhaar = (last4: string): string => `XXXX XXXX ${last4}`;

/** "2345 6789 0123" for display while typing. */
export const groupAadhaar = (s: string): string => aadhaarDigits(s).slice(0, 12).replace(/(\d{4})(?=\d)/g, "$1 ");
