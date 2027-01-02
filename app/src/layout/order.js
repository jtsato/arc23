// Layers and order of the boxes: where each one is when there is no position hint.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, textBlocks, textLines, textHeight, headRoom, sideKey, targetOf, byTarget, middleOf, awayOf } = Arc23;

  // ways says how to place each group of outer boxes on a side of the frame: see sides.js
  function placeLayers(view, horizontal, ways) {
    const nodeById = new Map(view.nodes.map(n => [n.id, n])),
      rankOf = new Map(),
      innerNodes = view.nodes.filter(n => !n.ext),
      out = new Map(innerNodes.map(n => [n.id, []])),
      // each connection apart: only what is given to the routes, at the end, has the arrows that show
      { edges, wholeEdges } = view.apart,
      allLinks = [...edges, ...wholeEdges],
      wholeOnlyIds = new Set(view.wholeOnly.map(p => p.id));
    for (const e of edges) if (!nodeById.get(e.a).ext && !nodeById.get(e.b).ext) out.get(e.a).push(e.b);
    const indegrees = new Map(innerNodes.map(n => [n.id, 0]));
    for (const targets of out.values()) for (const v of targets) indegrees.set(v, indegrees.get(v) + 1);
    const indegree = n => indegrees.get(n.id),
      mark = {},
      topo = [],
      dag = new Map(innerNodes.map(n => [n.id, []]));
    const dfs = u => {
      mark[u] = 1;
      for (const v of out.get(u)) {
        if (mark[v] === 1) continue;
        dag.get(u).push(v);
        if (!mark[v]) dfs(v);
      }
      mark[u] = 2;
      topo.unshift(u);
    };
    [...innerNodes].sort((a, b) => indegree(a) - indegree(b)).forEach(n => mark[n.id] || dfs(n.id));
    topo.forEach(u => rankOf.set(u, 0));
    topo.forEach(u => dag.get(u).forEach(v => rankOf.set(v, Math.max(rankOf.get(v), rankOf.get(u) + 1))));
    let lastRank = Math.max(0, ...rankOf.values());
    const leading = view.nodes.filter(
      n => n.ext && allLinks.filter(e => e.a === n.id).length >= allLinks.filter(e => e.b === n.id).length,
    );
    const depth = new Map(view.nodes.filter(n => n.ext).map(n => [n.id, 1])),
      before = new Map(view.nodes.filter(n => n.ext).map(n => [n.id, leading.includes(n)])),
      between = edges.filter(e => depth.has(e.a) && depth.has(e.b)),
      firstSide = new Map(
        view.nodes
          .filter(n => n.ext === 1)
          .map(n => [
            n.id,
            allLinks.filter(e => e.a === n.id && !nodeById.get(e.b)?.ext).length >=
              allLinks.filter(e => e.b === n.id && !nodeById.get(e.a)?.ext).length,
          ]),
      );
    if (between.length) {
      firstSide.forEach((v, k) => before.set(k, v));
      const done = new Set(firstSide.keys());
      for (let m = true; m;) {
        m = false;
        for (const e of between)
          for (const [p, q] of [
            [e.a, e.b],
            [e.b, e.a],
          ])
            if (done.has(p) && !done.has(q)) {
              done.add(q);
              before.set(q, before.get(p));
              depth.set(q, depth.get(p) + 1);
              m = true;
            }
      }
      for (let t = 0; t < 6; t++)
        for (const e of between)
          if (before.get(e.a) === before.get(e.b) && depth.get(e.a) === depth.get(e.b))
            depth.set(e.b, depth.get(e.b) + 1);
    }
    const offset = Math.max(0, ...[...depth].filter(([k]) => before.get(k)).map(([, v]) => v));
    if (offset) for (const [k, v] of rankOf) rankOf.set(k, v + offset);
    view.nodes.forEach(n => {
      if (n.ext) rankOf.set(n.id, before.get(n.id) ? offset - depth.get(n.id) : lastRank + offset + depth.get(n.id));
    });
    const layers = Array.from({ length: Math.max(0, ...rankOf.values()) + 1 }, () => []),
      size = horizontal ? BOX_HEIGHT : BOX_WIDTH,
      dummySize = horizontal ? 46 : 130,
      gap = horizontal ? 60 : 84,
      mainSize = horizontal ? BOX_WIDTH : BOX_HEIGHT,
      { arrows, box } = view.style,
      // the texts that are drawn count too: the number of an arrow that joins others may take one more line
      verticalGap = Math.max(
        132,
        ...[...edges, ...view.edges].map(e => {
          const lines = textLines(textBlocks(e, arrows));
          return textHeight(lines) + headRoom(lines, horizontal) + 24;
        }),
      ),
      mainGap = horizontal ? 196 : verticalGap,
      // room that the text of an arrow to the frame needs, beyond what is already there
      needed = Math.max(
        0,
        ...Arc23.parallelGroups(wholeEdges).map(group => {
          const [{ a, b }] = group,
            shown = view.wholeEdges.filter(e => (e.a === a && e.b === b) || (e.a === b && e.b === a));
          const longest = Math.max(...[...group, ...shown].map(e => {
            const lines = textLines(textBlocks(e, arrows));
            return horizontal
              ? Math.max(0, ...lines.map(([t, isTech]) => t.length * (isTech ? 7 : 8.4))) + 48
              : textHeight(lines) + headRoom(lines, horizontal) + (headRoom(lines, horizontal) && 4) + 40;
          }));
          // The border takes part of the gap. Leave enough length to stagger the inner labels beyond it.
          return group.length < 3 ? longest : longest * Arc23.gapUnits(group) + 48;
        }),
      ),
      ex = wholeEdges.length ? Math.max(0, needed - (horizontal ? 166 : mainGap - 66)) : 0;
    const newCell = (r, d, n) => {
        const o = { r, s: d ? dummySize : size, d, n, p: 0, nb: [[], []] };
        layers[r].push(o);
        return o;
      },
      cellOf = new Map(view.nodes.map(n => [n.id, newCell(rankOf.get(n.id), 0, n)]));
    const es = edges.map(e => {
      let a = cellOf.get(e.a),
        b = cellOf.get(e.b),
        rev = a.r > b.r;
      if (rev) [a, b] = [b, a];
      const ch = [a];
      for (let r = a.r + 1; r < b.r; r++) ch.push(newCell(r, 1));
      ch.push(b);
      for (let i = 1; i < ch.length; i++) {
        ch[i - 1].nb[1].push(ch[i]);
        ch[i].nb[0].push(ch[i - 1]);
      }
      return { ...e, ch, rev };
    });
    const widest = Math.max(...layers.map(l => l.length)),
      // how many arrows of the cells before end in each part of the next layer, as a tree of sums (Fenwick)
      ends = new Int32Array(widest + 1),
      reindex = () => layers.forEach(l => l.forEach((o, i) => (o.i = i))),
      // The cells of a layer are in their order. An arrow crosses the ones of the cells before that end after it
      crossings = () => {
        let c = 0;
        for (const l of layers) {
          ends.fill(0);
          let count = 0;
          for (const { nb } of l) {
            const next = nb[1];
            for (let j = 0; j < next.length; j++) {
              c += count;
              for (let k = next[j].i + 1; k; k &= k - 1) c -= ends[k];
            }
            // two arrows of the same cell do not cross
            for (let j = 0; j < next.length; j++) for (let k = next[j].i + 1; k <= widest; k += k & -k) ends[k]++;
            count += next.length;
          }
        }
        return c;
      };
    reindex();
    let best = crossings(),
      saved = layers.map(l => [...l]);
    const keepBest = () => {
      const c = crossings();
      if (c < best) {
        best = c;
        saved = layers.map(l => [...l]);
      }
      return c;
    };
    for (let t = 0; t < 24 && best; t++) {
      const f = t % 2;
      (f ? [...layers].reverse() : layers).forEach(l => {
        l.forEach(o => {
          const b = o.nb[f];
          o.k = b.length ? b.reduce((s, q) => s + q.i, 0) / b.length : o.i;
        });
        l.sort((a, b) => a.k - b.k || a.i - b.i);
        l.forEach((o, i) => (o.i = i));
      });
      keepBest();
    }
    saved.forEach((l, i) => (layers[i] = l));
    reindex();
    if (es.length <= 60)
      for (let t = 0, c = best, m = true; t < 4 && m && c; t++) {
        m = false;
        for (const l of layers)
          for (let i = 1; i < l.length; i++) {
            const flip = () => {
              [l[i - 1], l[i]] = [l[i], l[i - 1]];
              l[i - 1].i = i - 1;
              l[i].i = i;
            };
            flip();
            const d = crossings();
            if (d < c) {
              c = d;
              m = true;
            } else flip();
          }
      }
    saved = layers.map(l => [...l]);
    saved.forEach((l, i) => (layers[i] = l));
    reindex();
    layers.forEach(l => {
      let p = 0;
      l.forEach(o => {
        o.p = p + o.s / 2;
        p += o.s + gap;
      });
      l.forEach(o => (o.p -= (p - gap) / 2));
    });
    // the cells linked to each one do not change anymore, nor how much each of them pulls it
    const pulls = new Map();
    for (const l of layers)
      for (const o of l) {
        const linked = [...o.nb[0], ...o.nb[1]],
          weights = linked.map(q => (o.d && q.d ? 6 : o.d || q.d ? 2 : 1));
        pulls.set(o, { linked, weights, total: weights.reduce((s, v) => s + v, 0) });
      }
    for (let t = 0; t < 30; t++)
      (t % 2 ? [...layers].reverse() : layers).forEach(l => {
        const w = l.map(o => {
            const { linked, weights, total } = pulls.get(o);
            let sum = 0;
            for (let i = 0; i < linked.length; i++) sum += linked[i].p * weights[i];
            return linked.length
              ? sum / total
              : o.n && wholeOnlyIds.has(o.n.id) && innerNodes.length
                ? innerNodes.reduce((s, n) => s + cellOf.get(n.id).p, 0) / innerNodes.length
                : o.p;
          }),
          p = [];
        w.forEach((v, i) => (p[i] = i ? Math.max(v, p[i - 1] + (l[i - 1].s + l[i].s) / 2 + gap) : v));
        const sh = w.reduce((s, v, i) => s + v - p[i], 0) / w.length;
        l.forEach((o, i) => (o.p = p[i] + sh));
      });
    // lanes: a long connection goes through a single free lane, without waving from column to column
    const lanes = [],
      laneGap = horizontal ? 30 : 64,
      isFree = (L, e, me) => {
        for (let r = e.ch[0].r + 1; r < e.ch[e.ch.length - 1].r; r++)
          if (layers[r].some(o => !o.d && Math.abs(o.p - L) < size / 2 + dummySize / 2 - 1)) return false;
        return !lanes.some(
          l => l.e !== me && l.a < e.ch[e.ch.length - 1].r && l.b > e.ch[0].r && Math.abs(l.L - L) < laneGap,
        );
      };
    // no box in the way of a long connection, in the layer of one of its points
    const isClear = o => layers[o.r].every(q => q.d || Math.abs(q.p - o.p) >= size / 2 + 12);
    const fits = (o, p) =>
      layers[o.r].every(q => q === o || q.d || Math.abs(q.p - p) >= size + gap) &&
      !lanes.some(l => l.a < o.r && l.b > o.r && Math.abs(l.L - p) < size / 2 + dummySize / 2);
    const takeLane = (e, mayMove) => {
        const a = e.ch[0],
          z = e.ch[e.ch.length - 1],
          c = [a.p, z.p, e.ch[1].p];
        for (let r = a.r + 1; r < z.r; r++)
          layers[r].forEach(o => {
            if (!o.d) c.push(o.p - (size + dummySize) / 2, o.p + (size + dummySize) / 2);
          });
        lanes.forEach(l => c.push(l.L - laneGap, l.L + laneGap));
        const cost = L =>
            Math.abs(L - z.p) +
            Math.abs(L - a.p) * 0.8 +
            (Math.abs(L - z.p) > 1 ? 40 : 0) +
            (Math.abs(L - a.p) > 1 ? 40 : 0);
        // the cheapest free one and, with the same cost, the first
        let L = e.ch[1].p,
          least = Infinity;
        for (const p of c) {
          const v = cost(p);
          if (v < least && isFree(p, e, e)) [L, least] = [p, v];
        }
        e.L = L;
        e.ch.slice(1, -1).forEach(o => (o.p = L));
        lanes.push({ e, a: a.r, b: z.r, L });
        for (const o of mayMove ? [z, a] : [])
          if (o.nb[0].length + o.nb[1].length === 1 && fits(o, L)) {
            o.p = L;
            break;
          }
      },
      long = es.filter(e => e.ch.length > 2).sort((a, b) => a.ch.length - b.ch.length);
    long.forEach(e => takeLane(e, true));
    // The outer boxes of one side go together to its middle. The inner boxes stay, and the long connections of the ones
    // that moved look for a lane again
    const sides = [],
      moved = new Set(),
      innerPlaces = innerNodes.map(n => cellOf.get(n.id).p - size / 2),
      middle = innerPlaces.length ? middleOf(innerPlaces, size) : 0,
      farthest = Math.max(0, ...depth.values());
    for (let d = 1; d <= farthest; d++)
      for (const isBefore of [true, false]) {
        const cells = (layers[isBefore ? offset - d : lastRank + offset + d] ?? []).filter(o => !o.d);
        if (cells.length < 2) continue;
        const key = sideKey(isBefore, d),
          way = ways.get(key);
        sides.push(key);
        if (!way) continue;
        const group = cells
            .map(o => ({ o, order: o.i, target: targetOf(edges, o.n.id, depth, i => cellOf.get(i).p, middle) }))
            .sort(byTarget),
          center = way === 'side' ? middle : group.reduce((s, { target }) => s + target, 0) / group.length;
        group.forEach(({ o }, i) => {
          o.p = center + (i - (group.length - 1) / 2) * (size + gap);
          moved.add(o);
        });
      }
    const again = long.filter(e => moved.has(e.ch[0]) || moved.has(e.ch.at(-1)));
    again.forEach(e => lanes.splice(lanes.findIndex(l => l.e === e), 1));
    again.forEach(e => takeLane(e, false));
    // where the arrows enter the sides of a box below its middle, the box goes up by as much, so the line is straight
    const lift = n => box.sideDrop(n.kind);
    // the lines of the title of the frame after the first one, at its top or at its bottom, take more of the gap there
    const titleRoom = (!horizontal && view.titleRoom) || 0,
      atTop = view.style.frame.title.side === 'top';
    // Each outside text can sit beside its line. Stagger the remaining texts along the gap between the boxes.
    const extra = layers.map(() => 0);
    for (const group of Arc23.parallelGroups(edges)) {
      const units = Arc23.gapUnits(group);
      if (units === 1) continue;
      const { a, b } = group[0],
        after = Math.min(rankOf.get(a), rankOf.get(b));
      extra[after] = Math.max(extra[after], (units - 1) * mainGap);
    }
    for (let i = 1; i < extra.length; i++) extra[i] += extra[i - 1];
    // the outer boxes may go further from the frame, and the inner ones stay: see layout()
    const [backward, forward] = [0, 2].map(k => awayOf(view)[k + !horizontal]);
    const rankStart = r =>
        r * (mainSize + mainGap) + (extra[r - 1] || 0) +
        (offset && r >= offset ? ex + (atTop ? titleRoom : 0) : 0) +
        (r > offset + lastRank ? ex + forward + (atTop ? 0 : titleRoom) : 0) -
        (r < offset ? backward : 0),
      toPoint = (m, c) => (horizontal ? [m, c] : [c, m]),
      nodes = view.nodes.map(n => {
        const o = cellOf.get(n.id),
          [x, y] = toPoint(rankStart(o.r), o.p - size / 2);
        return { ...n, x, y: y - (horizontal ? lift(n) : 0) };
      });
    const routed = view.edges.map(e => Object.assign(es.find(x => x.rels[0] === e.rels[0]), e));
    lanes.splice(0, lanes.length, ...lanes.filter(l => routed.includes(l.e)));
    return {
      layers,
      es: routed,
      size,
      mainSize,
      mainGap,
      verticalGap,
      wholeOnlyIds,
      innerNodes,
      offset,
      lastRank,
      depth,
      before,
      needed,
      isFree,
      isClear,
      lift,
      rankStart,
      toPoint,
      cellOf,
      nodes,
      sides,
    };
  }

  Object.assign(Arc23, { placeLayers });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
