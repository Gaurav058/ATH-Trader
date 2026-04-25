// Normalize Account balances to zero-state and set a safe starting deposit for localhost/UAT launch
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  const accts = await prisma.account.findMany();
  for (const a of accts) {
    await prisma.account.update({
      where: { id: a.id },
      data: { balance: 0, equity: 0, freeMargin: 0, marginLevel: null },
    });
  }
  console.log(`Normalized ${accts.length} accounts to zero.`);
  console.log(accts.map(a => a.id));
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
