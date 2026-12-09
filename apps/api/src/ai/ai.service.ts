import { istDate, istYear, istDateTime } from "../common/time";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { AiKind, Application, Prisma } from "@prisma/client";
import {
  computeSubsidy,
  talukaLabel,
  villageLabel,
  DocScrutinyResult,
  InspectionInvoiceResult,
  InspectionReportResult,
  PaymentResult,
  PRIOR_BENEFIT_YEARS,
  type AiRequestInput,
  type AiSuggestionDto,
  type InspectionChecklist,
  type InspectionPart,
  type TestedModel,
} from "@kya/shared";
import { createHash } from "node:crypto";
import type { ZodType } from "zod";
import type { SessionUser } from "../common/auth";
import { AppError } from "../common/errors";
import { PrismaService } from "../common/prisma.service";
import { ApplicationsService } from "../applications/applications.service";
import { aiDto } from "../applications/mappers";
import { EventsService } from "../events/events.service";
import { STORAGE, type StorageDriver } from "../uploads/storage";
import { callStructured, fileBlock, MODEL, type ContentBlock } from "./ai.client";
import { SYSTEM_DOC_SCRUTINY, SYSTEM_INSPECTION_INVOICE, SYSTEM_INSPECTION_REPORT, SYSTEM_PAYMENT } from "./prompts";

/** Centrally approved farm machinery testing institutes (FMTTIs and state agricultural universities). */
export const APPROVED_INSTITUTES = [
  "CFMTTI, Budni (Madhya Pradesh)",
  "NRFMTTI, Hisar (Haryana)",
  "SRFMTTI, Anantapur (Andhra Pradesh)",
  "NERFMTTI, Biswanath Chariali (Assam)",
  "Mahatma Phule Krishi Vidyapeeth (MPKV), Rahuri",
  "Dr. Panjabrao Deshmukh Krishi Vidyapeeth (Dr. PDKV), Akola",
  "Vasantrao Naik Marathwada Krishi Vidyapeeth (VNMKV), Parbhani",
  "Dr. Balasaheb Sawant Konkan Krishi Vidyapeeth (DBSKKV), Dapoli",
  "Tamil Nadu Agricultural University (TNAU), Coimbatore",
  "Punjab Agricultural University (PAU), Ludhiana",
];

interface Prepared {
  kind: AiKind;
  part: InspectionPart | null;
  system: string;
  content: ContentBlock[];
  /** What the model saw, stored with the result (files by id and version, not bytes). */
  inputRecord: Record<string, unknown>;
  hash: string;
  schema: ZodType<unknown>;
}

const STATUS_FOR: Record<AiKind, string> = {
  DOC_SCRUTINY: "DOCUMENT_SCRUTINY",
  INSPECTION: "SPOT_INSPECTION",
  PAYMENT: "PAYMENT_RECOMMENDATION",
};

const sha = (s: string): string => createHash("sha256").update(s).digest("hex");

/**
 * Claude assistance at each officer step. Results are suggestions only: this service writes
 * AiSuggestion rows and officer-only events, and has no access to WorkflowService.
 */
