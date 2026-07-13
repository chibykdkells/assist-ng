import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import helmet from "helmet";
import { HttpExceptionFilter } from "./common/http-exception.filter";
import { AppModule } from "./modules/app.module";

const DEV_CORS_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3001",
  "http://localhost:3008",
  "http://127.0.0.1:3008"
];

async function bootstrap() {
  // rawBody exposes the exact request bytes on req.rawBody, which webhook
  // signature verification needs (HMAC is computed over the raw payload, not
  // the re-serialized JSON).
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.setGlobalPrefix("api");
  app.use(helmet());
  const corsOrigins = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const isProduction = process.env.NODE_ENV === "production";
  app.enableCors({
    // Production uses an explicit allowlist via CORS_ORIGINS. In dev, when none
    // is set, reflect any origin so pages opened on a phone (the machine's LAN
    // IP) can call the dev API — otherwise public share pages fail CORS.
    origin: corsOrigins.length > 0 ? corsOrigins : isProduction ? DEV_CORS_ORIGINS : true,
    credentials: true
  });
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true
    })
  );
  await app.listen(process.env.PORT ?? 3000, "0.0.0.0");
}

void bootstrap();
