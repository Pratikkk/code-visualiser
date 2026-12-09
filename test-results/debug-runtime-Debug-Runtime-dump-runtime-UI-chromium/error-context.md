# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: debug-runtime.spec.ts >> Debug Runtime >> dump runtime UI
- Location: src/e2e/debug-runtime.spec.ts:4:3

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
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test.describe("Debug Runtime", () => {
  4  |   test("dump runtime UI", async ({ page }) => {
> 5  |     await page.goto("http://localhost:3000");
     |                ^ Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
  6  |     await page.waitForLoadState("networkidle");
  7  |     
  8  |     // Select Python
  9  |     await page.locator('[aria-label="Programming language"]').first().click();
  10 |     await page.getByRole("option", { name: /python/i }).first().click();
  11 |     
  12 |     // Wait for runtime status to update
  13 |     await page.waitForTimeout(1000);
  14 |     
  15 |     // Print all text in cards
  16 |     const cards = await page.locator('.card').evaluateAll(els =>
  17 |       els.map(el => el.textContent?.trim().slice(0, 200)).filter(Boolean)
  18 |     );
  19 |     console.log('cards:', cards);
  20 |     
  21 |     // Print all text containing "Runtime" or "Status"
  22 |     const runtimeText = await page.locator('*:has-text("Runtime"), *:has-text("Status"), *:has-text("Initialize")').evaluateAll(els =>
  23 |       els.map(el => el.textContent?.trim()).filter(Boolean)
  24 |     );
  25 |     console.log('runtime text:', runtimeText);
  26 |   });
  27 | });
```