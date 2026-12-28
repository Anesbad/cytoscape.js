import assert from 'node:assert/strict';
import cytoscape from '../src/test.mjs';

const node = (id, x, y, w = 65, h = 65) => ({ data: { id, w, h }, position: { x, y } });
const edge = (id, source, target) => ({ data: { id, source, target } });

function withRenderer(elements, run){
  const cy = cytoscape({
    headless: true, styleEnabled: true, elements,
    layout: { name: 'preset', fit: false },
    style: [
      { selector: 'node', style: { width: 'data(w)', height: 'data(h)', shape: 'rectangle' } },
      { selector: 'edge', style: { 'curve-style': 'bezier', width: 4,
        'target-arrow-shape': 'triangle' } }
    ]
  });
  // Use the real canvas renderer geometry and drawing methods without creating
  // a DOM or starting an animation frame loop.
  const r = Object.create(cytoscape('renderer', 'canvas').prototype);
  r.cy = cy;
  r.bezierProjPcts = [0.05, 0.225, 0.4, 0.5, 0.6, 0.775, 0.95];
  r.registerNodeShapes();
  r.registerArrowShapes();
  r.usePaths = () => false;
  r.drawElementText = () => {}; // labels are not under test in this headless fixture
  const recalculate = () => r.findEdgeControlPoints(cy.edges());

  try { recalculate(); run(cy, r, recalculate); }
  finally { cy.destroy(); }
}

const drawable = e => {
  const rs = e._private.rscratch;
  return !rs.badLine && Array.isArray(rs.allpts) && rs.allpts.length >= 4
    && rs.allpts.every(Number.isFinite);
};

function assertDrawable(e){
  assert.equal(drawable(e), true, 'Missing or invalid edge: ' + e.id());
}

function drawingCalls(r, e){
  const calls = [];
  const context = new Proxy({}, {
    get: (target, key) => key in target ? target[key] : (...args) => calls.push([key, ...args]),
    set: (target, key, value) => { target[key] = value; return true; }
  });
  r.drawEdge(context, e, false, false, false);
  return calls;
}

