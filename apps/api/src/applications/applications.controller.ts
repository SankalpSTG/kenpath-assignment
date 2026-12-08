import { Body, Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import {
  ActionInput,
  CancelInput,
  CreateApplicationInput,
  InspectionInput,
  SubmitInput,
  type AppCardDto,
  type ApplicationDetailDto,
  type EventDto,
  type InspectionDto,
  type Status,
} from "@kya/shared";
import { CurrentUser, Roles, type SessionUser } from "../common/auth";
import { parse } from "../common/errors";
import { ApplicationsService } from "./applications.service";

@Controller("applications")
export class ApplicationsController {
  constructor(private readonly apps: ApplicationsService) {}

  @Roles("FARMER")
  @Post()
  @HttpCode(201)
  create(@CurrentUser() user: SessionUser, @Body() body: unknown): Promise<{ id: string; appNo: string; status: Status; waitlistPosition: number | null }> {
    return this.apps.create(user, parse(CreateApplicationInput, body));
  }

  @Roles("FARMER")
  @Get("mine")
  mine(@CurrentUser() user: SessionUser): Promise<AppCardDto[]> {
    return this.apps.mine(user);
  }

  @Get(":id")
  detail(@CurrentUser() user: SessionUser, @Param("id") id: string): Promise<ApplicationDetailDto> {
    return this.apps.detail(user, id);
  }

  @Get(":id/events")
  events(@CurrentUser() user: SessionUser, @Param("id") id: string): Promise<EventDto[]> {
    return this.apps.eventsFor(user, id);
  }

  @Roles("FARMER")
  @Post(":id/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() body: unknown): Promise<{ status: Status }> {
    return this.apps.cancel(user, id, parse(CancelInput, body).expectedStatus);
  }

  @Roles("FARMER")
  @Post(":id/submit-documents")
  @HttpCode(200)
  submitDocuments(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() body: unknown): Promise<{ status: Status }> {
    return this.apps.submitDocuments(user, id, parse(SubmitInput, body));
  }

  @Roles("FARMER")
  @Post(":id/submit-invoice")
  @HttpCode(200)
  submitInvoice(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() body: unknown): Promise<{ status: Status }> {
    return this.apps.submitInvoice(user, id, parse(SubmitInput, body));
  }

  @Roles("OFFICER")
  @Post(":id/actions")
  @HttpCode(200)
  act(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() body: unknown): Promise<{ status: Status; eventId: string }> {
    return this.apps.act(user, id, parse(ActionInput, body));
  }

  @Roles("OFFICER")
  @Put(":id/inspection")
  inspection(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() body: unknown): Promise<InspectionDto> {
    return this.apps.saveInspection(user, id, parse(InspectionInput, body));
  }
}
