import { test, expect } from "@playwright/test";

test.describe("Debug Runtime", () => {
  test("dump runtime UI", async ({ page }) => {
    await page.goto("http://localhost:3000");
    await page.waitForLoadState("networkidle");
    
    // Select Python
    await page.locator('[aria-label="Programming language"]').first().click();
    await page.getByRole("option", { name: /python/i }).first().click();
    
    // Wait for runtime status to update
    await page.waitForTimeout(1000);
    
    // Print all text in cards
    const cards = await page.locator('.card').evaluateAll(els =>
      els.map(el => el.textContent?.trim().slice(0, 200)).filter(Boolean)
    );
    console.log('cards:', cards);
    
    // Print all text containing "Runtime" or "Status"
    const runtimeText = await page.locator('*:has-text("Runtime"), *:has-text("Status"), *:has-text("Initialize")').evaluateAll(els =>
      els.map(el => el.textContent?.trim()).filter(Boolean)
    );
    console.log('runtime text:', runtimeText);
  });
});