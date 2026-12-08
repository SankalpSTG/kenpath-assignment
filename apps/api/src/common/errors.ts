import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import type { ErrorKey } from "@kya/shared";
import type { Response } from "express";
import { ZodError, type ZodType } from "zod";

/** The only error type the api throws on purpose. Rendered as { error: { code, messageKey } }. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly messageKey: ErrorKey,
    readonly details?: Record<string, unknown>,
  ) {
    super(messageKey);
  }
}

export const notFound = (): AppError => new AppError(404, "common.notFound");

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger("Error");

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof AppError) {
      res.status(exception.status).json({ error: { code: String(exception.status), messageKey: exception.messageKey, details: exception.details } });
      return;
    }
    if (exception instanceof ZodError) {
      res.status(400).json({ error: { code: "400", messageKey: "validation.invalid", details: { issues: exception.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } } });
      return;
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      res.status(status).json({ error: { code: String(status), messageKey: status === 404 ? "common.notFound" : status === 401 ? "auth.required" : "validation.invalid" } });
      return;
    }
    this.log.error(exception instanceof Error ? exception.stack ?? exception.message : String(exception));
    res.status(500).json({ error: { code: "500", messageKey: "common.internal" } });
  }
}

export function parse<T>(schema: ZodType<T>, value: unknown): T {
  return schema.parse(value);
}
