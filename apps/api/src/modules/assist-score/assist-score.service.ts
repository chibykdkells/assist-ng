import { Injectable, NotFoundException } from "@nestjs/common";
import type { AtsEventType, Prisma, VerificationLevel } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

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

    const score = await this.recalculate(user.id, user.verificationLevel);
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

    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { verificationLevel: true }
    });
    if (user) {
      await this.recalculate(input.userId, user.verificationLevel);
    }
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

  private async recalculate(userId: string, verificationLevel: VerificationLevel) {
    const events = await this.prisma.assistScoreEvent.findMany({
      where: { userId }
    });
    const contributionEventPoints = events
      .filter((event) => !["COMMUNITY_ENDORSEMENT", "COMMUNITY_CONCERN"].includes(event.eventType))
      .reduce((total, event) => total + event.points, 0);
    const communitySignals = await this.prisma.communityTrustSignal.findMany({
      where: { toUserId: userId },
      select: { signalType: true }
    });
    const identityTrustScore = this.identityTrustFor(verificationLevel);
    const contributionReliabilityScore = this.clamp(contributionEventPoints, -25, 35);
    const financialStabilityScore = 0;
    const communityTrustScore = this.clamp(
      communitySignals.reduce((total, signal) => total + (signal.signalType === "ENDORSEMENT" ? 5 : -10), 0),
      -10,
      15
    );
    const walletDisciplineScore = 0;
    // Score is out of 100 (not the old 300-900 scale): base 50 plus each
    // component's contribution, hard-clamped to [0, 100].
    const score = this.clamp(
      50 +
        identityTrustScore +
        financialStabilityScore +
        contributionReliabilityScore +
        communityTrustScore +
        walletDisciplineScore,
      0,
      100
    );

    return this.prisma.assistScore.upsert({
      where: { userId },
      update: {
        score,
        confidence: this.confidenceFor(verificationLevel, events.length),
        identityTrustScore,
        financialStabilityScore,
        contributionReliabilityScore,
        communityTrustScore,
        walletDisciplineScore,
        calculatedAt: new Date()
      },
      create: {
        userId,
        score,
        confidence: this.confidenceFor(verificationLevel, events.length),
        identityTrustScore,
        financialStabilityScore,
        contributionReliabilityScore,
        communityTrustScore,
        walletDisciplineScore
      }
    });
  }

  private identityTrustFor(verificationLevel: VerificationLevel) {
    const values: Record<VerificationLevel, number> = {
      LEVEL_0: 0,
      LEVEL_1: 10,
      LEVEL_2: 15,
      LEVEL_3: 20
    };
    return values[verificationLevel];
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
    return {
      userId: score.userId,
      score: score.score,
      confidence: score.confidence,
      verificationLevel,
      calculatedAt: score.calculatedAt.toISOString(),
      components: {
        identityTrust: score.identityTrustScore,
        financialStability: score.financialStabilityScore,
        contributionReliability: score.contributionReliabilityScore,
        communityTrust: score.communityTrustScore,
        walletDiscipline: score.walletDisciplineScore
      }
    };
  }
}
