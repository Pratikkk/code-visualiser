import { test } from "@playwright/test";

test("check for console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  page.on('pageerror', error => {
    errors.push(error.message);
  });
  
  await page.goto("http://localhost:3000", { waitUntil: "domcontentloaded", timeout: 30000 });
  
  // Wait for the page to be interactive
  await page.waitForSelector('[aria-label="Visualize code"]', { timeout: 10000 });
  
  // Try clicking the visualize button
  const visualizeBtn = page.locator('[aria-label="Visualize code"]').first();
  if (await visualizeBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
    await visualizeBtn.click();
    await page.waitForTimeout(2000);
  }
  
  console.log('Console errors:', errors);
  if (errors.length > 0) {
    throw new Error('Console errors found: ' + errors.join('; '));
  }
});