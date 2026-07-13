// Idempotent: create two testing accounts that mirror the seed demo users.
//   mra@assist.local  -> individual account (INDIVIDUAL_USER)
//   biz@assist.local  -> business account   (GROUP_ADMIN + business profile)
// Password is COPIED from an existing seed account's hash, so it is identical
// to admin@assist.local / business@assist.local without knowing the plaintext.
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function upsertFullAccount(account, passwordHash) {
  const now = new Date();
  const user = await prisma.user.upsert({
    where: { email: account.email },
    update: {
      firstName: account.firstName,
      lastName: account.lastName,
      passwordHash,
      phone: account.phone,
      role: account.role,
      verificationLevel: "LEVEL_2",
      emailVerifiedAt: now,
      phoneVerifiedAt: now
    },
    create: {
      email: account.email,
      phone: account.phone,
      firstName: account.firstName,
      lastName: account.lastName,
      passwordHash,
      role: account.role,
      verificationLevel: "LEVEL_2",
      emailVerifiedAt: now,
      phoneVerifiedAt: now
    }
  });

  await prisma.userVerification.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      emailVerifiedAt: now,
      phoneVerifiedAt: now,
      identityVerifiedAt: now,
      bankOwnershipVerifiedAt: now,
      financialProfileVerifiedAt: now,
      selfieReference: `seed-selfie-${user.id}`,
      monoConnectionReference: `seed-mono-${user.id}`
    },
    update: {
      emailVerifiedAt: now,
      phoneVerifiedAt: now,
      identityVerifiedAt: now,
      bankOwnershipVerifiedAt: now,
      financialProfileVerifiedAt: now
    }
  });

  const wallet = await prisma.wallet.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      providerWalletReference: `seed-wallet-${user.id}`,
      status: "ACTIVE",
      balanceCached: "250000"
    },
    update: { status: "ACTIVE", balanceCached: "250000" }
  });

  await prisma.walletTransaction.upsert({
    where: { idempotencyKey: `seed-opening-balance-${user.id}` },
    create: {
      walletId: wallet.id,
      userId: user.id,
      type: "CREDIT",
      amount: "250000",
      status: "COMPLETED",
      providerReference: `seed-credit-${user.id}`,
      idempotencyKey: `seed-opening-balance-${user.id}`,
      metadata: { seeded: true, purpose: "TEST_ACCOUNT_OPENING_BALANCE" }
    },
    update: { amount: "250000", status: "COMPLETED" }
  });

  await prisma.assistScore.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      score: account.score,
      confidence: account.confidence,
      identityTrustScore: 18,
      financialStabilityScore: 22,
      contributionReliabilityScore: 24,
      communityTrustScore: 10,
      walletDisciplineScore: 8,
      calculatedAt: now
    },
    update: { score: account.score, confidence: account.confidence, calculatedAt: now }
  });

  await prisma.notificationPreference.upsert({
    where: { userId: user.id },
    create: { userId: user.id, inAppEnabled: true, emailEnabled: true, smsEnabled: true, pushEnabled: true },
    update: { inAppEnabled: true, emailEnabled: true, smsEnabled: true, pushEnabled: true }
  });

  if (account.businessName) {
    await prisma.businessProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, businessName: account.businessName, verifiedAt: now },
      update: { businessName: account.businessName, verifiedAt: now }
    });
  }

  return user;
}

(async () => {
  // Copy the password from an existing seed account so it is guaranteed identical.
  const source =
    (await prisma.user.findUnique({ where: { email: "business@assist.local" }, select: { passwordHash: true } })) ||
    (await prisma.user.findUnique({ where: { email: "admin@assist.local" }, select: { passwordHash: true } }));
  if (!source?.passwordHash) {
    throw new Error("Could not find business@assist.local or admin@assist.local to copy the password from. Run the seed first.");
  }

  const accounts = [
    { email: "mra@assist.local", phone: "+2348000000201", firstName: "Mra", lastName: "Individual", role: "INDIVIDUAL_USER", score: 70, confidence: "MEDIUM" },
    { email: "biz@assist.local", phone: "+2348000000202", firstName: "Biz", lastName: "Owner", role: "GROUP_ADMIN", score: 78, confidence: "HIGH", businessName: "Biz Test Enterprises" }
  ];

  for (const account of accounts) {
    const user = await upsertFullAccount(account, source.passwordHash);
    console.log(`✓ ${account.email}  (${account.role})  id=${user.id}`);
  }
  console.log("Password: same as admin@assist.local / business@assist.local");
  await prisma.$disconnect();
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
