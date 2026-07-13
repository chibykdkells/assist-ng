import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { BusinessContextService } from "../business/business-context.service";
import { DocumentsService } from "./documents.service";
import { RecordDocumentDto } from "./dto/record-document.dto";

@Controller("documents")
@UseGuards(AuthGuard)
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly businessContext: BusinessContextService
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Query("kind") kind?: string,
    @Query("q") q?: string
  ) {
    const context = await this.businessContext.resolve(user.sub);
    const branchId = context && !context.isOwner ? context.branchId : null;
    return ok(await this.documentsService.list(context?.ownerId ?? user.sub, { kind, q }, branchId));
  }

  @Post()
  async record(@CurrentUser() user: AuthenticatedRequest["user"], @Body() body: RecordDocumentDto) {
    const scope = await this.businessContext.resolveOwnerScope(user.sub);
    return ok(await this.documentsService.record(scope.ownerId, body, scope.branchId));
  }
}
