import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AiController } from "./ai/ai.controller";
import { AiService } from "./ai/ai.service";
import { ApplicationsController } from "./applications/applications.controller";
import { ApplicationsService } from "./applications/applications.service";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { AuthGuard } from "./common/auth";
import { AllExceptionsFilter } from "./common/errors";
import { PrismaService } from "./common/prisma.service";
import { DeadlinesController } from "./deadlines/deadlines.controller";
import { DeadlinesService } from "./deadlines/deadlines.service";
import { EventsService } from "./events/events.service";
import { HealthController } from "./health/health.controller";
import { MasterController } from "./master/master.controller";
import { OfficerController } from "./officer/officer.controller";
import { OfficerService } from "./officer/officer.service";
import { SamplesController } from "./samples/samples.controller";
import { createStorage, STORAGE } from "./uploads/storage";
import { UploadsController } from "./uploads/uploads.controller";
import { UploadsService } from "./uploads/uploads.service";
import { WorkflowService } from "./workflow/workflow.service";

@Module({
  controllers: [
    HealthController,
    AuthController,
    MasterController,
    ApplicationsController,
    UploadsController,
    OfficerController,
    AiController,
    DeadlinesController,
    SamplesController,
  ],
  providers: [
    PrismaService,
    EventsService,
    AuthService,
    WorkflowService,
    ApplicationsService,
    UploadsService,
    OfficerService,
    AiService,
    DeadlinesService,
    { provide: STORAGE, useFactory: createStorage },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
