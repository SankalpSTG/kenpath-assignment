import { Controller, Get, Query } from "@nestjs/common";
import { QueueQuery, type OfficerCountsDto, type QueueRowDto } from "@kya/shared";
import { CurrentUser, Roles, type SessionUser } from "../common/auth";
import { parse } from "../common/errors";
import { OfficerService } from "./officer.service";

@Roles("OFFICER")
@Controller("officer")
export class OfficerController {
  constructor(private readonly officer: OfficerService) {}

  @Get("counts")
  counts(@CurrentUser() user: SessionUser): Promise<OfficerCountsDto> {
    return this.officer.counts(user);
  }

  @Get("queue")
  queue(@CurrentUser() user: SessionUser, @Query() query: unknown): Promise<QueueRowDto[]> {
    return this.officer.queue(user, parse(QueueQuery, query));
  }
}
