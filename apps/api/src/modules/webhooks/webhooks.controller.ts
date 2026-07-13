import { Body, Controller, Headers, Post, Req } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { WebhooksService } from "./webhooks.service";

// req.rawBody is populated by NestFactory({ rawBody: true }); typing it
// minimally avoids a hard dependency on express types here.
type RawRequest = { rawBody?: Buffer };
const EMPTY = Buffer.from("");

/**
 * Provider webhook endpoints. Unauthenticated by design (providers can't hold
 * a user session) — each request is authenticated by its HMAC signature over
 * the raw body. Throttling is skipped so provider bursts/redeliveries aren't
 * dropped; the signature check is the gate.
 */
@Controller("webhooks")
@SkipThrottle()
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post("fintapay")
  async fintapay(
    @Req() req: RawRequest,
    @Headers("x-fintapay-signature") signature: string | undefined,
    @Body() body: Record<string, unknown>
  ) {
    return this.webhooksService.handleFintapay(req.rawBody ?? EMPTY, signature, body);
  }

  @Post("mono")
  async mono(
    @Req() req: RawRequest,
    @Headers("mono-webhook-signature") signature: string | undefined,
    @Body() body: Record<string, unknown>
  ) {
    return this.webhooksService.handleMono(req.rawBody ?? EMPTY, signature, body);
  }
}
