// Boxes with no connection and no hint: which they are, and the free spot each one takes.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, stretchesOf, someNear } = Arc23;

  // A box with no connection and no hint stays out of the layers: it takes a free spot and moves nobody.
  // When nothing is connected, the first three make the first row
  const looseBoxes = view => {
    // with domains, every box has a cell: see domains.js
    if (view.domains) return [];
    const linkedOrHinted = new Set([
        ...view.hints.flatMap(d => [d.x, d.y, ...d.ys]),
        ...view.edges.flatMap(e => [e.a, e.b]),
      ]),
      inner = view.nodes.filter(n => !n.ext),
      unlinked = inner.filter(n => !linkedOrHinted.has(n.id));
    return unlinked.length === inner.length ? unlinked.slice(3) : unlinked;
  };

  // the bounds that also show a rectangle, with some room around it
  const cover = ([x, y, w, h], q) => {
    const x0 = Math.min(x, q[0] - 20),
      y0 = Math.min(y, q[1] - 20);
    return [x0, y0, Math.max(x + w, q[2] + 20) - x0, Math.max(y + h, q[3] + 20) - y0];
  };

  // the best free spot in the frame, aligned with the other boxes if possible. If there is none, the frame grows to the side that keeps the drawing largest on screen
  function findFreeSpot(scene, horizontal, margin, view) {
    const nodes = scene.nodes.filter(n => !n.ext),
      outside = scene.nodes.filter(n => n.ext),
      p = nodes.flatMap(n => [
        [n.x, n.y],
        [n.x + BOX_WIDTH, n.y + BOX_HEIGHT],
      ]),
      frame = scene.frame,
      area = frame
        ? [frame[0] + margin[0], frame[1] + margin[1], frame[2] - margin[2], frame[3] - margin[3]]
        : [
            Math.min(...p.map(q => q[0])),
            Math.min(...p.map(q => q[1])),
            Math.max(...p.map(q => q[0])),
            Math.max(...p.map(q => q[1])),
          ];
    const stretches = scene.edges.map(e => stretchesOf(e.pts));
    const hits = (x, y) =>
      scene.nodes.some(n => Math.abs(n.x - x) < BOX_WIDTH + 50 && Math.abs(n.y - y) < BOX_HEIGHT + 40) ||
      scene.labelBoxes.some(
        r =>
          r[0] + r[2] + 8 > x &&
          r[0] - r[2] - 8 < x + BOX_WIDTH &&
          r[1] + r[3] + 8 > y &&
          r[1] - r[3] - 8 < y + BOX_HEIGHT,
      ) ||
      scene.edges.some((e, i) =>
        someNear(
          e.pts,
          stretches[i],
          x - 17,
          y - 17,
          x + BOX_WIDTH + 17,
          y + BOX_HEIGHT + 17,
          ([u, v]) => u > x - 16 && u < x + BOX_WIDTH + 16 && v > y - 16 && v < y + BOX_HEIGHT + 16,
        ),
      );
    const unique = l => [...new Set(l.map(v => Math.round(v)))],
      columns = unique(nodes.map(n => n.x)),
      rows = unique(nodes.map(n => n.y)),
      xs = unique([
        ...columns,
        ...columns.flatMap(x => [x - BOX_WIDTH - 84, x + BOX_WIDTH + 84]),
        area[0],
        area[2] - BOX_WIDTH,
        (area[0] + area[2] - BOX_WIDTH) / 2,
      ]),
      ys = unique([
        ...rows,
        ...rows.flatMap(y => [y - BOX_HEIGHT - 60, y + BOX_HEIGHT + 60]),
        area[1],
        area[3] - BOX_HEIGHT,
      ]);
    let best = 1e9,
      m = null;
    for (const x of xs)
      for (const y of ys) {
        if (x < area[0] - 1 || y < area[1] - 1 || x + BOX_WIDTH > area[2] + 1 || y + BOX_HEIGHT > area[3] + 1) continue;
        const c =
          (rows.includes(y) ? 0 : 300) +
          (columns.includes(x) ? 0 : 60) +
          (horizontal ? x - area[0] + (y - area[1]) * 0.5 : y - area[1] + (x - area[0]) * 0.5) * 0.2;
        // the search for what is in the way takes longer, so it only looks at a spot that would be the best one
        if (c < best && !hits(x, y)) {
          best = c;
          m = [x, y];
        }
      }
    if (m) return m;
    const options = [
      ...rows.map(y => [area[2] + 84, y]),
      ...columns.map(x => [x, area[3] + 60]),
      ...rows.map(y => [area[0] - 84 - BOX_WIDTH, y]),
      ...columns.map(x => [x, area[1] - 60 - BOX_HEIGHT]),
    ];
    options.forEach(([x, y], i) => {
      if (hits(x, y)) return;
      const q = [
        Math.min(area[0], x) - margin[0],
        Math.min(area[1], y) - margin[1],
        Math.max(area[2], x + BOX_WIDTH) + margin[2],
        Math.max(area[3], y + BOX_HEIGHT) + margin[3],
      ];
      // the larger frame cannot reach the outer boxes
      if (
        outside.some(
          n => n.x < q[2] + 60 && n.x + BOX_WIDTH > q[0] - 60 && n.y < q[3] + 60 && n.y + BOX_HEIGHT > q[1] - 60,
        )
      )
        return;
      // from here on, the size of the screen counts
      view.usedSize = true;
      const w = Math.max(scene.bounds[0] + scene.bounds[2], q[2]) - Math.min(scene.bounds[0], q[0]),
        h = Math.max(scene.bounds[1] + scene.bounds[3], q[3]) - Math.min(scene.bounds[1], q[1]),
        c = -Math.min(view.w / w, view.h / h) * 1000 + (x < area[0] || y < area[1] ? 40 : 0) + i * 0.01;
      if (c < best) {
        best = c;
        m = [x, y, frame ? q : null];
      }
    });
    return m;
  }

  Object.assign(Arc23, { looseBoxes, cover, findFreeSpot });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
