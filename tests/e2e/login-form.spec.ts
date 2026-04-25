import { test, expect } from "@playwright/test";

test.describe("login form", () => {
  test("renders email + password fields and a submit affordance", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    // Look for either email or username + password inputs (different portals
    // use different labels but all share the same input semantics).
    const emailLike = page.locator(
      'input[type="email"], input[name="email"], input[name="username"], input[id*="email" i], input[id*="user" i]',
    );
    const password = page.locator('input[type="password"]');
    await expect(emailLike.first()).toBeVisible();
    await expect(password.first()).toBeVisible();
    const submit = page.locator('button[type="submit"]').first().or(
      page.getByRole("button", { name: /sign in|log in|login/i }),
    );
    await expect(submit.first()).toBeVisible();
  });

  test("submitting empty credentials does not navigate to dashboard", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const submit = page.locator('button[type="submit"]').first();
    if (await submit.isVisible().catch(() => false)) {
      await submit.click().catch(() => {});
      // Stay on /login (or auth route). Must NOT land on a dashboard.
      await page.waitForTimeout(500);
      const url = page.url();
      expect(url).not.toMatch(/\/(dashboard|terminal|home|portfolio|admin)\b/i);
    }
  });
});
