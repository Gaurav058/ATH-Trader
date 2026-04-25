import { test, expect } from "@playwright/test";

test.describe("security headers", () => {
  test("/login response carries the v1.0.0-gtm security headers", async ({ request }) => {
    const res = await request.get("/login");
    expect(res.status()).toBeLessThan(400);
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toMatch(/deny|sameorigin/i);
    expect(h["referrer-policy"]).toBeTruthy();
    // CSP must exist (Report-Only is acceptable in dev).
    expect(h["content-security-policy"] ?? h["content-security-policy-report-only"]).toBeTruthy();
  });
});
