import { test } from "@playwright/test";

test("screenshot of UI", async ({ page }) => {
  await page.goto("http://localhost:3000");
  await page.waitForLoadState("networkidle");
  
  // Select Python to show runtime status
  await page.locator('[aria-label="Programming language"]').first().click();
  await page.getByRole("option", { name: /python/i }).first().click();
  await page.waitForTimeout(500);
  
  // Take screenshot
  await page.screenshot({ path: '/tmp/ui-screenshot.png', fullPage: true });
  console.log('Screenshot saved to /tmp/ui-screenshot.png');
});