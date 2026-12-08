import { Inject, Injectable, Logger } from "@nestjs/common";
import type { DeadlineRunResult } from "@kya/shared";
import { AppError } from "../common/errors";
import { PrismaService } from "../common/prisma.service";
import { STORAGE, type StorageDriver } from "../uploads/storage";
import { WorkflowService } from "../workflow/workflow.service";

/** Hourly deadline job (Dev doc B12). Every lapse goes through the state machine as SYSTEM. */
@Injectable()
export class DeadlinesService {
  private readonly log = new Logger("Deadlines");

  constructor(
    private readonly prisma: PrismaService,
    private readonly workflow: WorkflowService,
    @Inject(STORAGE) private readonly storage: StorageDriver,
  ) {}

  async run(): Promise<DeadlineRunResult> {
    const now = new Date();
    const result: DeadlineRunResult = { slaCancelled: 0, presanctionLapsed: 0, selected: 0, pendingUploadsDeleted: 0 };
    const system = { role: "SYSTEM" as const, userId: null };

    const docsLate = await this.prisma.application.findMany({ where: { status: { in: ["PENDING_DOCUMENT_UPLOAD", "DOCUMENTS_SENT_BACK"] }, docsDueAt: { lt: now } } });
    for (const a of docsLate) {
      try {
        await this.workflow.transition(a.id, "LAPSE_DOCS", system, { expectedStatus: a.status });
        result.slaCancelled++;
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
      }
    }
    const psLate = await this.prisma.application.findMany({ where: { status: { in: ["PENDING_INVOICE_UPLOAD", "INVOICE_SENT_BACK"] }, presanctionValidUntil: { lt: now } } });
    for (const a of psLate) {
      try {
        await this.workflow.transition(a.id, "LAPSE_PRESANCTION", system, { expectedStatus: a.status });
        result.presanctionLapsed++;
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
      }
    }

    // Fill any free slots (e.g. after a target was raised) from the waiting list, oldest first.
    const waiting = await this.prisma.application.findMany({ where: { status: "WAITLISTED" }, orderBy: { appliedAt: "asc" } });
    const fullTalukas = new Set<string>();
    for (const a of waiting) {
      if (fullTalukas.has(a.taluka)) continue;
      try {
        // Re-check the status under the transaction: the file may have been cancelled since the list was read.
        const ok = await this.prisma.$transaction(async (tx) => {
          const [cur] = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM "Application" WHERE id = ${a.id} FOR UPDATE`;
          if (cur?.status !== "WAITLISTED") return null;
          return this.workflow.trySelect(tx, a, new Date());
        }, { timeout: 20000 });
        if (ok === false) fullTalukas.add(a.taluka);
        if (ok) result.selected++;
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        this.log.warn(`skip waitlisted ${a.appNo}: ${e.messageKey}`);
      }
    }

    const stale = await this.prisma.document.findMany({ where: { state: "PENDING", createdAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } } });
    for (const d of stale) {
      if (d.storagePath) await this.storage.remove(d.storagePath).catch(() => undefined);
      await this.prisma.document.delete({ where: { id: d.id } });
      result.pendingUploadsDeleted++;
    }
    this.log.log(`deadline run: ${JSON.stringify(result)}`);
    return result;
  }
}
