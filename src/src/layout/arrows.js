// The paths of the arrows between boxes: the ports on their sides, the way of each one and the swaps that untangle them.
(Arc23 => {
  const {
    BOX_WIDTH,
    BOX_HEIGHT,
    countCrossings,
    densify,
    roundCorners,
    routeAround,
    textBlocks,
  } = Arc23;

  // Spreads the arrows of each side of a box, given in order. The one that links two aligned boxes keeps the middle, so
  // that it is straight, and the others go around it. Between the same two boxes, the arrows are parallel: both ends get
  // the same distances. `onlyDown` is for a person, whose arrows do not go above the middle.
  // Returns the parts of each side where two arrows may still swap places
  const spreadPorts = (groups, sizeOf, isAligned, onlyDown, move) => {
    const sides = groups.map(group => {
        const first = group.findIndex(x => isAligned(x.e)),
          aligned = group.filter(x => isAligned(x.e)),
          before = first < 0 ? group : group.slice(0, first),
          after = first < 0 ? [] : group.slice(first).filter(x => !isAligned(x.e)),
          extra = aligned.length - 1,
          steps =
            first < 0
              ? group.length - 1
              : onlyDown(aligned[0].e)
                ? 2 * Math.max(before.length, after.length + extra)
                : 2 * Math.max(before.length, after.length) + extra,
          [base, length] = sizeOf(group);
        const parallel = group.length >= 3 && group.every(({ e }) => {
          const { a, b } = group[0].e;
          return (e.a === a && e.b === b) || (e.a === b && e.b === a);
        });
        // Use the full side for three or more parallel arrows so the middle label fits between its neighbours.
        const step = !steps ? base : parallel ? (length - 44) / steps : Math.min(base, (length - 60) / steps);
        return { aligned, before, after, extra, step };
      }),
      pairStep = new Map();
    for (const s of sides)
      for (const x of s.aligned) pairStep.set(x.e, Math.min(s.step, pairStep.get(x.e) ?? s.step));
    return sides.flatMap(({ aligned, before, after, extra, step }) => {
      if (!aligned.length) {
        before.forEach((x, i) => move(x, (i - (before.length - 1) / 2) * step));
        return [before];
      }
      const between = pairStep.get(aligned[0].e),
        start = onlyDown(aligned[0].e) ? 0 : (-extra / 2) * between;
      aligned.forEach((x, i) => move(x, start + i * between));
      before.forEach((x, i) => move(x, start - (before.length - i) * step));
      after.forEach((x, i) => move(x, start + extra * between + (i + 1) * step));
      return [before, after];
    });
  };

  // what the routing of the arrows of a level shares. routes has the arrows between boxes, as they are routed
  function arrowTools(view, nodes) {
    const { arrows, box } = view.style,
      // a box whose sides only take arrows below its middle, as a person below the head
      isHeaded = n => box.sideDrop(n.kind) > 0;
    const curve = (a, b, n = 18) =>
      Array.from({ length: n + 1 }, (_, j) => {
        const t = j / n,
          u = 1 - t,
          h = (a[0] + b[0]) / 2;
        return [
          u * u * u * a[0] + 3 * u * t * h + t * t * t * b[0],
          (u * u * u + 3 * u * u * t) * a[1] + (3 * u * t * t + t * t * t) * b[1],
        ];
      });
    // the S shaped bend from A to B, leaving and arriving along x, or along y when it goes down, with enough
    // points for a text to sit anywhere on it
    const sCurve = (A, B, down) => {
      const swap = ([x, y]) => (down ? [y, x] : [x, y]),
        n = Math.max(18, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 14));
      return curve(swap(A), swap(B), n).map(swap);
    };
    // in a style of straight arrows that may be curved, by the choice of each person or of colors.js: one that is not
    // aligned becomes a curve, unless that runs into something
    const bends = arrows.straight && !!(view.curved ?? arrows.choice?.curved),
      bend = (A, B, down, blocked) => {
        const cross = down ? 0 : 1;
        if (!bends || Math.abs(A[cross] - B[cross]) < 1) return null;
        const p = sCurve(A, B, down);
        return blocked(p) ? null : p;
      };
    // corners of an arrow that goes around boxes
    const corner = arrows.straight && !bends ? 6 : 30;
    // the same path around the boxes is asked for many times, when two ports swap and swap back
    const paths = new Map(),
      pathAround = (A, la, B, lb, frame) => {
        const key = `${A} ${la} ${B} ${lb}`;
        if (!paths.has(key)) paths.set(key, routeAround(A, la, B, lb, nodes, frame));
        return paths.get(key);
      };
    const inset = (n, v) => box.inset(n.kind)[v],
      shadow = n => (n.kids ? 7 + box.behind : 7),
      routes = [],
      makeEdge = (e, x) => ({
        a: e.a,
        b: e.b,
        dash: e.dash,
        rels: e.rels,
        ...x,
        blocks: textBlocks(e, arrows),
      });
    const crossingsWith = (e, p) => routes.reduce((s, q) => (q === e || !q.pts ? s : s + countCrossings(p, q.pts)), 0);
    const straight = (...k) =>
      k.slice(1).flatMap((b, i) => {
        const a = k[i],
          n = Math.max(8, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14));
        return Array.from({ length: n + (i === k.length - 2 ? 1 : 0) }, (_, j) => [
          a[0] + ((b[0] - a[0]) * j) / n,
          a[1] + ((b[1] - a[1]) * j) / n,
        ]);
      });
    // swaps neighboring ports of a side when that removes crossings
    const untangle = (groups, trace) => {
      routes.forEach(trace);
      if (routes.length > 60) return;
      for (let t = 0, m = true; t < 3 && m; t++) {
        m = false;
        for (const g of groups)
          for (let i = 1; i < g.length; i++) {
            const a = g[i - 1],
              b = g[i];
            if ((a.e.a === b.e.a && a.e.b === b.e.b) || (a.e.a === b.e.b && a.e.b === b.e.a)) continue;
            const count = () =>
                crossingsWith(a.e, a.e.pts) + crossingsWith(b.e, b.e.pts) - countCrossings(a.e.pts, b.e.pts),
              v0 = count();
            if (!v0) continue;
            const g0 = [a.e, b.e].map(e => ({ ...e })),
              va = a.e[a.k],
              vb = b.e[b.k];
            a.e[a.k] = vb;
            b.e[b.k] = va;
            trace(a.e);
            trace(b.e);
            if (count() < v0) {
              g[i - 1] = b;
              g[i] = a;
              m = true;
            } else {
              Object.assign(a.e, g0[0]);
              Object.assign(b.e, g0[1]);
            }
          }
      }
    };
    const port = (n, l, t) =>
      l === 'r' || l === 'l'
        ? [
            l === 'r' ? n.x + BOX_WIDTH + shadow(n) - inset(n, 0) : n.x - 7 + inset(n, 0),
            Math.max(n.y + BOX_HEIGHT / 2 + t, isHeaded(n) ? n.y + (BOX_HEIGHT / 2 + box.sideDrop(n.kind)) : -1e9),
          ]
        : [n.x + BOX_WIDTH / 2 + t, l === 'b' ? n.y + BOX_HEIGHT + shadow(n) - inset(n, 1) : n.y - 7 + inset(n, 1)];
    return {
      isHeaded,
      curve,
      bends,
      bend,
      corner,
      pathAround,
      shadow,
      inset,
      routes,
      makeEdge,
      crossingsWith,
      straight,
      sCurve,
      untangle,
      port,
    };
  }

  // without hints: spreads the arrows along the side of the box. Returns the parts where two may still swap places
  function spreadLayerPorts(view, horizontal, { es, size, isClear }, { isHeaded }) {
    const isStraight = view.style.arrows.straight;
    const ports = new Map();
    es.forEach(e => {
      const z = e.ch.length - 1;
      for (const [o, q, s] of [
        [e.ch[0], e.ch[1], 1],
        [e.ch[z], e.ch[z - 1], 0],
      ]) {
        const k = o.n.id + s;
        (ports.get(k) || ports.set(k, []).get(k)).push({ e, s, q, o });
      }
    });
    ports.forEach(l => l.sort((a, b) => a.q.p - b.q.p));
    const portStep = horizontal ? 30 : 52,
      movePort = (x, d) => (x.e['p' + x.s] = x.o.p + d);
    const swappable = spreadPorts(
      [...ports.values()],
      () => [portStep, size],
      ({ ch, L }) =>
        isStraight &&
        Math.abs(ch[0].p - ch.at(-1).p) < 1 &&
        (ch.length === 2 || (Math.abs(L - ch[0].p) < 1 && ch.slice(1, -1).every(o => isClear(o)))),
      ({ ch }) => horizontal && (isHeaded(ch[0].n) || isHeaded(ch.at(-1).n)),
      movePort,
    );
    return swappable;
  }

  // the arrows of boxes placed in layers: they go from one layer to the next
  function routeLayers(view, horizontal, placedLayers, swappable, tools) {
    const { layers, es, size, mainSize, mainGap, isFree, rankStart, toPoint } = placedLayers,
      isStraight = view.style.arrows.straight,
      { isHeaded, curve, bends, bend, shadow, inset, routes, makeEdge, crossingsWith, straight, sCurve, untangle } = tools;
    routes.push(...es);
    const trace = e => {
      const f = e.ch[0],
        z = e.ch[e.ch.length - 1],
        v = horizontal ? 0 : 1,
        alt = (n, p, o) => (horizontal && isHeaded(n) ? Math.max(p, o.p) : p),
        A = [rankStart(f.r) + mainSize + shadow(f.n) - inset(f.n, v), alt(f.n, e.p1, f)],
        B = [rankStart(z.r) - 7 + inset(z.n, v), alt(z.n, e.p0, z)];
      let pts = isStraight ? straight(A, B) : curve(A, B),
        fx = e.L;
      if (e.ch.length > 2 && !isStraight) {
        const D = B[0] - A[0],
          cl = horizontal ? 16 : 12,
          hit = p =>
            p.some(([m, c]) => {
              for (let r = f.r + 1; r < z.r; r++)
                if (
                  m > rankStart(r) - cl &&
                  m < rankStart(r) + mainSize + cl &&
                  layers[r].some(o => !o.d && Math.abs(o.p - c) < size / 2 + cl)
                )
                  return true;
              return false;
            });
        let best = 1e9;
        const sp = [1, 0.85, 0.7, 0.55, 0.42, 0.32, 0.24, (mainGap - 14) / D].map(k =>
          Math.min(D, Math.max(mainGap - 14, k * D)),
        );
        for (const L of [e.p0, e.p1, e.L]) {
          if (L !== e.L && !isFree(L, e, e)) continue;
          const i = Math.abs(L - A[1]) > 1,
            o = Math.abs(L - B[1]) > 1;
          for (const x of i ? sp : [0])
            for (const y of o ? sp : [0]) {
              if (x + y > D) continue;
              let c =
                (i && o ? 400 : 0) +
                (i ? (Math.abs(L - A[1]) / x) * 160 : 0) +
                (o ? (Math.abs(L - B[1]) / y) * 160 : 0);
              if (c >= best) continue;
              const p = [...(i ? curve(A, [A[0] + x, L]) : [A]), ...(o ? curve([B[0] - y, L], B) : [B])];
              if (hit(p)) continue;
              c += crossingsWith(e, p) * 220;
              if (c >= best) continue;
              best = c;
              pts = p;
              fx = L;
            }
        }
        pts = densify(pts);
      }
      let bent = false;
      if (isStraight) {
        const hits = p =>
          p.some(([m, c]) => {
            for (let r = f.r + 1; r < z.r; r++)
              if (
                m > rankStart(r) - 10 &&
                m < rankStart(r) + mainSize + 10 &&
                layers[r].some(o => !o.d && Math.abs(o.p - c) < size / 2 + 12)
              )
                return true;
            return false;
          });
        // A direct path can cut through a neighbouring lane twice even when no box blocks it.
        e.direct = null;
        const blocked = e.ch.length > 2 && hits(pts),
          crossings = !blocked && !bends && e.ch.length > 2 ? crossingsWith(e, pts) : 0;
        if (blocked || crossings) {
          const u = rankStart(f.r + 1) - 12,
            v = rankStart(z.r - 1) + mainSize + 12,
            via = L => straight(A, [u, L], ...(Math.abs(L - B[1]) < 1 ? [] : [[v, L]]), B),
            options = [e.p0, e.p1, e.L].filter(L => L === e.L || isFree(L, e, e)).filter(L => !hits(via(L)));
          const length = L => Math.abs(L - A[1]) + Math.abs(L - B[1]) + crossingsWith(e, via(L)) * 220;
          const L = options.sort((a, b) => length(a) - length(b))[0] ?? e.L;
          if (!blocked && options.length) e.direct = pts;
          if (blocked || options.length) pts = via(L);
          // the same way around, with a bend where the straight one has a corner
          if (bends) {
            const level = Math.abs(L - B[1]) < 1,
              turn = [u, L],
              last = level ? B : [v, L];
            pts = [
              ...sCurve(A, turn).slice(0, -1),
              ...(level ? straight(turn, B) : [...straight(turn, last).slice(0, -1), ...sCurve(last, B)]),
            ];
            bent = true;
          }
        } else {
          const p = bend(A, B, false, hits);
          if (p) [pts, bent] = [p, true];
        }
      }
      Object.assign(e, { pts, fx, A, B, bent });
    };
    untangle(
      swappable.map(l => l.map(x => ({ e: x.e, k: 'p' + x.s }))),
      trace,
    );
    // Swapping ports can clear the original line. Keep the detour only if it still saves crossings.
    for (const e of es)
      if (e.direct && crossingsWith(e, e.direct) <= crossingsWith(e, e.pts)) e.pts = e.direct;
    return es.map(e => {
      // version for Excalidraw: straight between neighbors, right angles in the long ones
      const { A, B, fx } = e,
        f = e.ch[0],
        z = e.ch[e.ch.length - 1],
        long = e.ch.length > 2,
        q = [...A],
        w = [...B],
        m1 = rankStart(f.r) + mainSize + mainGap * 0.24,
        m2 = rankStart(z.r) - mainGap * 0.24;
      let elbow;
      if (!long) {
        if (Math.abs(q[1] - w[1]) < 24) q[1] = w[1] = (q[1] + w[1]) / 2;
        elbow = [q, w];
      } else if (Math.abs(fx - w[1]) < 2)
        elbow = Math.abs(q[1] - w[1]) < 2 ? [[q[0], w[1]], w] : [q, [m1, q[1]], [m1, w[1]], w];
      else if (Math.abs(fx - q[1]) < 2) elbow = [q, [m2, q[1]], [m2, w[1]], w];
      else elbow = [q, [m1, q[1]], [m1, fx], [m2, fx], [m2, w[1]], w];
      elbow = elbow.map(p => toPoint(...p));
      const pts = e.pts.map(p => toPoint(...p));
      if (e.rev) {
        elbow.reverse();
        pts.reverse();
      }
      return makeEdge(e, { pts, elbow, long, bent: e.bent });
    });
  }

  // the arrows of boxes placed by hints: each one leaves from the side that faces the other box
  function routeSides(view, horizontal, { nodes, lift }, { byId, frame }, tools) {
    const isStraight = view.style.arrows.straight,
      { isHeaded, curve, bend, corner, pathAround, routes, makeEdge, straight, untangle, port } = tools;
    // each arrow leaves from the side that faces the other box
    const hits = (p, e, m) => {
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity;
      for (let i = 0; i < p.length; i++) {
        left = Math.min(left, p[i][0]);
        top = Math.min(top, p[i][1]);
        right = Math.max(right, p[i][0]);
        bottom = Math.max(bottom, p[i][1]);
      }
      for (let k = 0; k < nodes.length; k++) {
        const n = nodes[k],
          x0 = n.x - m,
          y0 = n.y - m,
          x1 = n.x + BOX_WIDTH + m,
          y1 = n.y + BOX_HEIGHT + m;
        // most of the boxes are far from the line
        if (right <= x0 || left >= x1 || bottom <= y0 || top >= y1 || n.id === e.a || n.id === e.b) continue;
        for (let i = 0; i < p.length; i++) if (p[i][0] > x0 && p[i][0] < x1 && p[i][1] > y0 && p[i][1] < y1) return true;
      }
      return false;
    };
    const connect = (A, la, B) => {
      if (isStraight) return straight(A, B);
      const h = la === 'r' || la === 'l',
        v = h ? curve(A, B) : curve([A[1], A[0]], [B[1], B[0]]).map(([a, b]) => [b, a]);
      return v;
    };
    for (const e of view.edges) {
      const a = byId.get(e.a),
        b = byId.get(e.b),
        dx = b.x - a.x,
        dy = b.y - a.y,
        ox = Math.abs(dx) - BOX_WIDTH,
        oy = Math.abs(dy) - BOX_HEIGHT,
        hz = dx > 0 ? ['r', 'l'] : ['l', 'r'],
        vt = dy > 0 ? ['b', 't'] : ['t', 'b'];
      let options = ox < 30 ? [vt] : oy < 30 ? [hz] : (horizontal ? ox >= 70 : oy < 60) ? [hz, vt] : [vt, hz];
      const good = options.find(([p, q]) => !hits(connect(port(a, p, 0), p, port(b, q, 0)), e, 14)) || options[0];
      routes.push({ ...e, sideA: good[0], sideB: good[1], portA: 0, portB: 0, na: a, nb: b });
    }
    // a person of the same row is drawn a little higher, and that alone does not put its arrow above the others
    const sides = new Map(),
      join = (n, l, o, e, k) => {
        const c = n.id + l;
        (sides.get(c) || sides.set(c, []).get(c)).push({ e, k, l, v: l === 'r' || l === 'l' ? o.y + lift(o) : o.x });
      };
    routes.forEach(e => {
      join(e.na, e.sideA, e.nb, e, 'portA');
      join(e.nb, e.sideB, e.na, e, 'portB');
    });
    const isSideways = l => l === 'r' || l === 'l',
      aligned = new Set(
        routes.filter(e => {
          const [p, q] = [port(e.na, e.sideA, 0), port(e.nb, e.sideB, 0)],
            k = isSideways(e.sideA) ? 1 : 0;
          return isStraight && Math.abs(p[k] - q[k]) < 1 && !hits(connect(p, e.sideA, q), e, 10);
        }),
      ),
      groups = [...sides.values()],
      stepOf = g => (isSideways(g[0].l) ? 30 : 52);
    groups.forEach(g => g.sort((a, b) => a.v - b.v));
    const swappable = spreadPorts(
      groups,
      g => [stepOf(g), isSideways(g[0].l) ? BOX_HEIGHT : BOX_WIDTH],
      e => aligned.has(e),
      e => isSideways(e.sideA) && (isHeaded(e.na) || isHeaded(e.nb)),
      (x, d) =>
        (x.e[x.k] = d + (aligned.has(x.e) && isSideways(x.l) ? lift(x.k === 'portA' ? x.e.na : x.e.nb) : 0)),
    );
    untangle(swappable, e => {
      const A = port(e.na, e.sideA, e.portA),
        B = port(e.nb, e.sideB, e.portB);
      let pts = connect(A, e.sideA, B),
        elbow = [A, B],
        long = false,
        bent = false;
      if (hits(pts, e, 10)) {
        const k = pathAround(A, e.sideA, B, e.sideB, frame);
        if (k) {
          elbow = k;
          long = true;
          pts = densify(roundCorners(k, corner));
        }
      } else {
        const p = bend(A, B, !isSideways(e.sideA), p => hits(p, e, 10));
        if (p) [pts, bent] = [p, true];
      }
      Object.assign(e, { pts, elbow, long, bent });
    });
    // The shortest detour can be the same for several arrows. Nest the bends on each side of the obstacle.
    for (const group of Arc23.parallelGroups(routes)) {
      if (group.length < 2) continue;
      const lanes = new Map();
      for (const e of group) {
        const p = e.elbow;
        if (p.length !== 6) continue;
        const axis = p[2][0] === p[3][0] ? 0 : 1,
          side = Math.sign(p[2][axis] - p[0][axis]),
          key = axis + ':' + p[2][axis] + ':' + side;
        if (!lanes.has(key)) lanes.set(key, []);
        lanes.get(key).push({ e, axis, side });
      }
      for (const lane of lanes.values()) {
        lane.sort((a, b) => a.side * (a.e.elbow[0][a.axis] - b.e.elbow[0][a.axis]));
        lane.forEach(({ e, axis, side }, i) => {
          if (!i) return;
          const p = e.elbow.map(q => [...q]),
            along = 1 - axis,
            step = Math.min(12, 18 / (lane.length - 1)) * i;
          for (const k of [2, 3]) {
            const end = k === 2 ? 0 : 5,
              shift = Math.sign(p[end][along] - p[k][along]) * step;
            p[k][axis] += side * step;
            p[k][along] += shift;
            p[end === 0 ? 1 : 4][along] += shift;
          }
          const pts = densify(roundCorners(p, corner));
          if (!hits(pts, e, 10)) Object.assign(e, { pts, elbow: p });
        });
      }
    }
    return routes.map(e => makeEdge(e, { pts: e.pts, elbow: e.elbow, long: e.long, bent: e.bent }));
  }

  Object.assign(Arc23, { arrowTools, spreadLayerPorts, routeLayers, routeSides });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
