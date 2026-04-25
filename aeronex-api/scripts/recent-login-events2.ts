import { PrismaClient } from "@prisma/client";

async function main() {
  const p = new PrismaClient();
  const events = await p.loginEvent.findMany({ orderBy: { createdAt: "desc" }, take: 40, select: { createdAt: true, email: true, realm: true, outcome: true, ip: true } });
  for (const e of events) console.log(e.createdAt.toISOString(), e.realm, e.email, e.outcome, e.ip);
  await p.$disconnect();
}
main();
