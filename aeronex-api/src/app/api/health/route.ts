import { json } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return json({ ok: true, ts: new Date().toISOString() });
  } catch {
    return json({ ok: false, ts: new Date().toISOString() }, { status: 503 });
  }
}
