# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: debug-ui.spec.ts >> Debug UI >> dump DOM
- Location: src/e2e/debug-ui.spec.ts:4:3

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
  3  | test.describe("Debug UI", () => {
  4  |   test("dump DOM", async ({ page }) => {
> 5  |     await page.goto("http://localhost:3000");
     |                ^ Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
  6  |     await page.waitForLoadState("networkidle");
  7  |     
  8  |     // Print all elements with aria-label
  9  |     const labels = await page.locator('[aria-label]').evaluateAll(els => 
  10 |       els.map(el => el.getAttribute('aria-label')).filter(Boolean)
  11 |     );
  12 |     console.log('aria-labels:', labels);
  13 |     
  14 |     // Print all tabs
  15 |     const tabs = await page.locator('[role="tab"]').evaluateAll(els =>
  16 |       els.map(el => el.textContent?.trim()).filter(Boolean)
  17 |     );
  18 |     console.log('tabs:', tabs);
  19 |     
  20 |     // Print all buttons
  21 |     const buttons = await page.locator('button').evaluateAll(els =>
  22 |       els.map(el => ({ text: el.textContent?.trim(), ariaLabel: el.getAttribute('aria-label') })).filter(b => b.text)
  23 |     );
  24 |     console.log('buttons:', buttons);
  25 |   });
  26 | });
```