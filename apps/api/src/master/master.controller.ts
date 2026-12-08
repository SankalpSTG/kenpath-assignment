import { Controller, Get } from "@nestjs/common";
import type { ComponentDto } from "@kya/shared";
import { PrismaService } from "../common/prisma.service";
import { componentDto } from "../applications/mappers";

@Controller("master")
export class MasterController {
  constructor(private readonly prisma: PrismaService) {}

  /** Flat list of components; the web builds the cascading selects (main → item → drive → HP → type → name). */
  @Get("components")
  async components(): Promise<ComponentDto[]> {
    const rows = await this.prisma.component.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    return rows.map(componentDto);
  }
}
