import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import { raw } from "express";
import { UPLOAD_MAX_BYTES } from "@kya/shared";
import { AppModule } from "./app.module";
import { env } from "./common/env";

async function bootstrap(): Promise<void> {
  const e = env(); // validate configuration before anything else
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.setGlobalPrefix("api");
  app.use(cookieParser());
  // Local storage driver: raw bodies for the signed-token PUT endpoint only.
  app.use("/api/local-files/upload", raw({ type: () => true, limit: UPLOAD_MAX_BYTES + 1024 }));
  app.useBodyParser("json", { limit: "200kb" });
  // The api is called server-to-server by the web only: no browser CORS.
  app.enableShutdownHooks();
  await app.listen(e.PORT, "0.0.0.0");
  console.log(`api listening on :${e.PORT} (storage ${e.STORAGE_DRIVER})`);
}

void bootstrap();
