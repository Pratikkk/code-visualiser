import { test, expect } from "@playwright/test";

test.describe("Debug UI", () => {
  test("dump DOM", async ({ page }) => {
    await page.goto("http://localhost:3000");
    await page.waitForLoadState("networkidle");
    
    // Print all elements with aria-label
    const labels = await page.locator('[aria-label]').evaluateAll(els => 
      els.map(el => el.getAttribute('aria-label')).filter(Boolean)
    );
    console.log('aria-labels:', labels);
    
    // Print all tabs
    const tabs = await page.locator('[role="tab"]').evaluateAll(els =>
      els.map(el => el.textContent?.trim()).filter(Boolean)
    );
    console.log('tabs:', tabs);
    
    // Print all buttons
    const buttons = await page.locator('button').evaluateAll(els =>
      els.map(el => ({ text: el.textContent?.trim(), ariaLabel: el.getAttribute('aria-label') })).filter(b => b.text)
    );
    console.log('buttons:', buttons);
  });
});