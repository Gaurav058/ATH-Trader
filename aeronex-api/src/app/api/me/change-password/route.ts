import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hashPassword, verifyAndMaybeRehash } from "@/lib/password-hash";
import { NextResponse } from "next/server";

/**
 * POST /api/me/change-password
 *
 * Allows the authenticated user to change their own password.
 * Required fields: currentPassword, newPassword
 *
 * If the user has `mustChangePassword: true` (set after broker-initiated reset),
 * this endpoint clears the flag on success so the user is no longer redirected
 * to the change-password page on every login.
 *
 * Password requirements:
 *  - Minimum 8 characters
 *  - Cannot be the same as the current password
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: { currentPassword?: string; newPassword?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { currentPassword, newPassword } = body;

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: "Both currentPassword and newPassword are required." },
      { status: 400 }
    );
  }

  if (newPassword.length < 8) {
    return NextResponse.json(
      { error: "New password must be at least 8 characters." },
      { status: 400 }
    );
  }

  // Fetch user
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, passwordHash: true, realm: true, role: true, tenantId: true, mustChangePassword: true },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Verify current password
  const currentValid = (await verifyAndMaybeRehash(currentPassword, user.passwordHash)).ok;
  if (!currentValid) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
  }

  // Check new password is different
  const sameAsOld = (await verifyAndMaybeRehash(newPassword, user.passwordHash)).ok;
  if (sameAsOld) {
    return NextResponse.json(
      { error: "New password must be different from your current password." },
      { status: 400 }
    );
  }

  // Hash and update
  const newHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: newHash,
      mustChangePassword: false, // clear the forced-change flag
    },
  });

  // Audit
  await audit({
    actorUserId: user.id,
    actorLabel: user.email,
    role: user.role,
    action: "PASSWORD_CHANGED",
    targetType: "USER",
    targetId: user.id,
    tenantId: user.tenantId,
    severity: "INFO",
  });

  return NextResponse.json({
    success: true,
    message: "Password changed successfully.",
  });
}