@Injectable()
export class AiService {
  private readonly log = new Logger("AI");
  private readonly inFlight = new Map<string, Promise<AiSuggestionDto>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly apps: ApplicationsService,
    private readonly events: EventsService,
    @Inject(STORAGE) private readonly storage: StorageDriver,
  ) {}

  async run(user: SessionUser, applicationId: string, kind: AiKind, input: AiRequestInput): Promise<AiSuggestionDto> {
    const app = await this.apps.accessible(user, applicationId);
    if (app.status !== STATUS_FOR[kind]) throw new AppError(422, "ai.notApplicable");
    const part: InspectionPart | null = kind === "INSPECTION" ? input.part ?? "INVOICE" : null;
    const prepared = await this.prepare(app, kind, part);

    if (!input.force) {
      const cached = await this.prisma.aiSuggestion.findFirst({
        where: { applicationId, kind, part, inputHash: prepared.hash, state: "READY" },
        orderBy: { createdAt: "desc" },
      });
      if (cached) return aiDto(cached, app);
    }

    const key = `${applicationId}:${kind}:${part ?? ""}:${prepared.hash}`;
    const running = this.inFlight.get(key);
    if (running) return running;
    const p = this.execute(user, app, prepared).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, p);
    return p;
  }

  private async execute(user: SessionUser, app: Application, p: Prepared): Promise<AiSuggestionDto> {
    const result = await callStructured(p.system, p.content, p.schema);
    const base = {
      applicationId: app.id,
      kind: p.kind,
      part: p.part,
      inputHash: p.hash,
      model: MODEL,
      input: p.inputRecord as Prisma.InputJsonValue,
      latencyMs: result.latencyMs,
    };
    const row = await this.prisma.$transaction(async (tx) => {
      const r = result.ok
        ? await tx.aiSuggestion.create({
            data: { ...base, model: result.model || MODEL, state: "READY", output: result.output as Prisma.InputJsonValue, inputTokens: result.inputTokens, outputTokens: result.outputTokens },
          })
        : await tx.aiSuggestion.create({ data: { ...base, state: "FAILED", errorKey: result.errorKey } });
      const out = (result.ok ? result.output : {}) as { summaryMr?: string; suggestedAction?: string };
      await this.events.append(tx, {
        applicationId: app.id,
        type: result.ok ? "AI_SUGGESTION_READY" : "AI_SUGGESTION_FAILED",
        actorRole: "SYSTEM",
        actorUserId: null,
        aiSuggestionId: r.id,
        data: {
          aiSlot: p.kind === "INSPECTION" ? (p.part === "REPORT" ? "INSPECTION_REPORT" : "INSPECTION_INVOICE") : p.kind,
          ...(out.suggestedAction ? { aiSuggestedAction: out.suggestedAction } : {}),
          ...(out.summaryMr ? { aiSummaryMr: out.summaryMr } : {}),
          ...(result.ok ? {} : { errorKey: result.errorKey }),
        },
      });
      return r;
    });
    if (!result.ok) this.log.warn(`AI ${p.kind}${p.part ? `/${p.part}` : ""} failed for ${app.appNo} (by ${user.sub}): ${result.errorKey} ${result.detail}`);
    else this.log.log(`AI ${p.kind}${p.part ? `/${p.part}` : ""} ready for ${app.appNo} in ${result.latencyMs} ms (${result.inputTokens}/${result.outputTokens} tokens)`);
    return aiDto(row, app);
  }

  // ---------- inputs per kind ----------

  private async prepare(app: Application, kind: AiKind, part: InspectionPart | null): Promise<Prepared> {
    const farmer = await this.prisma.farmerProfile.findUniqueOrThrow({ where: { userId: app.farmerUserId } });
    const component = await this.prisma.component.findUniqueOrThrow({ where: { id: app.componentId } });
    const docs = await this.prisma.document.findMany({ where: { applicationId: app.id, state: "UPLOADED", supersededAt: null } });
    const profileFacts = {
      name: farmer.name,
      village: villageLabel(farmer.village, "mr"),
      taluka: talukaLabel(farmer.taluka, "mr"),
      category: farmer.category,
      isSmallMarginal: farmer.isSmallMarginal,
      gender: farmer.gender,
      ownsTractor: farmer.ownsTractor,
      landParcels: farmer.landParcels,
    };
    const applicationFacts = {
      appNo: app.appNo,
      appliedAt: istDate(app.appliedAt),
      mainComponent: component.mainEn,
      item: component.itemEn,
      wheelDrive: component.wheelDrive,
      hpRange: component.hpRange,
      machineType: component.typeEn,
      machineName: `${component.nameEn} / ${component.nameMr}`,
      tractorDrawn: component.tractorDrawn,
    };
    const today = istDate(new Date());
    const doc = (k: string) => docs.find((d) => d.kind === k);
    const label = (k: string, d: { version: number; fileName: string }): ContentBlock => ({ type: "text", text: `Document ${k} (version ${d.version}, file ${d.fileName}):` });
    const files = async (kinds: string[]): Promise<{ blocks: ContentBlock[]; record: { kind: string; documentId: string; version: number }[] }> => {
      const blocks: ContentBlock[] = [];
      const record: { kind: string; documentId: string; version: number }[] = [];
      for (const k of kinds) {
        const d = doc(k);
        if (!d) continue;
        const bytes = await this.storage.read(d.storagePath);
        blocks.push(label(k, d), fileBlock(d.mimeType, bytes));
        record.push({ kind: k, documentId: d.id, version: d.version });
      }
      return { blocks, record };
    };

    if (kind === "DOC_SCRUTINY") {
      const kinds = component.tractorDrawn ? ["QUOTATION", "TEST_REPORT", "TRACTOR_RC"] : ["QUOTATION", "TEST_REPORT"];
      const { blocks, record } = await files(kinds);
      if (!record.length) throw new AppError(422, "ai.noDocuments");
      const prior = await this.prisma.priorBenefit.findFirst({
        where: { farmerUserId: farmer.userId, year: { gt: istYear(new Date()) - PRIOR_BENEFIT_YEARS }, componentId: { in: (await this.sameItemIds(component.itemEn, component.nameEn)) } },
      });
      const facts = {
        today,
        application: applicationFacts,
        farmer: profileFacts,
        rcRequired: component.tractorDrawn,
        testedModels: component.testedModels as unknown as TestedModel[],
        approvedInstitutes: APPROVED_INSTITUTES,
        priorBenefit: prior ? { found: true, year: prior.year } : { found: false },
        documentsProvided: record.map((r) => r.kind),
      };
      const content: ContentBlock[] = [...blocks, { type: "text", text: `Facts (JSON):\n${JSON.stringify(facts)}` }];
      const hash = sha(JSON.stringify({ c: component.id, docs: record, p: profileFacts, prior: facts.priorBenefit }));
      return { kind, part: null, system: SYSTEM_DOC_SCRUTINY, content, inputRecord: { facts, documents: record }, hash, schema: DocScrutinyResult };
    }

    if (kind === "INSPECTION" && part === "INVOICE") {
      const { blocks, record } = await files(["INVOICE", "QUOTATION"]);
      if (!record.some((r) => r.kind === "INVOICE")) throw new AppError(422, "ai.noDocuments");
      const step1 = await this.latestReady(app.id, "DOC_SCRUTINY", null);
      const facts = {
        today,
        application: applicationFacts,
        farmer: { name: farmer.name, village: villageLabel(farmer.village, "mr") },
        presanction: { number: app.presanctionNo, issuedOn: (app.presanctionAt ? istDate(app.presanctionAt) : undefined), validUntil: (app.presanctionValidUntil ? istDate(app.presanctionValidUntil) : undefined) },
        quotationExtractedAtStep1: step1 ? (step1.output as unknown as DocScrutinyResult).quotation : null,
        testedModels: component.testedModels as unknown as TestedModel[],
      };
      const content: ContentBlock[] = [...blocks, { type: "text", text: `Facts (JSON):\n${JSON.stringify(facts)}` }];
      const hash = sha(JSON.stringify({ docs: record, ps: facts.presanction }));
      return { kind, part, system: SYSTEM_INSPECTION_INVOICE, content, inputRecord: { facts, documents: record }, hash, schema: InspectionInvoiceResult };
    }

    if (kind === "INSPECTION" && part === "REPORT") {
      const ins = await this.prisma.inspection.findUnique({ where: { applicationId: app.id } });
      const invoice = await this.latestReady(app.id, "INSPECTION", "INVOICE");
      const photos = docs.filter((d) => d.kind === "INSPECTION_PHOTO").map((d) => ({ lat: d.lat, lng: d.lng, accuracyM: d.accuracyM, capturedAt: d.capturedAt ? istDateTime(d.capturedAt) : null }));
      const yesNo = (v: boolean | null | undefined) => (v === true ? "होय" : v === false ? "नाही" : "उत्तर नाही");
      const cl = (ins?.checklist ?? {}) as Partial<InspectionChecklist>;
      const facts = {
        visitDate: istDate((ins?.visitedAt ?? new Date())),
        farmer: { name: farmer.name, village: villageLabel(farmer.village, "mr"), taluka: talukaLabel(farmer.taluka, "mr"), district: "पुणे", landParcels: farmer.landParcels },
        machine: { name: `${component.nameMr} (${component.nameEn})`, hpRange: component.hpRange },
        presanctionNo: app.presanctionNo,
        presanctionIssuedOn: app.presanctionAt ? istDate(app.presanctionAt) : null,
        presanctionValidUntil: app.presanctionValidUntil ? istDate(app.presanctionValidUntil) : null,
        testedModels: (component.testedModels as unknown as { maker: string; model: string }[]).map((m) => `${m.maker} ${m.model}`),
        tractorDrawn: component.tractorDrawn,
        tractorRcCheckedAtScrutiny: component.tractorDrawn ? "दस्तऐवज छाननीत ट्रॅक्टर आरसी तपासले व पूर्वसंमती दिली" : null,
        checklist: {
          "यंत्र प्रत्यक्ष शेतकऱ्याकडे आहे": yesNo(cl.machinePresent),
          "मूळ देयक पाहिले": yesNo(cl.originalBillSeen),
          "यंत्रावर लाभार्थी, योजना, वर्ष, MRP, अनुदान कायमस्वरूपी लिहिले": yesNo(cl.markingPresent),
          "रक्कम शेतकऱ्याच्या स्वतःच्या खात्यातून दिली": yesNo(cl.paidFromOwnAccount),
          "यंत्र सुस्थितीत": yesNo(cl.goodCondition),
        },
        serialNumber: ins?.serialNumber ?? "",
        confirmedBillAmount: ins?.confirmedBillAmount ?? null,
        officerNotes: ins?.notesMr ?? "",
        geoTaggedPhotos: photos,
        invoiceCheck: invoice ? invoice.output : null,
      };
      const content: ContentBlock[] = [{ type: "text", text: `Inspection facts (JSON):\n${JSON.stringify(facts)}` }];
      const hash = sha(JSON.stringify(facts));
      return { kind, part, system: SYSTEM_INSPECTION_REPORT, content, inputRecord: { facts }, hash, schema: InspectionReportResult };
    }

    // PAYMENT: the whole file as JSON; the amount is computed by code and passed as a fact.
    const [events, ins, step1, invoice] = await Promise.all([
      this.prisma.event.findMany({ where: { applicationId: app.id, type: { notIn: ["AI_SUGGESTION_READY", "AI_SUGGESTION_FAILED", "DOCUMENT_UPLOADED"] } }, orderBy: { at: "asc" } }),
      this.prisma.inspection.findUnique({ where: { applicationId: app.id } }),
      this.latestReady(app.id, "DOC_SCRUTINY", null),
      this.latestReady(app.id, "INSPECTION", "INVOICE"),
    ]);
    const profile = { category: farmer.category, isSmallMarginal: farmer.isSmallMarginal, gender: farmer.gender as "F" | "M" | "O" };
    const facts = {
      application: { ...applicationFacts, presanctionNo: app.presanctionNo, sendBackCount: app.sendBackCount },
      farmer: profileFacts,
      history: events.map((e) => ({ at: istDateTime(e.at), type: e.type, by: e.actorRole, reason: e.reasonMr })),
      step1DocumentCheck: step1?.output ?? null,
      step2InvoiceCheck: invoice?.output ?? null,
      inspection: ins
        ? { visitedAt: (ins.visitedAt ? istDate(ins.visitedAt) : undefined), checklist: ins.checklist, serialNumber: ins.serialNumber, report: ins.reportMr, confirmedBillAmount: ins.confirmedBillAmount }
        : null,
      geoTaggedPhotos: docs.filter((d) => d.kind === "INSPECTION_PHOTO").length,
      subsidyCalculatedByCode: app.billAmountInclGst ? computeSubsidy(profile, component, app.billAmountInclGst) : null,
    };
    const content: ContentBlock[] = [{ type: "text", text: `Whole file (JSON):\n${JSON.stringify(facts)}` }];
    const hash = sha(JSON.stringify(facts));
    return { kind, part: null, system: SYSTEM_PAYMENT, content, inputRecord: { facts }, hash, schema: PaymentResult };
  }

  private async sameItemIds(itemEn: string, nameEn: string): Promise<string[]> {
    const rows = await this.prisma.component.findMany({ where: { itemEn, nameEn }, select: { id: true } });
    return rows.map((r) => r.id);
  }

  private latestReady(applicationId: string, kind: AiKind, part: string | null) {
    return this.prisma.aiSuggestion.findFirst({ where: { applicationId, kind, part, state: "READY" }, orderBy: { createdAt: "desc" } });
  }
}
