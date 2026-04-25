// Launch-grade: clear synthetic provider telemetry so dashboards don't show fake "99.98% uptime"
// for providers that haven't actually been connected. Leave FP-TD1 (Twelve Data) intact since
// it's the bound production provider and is truthfully zero.
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

(async () => {
  const r = await prisma.feedProvider.updateMany({
    where: { providerKey: "internal-simulated" },
    data: {
      latencyMs: 0,
      uptimePct: "0" as any,
      tickDelayMs: 0,
      symbols: 0,
      state: "UNKNOWN" as any,
      qualityScore: 0,
      mode: "STANDBY" as any,
      lastConnectionTestAt: null,
      lastConnectionTestStatus: null,
      lastConnectionTestDetail: null,
    },
  });
  console.log(`Normalized ${r.count} synthetic-provider rows to honest zero-state.`);
  await prisma.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
