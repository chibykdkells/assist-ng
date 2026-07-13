import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { BusinessContextService } from "../business/business-context.service";
import { CustomersService } from "./customers.service";
import { SaveCustomerDto } from "./dto/save-customer.dto";

@Controller("customers")
@UseGuards(AuthGuard)
export class CustomersController {
  constructor(
    private readonly customersService: CustomersService,
    private readonly businessContext: BusinessContextService
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedRequest["user"], @Query("q") q?: string) {
    const context = await this.businessContext.resolve(user.sub);
    // Staff → only their branch's customers; owner (or non-staff) → all.
    const branchId = context && !context.isOwner ? context.branchId : null;
    return ok(await this.customersService.list(context?.ownerId ?? user.sub, q, branchId));
  }

  @Post()
  async save(@CurrentUser() user: AuthenticatedRequest["user"], @Body() body: SaveCustomerDto) {
    const scope = await this.businessContext.resolveOwnerScope(user.sub);
    const customer = await this.customersService.recordTouchpoint(
      scope.ownerId,
      {
        name: body.name,
        phone: body.phone,
        email: body.email,
        address: body.address,
        source: body.source ?? "MANUAL"
      },
      scope.branchId
    );
    return ok({ customer });
  }
}
