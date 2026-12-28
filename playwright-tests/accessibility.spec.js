import { test, expect } from '@playwright/test';

const HIGHLIGHT = '[data-id="accessibility-highlight"]';
const LIVE = '[aria-live="polite"]';

test.describe('Accessibility', () => {

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('http://127.0.0.1:3333/playwright-page/index.html');
  });

  // a - b - c in a row, with d below b, and buttons before and after the graph
  const init = async (page, { attributes = {}, ...options } = {}) => {
    await page.evaluate(({ attributes, options }) => {
      window.cy.destroy();

      const container = document.getElementById('cytoscape');
      const addButton = (id, where) => {
        const button = document.createElement('button');
        button.id = id;
        button.textContent = id;
        container.insertAdjacentElement(where, button);
      };

      addButton('before', 'beforebegin');
      addButton('after', 'afterend');

      Object.keys(attributes).forEach(name => container.setAttribute(name, attributes[name]));

      window.cy = cytoscape({
        container,
        accessibility: true,
        layout: { name: 'preset', fit: false },
        style: [{ selector: 'node[name]', style: { label: 'data(name)' } }],
        elements: [
          { data: { id: 'a', name: 'A' }, position: { x: 200, y: 200 } },
          { data: { id: 'b', name: 'B' }, position: { x: 400, y: 200 } },
          { data: { id: 'c' }, position: { x: 600, y: 200 } },
          { data: { id: 'd', name: 'D' }, position: { x: 400, y: 400 } },
          { data: { id: 'ab', source: 'a', target: 'b' } },
          { data: { id: 'bc', source: 'b', target: 'c' } },
          { data: { id: 'bd', source: 'b', target: 'd' } }
        ],
        ...options
      });
    }, { attributes, options });
  };

  const focusGraph = page => page.locator('#cytoscape').focus();

  const press = async (page, ...keys) => {
    for( const key of keys ){ await page.keyboard.press(key); }
  };

  // the highlight should be centred on the node
  const expectHighlighted = async (page, id) => {
    await expect(page.locator(HIGHLIGHT)).toBeVisible();
    await expect.poll(() => page.evaluate(({ id, selector }) => {
      const pos = window.cy.$id(id).renderedPosition();
      const container = window.cy.container().getBoundingClientRect();
      const rect = document.querySelector(selector).getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - container.left - pos.x;
      const dy = rect.top + rect.height / 2 - container.top - pos.y;

      return Math.max(Math.abs(dx), Math.abs(dy));
    }, { id, selector: HIGHLIGHT })).toBeLessThan(2);
  };

  test('is off by default', async ({ page }) => {
    await init(page, { accessibility: undefined });

    await expect(page.locator(LIVE)).toHaveCount(0);
    await expect(page.locator(HIGHLIGHT)).toHaveCount(0);

    for( const name of ['tabindex', 'role', 'aria-label'] ){
      expect(await page.locator('#cytoscape').getAttribute(name)).toBeNull();
    }
  });

  test('moves with the arrow keys and announces each node', async ({ page }) => {
    await init(page);
    await focusGraph(page);
    const live = page.locator(LIVE);

    await expect(live).toHaveText('');
    await expect(page.locator(HIGHLIGHT)).toBeHidden();

    await press(page, 'ArrowRight');
    await expect(live).toHaveText('Node A, 1 connection');
    await expectHighlighted(page, 'a');

    await press(page, 'ArrowRight');
    await expect(live).toHaveText('Node B, 3 connections');
    await expectHighlighted(page, 'b');

    await press(page, 'ArrowUp'); // nothing above
    await expect(live).toHaveText('Node B, 3 connections');
    await expectHighlighted(page, 'b');

    await press(page, 'ArrowDown');
    await expect(live).toHaveText('Node D, 1 connection');

    await press(page, 'ArrowUp', 'ArrowRight');
    await expect(live).toHaveText('Node c, 1 connection'); // no label
    await expectHighlighted(page, 'c');
  });

  test('steps through all nodes with Page Down and Page Up', async ({ page }) => {
    await init(page);
    // unconnected and off screen, so it can't be reached with the arrow keys
    await page.evaluate(() => { window.cy.add({ data: { id: 'e', name: 'E' }, position: { x: 3000, y: 200 } }); });
    await focusGraph(page);
    const live = page.locator(LIVE);

    await press(page, 'PageDown');
    await expect(live).toHaveText('Node A, 1 connection');
    await expectHighlighted(page, 'a');

    await press(page, 'PageUp'); // wraps to the end
    await expect(live).toHaveText('Node E, 0 connections');
    await expectHighlighted(page, 'e');
    expect(await page.evaluate(() => {
      const bb = window.cy.$id('e').renderedBoundingBox();
      return bb.x1 >= 0 && bb.x2 <= window.cy.width();
    })).toBe(true);

    await press(page, 'PageDown'); // wraps to the start
    await expect(live).toHaveText('Node A, 1 connection');

    await press(page, 'PageDown', 'ArrowDown'); // can be mixed with the arrow keys
    await expect(live).toHaveText('Node D, 1 connection');

    await press(page, 'PageUp', 'Enter');
    await expect(live).toHaveText('Node c, 1 connection, selected');
    await expectHighlighted(page, 'c');
  });

  test('handles only its own keys, so that others can still scroll the page', async ({ page }) => {
    await init(page);
    const isHandled = key => page.evaluate(key => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      window.cy.container().dispatchEvent(event);
      return event.defaultPrevented;
    }, key);

    expect(await isHandled('PageDown')).toBe(true);
    expect(await isHandled('PageUp')).toBe(true);
    expect(await isHandled('Home')).toBe(false);
  });

  test('selects with Enter and clears with Escape', async ({ page }) => {
    await init(page);
    await focusGraph(page);
    const live = page.locator(LIVE);
    const selected = () => page.evaluate(() => window.cy.$(':selected').map(ele => ele.id()));

    await press(page, 'Enter'); // no current node
    expect(await selected()).toEqual([]);

    await press(page, 'ArrowRight', 'Enter');
    await expect(live).toHaveText('Node A, 1 connection, selected');
    expect(await selected()).toEqual(['a']);

    await press(page, 'Enter');
    await expect(live).toHaveText('Node A, 1 connection, not selected');
    expect(await selected()).toEqual([]);

    await press(page, 'Enter', 'Escape');
    await expect(page.locator(HIGHLIGHT)).toBeHidden();
    await expect(live).toHaveText('');
    expect(await selected()).toEqual(['a']); // only the highlight is cleared
  });

  test('can be entered and left with Tab', async ({ page }) => {
    await init(page);
    await page.locator('#before').focus();

    await press(page, 'Tab');
    await expect(page.locator('#cytoscape')).toBeFocused();

    await press(page, 'ArrowRight', 'Tab');
    await expect(page.locator('#after')).toBeFocused();

    await press(page, 'Shift+Tab');
    await expect(page.locator('#cytoscape')).toBeFocused();

    await press(page, 'Shift+Tab');
    await expect(page.locator('#before')).toBeFocused();
  });

  test('leaves key combinations alone', async ({ page }) => {
    await init(page);
    await focusGraph(page);
    await press(page, 'Control+ArrowRight', 'Shift+ArrowRight');

    await expect(page.locator(HIGHLIGHT)).toBeHidden();
  });

  test('does not change the styles or JSON of the graph', async ({ page }) => {
    await init(page);
    await page.evaluate(() => {
      window.cy.$id('a').style({ 'border-width': 7, 'border-color': 'red' });
      window.before = JSON.stringify(window.cy.json());
    });
    await focusGraph(page);
    await press(page, 'ArrowRight');
    await expectHighlighted(page, 'a');

    expect(await page.evaluate(() => JSON.stringify(window.cy.json()) === window.before)).toBe(true);

    await press(page, 'Escape');
    expect(await page.evaluate(() => JSON.stringify(window.cy.json()) === window.before)).toBe(true);
  });

  test('pans only if the node is off screen', async ({ page }) => {
    await init(page);
    await page.evaluate(() => { window.cy.$id('b').position({ x: 3000, y: -900 }); });
    await focusGraph(page);

    await press(page, 'ArrowRight');
    expect(await page.evaluate(() => ({ ...window.cy.pan() }))).toEqual({ x: 0, y: 0 });

    await press(page, 'ArrowRight');
    await expect(page.locator(LIVE)).toHaveText('Node B, 3 connections');
    await expectHighlighted(page, 'b');

    const isInView = await page.evaluate(() => {
      const cy = window.cy;
      const bb = cy.$id('b').renderedBoundingBox();
      return bb.x1 >= 0 && bb.y1 >= 0 && bb.x2 <= cy.width() && bb.y2 <= cy.height();
    });
    expect(isInView).toBe(true);
  });

  test('highlight follows the viewport and the node', async ({ page }) => {
    await init(page);
    await focusGraph(page);
    await press(page, 'ArrowRight');

    await page.evaluate(() => { window.cy.viewport({ zoom: 1.5, pan: { x: 50, y: 60 } }); });
    await expectHighlighted(page, 'a');

    await page.evaluate(() => { window.cy.$id('a').position({ x: 300, y: 250 }); });
    await expectHighlighted(page, 'a');
  });

  for( const [name, change] of [
    ['removed', () => { window.cy.$id('a').remove(); }],
    ['hidden', () => { window.cy.$id('a').style('display', 'none'); }]
  ] ){
    test(`recovers if the current node is ${name}`, async ({ page }) => {
      await init(page);
      await focusGraph(page);
      await press(page, 'ArrowRight');
      await page.evaluate(change);

      await expect(page.locator(HIGHLIGHT)).toBeHidden();
      await expect(page.locator(LIVE)).toHaveText('The current node is no longer available');

      await press(page, 'ArrowRight');
      await expect(page.locator(LIVE)).toHaveText('Node B, 2 connections');
      await expectHighlighted(page, 'b');
    });
  }

  test('handles an empty graph', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error));

    await init(page, { elements: [] });
    await focusGraph(page);
    await press(page, 'ArrowRight', 'PageDown', 'PageUp', 'Enter', 'Escape');

    await expect(page.locator(LIVE)).toHaveText('The graph has no visible nodes');
    await expect(page.locator(HIGHLIGHT)).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('adds a role and label', async ({ page }) => {
    await init(page);
    const container = page.locator('#cytoscape');

    await expect(container).toHaveAttribute('role', 'application');
    await expect(container).toHaveAttribute('aria-label', /graph/i);
    await expect(container).toHaveAttribute('tabindex', '0');
  });

  test('keeps existing attributes, including after destroy', async ({ page }) => {
    const attributes = { role: 'group', 'aria-label': 'My graph', tabindex: '3' };
    await init(page, { attributes });
    const container = page.locator('#cytoscape');

    for( const destroy of [false, true] ){
      if( destroy ){ await page.evaluate(() => { window.cy.destroy(); }); }

      for( const [name, value] of Object.entries(attributes) ){
        await expect(container).toHaveAttribute(name, value);
      }
    }
  });

  test('destroy() removes everything that was added', async ({ page }) => {
    await init(page);
    await focusGraph(page);
    await press(page, 'ArrowRight');

    const result = await page.evaluate(() => {
      const cy = window.cy;
      const container = cy.container();
      const getEvents = cy => cy.emitter().listeners.map(listener => listener.type).sort();
      const eventsBefore = getEvents(cy);

      // the same graph without the feature, for comparison
      const other = document.createElement('div');
      document.body.appendChild(other);
      const plainCy = cytoscape({ container: other, elements: cy.elements().jsons() });
      plainCy.destroy();

      cy.destroy();

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
      container.dispatchEvent(event);

      return {
        children: container.childNodes.length,
        attributes: ['tabindex', 'role', 'aria-label'].filter(name => container.hasAttribute(name)),
        handled: event.defaultPrevented,
        hadListeners: eventsBefore.includes('render') && eventsBefore.includes('remove'),
        events: getEvents(cy),
        plainEvents: getEvents(plainCy)
      };
    });

    expect(result.children).toBe(0);
    expect(result.attributes).toEqual([]);
    expect(result.handled).toBe(false);
    expect(result.hadListeners).toBe(true);
    expect(result.events).toEqual(result.plainEvents);
  });

  test('moves to the new container on mount() and is removed on unmount()', async ({ page }) => {
    await init(page);
    await page.evaluate(() => {
      const other = document.createElement('div');
      other.id = 'other';
      other.style.cssText = 'position: absolute; top: 0; left: 0; width: 800px; height: 600px;';
      document.body.appendChild(other);
      window.cy.mount(other);
    });

    expect(await page.locator('#cytoscape').getAttribute('role')).toBeNull();
    await expect(page.locator(LIVE)).toHaveCount(1);

    await page.locator('#other').focus();
    await press(page, 'ArrowRight');
    await expect(page.locator(LIVE)).toHaveText('Node A, 1 connection');

    await page.evaluate(() => { window.cy.unmount(); });
    expect(await page.locator('#other').getAttribute('role')).toBeNull();
    await expect(page.locator(LIVE)).toHaveCount(0);
  });

  test('demo page explores only the accessible graph', async ({ page }) => {
    await page.goto('http://127.0.0.1:3333/debug/accessibility.html');

    await press(page, 'Tab');
    await expect(page.locator('#cy-on')).toBeFocused();

    await press(page, 'ArrowRight', 'Enter');
    await expect(page.locator(`#cy-on ${LIVE}`)).toHaveText(/^Node .*, selected$/);
    await expect(page.locator(`#cy-on ${HIGHLIGHT}`)).toBeVisible();
    await expect(page.locator(`#cy-off ${LIVE}`)).toHaveCount(0);

    await press(page, 'PageUp'); // the unconnected node is last
    await expect(page.locator('#announcement')).toHaveText('Node Tablet (offline), 0 connections');

    await press(page, 'Tab');
    await expect(page.locator('#after')).toBeFocused();
  });

});
