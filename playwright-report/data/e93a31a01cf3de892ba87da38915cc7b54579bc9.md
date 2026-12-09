# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: screenshot.spec.ts >> screenshot of UI
- Location: src/e2e/screenshot.spec.ts:3:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
Call log:
  - navigating to "http://localhost:3000/", waiting until "load"

```

# Test source

```ts
  1  | import { test } from "@playwright/test";
  2  | 
  3  | test("screenshot of UI", async ({ page }) => {
> 4  |   await page.goto("http://localhost:3000");
     |              ^ Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
  5  |   await page.waitForLoadState("networkidle");
  6  |   
  7  |   // Select Python to show runtime status
  8  |   await page.locator('[aria-label="Programming language"]').first().click();
  9  |   await page.getByRole("option", { name: /python/i }).first().click();
  10 |   await page.waitForTimeout(500);
  11 |   
  12 |   // Take screenshot
  13 |   await page.screenshot({ path: '/tmp/ui-screenshot.png', fullPage: true });
  14 |   console.log('Screenshot saved to /tmp/ui-screenshot.png');
  15 | });
```