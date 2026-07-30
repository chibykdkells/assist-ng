const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
(async () => {
  const groups = await p.group.findMany({
    select: { id: true, name: true, visibility: true, createdAt: true,
      createdBy: { select: { firstName: true, role: true } },
      _count: { select: { members: true, cycles: true, contributionPayments: true, payouts: true } } },
    orderBy: { createdAt: "asc" }
  });
  console.log("TOTAL GROUPS:", groups.length);
  for (const g of groups) console.log(JSON.stringify({ name: g.name, vis: g.visibility, by: g.createdBy?.firstName, role: g.createdBy?.role, ...g._count }));
  await p.$disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
