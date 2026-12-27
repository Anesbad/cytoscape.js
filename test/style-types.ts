import type * as cytoscape from "../index";

declare const node: cytoscape.NodeSingular;
declare const edge: cytoscape.EdgeSingular;

// Valid node styles
node.style({ width: 50 });
node.style({ width: "50px" });
node.style({ height: 40 });
node.style({ "background-color": "red" });
node.style({ shape: "ellipse" });

// Valid edge styles
edge.style({ width: 3 });
edge.style({ "line-color": "blue" });

// Multiple styling properties
node.style({ width: 50, height: 40 });

// Invalid node style
// @ts-expect-error Boolean is not a valid width
node.style({ width: true });

// Invalid edge style
// @ts-expect-error Boolean is not a valid width
edge.style({ width: false });
