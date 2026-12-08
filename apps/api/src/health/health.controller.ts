import { Controller, Get } from "@nestjs/common";
import { Public } from "../common/auth";
import { PrismaService } from "../common/prisma.service";

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get("healthz")
  async health(): Promise<{ ok: true }> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  }
}
