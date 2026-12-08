import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Req, Res } from "@nestjs/common";
import { UPLOAD_MAX_BYTES, UploadSignInput, type DocumentUrlResponse, type UploadCompleteResponse, type UploadSignResponse } from "@kya/shared";
import type { Request, Response } from "express";
import { CurrentUser, Public, type SessionUser } from "../common/auth";
import { AppError, parse } from "../common/errors";
import { LocalStorage, STORAGE, type StorageDriver } from "./storage";
import { UploadsService } from "./uploads.service";

@Controller()
export class UploadsController {
  constructor(
    private readonly uploads: UploadsService,
    @Inject(STORAGE) private readonly storage: StorageDriver,
  ) {}

  @Post("uploads/sign")
  @HttpCode(200)
  sign(@CurrentUser() user: SessionUser, @Body() body: unknown): Promise<UploadSignResponse> {
    return this.uploads.sign(user, parse(UploadSignInput, body));
  }

  @Post("uploads/:documentId/complete")
  @HttpCode(200)
  complete(@CurrentUser() user: SessionUser, @Param("documentId") id: string): Promise<UploadCompleteResponse> {
    return this.uploads.complete(user, id);
  }

  @Get("documents/:id/url")
  url(@CurrentUser() user: SessionUser, @Param("id") id: string): Promise<DocumentUrlResponse> {
    return this.uploads.url(user, id);
  }

  // ---- local driver only: the signed-token PUT/GET endpoints that stand in for Cloud Storage ----

  @Public()
  @Put("local-files/upload/:token")
  @HttpCode(200)
  async localPut(@Param("token") token: string, @Req() req: Request): Promise<{ ok: true }> {
    if (!(this.storage instanceof LocalStorage)) throw new AppError(404, "common.notFound");
    const t = this.storage.verify(token, "put");
    if (!t) throw new AppError(403, "upload.verifyFailed");
    const ct = String(req.headers["content-type"] ?? "");
    if (ct !== t.mime) throw new AppError(403, "upload.typeNotAllowed");
    const body = req.body as unknown;
    if (!Buffer.isBuffer(body)) throw new AppError(400, "upload.verifyFailed");
    if (body.length > UPLOAD_MAX_BYTES) throw new AppError(400, "upload.tooLarge");
    await this.storage.write(t.path, body, t.mime);
    return { ok: true };
  }

  @Public()
  @Get("local-files/get/:token")
  async localGet(@Param("token") token: string, @Res() res: Response): Promise<void> {
    if (!(this.storage instanceof LocalStorage)) throw new AppError(404, "common.notFound");
    const t = this.storage.verify(token, "get");
    if (!t) throw new AppError(404, "common.notFound");
    const data = await this.storage.read(t.path);
    res.setHeader("Content-Type", t.mime);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.send(data);
  }
}
