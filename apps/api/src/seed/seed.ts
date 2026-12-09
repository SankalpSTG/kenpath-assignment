import "reflect-metadata";
import { Prisma, PrismaClient, type Application, type DocumentKind, type Status } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import {
  computeSubsidy,
  DISTRICT,
  appNoSequence,
  formatAppNo,
  talukaLabel,
  talukaOfVillage,
  villageLabel,
  verhoeffDigit,
  groupAadhaar,
  type ActorRole,
  type Category,
  type DocScrutinyResult,
  type EventDataDto,
  type EventType,
  type InspectionInvoiceResult,
} from "@kya/shared";
import { env } from "../common/env";
import { istYear } from "../common/time";
import { aadhaarHash, aadhaarLast4 } from "../common/aadhaar";
import { createStorage } from "../uploads/storage";
import { fmtDate, renderInvoice, renderMachinePhoto, renderQuotation, renderRc, renderTestReport, type Dealer } from "../samples/render";
import { COMPONENTS, DEALERS, INSTITUTE_ADDRESS, specOf, VILLAGE_GPS, type ComponentSeed } from "./master-data";

/**
 * Resets the database and seeds Purandar taluka (Pune) with an officer, a demo farmer and 17 files,
 * plus three Baramati villages with a second officer and 3 files (one waitlisted): every status is covered, with dates relative to now. Documents are rendered PNGs
 * stamped "नमुना / SAMPLE"; some carry deliberate errors for the AI to find.
 */

const prisma = new PrismaClient();
const storage = createStorage();
const NOW = new Date();
const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number, hours = 0): Date => new Date(NOW.getTime() - days * DAY - hours * 60 * 60 * 1000);
const plus = (d: Date, days: number): Date => new Date(d.getTime() + days * DAY);
const comp = (id: string): ComponentSeed => {
  const c = COMPONENTS.find((x) => x.id === id);
  if (!c) throw new Error(`unknown component ${id}`);
  return c;
};

/** Seed-only keys for the farmers below (not stored, not shown). */
export const DEMO_FARMER = "F01";
export const MISMATCH_FARMER = "F02";
export const WAITLISTED_FARMER = "F21";

/** Fictional demo Aadhaar numbers: "2345 6700 0NN" + Verhoeff check digit (NN = seed farmer number, F01 → 01). */
export function demoAadhaar(seedFarmerKey: string): string {
  const base = `23456700${seedFarmerKey.slice(1).padStart(3, "0")}`;
  return base + verhoeffDigit(base);
}
export const OFFICER_LOGIN = "officer.saswad";
export const OFFICER2_LOGIN = "officer.morgaon";

interface FarmerSeed {
  key: string;
  name: string;
  mobile: string;
  village: string;
  gender: "F" | "M";
  category: Category;
  isSmallMarginal: boolean;
  ownsTractor: boolean;
  land: { surveyNo: string; areaHa: number }[];
}

const FARMERS: FarmerSeed[] = [
  { key: DEMO_FARMER, name: "Sunita Pawar", mobile: "9822000001", village: "SASWAD", gender: "F", category: "GENERAL", isSmallMarginal: true, ownsTractor: true, land: [{ surveyNo: "112/2", areaHa: 0.8 }] },
  { key: MISMATCH_FARMER, name: "Ramesh Jagtap", mobile: "9822000002", village: "JEJURI", gender: "M", category: "OBC", isSmallMarginal: true, ownsTractor: true, land: [{ surveyNo: "45/1", areaHa: 1.1 }] },
  { key: "F03", name: "Anil Kunjir", mobile: "9822000003", village: "WALHE", gender: "M", category: "GENERAL", isSmallMarginal: false, ownsTractor: true, land: [{ surveyNo: "210", areaHa: 2.6 }, { surveyNo: "211/1", areaHa: 0.7 }] },
  { key: "F04", name: "Sanjay Kamthe", mobile: "9822000004", village: "SASWAD", gender: "M", category: "SC", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "88/3", areaHa: 0.9 }] },
  { key: "F05", name: "Vaishali Zende", mobile: "9822000005", village: "NIRA", gender: "F", category: "GENERAL", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "301/2", areaHa: 1.2 }] },
  { key: "F06", name: "Prakash Borawake", mobile: "9822000006", village: "PISARVE", gender: "M", category: "OBC", isSmallMarginal: false, ownsTractor: true, land: [{ surveyNo: "17", areaHa: 3.4 }] },
  { key: "F07", name: "Meena Shinde", mobile: "9822000007", village: "KODIT", gender: "F", category: "ST", isSmallMarginal: true, ownsTractor: true, land: [{ surveyNo: "56/4", areaHa: 1.0 }] },
  { key: "F08", name: "Ganesh Jadhav", mobile: "9822000008", village: "JEJURI", gender: "M", category: "GENERAL", isSmallMarginal: false, ownsTractor: true, land: [{ surveyNo: "142", areaHa: 2.2 }] },
  { key: "F09", name: "Rohini Kadam", mobile: "9822000009", village: "SASWAD", gender: "F", category: "OBC", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "73/1", areaHa: 0.6 }] },
  { key: "F10", name: "Dattatray Gaikwad", mobile: "9822000010", village: "WALHE", gender: "M", category: "VJNT", isSmallMarginal: true, ownsTractor: true, land: [{ surveyNo: "19/2", areaHa: 1.4 }] },
  { key: "F11", name: "Kiran Lonkar", mobile: "9822000011", village: "NIRA", gender: "M", category: "GENERAL", isSmallMarginal: false, ownsTractor: true, land: [{ surveyNo: "402", areaHa: 4.1 }] },
  { key: "F12", name: "Sachin Mehetre", mobile: "9822000012", village: "PISARVE", gender: "M", category: "GENERAL", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "64", areaHa: 1.5 }] },
  { key: "F13", name: "Shobha Kunjir", mobile: "9822000013", village: "KODIT", gender: "F", category: "GENERAL", isSmallMarginal: false, ownsTractor: true, land: [{ surveyNo: "23/1", areaHa: 2.3 }] },
  { key: "F14", name: "Balasaheb Tupe", mobile: "9822000014", village: "SASWAD", gender: "M", category: "GENERAL", isSmallMarginal: true, ownsTractor: true, land: [{ surveyNo: "9/5", areaHa: 1.6 }] },
  { key: "F15", name: "Nitin Darekar", mobile: "9822000015", village: "JEJURI", gender: "M", category: "OBC", isSmallMarginal: false, ownsTractor: false, land: [{ surveyNo: "131", areaHa: 2.8 }] },
  { key: "F16", name: "Asha Bhosale", mobile: "9822000016", village: "NIRA", gender: "F", category: "SC", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "355/2", areaHa: 0.5 }] },
  { key: "F17", name: "Vikas Chavan", mobile: "9822000017", village: "WALHE", gender: "M", category: "GENERAL", isSmallMarginal: false, ownsTractor: true, land: [{ surveyNo: "77", areaHa: 2.9 }] },
  { key: "F18", name: "Pooja Garud", mobile: "9822000018", village: "PISARVE", gender: "F", category: "GENERAL", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "28/3", areaHa: 0.7 }] },
  { key: "F19", name: "Vitthal Pawar", mobile: "9822000019", village: "MORGAON", gender: "M", category: "OBC", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "61/2", areaHa: 1.3 }] },
  { key: "F20", name: "Lata Khomne", mobile: "9822000020", village: "SUPE", gender: "F", category: "GENERAL", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "204", areaHa: 0.9 }] },
  { key: "F21", name: "Dnyaneshwar Tawre", mobile: "9822000021", village: "LONI_BHAPKAR", gender: "M", category: "SC", isSmallMarginal: true, ownsTractor: false, land: [{ surveyNo: "33/1", areaHa: 1.1 }] },
];

