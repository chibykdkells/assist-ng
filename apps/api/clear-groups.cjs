// One-off dev cleanup: remove ALL groups (every row is a smoke/flow test
// artifact) and their group-scoped children, children-first, in a single
// transaction. Non-group AssistScoreEvents (KYC/verification boosts with no
// group/cycle link) are preserved.
const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();

(async () => {
  const before = await p.group.count();
  console.log("Groups before:", before);

  const r = await p.$transaction(async (tx) => {
    const votes = await tx.governanceVote.deleteMany({});
    const scoreEvents = await tx.assistScoreEvent.deleteMany({
      where: { OR: [{ groupId: { not: null } }, { cycleId: { not: null } }] }
    });
    const payouts = await tx.payout.deleteMany({});
    const payments = await tx.contributionPayment.deleteMany({});
    const recoveries = await tx.recoveryAttempt.deleteMany({});
    const proposals = await tx.governanceProposal.deleteMany({});
    const signals = await tx.communityTrustSignal.deleteMany({});
    const cycles = await tx.contributionCycle.deleteMany({});
    const members = await tx.groupMember.deleteMany({});
    const consents = await tx.groupJoinConsent.deleteMany({});
    const invites = await tx.groupInvitation.deleteMany({});
    const requests = await tx.groupJoinRequest.deleteMany({});
    const groups = await tx.group.deleteMany({});
    return { votes, scoreEvents, payouts, payments, recoveries, proposals, signals, cycles, members, consents, invites, requests, groups };
  });

  for (const [k, v] of Object.entries(r)) console.log(`  ${k}: ${v.count}`);
  console.log("Groups after:", await p.group.count());
  await p.$disconnect();
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
