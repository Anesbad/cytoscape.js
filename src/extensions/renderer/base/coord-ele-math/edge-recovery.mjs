// Geometry recovery for existing edges whose automatic drawing points are invalid.
// Do not change node positions, graph connectivity, or an already valid edge.
const finite = values => values.every(Number.isFinite);

export const hasFiniteEndpoints = rs => finite([
  rs.startX, rs.startY, rs.endX, rs.endY,
  rs.arrowStartX, rs.arrowStartY, rs.arrowEndX, rs.arrowEndY
]);

const nodeRadius = node => Math.hypot(node.outerWidth(), node.outerHeight()) / 2;

const edgeClearance = (renderer, edge) => {
  const arrowScale = edge.pstyle('arrow-scale').value;
  const width = edge.pstyle('width').pfValue;
  const srcGap = renderer.arrowShapes[edge.pstyle('source-arrow-shape').value].gap(edge);
  const tgtGap = renderer.arrowShapes[edge.pstyle('target-arrow-shape').value].gap(edge);
  const srcDistance = edge.pstyle('source-distance-from-node').pfValue;
  const tgtDistance = edge.pstyle('target-distance-from-node').pfValue;
  return Math.max(20, renderer.getArrowWidth(width, arrowScale) * renderer.arrowShapeWidth,
    srcGap + Math.abs(srcDistance), tgtGap + Math.abs(tgtDistance)) + 12;
};

export function recoverInvalidEdgeGeometry(renderer, edge, pairInfo, index){
  const rs = edge._private.rscratch;
  const invalid = rs.badLine || !hasFiniteEndpoints(rs);
  if( !invalid ){ return false; }
  const src = edge.source()[0];
  const tgt = edge.target()[0];
  const isLoop = src === tgt && rs.edgeType === 'self';
  const curve = edge.pstyle('curve-style').value;
  // Only curves can take a detour around overlapping nodes. A bundled Bezier
  // may have a straight middle edge, so check the requested style, not rs.edgeType.
  if( !isLoop && (rs.edgeType === 'compound' || !['bezier', 'unbundled-bezier'].includes(curve)
    || edge.pstyle('source-endpoint').value !== 'outside-to-node'
    || edge.pstyle('target-endpoint').value !== 'outside-to-node') ){ return false; }

  const s = src.position();
  const t = tgt.position();
  const sRadius = nodeRadius(src);
  const tRadius = nodeRadius(tgt);
  const clearance = edgeClearance(renderer, edge);
  if( !finite([s.x, s.y, t.x, t.y, sRadius, tRadius, clearance]) ){ return false; }

  const oldType = rs.edgeType;
  const oldPoints = rs.ctrlpts;
  const oldRound = rs.isRound;
  const oldBadLine = rs.badLine;
  const oldEndpoints = ['startX', 'startY', 'endX', 'endY',
    'arrowStartX', 'arrowStartY', 'arrowEndX', 'arrowEndY'].map(key => [key, rs[key]]);

  let points;
  const step = Math.max(10, Math.abs(edge.pstyle('control-point-step-size').pfValue));
  if( isLoop ){
    // Expand the existing loop rays beyond the entire node and arrow gap.
    // Keep the configured loop direction and sweep.
    const angle = edge.pstyle('loop-direction').pfValue - Math.PI / 2;
    const sweep = edge.pstyle('loop-sweep').pfValue;
    if( !finite([angle, sweep]) || Math.abs(sweep) < 1e-6 ){ return false; }
    const radius = Math.max(sRadius * 1.6 + clearance + index * step * 0.4,
      Math.hypot(oldPoints[0] - s.x, oldPoints[1] - s.y) || 0);
    points = [
      s.x + Math.cos(angle - sweep / 2) * radius,
      s.y + Math.sin(angle - sweep / 2) * radius,
      s.x + Math.cos(angle + sweep / 2) * radius,
      s.y + Math.sin(angle + sweep / 2) * radius
    ];
  } else {
    // A deterministic outside bend for close/overlapping or coincident endpoints.
    // Use the pair index for separate lanes; maintain the actual source and target.
    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const length = Math.hypot(dx, dy);
    const ux = length > 1e-6 ? dx / length : 1;
    const uy = length > 1e-6 ? dy / length : 0;
    const lane = index - (pairInfo.eles.length - 1) / 2;
    // Use a canonical pair orientation so reverse-direction edges do not
    // collapse onto the same curve.
    const orientation = src.poolIndex() <= tgt.poolIndex() ? 1 : -1;
    const side = (lane < 0 ? -1 : 1) * orientation;
    const offset = Math.max(sRadius, tRadius) * 1.6 + clearance + Math.abs(lane) * step;
    const spread = Math.max(sRadius, tRadius) * 0.45 + clearance;
    const nx = -uy * side;
    const ny = ux * side;
    points = [
      s.x + nx * offset - ux * spread, s.y + ny * offset - uy * spread,
      t.x + nx * offset + ux * spread, t.y + ny * offset + uy * spread
    ];
    rs.edgeType = 'multibezier';
    rs.isRound = false;
  }

  if( finite(points) ){
    rs.ctrlpts = points;
    // Reuse the normal shape intersection, arrow spacing and gap calculations.
    renderer.findEndpoints(edge);
    if( !rs.badLine && hasFiniteEndpoints(rs) ){ return true; }
  }

  // Keep the original failure state if the recovery cannot safely produce points.
  rs.edgeType = oldType;
  rs.ctrlpts = oldPoints;
  rs.isRound = oldRound;
  rs.badLine = oldBadLine;
  oldEndpoints.forEach(([key, value]) => { rs[key] = value; });
  return false;
}