const userIds = new Map<string, string>(); // seed key → userId
/** Officer user id per taluka (each seeded taluka has its own circle officer). */
const officerByTaluka = new Map<string, string>();
const officerOf = (app: Application): string => {
  const id = officerByTaluka.get(app.taluka);
  if (!id) throw new Error(`no officer for ${app.taluka}`);
  return id;
};
let appSeq = 0;
let psSeq = 0;

// ---------- low-level writers ----------

async function event(app: Application, type: EventType, at: Date, actor: ActorRole, opts: { from?: Status | null; to?: Status | null; reason?: string; data?: EventDataDto; aiSuggestionId?: string } = {}): Promise<void> {
  const actorUserId = actor === "SYSTEM" ? null : actor === "OFFICER" ? officerOf(app) : app.farmerUserId;
  await prisma.event.create({
    data: {
      applicationId: app.id,
      type,
      at,
      actorRole: actor,
      actorUserId,
      fromStatus: opts.from ?? null,
      toStatus: opts.to ?? null,
      reasonMr: opts.reason ?? null,
      data: (opts.data ?? {}) as Prisma.InputJsonValue,
      aiSuggestionId: opts.aiSuggestionId ?? null,
    },
  });
}

const versions = new Map<string, number>();
async function doc(app: Application, kind: DocumentKind, png: Buffer, at: Date, opts: { by?: "FARMER" | "OFFICER"; fileName?: string; gps?: { lat: number; lng: number } } = {}): Promise<void> {
  const key = `${app.id}:${kind}`;
  const version = (versions.get(key) ?? 0) + 1;
  versions.set(key, version);
  if (kind !== "INSPECTION_PHOTO") {
    await prisma.document.updateMany({ where: { applicationId: app.id, kind, supersededAt: null }, data: { supersededAt: at } });
  }
  const row = await prisma.document.create({
    data: {
      applicationId: app.id,
      kind,
      version,
      fileName: opts.fileName ?? `${kind.toLowerCase()}_v${version}.png`,
      storagePath: "",
      mimeType: "image/png",
      sizeBytes: png.length,
      sha256: createHash("sha256").update(png).digest("hex"),
      state: "UPLOADED",
      uploadedById: opts.by === "OFFICER" ? officerOf(app) : app.farmerUserId,
      createdAt: at,
      uploadedAt: at,
      lat: opts.gps?.lat ?? null,
      lng: opts.gps?.lng ?? null,
      accuracyM: opts.gps ? 8 : null,
      capturedAt: opts.gps ? at : null,
    },
  });
  const storagePath = `applications/${app.id}/${kind}/${row.id}.png`;
  await storage.write(storagePath, png, "image/png");
  await prisma.document.update({ where: { id: row.id }, data: { storagePath } });
  await event(app, "DOCUMENT_UPLOADED", at, opts.by ?? "FARMER", { data: { documentKind: kind, documentVersion: version } });
}

async function newApp(farmerKey: string, componentId: string, appliedAt: Date, selected = true): Promise<Application> {
  appSeq++;
  const farmerUserId = userIds.get(farmerKey);
  if (!farmerUserId) throw new Error(`no farmer ${farmerKey}`);
  const taluka = talukaOfVillage(farmerOf(farmerKey).village);
  if (!taluka) throw new Error(`no taluka for ${farmerKey}`);
  const year = istYear(NOW);
  const app = await prisma.application.create({
    data: {
      appNo: formatAppNo(year, appSeq),
      farmerUserId,
      componentId,
      status: selected ? "PENDING_DOCUMENT_UPLOAD" : "WAITLISTED",
      taluka,
      stageEnteredAt: appliedAt,
      appliedAt,
      waitlistedAt: appliedAt,
      selectedAt: selected ? appliedAt : null,
      docsDueAt: selected ? plus(appliedAt, 10) : null,
      holdsSlot: selected,
      slotYear: selected ? year : null,
    },
  });
  await event(app, "APPLIED", appliedAt, "FARMER", { to: "WAITLISTED" });
  await event(app, "FEE_PAID", new Date(appliedAt.getTime() + 1000), "FARMER", { data: { feePaise: 2360 } });
  if (selected) await event(app, "SELECTED", new Date(appliedAt.getTime() + 2000), "SYSTEM", { from: "WAITLISTED", to: "PENDING_DOCUMENT_UPLOAD" });
  return app;
}

async function setApp(app: Application, data: Prisma.ApplicationUpdateInput): Promise<Application> {
  return prisma.application.update({ where: { id: app.id }, data });
}

function nextPs(): string {
  psSeq++;
  return `PS-${istYear(NOW)}-${String(psSeq).padStart(6, "0")}`;
}

