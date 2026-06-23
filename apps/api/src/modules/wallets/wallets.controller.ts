import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { CurrentUser } from "../auth/current-user.decorator";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CreateWalletDto } from "./dto/create-wallet.dto";
import { DepositWalletDto } from "./dto/deposit-wallet.dto";
import { WithdrawWalletDto } from "./dto/withdraw-wallet.dto";
import { WalletsService } from "./wallets.service";

@Controller("wallets")
@UseGuards(AuthGuard)
export class WalletsController {
  constructor(private readonly walletsService: WalletsService) {}

  @Get("me")
  async me(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.walletsService.getMine(user.sub));
  }

  @Post("create")
  async create(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: CreateWalletDto
  ) {
    return ok(await this.walletsService.create(user.sub, body));
  }

  @Post("me/deposit")
  async deposit(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: DepositWalletDto
  ) {
    return ok(await this.walletsService.deposit(user.sub, body));
  }

  @Post("me/withdraw")
  async withdraw(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: WithdrawWalletDto
  ) {
    return ok(await this.walletsService.withdraw(user.sub, body));
  }

  @Get("me/transactions")
  async transactions(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Query("take") take?: string
  ) {
    return ok(await this.walletsService.listTransactions(user.sub, take ? Number(take) : undefined));
  }
}

