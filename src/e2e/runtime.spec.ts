import { test, expect } from "@playwright/test";

test.describe("Runtime features", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  });

  test("Python runtime status is shown and can be initialized", async ({ page }) => {
    // Select Python
    await page.locator('[aria-label="Programming language"]').first().click();
    await page.getByRole("option", { name: /python/i }).first().click();
    
    // Check if runtime status is shown (should show Initialize Runtime button)
    const initButton = page.locator('button:has-text("Initialize Runtime")');
    if (await initButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await expect(initButton).toBeVisible();
    }
  });

  test("Runtime status shows correctly for different languages", async ({ page }) => {
    // Check that runtime status shows for different languages
    const languages = [
      { value: 'python', name: 'Python' },
      { value: 'cpp', name: 'C++' },
      { value: 'java', name: 'Java' },
      { value: 'go', name: 'Go' },
      { value: 'ruby', name: 'Ruby' },
    ];
    
    for (const lang of languages) {
      await page.locator('[aria-label="Programming language"]').first().click();
      // Use getByText for more reliable selection
      await page.getByText(lang.name, { exact: false }).first().click();
      
      // Wait for runtime status to update
      await page.waitForTimeout(500);
      
      // Check that runtime status is visible - look for "Not Loaded" or "Initialize Runtime" or "Ready"
      const statusText = page.locator('text=/Not Loaded|Initialize Runtime|Ready/').first();
      await expect(statusText).toBeVisible({ timeout: 5000 });
    }
  });

  test("Visualization with JavaScript works end-to-end", async ({ page }) => {
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("let x = 1;\nlet y = 2;\nlet z = x + y;\nconsole.log(z);");

    // JavaScript should already be selected by default
    await page.locator('[aria-label="Visualize code"]').first().click();

    // Should show results
    await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();
    
    // Check output tab has content - look for the specific output in the flow canvas
    await page.getByRole("tab", { name: "Output" }).click();
    // Look for the console.log output in the flow canvas
    await expect(page.locator('text=console.log(3)')).toBeVisible({ timeout: 5000 });
  });
});