const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const a = await p.p2PAgreement.findFirst({ orderBy: { createdAt: 'desc' }, select: { id: true, agreementType: true, status: true } });
  console.log(a ? a.id + ' | ' + a.agreementType + ' | ' + a.status : 'NONE');
  await p.$disconnect();
})();
