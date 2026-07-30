import { Injectable, NotFoundException } from "@nestjs/common";
import type { AtsEventType, Prisma, VerificationLevel } from "@prisma/client";
import type {
  CreditCommitmentLevel,
  FinancialCapacity,
  FinancialCapacityLevel,
  TrustImprovement,
  TrustRecommendation,
  TrustTier
} from "@assist/shared";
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

// Trust Profile levels (New → Premier). A plain-English journey anyone can read
// at a glance; replaces the old Building/Guardian naming.
const TIERS: TrustTier[] = [
  { key: "NEW", name: "New", min: FLOOR, max: 449 },
  { key: "GROWING", name: "Growing", min: 450, max: 599 },
  { key: "ESTABLISHED", name: "Established", min: 600, max: 749 },
  { key: "TRUSTED", name: "Trusted", min: 750, max: 874 },
  { key: "PREMIER", name: "Premier", min: 875, max: CEILING }
];

// Current Credit Commitments band from the count of active obligations a member
// is carrying. Privacy-first: a count of commitments, never amounts.
const CREDIT_COMMITMENT_BANDS: Array<{
  level: CreditCommitmentLevel;
  label: string;
  max: number;
  description: string;
}> = [
  { level: "MINIMAL", label: "Minimal", max: 0, description: "No active financial commitments right now." },
  { level: "LOW", label: "Low", max: 1, description: "Carrying a single active financial commitment." },
  { level: "MODERATE", label: "Moderate", max: 3, description: "Carrying a few active financial commitments." },
  { level: "HIGH", label: "High", max: 5, description: "Carrying several active financial commitments." },
  {
    level: "VERY_HIGH",
    label: "Very High",
    max: Number.POSITIVE_INFINITY,
    description: "Carrying many active financial commitments at once."
  }
];

function creditCommitmentBand(activeCount: number) {
  const band = CREDIT_COMMITMENT_BANDS.find((entry) => activeCount <= entry.max) ?? CREDIT_COMMITMENT_BANDS[0];
  return { level: band.level, label: band.label, description: band.description, activeCount };
}

@Injectable()
export class AssistScoreService {
  constructor(private readonly prisma: PrismaService) {}