async function aiSuggestion(app: Application, kind: "DOC_SCRUTINY" | "INSPECTION" | "PAYMENT", part: string | null, output: unknown, at: Date): Promise<string> {
  const s = await prisma.aiSuggestion.create({
    data: {
      applicationId: app.id,
      kind,
      part,
      inputHash: `seed-${app.id}-${kind}-${part ?? ""}`,
      model: "claude-sonnet-5-5",
      state: "READY",
      input: { seeded: true } as Prisma.InputJsonValue,
      output: output as Prisma.InputJsonValue,
      latencyMs: 21000,
      inputTokens: 6100,
      outputTokens: 900,
      createdAt: at,
    },
  });
  const o = output as { summaryMr?: string; suggestedAction?: string };
  await event(app, "AI_SUGGESTION_READY", at, "SYSTEM", {
    aiSuggestionId: s.id,
    data: { aiSlot: kind === "INSPECTION" ? (part === "REPORT" ? "INSPECTION_REPORT" : "INSPECTION_INVOICE") : kind, aiSuggestedAction: o.suggestedAction, aiSummaryMr: o.summaryMr },
  });
  return s.id;
}

// ---------- document renderers bound to a scenario ----------

function farmerOf(farmerKey: string): FarmerSeed {
  const f = FARMERS.find((x) => x.key === farmerKey);
  if (!f) throw new Error(farmerKey);
  return f;
}
/** What the rendered documents say, so the seeded AI results quote the same dates, numbers and dealers. */
const quoteMeta = new Map<string, { date: Date }>();
const invoiceMeta = new Map<string, { date: Date; no: string; dealer: Dealer; noGstin: boolean }>();
const villageEn = (code: string): string => code.charAt(0) + code.slice(1).toLowerCase();

async function quotation(farmerKey: string, c: ComponentSeed, dealer: Dealer, at: Date, opts: { modelIdx?: number; noGstin?: boolean; price?: number } = {}): Promise<Buffer> {
  const f = farmerOf(farmerKey);
  quoteMeta.set(f.name, { date: at });
  return renderQuotation({
    dealer: opts.noGstin ? { ...dealer, gstin: null } : dealer,
    quotationNo: `Q/${istYear(NOW)}/${100 + appSeq * 7}`,
    date: at,
    farmerName: f.name,
    village: villageEn(f.village),
    machine: specOf(c, opts.modelIdx ?? 0),
    totalInclGst: opts.price ?? c.spec.price,
  });
}

async function testReport(c: ComponentSeed, modelIdx = 0): Promise<Buffer> {
  const m = c.testedModels[modelIdx];
  const inst = INSTITUTE_ADDRESS[m.institute] ?? { full: m.institute, address: "" };
  const validUntil = new Date(`${m.validUntil}T00:00:00Z`);
  return renderTestReport({ institute: inst.full, instituteAddress: inst.address, reportNo: m.reportNo, machine: specOf(c, modelIdx), issueDate: new Date(validUntil.getTime() - 5 * 365 * DAY), validUntil });
}

async function rc(farmerKey: string, regNo: string): Promise<Buffer> {
  const f = farmerOf(farmerKey);
  return renderRc({ regNo, ownerName: f.name.toUpperCase(), address: `${villageEn(f.village)}, Tal. Purandar, Dist. Pune`, tractor: "Mahindra 275 DI (39 HP)", regDate: new Date(Date.UTC(2019, 4, 14)) });
}

async function invoice(farmerKey: string, c: ComponentSeed, dealer: Dealer, date: Date, serial: string, total: number, opts: { noGstin?: boolean } = {}): Promise<Buffer> {
  const f = farmerOf(farmerKey);
  const invoiceNo = `INV/${istYear(NOW)}/${1000 + appSeq * 13}`;
  invoiceMeta.set(f.name, { date, no: invoiceNo, dealer, noGstin: !!opts.noGstin });
  return renderInvoice({
    dealer: opts.noGstin ? { ...dealer, gstin: null } : dealer,
    invoiceNo,
    date,
    farmerName: f.name,
    village: villageEn(f.village),
    machine: specOf(c),
    serialNo: serial,
    totalInclGst: total,
    paymentMode: `NEFT, buyer's own a/c (UTR ${String(400000000000 + appSeq * 7919)})`,
  });
}

function passScrutiny(c: ComponentSeed, dealer: Dealer, price: number, farmerName: string, modelIdx = 0): DocScrutinyResult {
  const m = c.testedModels[modelIdx];
  return {
    quotation: { legible: true, dealerName: dealer.name, dealerGstin: dealer.gstin ?? "", quotationDate: quoteMeta.has(farmerName) ? fmtDate(quoteMeta.get(farmerName)!.date) : "", maker: m.maker, model: m.model, hp: c.spec.hp, priceInclGst: price },
    testReport: { legible: true, institute: m.institute, reportNumber: m.reportNo, maker: m.maker, model: m.model, issueDate: fmtDate(new Date(new Date(`${m.validUntil}T00:00:00Z`).getTime() - 5 * 365 * DAY)), validUntil: m.validUntil },
    tractorRc: c.tractorDrawn ? { legible: true, ownerName: farmerName.toUpperCase(), registrationNo: "MH-12-AB-4521" } : null,
    checks: [
      { code: "QUOTATION_MATCHES_APPLICATION", result: "PASS", evidenceMr: `दरपत्रकातील यंत्र (${m.model}) अर्जातील बाबीशी जुळते.`, documentKind: "QUOTATION" },
      { code: "TEST_REPORT_MATCHES_QUOTATION", result: "PASS", evidenceMr: `तपासणी अहवाल व दरपत्रक दोन्ही ${m.maker} ${m.model} मॉडेलचे आहेत.`, documentKind: "TEST_REPORT" },
      { code: "MODEL_ON_TESTED_LIST", result: "PASS", evidenceMr: `${m.model} मॉडेल तपासलेल्या मॉडेलच्या यादीत आहे.`, documentKind: "APPLICATION" },
      { code: "TEST_REPORT_VALID", result: "PASS", evidenceMr: `अहवाल ${m.validUntil} पर्यंत वैध आहे.`, documentKind: "TEST_REPORT" },
      { code: "INSTITUTE_APPROVED", result: "PASS", evidenceMr: `${m.institute} ही मान्यताप्राप्त संस्था आहे.`, documentKind: "TEST_REPORT" },
      { code: "DEALER_GSTIN_PRESENT", result: "PASS", evidenceMr: `दरपत्रकावर GSTIN ${dealer.gstin ?? ""} आहे.`, documentKind: "QUOTATION" },
      { code: "PRICE_PRESENT", result: "PASS", evidenceMr: `GST सह किंमत ₹${price.toLocaleString("en-IN")}.`, documentKind: "QUOTATION" },
      { code: "NO_PRIOR_BENEFIT", result: "PASS", evidenceMr: "मागील १० वर्षांत याच बाबीचा लाभ घेतलेला नाही.", documentKind: "APPLICATION" },
    ],
    summaryMr: "सर्व कागदपत्रे जुळतात",
    suggestedAction: "FORWARD",
    redoKinds: [],
    draftReasonMr: "",
  };
}

