import { Injectable } from "@nestjs/common";
import type { Application, Prisma, Status } from "@prisma/client";
import {
  computeSubsidy,
  DOCS_DUE_DAYS,
  findTransition,
  PRESANCTION_VALID_DAYS,
  REASON_MIN_LENGTH,
  REASON_REQUIRED,
  requiredDocumentKinds,
  TRANSITIONS,
  type Action,
  type ActorRole,
  type AiDisposition,
  type AiSlot,
  type DocScrutinyResult,
  type DocumentKind,
  type EventDataDto,
  type EventType,
  type InspectionChecklist,
  type InspectionInvoiceResult,
  type PaymentResult,
  type RejectCode,
  STEP_AI_SLOTS,
} from "@kya/shared";
import { AppError } from "../common/errors";
import { PrismaService, type Tx } from "../common/prisma.service";
import { addDays, istYear } from "../common/time";
import { EventsService, nextSequence } from "../events/events.service";

export interface Actor {
  role: ActorRole;
  userId: string | null;
}

export interface TransitionInput {
  expectedStatus?: Status;
  reasonMr?: string;
  rejectCode?: RejectCode;
  redoKinds?: DocumentKind[];
  aiSuggestionId?: string;
  noteMr?: string;
}

export interface TransitionResult {
  status: Status;
  eventId: string;
}

/**
 * The only code that changes Application.status (Dev doc B6). Every transition runs in one
 * database transaction: lock the row, check the expected status, look up the transition table,
 * run the guard, apply the effect, write the events, record the AI disposition.
 * AI results never reach this function except as the id of the suggestion the officer saw.
 */
