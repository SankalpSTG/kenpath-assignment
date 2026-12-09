import { Injectable } from "@nestjs/common";
import type { AiSuggestion, Application, Status } from "@prisma/client";
import {
  DUE_SOON_DAYS,
  DAY_MS,
  OFFICER_STEP_STATUSES,
  STEP_AI_SLOTS,
  WAITING_ON_FARMER_STATUSES,
  type OfficerCountsDto,
  type OfficerStepStatus,
  type QueueFlag,
  type QueueQuery,
  type QueueRowDto,
} from "@kya/shared";
import type { SessionUser } from "../common/auth";
import { env } from "../common/env";
import { PrismaService } from "../common/prisma.service";
import { daysBetween, iso } from "../common/time";
import { slotOf } from "../applications/mappers";

interface Summary {
  summaryMr?: string;
  suggestedAction?: string;
  concernsMr?: string[];
  openIssuesMr?: string[];
}

@Injectable()
export class OfficerService {
  constructor(private readonly prisma: PrismaService) {}

  private async scope(user: SessionUser): Promise<{ villages: string[] }> {
    const o = await this.prisma.officerProfile.findUniqueOrThrow({ where: { userId: user.sub } });
    return { villages: o.villages };
  }

  /** All open files in the officer's jurisdiction, with computed flags (Dev doc B4). */
  private async rows(user: SessionUser): Promise<QueueRowDto[]> {
    const { villages } = await this.scope(user);
    const farmers = await this.prisma.farmerProfile.findMany({ where: { village: { in: villages } } });
    const statuses: Status[] = [...OFFICER_STEP_STATUSES, ...WAITING_ON_FARMER_STATUSES];
    const apps = await this.prisma.application.findMany({ where: { farmerUserId: { in: farmers.map((f) => f.userId) }, status: { in: statuses } } });
    const [components, suggestions] = await Promise.all([
      this.prisma.component.findMany({ where: { id: { in: [...new Set(apps.map((a) => a.componentId))] } } }),
      this.prisma.aiSuggestion.findMany({ where: { applicationId: { in: apps.map((a) => a.id) }, state: "READY" }, orderBy: { createdAt: "desc" } }),
    ]);
    const now = new Date();
    const targets = env().STEP_TARGET_DAYS;

    return apps.map((a) => {
      const f = farmers.find((x) => x.userId === a.farmerUserId);
      const c = components.find((x) => x.id === a.componentId);
      const daysInStep = daysBetween(a.stageEnteredAt, now);
      const flags: QueueFlag[] = [];
      let aiSummaryMr: string | null = null;
      let dueAt: Date | null = null;
      if ((OFFICER_STEP_STATUSES as readonly Status[]).includes(a.status)) {
        const step = a.status as OfficerStepStatus;
        const latest = this.latestForStep(step, a, suggestions);
        if (latest) {
          const out = (latest.output ?? {}) as Summary;
          aiSummaryMr = out.summaryMr ?? null;
          if (out.suggestedAction && out.suggestedAction !== "FORWARD" && out.suggestedAction !== "APPROVE_PAYMENT") flags.push("AI_ISSUE");
        }
        if (a.lastResubmittedAt && a.lastResubmittedAt.getTime() >= a.stageEnteredAt.getTime() - 1000) flags.push("RESUBMITTED");
        if (daysInStep > targets[step]) flags.push("OVERDUE");
      } else {
        dueAt = a.status === "PENDING_DOCUMENT_UPLOAD" || a.status === "DOCUMENTS_SENT_BACK" ? a.docsDueAt : a.presanctionValidUntil;
        if (dueAt && dueAt.getTime() - now.getTime() <= DUE_SOON_DAYS * DAY_MS) flags.push("DUE_SOON");
      }
      return {
        id: a.id,
        appNo: a.appNo,
        farmerName: f?.name ?? "",
        farmerMobile: f?.mobile ?? "",
        village: f?.village ?? "",
        componentLabelMr: c ? `${c.nameMr}${c.hpRange ? ` · ${c.hpRange}` : ""}` : "",
        componentLabelEn: c ? `${c.nameEn}${c.hpRange ? ` · ${c.hpRange}` : ""}` : "",
        status: a.status,
        daysInStep,
        flags,
        aiSummaryMr,
        dueAt: iso(dueAt),
      };
    });
  }

  /** The latest READY suggestion for the current step's kind, made while the file was in this step. */
  private latestForStep(step: OfficerStepStatus, a: Application, all: AiSuggestion[]): AiSuggestion | undefined {
    const slots: readonly string[] = STEP_AI_SLOTS[step].filter((s) => s !== "INSPECTION_REPORT");
    return all.find((s) => s.applicationId === a.id && slots.includes(slotOf(s)) && s.createdAt >= a.stageEnteredAt);
  }

  async counts(user: SessionUser): Promise<OfficerCountsDto> {
    const rows = await this.rows(user);
    const step = (s: Status) => {
      const r = rows.filter((x) => x.status === s);
      return { total: r.length, flagged: r.filter((x) => x.flags.length > 0).length };
    };
    const waiting = rows.filter((x) => WAITING_ON_FARMER_STATUSES.includes(x.status));
    return {
      DOCUMENT_SCRUTINY: step("DOCUMENT_SCRUTINY"),
      SPOT_INSPECTION: step("SPOT_INSPECTION"),
      PAYMENT_RECOMMENDATION: step("PAYMENT_RECOMMENDATION"),
      WAITING_ON_FARMER: { total: waiting.length, dueSoon: waiting.filter((x) => x.flags.includes("DUE_SOON")).length },
      stepTargetDays: env().STEP_TARGET_DAYS,
    };
  }

  /** Ordering is computed here, not in the browser: flagged first, more flags first, then longest waiting. */
  async queue(user: SessionUser, q: QueueQuery): Promise<QueueRowDto[]> {
    let rows = await this.rows(user);
    rows = q.tab === "WAITING_ON_FARMER" ? rows.filter((r) => WAITING_ON_FARMER_STATUSES.includes(r.status)) : rows.filter((r) => r.status === q.tab);
    if (q.village) rows = rows.filter((r) => r.village === q.village);
    if (q.q) {
      // Officers find a file by application number, farmer name or mobile.
      const needle = q.q.trim().toLowerCase();
      const digits = needle.replace(/\D/g, "");
      rows = rows.filter(
        (r) =>
          r.farmerName.toLowerCase().includes(needle) ||
          r.appNo.toLowerCase().includes(needle) ||
          (digits.length >= 3 && (r.farmerMobile.includes(digits) || r.appNo.replace(/\D/g, "").includes(digits))),
      );
    }
    if (q.tab === "WAITING_ON_FARMER") {
      return rows.sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"));
    }
    return rows.sort((a, b) => {
      const fa = a.flags.length > 0 ? 1 : 0;
      const fb = b.flags.length > 0 ? 1 : 0;
      if (fa !== fb) return fb - fa;
      if (a.flags.length !== b.flags.length) return b.flags.length - a.flags.length;
      return b.daysInStep - a.daysInStep;
    });
  }
}
