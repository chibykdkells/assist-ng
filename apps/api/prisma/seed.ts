import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const envPath = join(__dirname, "..", ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2];
    }
  }
}

const prisma = new PrismaClient();

type SeedAccount = {
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  role: "INDIVIDUAL_USER" | "GROUP_ADMIN" | "COOPERATIVE_ADMIN";
  score: number;
  confidence: "LOW" | "MEDIUM" | "HIGH";
};

const demoAccounts: SeedAccount[] = [
  {
    email: "personal@assist.local",
    phone: "+2348000000101",
    firstName: "Personal",
    lastName: "Tester",
    role: "INDIVIDUAL_USER",
    score: 68,
    confidence: "MEDIUM"
  },
  {
    email: "business@assist.local",
    phone: "+2348000000102",
    firstName: "Business",
    lastName: "Tester",
    role: "GROUP_ADMIN",
    score: 76,
    confidence: "HIGH"
  },
  {
    email: "cooperative@assist.local",
    phone: "+2348000000103",
    firstName: "Cooperative",
    lastName: "Tester",
    role: "COOPERATIVE_ADMIN",
    score: 82,
    confidence: "HIGH"
  }
];

async function upsertDemoAccount(account: SeedAccount, passwordHash: string) {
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
      financialProfileVerifiedAt: now,
      selfieReference: `seed-selfie-${user.id}`,
      monoConnectionReference: `seed-mono-${user.id}`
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
    update: {
      status: "ACTIVE",
      balanceCached: "250000"
    }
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
      metadata: {
        seeded: true,
        purpose: "TEST_ACCOUNT_OPENING_BALANCE"
      }
    },
    update: {
      amount: "250000",
      status: "COMPLETED"
    }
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
    update: {
      score: account.score,
      confidence: account.confidence,
      identityTrustScore: 18,
      financialStabilityScore: 22,
      contributionReliabilityScore: 24,
      communityTrustScore: 10,
      walletDisciplineScore: 8,
      calculatedAt: now
    }
  });

  await prisma.notificationPreference.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      inAppEnabled: true,
      emailEnabled: true,
      smsEnabled: true,
      pushEnabled: true
    },
    update: {
      inAppEnabled: true,
      emailEnabled: true,
      smsEnabled: true,
      pushEnabled: true
    }
  });

  return user;
}

async function main() {
  // Clear existing assistIds to force regeneration with new format (AT + numbers)
  await prisma.user.updateMany({
    data: { assistId: null }
  });

  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@assist.local";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "Password123!";
  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      role: "PLATFORM_ADMIN",
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date()
    },
    create: {
      email,
      phone: process.env.SEED_ADMIN_PHONE ?? "+2348000000000",
      firstName: "ASSIST",
      lastName: "Admin",
      passwordHash,
      role: "PLATFORM_ADMIN",
      verificationLevel: "LEVEL_0",
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date()
    }
  });

  await prisma.notificationPreference.upsert({
    where: { userId: admin.id },
    create: {
      userId: admin.id,
      inAppEnabled: true,
      emailEnabled: true,
      smsEnabled: false,
      pushEnabled: true
    },
    update: {
      inAppEnabled: true,
      emailEnabled: true,
      smsEnabled: false,
      pushEnabled: true
    }
  });

  let demoNotification = await prisma.notification.findFirst({
    where: {
      userId: admin.id,
      title: "Demo delivery operations"
    }
  });

  if (!demoNotification) {
    demoNotification = await prisma.notification.create({
      data: {
        userId: admin.id,
        type: "SYSTEM",
        title: "Demo delivery operations",
        body: "Seeded notification for testing delivery filters, processing, and retry behavior.",
        metadata: {
          seeded: true,
          purpose: "DELIVERY_OPERATIONS_DEMO"
        }
      }
    });
  }

  const existingDeliveries = await prisma.notificationDelivery.count({
    where: { notificationId: demoNotification.id }
  });

  if (existingDeliveries === 0) {
    await prisma.notificationDelivery.createMany({
      data: [
        {
          notificationId: demoNotification.id,
          channel: "IN_APP",
          status: "SENT",
          provider: "ASSIST_IN_APP",
          providerRef: `seed-in-app-${demoNotification.id}`,
          attemptedAt: new Date()
        },
        {
          notificationId: demoNotification.id,
          channel: "EMAIL",
          status: "QUEUED",
          provider: "EMAIL_STUB",
          errorMessage: "Waiting for demo processor run."
        },
        {
          notificationId: demoNotification.id,
          channel: "SMS",
          status: "SKIPPED"
        },
        {
          notificationId: demoNotification.id,
          channel: "PUSH",
          status: "FAILED",
          provider: "PUSH_STUB",
          errorMessage: "Demo failed attempt for retry testing.",
          attemptedAt: new Date()
        }
      ]
    });
  }

  for (const account of demoAccounts) {
    await upsertDemoAccount(account, passwordHash);
  }

  console.log(`Seeded platform admin: ${email}`);
  console.log(`Seeded test accounts: ${demoAccounts.map((account) => account.email).join(", ")}`);
  console.log(`Seeded test account password: ${password}`);
  console.log("Seeded demo notification delivery operations data.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
