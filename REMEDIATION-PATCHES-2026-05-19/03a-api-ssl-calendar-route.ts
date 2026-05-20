// Patch 03a — INFRA-P2-01 — New endpoint backing SSL Calendar
// Place at: aeronex-api/src/app/api/ssl-calendar/route.ts
//
// Derives a synthetic SSL calendar from the real DomainBinding table, which
// is the source of truth for which hostnames are actually attached to which
// tenant. We don't store cert expiry directly on DomainBinding (Let's Encrypt
// rotates every ~90 days and Vercel handles the rotation automatically), so
// we compute a sensible expiry from `verifiedAt + 90 days` for auto-managed
// certs. For manual certs, you can extend the schema later; this endpoint
// stays the same shape.
import { authorize, json, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

type CalendarCert = {
  host: string;
  issuer: string;
  tenantId: string | null;
  tenantName: string | null;
  env: "LIVE" | "STAGING" | "DEV";
  kind: "BROKER" | "CLIENT";
  status: "LIVE" | "PENDING_DNS" | "VERIFYING" | "FAILED";
  issued: string;
  expires: string;
  auto: boolean;
};

const LE_LIFETIME_DAYS = 90;

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const bindings = await prisma.domainBinding.findMany({
    include: { tenant: { select: { id: true, name: true, environment: true } } },
    orderBy: { verifiedAt: "asc" },
  });

  const now = Date.now();
  const certs: CalendarCert[] = bindings.map((b) => {
    const verifiedAt = b.verifiedAt ?? b.createdAt;
    const issuedMs = verifiedAt.getTime();
    const expiresMs = issuedMs + LE_LIFETIME_DAYS * 86_400_000;
    const env =
      b.tenant?.environment === "STAGE" ? "STAGING" :
      b.tenant?.environment === "DEV" ? "DEV" : "LIVE";
    return {
      host: b.host,
      // Vercel-issued Let's Encrypt by default. If you ever store the actual
      // issuer on DomainBinding, swap this with b.issuer.
      issuer: "Let's Encrypt (Vercel-managed)",
      tenantId: b.tenant?.id ?? null,
      tenantName: b.tenant?.name ?? null,
      env,
      kind: b.kind === "BROKER_PORTAL" ? "BROKER" : "CLIENT",
      status: b.status as CalendarCert["status"],
      issued: new Date(issuedMs).toISOString(),
      expires: new Date(expiresMs).toISOString(),
      auto: true,
    };
  });

  const summary = {
    total: certs.length,
    urgent: certs.filter((c) => (new Date(c.expires).getTime() - now) / 86_400_000 < 14).length,
    soon:   certs.filter((c) => {
      const d = (new Date(c.expires).getTime() - now) / 86_400_000;
      return d >= 14 && d < 45;
    }).length,
    ok:     certs.filter((c) => (new Date(c.expires).getTime() - now) / 86_400_000 >= 45).length,
    manual: certs.filter((c) => !c.auto).length,
  };

  return json({ certs, summary, asOf: new Date().toISOString() });
}
