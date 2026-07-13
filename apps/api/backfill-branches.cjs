// One-time: give every business a primary "Main Branch" and attribute all its
// existing branch-less data (customers, documents, catalog, trade credit) to it,
// so multi-branch reports have no "unassigned" bucket. Idempotent.
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const owners = await prisma.user.findMany({ where: { role: "GROUP_ADMIN" }, select: { id: true } });
  let branchesCreated = 0;
  const totals = { customers: 0, documents: 0, catalog: 0, tradeCredit: 0 };

  for (const owner of owners) {
    let branch = await prisma.businessBranch.findFirst({
      where: { ownerId: owner.id },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }]
    });
    if (!branch) {
      branch = await prisma.businessBranch.create({
        data: { ownerId: owner.id, name: "Main Branch", isPrimary: true }
      });
      branchesCreated += 1;
    }

    const c = await prisma.businessCustomer.updateMany({
      where: { ownerId: owner.id, branchId: null },
      data: { branchId: branch.id }
    });
    const d = await prisma.businessDocument.updateMany({
      where: { ownerId: owner.id, branchId: null },
      data: { branchId: branch.id }
    });
    const k = await prisma.businessCatalogItem.updateMany({
      where: { ownerId: owner.id, branchId: null },
      data: { branchId: branch.id }
    });
    const t = await prisma.tradeCreditAgreement.updateMany({
      where: { supplierId: owner.id, branchId: null },
      data: { branchId: branch.id }
    });
    totals.customers += c.count;
    totals.documents += d.count;
    totals.catalog += k.count;
    totals.tradeCredit += t.count;
  }

  console.log(`Owners: ${owners.length}, primary branches created: ${branchesCreated}`);
  console.log("Rows attributed to Main Branch:", totals);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
