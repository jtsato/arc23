// The paths of the arrows to the border of the frame.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, countCrossings, densify, roundCorners, routeAround, stretchesOf, someNear } = Arc23;

  // adds to edges the arrows of view.wholeEdges, if the level has a frame
  function routeFrameArrows(view, { nodes, edges, frame }, { curve, bend, corner, makeEdge, straight, port }) {
    const first = edges.length,
      isStraight = view.style.arrows.straight,
      wholeEdges = view.wholeEdges,
      offsets = new Map();
    for (const group of Arc23.parallelGroups(wholeEdges))
      if (group.length >= 3)
        group.forEach((e, i) => offsets.set(e, 2 * i / (group.length - 1) - 1));
    // arrows to the border of the frame: they leave from the side that faces it, at the point that disturbs the others the least
    for (const e of frame ? wholeEdges : []) {
      const n = nodes.find(q => q.id === (e.a === view.level ? e.b : e.a)),
        hits = p =>
          p.some(([x, y]) =>
            nodes.some(
              q => q !== n && x > q.x - 8 && x < q.x + BOX_WIDTH + 8 && y > q.y - 8 && y < q.y + BOX_HEIGHT + 8,
            ),
          ),
        inside = p => p.some(([x, y]) => x > frame[0] && x < frame[2] && y > frame[1] && y < frame[3]);
      let b = 1e9,
        m = null,
        down = false;
      const gapTo = {
          r: frame[0] - n.x - BOX_WIDTH,
          l: n.x - frame[2],
          b: frame[1] - n.y - BOX_HEIGHT,
          t: n.y - frame[3],
        },
        clampTo = (v, a, z) => Math.max(a + 26, Math.min(z - 26, v)),
        onFrame = (l, v) =>
          l === 'r'
            ? [frame[0] - 7, clampTo(v, frame[1], frame[3])]
            : l === 'l'
              ? [frame[2] + 7, clampTo(v, frame[1], frame[3])]
              : l === 'b'
                ? [clampTo(v, frame[0], frame[2]), frame[1] - 7]
                : [clampTo(v, frame[0], frame[2]), frame[3] + 7];
      // for each arrow already there, its stretches and the rectangle around all of it
      const around = new Map(
          edges.map(q => {
            const stretches = stretchesOf(q.pts);
            return [q, stretches];
          }),
        ),
        meet = (a, b, slack) =>
          a[2] >= b[0] - slack && a[0] <= b[2] + slack && a[3] >= b[1] - slack && a[1] <= b[3] + slack;
      const score = (p, c) => {
        const own = stretchesOf(p).all,
          ends = [p[0], p[p.length - 1]];
        return (
          c +
          Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) * 0.2 +
          edges.reduce((s, q) => {
            const stretches = around.get(q);
            // an arrow far from this one adds nothing
            if (!meet(own, stretches.all, 30)) return s;
            const crowded = ends.some(([u, v]) =>
                someNear(q.pts, stretches, u - 27, v - 27, u + 27, v + 27, ([x, y]) => Math.hypot(x - u, y - v) < 26),
              ),
              along = p.filter(([x, y]) =>
                someNear(q.pts, stretches, x - 17, y - 17, x + 17, y + 17, ([u, v]) => Math.hypot(x - u, y - v) < 16),
              ).length;
            return s + countCrossings(p, q.pts) * 80 + (crowded ? 90 : 0) + Math.min(300, along * 25);
          }, 0)
        );
      };
      for (const l in gapTo)
        if (gapTo[l] > 10) {
          const h = l === 'r' || l === 'l',
            preferred = offsets.has(e) ? offsets.get(e) * (h ? 57 : 80) : null,
            ports = [0, 28, -28, 54, -54, 80, -80];
          if (preferred !== null) ports.unshift(preferred);
          for (const t of ports) {
            if (h && Math.abs(t) > 60) continue;
            const A = port(n, l, t),
              B = onFrame(l, A[h ? 1 : 0]),
              p =
                isStraight || Math.abs(A[h ? 1 : 0] - B[h ? 1 : 0]) < 1
                  ? straight(A, B)
                  : h
                    ? curve(A, B)
                    : curve([A[1], A[0]], [B[1], B[0]]).map(([x, y]) => [y, x]);
            if (hits(p) || inside(p)) continue;
            const c = score(p, Math.abs(t) * 0.3 + Math.abs(A[h ? 1 : 0] - B[h ? 1 : 0]) * 0.6);
            if (c < b) {
              b = c;
              m = { pts: p, elbow: [A, B], long: false };
              down = !h;
            }
            // Only search the other ports on this side when an obstacle blocks the assigned lane.
            if (t === preferred) break;
          }
        }
      const bentPts = m && bend(...m.elbow, down, p => hits(p) || inside(p));
      if (bentPts) Object.assign(m, { pts: bentPts, bent: true });
      // with a box in the way, goes around it
      if (!m)
        for (const l of ['r', 'l', 'b', 't'])
          for (const f of ['r', 'l', 'b', 't'])
            for (const k of [0.5, 0.25, 0.75]) {
              const h = f === 'r' || f === 'l',
                A = port(n, l, 0),
                B = onFrame(f, h ? frame[1] + (frame[3] - frame[1]) * k : frame[0] + (frame[2] - frame[0]) * k),
                q = routeAround(A, l, B, { r: 'l', l: 'r', b: 't', t: 'b' }[f], nodes, frame);
              if (!q) continue;
              const p = densify(roundCorners(q, corner)),
                z = q.reduce((s, a, i) => (i ? s + Math.hypot(a[0] - q[i - 1][0], a[1] - q[i - 1][1]) + 60 : 0), 0),
                c = score(p, z) + (inside(p) ? 5000 : 0);
              if (c < b) {
                b = c;
                m = { pts: p, elbow: q, long: true };
              }
            }
      if (!m) {
        const A = port(n, 't', 0),
          B = onFrame('b', A[0]);
        m = { pts: straight(A, B), elbow: [A, B], long: false };
      }
      if (e.a === view.level) {
        m.pts = [...m.pts].reverse();
        m.elbow = [...m.elbow].reverse();
      }
      edges.push(makeEdge(e, { ...m, whole: true }));
    }
    // The search takes the middle first. Assign the resulting paths in port order, from the box towards the frame.
    for (const group of Arc23.parallelGroups(edges.slice(first))) {
      if (group.length < 2) continue;
      const paths = group.map(e => {
        const reverse = e.a === view.level;
        return {
          pts: reverse ? [...e.pts].reverse() : e.pts,
          elbow: reverse ? [...e.elbow].reverse() : e.elbow,
          long: e.long,
          bent: e.bent,
        };
      });
      const [x, y] = paths[0].pts[0],
        [u, v] = paths[0].pts.at(-1),
        axis = Math.abs(u - x) > Math.abs(v - y) ? 1 : 0;
      paths.sort((a, b) => a.pts[0][axis] - b.pts[0][axis]);
      group.forEach((e, i) => {
        const { pts, elbow, long, bent } = paths[i];
        e.pts = e.a === view.level ? [...pts].reverse() : pts;
        e.elbow = e.a === view.level ? [...elbow].reverse() : elbow;
        e.long = long;
        e.bent = bent;
      });
    }
  }

  Object.assign(Arc23, { routeFrameArrows });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
