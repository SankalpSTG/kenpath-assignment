import { Injectable } from "@nestjs/common";
import type { Prisma, Status } from "@prisma/client";
import type { ActorRole, EventDataDto, EventType } from "@kya/shared";
import type { Tx } from "../common/prisma.service";

export interface NewEvent {
  applicationId: string;
  type: EventType;
  actorRole: ActorRole;
  actorUserId: string | null;
  fromStatus?: Status | null;
  toStatus?: Status | null;
  reasonMr?: string | null;
  data?: EventDataDto;
  aiSuggestionId?: string | null;
  at?: Date;
}

/**
 * The event log is append-only: this service exposes insert and nothing else.
 * There is no update or delete path for events anywhere in the api.
 */
@Injectable()
export class EventsService {
  async append(tx: Tx, e: NewEvent): Promise<string> {
    const row = await tx.event.create({
      data: {
        applicationId: e.applicationId,
        type: e.type,
        actorRole: e.actorRole,
        actorUserId: e.actorUserId,
        fromStatus: e.fromStatus ?? null,
        toStatus: e.toStatus ?? null,
        reasonMr: e.reasonMr ?? null,
        data: (e.data ?? {}) as Prisma.InputJsonValue,
        aiSuggestionId: e.aiSuggestionId ?? null,
        ...(e.at ? { at: e.at } : {}),
      },
      select: { id: true },
    });
    return row.id;
  }
}

/** Next value of a named counter, inside the caller's transaction (row lock via upsert). */
export async function nextSequence(tx: Tx, name: string): Promise<number> {
  const row = await tx.sequence.upsert({
    where: { name },
    create: { name, value: 1 },
    update: { value: { increment: 1 } },
  });
  return row.value;
}
