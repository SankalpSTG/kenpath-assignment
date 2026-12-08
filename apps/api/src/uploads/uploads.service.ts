import type { Status } from "@prisma/client";
import { Inject, Injectable } from "@nestjs/common";
import {
  INSPECTION_PHOTOS_MAX,
  uploadableKinds,
  type DocumentUrlResponse,
  type UploadCompleteResponse,
  type UploadSignInput,
  type UploadSignResponse,
} from "@kya/shared";
import type { SessionUser } from "../common/auth";
import { AppError } from "../common/errors";
import { PrismaService } from "../common/prisma.service";
import { ApplicationsService } from "../applications/applications.service";
import { EventsService } from "../events/events.service";
import { STORAGE, type StorageDriver } from "./storage";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };

@Injectable()
export class UploadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly apps: ApplicationsService,
    private readonly events: EventsService,
    @Inject(STORAGE) private readonly storage: StorageDriver,
  ) {}

  /** Step 4 of the pipeline: access check, status allows this kind, type and size → PENDING row → signed PUT URL. */
  async sign(user: SessionUser, input: UploadSignInput): Promise<UploadSignResponse> {
    const app = await this.apps.accessible(user, input.applicationId);
    const component = await this.prisma.component.findUniqueOrThrow({ where: { id: app.componentId } });
    if (!uploadableKinds(app.status, user.role, component.tractorDrawn).includes(input.kind)) throw new AppError(422, "upload.kindNotAllowed");
    if (input.kind === "INSPECTION_PHOTO") {
      if (!input.capture) throw new AppError(422, "upload.locationRequired");
      const photos = await this.prisma.document.count({ where: { applicationId: app.id, kind: "INSPECTION_PHOTO", state: "UPLOADED", supersededAt: null } });
      if (photos >= INSPECTION_PHOTOS_MAX) throw new AppError(422, "upload.tooManyPhotos");
    }
    const last = await this.prisma.document.findFirst({ where: { applicationId: app.id, kind: input.kind, state: "UPLOADED" }, orderBy: { version: "desc" } });
    const doc = await this.prisma.document.create({
      data: {
        applicationId: app.id,
        kind: input.kind,
        version: (last?.version ?? 0) + 1,
        fileName: input.fileName.slice(0, 200),
        storagePath: "",
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        sha256: input.sha256,
        state: "PENDING",
        uploadedById: user.sub,
        lat: input.capture?.lat ?? null,
        lng: input.capture?.lng ?? null,
        accuracyM: input.capture?.accuracyM ?? null,
        capturedAt: input.capture ? new Date(input.capture.capturedAt) : null,
      },
    });
    const storagePath = `applications/${app.id}/${input.kind}/${doc.id}.${EXT[input.mimeType]}`;
    await this.prisma.document.update({ where: { id: doc.id }, data: { storagePath } });
    const signed = await this.storage.signPut(storagePath, input.mimeType);
    return { documentId: doc.id, uploadUrl: signed.url, requiredHeaders: signed.headers };
  }

  /** Step 7: read object metadata, verify size and type, mark UPLOADED, supersede the previous active version. */
  async complete(user: SessionUser, documentId: string): Promise<UploadCompleteResponse> {
    const doc = await this.prisma.document.findUnique({ where: { id: documentId } });
    if (!doc || doc.uploadedById !== user.sub) throw new AppError(404, "common.notFound");
    const app = await this.apps.accessible(user, doc.applicationId);
    if (doc.state === "UPLOADED") return { documentId: doc.id, kind: doc.kind, version: doc.version, sizeBytes: doc.sizeBytes, status: "UPLOADED" };
    const meta = await this.storage.stat(doc.storagePath);
    if (!meta || meta.size !== doc.sizeBytes || meta.contentType !== doc.mimeType) {
      await this.storage.remove(doc.storagePath).catch(() => undefined);
      await this.prisma.document.delete({ where: { id: doc.id } });
      throw new AppError(422, "upload.verifyFailed");
    }
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      // Lock the application row: serialises concurrent completes, and the status is checked again
      // here so a document cannot be swapped in after the farmer submitted (only sign() checked it before).
      const [cur] = await tx.$queryRaw<{ status: Status }[]>`SELECT status FROM "Application" WHERE id = ${app.id} FOR UPDATE`;
      const component = await tx.component.findUniqueOrThrow({ where: { id: app.componentId } });
      if (!cur || !uploadableKinds(cur.status, user.role, component.tractorDrawn).includes(doc.kind)) {
        await tx.document.delete({ where: { id: doc.id } });
        await this.storage.remove(doc.storagePath).catch(() => undefined);
        throw new AppError(422, "upload.kindNotAllowed");
      }
      if (doc.kind !== "INSPECTION_PHOTO") {
        await tx.document.updateMany({
          where: { applicationId: app.id, kind: doc.kind, state: "UPLOADED", supersededAt: null, id: { not: doc.id } },
          data: { supersededAt: now },
        });
      }
      const last = await tx.document.findFirst({ where: { applicationId: app.id, kind: doc.kind, state: "UPLOADED" }, orderBy: { version: "desc" } });
      const version = Math.max(doc.version, (last?.version ?? 0) + 1);
      const d = await tx.document.update({ where: { id: doc.id }, data: { state: "UPLOADED", uploadedAt: now, version } });
      await this.events.append(tx, {
        applicationId: app.id,
        type: "DOCUMENT_UPLOADED",
        actorRole: user.role,
        actorUserId: user.sub,
        data: { documentKind: d.kind, documentVersion: d.version },
        at: now,
      });
      return d;
    });
    return { documentId: updated.id, kind: updated.kind, version: updated.version, sizeBytes: updated.sizeBytes, status: "UPLOADED" };
  }

  async url(user: SessionUser, documentId: string): Promise<DocumentUrlResponse> {
    const doc = await this.prisma.document.findUnique({ where: { id: documentId } });
    if (!doc || doc.state !== "UPLOADED") throw new AppError(404, "common.notFound");
    await this.apps.accessible(user, doc.applicationId);
    const s = await this.storage.signGet(doc.storagePath, doc.mimeType, doc.fileName);
    return { url: s.url, mimeType: doc.mimeType, expiresAt: s.expiresAt.toISOString() };
  }
}
