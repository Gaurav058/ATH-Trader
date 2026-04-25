import { test, expect } from "@playwright/test";

test.describe("smoke", () => {
  test("home or login route returns 200", async ({ request, baseURL }) => {
    const res = await request.get("/");
    // Some portals redirect / -> /login; both are acceptable.
    expect([200, 301, 302, 307, 308]).toContain(res.status());
  });

  test("login page is reachable", async ({ page }) => {
    const resp = await page.goto("/login", { waitUntil: "domcontentloaded" });
    expect(resp?.status()).toBeLessThan(400);
    await expect(page).toHaveTitle(/aeronex|ath/i);
  });

  test("404 page renders for unknown route", async ({ page }) => {
    const resp = await page.goto("/__definitely_not_a_real_route_xyz__", {
      waitUntil: "domcontentloaded",
    });
    expect(resp?.status()).toBe(404);
  });
});
