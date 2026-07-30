const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const n = await p.notification.findFirst({ where: { title: { contains: 'invitation' } }, orderBy: { createdAt: 'desc' }, select: { body: true } });
  const m = (n?.body || '').match(/https?:\/\/[^\s]+/);
  console.log('generated link: ' + (m ? m[0] : 'none found'));
  console.log(m && m[0].includes('192.168.100.4:3001') ? 'USES LAN IP:3001 ✓' : (m && m[0].includes('localhost:3000') ? 'STILL localhost:3000 ✗' : 'check manually'));
  await p.$disconnect();
})().catch(e=>{console.log('ERR '+e.message);process.exit(1)});
