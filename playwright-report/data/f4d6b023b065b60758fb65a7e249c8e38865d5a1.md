# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: check-errors.spec.ts >> check for console errors
- Location: src/e2e/check-errors.spec.ts:3:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
TimeoutError: page.goto: Timeout 30000ms exceeded.
Call log:
  - navigating to "http://localhost:3000/", waiting until "domcontentloaded"

```

# Test source

```ts
  1  | import { test } from "@playwright/test";
  2  | 
  3  | test("check for console errors", async ({ page }) => {
  4  |   const errors: string[] = [];
  5  |   page.on('console', msg => {
  6  |     if (msg.type() === 'error') {
  7  |       errors.push(msg.text());
  8  |     }
  9  |   });
  10 |   page.on('pageerror', error => {
  11 |     errors.push(error.message);
  12 |   });
  13 |   
> 14 |   await page.goto("http://localhost:3000", { waitUntil: "domcontentloaded", timeout: 30000 });
     |              ^ TimeoutError: page.goto: Timeout 30000ms exceeded.
  15 |   
  16 |   // Wait for the page to be interactive
  17 |   await page.waitForSelector('[aria-label="Visualize code"]', { timeout: 10000 });
  18 |   
  19 |   // Try clicking the visualize button
  20 |   const visualizeBtn = page.locator('[aria-label="Visualize code"]').first();
  21 |   if (await visualizeBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
  22 |     await visualizeBtn.click();
  23 |     await page.waitForTimeout(2000);
  24 |   }
  25 |   
  26 |   console.log('Console errors:', errors);
  27 |   if (errors.length > 0) {
  28 |     throw new Error('Console errors found: ' + errors.join('; '));
  29 |   }
  30 | });
```