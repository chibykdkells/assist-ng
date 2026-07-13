import { Injectable, NotFoundException } from "@nestjs/common";
import type { AtsEventType, Prisma, VerificationLevel } from "@prisma/client";
import type { TrustTier } from "@assist/shared";
import { PrismaService } from "../prisma/prisma.service";

// Trust Score v2 — a 0–1000 journey (see the "ASSIST Trust Score v2" proposal).
// Everyone starts at a welcome BASE of 300 and earns up to 700 more across five
// components. A hard floor keeps the score recoverable: a default dents it but
// never traps you.
const BASE = 300;
const FLOOR = 250;
const CEILING = 1000;

// Component ceilings sum to 700 (BASE 300 + 700 = 1000).
const CAP = {
  identityWallet: 150,
  contributionReliability: 320,
  communityTrust: 110,
  tenureDepth: 70,
  financialStability: 50
};

// Point weights, recomputed from event history so the score is honest after a
// re-scale rather than a cosmetic multiply of the old 0–100 number.
const POINTS = {
  phoneVerified: 30,
  emailVerified: 15,
  walletVerified: 65, // wallet created (identity confirmed)
  fullKyc: 40, // Level 3 (address / enhanced) — individuals
  verifiedBusiness: 40, // CAC / business verified — businesses
  dealCompleted: 25, // a trade-credit deal the business ran and collected
  onTime: 12,
  grace: 4,
  recovery: 8,
  endorsement: 12,
  concern: -30,
  cleanGroupAdmin: 40,
  perActiveMonth: 5,
  perCompletedGroup: 10
};

// Streak bonuses reward momentum: reaching each run length adds its bonus once.
const STREAK_BONUS: Array<{ length: number; bonus: number }> = [
  { length: 3, bonus: 20 },
  { length: 6, bonus: 35 },
  { length: 12, bonus: 60 }
];

const TIERS: TrustTier[] = [
  { key: "BUILDING", name: "Building", min: FLOOR, max: 449 },
  { key: "TRUSTED", name: "Trusted", min: 450, max: 599 },
  { key: "RELIABLE", name: "Reliable", min: 600, max: 749 },
  { key: "PILLAR", name: "Pillar", min: 750, max: 874 },
  { key: "GUARDIAN", name: "Guardian", min: 875, max: CEILING }
];

@Injectable()
export class AssistScoreService {
  constructor(private readonly prisma: PrismaService) {}

