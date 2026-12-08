import type { AiSuggestion, Application, Component, Document, Event, FarmerProfile, Inspection } from "@prisma/client";
import type {
  AiSlot,
  AiSuggestionDto,
  ComponentDto,
  DocumentDto,
  EventDataDto,
  EventDto,
  EventType,
  FarmerProfileDto,
  InspectionChecklist,
  InspectionDto,
  InspectionInvoiceResult,
  LandParcel,
  TestedModel,
} from "@kya/shared";
import { maskAadhaar } from "@kya/shared";
import { iso, istDate } from "../common/time";

export function componentDto(c: Component): ComponentDto {
  return {
    id: c.id,
    mainMr: c.mainMr,
    mainEn: c.mainEn,
    itemMr: c.itemMr,
    itemEn: c.itemEn,
    wheelDrive: c.wheelDrive,
    hpRange: c.hpRange,
    typeMr: c.typeMr,
    typeEn: c.typeEn,
    nameMr: c.nameMr,
    nameEn: c.nameEn,
    tractorDrawn: c.tractorDrawn,
    ceilingPriority: c.ceilingPriority,
    ceilingGeneral: c.ceilingGeneral,
    testedModels: c.testedModels as unknown as TestedModel[],
  };
}

export function farmerDto(f: FarmerProfile): FarmerProfileDto {
  const parcels = f.landParcels as unknown as LandParcel[];
  return {
    farmerId: f.farmerId,
    name: f.name,
    mobile: f.mobile,
    gender: f.gender as "F" | "M" | "O",
    category: f.category,
    isSmallMarginal: f.isSmallMarginal,
    ownsTractor: f.ownsTractor,
    village: f.village,
    taluka: f.taluka,
    district: f.district,
    bankMasked: f.bankMasked,
    aadhaarMasked: maskAadhaar(f.aadhaarLast4),
    landParcels: parcels,
    totalAreaHa: Math.round(parcels.reduce((s, p) => s + p.areaHa, 0) * 100) / 100,
  };
}

export function documentDto(d: Document): DocumentDto {
  return {
    id: d.id,
    kind: d.kind,
    version: d.version,
    fileName: d.fileName,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    state: d.state === "UPLOADED" ? "UPLOADED" : "PENDING",
    uploadedAt: iso(d.uploadedAt),
    supersededAt: iso(d.supersededAt),
    lat: d.lat,
    lng: d.lng,
    accuracyM: d.accuracyM,
    capturedAt: iso(d.capturedAt),
  };
}

export function inspectionDto(i: Inspection): InspectionDto {
  return {
    officerUserId: i.officerUserId,
    visitedAt: iso(i.visitedAt),
    checklist: i.checklist as unknown as InspectionChecklist,
    serialNumber: i.serialNumber,
    notesMr: i.notesMr,
    reportMr: i.reportMr,
    confirmedBillAmount: i.confirmedBillAmount,
    updatedAt: i.updatedAt.toISOString(),
  };
}

export function slotOf(s: Pick<AiSuggestion, "kind" | "part">): AiSlot {
  if (s.kind === "INSPECTION") return s.part === "REPORT" ? "INSPECTION_REPORT" : "INSPECTION_INVOICE";
  return s.kind;
}

const fmtDateIn = (d: Date, locale: "mr-IN" | "en-IN"): string =>
  d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const fmtDate = (d: Date): string => fmtDateIn(d, "en-IN");
const fmtDateMr = (d: Date): string => fmtDateIn(d, "mr-IN");

/** Parses the dates the model extracted (ISO, dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy). */
export function parseLooseDate(s: string): Date | null {
  const t = s.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return null;
}

/** Date checks for the invoice are computed in code (not AI) and shown in the same list (Dev doc B9). */
export function invoiceCodeChecks(out: InspectionInvoiceResult, app: Application): NonNullable<AiSuggestionDto["codeChecks"]> {
  const d = parseLooseDate(out.invoice.invoiceDate);
  const ps = app.presanctionAt;
  const until = app.presanctionValidUntil;
  if (!d || !ps || !until) {
    return [
      {
        code: "INVOICE_AFTER_PRESANCTION",
        result: "UNCLEAR",
        evidenceMr: "देयकावरील दिनांक वाचता आला नाही; कृपया स्वतः तपासा.",
        evidenceEn: "Could not read the invoice date; please check manually.",
      },
    ];
  }
  // The invoice date is a calendar date (parsed as UTC midnight); pre-sanction times compare by their IST day.
  const invDay = d.toISOString().slice(0, 10);
  const after = invDay >= istDate(ps);
  const within = invDay <= istDate(until);
  return [
    {
      code: "INVOICE_AFTER_PRESANCTION",
      result: after ? "PASS" : "FAIL",
      evidenceMr: `देयक दिनांक ${fmtDateMr(d)}, पूर्वसंमती ${fmtDateMr(ps)}${after ? " — पूर्वसंमतीनंतर खरेदी" : " — पूर्वसंमतीपूर्वी खरेदी"}`,
      evidenceEn: `Invoice ${fmtDate(d)}, pre-sanction ${fmtDate(ps)}${after ? " — bought after pre-sanction" : " — bought before pre-sanction"}`,
    },
    {
      code: "INVOICE_WITHIN_VALIDITY",
      result: within ? "PASS" : "FAIL",
      evidenceMr: `पूर्वसंमती वैधता ${fmtDateMr(until)} पर्यंत${within ? " — मुदतीत" : " — मुदतीनंतर"}`,
      evidenceEn: `Pre-sanction valid until ${fmtDate(until)}${within ? " — within validity" : " — after validity"}`,
    },
  ];
}

export function aiDto(s: AiSuggestion, app: Application): AiSuggestionDto {
  const slot = slotOf(s);
  const dto: AiSuggestionDto = {
    id: s.id,
    kind: s.kind,
    part: s.part === "INVOICE" || s.part === "REPORT" ? s.part : null,
    slot,
    state: s.state === "READY" ? "READY" : "FAILED",
    output: (s.output as unknown as AiSuggestionDto["output"]) ?? null,
    errorKey: s.errorKey,
    model: s.model,
    createdAt: s.createdAt.toISOString(),
    latencyMs: s.latencyMs,
    disposition: s.disposition === "USED" || s.disposition === "EDITED" || s.disposition === "IGNORED" ? s.disposition : null,
  };
  if (slot === "INSPECTION_INVOICE" && dto.state === "READY" && dto.output) {
    dto.codeChecks = invoiceCodeChecks(dto.output as InspectionInvoiceResult, app);
  }
  return dto;
}

export function eventDto(e: Event, actorName: string | null): EventDto {
  return {
    id: e.id,
    at: e.at.toISOString(),
    actorRole: e.actorRole === "FARMER" || e.actorRole === "OFFICER" ? e.actorRole : "SYSTEM",
    actorName,
    type: e.type as EventType,
    fromStatus: e.fromStatus,
    toStatus: e.toStatus,
    reasonMr: e.reasonMr,
    data: (e.data ?? {}) as EventDataDto,
    aiSuggestionId: e.aiSuggestionId,
  };
}