// ---------- scenario ----------

async function main(): Promise<void> {
  const e = env();
  // Check before wiping anything: a missing password must not leave a half-seeded database.
  if (!process.env.SEED_OFFICER_PASSWORD) throw new Error("SEED_OFFICER_PASSWORD is required");
  // docker compose runs the seed on every start with --if-empty: seed the first time, keep data after that.
  if (process.argv.includes("--if-empty") && (await prisma.user.count()) > 0) {
    console.log("Database already has data; seed skipped. Run without --if-empty to reset it.");
    return;
  }
  console.log(`Seeding (${e.STORAGE_DRIVER} storage) …`);

  await prisma.$transaction([
    prisma.event.deleteMany(),
    prisma.aiSuggestion.deleteMany(),
    prisma.inspection.deleteMany(),
    prisma.document.deleteMany(),
    prisma.application.deleteMany(),
    prisma.priorBenefit.deleteMany(),
    prisma.talukaTarget.deleteMany(),
    prisma.sequence.deleteMany(),
    prisma.farmerProfile.deleteMany(),
    prisma.officerProfile.deleteMany(),
    prisma.user.deleteMany(),
    prisma.component.deleteMany(),
  ]);

  for (const [i, c] of COMPONENTS.entries()) {
    const { spec: _spec, ...row } = c;
    await prisma.component.create({ data: { ...row, testedModels: row.testedModels as unknown as Prisma.InputJsonValue, sortOrder: i } });
  }

  const officer = await prisma.user.create({
    data: {
      role: "OFFICER",
      officer: {
        create: {
          loginId: OFFICER_LOGIN,
          passwordHash: await bcrypt.hash(process.env.SEED_OFFICER_PASSWORD, 10),
          name: "Pradeep Jagdale",
          designationMr: "सहाय्यक कृषी अधिकारी",
          designationEn: "Assistant Agriculture Officer",
          circleMr: "सासवड मंडळ",
          circleEn: "Saswad circle",
          villages: ["SASWAD", "JEJURI", "WALHE", "NIRA", "PISARVE", "KODIT"],
        },
      },
    },
  });
  officerByTaluka.set("PURANDAR", officer.id);

  // A second circle in another taluka: its files are invisible to officer.saswad (jurisdiction), and its
  // yearly target is full, so it shows the waiting list without blocking the Purandar demo farmer.
  const officer2 = await prisma.user.create({
    data: {
      role: "OFFICER",
      officer: {
        create: {
          loginId: OFFICER2_LOGIN,
          passwordHash: await bcrypt.hash(process.env.SEED_OFFICER_PASSWORD, 10),
          name: "Sunil Wagh",
          designationMr: "सहाय्यक कृषी अधिकारी",
          designationEn: "Assistant Agriculture Officer",
          circleMr: "मोरगाव मंडळ",
          circleEn: "Morgaon circle",
          villages: ["MORGAON", "SUPE", "LONI_BHAPKAR"],
        },
      },
    },
  });
  officerByTaluka.set("BARAMATI", officer2.id);

  for (const f of FARMERS) {
    const u = await prisma.user.create({
      data: {
        role: "FARMER",
        farmer: {
          create: {
            aadhaarHash: aadhaarHash(demoAadhaar(f.key)),
            aadhaarLast4: aadhaarLast4(demoAadhaar(f.key)),
            name: f.name,
            mobile: f.mobile,
            gender: f.gender,
            category: f.category,
            isSmallMarginal: f.isSmallMarginal,
            ownsTractor: f.ownsTractor,
            village: f.village,
            taluka: talukaOfVillage(f.village) ?? "",
            district: DISTRICT.code,
            bankMasked: `XXXXXXXX${f.mobile.slice(-4)}`,
            landParcels: f.land,
          },
        },
      },
    });
    userIds.set(f.key, u.id);
  }

  const S = DEALERS.SAMARTH;
  const K = DEALERS.KHANDOBA;
  const N = DEALERS.NIRA;

  // S1 · Ramesh Jagtap · rotavator · resubmitted, still has a model mismatch (RV-6 quotation, RV-6X test report). Live AI should catch it.
  {
    const c = comp("ROTAVATOR_6FT_35_40");
    const a = await newApp(MISMATCH_FARMER, c.id, ago(16, 3));
    await doc(a, "QUOTATION", await quotation(MISMATCH_FARMER, c, K, ago(15), { noGstin: true }), ago(14, 5), { fileName: "quotation.jpg" });
    await doc(a, "TEST_REPORT", await testReport(c, 1), ago(14, 5), { fileName: "test_report.jpg" });
    await doc(a, "TRACTOR_RC", await rc(MISMATCH_FARMER, "MH-42-H-1187"), ago(14, 5), { fileName: "rc.jpg" });
    await event(a, "DOCUMENTS_SUBMITTED", ago(14, 4), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "DOCUMENT_SCRUTINY", data: { documents: [{ kind: "QUOTATION", version: 1 }, { kind: "TEST_REPORT", version: 1 }, { kind: "TRACTOR_RC", version: 1 }] } });
    await event(a, "SENT_BACK", ago(11, 2), "OFFICER", {
      from: "DOCUMENT_SCRUTINY",
      to: "DOCUMENTS_SENT_BACK",
      reason: "दरपत्रकावर विक्रेत्याचा GSTIN क्रमांक नाही. कृपया त्याच विक्रेत्याकडून GSTIN असलेले नवीन दरपत्रक अपलोड करा.",
      data: { redoKinds: ["QUOTATION"] },
    });
    await doc(a, "QUOTATION", await quotation(MISMATCH_FARMER, c, K, ago(10)), ago(9, 6), { fileName: "quotation_new.jpg" });
    await event(a, "DOCUMENTS_RESUBMITTED", ago(9, 5), "FARMER", { from: "DOCUMENTS_SENT_BACK", to: "DOCUMENT_SCRUTINY", data: { documents: [{ kind: "QUOTATION", version: 2 }, { kind: "TEST_REPORT", version: 1 }, { kind: "TRACTOR_RC", version: 1 }] } });
    await setApp(a, { status: "DOCUMENT_SCRUTINY", stageEnteredAt: ago(9, 5), sendBackCount: 1, lastResubmittedAt: ago(9, 5), docsDueAt: plus(ago(11, 2), 10) });
  }

  // S2 · Anil Kunjir · seed drill · fresh in scrutiny, AI not yet run.
  {
    const c = comp("SEED_DRILL_9R_35_40");
    const a = await newApp("F03", c.id, ago(5));
    await doc(a, "QUOTATION", await quotation("F03", c, S, ago(4)), ago(2, 4));
    await doc(a, "TEST_REPORT", await testReport(c, 0), ago(2, 4));
    await doc(a, "TRACTOR_RC", await rc("F03", "MH-12-KT-3310"), ago(2, 4));
    await event(a, "DOCUMENTS_SUBMITTED", ago(2, 3), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "DOCUMENT_SCRUTINY", data: { documents: [{ kind: "QUOTATION", version: 1 }, { kind: "TEST_REPORT", version: 1 }, { kind: "TRACTOR_RC", version: 1 }] } });
    await setApp(a, { status: "DOCUMENT_SCRUTINY", stageEnteredAt: ago(2, 3) });
  }

  // S3 · Sanjay Kamthe · power tiller · clean file, past the 7-day target (उशीर). Seeded AI says forward.
  {
    const c = comp("POWER_TILLER_8HP");
    const a = await newApp("F04", c.id, ago(12));
    await doc(a, "QUOTATION", await quotation("F04", c, S, ago(10)), ago(8, 6));
    await doc(a, "TEST_REPORT", await testReport(c, 0), ago(8, 6));
    await event(a, "DOCUMENTS_SUBMITTED", ago(8, 5), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "DOCUMENT_SCRUTINY", data: { documents: [{ kind: "QUOTATION", version: 1 }, { kind: "TEST_REPORT", version: 1 }] } });
    await setApp(a, { status: "DOCUMENT_SCRUTINY", stageEnteredAt: ago(8, 5) });
    await aiSuggestion(a, "DOC_SCRUTINY", null, passScrutiny(c, S, c.spec.price, "Sanjay Kamthe"), ago(7, 2));
  }

  // S4 · Vaishali Zende · power sprayer · quotation without GSTIN; seeded AI suggests send back (AI: समस्या).
  {
    const c = comp("POWER_SPRAYER_16L");
    const a = await newApp("F05", c.id, ago(7));
    await doc(a, "QUOTATION", await quotation("F05", c, N, ago(5), { noGstin: true }), ago(3, 2));
    await doc(a, "TEST_REPORT", await testReport(c, 0), ago(3, 2));
    await event(a, "DOCUMENTS_SUBMITTED", ago(3, 1), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "DOCUMENT_SCRUTINY", data: { documents: [{ kind: "QUOTATION", version: 1 }, { kind: "TEST_REPORT", version: 1 }] } });
    await setApp(a, { status: "DOCUMENT_SCRUTINY", stageEnteredAt: ago(3, 1) });
    const out = passScrutiny(c, N, c.spec.price, "Vaishali Zende");
    out.quotation.dealerGstin = "";
    out.checks = out.checks.map((ch) =>
      ch.code === "DEALER_GSTIN_PRESENT" ? { ...ch, result: "FAIL" as const, evidenceMr: "दरपत्रकावर विक्रेत्याचा GSTIN क्रमांक छापलेला नाही (\"GST registration applied for\" असे लिहिले आहे)." } : ch,
    );
    out.summaryMr = "दरपत्रकावर विक्रेत्याचा GSTIN नाही";
    out.suggestedAction = "SEND_BACK";
    out.redoKinds = ["QUOTATION"];
    out.draftReasonMr = "आपण अपलोड केलेल्या दरपत्रकावर विक्रेत्याचा GSTIN क्रमांक नाही. कृपया GSTIN असलेल्या नोंदणीकृत विक्रेत्याकडून नवीन दरपत्रक घेऊन अपलोड करा.";
    await aiSuggestion(a, "DOC_SCRUTINY", null, out, ago(2, 20));
  }

  // S5 · Prakash Borawake · cultivator · sent back for an expired test report; farmer deadline in 2 days (मुदत जवळ).
  {
    const c = comp("CULTIVATOR_9T_35_40");
    const a = await newApp("F06", c.id, ago(15));
    await doc(a, "QUOTATION", await quotation("F06", c, S, ago(13), { modelIdx: 1 }), ago(11, 3));
    await doc(a, "TEST_REPORT", await testReport(c, 1), ago(11, 3));
    await doc(a, "TRACTOR_RC", await rc("F06", "MH-12-PB-0917"), ago(11, 3));
    await event(a, "DOCUMENTS_SUBMITTED", ago(11, 2), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "DOCUMENT_SCRUTINY" });
    await event(a, "SENT_BACK", ago(8, 1), "OFFICER", {
      from: "DOCUMENT_SCRUTINY",
      to: "DOCUMENTS_SENT_BACK",
      reason: "आपण अपलोड केलेल्या ST-9 मॉडेलच्या तपासणी अहवालाची वैधता 30/06/2025 रोजी संपली आहे. कृपया वैध तपासणी अहवाल असलेल्या मॉडेलचे दरपत्रक व अहवाल अपलोड करा.",
      data: { redoKinds: ["QUOTATION", "TEST_REPORT"] },
    });
    await setApp(a, { status: "DOCUMENTS_SENT_BACK", stageEnteredAt: ago(8, 1), sendBackCount: 1, docsDueAt: plus(ago(8, 1), 10) });
  }

  // S6 · Meena Shinde · rotavator 5 ft · selected 4 days ago, documents pending.
  {
    const a = await newApp("F07", "ROTAVATOR_5FT_20_35", ago(4, 2));
    await setApp(a, { status: "PENDING_DOCUMENT_UPLOAD", stageEnteredAt: ago(4, 2), docsDueAt: plus(ago(4, 2), 10) });
  }

  // Helper for files that passed step 1.
  async function throughPresanction(farmerKey: string, c: ComponentSeed, dealer: Dealer, appliedDaysAgo: number, psDaysAgo: number): Promise<Application> {
    const f = farmerOf(farmerKey);
    const a = await newApp(farmerKey, c.id, ago(appliedDaysAgo));
    await doc(a, "QUOTATION", await quotation(farmerKey, c, dealer, ago(appliedDaysAgo - 1)), ago(appliedDaysAgo - 2));
    await doc(a, "TEST_REPORT", await testReport(c, 0), ago(appliedDaysAgo - 2));
    if (c.tractorDrawn) await doc(a, "TRACTOR_RC", await rc(farmerKey, `MH-12-${f.mobile.slice(-4)}`), ago(appliedDaysAgo - 2));
    await event(a, "DOCUMENTS_SUBMITTED", ago(appliedDaysAgo - 2, -1), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "DOCUMENT_SCRUTINY" });
    const sid = await aiSuggestion(a, "DOC_SCRUTINY", null, passScrutiny(c, dealer, c.spec.price, f.name), ago(psDaysAgo, 3));
    await prisma.aiSuggestion.update({ where: { id: sid }, data: { disposition: "USED" } });
    const psAt = ago(psDaysAgo, 2);
    const psNo = nextPs();
    const profile = { category: f.category, isSmallMarginal: f.isSmallMarginal, gender: f.gender };
    const indicative = computeSubsidy(profile, c, c.spec.price).subsidy;
    await event(a, "FORWARDED", psAt, "OFFICER", { from: "DOCUMENT_SCRUTINY", to: "PENDING_INVOICE_UPLOAD", aiSuggestionId: sid, data: { aiSlot: "DOC_SCRUTINY", aiSuggestedAction: "FORWARD", aiDisposition: "USED" } });
    await event(a, "PRESANCTION_ISSUED", new Date(psAt.getTime() + 1), "SYSTEM", { from: "PENDING_INVOICE_UPLOAD", to: "PENDING_INVOICE_UPLOAD", data: { presanctionNo: psNo, validUntil: plus(psAt, 30).toISOString(), amount: indicative } });
    return setApp(a, {
      status: "PENDING_INVOICE_UPLOAD",
      stageEnteredAt: psAt,
      presanctionNo: psNo,
      presanctionAt: psAt,
      presanctionValidUntil: plus(psAt, 30),
      indicativeSubsidy: indicative,
    });
  }

  // S7 · Ganesh Jadhav · pre-sanction lapsing in 2 days.
  await throughPresanction("F08", comp("ROTAVATOR_5FT_20_35"), K, 36, 28);
  // S8 · Rohini Kadam · pre-sanction 5 days ago.
  await throughPresanction("F09", comp("POWER_SPRAYER_16L"), S, 14, 5);

  async function invoiceStep(a: Application, farmerKey: string, c: ComponentSeed, dealer: Dealer, invoiceDaysAgo: number, total: number, serial: string, opts: { noGstin?: boolean } = {}): Promise<Application> {
    const psAt = a.presanctionAt ?? NOW;
    const invDate = plus(psAt, Math.max(1, Math.round((NOW.getTime() - psAt.getTime()) / DAY - invoiceDaysAgo - 1)));
    await doc(a, "INVOICE", await invoice(farmerKey, c, dealer, invDate, serial, total, opts), ago(invoiceDaysAgo, 1), { fileName: "gst_bill.jpg" });
    await event(a, "INVOICE_SUBMITTED", ago(invoiceDaysAgo), "FARMER", { from: "PENDING_INVOICE_UPLOAD", to: "SPOT_INSPECTION", data: { documents: [{ kind: "INVOICE", version: 1 }] } });
    return setApp(a, { status: "SPOT_INSPECTION", stageEnteredAt: ago(invoiceDaysAgo) });
  }

  // S9 · Dattatray Gaikwad · rotavator · invoice in, ready for the spot inspection (bill ₹98,200 vs quotation ₹96,500).
  {
    const c = comp("ROTAVATOR_6FT_35_40");
    let a = await throughPresanction("F10", c, S, 24, 15);
    a = await invoiceStep(a, "F10", c, S, 4, 98200, "RV6-24-55102");
  }

  // S10 · Kiran Lonkar · thresher · invoice without GSTIN, sent back.
  {
    const c = comp("THRESHER_MULTICROP_35_40");
    let a = await throughPresanction("F11", c, N, 26, 18);
    a = await invoiceStep(a, "F11", c, N, 10, 215000, "MT40-24-11873", { noGstin: true });
    await event(a, "SENT_BACK", ago(8), "OFFICER", {
      from: "SPOT_INSPECTION",
      to: "INVOICE_SENT_BACK",
      reason: "आपल्या खरेदी देयकावर विक्रेत्याचा GSTIN क्रमांक नाही. कृपया त्याच विक्रेत्याकडून GSTIN असलेले कर देयक (Tax Invoice) घेऊन अपलोड करा.",
      data: { redoKinds: ["INVOICE"] },
    });
    await setApp(a, { status: "INVOICE_SENT_BACK", stageEnteredAt: ago(8), sendBackCount: 1 });
  }

  async function inspected(a: Application, farmerKey: string, c: ComponentSeed, bill: number, serial: string, inspDaysAgo: number): Promise<Application> {
    const f = farmerOf(farmerKey);
    const gps = VILLAGE_GPS[f.village];
    const at = ago(inspDaysAgo, 4);
    const pos = { lat: gps.lat + 0.0021, lng: gps.lng - 0.0013 };
    await doc(a, "INSPECTION_PHOTO", await renderMachinePhoto({ caption: c.testedModels[0].model, lat: pos.lat, lng: pos.lng, when: at }), at, { by: "OFFICER", gps: pos, fileName: "machine_photo.jpg" });
    const im = invoiceMeta.get(f.name);
    const inv: InspectionInvoiceResult = {
      invoice: {
        legible: true,
        invoiceNumber: im?.no ?? "",
        invoiceDate: im ? fmtDate(im.date) : "",
        dealerName: im?.dealer.name ?? "",
        dealerGstin: im && !im.noGstin ? im.dealer.gstin ?? "" : "", maker: c.testedModels[0].maker, model: c.testedModels[0].model, serialNumber: serial, amountInclGst: bill },
      checks: [
        { code: "INVOICE_MODEL_MATCHES_QUOTATION", result: "PASS", evidenceMr: `देयक व दरपत्रक दोन्ही ${c.testedModels[0].model} मॉडेलचे.`, documentKind: "INVOICE" },
        { code: "INVOICE_DEALER_MATCHES_QUOTATION", result: "PASS", evidenceMr: "विक्रेता व GSTIN दरपत्रकाप्रमाणेच.", documentKind: "INVOICE" },
        { code: "GSTIN_PRESENT", result: "PASS", evidenceMr: "देयकावर GSTIN आहे.", documentKind: "INVOICE" },
        { code: "AMOUNT_CLOSE_TO_QUOTATION", result: "PASS", evidenceMr: `देयक रक्कम ₹${bill.toLocaleString("en-IN")}, दरपत्रकाच्या ५% मर्यादेत.`, documentKind: "INVOICE" },
      ],
      summaryMr: "देयक दरपत्रकाशी जुळते",
      suggestedAction: "FORWARD",
      draftReasonMr: "",
    };
    const sid = await aiSuggestion(a, "INSPECTION", "INVOICE", inv, ago(inspDaysAgo, 5));
    await prisma.aiSuggestion.update({ where: { id: sid }, data: { disposition: "USED" } });
    const visit = fmtDate(at);
    const reportMr = `दि. ${visit} रोजी लाभार्थी ${f.name}, मु. ${villageLabel(f.village, "mr")}, ता. ${talukaLabel(talukaOfVillage(f.village) ?? "", "mr")} (गट क्र. ${f.land[0].surveyNo}) यांच्याकडे प्रत्यक्ष भेट दिली. ${c.nameMr} (${c.testedModels[0].maker}, मॉडेल ${c.testedModels[0].model}, अनुक्रमांक ${serial}) लाभार्थ्याकडे प्रत्यक्ष आढळले. मूळ कर देयक पाहिले; देयक रक्कम ₹${bill.toLocaleString("en-IN")} (GST सह) लाभार्थ्याच्या स्वतःच्या बँक खात्यातून NEFT द्वारे दिल्याचे दिसून आले. यंत्रावर लाभार्थी, योजना, वर्ष, MRP व अनुदान कायमस्वरूपी लिहिलेले आहे. यंत्र नवीन व सुस्थितीत असून शेतात वापरात आहे. स्थानासह फोटो घेतला आहे. वरीलप्रमाणे तपासणी करून अनुदान देण्याची शिफारस करण्यात येत आहे.`;
    await prisma.inspection.create({
      data: {
        applicationId: a.id,
        officerUserId: officerOf(a),
        visitedAt: at,
        checklist: { machinePresent: true, originalBillSeen: true, markingPresent: true, paidFromOwnAccount: true, goodCondition: true },
        serialNumber: serial,
        notesMr: "यंत्र नवीन, शेतात वापरात. मार्किंग आहे.",
        reportMr,
        confirmedBillAmount: bill,
      },
    });
    const fwd = ago(inspDaysAgo, 3);
    await event(a, "INSPECTION_RECORDED", fwd, "OFFICER", { from: "SPOT_INSPECTION", to: "PAYMENT_RECOMMENDATION", data: { billAmount: bill } });
    await event(a, "FORWARDED", new Date(fwd.getTime() + 1), "OFFICER", { from: "PAYMENT_RECOMMENDATION", to: "PAYMENT_RECOMMENDATION", aiSuggestionId: sid, data: { aiSlot: "INSPECTION_INVOICE", aiSuggestedAction: "FORWARD", aiDisposition: "USED" } });
    return setApp(a, { status: "PAYMENT_RECOMMENDATION", stageEnteredAt: fwd, billAmountInclGst: bill });
  }

  // S11 · Sachin Mehetre · power tiller · inspected yesterday, ready for payment (₹1,74,000 bill, ceiling ₹85,000).
  {
    const c = comp("POWER_TILLER_8HP");
    let a = await throughPresanction("F12", c, S, 34, 25);
    a = await invoiceStep(a, "F12", c, S, 14, 174000, "PT9-24-30871");
    await inspected(a, "F12", c, 174000, "PT9-24-30871", 1);
  }

  // S12 · Shobha Kunjir · cultivator · payment step waiting 5 days (उशीर, target 3).
  {
    const c = comp("CULTIVATOR_9T_35_40");
    let a = await throughPresanction("F13", c, K, 40, 30);
    a = await invoiceStep(a, "F13", c, K, 12, 39000, "SC9-24-07731");
    await inspected(a, "F13", c, 39000, "SC9-24-07731", 5);
  }

  // S13 · Balasaheb Tupe · power sprayer · fund disbursed.
  {
    const c = comp("POWER_SPRAYER_16L");
    let a = await throughPresanction("F14", c, S, 70, 60);
    a = await invoiceStep(a, "F14", c, S, 50, 14800, "PS16-24-99120");
    a = await inspected(a, "F14", c, 14800, "PS16-24-99120", 45);
    const amount = computeSubsidy({ category: "GENERAL", isSmallMarginal: true, gender: "M" }, c, 14800).subsidy;
    await event(a, "PAYMENT_APPROVED", ago(42), "OFFICER", { from: "PAYMENT_RECOMMENDATION", to: "FUND_DISBURSED", data: { amount, billAmount: 14800 } });
    await event(a, "FUND_DISBURSED", ago(42, -1), "SYSTEM", { from: "FUND_DISBURSED", to: "FUND_DISBURSED", data: { amount } });
    await setApp(a, { status: "FUND_DISBURSED", stageEnteredAt: ago(42), finalSubsidy: amount });
  }

  // S14 · Nitin Darekar · reaper · rejected: same item taken in 2021.
  {
    const c = comp("REAPER_SELF_PROPELLED");
    await prisma.priorBenefit.create({ data: { farmerUserId: userIds.get("F15") ?? "", componentId: c.id, year: 2021 } });
    const a = await newApp("F15", c.id, ago(14));
    await doc(a, "QUOTATION", await quotation("F15", c, K, ago(12)), ago(11));
    await doc(a, "TEST_REPORT", await testReport(c, 0), ago(11));
    await event(a, "DOCUMENTS_SUBMITTED", ago(11, -1), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "DOCUMENT_SCRUTINY" });
    await event(a, "REJECTED", ago(6), "OFFICER", {
      from: "DOCUMENT_SCRUTINY",
      to: "REJECTED",
      reason: "आपण 2021 मध्ये याच बाबीसाठी (स्वयंचलित रीपर) अनुदान घेतले आहे. योजनेनुसार १० वर्षांत त्याच बाबीसाठी पुन्हा लाभ देता येत नाही.",
      data: { rejectCode: "PRIOR_BENEFIT" },
    });
    await setApp(a, { status: "REJECTED", stageEnteredAt: ago(6), holdsSlot: false });
  }

  // S15 · Asha Bhosale · brush cutter · documents not uploaded in 10 days (SLA cancelled).
  {
    const a = await newApp("F16", "BRUSH_CUTTER", ago(25));
    await event(a, "SLA_CANCELLED", ago(15), "SYSTEM", { from: "PENDING_DOCUMENT_UPLOAD", to: "SLA_CANCELLED" });
    await setApp(a, { status: "SLA_CANCELLED", stageEnteredAt: ago(15), holdsSlot: false });
  }

  // S16 · Vikas Chavan · seed drill · pre-sanction lapsed (no invoice in 30 days).
  {
    const a = await throughPresanction("F17", comp("SEED_DRILL_9R_35_40"), S, 55, 45);
    await event(a, "PRESANCTION_LAPSED", ago(15), "SYSTEM", { from: "PENDING_INVOICE_UPLOAD", to: "PRESANCTION_LAPSED" });
    await setApp(a, { status: "PRESANCTION_LAPSED", stageEnteredAt: ago(15), holdsSlot: false });
  }

  // S17 · Pooja Garud · power sprayer · cancelled by the applicant.
  {
    const a = await newApp("F18", "POWER_SPRAYER_16L", ago(18));
    await event(a, "CANCELLED_BY_APPLICANT", ago(10), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "CANCELLED_BY_APPLICANT" });
    await setApp(a, { status: "CANCELLED_BY_APPLICANT", stageEnteredAt: ago(10), holdsSlot: false });
  }

  // ---------- Baramati taluka (officer.morgaon): target 2, both slots taken, one file waiting ----------

  // S18 · Vitthal Pawar · power sprayer · in document scrutiny (AI not yet run).
  {
    const c = comp("POWER_SPRAYER_16L");
    const a = await newApp("F19", c.id, ago(9));
    await doc(a, "QUOTATION", await quotation("F19", c, N, ago(8)), ago(3, 2));
    await doc(a, "TEST_REPORT", await testReport(c, 0), ago(3, 2));
    await event(a, "DOCUMENTS_SUBMITTED", ago(3, 1), "FARMER", { from: "PENDING_DOCUMENT_UPLOAD", to: "DOCUMENT_SCRUTINY", data: { documents: [{ kind: "QUOTATION", version: 1 }, { kind: "TEST_REPORT", version: 1 }] } });
    await setApp(a, { status: "DOCUMENT_SCRUTINY", stageEnteredAt: ago(3, 1) });
  }

  // S19 · Lata Khomne · brush cutter · selected, documents pending.
  {
    const a = await newApp("F20", "BRUSH_CUTTER", ago(6));
    await setApp(a, { status: "PENDING_DOCUMENT_UPLOAD", stageEnteredAt: ago(6), docsDueAt: plus(ago(6), 10) });
  }

  // S20 · Dnyaneshwar Tawre · power sprayer · applied after the Baramati target filled: waiting list no. 1.
  {
    const a = await newApp(WAITLISTED_FARMER, "POWER_SPRAYER_16L", ago(2, 4), false);
    await event(a, "WAITLISTED", new Date(ago(2, 4).getTime() + 2000), "SYSTEM", { to: "WAITLISTED", data: { waitlistPosition: 1 } });
  }

  const year = istYear(NOW);
  const usedIn = (taluka: string) => prisma.application.count({ where: { holdsSlot: true, taluka } });
  const usedPurandar = await usedIn("PURANDAR");
  const usedBaramati = await usedIn("BARAMATI");
  await prisma.talukaTarget.createMany({
    data: [
      { taluka: "PURANDAR", year, target: 40, used: usedPurandar },
      { taluka: "BARAMATI", year, target: usedBaramati, used: usedBaramati },
    ],
  });
  await prisma.sequence.createMany({
    data: [
      { name: appNoSequence(year), value: appSeq },
      { name: `PS-${year}`, value: psSeq },
    ],
  });

  const count = await prisma.application.groupBy({ by: ["status"], _count: true });
  console.log("Applications by status:", Object.fromEntries(count.map((c) => [c.status, c._count])));
  console.log(`Taluka targets ${year}: Purandar ${usedPurandar}/40 used, Baramati ${usedBaramati}/${usedBaramati} (full)`);
  console.log(`Officer logins (password from SEED_OFFICER_PASSWORD): ${OFFICER_LOGIN} (Purandar), ${OFFICER2_LOGIN} (Baramati)`);
  console.log(`Demo farmer (no application yet): Sunita Pawar, Aadhaar ${groupAadhaar(demoAadhaar(DEMO_FARMER))}, OTP ${e.DEMO_OTP}`);
  console.log(`Farmer with the mismatch file: Ramesh Jagtap, Aadhaar ${groupAadhaar(demoAadhaar(MISMATCH_FARMER))}`);
  console.log(`Farmer on the waiting list: Dnyaneshwar Tawre, Aadhaar ${groupAadhaar(demoAadhaar(WAITLISTED_FARMER))}`);
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
