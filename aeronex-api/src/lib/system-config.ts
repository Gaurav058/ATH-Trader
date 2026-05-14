import { prisma } from "@/lib/prisma";

/**
 * Typed accessors for SystemConfig entries used as runtime master switches.
 *
 * Resolution order:
 *   1. tenant-scoped row (tenantId provided + matching row exists)
 *   2. global row (tenantId IS NULL)
 *   3. fallback default
 *
 * On any DB error (e.g. table missing during early-boot) returns the default
 * silently — these are fail-closed by virtue of the default the caller passes.
 */
export async function getSystemConfigBool(
  key: string,
  fallback: boolean,
  tenantId: string | null = null,
): Promise<boolean> {
  try {
    if (tenantId) {
      const tenantRow = await prisma.systemConfig.findFirst({
        where: { key, tenantId },
        select: { value: true },
      });
      if (tenantRow) return parseBool(tenantRow.value, fallback);
    }
    const globalRow = await prisma.systemConfig.findFirst({
      where: { key, tenantId: null },
      select: { value: true },
    });
    if (globalRow) return parseBool(globalRow.value, fallback);
    return fallback;
  } catch {
    return fallback;
  }
}

export async function getSystemConfigString(
  key: string,
  fallback: string,
  tenantId: string | null = null,
): Promise<string> {
  try {
    if (tenantId) {
      const tenantRow = await prisma.systemConfig.findFirst({
        where: { key, tenantId },
        select: { value: true },
      });
      if (tenantRow) return tenantRow.value;
    }
    const globalRow = await prisma.systemConfig.findFirst({
      where: { key, tenantId: null },
      select: { value: true },
    });
    return globalRow?.value ?? fallback;
  } catch {
    return fallback;
  }
}

function parseBool(raw: string, fallback: boolean): boolean {
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes" || normalized === "on") return true;
  if (normalized === "false" || normalized === "0" || normalized === "no" || normalized === "off") return false;
  return fallback;
}
