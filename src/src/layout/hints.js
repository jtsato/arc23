// Position hints: moves the boxes of placeLayers() to where the hints say, and makes the frame around them.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, slotBeside } = Arc23;

  // moves the nodes of `placed`. frame is null if the level has none; byId has each node by its id
  function placeHints(view, horizontal, placedLayers, { inner, hasFrame, frameAround, boxRect }) {
    const { verticalGap, wholeOnlyIds, depth, before, needed, lift, nodes } = placedLayers,
      wholeEdges = view.wholeEdges;
    let frame = null;
    if (horizontal) nodes.forEach(n => (n.y += lift(n)));
    const base = { horizontal, verticalGap, edges: view.edges, frame: null },
      byId = new Map(nodes.map(n => [n.id, n])),
      hintOf = new Map(view.hints.map(d => [d.x, d])),
      shift = (nodeById, dx, dy, v = new Set()) => {
        if (v.has(nodeById)) return;
        v.add(nodeById);
        const n = byId.get(nodeById);
        n.x += dx;
        n.y += dy;
        view.hints.forEach(d => d.y === nodeById && !byId.get(d.x).ext === !n.ext && shift(d.x, dx, dy, v));
      };
    const placed = new Set(),
      linked = (a, b) => view.edges.some(e => (e.a === a.id && e.b === b.id) || (e.a === b.id && e.b === a.id));
    // gap between two boxes: larger when there is an arrow with text between them
    const gapTo = (a, b) => (linked(a, b) ? [196, verticalGap] : [84, 60]),
      touching = (a, b, k = 0.7) => {
        const [g, h] = gapTo(a, b),
          x = Math.abs(a.x - b.x),
          y = Math.abs(a.y - b.y);
        return (
          (x < BOX_WIDTH + 40 && y < BOX_HEIGHT + 40) ||
          (x < BOX_WIDTH * 0.6 && y < BOX_HEIGHT + h * k) ||
          (y < BOX_HEIGHT * 0.6 && x < BOX_WIDTH + g * k)
        );
      };
    const makeRoom = (x, side) => {
      const fixed = new Set();
      const climb = i => {
        if (!i || fixed.has(i)) return;
        fixed.add(i);
        const q = hintOf.get(i);
        if (q) [q.y, ...q.ys].forEach(climb);
      };
      climb(x.id);
      const queue = [x];
      for (let t = 0; queue.length && t < 300; t++) {
        const a = queue.shift();
        for (const z of nodes)
          if (
            z !== a &&
            !z.ext === !x.ext &&
            !fixed.has(z.id) &&
            !(hintOf.has(z.id) && !placed.has(z.id)) &&
            touching(a, z)
          ) {
            const [g, h] = gapTo(a, z),
              options = {
                below: [0, a.y + BOX_HEIGHT + h - z.y],
                above: [0, a.y - BOX_HEIGHT - h - z.y],
                right: [a.x + BOX_WIDTH + g - z.x, 0],
                left: [a.x - BOX_WIDTH - g - z.x, 0],
              },
              opposite = { below: 'above', above: 'below', right: 'left', left: 'right' }[side];
            // pushes along the hint, or sideways when that is much closer
            const [dx, dy] =
              options[
                Object.keys(options)
                  .filter(l => l !== opposite)
                  .sort((p, q) => {
                    const c = l => (Math.abs(options[l][0]) + Math.abs(options[l][1])) * (l === side ? 0.5 : 1);
                    return c(p) - c(q);
                  })[0]
              ];
            shift(z.id, dx, dy);
            queue.push(z);
          }
      }
    };
    const place = nodeById => {
        const d = hintOf.get(nodeById);
        if (!d || placed.has(nodeById)) return;
        placed.add(nodeById);
        place(d.y);
        d.ys.forEach(place);
        const x = byId.get(nodeById),
          [nx, ny] = slotBeside(
            x,
            byId.get(d.y),
            d.side,
            base,
            d.ys.map(i => byId.get(i)),
            d.own,
          );
        shift(nodeById, nx - x.x, ny - x.y);
        if (x.ext || !allHinted) makeRoom(x, d.side);
      },
      allHinted = inner.filter(n => !hintOf.has(n.id)).length < 2;
    // leftover collisions, if any: the lower one goes down
    const separate = list => {
      for (let t = 0; t < 60; t++) {
        let ok = true;
        for (const a of list)
          for (const b of list)
            if (a !== b && collides(a, b) && (a.y < b.y || (a.y === b.y && a.id < b.id))) {
              b.y = a.y + BOX_HEIGHT + gapTo(a, b)[1];
              ok = false;
            }
        if (ok) break;
      }
    };
    const collides = (a, b) => Math.abs(a.x - b.x) < BOX_WIDTH + 20 && Math.abs(a.y - b.y) < BOX_HEIGHT + 20;
    // The frame and the inner boxes do not move anymore. The outer ones settle from the closest to the farthest:
    // one that is over the frame, or over another outer box, goes to the nearest free place, on the side of its hint if possible
    const settleOuter = () => {
      const outer = nodes.filter(n => n.ext),
        settled = [],
        opposite = { below: 'above', above: 'below', right: 'left', left: 'right' },
        distance = n =>
          Math.max(frame[0] - n.x - BOX_WIDTH, n.x - frame[2], frame[1] - n.y - BOX_HEIGHT, n.y - frame[3]),
        isFree = n => distance(n) >= 20 && !settled.some(q => collides(n, q));
      for (const n of outer.sort((a, b) => distance(a) - distance(b) || a.y - b.y || a.x - b.x)) {
        if (!isFree(n)) {
          const reachesFrame = view.edges.some(e => e.a === n.id || e.b === n.id),
            [g, h] = reachesFrame ? [150, 96] : [84, 60],
            options = [
              { x: frame[0] - g - BOX_WIDTH, y: n.y },
              { x: frame[2] + g, y: n.y },
              { x: n.x, y: frame[1] - h - BOX_HEIGHT },
              { x: n.x, y: frame[3] + h },
            ];
          for (const q of settled) {
            const [gx, gy] = gapTo(q, n),
              hint = [hintOf.get(n.id), hintOf.get(q.id)],
              side = hint[0]?.y === q.id ? hint[0].side : hint[1]?.y === n.id ? opposite[hint[1].side] : '';
            for (const x of [n.x, q.x])
              options.push(
                { x, y: q.y + BOX_HEIGHT + gy, hinted: side === 'below' },
                { x, y: q.y - BOX_HEIGHT - gy, hinted: side === 'above' },
              );
            for (const y of [n.y, q.y])
              options.push(
                { x: q.x + BOX_WIDTH + gx, y, hinted: side === 'right' },
                { x: q.x - BOX_WIDTH - gx, y, hinted: side === 'left' },
              );
          }
          const cost = o => (Math.abs(o.x - n.x) + Math.abs(o.y - n.y)) * (o.hinted ? 0.4 : 1),
            best = options.filter(isFree).sort((a, b) => cost(a) - cost(b))[0];
          if (best) [n.x, n.y] = [best.x, best.y];
        }
        settled.push(n);
      }
    };
    inner.forEach(n => place(n.id));
    if (hasFrame) separate(inner);
    if (hasFrame && (inner.length || view.level)) {
      frame = base.frame = frameAround(inner.length ? inner.map(boxRect) : [[0, 0, BOX_WIDTH, BOX_HEIGHT]]);
      const extraGap = wholeEdges.length ? Math.max(0, needed - (horizontal ? 150 : 96)) : 0;
      for (const below of [true, false]) {
        const l = nodes.filter(n => n.ext && !hintOf.has(n.id) && before.get(n.id) === below),
          c = horizontal ? 'y' : 'x',
          m = horizontal ? 'x' : 'y',
          t = horizontal ? BOX_HEIGHT : BOX_WIDTH,
          g = horizontal ? 60 : 84;
        l.forEach(n => {
          const v = view.edges
            .filter(e => e.a === n.id || e.b === n.id)
            .map(e => byId.get(e.a === n.id ? e.b : e.a)[c]);
          n.q = v.length
            ? v.reduce((s, x) => s + x, 0) / v.length
            : wholeOnlyIds.has(n.id)
              ? (frame[horizontal ? 1 : 0] + frame[horizontal ? 3 : 2] - t) / 2
              : n[c];
          n[m] =
            (below
              ? frame[horizontal ? 0 : 1] - (horizontal ? 150 : 96) - extraGap - (horizontal ? BOX_WIDTH : BOX_HEIGHT)
              : frame[horizontal ? 2 : 3] + (horizontal ? 150 : 96) + extraGap) +
            (below ? -1 : 1) * (depth.get(n.id) - 1) * (horizontal ? BOX_WIDTH + 196 : BOX_HEIGHT + 132);
        });
        for (const z of new Set(l.map(n => depth.get(n.id)))) {
          const g1 = l.filter(n => depth.get(n.id) === z);
          g1.sort((a, b) => a.q - b.q);
          g1.forEach((n, i) => (n[c] = i ? Math.max(n.q, g1[i - 1][c] + t + g) : n.q));
          const s = g1.reduce((s, n) => s + n.q - n[c], 0) / g1.length;
          g1.forEach(n => (n[c] += s));
        }
      }
      nodes.forEach(n => {
        if (n.ext) place(n.id);
      });
    }
    if (frame) settleOuter();
    else separate(nodes);
    nodes.forEach(n => (n.y -= lift(n)));
    return { frame, byId };
  }

  Object.assign(Arc23, { placeHints });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
