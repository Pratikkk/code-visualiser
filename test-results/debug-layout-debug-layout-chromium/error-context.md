# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: debug-layout.spec.ts >> debug layout
- Location: src/e2e/debug-layout.spec.ts:3:1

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
  3  | test("debug layout", async ({ page }) => {
> 4  |   await page.goto("http://localhost:3000");
     |              ^ Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
  5  |   await page.waitForLoadState("networkidle");
  6  |   
  7  |   // Check main layout structure
  8  |   const main = await page.locator('main').first();
  9  |   const mainStyles = await main.evaluate(el => ({
  10 |     display: window.getComputedStyle(el).display,
  11 |     flexDirection: window.getComputedStyle(el).flexDirection,
  12 |     height: window.getComputedStyle(el).height,
  13 |   }));
  14 |   console.log('main styles:', mainStyles);
  15 |   
  16 |   // Check the grid container (first child of main)
  17 |   const gridContainer = main.locator('> div').first();
  18 |   const gridStyles = await gridContainer.evaluate(el => ({
  19 |     display: window.getComputedStyle(el).display,
  20 |     gridTemplateColumns: window.getComputedStyle(el).gridTemplateColumns,
  21 |     height: window.getComputedStyle(el).height,
  22 |     gridTemplateRows: window.getComputedStyle(el).gridTemplateRows,
  23 |   }));
  24 |   console.log('grid container styles:', gridStyles);
  25 |   
  26 |   // Check grid children
  27 |   const gridChildren = await gridContainer.locator('> *').count();
  28 |   console.log('direct children of grid:', gridChildren);
  29 |   
  30 |   // Check for CodePanel
  31 |   const codePanel = await page.locator('text="Your code"').first().locator('..').locator('..');
  32 |   const codePanelStyles = await codePanel.first().evaluate(el => ({
  33 |     width: window.getComputedStyle(el).width,
  34 |     flex: window.getComputedStyle(el).flex,
  35 |     minWidth: window.getComputedStyle(el).minWidth,
  36 |     height: window.getComputedStyle(el).height,
  37 |     flexGrow: window.getComputedStyle(el).flexGrow,
  38 |     flexShrink: window.getComputedStyle(el).flexShrink,
  39 |     flexBasis: window.getComputedStyle(el).flexBasis,
  40 |   }));
  41 |   console.log('code panel styles:', codePanelStyles);
  42 |   
  43 |   // Check for FlowPanel
  44 |   const flowPanel = await page.locator('text="Nothing on the canvas yet"').first().locator('..').locator('..');
  45 |   const flowPanelStyles = await flowPanel.first().evaluate(el => ({
  46 |     width: window.getComputedStyle(el).width,
  47 |     flex: window.getComputedStyle(el).flex,
  48 |     minWidth: window.getComputedStyle(el).minWidth,
  49 |     height: window.getComputedStyle(el).height,
  50 |   }));
  51 |   console.log('flow panel styles:', flowPanelStyles);
  52 |   
  53 |   // Check for InspectorPanel
  54 |   const inspectorPanel = await page.locator('text="Vars"').first().locator('..').locator('..').locator('..');
  55 |   const inspectorStyles = await inspectorPanel.first().evaluate(el => ({
  56 |     width: window.getComputedStyle(el).width,
  57 |     flex: window.getComputedStyle(el).flex,
  58 |     minWidth: window.getComputedStyle(el).minWidth,
  59 |     height: window.getComputedStyle(el).height,
  60 |   }));
  61 |   console.log('inspector panel styles:', inspectorStyles);
  62 | });
```