describe('Renderer edge geometry recovery', function(){
  it('recovers a self-loop on a wide rectangular node', function(){
    withRenderer([node('a', 300, 300, 220, 60), edge('loop', 'a', 'a')], cy => {
      assertDrawable(cy.$id('loop'));
    });
  });

  it('recovers a self-loop on a tall rectangular node', function(){
    withRenderer([node('a', 300, 300, 30, 130), edge('loop', 'a', 'a')], cy => {
      assertDrawable(cy.$id('loop'));
    });
  });

  it('recovers a pair of connected overlapping nodes', function(){
    withRenderer([node('a', 200, 200), node('b', 210, 200), edge('ab', 'a', 'b')], cy => {
      assertDrawable(cy.$id('ab'));
    });
  });

  it('recovers three parallel edges with distinct geometry', function(){
    withRenderer([node('a', 200, 200), node('b', 230, 200),
      edge('ab1', 'a', 'b'), edge('ab2', 'a', 'b'), edge('ab3', 'a', 'b')], cy => {
      const points = cy.edges().map(e => { assertDrawable(e); return JSON.stringify(e._private.rscratch.allpts); });
      assert.equal(new Set(points).size, 3);
      assert.equal(cy.edges().length, 3);
      assert.deepEqual(cy.nodes().map(n => n.position()), [{ x: 200, y: 200 }, { x: 230, y: 200 }]);
    });
  });

  it('separates reverse-direction parallel edge midpoints', function(){
    withRenderer([node('a', 200, 200), node('b', 230, 200),
      edge('ab', 'a', 'b'), edge('ba', 'b', 'a')], cy => {
      const midpoints = cy.edges().map(e => {
        assertDrawable(e);
        return e._private.rscratch.midY;
      });
      assert.ok(Math.abs(midpoints[0] - midpoints[1]) > 10);
    });
  });

  it('recovers coincident endpoints without invalid numeric coordinates', function(){
    withRenderer([node('a', 200, 200), node('b', 200, 200), edge('ab', 'a', 'b')], cy => {
      assertDrawable(cy.$id('ab'));
    });
  });

  it('keeps explicitly straight edges straight when their nodes coincide', function(){
    withRenderer([node('a', 200, 200), node('b', 200, 200), edge('ab', 'a', 'b')], (cy, r, recalculate) => {
      const ab = cy.$id('ab');
      ab.style('curve-style', 'straight');
      recalculate();
      assert.equal(ab._private.rscratch.edgeType, 'straight');

      cy.$id('b').position({ x: 400, y: 200 });
      recalculate();
      assertDrawable(ab);
      assert.equal(ab._private.rscratch.edgeType, 'straight');
    });
  });

  it('recalculates after moving close nodes apart and together again', function(){
    withRenderer([node('a', 200, 200), node('b', 210, 200), edge('ab', 'a', 'b')], (cy, r, recalc) => {
      const e = cy.$id('ab');
      assertDrawable(e);
      assert.equal(e._private.rscratch.edgeType, 'multibezier');
      cy.$id('b').position({ x: 400, y: 200 }); recalc();
      assertDrawable(e);
      assert.equal(e._private.rscratch.edgeType, 'straight');
      cy.$id('b').position({ x: 210, y: 200 }); recalc();
      assertDrawable(e);
    });
  });

  it('recalculates a self-loop after resizing its node', function(){
    withRenderer([node('a', 300, 300, 30, 30), edge('loop', 'a', 'a')], (cy, r, recalc) => {
      const e = cy.$id('loop'); assertDrawable(e);
      cy.$id('a').data({ w: 220, h: 130 }); recalc(); assertDrawable(e);
      cy.$id('a').data({ w: 30, h: 30 }); recalc(); assertDrawable(e);
    });
  });

  it('issues actual canvas path commands and supports hit testing', function(){
    withRenderer([node('a', 300, 300, 220, 60), edge('loop', 'a', 'a')], (cy, r) => {
      const e = cy.$id('loop')[0]; assertDrawable(e);
      const calls = drawingCalls(r, e);
      assert.ok(calls.some(call => call[0] === 'quadraticCurveTo'));
      assert.ok(calls.some(call => call[0] === 'stroke'));
      // Limit the z-sorted list to the edge under test, then use real hit testing.
      r.getCachedZSortedEles = () => { const list = [e]; list.interactive = list; return list; };
      const { midX, midY } = e._private.rscratch;
      assert.equal(r.findNearestElement(midX, midY, true, false).id(), 'loop');
    });
  });

  it('preserves a valid separated edge and its endpoints', function(){
    withRenderer([node('a', 200, 200), node('b', 400, 200), edge('ab', 'a', 'b')], cy => {
      const e = cy.$id('ab'); assertDrawable(e);
      assert.equal(e._private.rscratch.edgeType, 'straight');
      assert.equal(e.source().id(), 'a');
      assert.equal(e.target().id(), 'b');
    });
  });

  it('recovers a 100-node, 200-edge deterministic stress fixture', function(){
    const elements = [];
    for(let i = 0; i < 50; i++){
      const a = 'a' + i, b = 'b' + i, x = 300 + (i % 10) * 600, y = 300 + Math.floor(i / 10) * 500;
      elements.push(node(a, x, y, 140, 65), node(b, x + 30, y, 140, 65),
        edge('la' + i, a, a), edge('lb' + i, b, b),
        edge('ab' + i, a, b), edge('ba' + i, b, a));
    }
    withRenderer(elements, cy => {
      assert.equal(cy.nodes().length, 100);
      assert.equal(cy.edges().length, 200);
      assert.equal(cy.edges().filter(drawable).length, 200);
    });
  });
});
