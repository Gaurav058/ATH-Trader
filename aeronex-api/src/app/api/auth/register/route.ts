import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password-hash";
import { z } from "zod";

const RegisterBody = z.object({
  firstName: z.string().min(1).max(100),
  lastName:  z.string().min(1).max(100),
  email:     z.string().email().max(200),
  country:   z.string().min(2).max(60),
  phone:     z.string().max(30).optional(),
  // OWASP min for self-service flows. Other internal flows enforce the
  // same floor; rest of the codebase uses .min(8).
  password:  z.string().min(8).max(128),
  agreeTerms: z.literal(true, { errorMap: () => ({ message: "You must agree to the terms" }) }),
});

/**
 * Strip a leading "www." and a port suffix. Returns lowercased hostname.
 * We never trust client-supplied hostnames — only `req.headers.host` from
 * Next.js, which is set by the platform's edge router based on the SNI/Host
 * the client connected with.
 */
function normalizeHost(raw: string | null): string | null {
  if (!raw) return null;
  const host = raw.split(":")[0].trim().toLowerCase();
  if (!host) return null;
  return host.startsWith("www.") ? host.slice(4) : host;
}

/**
 * POST /api/auth/register
 *
 * End-client self-registration. Disabled by default in production.
 *
 * To enable, set `ALLOW_PUBLIC_REGISTRATION=1` in the API environment.
 *
 * Tenant scoping: we resolve the broker tenant from the request's Host
 * header (matched against `Tenant.primaryDomain`) so that a trader who
 * lands on `trade.halcyonfx.com` gets attached to that broker, not to
 * "whichever LIVE tenant was created first." If no tenant matches the
 * host, registration is refused.
 *
 * For broker-driven onboarding (recommended), use `POST /api/clients`
 * instead — that route is authenticated, tenant-scoped from the session,
 * and audit-logged automatically.
 */
export async function POST(req: Request) {
  // ── Hard env gate — closed by default ──────────────────────────
  if (process.env.ALLOW_PUBLIC_REGISTRATION !== "1") {
    return Response.json({ error: "Public registration is disabled" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = RegisterBody.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const { firstName, lastName, email, country, password } = parsed.data;
  const fullName = `${firstName} ${lastName}`;

  // ── Tenant-from-host resolution ────────────────────────────────
  // We require a domain match so this endpoint can never silently
  // attach a trader to the "wrong" broker.
  const host = normalizeHost(req.headers.get("host"));
  if (!host) {
    return Response.json({ error: "Cannot resolve broker from request host" }, { status: 400 });
  }
  const tenant = await prisma.tenant.findFirst({
    where: { primaryDomain: host, lifecycle: "LIVE" },
    select: { id: true, name: true },
  });
  if (!tenant) {
    return Response.json(
      { error: `No active broker is bound to domain ${host}` },
      { status: 404 },
    );
  }

  // ── Uniqueness ─────────────────────────────────────────────────
  // R2: an email can exist as a CLIENT at multiple brokers and as a BROKER/INFRAOS
  // user elsewhere. We only reject if a CLIENT for THIS tenant already owns it.
  const existing = await prisma.user.findUnique({
    where: { realm_tenantId_email: { realm: "CLIENT", tenantId: tenant.id, email } },
    select: { id: true },
  });
  if (existing) {
    return Response.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);

  // Create User + Client atomically. CL-XXXX is scoped per tenant by the
  // schema's @@unique([tenantId, code]) constraint.
  const result = await prisma.$transaction(async (tx) => {
    const lastClient = await tx.client.findFirst({
      where: { tenantId: tenant.id },
      orderBy: { code: "desc" },
      select: { code: true },
    });
    const nextNum = lastClient ? parseInt(lastClient.code.replace("CL-", ""), 10) + 1 : 1;
    const clientCode = `CL-${String(nextNum).padStart(4, "0")}`;

    const client = await tx.client.create({
      data: {
        tenantId: tenant.id,
        code: clientCode,
        name: fullName,
        email,
        country,
        kyc: "NONE",
        status: "ACTIVE",
      },
    });

    const user = await tx.user.create({
      data: {
        email,
        name: fullName,
        passwordHash,
        realm: "CLIENT",
        role: "TRADER",
        tenantId: tenant.id,
        termsAcceptedAt: new Date(),
      },
    });

    return { clientId: client.id, userId: user.id, clientCode };
  });

  await audit({
    actorUserId: result.userId,
    actorLabel: "Self (public register)",
    role: "TRADER",
    action: `Client self-registered: ${result.clientCode} (${email})`,
    targetType: "CLIENT",
    targetId: result.clientId,
    tenantId: tenant.id,
    severity: "INFO",
    payload: { email, host, country },
  });

  return Response.json(
    {
      message: "Registration successful",
      clientId: result.clientId,
      clientCode: result.clientCode,
    },
    { status: 201 },
  );
}
