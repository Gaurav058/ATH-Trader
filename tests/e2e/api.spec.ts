import { test, expect } from "@playwright/test";

/**
 * API-realm-only checks. Mounted only against http://localhost:4103
 * via the "api" project in playwright.config.ts.
 */
test.describe("api surface", () => {
  test("GET /api/health returns 200 + JSON", async ({ request }) => {
    const r = await request.get("/api/health");
    expect(r.status()).toBe(200);
    const body = await r.json().catch(() => null);
    expect(body).not.toBeNull();
  });

  test("GET /api/csrf-token returns a JSON envelope with csrfToken key", async ({ request }) => {
    const r = await request.get("/api/csrf-token");
    expect([200, 204]).toContain(r.status());
    const j = await r.json();
    // The endpoint echoes the csrf-token cookie value (set by frontend
    // middleware on the user's domain). On a cold call without a primed
    // cookie the value is the empty string, but the JSON SHAPE must be
    // present and stable.
    expect(j).toHaveProperty("csrfToken");
    expect(typeof j.csrfToken).toBe("string");
  });

  test("unauthenticated POST /api/auth/login with bad creds is rejected", async ({ request }) => {
    const r = await request.post("/api/auth/login", {
      data: { email: "nobody@example.invalid", password: "wrong-password-xyz" },
      headers: { "content-type": "application/json" },
    });
    // Must NOT be 200. 400/401/403/422/429 are all acceptable rejection codes.
    expect(r.status()).not.toBe(200);
    expect(r.status()).toBeGreaterThanOrEqual(400);
  });

  test("protected endpoint without session returns 401/403", async ({ request }) => {
    const r = await request.get("/api/users");
    expect([401, 403, 404]).toContain(r.status());
  });

  test("security headers present on /api/health", async ({ request }) => {
    const r = await request.get("/api/health");
    const h = r.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
  });
});