@Injectable()
export class WorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
  ) {}

  async transition(applicationId: string, action: Action, actor: Actor, input: TransitionInput = {}): Promise<TransitionResult> {
    return this.prisma.$transaction((tx) => this.transitionInTx(tx, applicationId, action, actor, input), { timeout: 20000 });
  }

  async transitionInTx(tx: Tx, applicationId: string, action: Action, actor: Actor, input: TransitionInput): Promise<TransitionResult> {
    await tx.$queryRaw`SELECT id FROM "Application" WHERE id = ${applicationId} FOR UPDATE`;
    const app = await tx.application.findUnique({ where: { id: applicationId } });
    if (!app) throw new AppError(404, "common.notFound");
    if (input.expectedStatus && app.status !== input.expectedStatus) throw new AppError(409, "workflow.stale");

    const t = findTransition(app.status, action, actor.role);
    if (!t) {
      const existsForOtherRole = TRANSITIONS.some((x) => x.action === action && x.from.includes(app.status));
      const roleHasAction = TRANSITIONS.some((x) => x.action === action && x.actor === actor.role);
      throw existsForOtherRole && !roleHasAction ? new AppError(404, "common.notFound") : new AppError(422, "workflow.notAllowed");
    }

    const reason = input.reasonMr?.trim() ?? "";
    if (REASON_REQUIRED.includes(action) && reason.length < REASON_MIN_LENGTH) throw new AppError(422, "workflow.reasonRequired");

    const now = new Date();
    const update: Prisma.ApplicationUpdateInput = { status: t.to, stageEnteredAt: now };
    const events: { type: EventType; actorRole: ActorRole; data: EventDataDto; reason: boolean }[] = [];
    const baseData: EventDataDto = input.noteMr ? { noteMr: input.noteMr } : {};
    let freesSlot = false;

    switch (`${app.status}:${action}`) {
      case "WAITLISTED:SELECT": {
        Object.assign(update, { selectedAt: now, docsDueAt: addDays(now, DOCS_DUE_DAYS), holdsSlot: true });
        events.push({ type: "SELECTED", actorRole: "SYSTEM", data: {}, reason: false });
        break;
      }
      case "PENDING_DOCUMENT_UPLOAD:SUBMIT_DOCUMENTS":
      case "DOCUMENTS_SENT_BACK:SUBMIT_DOCUMENTS": {
        const docs = await this.activeDocs(tx, app.id);
        const component = await tx.component.findUniqueOrThrow({ where: { id: app.componentId } });
        const missing = requiredDocumentKinds(component.tractorDrawn).filter((k) => !docs.some((d) => d.kind === k));
        if (missing.length) throw new AppError(422, "submit.missingDocuments", { kinds: missing });
        const resubmit = app.status === "DOCUMENTS_SENT_BACK";
        if (resubmit) await this.assertRedoUploaded(tx, app, docs);
        if (resubmit) Object.assign(update, { lastResubmittedAt: now });
        events.push({
          type: resubmit ? "DOCUMENTS_RESUBMITTED" : "DOCUMENTS_SUBMITTED",
          actorRole: "FARMER",
          data: { ...baseData, documents: docs.filter((d) => d.kind !== "INSPECTION_PHOTO" && d.kind !== "INVOICE").map((d) => ({ kind: d.kind, version: d.version })) },
          reason: false,
        });
        break;
      }
      case "DOCUMENT_SCRUTINY:FORWARD": {
        const seq = await nextSequence(tx, `PS-${istYear(now)}`);
        const presanctionNo = `PS-${istYear(now)}-${String(seq).padStart(6, "0")}`;
        const validUntil = addDays(now, PRESANCTION_VALID_DAYS);
        const indicative = await this.indicativeSubsidy(tx, app, input.aiSuggestionId ?? null);
        Object.assign(update, { presanctionNo, presanctionAt: now, presanctionValidUntil: validUntil, indicativeSubsidy: indicative });
        events.push({ type: "FORWARDED", actorRole: "OFFICER", data: { ...baseData }, reason: false });
        events.push({ type: "PRESANCTION_ISSUED", actorRole: "SYSTEM", data: { presanctionNo, validUntil: validUntil.toISOString(), amount: indicative }, reason: false });
        break;
      }
      case "DOCUMENT_SCRUTINY:SEND_BACK": {
        const redo = (input.redoKinds ?? []).filter((k) => k === "QUOTATION" || k === "TEST_REPORT" || k === "TRACTOR_RC");
        if (redo.length < 1) throw new AppError(422, "workflow.redoKindsRequired");
        Object.assign(update, { sendBackCount: { increment: 1 }, docsDueAt: addDays(now, DOCS_DUE_DAYS) });
        events.push({ type: "SENT_BACK", actorRole: "OFFICER", data: { ...baseData, redoKinds: redo }, reason: true });
        break;
      }
      case "PENDING_INVOICE_UPLOAD:SUBMIT_INVOICE":
      case "INVOICE_SENT_BACK:SUBMIT_INVOICE": {
        const docs = await this.activeDocs(tx, app.id);
        const invoice = docs.find((d) => d.kind === "INVOICE");
        if (!invoice) throw new AppError(422, "submit.missingDocuments", { kinds: ["INVOICE"] });
        const resubmit = app.status === "INVOICE_SENT_BACK";
        if (resubmit) await this.assertRedoUploaded(tx, app, docs);
        if (resubmit) Object.assign(update, { lastResubmittedAt: now });
        events.push({
          type: resubmit ? "INVOICE_RESUBMITTED" : "INVOICE_SUBMITTED",
          actorRole: "FARMER",
          data: { ...baseData, documents: [{ kind: "INVOICE", version: invoice.version }] },
          reason: false,
        });
        break;
      }
      case "SPOT_INSPECTION:FORWARD": {
        const bill = await this.assertInspectionComplete(tx, app.id);
        Object.assign(update, { billAmountInclGst: bill });
        events.push({ type: "INSPECTION_RECORDED", actorRole: "OFFICER", data: { billAmount: bill }, reason: false });
        events.push({ type: "FORWARDED", actorRole: "OFFICER", data: { ...baseData }, reason: false });
        break;
      }
      case "SPOT_INSPECTION:SEND_BACK": {
        Object.assign(update, { sendBackCount: { increment: 1 } });
        events.push({ type: "SENT_BACK", actorRole: "OFFICER", data: { ...baseData, redoKinds: ["INVOICE"] }, reason: true });
        break;
      }
      case "PAYMENT_RECOMMENDATION:APPROVE_PAYMENT": {
        const amount = await this.finalSubsidy(tx, app);
        Object.assign(update, { finalSubsidy: amount });
        events.push({ type: "PAYMENT_APPROVED", actorRole: "OFFICER", data: { ...baseData, amount, billAmount: app.billAmountInclGst ?? undefined }, reason: false });
        events.push({ type: "FUND_DISBURSED", actorRole: "SYSTEM", data: { amount }, reason: false });
        break;
      }
      case "PAYMENT_RECOMMENDATION:RETURN_TO_INSPECTION": {
        events.push({ type: "RETURNED_TO_INSPECTION", actorRole: "OFFICER", data: { ...baseData }, reason: true });
        break;
      }
      case "DOCUMENT_SCRUTINY:REJECT":
      case "SPOT_INSPECTION:REJECT":
      case "PAYMENT_RECOMMENDATION:REJECT": {
        if (!input.rejectCode) throw new AppError(422, "workflow.rejectCodeRequired");
        freesSlot = true;
        events.push({ type: "REJECTED", actorRole: "OFFICER", data: { ...baseData, rejectCode: input.rejectCode }, reason: true });
        break;
      }
      case "PENDING_DOCUMENT_UPLOAD:LAPSE_DOCS":
      case "DOCUMENTS_SENT_BACK:LAPSE_DOCS": {
        if (!app.docsDueAt || app.docsDueAt > now) throw new AppError(422, "workflow.notAllowed");
        freesSlot = true;
        events.push({ type: "SLA_CANCELLED", actorRole: "SYSTEM", data: {}, reason: false });
        break;
      }
      case "PENDING_INVOICE_UPLOAD:LAPSE_PRESANCTION":
      case "INVOICE_SENT_BACK:LAPSE_PRESANCTION": {
        if (!app.presanctionValidUntil || app.presanctionValidUntil > now) throw new AppError(422, "workflow.notAllowed");
        freesSlot = true;
        events.push({ type: "PRESANCTION_LAPSED", actorRole: "SYSTEM", data: {}, reason: false });
        break;
      }
      case "WAITLISTED:CANCEL":
      case "PENDING_DOCUMENT_UPLOAD:CANCEL":
      case "DOCUMENTS_SENT_BACK:CANCEL": {
        freesSlot = true;
        events.push({ type: "CANCELLED_BY_APPLICANT", actorRole: "FARMER", data: { ...baseData }, reason: false });
        break;
      }
      default:
        throw new AppError(422, "workflow.notAllowed");
    }

    // AI disposition: what the officer did with the suggestion they saw.
    let aiData: EventDataDto = {};
    if (input.aiSuggestionId && actor.role === "OFFICER") {
      aiData = await this.recordDisposition(tx, app, input.aiSuggestionId, action, reason);
    }

    if (freesSlot && app.holdsSlot) Object.assign(update, { holdsSlot: false });
    await tx.application.update({ where: { id: app.id }, data: update });

    let firstEventId = "";
    for (const [i, e] of events.entries()) {
      const id = await this.events.append(tx, {
        applicationId: app.id,
        type: e.type,
        actorRole: e.actorRole,
        actorUserId: e.actorRole === "SYSTEM" ? null : actor.userId,
        fromStatus: i === 0 ? app.status : t.to,
        toStatus: t.to,
        reasonMr: e.reason ? reason : null,
        data: i === 0 ? { ...e.data, ...aiData } : e.data,
        aiSuggestionId: i === 0 ? input.aiSuggestionId ?? null : null,
        at: new Date(now.getTime() + i),
      });
      if (i === 0) firstEventId = id;
    }

    if (freesSlot && app.holdsSlot) await this.releaseSlotAndSelectNext(tx, app.taluka, app.slotYear, now);
    return { status: t.to, eventId: firstEventId };
  }

  // ---------- selection (FCFS within the taluka target, Dev doc B2) ----------

  /**
   * Tries to select an application into a free slot. Caller must be in a transaction.
   * Targets are per taluka per IST year; a year with no row yet takes the latest year's target.
   */
  async trySelect(tx: Tx, app: Pick<Application, "id" | "taluka" | "appliedAt">, now: Date): Promise<boolean> {
    const year = istYear(now);
    await tx.$executeRaw`
      INSERT INTO "TalukaTarget" (taluka, year, target, used)
      SELECT ${app.taluka}, ${year}, target, 0 FROM "TalukaTarget" WHERE taluka = ${app.taluka} ORDER BY year DESC LIMIT 1
      ON CONFLICT (taluka, year) DO NOTHING`;
    const rows = await tx.$queryRaw<{ target: number; used: number }[]>`
      SELECT target, used FROM "TalukaTarget" WHERE taluka = ${app.taluka} AND year = ${year} FOR UPDATE`;
    const row = rows[0];
    if (!row || row.used >= row.target) return false;
    await tx.talukaTarget.update({ where: { taluka_year: { taluka: app.taluka, year } }, data: { used: { increment: 1 } } });
    await this.transitionInTx(tx, app.id, "SELECT", { role: "SYSTEM", userId: null }, {});
    await tx.application.update({ where: { id: app.id }, data: { slotYear: year } });
    return true;
  }

  /** Frees the slot against the year it was taken in, then selects the earliest waitlisted file. */
  private async releaseSlotAndSelectNext(tx: Tx, taluka: string, slotYear: number | null, now: Date): Promise<void> {
    const year = slotYear ?? istYear(now);
    await tx.$queryRaw`SELECT taluka FROM "TalukaTarget" WHERE taluka = ${taluka} AND year = ${year} FOR UPDATE`;
    await tx.talukaTarget.updateMany({ where: { taluka, year, used: { gt: 0 } }, data: { used: { decrement: 1 } } });
    const next = await tx.application.findFirst({ where: { taluka, status: "WAITLISTED" }, orderBy: { appliedAt: "asc" } });
    if (next) await this.trySelect(tx, next, now);
  }

  // ---------- guards and effects ----------

  private activeDocs(tx: Tx, applicationId: string) {
    return tx.document.findMany({ where: { applicationId, state: "UPLOADED", supersededAt: null } });
  }

  private async lastSendBackAt(tx: Tx, applicationId: string): Promise<{ at: Date; redoKinds: DocumentKind[] } | null> {
    const e = await tx.event.findFirst({ where: { applicationId, type: "SENT_BACK" }, orderBy: { at: "desc" } });
    if (!e) return null;
    const data = (e.data ?? {}) as EventDataDto;
    return { at: e.at, redoKinds: data.redoKinds ?? [] };
  }

  private async assertRedoUploaded(tx: Tx, app: Application, docs: { kind: DocumentKind; uploadedAt: Date | null }[]): Promise<void> {
    const sb = await this.lastSendBackAt(tx, app.id);
    if (!sb) return;
    const notRedone = sb.redoKinds.filter((k) => !docs.some((d) => d.kind === k && d.uploadedAt && d.uploadedAt > sb.at));
    if (notRedone.length) throw new AppError(422, "submit.redoMissing", { kinds: notRedone });
  }

  private async assertInspectionComplete(tx: Tx, applicationId: string): Promise<number> {
    const ins = await tx.inspection.findUnique({ where: { applicationId } });
    const photos = await tx.document.count({
      where: { applicationId, kind: "INSPECTION_PHOTO", state: "UPLOADED", supersededAt: null, lat: { not: null }, lng: { not: null } },
    });
    const checklist = (ins?.checklist ?? {}) as Partial<InspectionChecklist>;
    const keys: (keyof InspectionChecklist)[] = ["machinePresent", "originalBillSeen", "markingPresent", "paidFromOwnAccount", "goodCondition"];
    const missing: string[] = [];
    if (photos < 1) missing.push("photo");
    if (!ins || keys.some((k) => typeof checklist[k] !== "boolean")) missing.push("checklist");
    if (!ins?.serialNumber?.trim()) missing.push("serialNumber");
    if (!ins?.reportMr?.trim()) missing.push("report");
    if (!ins?.confirmedBillAmount) missing.push("billAmount");
    if (missing.length || !ins?.confirmedBillAmount) throw new AppError(422, "workflow.inspectionIncomplete", { missing });
    if (!ins.visitedAt) await tx.inspection.update({ where: { applicationId }, data: { visitedAt: new Date() } });
    return ins.confirmedBillAmount;
  }

  private async profileAndComponent(tx: Tx, app: Application) {
    const farmer = await tx.farmerProfile.findUniqueOrThrow({ where: { userId: app.farmerUserId } });
    const component = await tx.component.findUniqueOrThrow({ where: { id: app.componentId } });
    return { farmer, component };
  }

  /**
   * Indicative subsidy at pre-sanction (B10 formula). Uses the quotation price only from the AI
   * result the officer had open when forwarding, and only if it was read from the current documents;
   * otherwise the indicative amount is the ceiling ("up to"). The final amount always comes from the bill.
   */
  private async indicativeSubsidy(tx: Tx, app: Application, aiSuggestionId: string | null): Promise<number> {
    const { farmer, component } = await this.profileAndComponent(tx, app);
    let price = 0;
    if (aiSuggestionId) {
      const ai = await tx.aiSuggestion.findFirst({ where: { id: aiSuggestionId, applicationId: app.id, kind: "DOC_SCRUTINY", state: "READY" } });
      const newestDoc = await tx.document.findFirst({
        where: { applicationId: app.id, state: "UPLOADED", supersededAt: null, kind: { in: ["QUOTATION", "TEST_REPORT", "TRACTOR_RC"] } },
        orderBy: { uploadedAt: "desc" },
      });
      const fresh = ai && (!newestDoc?.uploadedAt || ai.createdAt >= newestDoc.uploadedAt);
      if (fresh) price = (ai.output as unknown as DocScrutinyResult).quotation.priceInclGst;
    }
    const profile = { category: farmer.category, isSmallMarginal: farmer.isSmallMarginal, gender: farmer.gender as "F" | "M" | "O" };
    const calc = computeSubsidy(profile, component, price > 0 ? Math.round(price) : Number.MAX_SAFE_INTEGER);
    return calc.subsidy;
  }

  private async finalSubsidy(tx: Tx, app: Application): Promise<number> {
    if (!app.billAmountInclGst) throw new AppError(422, "workflow.inspectionIncomplete", { missing: ["billAmount"] });
    const { farmer, component } = await this.profileAndComponent(tx, app);
    const profile = { category: farmer.category, isSmallMarginal: farmer.isSmallMarginal, gender: farmer.gender as "F" | "M" | "O" };
    return computeSubsidy(profile, component, app.billAmountInclGst).subsidy;
  }

  private async recordDisposition(tx: Tx, app: Application, suggestionId: string, action: Action, reason: string): Promise<EventDataDto> {
    // Only a suggestion for the current step can be marked used / edited / ignored by this action.
    const s = await tx.aiSuggestion.findFirst({ where: { id: suggestionId, applicationId: app.id, state: "READY" } });
    if (!s) return {};
    const slot: AiSlot = s.kind === "INSPECTION" ? (s.part === "REPORT" ? "INSPECTION_REPORT" : "INSPECTION_INVOICE") : s.kind;
    const stepSlots = (STEP_AI_SLOTS as Record<string, readonly string[]>)[app.status] ?? [];
    if (!stepSlots.includes(slot)) return {};
    const out = s.output as unknown as Partial<DocScrutinyResult & InspectionInvoiceResult & PaymentResult>;
    const suggested = out.suggestedAction;
    const draft = (out.draftReasonMr ?? "").trim();
    let disposition: AiDisposition;
    if (!suggested || suggested !== action) disposition = "IGNORED";
    else if (!REASON_REQUIRED.includes(action) || reason === draft) disposition = "USED";
    else disposition = "EDITED";
    await tx.aiSuggestion.update({ where: { id: s.id }, data: { disposition } });
    return { aiSlot: slot, aiSuggestedAction: suggested, aiDisposition: disposition };
  }
}