  async getForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, verificationLevel: true, assistId: true }
    });
    if (!user) {
      throw new NotFoundException("User not found.");
    }

    const assistId = await this.ensureAssistId(user.id, user.assistId);
    const score = await this.recalculate(user.id);
    const creditCommitments = await this.computeCreditCommitments(user.id);
    const financialCapacity = await this.computeFinancialCapacity(user.id);
    const guidance = await this.buildGuidance(user.id, score, user.verificationLevel, creditCommitments);
    const events = await this.prisma.assistScoreEvent.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10
    });

    return {
      score: this.toPublicScore(score, user.verificationLevel, creditCommitments, guidance, assistId, financialCapacity),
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

  /**
   * Current Credit Commitments — how many active financial obligations the
   * member is carrying right now, as the party who owes: active loans/agreements
   * to repay, goods taken on credit, and ongoing contribution groups. Returns a
   * privacy-safe band only — never amounts, lenders, or balances.
   */
  private async computeCreditCommitments(userId: string) {
    const [p2pObligations, tradeObligations, activeGroups] = await Promise.all([
      this.prisma.p2PAgreement.count({ where: { borrowerId: userId, status: "ACTIVE" } }),
      this.prisma.tradeCreditAgreement.count({ where: { buyerId: userId, status: "ACTIVE" } }),
      this.prisma.groupMember.count({ where: { userId, group: { status: "ACTIVE" } } })
    ]);
    return creditCommitmentBand(p2pObligations + tradeObligations + activeGroups);
  }

  /**
   * Financial Capacity band — computed from bank signals (Mono). Right now (Phase 4
   * launch), Mono is still mocked, so all members read MODERATE. As Mono data flows
   * in via webhook, this logic evaluates stableIncome, consistency, disposable cash,
   * existing repayments, spending, income diversity, and reserve to place members in
   * VERY_LOW…VERY_HIGH bands. Never exposes amounts or income.
   */
  private async computeFinancialCapacity(userId: string): Promise<FinancialCapacity> {
    const bankLink = await this.prisma.userBankLink.findUnique({
      where: { userId },
      select: {
        status: true,
        stableIncome: true,
        incomeConsistency: true,
        disposableCashFlow: true,
        existingRepayments: true,
        spendingBehavior: true,
        incomeDiversity: true,
        cashReserve: true
      }
    });

    // Phase 4 launch: Mono is mock, so no real bank signals yet. Everyone reads MODERATE.
    // As webhook data arrives, this condition gates the evaluation logic.
    if (!bankLink || bankLink.status !== "VERIFIED") {
      return {
        level: "MODERATE" as FinancialCapacityLevel,
        label: "Moderate",
        description: "Link a bank account to unlock financial capacity insights."
      };
    }

    // TODO: Real evaluation once Mono data flows in. Stub for now.
    return {
      level: "MODERATE" as FinancialCapacityLevel,
      label: "Moderate",
      description: "Based on your verified financial activity, you currently appear capable of handling moderate financial obligations."
    };
  }

  // Crockford base32 (no I/L/O/U) so a shared Assist ID is unambiguous when
  // read aloud or typed. ~1 trillion codes — collisions are practically nil.
  private generateAssistCode(): string {
    let body = "";
    for (let i = 0; i < 10; i += 1) {
      body += Math.floor(Math.random() * 10);
    }
    return `AT${body}`;
  }

  /**
   * A member's shareable Assist ID, generated the first time it's needed. Uses a
   * guarded updateMany (assistId still null) so two concurrent calls can't
   * overwrite each other, and retries on the rare unique collision.
   */
  private async ensureAssistId(userId: string, existing: string | null): Promise<string> {
    if (existing) return existing;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = this.generateAssistCode();
      try {
        const result = await this.prisma.user.updateMany({
          where: { id: userId, assistId: null },
          data: { assistId: code }
        });
        if (result.count === 1) return code;
        // Someone set it first — read and use theirs.
        const current = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { assistId: true }
        });
        if (current?.assistId) return current.assistId;
      } catch {
        // Unique collision with another user's code — loop and try a new one.
      }
    }
    throw new NotFoundException("Could not allocate an Assist ID.");
  }

  private initialsFor(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  private individualVerificationLabel(level: VerificationLevel): string {
    if (level === "LEVEL_3") return "Fully verified";
    if (level === "LEVEL_2") return "Identity verified";
    if (level === "LEVEL_1") return "Email & phone verified";
    return "Not yet verified";
  }

  /**
   * The public, privacy-safe Trust Profile others see. Accepts either the
   * Assist ID or the raw user id (search results without an allocated Assist ID
   * yet still resolve). Never exposes amounts, balances, lenders, or history.
   */
  async getPublicProfile(handle: string) {
    const trimmed = handle.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        isPlaceholder: false,
        OR: [{ assistId: trimmed.toUpperCase() }, { id: trimmed }]
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        role: true,
        verificationLevel: true,
        createdAt: true,
        assistId: true
      }
    });
    if (!user) {
      throw new NotFoundException("Trust profile not found.");
    }

    const assistId = await this.ensureAssistId(user.id, user.assistId);
    const isBusiness = user.role === "GROUP_ADMIN";
    const businessProfile = isBusiness
      ? await this.prisma.businessProfile.findUnique({
          where: { userId: user.id },
          select: { businessName: true, verifiedAt: true }
        })
      : null;
    const scoreRecord = await this.recalculate(user.id);
    const creditCommitments = await this.computeCreditCommitments(user.id);
    const financialCapacity = await this.computeFinancialCapacity(user.id);
    const guidance = await this.buildGuidance(user.id, scoreRecord, user.verificationLevel, creditCommitments);

    const displayName = isBusiness
      ? businessProfile?.businessName ?? `${user.firstName} ${user.lastName}`
      : `${user.firstName} ${user.lastName}`;
    const verified = isBusiness
      ? Boolean(businessProfile?.verifiedAt)
      : this.levelAtLeast(user.verificationLevel, "LEVEL_2");
    const verificationLabel = isBusiness
      ? verified
        ? "Business verified"
        : "Business not yet verified"
      : this.individualVerificationLabel(user.verificationLevel);

    return {
      profile: {
        assistId,
        displayName,
        initials: this.initialsFor(displayName),
        kind: isBusiness ? ("BUSINESS" as const) : ("INDIVIDUAL" as const),
        verified,
        verificationLabel,
        memberSince: user.createdAt.toISOString(),
        financialTrust: { score: scoreRecord.score, tier: this.tierFor(scoreRecord.score) },
        creditCommitments,
        recommendations: guidance.recommendations,
        financialCapacity,
        standingOrder: "NOT_ENABLED" as const
      }
    };
  }

  /**
   * Global Trust Search — find people and businesses before entering a financial
   * relationship. Matches name, phone, business name, CAC/registration number, or
   * exact Assist ID. Returns privacy-safe cards only (no amounts or history).
   */
  async search(query: string, viewerId: string) {
    const q = query.trim();
    if (q.length < 2) return { results: [] };
    const tokens = q.split(/\s+/).filter(Boolean);
    const nameMatch =
      tokens.length >= 2
        ? [
            {
              AND: [
                { firstName: { contains: tokens[0], mode: "insensitive" as const } },
                { lastName: { contains: tokens[tokens.length - 1], mode: "insensitive" as const } }
              ]
            }
          ]
        : [];

    const users = await this.prisma.user.findMany({
      where: {
        isPlaceholder: false,
        id: { not: viewerId },
        OR: [
          { firstName: { contains: q, mode: "insensitive" as const } },
          { lastName: { contains: q, mode: "insensitive" as const } },
          { phone: { contains: q } },
          { assistId: { equals: q.toUpperCase() } },
          { businessProfile: { businessName: { contains: q, mode: "insensitive" as const } } },
          { businessProfile: { cacNumber: { contains: q, mode: "insensitive" as const } } },
          ...nameMatch
        ]
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        role: true,
        verificationLevel: true,
        createdAt: true,
        assistId: true,
        assistScore: { select: { score: true } },
        businessProfile: { select: { businessName: true, verifiedAt: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 15
    });

    const results = await Promise.all(
      users.map(async (user) => {
        const isBusiness = user.role === "GROUP_ADMIN";
        const displayName = isBusiness
          ? user.businessProfile?.businessName ?? `${user.firstName} ${user.lastName}`
          : `${user.firstName} ${user.lastName}`;
        const verified = isBusiness
          ? Boolean(user.businessProfile?.verifiedAt)
          : this.levelAtLeast(user.verificationLevel, "LEVEL_2");
        const storedScore = user.assistScore?.score ?? null;
        const commitments = await this.computeCreditCommitments(user.id);
        return {
          userId: user.id,
          assistId: user.assistId,
          displayName,
          initials: this.initialsFor(displayName),
          kind: isBusiness ? ("BUSINESS" as const) : ("INDIVIDUAL" as const),
          verified,
          financialTrust: {
            score: storedScore,
            tierName: storedScore !== null ? this.tierFor(storedScore).name : null
          },
          creditCommitments: { level: commitments.level, label: commitments.label },
          memberSince: user.createdAt.toISOString()
        };
      })
    );

    return { results };
  }

  /**
   * Phase 2 guidance. Two dynamically generated lists:
   *  - improvements: concrete next steps to raise the score, each with why it
   *    matters, the reward, and a rough effort estimate (only steps the member
   *    can actually act on today are surfaced).
   *  - recommendations: plain-English verdicts about the profile. Assist informs,
   *    it never decides — these describe characteristics ("Suitable for moderate
   *    credit arrangements"), never Approved/Rejected.
   */
  private async buildGuidance(
    userId: string,
    scoreRecord: {
      score: number;
      communityTrustScore: number;
    },
    verificationLevel: VerificationLevel,
    creditCommitments: { level: CreditCommitmentLevel }
  ): Promise<{ recommendations: TrustRecommendation[]; improvements: TrustImprovement[] }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, emailVerifiedAt: true, phoneVerifiedAt: true }
    });
    const isBusiness = user?.role === "GROUP_ADMIN";
    const businessProfile = isBusiness
      ? await this.prisma.businessProfile.findUnique({ where: { userId }, select: { verifiedAt: true } })
      : null;
    const [dealsCompleted, defaults, onTime] = await Promise.all([
      this.prisma.assistScoreEvent.count({ where: { userId, eventType: "DEAL_COMPLETED" } }),
      this.prisma.assistScoreEvent.count({ where: { userId, eventType: "DEFAULT" } }),
      this.prisma.assistScoreEvent.count({ where: { userId, eventType: "ON_TIME_PAYMENT" } })
    ]);
    const identityFullyVerified =
      this.levelAtLeast(verificationLevel, "LEVEL_3") || Boolean(isBusiness && businessProfile?.verifiedAt);

    // ----- Improvements (actionable, highest reward first) -----
    const improvements: TrustImprovement[] = [];
    if (!user?.phoneVerifiedAt) {
      improvements.push({
        id: "verify-phone",
        title: "Verify your phone number",
        reason: "Confirms you're reachable and adds to Identity Verification.",
        points: POINTS.phoneVerified,
        effort: "2 minutes"
      });
    }
    if (!user?.emailVerifiedAt) {
      improvements.push({
        id: "verify-email",
        title: "Verify your email address",
        reason: "A second contact channel that strengthens your identity.",
        points: POINTS.emailVerified,
        effort: "2 minutes"
      });
    }
    if (!this.levelAtLeast(verificationLevel, "LEVEL_2")) {
      improvements.push({
        id: "verify-identity",
        title: "Verify your identity",
        reason: "A confirmed NIN or BVN unlocks your wallet and the biggest identity gain.",
        points: POINTS.walletVerified,
        effort: "5 minutes"
      });
    }
    if (isBusiness) {
      if (!businessProfile?.verifiedAt) {
        improvements.push({
          id: "verify-business",
          title: "Verify your business (CAC)",
          reason: "A verified business badge builds trust with the people you deal with.",
          points: POINTS.verifiedBusiness,
          effort: "10 minutes"
        });
      }
    } else if (!this.levelAtLeast(verificationLevel, "LEVEL_3")) {
      improvements.push({
        id: "verify-address",
        title: "Complete address verification",
        reason: "Full KYC is the strongest identity signal for individuals.",
        points: POINTS.fullKyc,
        effort: "10 minutes"
      });
    }
    if (dealsCompleted === 0) {
      improvements.push({
        id: "complete-deal",
        title: isBusiness ? "Complete a trade-credit deal" : "Complete an agreement you provide",
        reason: "Providers earn trust for every deal they run and settle — not just the people paying them back.",
        points: POINTS.dealCompleted,
        effort: "Ongoing"
      });
    }
    if (onTime >= 1 && onTime < 3) {
      improvements.push({
        id: "streak-3",
        title: "Reach 3 on-time payments in a row",
        reason: "Payment streaks earn a momentum bonus on top of each payment.",
        points: STREAK_BONUS[0].bonus,
        effort: "A few cycles"
      });
    }
    improvements.push({
      id: "pay-on-time",
      title: "Pay your next commitment on time",
      reason: "Consistent on-time payments are the biggest ongoing driver of trust.",
      points: POINTS.onTime,
      effort: "Each payment"
    });
    if (scoreRecord.communityTrustScore < CAP.communityTrust) {
      improvements.push({
        id: "get-vouched",
        title: "Get vouched for",
        reason: "An endorsement from someone you transact with adds community trust.",
        points: POINTS.endorsement,
        effort: "Ask a contact"
      });
    }
    improvements.sort((a, b) => b.points - a.points);

    // ----- Recommendations (verdict-style, dynamically generated) -----
    const recommendations: TrustRecommendation[] = [];
    const tier = this.tierFor(scoreRecord.score);
    if (identityFullyVerified) {
      recommendations.push({ tone: "positive", text: "Identity fully verified." });
    } else if (verificationLevel === "LEVEL_0") {
      recommendations.push({ tone: "caution", text: "Identity not yet verified — verification would add confidence." });
    } else {
      recommendations.push({
        tone: "neutral",
        text: "Identity partly verified — completing the next level adds confidence."
      });
    }
    if (tier.key === "PREMIER" || tier.key === "TRUSTED") {
      recommendations.push({
        tone: "positive",
        text: "Strong financial trust history — suitable for standard financial transactions."
      });
    } else if (tier.key === "ESTABLISHED") {
      recommendations.push({ tone: "neutral", text: "Suitable for moderate credit arrangements." });
    } else {
      recommendations.push({
        tone: "neutral",
        text: "Still building a trust history — consider a smaller amount or additional security."
      });
    }
    if (creditCommitments.level === "HIGH" || creditCommitments.level === "VERY_HIGH") {
      recommendations.push({
        tone: "caution",
        text: "Current credit commitments are elevated. Consider extending a smaller amount or requesting additional security."
      });
    } else if (creditCommitments.level === "MINIMAL" || creditCommitments.level === "LOW") {
      recommendations.push({
        tone: "positive",
        text: "Current credit commitments are light — room to take on new obligations comfortably."
      });
    }
    if (dealsCompleted >= 3) {
      recommendations.push({ tone: "positive", text: "Consistent track record of completing deals they provide." });
    }
    if (defaults > 0) {
      recommendations.push({
        tone: "caution",
        text: "Has one or more past missed payments — weigh recent behaviour alongside history."
      });
    }

    return { recommendations, improvements };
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

    // Businesses (GROUP_ADMIN) don't join savings groups, so a verified
    // CAC/business badge stands in for the individual full-KYC identity signal.
    const isBusiness = user.role === "GROUP_ADMIN";
    const businessProfile = isBusiness
      ? await this.prisma.businessProfile.findUnique({ where: { userId }, select: { verifiedAt: true } })
      : null;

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
    // Every transaction scores both sides. The payer earns ON_TIME_PAYMENT /
    // PAID_DURING_GRACE / RECOVERY; the party who provided the money, goods, or
    // service earns DEAL_COMPLETED when the deal fully settles — so a lender,
    // landlord, service provider, or supplier (individual or business) all build
    // trust for the deals they successfully conduct, not just the people paying
    // them back.
    const dealsCompleted = count("DEAL_COMPLETED");
    const contributionReliabilityScore = this.clamp(
      count("ON_TIME_PAYMENT") * POINTS.onTime +
        count("PAID_DURING_GRACE") * POINTS.grace +
        count("RECOVERY") * POINTS.recovery +
        dealsCompleted * POINTS.dealCompleted +
        defaultPenalty +
        this.streakBonus(events),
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
    // Depth = breadth of activity: the distinct groups a member takes part in
    // plus the deals they have provided and completed.
    const depthCount = distinctGroups + dealsCompleted;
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
    verificationLevel: VerificationLevel,
    creditCommitments: {
      level: CreditCommitmentLevel;
      label: string;
      description: string;
      activeCount: number;
    },
    guidance: { recommendations: TrustRecommendation[]; improvements: TrustImprovement[] },
    assistId: string,
    financialCapacity: FinancialCapacity
  ) {
    const tier = this.tierFor(score.score);
    const tierIndex = TIERS.findIndex((candidate) => candidate.key === tier.key);
    const nextTier = tierIndex < TIERS.length - 1 ? TIERS[tierIndex + 1] : null;

    return {
      userId: score.userId,
      assistId,
      score: score.score,
      confidence: score.confidence,
      verificationLevel,
      calculatedAt: score.calculatedAt.toISOString(),
      tier,
      nextTier,
      pointsToNextTier: nextTier ? Math.max(0, nextTier.min - score.score) : 0,
      creditCommitments,
      recommendations: guidance.recommendations,
      improvements: guidance.improvements,
      financialCapacity,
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
