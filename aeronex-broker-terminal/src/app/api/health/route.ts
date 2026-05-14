// Health probe for Vercel / uptime monitors / on-call status page.
// Intentionally has NO auth, NO DB, NO upstream calls — must stay <50ms p99
// and never trigger a 5xx because of an unrelated downstream outage.
//
// If you ever want to add an upstream check ("is aeronex-api reachable from
// here?"), add a separate /api/health/upstream route — keep this one minimal.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    ok: true,
    service: "aeronex-broker-terminal",
    ts: new Date().toISOString(),
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT ?? null,
    region: process.env.VERCEL_REGION ?? null,
  });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}
