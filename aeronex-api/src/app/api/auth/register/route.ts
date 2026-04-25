import { prisma } from "@/lib/prisma";
import { z } from "zod";
import bcrypt from "bcryptjs";

const RegisterBody = z.object({
  firstName: z.string().min(1).max(100),
  lastName:  z.string().min(1).max(100),
  email:     z.string().email().max(200),
  country:   z.string().min(2).max(60),
  phone:     z.string().max(30).optional(),
  password:  z.string().min(6).max(128),
  agreeTerms: z.literal(true, { errorMap: () => ({ message: "You must agree to the terms" }) }),
});

/**
 * POST /api/auth/register
 * Public endpoint — creates a Client + User under the demo tenant.
 * In production this would be scoped to a specific broker tenant via domain lookup.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const parsed = RegisterBody.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const { firstName, lastName, email, country, phone, password } = parsed.data;
  const fullName = `${firstName} ${lastName}`;

  // Check if email already exists
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return Response.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  // In demo mode, use the first available tenant. In production, resolve via domain.
  const tenant = await prisma.tenant.findFirst({
    where: { lifecycle: "LIVE" },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  if (!tenant) {
    return Response.json({ error: "No active broker tenant found" }, { status: 503 });
  }

  // Generate client code — next sequential within tenant
  const lastClient = await prisma.client.findFirst({
    where: { tenantId: tenant.id },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const nextNum = lastClient ? parseInt(lastClient.code.replace("CL-", ""), 10) + 1 : 1;
  const clientCode = `CL-${String(nextNum).padStart(4, "0")}`;

  const passwordHash = await bcrypt.hash(password, 10);

  // Create User + Client in a transaction
  const result = await prisma.$transaction(async (tx) => {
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

  return Response.json(
    {
      message: "Registration successful",
      clientId: result.clientId,
      clientCode: result.clientCode,
    },
    { status: 201 },
  );
}
