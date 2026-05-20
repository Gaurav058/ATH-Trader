/**
 * Vercel Domains API integration (R3)
 * ───────────────────────────────────
 * Thin wrapper around POST /v10/projects/{idOrName}/domains. Used by
 * /api/tenants/:id/domains/attach to bind a broker-supplied hostname to
 * the correct Vercel project (`aeronex-broker` for broker portal,
 * `aeronex-client` for client portal) and record the returned
 * verification challenge so the New Tenant dialog can show the broker
 * the exact DNS records to add.
 *
 * Env vars required:
 *   VERCEL_API_TOKEN          — token scoped to the team
 *   VERCEL_TEAM_ID            — optional; needed for team-scoped accounts
 *   VERCEL_BROKER_PROJECT     — project id or slug for the broker portal
 *   VERCEL_CLIENT_PROJECT     — project id or slug for the client portal
 *
 * The token is stored in Vercel env vars itself; this code never logs it.
 */

export type AttachDomainInput = {
  host: string;
  kind: "BROKER_PORTAL" | "CLIENT_PORTAL";
};

export type AttachDomainResult =
  | {
      ok: true;
      vercelProjectId: string;
      verification: Array<{ type: string; domain: string; value: string; reason?: string }>;
      raw: unknown;
    }
  | { ok: false; status?: number; error: string };

function projectIdFor(kind: AttachDomainInput["kind"]): string | undefined {
  return kind === "BROKER_PORTAL"
    ? process.env.VERCEL_BROKER_PROJECT
    : process.env.VERCEL_CLIENT_PROJECT;
}

export async function attachDomainToVercel(input: AttachDomainInput): Promise<AttachDomainResult> {
  const token = process.env.VERCEL_API_TOKEN;
  if (!token) return { ok: false, error: "VERCEL_API_TOKEN is not set" };

  const projectId = projectIdFor(input.kind);
  if (!projectId) return { ok: false, error: `Missing ${input.kind === "BROKER_PORTAL" ? "VERCEL_BROKER_PROJECT" : "VERCEL_CLIENT_PROJECT"} env var` };

  const team = process.env.VERCEL_TEAM_ID;
  const url = `https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/domains${team ? `?teamId=${encodeURIComponent(team)}` : ""}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: input.host }),
    });
  } catch (err) {
    return { ok: false, error: `Network error calling Vercel: ${(err as Error).message}` };
  }

  let body: unknown = null;
  try { body = await res.json(); } catch { /* leave null */ }

  if (!res.ok) {
    const errMsg =
      (body as { error?: { message?: string } } | null)?.error?.message
      ?? `Vercel API responded ${res.status}`;
    return { ok: false, status: res.status, error: errMsg };
  }

  // Vercel returns `verification: [{ type, domain, value, reason }]` when
  // the domain isn't auto-verifiable (typical for custom apex/cname domains).
  // When it IS auto-verifiable, the field may be missing or empty — we treat
  // that as "no DNS changes needed" downstream.
  const verification = ((body as { verification?: unknown })?.verification ?? []) as AttachDomainResult extends { verification: infer V } ? V : never;
  return {
    ok: true,
    vercelProjectId: projectId,
    verification: Array.isArray(verification) ? verification : [],
    raw: body,
  };
}

/**
 * Verify a previously-attached domain. Vercel will re-check DNS and tell us
 * whether the verification is complete.
 *   GET /v9/projects/{idOrName}/domains/{domain}/verify
 */
export async function verifyDomainWithVercel(input: AttachDomainInput): Promise<AttachDomainResult> {
  const token = process.env.VERCEL_API_TOKEN;
  if (!token) return { ok: false, error: "VERCEL_API_TOKEN is not set" };

  const projectId = projectIdFor(input.kind);
  if (!projectId) return { ok: false, error: "Missing project id env var for this kind" };

  const team = process.env.VERCEL_TEAM_ID;
  const url = `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(input.host)}/verify${team ? `?teamId=${encodeURIComponent(team)}` : ""}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` },
    });
  } catch (err) {
    return { ok: false, error: `Network error calling Vercel verify: ${(err as Error).message}` };
  }

  let body: unknown = null;
  try { body = await res.json(); } catch { /* noop */ }

  if (!res.ok) {
    const errMsg = (body as { error?: { message?: string } } | null)?.error?.message ?? `Vercel API responded ${res.status}`;
    return { ok: false, status: res.status, error: errMsg };
  }
  const verification = ((body as { verification?: unknown })?.verification ?? []) as AttachDomainResult extends { verification: infer V } ? V : never;
  return { ok: true, vercelProjectId: projectId, verification: Array.isArray(verification) ? verification : [], raw: body };
}
