import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { Public } from "../common/auth";
import { AppError } from "../common/errors";
import { PUBLIC_SAMPLES, renderSample } from "./samples";

/** Sample documents for reviewers, re-rendered daily so invoice dates fall after a fresh pre-sanction. */
@Controller("samples")
export class SamplesController {
  private readonly cache = new Map<string, { day: string; png: Buffer }>();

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