  async getForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, verificationLevel: true }
    });
    if (!user) {
      throw new NotFoundException("User not found.");
    }

    const score = await this.recalculate(user.id);
    const events = await this.prisma.assistScoreEvent.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10
    });

    return {
      score: this.toPublicScore(score, user.verificationLevel),
      events: events.map((event) => ({
        id: event.id,
        eventType: event.eventType,
        points: event.points,
        groupId: event.groupId,
        cycleId: event.cycleId,
        createdAt: event.createdAt.toISOString()
      }))
    };
  }

  async recordEvent(input: {
    userId: string;
    groupId?: string;
    cycleId?: string;
    eventType: AtsEventType;
    points: number;
    metadata?: Prisma.InputJsonObject;
  }) {
    await this.prisma.assistScoreEvent.create({
      data: {
        userId: input.userId,
        groupId: input.groupId,
        cycleId: input.cycleId,
        eventType: input.eventType,
        points: input.points,
        metadata: input.metadata
      }
    });

    await this.recalculate(input.userId);
  }

  async hasEvent(input: {
    userId: string;
    groupId?: string;
    cycleId?: string;
    eventType: AtsEventType;
  }) {
    const event = await this.prisma.assistScoreEvent.findFirst({
      where: {
        userId: input.userId,
        groupId: input.groupId,
        cycleId: input.cycleId,
        eventType: input.eventType
      },
      select: { id: true }
    });

    return Boolean(event);
  }

  private async recalculate(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        verificationLevel: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        createdAt: true
      }
    });
    if (!user) {
      throw new NotFoundException("User not found.");
    }

    // Businesses (GROUP_ADMIN) don't join savings groups or make group
    // contributions, so their score is built from business signals instead:
    // a verified CAC/business badge and trade-credit deals they run and
    // collect — rather than esusu cycles.
    const isBusiness = user.role === "GROUP_ADMIN";
    const businessProfile = isBusiness
      ? await this.prisma.businessProfile.findUnique({ where: { userId }, select: { verifiedAt: true } })
      : null;
    const supplierDealsCompleted = isBusiness
      ? await this.prisma.tradeCreditAgreement.count({ where: { supplierId: userId, status: "COMPLETED" } })
      : 0;
    const supplierDealsTotal = isBusiness
      ? await this.prisma.tradeCreditAgreement.count({ where: { supplierId: userId } })
      : 0;

    const events = await this.prisma.assistScoreEvent.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" }
    });
    const communitySignals = await this.prisma.communityTrustSignal.findMany({
      where: { toUserId: userId },
      select: { signalType: true }
    });
    // Groups this member ran to clean completion as ADMIN — a strong community
    // trust signal.
    const cleanAdminGroups = await this.prisma.group.count({
      where: {
        status: "COMPLETED",
        members: { some: { userId, role: "ADMIN" } }
      }
    });

    const identityWalletScore = this.clamp(
      (user.phoneVerifiedAt ? POINTS.phoneVerified : 0) +
        (user.emailVerifiedAt ? POINTS.emailVerified : 0) +
        (this.levelAtLeast(user.verificationLevel, "LEVEL_2") ? POINTS.walletVerified : 0) +
        (isBusiness
          ? businessProfile?.verifiedAt
            ? POINTS.verifiedBusiness
            : 0
          : this.levelAtLeast(user.verificationLevel, "LEVEL_3")
            ? POINTS.fullKyc
            : 0),
      0,
      CAP.identityWallet
    );

    // Positive behaviours are re-weighted by type (an honest re-scale of
    // history). DEFAULT penalties sum their stored points so the score respects
    // each group's enforcement mode and matches the events feed exactly.
    const count = (type: AtsEventType) => events.filter((event) => event.eventType === type).length;
    const defaultPenalty = events
      .filter((event) => event.eventType === "DEFAULT")
      .reduce((total, event) => total + event.points, 0);
    const contributionReliabilityScore = this.clamp(
      count("ON_TIME_PAYMENT") * POINTS.onTime +
        count("PAID_DURING_GRACE") * POINTS.grace +
        count("RECOVERY") * POINTS.recovery +
        defaultPenalty +
        this.streakBonus(events) +
        // Businesses build this from trade-credit deals they ran and collected.
        (isBusiness ? supplierDealsCompleted * POINTS.dealCompleted : 0),
      -200,
      CAP.contributionReliability
    );

    const endorsements = communitySignals.filter((signal) => signal.signalType === "ENDORSEMENT").length;
    const concerns = communitySignals.filter((signal) => signal.signalType === "CONCERN").length;
    const communityTrustScore = this.clamp(
      endorsements * POINTS.endorsement + concerns * POINTS.concern + cleanAdminGroups * POINTS.cleanGroupAdmin,
      -90,
      CAP.communityTrust
    );

    const activeMonths = Math.floor((Date.now() - user.createdAt.getTime()) / (30 * 24 * 60 * 60 * 1000));
    const distinctGroups = new Set(events.filter((event) => event.groupId).map((event) => event.groupId)).size;
    // Depth = breadth of activity: groups an individual takes part in, or trade
    // deals a business has handled.
    const depthCount = isBusiness ? supplierDealsTotal : distinctGroups;
    const tenureDepthScore = this.clamp(
      Math.min(activeMonths * POINTS.perActiveMonth, 40) + Math.min(depthCount * POINTS.perCompletedGroup, 30),
      0,
      CAP.tenureDepth
    );

    // Financial stability is opt-in via Mono (bank link + cash-flow signal).
    // Not wired yet — stays 0 until a member links a bank.
    const financialStabilityScore = 0;

    const score = this.clamp(
      BASE +
        identityWalletScore +
        contributionReliabilityScore +
        communityTrustScore +
        tenureDepthScore +
        financialStabilityScore,
      FLOOR,
      CEILING
    );

    return this.prisma.assistScore.upsert({
      where: { userId },
      update: {
        score,
        confidence: this.confidenceFor(user.verificationLevel, events.length),
        identityTrustScore: identityWalletScore,
        financialStabilityScore,
        contributionReliabilityScore,
        communityTrustScore,
        walletDisciplineScore: tenureDepthScore,
        calculatedAt: new Date()
      },
      create: {
        userId,
        score,
        confidence: this.confidenceFor(user.verificationLevel, events.length),
        identityTrustScore: identityWalletScore,
        financialStabilityScore,
        contributionReliabilityScore,
        communityTrustScore,
        walletDisciplineScore: tenureDepthScore
      }
    });
  }

  /**
   * Bonus for consecutive on-time contributions. A DEFAULT breaks the run; a
   * grace payment neither extends nor breaks it. Each run awards every streak
   * threshold it reaches, once.
   */
  private streakBonus(events: Array<{ eventType: AtsEventType }>) {
    let run = 0;
    let bonus = 0;
    const award = (length: number) => {
      for (const tier of STREAK_BONUS) {
        if (length === tier.length) {
          bonus += tier.bonus;
        }
      }
    };
    for (const event of events) {
      if (event.eventType === "ON_TIME_PAYMENT") {
        run += 1;
        award(run);
      } else if (event.eventType === "DEFAULT") {
        run = 0;
      }
    }
    return bonus;
  }

  private levelAtLeast(level: VerificationLevel, target: "LEVEL_2" | "LEVEL_3") {
    const order: Record<VerificationLevel, number> = {
      LEVEL_0: 0,
      LEVEL_1: 1,
      LEVEL_2: 2,
      LEVEL_3: 3
    };
    return order[level] >= order[target];
  }

  private tierFor(score: number): TrustTier {
    for (let i = TIERS.length - 1; i >= 0; i -= 1) {
      if (score >= TIERS[i].min) {
        return TIERS[i];
      }
    }
    return TIERS[0];
  }

  private confidenceFor(verificationLevel: VerificationLevel, eventCount: number) {
    if (["LEVEL_2", "LEVEL_3"].includes(verificationLevel) && eventCount >= 3) {
      return "HIGH";
    }
    if (verificationLevel !== "LEVEL_0" || eventCount > 0) {
      return "MEDIUM";
    }
    return "LOW";
  }

  private clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value));
  }

  private toPublicScore(
    score: {
      userId: string;
      score: number;
      confidence: "LOW" | "MEDIUM" | "HIGH";
      calculatedAt: Date;
      identityTrustScore: number;
      financialStabilityScore: number;
      contributionReliabilityScore: number;
      communityTrustScore: number;
      walletDisciplineScore: number;
    },
    verificationLevel: VerificationLevel
  ) {
    const tier = this.tierFor(score.score);
    const tierIndex = TIERS.findIndex((candidate) => candidate.key === tier.key);
    const nextTier = tierIndex < TIERS.length - 1 ? TIERS[tierIndex + 1] : null;

    return {
      userId: score.userId,
      score: score.score,
      confidence: score.confidence,
      verificationLevel,
      calculatedAt: score.calculatedAt.toISOString(),
      tier,
      nextTier,
      pointsToNextTier: nextTier ? Math.max(0, nextTier.min - score.score) : 0,
      components: {
        identityWallet: score.identityTrustScore,
        contributionReliability: score.contributionReliabilityScore,
        communityTrust: score.communityTrustScore,
        // walletDisciplineScore column is repurposed to hold Tenure & Depth.
        tenureDepth: score.walletDisciplineScore,
        financialStability: score.financialStabilityScore
      }
    };
  }
}
