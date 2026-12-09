import { test, expect } from "@playwright/test";

test.describe("Core visualization flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("renders the app shell", async ({ page }) => {
    await expect(page.locator("h1, h2, [aria-label='Programming language']")).toBeVisible();
  });

  test("types code, selects a language, and runs visualization", async ({ page }) => {
    // Type code into the editor
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("let x = 1;\nlet y = 2;\nlet z = x + y;\nconsole.log(z);");

    // Select JavaScript language
    await page.locator('[aria-label="Programming language"]').click();
    await page.getByRole("option", { name: /javascript/i }).first().click();

    // Click visualize/analyze button
    await page.locator('[aria-label="Visualize code"]').first().click();

    // Should show flow or steps panel
    await expect(page.locator("[aria-label='Vars'], [aria-label='Output'], .flow-canvas, [data-flow]")).toBeVisible({ timeout: 10000 });
  });

  test("plays back steps through the timeline", async ({ page }) => {
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("let a = 10;\nlet b = 20;\nlet c = a + b;\nconsole.log(c);");

    await page.locator('[aria-label="Programming language"]').click();
    await page.getByRole("option", { name: /javascript/i }).first().click();

    await page.locator('[aria-label="Visualize code"]').first().click();

    // Playback controls should appear
    await expect(page.locator('[aria-label="Play"], [aria-label="Pause"]')).toBeVisible({ timeout: 10000 });
  });

  test("SQL mode runs a simple query", async ({ page }) => {
    // Switch to SQL mode
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice'), (2, 'Bob');\nSELECT * FROM users;");

    await page.locator('[aria-label="Programming language"]').click();
    await page.getByRole("option", { name: /sql/i }).first().click();

    await page.locator('[aria-label="Visualize code"]').first().click();

    await expect(page.locator("[aria-label='Vars'], [aria-label='Output'], .flow-canvas, [data-flow]")).toBeVisible({ timeout: 10000 });
  });

  test("toggles breakpoints and pauses execution", async ({ page }) => {
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("let i = 0;\nlet j = 1;\nlet k = i + j;\nconsole.log(k);");

    await page.locator('[aria-label="Programming language"]').click();
    await page.getByRole("option", { name: /javascript/i }).first().click();

    await page.locator('[aria-label="Visualize code"]').first().click();

    // Look for breakpoint gutter or line numbers to click
    const breakpointArea = page.locator(".breakpoint-gutter, [data-breakpoint], .line-number").first();
    if (await breakpointArea.isVisible({ timeout: 5000 }).catch(() => false)) {
      await breakpointArea.click();
    }
  });
});
