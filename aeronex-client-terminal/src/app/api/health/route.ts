// Health probe for Vercel / uptime monitors / on-call status page.
// Intentionally has NO auth, NO DB, NO upstream calls — must stay <50ms p99
// and never trigger a 5xx because of an unrelated downstream outage.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    ok: true,
    service: "aeronex-client-terminal",
    ts: new Date().toISOString(),
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT ?? null,
    region: process.env.VERCEL_REGION ?? null,
  });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}
