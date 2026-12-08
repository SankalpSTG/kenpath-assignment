import { Controller, HttpCode, Post, Req } from "@nestjs/common";
import type { DeadlineRunResult } from "@kya/shared";
import type { Request } from "express";
import { OAuth2Client } from "google-auth-library";
import { Public } from "../common/auth";
import { env } from "../common/env";
import { AppError } from "../common/errors";
import { DeadlinesService } from "./deadlines.service";

const oauth = new OAuth2Client();

@Controller("internal")
export class DeadlinesController {
  constructor(private readonly deadlines: DeadlinesService) {}

  /**
   * Called hourly by Cloud Scheduler with an OIDC token. The token's audience and service-account
   * email are verified. Locally (SCHEDULER_SA_EMAIL=local) the check is skipped outside production.
   */
  @Public()
  @Post("deadlines")
  @HttpCode(200)
  async run(@Req() req: Request): Promise<DeadlineRunResult> {
    const e = env();
    const localBypass = e.SCHEDULER_SA_EMAIL === "local" && e.NODE_ENV !== "production";
    if (!localBypass) {
      const header = req.headers.authorization ?? "";
      const token = header.startsWith("Bearer ") ? header.slice(7) : "";
      if (!token) throw new AppError(404, "common.notFound");
      try {
        const ticket = await oauth.verifyIdToken({ idToken: token, audience: e.SCHEDULER_AUDIENCE });
        const p = ticket.getPayload();
        if (!p || p.email !== e.SCHEDULER_SA_EMAIL || p.email_verified !== true) throw new Error("wrong identity");
      } catch {
        throw new AppError(404, "common.notFound");
      }
    }
    return this.deadlines.run();
  }
}
