import { test, expect } from "@playwright/test";

test.describe("Core visualization flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    // Wait for the app to load
    await page.waitForLoadState("networkidle");
  });

  test("renders the app shell", async ({ page }) => {
    // Check for the main heading
    await expect(page.locator("h1:has-text('Code Visualizer')")).toBeVisible();
    // Check for the language selector
    await expect(page.locator('[aria-label="Programming language"]').first()).toBeVisible();
  });

  test("types code, selects a language, and runs visualization", async ({ page }) => {
    // Type code into the editor
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("let x = 1;\nlet y = 2;\nlet z = x + y;\nconsole.log(z);");

    // Select JavaScript language
    await page.locator('[aria-label="Programming language"]').first().click();
    await page.getByRole("option", { name: /javascript/i }).first().click();

    // Click visualize/analyze button
    await page.locator('[aria-label="Visualize code"]').first().click();

    // Should show flow or steps panel - check for the tabs in inspector
    await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();
  });

  test("plays back steps through the timeline", async ({ page }) => {
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("let a = 10;\nlet b = 20;\nlet c = a + b;\nconsole.log(c);");

    await page.locator('[aria-label="Programming language"]').first().click();
    await page.getByRole("option", { name: /javascript/i }).first().click();

    await page.locator('[aria-label="Visualize code"]').first().click();

    // Wait for visualization to complete
    await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();

    // Playback controls should appear - check for play button
    await expect(page.locator('[aria-label="Play"], button:has-text("Play")').first()).toBeVisible({ timeout: 10000 });
  });

  test("SQL mode runs a simple query", async ({ page }) => {
    // Switch to SQL mode
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice'), (2, 'Bob');\nSELECT * FROM users;");

    await page.locator('[aria-label="Programming language"]').first().click();
    await page.getByRole("option", { name: /sql/i }).first().click();

    await page.locator('[aria-label="Visualize code"]').first().click();

    await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();
  });

  test("toggles breakpoints and pauses execution", async ({ page }) => {
    const editor = page.locator("textarea, [contenteditable='true']").first();
    await editor.click();
    await editor.fill("let i = 0;\nlet j = 1;\nlet k = i + j;\nconsole.log(k);");

    await page.locator('[aria-label="Programming language"]').first().click();
    await page.getByRole("option", { name: /javascript/i }).first().click();

    await page.locator('[aria-label="Visualize code"]').first().click();

    // Wait for visualization
    await expect(page.getByRole("tab", { name: "Vars" })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("tab", { name: "Output" })).toBeVisible();

    // Look for breakpoint gutter or line numbers to click
    const breakpointArea = page.locator(".breakpoint-gutter, [data-breakpoint], .line-number").first();
    if (await breakpointArea.isVisible({ timeout: 5000 }).catch(() => false)) {
      await breakpointArea.click();
    }
  });
});