// Geometry shared by the layout and the drawing: sizes, spots and paths.
(Arc23 => {
  const { ICONS } = Arc23;

  const BOX_WIDTH = 204,
    BOX_HEIGHT = 158;

  // the spot of x beside y; an outer box always stays outside the frame
  function slotBeside(x, y, side, scene, others = [], own = false) {
    // own: stays in its own column or row, and only the other axis changes
    if (own) {
      const v = slotBeside(x, y, side, scene, others);
      return side === 'below' || side === 'above' ? [x.x, v[1]] : [v[0], x.y];
    }
    // aligned with y and after all the others mentioned
    if (others.length) {
      const v = [y, ...others].map(q => slotBeside(x, q, side, scene)),
        i = side === 'below' || side === 'above' ? 1 : 0,
        m = (side === 'below' || side === 'right' ? Math.max : Math.min)(...v.map(p => p[i]));
      return i ? [v[0][0], m] : [m, v[0][1]];
    }
    const l = scene.edges.some(e => (e.a === x.id && e.b === y.id) || (e.a === y.id && e.b === x.id)),
      gv = l || !scene.horizontal ? scene.verticalGap || 132 : 60,
      gh = l || scene.horizontal ? 196 : 84,
      f = x.ext && !y.ext && scene.frame;
    if (side === 'below') return [y.x, f ? f[3] + 96 : y.y + BOX_HEIGHT + gv];
    if (side === 'above') return [y.x, f ? f[1] - 96 - BOX_HEIGHT : y.y - BOX_HEIGHT - gv];
    return side === 'right'
      ? [f ? f[2] + 150 : y.x + BOX_WIDTH + gh, y.y]
      : [f ? f[0] - 150 - BOX_WIDTH : y.x - BOX_WIDTH - gh, y.y];
  }

  // how many times two lines cross
  function countCrossings(p, q) {
    let c = 0;
    const L = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1],
        b = p[i],
        x0 = Math.min(a[0], b[0]),
        x1 = Math.max(a[0], b[0]),
        y0 = Math.min(a[1], b[1]),
        y1 = Math.max(a[1], b[1]);
      for (let j = 1; j < q.length; j++) {
        const u = q[j - 1],
          v = q[j];
        if (
          Math.max(u[0], v[0]) < x0 ||
          Math.min(u[0], v[0]) > x1 ||
          Math.max(u[1], v[1]) < y0 ||
          Math.min(u[1], v[1]) > y1
        )
          continue;
        if (L(a, b, u) * L(a, b, v) < 0 && L(u, v, a) * L(u, v, b) < 0) c++;
      }
    }
    return c;
  }

  // extra points on the straight stretches, for the label and the stroke
  const densify = p =>
    p.flatMap((a, i) => {
      const b = p[i + 1],
        n = b ? Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40) : 0;
      return [
        a,
        ...Array.from({ length: n }, (_, j) => [
          a[0] + ((b[0] - a[0]) * (j + 1)) / (n + 1),
          a[1] + ((b[1] - a[1]) * (j + 1)) / (n + 1),
        ]),
      ];
    });

  const roundCorners = (k, q) =>
    k.flatMap((c, i) => {
      const a = k[i - 1],
        b = k[i + 1];
      if (!a || !b) return [c];
      const an = t => {
          const d = Math.hypot(t[0] - c[0], t[1] - c[1]) || 1,
            m = Math.min(q, d / 2);
          return [c[0] + ((t[0] - c[0]) * m) / d, c[1] + ((t[1] - c[1]) * m) / d];
        },
        u = an(a),
        v = an(b);
      return Array.from({ length: 9 }, (_, j) => {
        const t = j / 8,
          z = 1 - t;
        return [z * z * u[0] + 2 * z * t * c[0] + t * t * v[0], z * z * u[1] + 2 * z * t * c[1] + t * t * v[1]];
      });
    });

  // right-angled path around the boxes, with as few turns as possible
  function routeAround(A, la, B, lb, nodes) {
    const N = { r: [1, 0], l: [-1, 0], b: [0, 1], t: [0, -1] },
      model = 26,
      a = [A[0] + N[la][0] * model, A[1] + N[la][1] * model],
      b = [B[0] + N[lb][0] * model, B[1] + N[lb][1] * model],
      un = l => [...new Set(l.map(v => Math.round(v * 10) / 10))].sort((x, y) => x - y);
    const X = un([a[0], b[0], (a[0] + b[0]) / 2, ...nodes.flatMap(n => [n.x - 34, n.x + BOX_WIDTH + 34])]),
      Y = un([a[1], b[1], (a[1] + b[1]) / 2, ...nodes.flatMap(n => [n.y - 34, n.y + BOX_HEIGHT + 34])]),
      nx = X.length,
      nearest = (l, v) => l.reduce((k, x, i) => (Math.abs(x - v) < Math.abs(l[k] - v) ? i : k), 0);
    const isFree = (x0, y0, x1, y1) =>
      !nodes.some(
        n =>
          Math.max(x0, x1) > n.x - 15 &&
          Math.min(x0, x1) < n.x + BOX_WIDTH + 15 &&
          Math.max(y0, y1) > n.y - 15 &&
          Math.min(y0, y1) < n.y + BOX_HEIGHT + 15,
      );
    const D = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ],
      start = nearest(Y, a[1]) * nx + nearest(X, a[0]),
      goal = nearest(Y, b[1]) * nx + nearest(X, b[0]),
      d0 = D.findIndex(d => d[0] === N[la][0] && d[1] === N[la][1]),
      d1 = D.findIndex(d => d[0] === -N[lb][0] && d[1] === -N[lb][1]);
    const dist = new Map([[start * 4 + d0, 0]]),
      de = new Map(),
      queue = [[0, start * 4 + d0]];
    let g = null;
    while (queue.length) {
      let k = 0;
      for (let i = 1; i < queue.length; i++) if (queue[i][0] < queue[k][0]) k = i;
      const [c, e] = queue.splice(k, 1)[0];
      if (c > dist.get(e)) continue;
      const v = e >> 2,
        d = e & 3;
      if (v === goal && d === d1) {
        g = e;
        break;
      }
      const i = v % nx,
        j = (v - i) / nx;
      for (let t = 0; t < 4; t++) {
        if ((t + 2) % 4 === d) continue;
        let w = v,
          cc = c + (t !== d ? 90 : 0);
        if (t === d) {
          const p = i + D[t][0],
            q = j + D[t][1];
          if (p < 0 || q < 0 || p >= nx || q >= Y.length || !isFree(X[i], Y[j], X[p], Y[q])) continue;
          w = q * nx + p;
          cc += Math.abs(X[p] - X[i]) + Math.abs(Y[q] - Y[j]);
        }
        const s = w * 4 + t;
        if (cc < (dist.get(s) ?? 1e12)) {
          dist.set(s, cc);
          de.set(s, e);
          queue.push([cc, s]);
        }
      }
    }
    if (g === null) return null;
    const p = [];
    for (let e = g; e !== undefined; e = de.get(e)) {
      const v = e >> 2;
      const c = [X[v % nx], Y[(v - (v % nx)) / nx]];
      if (!p.length || p[0][0] !== c[0] || p[0][1] !== c[1]) p.unshift(c);
    }
    const k = [A, ...p, B],
      h = la === 'r' || la === 'l',
      h2 = lb === 'r' || lb === 'l';
    for (const c of k.slice(1))
      if (h ? Math.abs(c[1] - A[1]) < 0.2 : Math.abs(c[0] - A[0]) < 0.2) c[h ? 1 : 0] = A[h ? 1 : 0];
      else break;
    for (const c of k.slice(0, -1).reverse())
      if (h2 ? Math.abs(c[1] - B[1]) < 0.2 : Math.abs(c[0] - B[0]) < 0.2) c[h2 ? 1 : 0] = B[h2 ? 1 : 0];
      else break;
    return k.filter((c, i) => {
      const a = k[i - 1],
        b = k[i + 1];
      return (
        !a ||
        !b ||
        !(
          (Math.abs(a[0] - c[0]) < 0.01 && Math.abs(b[0] - c[0]) < 0.01) ||
          (Math.abs(a[1] - c[1]) < 0.01 && Math.abs(b[1] - c[1]) < 0.01)
        )
      );
    });
  }

  // ---------- Sketch style
  const pathData = p => 'M' + p.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L');

  const arrowHead = p => {
    const [u, v] = p[p.length - 1],
      q = p[Math.max(0, p.length - 3)],
      t = Math.atan2(v - q[1], u - q[0]);
    return [0.45, -0.45].map(d => [u - 15 * Math.cos(t + d), v - 15 * Math.sin(t + d)]);
  };

  const iconSvg = (k, x, y, s) =>
    ICONS[k]
      .map(o =>
        o[0] === 'L'
          ? `<path d="${pathData(o[1].map(([a, b]) => [x + a * s, y + b * s]))}"/>`
          : o[0] === 'C'
            ? `<ellipse cx="${x + o[1] * s}" cy="${y + o[2] * s}" rx="${o[3] * s}" ry="${o[4] * s}"/>`
            : `<rect x="${x + o[1] * s}" y="${y + o[2] * s}" width="${o[3] * s}" height="${o[4] * s}" rx="3"/>`,
      )
      .join('');

  Object.assign(Arc23, {
    BOX_WIDTH,
    BOX_HEIGHT,
    slotBeside,
    countCrossings,
    densify,
    roundCorners,
    routeAround,
    pathData,
    arrowHead,
    iconSvg,
  });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
