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
edge.style({ lineColor: "blue", targetArrowShape: "triangle" });
edge.style({ curveStyle: "bezier", "line-color": "blue" });
node.style({ borderWidth: 2, "background-color": "red" });

// A null or empty value removes an existing style override.
edge.style({ lineColor: null, width: "" });
node.style({ height: null });

// Multiple styling properties
node.style({ width: 50, height: 40 });

// Invalid node style
// @ts-expect-error Boolean is not a valid width
node.style({ width: true });

// Invalid edge style
// @ts-expect-error Boolean is not a valid width
edge.style({ width: false });

// @ts-expect-error Camel-case aliases use the same types as dashed names
edge.style({ lineColor: true });
// @ts-expect-error The curve style must be a supported value
edge.style({ curveStyle: "invalid" });
// @ts-expect-error A boolean is not a valid border width
node.style({ borderWidth: false });
