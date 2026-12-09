import { test } from "@playwright/test";

test("debug layout", async ({ page }) => {
  await page.goto("http://localhost:3000");
  await page.waitForLoadState("networkidle");
  
  // Check main layout structure
  const main = await page.locator('main').first();
  const mainStyles = await main.evaluate(el => ({
    display: window.getComputedStyle(el).display,
    flexDirection: window.getComputedStyle(el).flexDirection,
    height: window.getComputedStyle(el).height,
  }));
  console.log('main styles:', mainStyles);
  
  // Check the grid container (first child of main)
  const gridContainer = main.locator('> div').first();
  const gridStyles = await gridContainer.evaluate(el => ({
    display: window.getComputedStyle(el).display,
    gridTemplateColumns: window.getComputedStyle(el).gridTemplateColumns,
    height: window.getComputedStyle(el).height,
    gridTemplateRows: window.getComputedStyle(el).gridTemplateRows,
  }));
  console.log('grid container styles:', gridStyles);
  
  // Check grid children
  const gridChildren = await gridContainer.locator('> *').count();
  console.log('direct children of grid:', gridChildren);
  
  // Check for CodePanel
  const codePanel = await page.locator('text="Your code"').first().locator('..').locator('..');
  const codePanelStyles = await codePanel.first().evaluate(el => ({
    width: window.getComputedStyle(el).width,
    flex: window.getComputedStyle(el).flex,
    minWidth: window.getComputedStyle(el).minWidth,
    height: window.getComputedStyle(el).height,
    flexGrow: window.getComputedStyle(el).flexGrow,
    flexShrink: window.getComputedStyle(el).flexShrink,
    flexBasis: window.getComputedStyle(el).flexBasis,
  }));
  console.log('code panel styles:', codePanelStyles);
  
  // Check for FlowPanel
  const flowPanel = await page.locator('text="Nothing on the canvas yet"').first().locator('..').locator('..');
  const flowPanelStyles = await flowPanel.first().evaluate(el => ({
    width: window.getComputedStyle(el).width,
    flex: window.getComputedStyle(el).flex,
    minWidth: window.getComputedStyle(el).minWidth,
    height: window.getComputedStyle(el).height,
  }));
  console.log('flow panel styles:', flowPanelStyles);
  
  // Check for InspectorPanel
  const inspectorPanel = await page.locator('text="Vars"').first().locator('..').locator('..').locator('..');
  const inspectorStyles = await inspectorPanel.first().evaluate(el => ({
    width: window.getComputedStyle(el).width,
    flex: window.getComputedStyle(el).flex,
    minWidth: window.getComputedStyle(el).minWidth,
    height: window.getComputedStyle(el).height,
  }));
  console.log('inspector panel styles:', inspectorStyles);
});