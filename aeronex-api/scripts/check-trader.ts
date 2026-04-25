import { prisma } from '../src/lib/prisma';
import bcrypt from 'bcryptjs';
async function main() {
  const u = await prisma.user.findUnique({ where: { email: 'trader@example.com' } });
  if (!u) { console.log('NOTFOUND'); return; }
  console.log(JSON.stringify({ email: u.email, realm: u.realm, hashPrefix: u.passwordHash.slice(0,10), mustChangePassword: u.mustChangePassword }, null, 2));
  for (const p of ['ChangeMe-Trader-99!','test123','ChangeMe-Trader-99']) {
    const ok = await bcrypt.compare(p, u.passwordHash);
    console.log(p, '=>', ok);
  }
  const latestEvents = await prisma.loginEvent.findMany({ where: { email: 'trader@example.com' }, orderBy: { createdAt: 'desc' }, take: 5 });
  console.log('---events---');
  console.log(JSON.stringify(latestEvents.map(e => ({ outcome: e.outcome, at: e.createdAt })), null, 2));
  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
