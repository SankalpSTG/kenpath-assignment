import { Injectable } from "@nestjs/common";
import type { Application, Prisma } from "@prisma/client";
import {
  allowedActions,
  computeSubsidy,
  DAY_MS,
  OFFICER_ONLY_EVENTS,
  PRIOR_BENEFIT_YEARS,
  TERMINAL_STATUSES,
  waitingOn,
  type ActionInput,
  type AiSlot,
  type AiSuggestionDto,
  type AppCardDto,
  type ApplicationDetailDto,
  type CreateApplicationInput,
  type DocScrutinyResult,
  type EventDataDto,
  type EventDto,
  type InspectionDto,
  type InspectionInput,
  type SendBackInfo,
  type Status,
  type SubmitInput,
  appNoSequence,
  formatAppNo,
} from "@kya/shared";
import type { SessionUser } from "../common/auth";
import { AppError } from "../common/errors";
import { PrismaService } from "../common/prisma.service";
import { daysBetween, iso, istYear } from "../common/time";
import { EventsService, nextSequence } from "../events/events.service";
import { WorkflowService } from "../workflow/workflow.service";
import { aiDto, componentDto, documentDto, eventDto, farmerDto, inspectionDto, slotOf } from "./mappers";

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workflow: WorkflowService,
    private readonly events: EventsService,
  ) {}

  /**
   * Loads an application the user may see, or throws 404 (never 403, Dev doc A4).
   * Farmer: own applications. Officer: farmers in the officer's villages.
   */
  async accessible(user: SessionUser, id: string): Promise<Application> {
    const app = await this.prisma.application.findUnique({ where: { id } });
    if (!app) throw new AppError(404, "common.notFound");
    if (user.role === "FARMER") {
      if (app.farmerUserId !== user.sub) throw new AppError(404, "common.notFound");
      return app;
    }
    const [officer, farmer] = await Promise.all([
      this.prisma.officerProfile.findUnique({ where: { userId: user.sub } }),
      this.prisma.farmerProfile.findUnique({ where: { userId: app.farmerUserId } }),
    ]);
    if (!officer || !farmer || !officer.villages.includes(farmer.village)) throw new AppError(404, "common.notFound");
    return app;
  }

  // ---------- farmer ----------

  async create(user: SessionUser, input: CreateApplicationInput): Promise<{ id: string; appNo: string; status: Status; waitlistPosition: number | null }> {
    const farmer = await this.prisma.farmerProfile.findUniqueOrThrow({ where: { userId: user.sub } });
    const component = await this.prisma.component.findUnique({ where: { id: input.componentId } });
    if (!component) throw new AppError(404, "apply.componentNotFound");
    if (component.tractorDrawn && !farmer.ownsTractor) throw new AppError(422, "apply.tractorRequired");

    const open = await this.prisma.application.findFirst({
      where: { farmerUserId: user.sub, componentId: component.id, status: { notIn: [...TERMINAL_STATUSES] } },
    });
    if (open) throw new AppError(409, "apply.duplicate");
    const now = new Date();
    const sinceYear = istYear(now) - PRIOR_BENEFIT_YEARS;
    const sameItem = await this.prisma.component.findMany({ where: { itemEn: component.itemEn, nameEn: component.nameEn }, select: { id: true } });
    const prior = await this.prisma.priorBenefit.findFirst({
      where: { farmerUserId: user.sub, componentId: { in: sameItem.map((c) => c.id) }, year: { gt: sinceYear } },
    });
    const disbursed = await this.prisma.application.findFirst({
      where: { farmerUserId: user.sub, componentId: { in: sameItem.map((c) => c.id) }, status: "FUND_DISBURSED", appliedAt: { gt: new Date(now.getTime() - PRIOR_BENEFIT_YEARS * 365 * DAY_MS) } },
    });
    if (prior || disbursed) throw new AppError(409, "apply.priorBenefit");

    return this.prisma.$transaction(
      async (tx) => {
        // Serialise applies per farmer and re-check under the lock: two quick submits must not both pass.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"apply:" + user.sub}))`;
        const dup = await tx.application.findFirst({
          where: { farmerUserId: user.sub, componentId: component.id, status: { notIn: [...TERMINAL_STATUSES] } },
        });
        if (dup) throw new AppError(409, "apply.duplicate");
        const year = istYear(now);
        const appNo = formatAppNo(year, await nextSequence(tx, appNoSequence(year)));
        const app = await tx.application.create({
          data: {
            appNo,
            farmerUserId: user.sub,
            componentId: component.id,
            status: "WAITLISTED",
            taluka: farmer.taluka,
            stageEnteredAt: now,
            appliedAt: now,
            waitlistedAt: now,
          },
        });
        await this.events.append(tx, { applicationId: app.id, type: "APPLIED", actorRole: "FARMER", actorUserId: user.sub, toStatus: "WAITLISTED", at: now });
        await this.events.append(tx, { applicationId: app.id, type: "FEE_PAID", actorRole: "FARMER", actorUserId: user.sub, data: { feePaise: 2360 }, at: new Date(now.getTime() + 1) });
        const selected = await this.workflow.trySelect(tx, app, new Date(now.getTime() + 2));
        if (selected) return { id: app.id, appNo, status: "PENDING_DOCUMENT_UPLOAD" as Status, waitlistPosition: null };
        const position = await tx.application.count({ where: { taluka: app.taluka, status: "WAITLISTED", appliedAt: { lte: app.appliedAt } } });
        await this.events.append(tx, {
          applicationId: app.id,
          type: "WAITLISTED",
          actorRole: "SYSTEM",
          actorUserId: null,
          toStatus: "WAITLISTED",
          data: { waitlistPosition: position },
          at: new Date(now.getTime() + 2),
        });
        return { id: app.id, appNo, status: "WAITLISTED" as Status, waitlistPosition: position };
      },
      { timeout: 20000 },
    );
  }

  async mine(user: SessionUser): Promise<AppCardDto[]> {
    const apps = await this.prisma.application.findMany({ where: { farmerUserId: user.sub }, orderBy: { appliedAt: "desc" } });
    const components = await this.prisma.component.findMany({ where: { id: { in: apps.map((a) => a.componentId) } } });
    const reasons = await this.prisma.event.findMany({
      where: { applicationId: { in: apps.map((a) => a.id) }, type: { in: ["SENT_BACK", "REJECTED"] } },
      orderBy: { at: "desc" },
    });
    const cards: AppCardDto[] = [];
    for (const a of apps) {
      const c = components.find((x) => x.id === a.componentId);
      if (!c) continue;
      cards.push({
        id: a.id,
        appNo: a.appNo,
        component: componentDto(c),
        status: a.status,
        waitingOn: waitingOn(a.status),
        dueAt: iso(this.farmerDueAt(a)),
        amount: a.finalSubsidy ?? a.indicativeSubsidy ?? null,
        appliedAt: a.appliedAt.toISOString(),
        waitlistPosition: await this.waitlistPosition(a),
        lastReasonMr: reasons.find((r) => r.applicationId === a.id)?.reasonMr ?? null,
      });
    }
    return cards;
  }

  farmerDueAt(a: Application): Date | null {
    if (a.status === "PENDING_DOCUMENT_UPLOAD" || a.status === "DOCUMENTS_SENT_BACK") return a.docsDueAt;
    if (a.status === "PENDING_INVOICE_UPLOAD" || a.status === "INVOICE_SENT_BACK") return a.presanctionValidUntil;
    return null;
  }

  private async waitlistPosition(a: Application): Promise<number | null> {
    if (a.status !== "WAITLISTED") return null;
    return this.prisma.application.count({ where: { taluka: a.taluka, status: "WAITLISTED", appliedAt: { lte: a.appliedAt } } });
  }

  async cancel(user: SessionUser, id: string, expectedStatus: Status): Promise<{ status: Status }> {
    await this.accessible(user, id);
    const r = await this.workflow.transition(id, "CANCEL", { role: "FARMER", userId: user.sub }, { expectedStatus });
    return { status: r.status };
  }

  async submitDocuments(user: SessionUser, id: string, input: SubmitInput): Promise<{ status: Status }> {
    await this.accessible(user, id);
    const r = await this.workflow.transition(id, "SUBMIT_DOCUMENTS", { role: "FARMER", userId: user.sub }, { expectedStatus: input.expectedStatus, noteMr: input.noteMr });
    return { status: r.status };
  }

  async submitInvoice(user: SessionUser, id: string, input: SubmitInput): Promise<{ status: Status }> {
    await this.accessible(user, id);
    const r = await this.workflow.transition(id, "SUBMIT_INVOICE", { role: "FARMER", userId: user.sub }, { expectedStatus: input.expectedStatus, noteMr: input.noteMr });
    return { status: r.status };
  }

  // ---------- officer ----------

  async act(user: SessionUser, id: string, input: ActionInput): Promise<{ status: Status; eventId: string }> {
    await this.accessible(user, id);
    return this.workflow.transition(id, input.action, { role: "OFFICER", userId: user.sub }, {
      expectedStatus: input.expectedStatus,
      reasonMr: input.reasonMr,
      rejectCode: input.rejectCode,
      redoKinds: input.redoKinds,
      aiSuggestionId: input.aiSuggestionId,
      noteMr: input.noteMr,
    });
  }

  async saveInspection(user: SessionUser, id: string, input: InspectionInput): Promise<InspectionDto> {
    const app = await this.accessible(user, id);
    if (app.status !== "SPOT_INSPECTION") throw new AppError(422, "workflow.notAllowed");
    const data = {
      officerUserId: user.sub,
      checklist: input.checklist as unknown as Prisma.InputJsonValue,
      ...(input.visitedAt !== undefined ? { visitedAt: input.visitedAt ? new Date(input.visitedAt) : null } : {}),
      ...(input.serialNumber !== undefined ? { serialNumber: input.serialNumber } : {}),
      ...(input.notesMr !== undefined ? { notesMr: input.notesMr } : {}),
      ...(input.reportMr !== undefined ? { reportMr: input.reportMr } : {}),
      ...(input.confirmedBillAmount !== undefined ? { confirmedBillAmount: input.confirmedBillAmount } : {}),
    };
    const row = await this.prisma.inspection.upsert({ where: { applicationId: id }, create: { applicationId: id, ...data }, update: data });
    return inspectionDto(row);
  }

  // ---------- both ----------

  async detail(user: SessionUser, id: string): Promise<ApplicationDetailDto> {
    const app = await this.accessible(user, id);
    const [farmer, component, docs, inspection, suggestions, lastSendBackEvent, lastReject, lastDocScrutiny] = await Promise.all([
      this.prisma.farmerProfile.findUniqueOrThrow({ where: { userId: app.farmerUserId } }),
      this.prisma.component.findUniqueOrThrow({ where: { id: app.componentId } }),
      this.prisma.document.findMany({ where: { applicationId: id, state: "UPLOADED" }, orderBy: [{ kind: "asc" }, { version: "desc" }] }),
      this.prisma.inspection.findUnique({ where: { applicationId: id } }),
      user.role === "OFFICER" ? this.prisma.aiSuggestion.findMany({ where: { applicationId: id }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
      this.prisma.event.findFirst({ where: { applicationId: id, type: "SENT_BACK" }, orderBy: { at: "desc" } }),
      this.prisma.event.findFirst({ where: { applicationId: id, type: "REJECTED" }, orderBy: { at: "desc" } }),
      this.prisma.aiSuggestion.findFirst({ where: { applicationId: id, kind: "DOC_SCRUTINY", state: "READY" }, orderBy: { createdAt: "desc" } }),
    ]);

    const ai: Partial<Record<AiSlot, AiSuggestionDto>> = {};
    for (const s of suggestions) {
      const slot = slotOf(s);
      if (!ai[slot]) ai[slot] = aiDto(s, app);
    }

    let lastSendBack: SendBackInfo | null = null;
    if (lastSendBackEvent) {
      const data = (lastSendBackEvent.data ?? {}) as EventDataDto;
      lastSendBack = {
        at: lastSendBackEvent.at.toISOString(),
        reasonMr: lastSendBackEvent.reasonMr ?? "",
        redoKinds: data.redoKinds ?? [],
        toStatus: lastSendBackEvent.toStatus ?? "DOCUMENTS_SENT_BACK",
      };
    }

    const profile = { category: farmer.category, isSmallMarginal: farmer.isSmallMarginal, gender: farmer.gender as "F" | "M" | "O" };
    // AI-extracted figures are officer-only (Dev doc A4): the farmer sees only bill / inspection-based amounts.
    const quotationPrice =
      user.role === "OFFICER" && lastDocScrutiny ? Math.round((lastDocScrutiny.output as unknown as DocScrutinyResult).quotation.priceInclGst) || null : null;
    const base = app.billAmountInclGst ?? inspection?.confirmedBillAmount ?? quotationPrice;
    const subsidyCalc = base ? computeSubsidy(profile, component, base) : null;

    return {
      id: app.id,
      appNo: app.appNo,
      status: app.status,
      waitingOn: waitingOn(app.status),
      farmer: farmerDto(farmer),
      component: componentDto(component),
      appliedAt: app.appliedAt.toISOString(),
      selectedAt: iso(app.selectedAt),
      stageEnteredAt: app.stageEnteredAt.toISOString(),
      daysInStep: daysBetween(app.stageEnteredAt, new Date()),
      docsDueAt: iso(app.docsDueAt),
      presanctionNo: app.presanctionNo,
      presanctionAt: iso(app.presanctionAt),
      presanctionValidUntil: iso(app.presanctionValidUntil),
      indicativeSubsidy: app.indicativeSubsidy,
      billAmountInclGst: app.billAmountInclGst,
      finalSubsidy: app.finalSubsidy,
      sendBackCount: app.sendBackCount,
      lastResubmittedAt: iso(app.lastResubmittedAt),
      waitlistPosition: await this.waitlistPosition(app),
      documents: docs.map(documentDto),
      inspection: inspection ? inspectionDto(inspection) : null,
      ai,
      lastSendBack,
      lastRejectReasonMr: lastReject?.reasonMr ?? null,
      subsidyCalc,
      allowedActions: allowedActions(app.status, user.role),
      quotationPrice,
    };
  }

  async eventsFor(user: SessionUser, id: string): Promise<EventDto[]> {
    await this.accessible(user, id);
    const rows = await this.prisma.event.findMany({
      where: { applicationId: id, ...(user.role === "FARMER" ? { type: { notIn: [...OFFICER_ONLY_EVENTS] } } : {}) },
      orderBy: { at: "asc" },
    });
    const actorIds = [...new Set(rows.map((r) => r.actorUserId).filter((x): x is string => !!x))];
    const [farmers, officers] = await Promise.all([
      this.prisma.farmerProfile.findMany({ where: { userId: { in: actorIds } }, select: { userId: true, name: true } }),
      this.prisma.officerProfile.findMany({ where: { userId: { in: actorIds } }, select: { userId: true, name: true } }),
    ]);
    const nameOf = (uid: string | null): string | null => (uid ? farmers.find((f) => f.userId === uid)?.name ?? officers.find((o) => o.userId === uid)?.name ?? null : null);
    return rows.map((r) => {
      const dto = eventDto(r, nameOf(r.actorUserId));
      if (user.role === "FARMER") {
        // Farmers see officer reasons but not internal AI output.
        const { aiSlot: _s, aiSuggestedAction: _a, aiSummaryMr: _m, aiDisposition: _d, errorKey: _e, ...rest } = dto.data;
        return { ...dto, data: rest, aiSuggestionId: null };
      }
      return dto;
    });
  }
}
