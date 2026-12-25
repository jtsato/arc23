// Places the boxes and routes the arrows of a level.
(Arc23 => {
  const {
    BOX_WIDTH,
    BOX_HEIGHT,
    frameMargins,
    titleBaseOf,
    slotBeside,
    countCrossings,
    densify,
    roundCorners,
    routeAround,
    wrapEven,
    shapeOf,
    SHAPE_INSET,
    emWidth,
    EXPERIMENTS,
    C4_CURVED,
  } = Arc23;

  // >>> experiment centerArrows: to remove it, delete this block and everything that mentions centerArrows in the project.
  // Every arrow of a side uses its middle. Only the arrows between the same two boxes stay apart, or one would cover the other
  const centerArrows = EXPERIMENTS.centerArrows === true;
  const pairsOf = group => {
    const pairs = {};
    for (const x of group) (pairs[[x.e.a, x.e.b].sort().join(' ')] ??= []).push(x);
    return Object.values(pairs).filter(pair => pair.length > 1);
  };
  const centerPorts = (group, step, move) => {
    group.forEach(x => move(x, 0));
    pairsOf(group).forEach(pair => pair.forEach((x, i) => move(x, (i - (pair.length - 1) / 2) * step)));
  };
  // Moves whole layers a little, keeping the distance between the boxes, so that the most arrows are straight
  const alignLayers = layers =>
    layers.forEach((layer, r) => {
      if (!r) return;
      const shifts = layer.flatMap(o => (o.d ? [] : o.nb[0].filter(q => !q.d).map(q => q.p - o.p))),
        straightWith = s => shifts.filter(v => Math.abs(v - s) < 0.5).length,
        [best] = shifts
          .filter(s => Math.abs(s) < 60)
          .sort((a, b) => straightWith(b) - straightWith(a) || Math.abs(a) - Math.abs(b));
      if (best) layer.forEach(o => (o.p += best));
    });
  // Where the text of an arrow would like to be, from 0 to 1: away from the end that it shares with other arrows
  const labelTarget = (e, edges) => {
    const shares = p =>
      edges.some(q => q !== e && [q.pts[0], q.pts.at(-1)].some(v => Math.hypot(v[0] - p[0], v[1] - p[1]) < 1));
    return 0.5 + (shares(e.pts[0]) ? 0.12 : 0) - (shares(e.pts.at(-1)) ? 0.12 : 0);
  };
  // <<< experiment centerArrows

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
        return { aligned, before, after, extra, step: steps > 0 ? Math.min(base, (length - 60) / steps) : base };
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

  // text of an arrow: the sentence in short lines and, below it, the protocol
  const sentenceLines = e =>
      e.labels.length > 2
        ? [...wrapEven(e.labels[0], 19), `+${e.labels.length - 1}`]
        : e.labels.flatMap(s => wrapEven(s, 19)),
    protocolText = (e, isC4) => [...e.techs, ...(isC4 && e.dash ? ['async'] : [])].join(', ');

  // The blocks of the text of an arrow, each with its sentence and its protocol. Two sentences gathered in one arrow
  // are two blocks; with three or more there is only the first one and "+N". A protocol that both share is told once,
  // in a block of its own. A connection with no text only shows in its protocol
  const BLOCK_GAP = 8;
  const textBlocks = (e, isC4) => {
    const whole = [{ sentence: sentenceLines(e), tech: protocolText(e, isC4) }];
    if (e.labels.length !== 2) return whole;
    const parts = [...e.labels, '']
      .map(label => {
        const techs = [...new Set(e.rels.filter(r => (r.label || '') === label).map(r => r.tech))].filter(Boolean);
        return { label, techs };
      })
      .filter(p => p.label || p.techs.length);
    const same = parts.every(
        p => p.techs.length === parts[0].techs.length && p.techs.every(t => parts[0].techs.includes(t)),
      ),
      blocks = parts.map(p => ({
        sentence: p.label ? wrapEven(p.label, 19) : [],
        tech: same ? '' : protocolText({ techs: p.techs, dash: e.dash }, isC4),
      }));
    if (same) blocks.push({ sentence: [], tech: whole[0].tech });
    return blocks.filter(b => b.sentence.length || b.tech);
  };

  const protocolLines = tt =>
    tt
      ? ('[' + tt + ']')
          .split(', ')
          .flatMap((p, i, t) => {
            const x = p + (i < t.length - 1 ? ',' : '');
            return x.length > 24 ? wrapEven(x, 22) : [x];
          })
          .reduce((l, x) => {
            const u = l[l.length - 1];
            if (u && (u + ' ' + x).length <= 20) l[l.length - 1] = u + ' ' + x;
            else l.push(x);
            return l;
          }, [])
      : [];

  // The lines of a text of an arrow, each with whether it is of the protocol and the number of its block
  const textLines = blocks =>
      blocks.flatMap((b, i) =>
        [...b.sentence.map(t => [t, false]), ...protocolLines(b.tech).map(t => [t, true])].map(l => [...l, i]),
      ),
    // the height of those lines, with the spaces between blocks
    textHeight = lines => (lines.length ? lines.length * 18 + lines[lines.length - 1][2] * BLOCK_GAP : 0),
    // in a vertical drawing, a text of blocks is tall enough to reach the head of its arrow: room for the head
    headRoom = (lines, horizontal) => (!horizontal && lines.length && lines[lines.length - 1][2] ? 24 : 0);

  // The rectangles around each stretch of a line, to skip at once what is far from it: x0, y0, x1, y1 and the first point.
  // all is the rectangle around the whole line
  const STRETCH = 8;
  const stretchesOf = pts => {
    const list = [];
    for (let i = 0; i < pts.length; i += STRETCH) {
      const r = [pts[i][0], pts[i][1], pts[i][0], pts[i][1], i];
      for (let j = i + 1; j < pts.length && j < i + STRETCH; j++) {
        r[0] = Math.min(r[0], pts[j][0]);
        r[1] = Math.min(r[1], pts[j][1]);
        r[2] = Math.max(r[2], pts[j][0]);
        r[3] = Math.max(r[3], pts[j][1]);
      }
      list.push(r);
    }
    list.all = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of list)
      list.all = [
        Math.min(list.all[0], r[0]),
        Math.min(list.all[1], r[1]),
        Math.max(list.all[2], r[2]),
        Math.max(list.all[3], r[3]),
      ];
    return list;
  };
  // whether a point of the line passes the test. It only looks at the stretches that reach the rectangle, which must
  // have some slack around what the test accepts
  const someNear = (pts, stretches, x0, y0, x1, y1, test) => {
    const a = stretches.all;
    if (a[2] < x0 || a[0] > x1 || a[3] < y0 || a[1] > y1) return false;
    for (const r of stretches) {
      if (r[2] < x0 || r[0] > x1 || r[3] < y0 || r[1] > y1) continue;
      for (let i = r[4]; i < pts.length && i < r[4] + STRETCH; i++) if (test(pts[i])) return true;
    }
    return false;
  };

  // A box with no connection and no hint stays out of the layers: it takes a free spot and moves nobody.
  // When nothing is connected, the first three make the first row
  const looseBoxes = view => {
    const linkedOrHinted = new Set([
        ...view.hints.flatMap(d => [d.x, d.y, ...d.ys]),
        ...view.edges.flatMap(e => [e.a, e.b]),
      ]),
      inner = view.nodes.filter(n => !n.ext),
      unlinked = inner.filter(n => !linkedOrHinted.has(n.id));
    return unlinked.length === inner.length ? unlinked.slice(3) : unlinked;
  };
  const without = (view, loose) => ({ ...view, nodes: view.nodes.filter(n => !loose.includes(n)) });

  // With loose boxes, where the boxes of a level may be, without drawing any arrow: the two ways layout() can end. In
  // the first, the loose ones are missing and the others are in their places. The second is for when a loose box finds
  // no free spot. Without loose boxes, null
  function possibleBoxes(view, horizontal) {
    const loose = looseBoxes(view);
    if (!loose.length) return null;
    const bare = { ...view, onlyBoxes: true };
    return [layoutLayers(without(bare, loose), horizontal).nodes, layoutLayers(bare, horizontal).nodes];
  }

  // With view.onlyBoxes, the scene may come without the arrows, the frame and the bounds: only the boxes, in the same places
  function layout(view, horizontal) {
    const scene = arrange(view, horizontal);
    // the last thing, when nothing else will change the frame
    if (scene.frame && scene.edges) offFrame(scene, view);
    return scene;
  }

  // the rectangle around the head of an arrow: the tip and the ends of its two strokes
  const headOf = pts => {
    const [tx, ty] = pts[pts.length - 1],
      [fx, fy] = pts[Math.max(0, pts.length - 3)],
      angle = Math.atan2(ty - fy, tx - fx),
      p = [[tx, ty], ...[0.45, -0.45].map(a => [tx - 16 * Math.cos(angle + a), ty - 16 * Math.sin(angle + a)])],
      x = p.map(q => q[0]),
      y = p.map(q => q[1]);
    return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
  };

  // half the width of the letters of a text of an arrow. In C4 its font is narrower than emWidth counts
  const inkOf = (e, isC4) =>
    Math.max(
      0,
      ...e.text.map((t, j) => emWidth(t) * (isC4 ? (e.isTech[j] ? 11.5 : 13.5) : e.isTech[j] ? 12.5 : 15)),
    ) / 2;

  // the distance from a point to a stretch of a line
  const toSegment = (x, y, [ax, ay], [bx, by]) => {
    const dx = bx - ax,
      dy = by - ay,
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };

  // For a copy: where a text that moved goes on the line that the copy draws, or null if it has no clean spot there.
  // liked is where the copy would rather have it. It is kept apart from the arrows and the scene, which are only data
  const SPOTS = new WeakMap(),
    textSpot = (e, line, lines, size, liked) => SPOTS.get(e)?.(line, lines, size, liked);

  // A text over a side of the frame goes to another point of its own arrow, where it is whole on one side: outside if it
  // can, or else inside. It only goes to a clean spot, over no box, title, text, head or other arrow; the text of one of
  // two arrows between the same boxes may also lean on the side of its own. If there is no such spot, it stays. No other
  // text moves, and the bounds do not grow, which would change the size of the image and maybe its direction
  function offFrame(scene, view) {
    const { frame, nodes, edges, labelBoxes } = scene,
      isC4 = view.style === 'c4',
      [left, top, right, bottom] = frame,
      [bx, by, bw, bh] = scene.bounds,
      // in a level with nothing inside, the frame is a box with texts of its own
      empty = scene.own || nodes.every(n => n.ext),
      meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
      rect = (x, y, w, h) => [x - w, y - h, x + w, y + h],
      outside = r => !meet(r, [left - 2, top - 2, right + 2, bottom + 2]),
      inside = r => r[0] > left + 2 && r[2] < right - 2 && r[1] > top + 2 && r[3] < bottom - 2,
      blocked = nodes.map(n => [n.x - 7, n.y - 7, n.x + BOX_WIDTH + 13, n.y + BOX_HEIGHT + 13]),
      half = view.titleWidth / 2;
    if (!empty && scene.titleAt !== null)
      blocked.push(
        isC4
          ? rect(scene.titleAt + half, scene.titleBase - 29, half, 22)
          : rect(scene.titleAt, scene.titleBase + 33, half, 16),
      );
    blocked.push(...edges.map(e => headOf(e.pts)));
    const written = edges.filter(e => e.text.length),
      // the room a text needs: the one kept for it, or more when its letters are wide
      room = written.map((e, i) => Math.max(labelBoxes[i][2], inkOf(e, isC4) * 1.1 + 2));
    written.forEach((e, i) => {
      const label = labelBoxes[i],
        [x, y, , h] = label,
        w = room[i],
        seen = rect(x, y, inkOf(e, isC4) * (isC4 ? 0.9 : 1) - 1, h - 4);
      if (!meet(seen, frame) || (seen[0] > left && seen[2] < right && seen[1] > top && seen[3] < bottom)) return;
      const others = edges.filter(q => q !== e),
        paired = others.some(q => (q.a === e.a && q.b === e.b) || (q.a === e.b && q.b === e.a));
      // the spot for the middle of a text of half size w by h along a line, clear of the lines of the other arrows: the
      // nearest one to where the text is, outside the frame or inside it. Outside is preferred, unless it is more than
      // twice as far. On the screen the lines are those of the drawing; a copy draws some arrows another way, and gives
      // its own
      const search = (line, lines, [w, h], [x, y], copy, liked) => {
        // the nearest spot inside and the nearest outside, each with its distance
        const nearest = [];
        const attempt = (px, py, beside) => {
          const r = rect(px, py, w, h),
            out = +outside(r),
            far = Math.hypot(px - x, py - y);
          if ((!out && (empty || !inside(r))) || (nearest[out] && far >= nearest[out][0])) return;
          if (!copy && (r[0] < bx || r[1] < by || r[2] > bx + bw || r[3] > by + bh)) return;
          if (blocked.some(b => meet(r, b))) return;
          if (labelBoxes.some((l, j) => j !== i && meet(r, rect(l[0], l[1], room[j], l[3])))) return;
          if ((beside ? [line, ...lines] : lines).some(q => crossesRect(q, r))) return;
          nearest[out] = [far, px, py];
        };
        // a copy first keeps the spot of the screen, if its line passes there about as the one of the screen does. Or
        // else the one it likes, which it had before, if the text is not on the frame there, nor on another arrow, a
        // box, the title or a head
        if (copy) {
          const away = l => Math.min(...l.slice(1).map((q, j) => toSegment(x, y, l[j], q)));
          const through = Math.max(away(e.pts) + 4, h * 0.75);
          if (away(line) <= through) attempt(x, y, away(e.pts) > 10);
          const found = nearest[0] || nearest[1];
          if (found) return [found[1], found[2]];
          const r = liked && rect(...liked, w, h);
          const clear = r && !blocked.some(q => meet(r, q)) && !lines.some(q => crossesRect(q, r));
          if (clear && (outside(r) || inside(r))) return liked;
        }
        for (let j = 1; j < line.length; j++) {
          const [ax, ay] = line[j - 1],
            [zx, zy] = line[j],
            steps = Math.max(1, Math.ceil(Math.hypot(zx - ax, zy - ay) / 4));
          for (let k = 0; k < steps; k++) {
            const px = ax + ((zx - ax) * k) / steps,
              py = ay + ((zy - ay) * k) / steps;
            attempt(px, py, false);
            if (!paired) continue;
            // beside this stretch of its own line, without covering it
            const t = Math.hypot(zx - ax, zy - ay) || 1,
              nx = Math.abs(zy - ay) / t,
              ny = Math.abs(zx - ax) / t,
              d = w * nx + h * ny + 3,
              sx = (zx - ax) * (zy - ay) > 0 ? -1 : 1;
            for (const s of [-1, 1]) attempt(px + s * d * nx, py + s * d * ny * sx, true);
          }
        }
        const [within, without] = nearest,
          best = without && (!within || without[0] <= 2 * within[0]) ? without : within;
        return best ? [best[1], best[2]] : null;
      };
      const spot = search(
        e.pts,
        others.map(q => q.pts),
        [w, h],
        [x, y],
      );
      if (!spot) return;
      e.labelAt = [label[0], label[1]] = spot;
      // no longer where a text attached to its arrow would be: the copy to Excalidraw leaves it loose, at this spot
      e.beside = true;
      e.moved = true;
      SPOTS.set(e, (line, lines, size, liked) => search(line, lines, size, e.labelAt, true, liked));
    });
  }

  function arrange(view, horizontal) {
    // Nothing inside, but arrows between outer boxes, which would cross what the frame shows: a box that is not drawn
    // holds its place while they are routed, and the style draws there (scene.own)
    if (view.level && view.edges.length && view.nodes.every(n => n.ext)) {
      const hole = { id: view.level + '._', ext: 0, kind: 'service', title: '', description: '', tech: '', kids: 0 },
        scene = layoutLayers({ ...view, empty: true, nodes: [hole, ...view.nodes] }, horizontal);
      const at = scene.nodes.find(n => n.id === hole.id);
      scene.own = [at.x, at.y];
      scene.nodes = scene.nodes.filter(n => n !== at);
      return scene;
    }
    const loose = looseBoxes(view);
    if (!loose.length) return layoutLayers(view, horizontal);
    // the free spot of a loose box depends on where the arrows and their texts are: here the drawing is complete
    const whole = { ...view, onlyBoxes: false };
    const scene = layoutLayers(without(whole, loose), horizontal),
      margin = frameMargins(view.style === 'c4'),
      before = scene.frame,
      order = new Map(view.nodes.map((n, i) => [n.id, i]));
    for (const n of loose) {
      const v = findFreeSpot(scene, horizontal, margin, view);
      if (!v) return layoutLayers(whole, horizontal);
      const [x, y, frame] = v;
      scene.nodes.push({ ...n, x, y });
      if (frame) scene.frame = frame;
      scene.bounds = cover(scene.bounds, scene.frame || [x, y, x + BOX_WIDTH, y + BOX_HEIGHT]);
    }
    // the title was placed for the smaller frame: now that the frame has its final size, it is placed again
    if (scene.frame !== before) {
      Object.assign(scene, titleOf(view, scene.frame, false, scene.edges, scene.nodes));
      // placing it may make the frame wider
      scene.bounds = cover(scene.bounds, scene.frame);
    }
    scene.nodes.sort((a, b) => order.get(a.id) - order.get(b.id));
    return scene;
  }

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

  // whether a line goes through a rectangle
  const crossesRect = (pts, [x0, y0, x1, y1]) =>
    pts.some((p, i) => {
      const q = pts[i + 1] || p;
      // far from the rectangle: the calculation below is not needed
      if (
        (p[0] < x0 - 1 && q[0] < x0 - 1) ||
        (p[0] > x1 + 1 && q[0] > x1 + 1) ||
        (p[1] < y0 - 1 && q[1] < y0 - 1) ||
        (p[1] > y1 + 1 && q[1] > y1 + 1)
      )
        return false;
      let from = 0,
        to = 1;
      for (const [a, b, lo, hi] of [
        [p[0], q[0], x0, x1],
        [p[1], q[1], y0, y1],
      ]) {
        if (a === b) {
          if (a < lo || a > hi) return false;
          continue;
        }
        const [u, v] = [(lo - a) / (b - a), (hi - a) / (b - a)];
        from = Math.max(from, Math.min(u, v));
        to = Math.min(to, Math.max(u, v));
      }
      return from <= to;
    });

  // where the title of the frame goes: the x of its middle in Sketch, of its left end in C4. It slides along the border
  // until no arrow goes over it. In a frame too narrow for that, the frame grows to one side, if that side is free.
  // base is where the title is placed from, as titleBaseOf says
  function placeTitle(frame, width, isC4, base, edges, outer) {
    const half = width / 2,
      margin = 18,
      gap = 6,
      [top, bottom] = isC4 ? [base - 52, base - 6] : [base + 14, base + 50],
      first = frame[0] + margin + half,
      last = Math.max(first, frame[2] - margin - half),
      wanted = isC4 ? first : (frame[0] + frame[2]) / 2,
      covered = x => edges.filter(e => crossesRect(e.pts, [x - half - gap, top, x + half + gap, bottom])).length;
    const atWanted = covered(wanted);
    let best = wanted,
      least = atWanted;
    for (let x = first; atWanted && x <= last; x += 8) {
      const c = covered(x);
      if (c < least || (c === least && Math.abs(x - wanted) < Math.abs(best - wanted))) {
        best = x;
        least = c;
      }
    }
    if (least) {
      const options = [];
      for (const side of [2, 0])
        for (let d = 8; d < width + 2 * margin; d += 8) {
          const x = side ? frame[2] + d - margin - half : frame[0] - d + margin + half;
          if (covered(x)) continue;
          options.push([side, x, d]);
          break;
        }
      for (const [side, x, d] of options.sort((a, b) => a[2] - b[2])) {
        const grown = [...frame];
        grown[side] += side ? d : -d;
        if (
          outer.some(
            n =>
              n.x < grown[2] + 20 &&
              n.x + BOX_WIDTH > grown[0] - 20 &&
              n.y < grown[3] + 20 &&
              n.y + BOX_HEIGHT > grown[1] - 20,
          )
        )
          continue;
        frame[side] = grown[side];
        best = x;
        break;
      }
    }
    return isC4 ? best - half : best;
  }

  // the two spots of the title of a frame, over the arrows given
  const titleOf = (view, frame, empty, edges, nodes) => {
    const isC4 = view.style === 'c4',
      titleBase = frame && titleBaseOf(isC4, frame, empty),
      outer = nodes.filter(n => n.ext);
    return {
      titleBase,
      titleAt: frame && view.title ? placeTitle(frame, view.titleWidth, isC4, titleBase, edges, outer) : null,
    };
  };

  function layoutLayers(view, horizontal) {
    const nodeById = new Map(view.nodes.map(n => [n.id, n])),
      rankOf = new Map(),
      innerNodes = view.nodes.filter(n => !n.ext),
      out = new Map(innerNodes.map(n => [n.id, []])),
      wholeEdges = view.wholeEdges,
      allLinks = [...view.edges, ...wholeEdges],
      wholeOnlyIds = new Set(view.wholeOnly.map(p => p.id));
    for (const e of view.edges) if (!nodeById.get(e.a).ext && !nodeById.get(e.b).ext) out.get(e.a).push(e.b);
    const indegree = n => view.edges.filter(e => e.b === n.id && !nodeById.get(e.a).ext).length,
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
      between = view.edges.filter(e => depth.has(e.a) && depth.has(e.b)),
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
      isC4 = view.style === 'c4',
      verticalGap = Math.max(
        132,
        ...view.edges.map(e => {
          const lines = textLines(textBlocks(e, isC4));
          return textHeight(lines) + headRoom(lines, horizontal) + 24;
        }),
      ),
      mainGap = horizontal ? 196 : verticalGap,
      // room that the text of an arrow to the frame needs, beyond what is already there
      needed = Math.max(
        0,
        ...wholeEdges.map(e => {
          const lines = textLines(textBlocks(e, isC4));
          return horizontal
            ? Math.max(0, ...lines.map(([t, isTech]) => t.length * (isTech ? 7 : 8.4))) + 48
            : // the frame leaves less of the arrow than a box does: 4 more for the head
              textHeight(lines) + headRoom(lines, horizontal) + (headRoom(lines, horizontal) && 4) + 40;
        }),
      ),
      ex = wholeEdges.length ? Math.max(0, needed - (horizontal ? 166 : mainGap - 66)) : 0;
    const newCell = (r, d, n) => {
        const o = { r, s: d ? dummySize : size, d, n, p: 0, nb: [[], []] };
        layers[r].push(o);
        return o;
      },
      cellOf = new Map(view.nodes.map(n => [n.id, newCell(rankOf.get(n.id), 0, n)]));
    const es = view.edges.map(e => {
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
    const reindex = () => layers.forEach(l => l.forEach((o, i) => (o.i = i))),
      crossings = () => {
        let c = 0;
        layers.forEach(l => {
          const E = l.flatMap(o => o.nb[1].map(q => [o.i, q.i]));
          for (let i = 0; i < E.length; i++)
            for (let j = 0; j < i; j++) if ((E[i][0] - E[j][0]) * (E[i][1] - E[j][1]) < 0) c++;
        });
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
    for (let t = 0; t < 30; t++)
      (t % 2 ? [...layers].reverse() : layers).forEach(l => {
        const w = l.map(o => {
            const b = [...o.nb[0], ...o.nb[1]];
            const g = q => (o.d && q.d ? 6 : o.d || q.d ? 2 : 1);
            return b.length
              ? b.reduce((s, q) => s + q.p * g(q), 0) / b.reduce((s, q) => s + g(q), 0)
              : o.n && wholeOnlyIds.has(o.n.id) && innerNodes.length
                ? innerNodes.reduce((s, n) => s + cellOf.get(n.id).p, 0) / innerNodes.length
                : o.p;
          }),
          p = [];
        w.forEach((v, i) => (p[i] = i ? Math.max(v, p[i - 1] + (l[i - 1].s + l[i].s) / 2 + gap) : v));
        const sh = w.reduce((s, v, i) => s + v - p[i], 0) / w.length;
        l.forEach((o, i) => (o.p = p[i] + sh));
      });
    if (centerArrows) alignLayers(layers);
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
    es.filter(e => e.ch.length > 2)
      .sort((a, b) => a.ch.length - b.ch.length)
      .forEach(e => {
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
            (Math.abs(L - a.p) > 1 ? 40 : 0),
          ok = c.filter(L => isFree(L, e, e)).sort((x, y) => cost(x) - cost(y));
        const L = ok.length ? ok[0] : e.ch[1].p;
        e.L = L;
        e.ch.slice(1, -1).forEach(o => (o.p = L));
        lanes.push({ e, a: a.r, b: z.r, L });
        for (const o of [z, a])
          if (o.nb[0].length + o.nb[1].length === 1 && fits(o, L)) {
            o.p = L;
            break;
          }
      });
    // in C4 the arrow enters a person below the head; the figure goes up by as much, so the line is straight
    const lift = n => (isC4 && n.kind === 'person' ? 5 : 0);
    const rankStart = r =>
        r * (mainSize + mainGap) + (offset && r >= offset ? ex : 0) + (r > offset + lastRank ? ex : 0),
      toPoint = (m, c) => (horizontal ? [m, c] : [c, m]),
      nodes = view.nodes.map(n => {
        const o = cellOf.get(n.id),
          [x, y] = toPoint(rankStart(o.r), o.p - size / 2);
        return { ...n, x, y: y - (horizontal ? lift(n) : 0) };
      });
    // without hints, the boxes do not move anymore
    if (view.onlyBoxes && !view.hints.length) return { nodes, horizontal };
    // ports: spreads the arrows along the side of the box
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
      movePort = (x, d) => (x.e['p' + x.s] = x.o.p + d),
      isPerson = n => isC4 && n.kind === 'person';
    let swappable;
    if (centerArrows) {
      ports.forEach(l => centerPorts(l, portStep, movePort));
      swappable = [...ports.values()].flatMap(pairsOf);
    } else
      swappable = spreadPorts(
        [...ports.values()],
        () => [portStep, size],
        ({ ch, L }) =>
          isC4 &&
          Math.abs(ch[0].p - ch.at(-1).p) < 1 &&
          (ch.length === 2 || (Math.abs(L - ch[0].p) < 1 && ch.slice(1, -1).every(o => isClear(o)))),
        ({ ch }) => horizontal && (isPerson(ch[0].n) || isPerson(ch.at(-1).n)),
        movePort,
      );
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
    const boundsOf = a => [
      Math.min(...a.map(p => p[0])),
      Math.min(...a.map(p => p[1])),
      Math.max(...a.map(p => p[2])),
      Math.max(...a.map(p => p[3])),
    ];
    // the S shaped bend of Sketch from A to B, leaving and arriving along x, or along y when it goes down, with enough
    // points for a text to sit anywhere on it
    const sCurve = (A, B, down) => {
      const swap = ([x, y]) => (down ? [y, x] : [x, y]),
        n = Math.max(18, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 14));
      return curve(swap(A), swap(B), n).map(swap);
    };
    // with curved arrows in C4, a straight one that is not aligned becomes a curve, unless that runs into something
    const curvedC4 = isC4 && (view.curved ?? C4_CURVED),
      bend = (A, B, down, blocked) => {
        const cross = down ? 0 : 1;
        if (!curvedC4 || Math.abs(A[cross] - B[cross]) < 1) return null;
        const p = sCurve(A, B, down);
        return blocked(p) ? null : p;
      };
    // corners of an arrow that goes around boxes
    const corner = isC4 && !curvedC4 ? 6 : 30;
    // the same path around the boxes is asked for many times, when two ports swap and swap back
    const paths = new Map(),
      pathAround = (A, la, B, lb) => {
        const key = `${A} ${la} ${B} ${lb}`;
        if (!paths.has(key)) paths.set(key, routeAround(A, la, B, lb, nodes));
        return paths.get(key);
      };
    const inset = (n, v) => (isC4 ? (SHAPE_INSET[shapeOf(n.kind)] || [0, 0])[v] : 0),
      shadow = n => (n.kids && !isC4 ? 13 : 7),
      routes = [],
      makeEdge = (e, x) => ({
        a: e.a,
        b: e.b,
        dash: e.dash,
        rels: e.rels,
        ...x,
        blocks: textBlocks(e, isC4),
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
            if (a.e === b.e) continue;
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
            Math.max(n.y + BOX_HEIGHT / 2 + t, isC4 && n.kind === 'person' ? n.y + 84 : -1e9),
          ]
        : [n.x + BOX_WIDTH / 2 + t, l === 'b' ? n.y + BOX_HEIGHT + shadow(n) - inset(n, 1) : n.y - 7 + inset(n, 1)];
    let edges,
      frame = null;
    const inner = nodes.filter(n => !n.ext),
      empty = view.empty || !inner.length,
      frameAround = a => {
        const b = boundsOf(a),
          [left, top, right, bottom] = frameMargins(isC4, empty);
        return [b[0] - left, b[1] - top, b[2] + right, b[3] + bottom];
      },
      boxRect = n => [n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT],
      hasFrame = view.level || (innerNodes.length && nodes.some(n => n.ext));
    if (!view.hints.length) {
      routes.push(...es);
      const trace = e => {
        const f = e.ch[0],
          z = e.ch[e.ch.length - 1],
          v = horizontal ? 0 : 1,
          alt = (n, p, o) => (isC4 && horizontal && n.kind === 'person' ? Math.max(p, o.p) : p),
          A = [rankStart(f.r) + mainSize + shadow(f.n) - inset(f.n, v), alt(f.n, e.p1, f)],
          B = [rankStart(z.r) - 7 + inset(z.n, v), alt(z.n, e.p0, z)];
        let pts = isC4 ? straight(A, B) : curve(A, B),
          fx = e.L;
        if (e.ch.length > 2 && !isC4) {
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
        if (isC4) {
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
          if (e.ch.length > 2 && hits(pts)) {
            const u = rankStart(f.r + 1) - 12,
              v = rankStart(z.r - 1) + mainSize + 12,
              via = L => straight(A, [u, L], ...(Math.abs(L - B[1]) < 1 ? [] : [[v, L]]), B),
              options = [e.p0, e.p1, e.L].filter(L => L === e.L || isFree(L, e, e)).filter(L => !hits(via(L)));
            const length = L => Math.abs(L - A[1]) + Math.abs(L - B[1]) + crossingsWith(e, via(L)) * 220;
            const L = options.sort((a, b) => length(a) - length(b))[0] ?? e.L;
            pts = via(L);
            // the same way around, with a bend where the straight one has a corner
            if (curvedC4) {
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
      edges = es.map(e => {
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
          if (!centerArrows && Math.abs(q[1] - w[1]) < 24) q[1] = w[1] = (q[1] + w[1]) / 2;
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
      if (hasFrame) {
        const a = inner.map(boxRect);
        // an open box with nothing inside still shows its frame, with room for one box
        if (!a.length) {
          const c = nodes.length ? layers.flat().reduce((s, o) => s + o.p, 0) / nodes.length : 0,
            [x, y] = toPoint(rankStart(offset), c - size / 2);
          a.push([x, y, x + BOX_WIDTH, y + BOX_HEIGHT]);
        }
        const lo = rankStart(offset),
          hi = rankStart(lastRank + offset) + mainSize;
        edges.forEach(e =>
          e.pts.forEach(([x, y]) => {
            const m = horizontal ? x : y;
            if (m >= lo && m <= hi) a.push([x, y, x, y]);
          }),
        );
        frame = frameAround(a);
      }
    } else {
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
      if (view.onlyBoxes) return { nodes, horizontal };
      // each arrow leaves from the side that faces the other box
      const hits = (p, e, m) =>
        p.some(([x, y]) =>
          nodes.some(
            n =>
              n.id !== e.a &&
              n.id !== e.b &&
              x > n.x - m &&
              x < n.x + BOX_WIDTH + m &&
              y > n.y - m &&
              y < n.y + BOX_HEIGHT + m,
          ),
        );
      const connect = (A, la, B) => {
        if (isC4) return straight(A, B);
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
      const sides = new Map(),
        join = (n, l, o, e, k) => {
          const c = n.id + l;
          (sides.get(c) || sides.set(c, []).get(c)).push({ e, k, l, v: l === 'r' || l === 'l' ? o.y : o.x });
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
            return isC4 && Math.abs(p[k] - q[k]) < 1 && !hits(connect(p, e.sideA, q), e, 10);
          }),
        ),
        groups = [...sides.values()],
        stepOf = g => (isSideways(g[0].l) ? 30 : 52);
      groups.forEach(g => g.sort((a, b) => a.v - b.v));
      if (centerArrows) {
        groups.forEach(g => centerPorts(g, stepOf(g), (x, d) => (x.e[x.k] = d)));
        swappable = groups.flatMap(pairsOf);
      } else
        swappable = spreadPorts(
          groups,
          g => [stepOf(g), isSideways(g[0].l) ? BOX_HEIGHT : BOX_WIDTH],
          e => aligned.has(e),
          e => isSideways(e.sideA) && (isPerson(e.na) || isPerson(e.nb)),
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
          const k = pathAround(A, e.sideA, B, e.sideB);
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
      edges = routes.map(e => makeEdge(e, { pts: e.pts, elbow: e.elbow, long: e.long, bent: e.bent }));
    }
    const { titleBase, titleAt } = titleOf(view, frame, empty, edges, nodes);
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
        if (gapTo[l] > 10)
          for (const t of centerArrows && !wholeEdges.some(q => q !== e && (q.a === n.id || q.b === n.id))
            ? [0]
            : [0, 28, -28, 54, -54, 80, -80]) {
            const h = l === 'r' || l === 'l';
            if (h && Math.abs(t) > 60) continue;
            const A = port(n, l, t),
              B = onFrame(l, A[h ? 1 : 0]),
              p =
                isC4 || Math.abs(A[h ? 1 : 0] - B[h ? 1 : 0]) < 1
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
                q = routeAround(A, l, B, { r: 'l', l: 'r', b: 't', t: 'b' }[f], nodes);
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
    const labels = [];
    // the texts of the arrows avoid the title of the frame
    if (titleAt !== null)
      labels.push(
        isC4
          ? [titleAt + view.titleWidth / 2, titleBase - 29, view.titleWidth / 2, 22]
          : [titleAt, titleBase + 33, view.titleWidth / 2, 16],
      );
    const firstLabel = labels.length;
    // label: the most central point of the line that hits no box, label or other line.
    // When the line is crowded, or there is another arrow between the same boxes, it may sit beside the line
    const labelsOverlap = (a, b) => Math.abs(a[0] - b[0]) < a[2] + b[2] - 3 && Math.abs(a[1] - b[1]) < a[3] + b[3] - 3;
    const stretches = new Map(edges.map(e => [e, stretchesOf(e.pts)]));
    edges.forEach(e => {
      // for each line of the text: whether it is of the protocol, and how far the space between blocks moves it
      const lines = textLines(e.blocks);
      e.text = lines.map(l => l[0]);
      e.isTech = lines.map(l => l[1]);
      e.shift = lines.map(l => (l[2] - lines[lines.length - 1][2] / 2) * BLOCK_GAP);
    });
    const placeLabel = (e, i) => {
      const w = Math.max(0, ...e.text.map((t, i) => t.length * (e.isTech[i] ? 3.5 : 4.2))) + 6,
        h = e.text.length * 9 + 3 + (e.shift[e.shift.length - 1] || 0),
        // in the second try, two texts that only touch are fine, as in labelsOverlap
        slack = isC4 && !centerArrows && i !== undefined ? 3 : 0,
        al = [0];
      e.pts.forEach((p, i) => {
        if (i) al.push(al[i - 1] + Math.hypot(p[0] - e.pts[i - 1][0], p[1] - e.pts[i - 1][1]));
      });
      const middle = al[al.length - 1] * (centerArrows ? labelTarget(e, edges) : 0.5) || 1;
      let best = 1e9;
      // in a vertical drawing, the head of a gathered arrow, which its taller text could hide: the tip and the ends of
      // its two strokes
      const head = !horizontal && e.shift[e.shift.length - 1] ? headOf(e.pts) : null;
      const parent = edges.filter(q => q !== e && ((q.a === e.a && q.b === e.b) || (q.a === e.b && q.b === e.a))),
        cost = (x, y, c) => {
          for (const n of nodes) {
            const a = Math.min(x + w, n.x + BOX_WIDTH + 3) - Math.max(x - w, n.x - 3),
              b = Math.min(y + h, n.y + BOX_HEIGHT + 3) - Math.max(y - h, n.y - 3);
            if (a > 0 && b > 0) c += 300 + Math.min(a, b) * 20;
          }
          if (e.whole) {
            const a = Math.min(x + w, frame[2]) - Math.max(x - w, frame[0]),
              b = Math.min(y + h, frame[3]) - Math.max(y - h, frame[1]);
            if (a > 0 && b > 0) c += 60 + Math.min(a, b) * 4;
          }
          // worse than a spot beside the line or over a line, better than over another text or a box
          if (head && x - w < head[2] && x + w > head[0] && y - h < head[3] && y + h > head[1]) c += 40;
          for (const l of labels)
            if (Math.abs(l[0] - x) < l[2] + w - slack && Math.abs(l[1] - y) < l[3] + h - slack)
              c += 60 + Math.min(l[2] + w - Math.abs(l[0] - x), l[3] + h - Math.abs(l[1] - y));
          const under = p => Math.abs(p[0] - x) < w && Math.abs(p[1] - y) < h;
          for (const q of edges) {
            // it only grows: a spot that is already not the best one needs no more counting
            if (c >= best) break;
            if (q !== e && someNear(q.pts, stretches.get(q), x - w - 1, y - h - 1, x + w + 1, y + h + 1, under)) {
              c += parent.includes(q) || curvedC4 ? 20 : 5;
              // curves come closer to the texts of one another: with them, a line through the middle of a text is worse
              const through = p => Math.abs(p[0] - x) < w * 0.7 && Math.abs(p[1] - y) < h;
              if (curvedC4 && someNear(q.pts, stretches.get(q), x - w, y - h, x + w, y + h, through)) c += 20;
            }
          }
          return c;
        };
      e.beside = false;
      const attempt = (x, y, c, outer) => {
        if (c < best && (c = cost(x, y, c)) < best) {
          best = c;
          e.labelAt = [x, y];
          e.beside = outer;
        }
      };
      e.pts.forEach(([x, y], i) => attempt(x, y, (Math.abs(al[i] - middle) / middle) * 3, false));
      if (e.text.length && best > 12)
        e.pts.forEach(([x, y], i) => {
          if (!i || i === e.pts.length - 1) return;
          const c = 12 + (Math.abs(al[i] - middle) / middle) * 3;
          // leans on the side without covering its own line
          const [p, q] = [e.pts[i - 1], e.pts[i + 1]],
            t = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
            nx = Math.abs(q[1] - p[1]) / t,
            ny = Math.abs(q[0] - p[0]) / t,
            k = w * nx + h * ny + 3,
            sx = (q[0] - p[0]) * (q[1] - p[1]) > 0 ? -1 : 1;
          for (const d of [-1, 1]) attempt(x + d * k * nx, y + d * k * ny * sx, c, true);
        });
      const r = [...e.labelAt, w, h];
      if (i === undefined) labels.push(r);
      else labels[i] = r;
    };
    edges.forEach(e => placeLabel(e));
    // the first labels were placed without knowing about the last ones: a label over another looks for a spot again
    for (let t = 0, m = true; t < 3 && m; t++) {
      m = false;
      edges.forEach((e, k) => {
        const i = firstLabel + k,
          a = labels[i],
          count = r =>
            labels.filter(
              (q, j) => j !== i && (j < firstLabel || edges[j - firstLabel].text.length) && labelsOverlap(q, r),
            ).length;
        if (!e.text.length || !count(a)) return;
        const n = count(a),
          v = [e.labelAt, e.beside];
        labels[i] = [1e7, 1e7, 0, 0];
        placeLabel(e, i);
        if (count(labels[i]) < n) m = true;
        else {
          labels[i] = a;
          [e.labelAt, e.beside] = v;
        }
      });
    }
    const nb = nodes.map(boxRect);
    const all = [...nb, ...edges.flatMap(e => e.pts.map(p => [p[0], p[1], p[0], p[1]]))];
    if (frame) all.push(frame);
    edges.forEach((e, i) => {
      if (!e.text.length) return;
      const [x, y, w, h] = labels[firstLabel + i],
        m = e.beside ? 0 : 16;
      all.push([x - w + m, y - h + m, x + w - m, y + h - m]);
    });
    const b = all.length ? boundsOf(all) : [0, 0, BOX_WIDTH, BOX_HEIGHT];
    return {
      nodes,
      edges,
      frame,
      titleAt,
      titleBase,
      horizontal,
      verticalGap,
      labelBoxes: edges.map((e, i) => (e.text.length ? labels[firstLabel + i] : null)).filter(Boolean),
      hints: view.hints,
      bounds: [b[0] - 20, b[1] - 20, b[2] - b[0] + 40, b[3] - b[1] + 40],
    };
  }

  Object.assign(Arc23, { layout, possibleBoxes, crossesRect, textSpot });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
