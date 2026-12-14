/* Trace one steady plate from the source model, not its animated particles. */
(() => {
  'use strict';
  const path = (points, closed) => ({ points, closed });
  function distanceToSegment(point, start, end) {
    const dx = end.x - start.x, dy = end.y - start.y;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / length)) : 0;
    return Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy);
  }

  function simplify(points) {
    const last = points.length - 1, keep = new Set([0, last]), pending = [[0, last]];
    while (pending.length) {
      const [start, end] = pending.pop();
      let distance = .0013, split = -1;
      for (let index = start + 1; index < end; index++) {
        const current = distanceToSegment(points[index], points[start], points[end]);
        if (current > distance) { distance = current; split = index; }
      }
      if (split < 0) continue;
      keep.add(split);
      pending.push([start, split], [split, end]);
    }
    return points.filter((point, index) => keep.has(index));
  }

  function zeroContours(field, cells = 128) {
    const width = cells + 1, sampleCount = width ** 2;
    const values = new Float64Array(sampleCount);
    const pointAt = index => ({ x: index % width / cells - .5, y: Math.floor(index / width) / cells - .5 });
    let hasPositive = false, hasNegative = false;
    for (let index = 0; index < sampleCount; index++) {
      const { x, y } = pointAt(index);
      const value = field(x, y);
      // Bias exact zeros consistently so a vertex shared by cells has one sign.
      values[index] = Math.abs(value) < 1e-12 ? 1e-12 : value;
      hasNegative ||= values[index] < 0;
      hasPositive ||= values[index] > 0;
    }
    if (!hasPositive || !hasNegative) return [];

    const nodes = new Map(), visited = new Set();
    function crossing(first, second) {
      if ((values[first] < 0) === (values[second] < 0)) return null;
      // Each physical grid edge gets one node regardless of which cell uses it.
      const key = first * 2 + Number(second - first === width);
      if (!nodes.has(key)) {
        const a = pointAt(first), b = pointAt(second);
        const t = values[first] / (values[first] - values[second]);
        nodes.set(key, { point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, neighbors: [] });
      }
      return key;
    }
    function join(first, second) {
      nodes.get(first).neighbors.push(second);
      nodes.get(second).neighbors.push(first);
    }
    for (let row = 0; row < cells; row++) for (let column = 0; column < cells; column++) {
      const a = row * width + column, b = a + 1, d = a + width, c = d + 1;
      const edges = [crossing(a, b), crossing(b, c), crossing(d, c), crossing(a, d)];
      const active = edges.filter(key => key !== null);
      if (active.length === 2) {
        join(...active);
      } else if (active.length === 4) {
        // The bilinear determinant selects which pair surrounds each saddle.
        const determinant = values[a] * values[c] - values[b] * values[d];
        if (determinant > 0) {
          join(edges[0], edges[1]);
          join(edges[2], edges[3]);
        } else {
          join(edges[0], edges[3]);
          join(edges[1], edges[2]);
        }
      }
    }
    const openEnds = [...nodes.keys()].filter(key => nodes.get(key).neighbors.length === 1);
    const contours = [];
    for (const start of [...openEnds, ...nodes.keys()]) {
      if (visited.has(start)) continue;
      const points = [];
      let previous = null, key = start;
      while (key !== undefined && !visited.has(key)) {
        visited.add(key);
        const node = nodes.get(key);
        points.push(node.point);
        const next = node.neighbors.find(neighbor => neighbor !== previous);
        previous = key;
        key = next;
      }
      const closed = key === start;
      if (closed) points.push(points[0]);
      const simplified = simplify(points);
      if (closed) simplified.pop();
      const first = simplified[0], last = simplified.at(-1);
      if (closed && simplified.length >= 3 || !closed && first && last && Math.hypot(last.x - first.x, last.y - first.y) > .0013) {
        contours.push(path(simplified, closed));
      }
    }
    return contours;
  }

  function snapshot(hz, plate, widthMm, field) {
    if (!Number.isFinite(widthMm) || widthMm < .01 || widthMm > 10000) throw new Error('Enter a valid drawing width.');
    const aspect = plate.height / plate.width;
    const supported = ['simply', 'clamped'].includes(plate.boundary);
    const inset = n => supported ? Math.min(.5 - 1e-7, Math.max(-.5 + 1e-7, n)) : n;
    const traced = zeroContours((x, y) => field(inset(x) * 2, inset(y) * 2));
    const frame = path([{x:-.5,y:-.5},{x:.5,y:-.5},{x:.5,y:.5},{x:-.5,y:.5}],true);
    const paths = [frame,...traced].map(p => ({ closed:p.closed, points:p.points.map(({x,y}) =>
      [Number(x.toFixed(7)),Number((y*aspect).toFixed(7))]) }));
    const points = paths.reduce((sum,p)=>sum+p.points.length,0);
    if(paths.length>512 || points>24000) throw new Error('This contour is too complex to transfer.');
    const settings = Object.fromEntries(['materialKey','boundary','width','height','thickness','driverX','driverY','quality'].map(k=>[k,plate[k]]));
    return { format:'cymatica',version:2,type:'plate',hz,plate:settings,geometry:{ unit:'mm',width:widthMm,paths } };
  }
  globalThis.CymaticaVectorExport = Object.freeze({ snapshot });
})();
