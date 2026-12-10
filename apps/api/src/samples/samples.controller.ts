import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { talukaLabel, villageLabel } from "@kya/shared";
import { CurrentUser, Public, Roles, type SessionUser } from "../common/auth";
import { AppError } from "../common/errors";
import { PrismaService } from "../common/prisma.service";
import { MY_SAMPLES, PUBLIC_SAMPLES, renderSample } from "./samples";

/** Sample documents for reviewers, re-rendered daily so invoice dates fall after a fresh pre-sanction. */
@Controller("samples")
export class SamplesController {
  private readonly cache = new Map<string, { day: string; png: Buffer }>();

  constructor(private readonly prisma: PrismaService) {}

  /** The logged-in farmer's own sample documents: their name, village and taluka. Rendered on each request. */
  @Roles("FARMER")
  @Get("mine/:name")
  async mine(@CurrentUser() user: SessionUser, @Param("name") name: string, @Res() res: Response): Promise<void> {
    const s = MY_SAMPLES[name];
    if (!s) throw new AppError(404, "common.notFound");
    const f = await this.prisma.farmerProfile.findUnique({ where: { userId: user.sub } });
    if (!f) throw new AppError(404, "common.notFound");
    const png = await renderSample(s.kind, { ...s.opts, farmer: f.name, village: villageLabel(f.village, "en"), taluka: talukaLabel(f.taluka, "en") });
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Content-Disposition", `inline; filename="${name}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(png);
  }

  @Public()
  @Get()
  list(): { files: string[] } {
    return { files: Object.keys(PUBLIC_SAMPLES) };
  }

  @Public()
  @Get(":name")
  async get(@Param("name") name: string, @Res() res: Response): Promise<void> {
    const s = PUBLIC_SAMPLES[name];
    if (!s) throw new AppError(404, "common.notFound");
    const day = new Date().toISOString().slice(0, 10);
    let hit = this.cache.get(name);
    if (!hit || hit.day !== day) {
      hit = { day, png: await renderSample(s.kind, s.opts) };
      this.cache.set(name, hit);
    }
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Content-Disposition", `inline; filename="${name}"`);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(hit.png);
  }
}
