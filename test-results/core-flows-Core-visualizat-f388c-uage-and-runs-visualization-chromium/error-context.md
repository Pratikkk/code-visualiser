# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: core-flows.spec.ts >> Core visualization flow >> types code, selects a language, and runs visualization
- Location: src/e2e/core-flows.spec.ts:17:3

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
  3  | test.describe("Core visualization flow", () => {
  4  |   test.beforeEach(async ({ page }) => {
> 5  |     await page.goto("/");
     |                ^ Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
  6  |     // Wait for the app to load
  7  |     await page.waitForLoadState("networkidle");
  8  |   });
  9  | 
  10 |   test("renders the app shell", async ({ page }) => {
  11 |     // Check for the main heading
  12 |     await expect(page.locator("h1:has-text('Code Visualizer')")).toBeVisible();
  13 |     // Check for the language selector
  14 |     await expect(page.locator('[aria-label="Programming language"]').first()).toBeVisible();
  15 |   });
  16 | 
  17 |   test("types code, selects a language, and runs visualization", async ({ page }) => {
  18 |     // Type code into the editor
  19 |     const editor = page.locator("textarea, [contenteditable='true']").first();
  20 |     await editor.click();
  21 |     await editor.fill("let x = 1;\nlet y = 2;\nlet z = x + y;\nconsole.log(z);");
  22 | 
  23 |     // Select JavaScript language
  24 |     await page.locator('[aria-label="Programming language"]').first().click();
  25 |     await page.getByRole("option", { name: /javascript/i }).first().click();
  26 | 
  27 |     // Click visualize/analyze button
  28 |     await page.locator('[aria-label="Visualize code"]').first().click();
  29 | 
  30 |     // Should show flow or steps panel - check for the tabs in inspector
  31 |     await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
  32 |     await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();
  33 |   });
  34 | 
  35 |   test("plays back steps through the timeline", async ({ page }) => {
  36 |     const editor = page.locator("textarea, [contenteditable='true']").first();
  37 |     await editor.click();
  38 |     await editor.fill("let a = 10;\nlet b = 20;\nlet c = a + b;\nconsole.log(c);");
  39 | 
  40 |     await page.locator('[aria-label="Programming language"]').first().click();
  41 |     await page.getByRole("option", { name: /javascript/i }).first().click();
  42 | 
  43 |     await page.locator('[aria-label="Visualize code"]').first().click();
  44 | 
  45 |     // Wait for visualization to complete
  46 |     await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
  47 |     await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();
  48 | 
  49 |     // Playback controls should appear - check for play button
  50 |     await expect(page.locator('[aria-label="Play"], button:has-text("Play")').first()).toBeVisible({ timeout: 10000 });
  51 |   });
  52 | 
  53 |   test("SQL mode runs a simple query", async ({ page }) => {
  54 |     // Switch to SQL mode
  55 |     const editor = page.locator("textarea, [contenteditable='true']").first();
  56 |     await editor.click();
  57 |     await editor.fill("CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice'), (2, 'Bob');\nSELECT * FROM users;");
  58 | 
  59 |     await page.locator('[aria-label="Programming language"]').first().click();
  60 |     await page.getByRole("option", { name: /sql/i }).first().click();
  61 | 
  62 |     await page.locator('[aria-label="Visualize code"]').first().click();
  63 | 
  64 |     await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
  65 |     await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();
  66 |   });
  67 | 
  68 |   test("toggles breakpoints and pauses execution", async ({ page }) => {
  69 |     const editor = page.locator("textarea, [contenteditable='true']").first();
  70 |     await editor.click();
  71 |     await editor.fill("let i = 0;\nlet j = 1;\nlet k = i + j;\nconsole.log(k);");
  72 | 
  73 |     await page.locator('[aria-label="Programming language"]').first().click();
  74 |     await page.getByRole("option", { name: /javascript/i }).first().click();
  75 | 
  76 |     await page.locator('[aria-label="Visualize code"]').first().click();
  77 | 
  78 |     // Wait for visualization
  79 |     await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
  80 |     await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();
  81 | 
  82 |     // Look for breakpoint gutter or line numbers to click
  83 |     const breakpointArea = page.locator(".breakpoint-gutter, [data-breakpoint], .line-number").first();
  84 |     if (await breakpointArea.isVisible({ timeout: 5000 }).catch(() => false)) {
  85 |       await breakpointArea.click();
  86 |     }
  87 |   });
  88 | });
```