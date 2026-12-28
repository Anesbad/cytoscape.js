import { test, expect } from '@playwright/test';

test('recovers missing self-loops and parallel edges in a real canvas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('http://127.0.0.1:3333/playwright-page/index.html');
  await page.evaluate(() => {
    const cy = window.cy;
    cy.elements().remove();
    cy.style([
      { selector: 'node', style: { width: 'data(w)', height: 'data(h)', shape: 'rectangle' } },
      { selector: 'edge', style: { 'curve-style': 'bezier', width: 4, 'target-arrow-shape': 'triangle' } }
    ]).update();
    cy.add([
      { data: { id: 'wide', w: 220, h: 60 }, position: { x: 300, y: 300 } },
      { data: { id: 'a', w: 65, h: 65 }, position: { x: 600, y: 300 } },
      { data: { id: 'b', w: 65, h: 65 }, position: { x: 630, y: 300 } },
      { data: { id: 'loop', source: 'wide', target: 'wide' } },
      { data: { id: 'ab1', source: 'a', target: 'b' } },
      { data: { id: 'ab2', source: 'a', target: 'b' } },
      { data: { id: 'ba', source: 'b', target: 'a' } }
    ]);
    cy.fit(cy.elements(), 80);
  });

  const countDrawable = () => page.evaluate(() => window.cy.edges().filter(e => {
    const rs = e._private.rscratch;
    return !rs.badLine && rs.allpts?.length >= 4 && rs.allpts.every(Number.isFinite);
  }).length);

  await expect.poll(countDrawable).toBe(4);

  // Click the loop on its actual curved path (model-to-rendered coordinates).
  const click = await page.evaluate(() => {
    const cy = window.cy;
    const { midX, midY } = cy.$id('loop')._private.rscratch;
    const rect = cy.container().getBoundingClientRect();
    return { x: rect.left + midX * cy.zoom() + cy.pan().x,
      y: rect.top + midY * cy.zoom() + cy.pan().y };
  });
  await page.mouse.click(click.x, click.y);
  await expect.poll(() => page.evaluate(() => window.cy.$id('loop').selected())).toBe(true);

  // Force recovery again after moving the overlapping nodes apart and together.
  await page.evaluate(() => { window.cy.$id('b').position({ x: 800, y: 300 }); });
  await expect.poll(countDrawable).toBe(4);
  await page.evaluate(() => { window.cy.$id('b').position({ x: 630, y: 300 }); });
  await expect.poll(countDrawable).toBe(4);
});
