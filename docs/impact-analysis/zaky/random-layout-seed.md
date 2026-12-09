# Impact analysis for an optional Random layout seed

WIF3005 Software Maintenance and Evolution

Baseline: `Anesbad/cytoscape.js`, `unstable`, `9aab1b4489645c15e82fce71fdce738f58d8165d`

## A1. Describe and classify the change request

Add an optional integer `seed` to the built-in `random` layout. With the same seed, eligible nodes in the same order, the same bounding box, and the same deterministic layout settings, two runs should give each node the same model coordinates. This lets developers reproduce a graph arrangement for a demo, screenshot, or test. Callers can omit the option to request ordinary random placement. This analysis proposes an unsigned 32-bit integer seed, including zero.

This is **perfective maintenance** because it adds a useful capability to an existing layout. The current random behaviour already serves callers who want fresh positions. The classification follows the course framing for [ISO/IEC 14764:2006](https://www.iso.org/standard/39064.html).

## A2. Position impact analysis in the maintenance process

This report belongs in the analysis phase of the software maintenance process described by [IEEE 1219-1998](https://standards.ieee.org/ieee/1219/1842/). The request has been identified. Before designing the implementation, the maintainer can use this analysis to choose the API contract, estimate the affected files, and plan verification.

## A3. Define the impact sets

| Set | Meaning | Application to this request |
| --- | --- | --- |
| SIS, starting impact set | The first components identified from the request. | Random layout defaults and the position callback inside `RandomLayout.run()`. |
| CIS, candidate impact set | Components that might need a change or retest. | Public layout options, the positioning pipeline, documentation, callers, and possible co-changes in Git history. |
| AIS, actual impact set | Components confirmed by implementation. | The current estimate covers the Random layout, its type and usage notes, and regression tests. Implementation would establish the actual set. |
| FPIS, false positive impact set | Candidates that source inspection rules out for this scope. | CoSE uses its own random placement and a separate registry entry. It needs no change if the seed stays entirely inside Random. |
| DIS, discovered impact set | Affected components missed by the original candidate set and found during implementation. | No DIS is established at the proposal stage. A trace through animation, fitting, or compound-node handling may reveal additional behaviour to verify. |

## A4. Traceability and dependency analysis

Traceability connects a requirement to the public option, user documentation, and tests. Dependency analysis follows the actual calls and data that carry that option from the layout factory to a node's stored coordinates. I used the runtime dependency path to locate retest targets, and the public API trace to locate the declaration and documentation.

## B1. Identify the starting impact set

The [Random layout source](https://github.com/Anesbad/cytoscape.js/blob/9aab1b4489645c15e82fce71fdce738f58d8165d/src/extensions/layout/random.mjs#L4-L39) merges options with its defaults, calculates the drawing area, and calls `Math.random()` once for each axis in `getPos()`. The callback passes to `layoutPositions()`. Seed selection and generation belong in this module. Initialize a local generator for each seeded run so prior layouts and other uses of `Math.random()` cannot advance its state.

## B2. Dependency analysis with tools

- **Static text search.** `rg -n 'Math\.random|layoutPositions' src/extensions/layout/random.mjs` locates the coordinate calculations and handoff. A second search for `RandomLayoutOptions` and `randomLayout` identifies the TypeScript interface and registry. Source inspection verifies which callbacks receive the generated coordinates.
- **Git history and co-change.** `git log --follow -- src/extensions/layout/random.mjs` found the file-extension rename from `.js` to `.mjs` in [`4c893541`](https://github.com/Anesbad/cytoscape.js/commit/4c893541). `git show --stat a7eb5f35` shows that [a compound-bounds change](https://github.com/Anesbad/cytoscape.js/commit/a7eb5f35) touched Random, several sibling layouts, and shared positioning files. This gives a reason to retest compound behaviour. The large rename is evidence of shared history only.

## B3. Build the candidate impact set

Ripple level 1 is a direct relationship with the Random layout. Level 2 follows a level-1 dependency.

| Component | Relationship | Level | Planned action |
| --- | --- | ---: | --- |
| [`src/core/layout.mjs`](https://github.com/Anesbad/cytoscape.js/blob/9aab1b4489645c15e82fce71fdce738f58d8165d/src/core/layout.mjs#L6-L40) and [the layout registry](https://github.com/Anesbad/cytoscape.js/blob/9aab1b4489645c15e82fce71fdce738f58d8165d/src/extensions/layout/index.mjs#L8-L18) | The public factory resolves `random` and passes options to its constructor. | 1 | Verify via `cy.layout()`. |
| [`src/collection/layout.mjs`](https://github.com/Anesbad/cytoscape.js/blob/9aab1b4489645c15e82fce71fdce738f58d8165d/src/collection/layout.mjs#L41-L108) | Filters compound parents, memoizes the callback, applies transforms, and handles animated and immediate placement. | 1 | Retest the callback and both placement modes. |
| [`src/collection/dimensions/position.mjs`](https://github.com/Anesbad/cytoscape.js/blob/9aab1b4489645c15e82fce71fdce738f58d8165d/src/collection/dimensions/position.mjs#L71-L102) | The immediate placement path writes positions here, subject to existing node rules. | 2 | Check node coordinates by ID, including a locked node. |
| [`index.d.ts`](https://github.com/Anesbad/cytoscape.js/blob/9aab1b4489645c15e82fce71fdce738f58d8165d/index.d.ts#L6295-L6303) | `RandomLayoutOptions` exposes the public options to TypeScript users. | 1 | Propose `seed?: number` with the accepted domain documented. |
| [Random layout usage notes](https://github.com/Anesbad/cytoscape.js/blob/9aab1b4489645c15e82fce71fdce738f58d8165d/documentation/md/layouts/random.md) and [documentation generator](https://github.com/Anesbad/cytoscape.js/blob/9aab1b4489645c15e82fce71fdce738f58d8165d/documentation/docmaker.mjs#L255-L281) | The usage notes describe the option. The generator reads defaults from source for the option example. | 1–2 | Update usage notes and verify the generated example. |
| Mocha layout coverage | Exercises the public behaviour of the new option. | 1 | Add focused tests with fixed bounds. |
| CoSE layout | A separate implementation also calls `Math.random()`. | Screened out | Keep seed state local to Random. |

```mermaid
flowchart LR
  A["Public layout factory and registry"] --> B["Random layout and its position callback"]
  B --> C["Shared layoutPositions helper"]
  C --> D["Node positions or animation targets"]
  B --> E["Generated layout option example"]
```

## B4. Check the estimate

For the non-animated path, the factory creates Random, which supplies `getPos()` to `layoutPositions()`. The shared helper memoizes the callback using node IDs and calls `nodes.positions(getFinalPos)`. The position method writes each coordinate. This trace supports keeping the generator local to Random. Reproducibility still depends on eligible node order, effective bounds, and any user-provided `transform`.

I ran a headless fixture on Node v24.11.1 with three nodes, fixed bounds of `{ x1: 10, y1: 20, w: 100, h: 50 }`, animation off, and `seed: 42` supplied twice. The fixture replaced the global random function temporarily with a known sequence to make the baseline reproducible. The current implementation consumed 12 global random draws and produced different coordinates. This shows that it does not use the supplied seed.

| Node | Run 1 (x, y) | Run 2 (x, y) |
| --- | --- | --- |
| a | (20, 30) | (80, 60) |
| b | (40, 40) | (100, 25) |
| c | (60, 50) | (30, 35) |

<details>
<summary>Reproduce the baseline check</summary>

Run this JavaScript with Node as an ES module from the repository root, with dependencies installed.

```js
import assert from 'node:assert/strict';
import cytoscape from './src/index.mjs';

const cy = cytoscape({ headless: true, elements: ['a', 'b', 'c'].map(id => ({ data: { id } })) });
const bounds = { x1: 10, y1: 20, w: 100, h: 50 };
const draws = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.1, 0.2, 0.3];
const savedRandom = Math.random;
let calls = 0;
function snapshot() {
  cy.layout({ name: 'random', seed: 42, fit: false, animate: false, boundingBox: bounds }).run();
  return Object.fromEntries(cy.nodes().map(n => [n.id(), { ...n.position() }]));
}
try {
  Math.random = () => draws[calls++];
  const first = snapshot();
  const second = snapshot();
  assert.equal(calls, 12);
  assert.deepEqual(first, { a: {x: 20, y: 30}, b: {x: 40, y: 40}, c: {x: 60, y: 50} });
  assert.deepEqual(second, { a: {x: 80, y: 60}, b: {x: 100, y: 25}, c: {x: 30, y: 35} });
  console.log(JSON.stringify({node:process.version, first, second, globalRandomCalls:calls}, null, 2));
} finally {
  Math.random = savedRandom;
  cy.destroy();
}
```
</details>

## B5. Effort, risk, and tool reflection

**Estimated effort:** One to two developer days for implementation, tests, and review. Expected edits cover the Random module, its TypeScript option type, its usage notes, and focused Mocha tests. The shared layout helper and documentation build should be rechecked.

**Main risk:** A generator shared across runs would make the result depend on earlier activity. Per-run state limits that risk. Tests should exercise a repeated seed including zero, two known seeds over several nodes, an omitted seed, invalid seeds, fixed nonzero bounds, a locked node, and one animated case. Check final model coordinates by node ID. Verify that documentation and TypeScript accept the proposed option.

| Tool | Strength | Limitation |
| --- | --- | --- |
| `rg` and source inspection | Locate actual call sites and option declarations quickly. | Text matches alone do not establish runtime behaviour. |
| Git history | Identifies co-changed files and explains past shared changes. | A bulk rename can overstate actual dependencies. |
| Headless Node fixture | Checks positions on controlled input through the public API. | Does not cover browser animation or rendering. |

AI assistance was used to inspect the repository, run the baseline check, and draft this analysis. The proposed feature is at the analysis stage.
