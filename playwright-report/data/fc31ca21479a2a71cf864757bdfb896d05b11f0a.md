# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: runtime.spec.ts >> Runtime features >> Runtime status shows correctly for different languages
- Location: src/e2e/runtime.spec.ts:21:3

# Error details

```
Test timeout of 30000ms exceeded while running "beforeEach" hook.
```

```
Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
Call log:
  - navigating to "http://localhost:3000/", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test.describe("Runtime features", () => {
  4  |   test.beforeEach(async ({ page }) => {
> 5  |     await page.goto("/");
     |                ^ Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
  6  |     await page.waitForLoadState("networkidle");
  7  |   });
  8  | 
  9  |   test("Python runtime status is shown and can be initialized", async ({ page }) => {
  10 |     // Select Python
  11 |     await page.locator('[aria-label="Programming language"]').first().click();
  12 |     await page.getByRole("option", { name: /python/i }).first().click();
  13 |     
  14 |     // Check if runtime status is shown (should show Initialize Runtime button)
  15 |     const initButton = page.locator('button:has-text("Initialize Runtime")');
  16 |     if (await initButton.isVisible({ timeout: 5000 }).catch(() => false)) {
  17 |       await expect(initButton).toBeVisible();
  18 |     }
  19 |   });
  20 | 
  21 |   test("Runtime status shows correctly for different languages", async ({ page }) => {
  22 |     // Check that runtime status shows for different languages
  23 |     const languages = [
  24 |       { value: 'python', name: 'Python' },
  25 |       { value: 'cpp', name: 'C++' },
  26 |       { value: 'java', name: 'Java' },
  27 |       { value: 'go', name: 'Go' },
  28 |       { value: 'ruby', name: 'Ruby' },
  29 |     ];
  30 |     
  31 |     for (const lang of languages) {
  32 |       await page.locator('[aria-label="Programming language"]').first().click();
  33 |       // Use getByText for more reliable selection
  34 |       await page.getByText(lang.name, { exact: false }).first().click();
  35 |       
  36 |       // Wait for runtime status to update
  37 |       await page.waitForTimeout(500);
  38 |       
  39 |       // Check that runtime status is visible - look for "Not Loaded" or "Initialize Runtime" or "Ready"
  40 |       const statusText = page.locator('text=/Not Loaded|Initialize Runtime|Ready/').first();
  41 |       await expect(statusText).toBeVisible({ timeout: 5000 });
  42 |     }
  43 |   });
  44 | 
  45 |   test("Visualization with JavaScript works end-to-end", async ({ page }) => {
  46 |     const editor = page.locator("textarea, [contenteditable='true']").first();
  47 |     await editor.click();
  48 |     await editor.fill("let x = 1;\nlet y = 2;\nlet z = x + y;\nconsole.log(z);");
  49 | 
  50 |     // JavaScript should already be selected by default
  51 |     await page.locator('[aria-label="Visualize code"]').first().click();
  52 | 
  53 |     // Should show results
  54 |     await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
  55 |     await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();
  56 |     
  57 |     // Check output tab has content - look for the specific output in the flow canvas
  58 |     await page.getByRole("tab", { name: "Output" }).click();
  59 |     // Look for the console.log output in the flow canvas
  60 |     await expect(page.locator('text=console.log(3)')).toBeVisible({ timeout: 5000 });
  61 |   });
  62 | });
```