import { Body, Controller, HttpCode, Param, Post } from "@nestjs/common";
import { AiRequestInput, type AiSuggestionDto } from "@kya/shared";
import { z } from "zod";
import { CurrentUser, Roles, type SessionUser } from "../common/auth";
import { parse } from "../common/errors";
import { AiService } from "./ai.service";

const KindParam = z.enum(["DOC_SCRUTINY", "INSPECTION", "PAYMENT"]);

@Roles("OFFICER")
@Controller("applications/:id/ai")
export class AiController {
  constructor(private readonly ai: AiService) {}

  /** Keeps the request open while Claude reads (15–40 s); the officer's panel shows progress. */
  @Post(":kind")
  @HttpCode(200)
  run(@CurrentUser() user: SessionUser, @Param("id") id: string, @Param("kind") kind: string, @Body() body: unknown): Promise<AiSuggestionDto> {
    return this.ai.run(user, id, parse(KindParam, kind), parse(AiRequestInput, body ?? {}));
  }
}
