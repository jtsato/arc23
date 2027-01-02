// The arrows between two boxes outside the frame, and the ones between a box inside it and the frame itself. They come last,
// over the finished drawing, and move nothing in it: each one goes around the boxes, the texts and the frame, in right
// angles, and finds a place for its own text.
(Arc23 => {
  const {
    BOX_WIDTH,
    BOX_HEIGHT,
    BORDER_ROOM,
    pathQueue,
    countCrossings,
    densify,
    roundCorners,
    arrowTools,
    writtenLines,
    textRoom,
    inkOf,
    headOf,
    crossesRect,
    boundsOf,
    belongsTo,
    along,
  } = Arc23;

  // how far from its box an arrow may turn, where it passes beside the frame, and how near it gets to another box, to a
  // text and to other arrows
  const STUB = 34,
    FRAME_LANE = 24,
    BOX_ROOM = 14,
    TEXT_ROOM = 6,
    LINE_ROOM = 12,
    LANE_STEP = 5,
    INNER_STEP = 9,
    MOST_STEP = 18,
    MOST_LANES = 160,
    // inside the frame: how far from it a line ends and makes its last turn, and how near a line beside it and a text get
    FRAME_GAP = 7,
    FRAME_STUB = 30,
    FRAME_BESIDE = 12,
    FRAME_TEXT = 3;
  // what each thing costs, in px of path
  const TURN = 60,
    CROSSING = 500,
    // each px beside another arrow, and inside the frame, when there is no way around it
    BESIDE = 4,
    INSIDE = 3,
    CROWDED = 200,
    // a text over a box or another text, over the border of the frame or a head, and over the line of another arrow
    COVERED = 2000,
    ON_BORDER = 1200,
    OVER_LINE = 400,
    // a text beside its line, and one as near to the name of the frame as this
    BESIDE_LINE = 120,
    NEAR_NAME = 300,
    NAME_ROOM = 24;

  const SIDES = { r: [1, 0], b: [0, 1], l: [-1, 0], t: [0, -1] },
    // as the numbers of the directions of the search
    WAYS = Object.values(SIDES),
    isLevel = l => l === 'r' || l === 'l';

  const wider = ([x0, y0, x1, y1], d) => [x0 - d, y0 - d, x1 + d, y1 + d],
    meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
    boxOf = n => [n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT],
    // all that is beyond a line d px inside the frame, side by side
    beyond = ([x0, y0, x1, y1], d) => [
      [-1e6, -1e6, x0 + d, 1e6],
      [x1 - d, -1e6, 1e6, 1e6],
      [-1e6, -1e6, 1e6, y0 + d],
      [-1e6, y1 - d, 1e6, 1e6],
    ],
    rectOf = ([x, y, w, h]) => [x - w, y - h, x + w, y + h],
    isWithin = ([x, y], r) => x > r[0] && x < r[2] && y > r[1] && y < r[3],
    reachOf = pts => boundsOf(pts.map(([x, y]) => [x, y, x, y])),
    // what is asked many times of a line, which never changes
    kept = f => {
      const known = new WeakMap();
      return p => {
        if (!known.has(p)) known.set(p, f(p));
        return known.get(p);
      };
    };

  // without the points in the middle of a straight stretch
  const corners = p =>
    p.filter((c, i) => {
      const a = p[i - 1],
        b = p[i + 1];
      return !a || !b || ![0, 1].some(k => Math.abs(a[k] - c[k]) < 0.01 && Math.abs(b[k] - c[k]) < 0.01);
    });
  // the same for a line at any angle, with its reach: far fewer points to look at, on the same line
  const thinned = kept(p => {
    const pts = p.filter((c, i) => {
      const a = p[i - 1],
        b = p[i + 1];
      return !a || !b || Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 0.01;
    });
    return { pts, reach: reachOf(pts) };
  });

  // Where an arrow may leave each side of a box: the point of the arrow, the one where it may first turn, and its cost
  const portsOf = (n, port, ends) =>
    Object.entries(SIDES).flatMap(([l, [u, v]]) =>
      (isLevel(l) ? [0, 28, -28, 54, -54] : [0, 36, -36, 72, -72]).flatMap((t, i, all) => {
        const at = port(n, l, t);
        // the side of a person takes no arrow above its shoulders
        if (all.slice(0, i).some(q => Math.hypot(...port(n, l, q).map((c, k) => c - at[k])) < 1)) return [];
        const [x0, y0, x1, y1] = boxOf(n),
          out = isLevel(l) ? [u > 0 ? x1 + STUB : x0 - STUB, at[1]] : [at[0], v > 0 ? y1 + STUB : y0 - STUB],
          crowd = ends.some(q => Math.hypot(q[0] - at[0], q[1] - at[1]) < 20);
        return [{ side: l, at, out, cost: Math.abs(t) * 0.4 + (crowd ? CROWDED : 0) }];
      }),
    );

  // The cheapest path in right angles from one of the ports to another. walls are the rectangles it does not enter, lines
  // the arrows already there, and lanes where it may pass besides, on each axis. The frame is hidden, when it is one of the
  // walls, or else inside costs more. Gives its points and its cost, or null
  function search(from, to, walls, lines, lanes, { hidden, inside }) {
    const axis = k => {
        const ports = [...from, ...to].map(p => p.out[k]);
        let last = -Infinity;
        // two lanes side by side are one, and the time goes with the square of them
        const apart = [...lanes[k]].sort((a, b) => a - b).filter(v => v - last >= LANE_STEP && (last = v, true));
        return Float64Array.from(new Set([...ports, ...apart])).sort();
      },
      X = axis(0),
      Y = axis(1),
      nx = X.length,
      ny = Y.length,
      // the steps to the right of a point and below it: whether something is in the way, and what they cost besides
      blocked = [new Uint8Array(nx * ny), new Uint8Array(nx * ny)],
      extra = [new Float64Array(nx * ny), new Float64Array(nx * ny)],
      // the first value of a sorted list larger than v
      after = (l, v) => {
        let lo = 0,
          hi = l.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (l[mid] > v) hi = mid;
          else lo = mid + 1;
        }
        return lo;
      };
    for (const [x0, y0, x1, y1] of walls) {
      const i0 = after(X, x0),
        j0 = after(Y, y0);
      for (let j = j0; j < ny && Y[j] < y1; j++)
        for (let i = Math.max(0, i0 - 1); i < nx && X[i] < x1; i++) blocked[0][j * nx + i] = 1;
      for (let i = i0; i < nx && X[i] < x1; i++)
        for (let j = Math.max(0, j0 - 1); j < ny && Y[j] < y1; j++) blocked[1][j * nx + i] = 1;
    }
    for (const pts of lines)
      for (let s = 1; s < pts.length; s++) {
        const p = pts[s - 1],
          q = pts[s];
        // where the path does not go, there is nothing to cross
        if (hidden && isWithin(p, hidden) && isWithin(q, hidden)) continue;
        for (const k of [0, 1]) {
          // the lines of the grid along k that this stretch crosses, or goes beside
          const [L, M] = k ? [Y, X] : [X, Y],
            o = 1 - k,
            low = Math.min(p[o], q[o]),
            high = Math.max(p[o], q[o]),
            put = (m, v, cost) => {
              const i = after(L, v) - 1;
              if (i >= 0 && i < L.length - 1) extra[k][k ? i * nx + m : m * nx + i] += cost;
            };
          for (let m = after(M, low - LINE_ROOM); m < M.length && M[m] < high + LINE_ROOM; m++) {
            const v = M[m];
            if (v > low && v <= high) put(m, p[k] + ((q[k] - p[k]) * (v - p[o])) / (q[o] - p[o]), CROSSING);
            put(m, (p[k] + q[k]) / 2, BESIDE * Math.abs(q[k] - p[k]));
          }
        }
      }
    if (inside)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const within = (v, a, z) => v > a && v < z,
            [x0, y0, x1, y1] = inside;
          if (within(Y[j], y0, y1) && i < nx - 1 && within((X[i] + X[i + 1]) / 2, x0, x1)) extra[0][j * nx + i] += INSIDE * (X[i + 1] - X[i]);
          if (within(X[i], x0, x1) && j < ny - 1 && within((Y[j] + Y[j + 1]) / 2, y0, y1)) extra[1][j * nx + i] += INSIDE * (Y[j + 1] - Y[j]);
        }
    const stateOf = ({ out: [x, y] }, way) => ((after(Y, y) - 1) * nx + after(X, x) - 1) * 4 + way,
      wayOf = l => Object.keys(SIDES).indexOf(l),
      dist = new Float64Array(nx * ny * 4).fill(Infinity),
      before = new Int32Array(nx * ny * 4).fill(-1),
      first = new Map(),
      last = new Map(),
      // what is still to go, at least: the search looks first towards the other box
      goal = to.length && boundsOf(to.map(({ out: [x, y] }) => [x, y, x, y])),
      ahead = v => {
        const x = X[v % nx],
          y = Y[(v / nx) | 0];
        return Math.max(goal[0] - x, 0, x - goal[2]) + Math.max(goal[1] - y, 0, y - goal[3]);
      };
    if (!from.length || !to.length) return null;
    pathQueue.empty();
    for (const p of from) {
      const s = stateOf(p, wayOf(p.side));
      if (p.cost >= dist[s]) continue;
      dist[s] = p.cost;
      first.set(s, p);
      pathQueue.push(p.cost + ahead(s >> 2), s);
    }
    for (const p of to) last.set(stateOf(p, wayOf(p.side) ^ 2), p);
    const done = new Uint8Array(nx * ny * 4);
    let best = Infinity,
      end = -1;
    for (let s = pathQueue.pop(); s >= 0; s = pathQueue.pop()) {
      if (done[s]) continue;
      done[s] = 1;
      const c = dist[s];
      if (c + ahead(s >> 2) >= best) break;
      if (last.has(s) && c + last.get(s).cost < best) [best, end] = [c + last.get(s).cost, s];
      const v = s >> 2,
        way = s & 3,
        i = v % nx,
        j = (v - i) / nx;
      for (let t = 0; t < 4; t++) {
        if ((t ^ 2) === way) continue;
        let next = v,
          cost = c + TURN;
        if (t === way) {
          const [u, w] = WAYS[t],
            [p, q] = [i + u, j + w];
          if (p < 0 || q < 0 || p >= nx || q >= ny) continue;
          const step = Math.min(j, q) * nx + Math.min(i, p),
            k = u ? 0 : 1;
          if (blocked[k][step]) continue;
          cost = c + Math.abs(X[p] - X[i]) + Math.abs(Y[q] - Y[j]) + extra[k][step];
          next = q * nx + p;
        }
        const n = next * 4 + t;
        if (cost >= dist[n]) continue;
        dist[n] = cost;
        before[n] = s;
        pathQueue.push(cost + ahead(next), n);
      }
    }
    if (end < 0) return null;
    const points = [last.get(end).at];
    let s = end;
    for (; ; s = before[s]) {
      const v = s >> 2;
      // a turn is a step that stays in the same point
      if (before[s] >> 2 !== v) points.unshift([X[v % nx], Y[(v - (v % nx)) / nx]]);
      if (before[s] < 0) break;
    }
    return { points: corners([first.get(s).at, ...points]), cost: best };
  }

  // The best spot for the text of an arrow with such a path: on it or, with no room there, beside it
  function spotFor(e, line, [w, h], text, { boxes, texts, border, heads, lines }) {
    if (!e.text.length) return { cost: 0, at: line[line.length >> 1], beside: false };
    const { pts, reach } = thinned(line),
      far = wider(reach, 2 * (w + h) + 8),
      near = r => meet(r, far),
      others = lines.map(thinned).filter(q => near(wider(q.reach, 1))),
      all = [pts, ...others.map(q => q.pts)],
      reaches = [reach, ...others.map(q => wider(q.reach, 1))],
      covered = [...boxes.map(r => wider(r, 4)), ...texts].filter(near),
      // what is not as bad to cover: the border of the frame and the heads
      spoiled = [...border, headOf(line), ...heads.filter(near)],
      length = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) || 1,
      seen = Math.max(4, inkOf(e, text) * text.seen - 1),
      spots = [];
    let best = { cost: Infinity },
      gone = 0,
      from = pts[0];
    along(pts, 12, (x, y, move, across) => {
      gone += Math.hypot(x - from[0], y - from[1]);
      from = [x, y];
      const away = Math.abs(gone / length - 0.5) * 40;
      // on a short stretch it would hide all of the line
      spots.push({ at: from, beside: false, cost: away + (length < 2 * across([h, w]) + 50 ? 120 : 0) });
      for (const side of [-1, 1]) spots.push({ at: move(side * (across([w, h]) + 4)), beside: true, cost: away + 50 });
    });
    // the best ones first: most of the others then cost more than one already found
    for (const { at, beside, cost } of spots.sort((a, b) => a.cost - b.cost)) {
      if (cost >= best.cost) break;
      const [x, y] = at,
        r = [x - w, y - h, x + w, y + h];
      if (beside && crossesRect(pts, r)) continue;
      let c = cost;
      for (const q of covered) if (meet(r, q)) c += COVERED;
      for (const q of spoiled) if (meet(r, q)) c += ON_BORDER;
      for (let i = 1; i < all.length && c < best.cost; i++) if (meet(reaches[i], r) && crossesRect(all[i], r)) c += OVER_LINE;
      if (c >= best.cost) continue;
      // never where it would be read as the text of another arrow
      if (!belongsTo(0, all, reaches, [x - seen, y - h + 4, x + seen, y + h - 4])) c += OVER_LINE;
      if (c < best.cost) best = { cost: c, at, beside };
    }
    return best;
  }

  // The text of an arrow from a box to the frame reads better on its line than beside it and, away from the name of the frame,
  // it is not taken for a part of it
  const readingCost = (beside, rect, titleBox) => (beside ? BESIDE_LINE : 0) + (titleBox && meet(rect, wider(titleBox, NAME_ROOM)) ? NEAR_NAME : 0);

  // Draws the arrows between two boxes outside the frame or, with inner, the ones between a box inside it and the frame. Of
  // these, known has the points of each one, if they were already found, and isQuick only looks for the straight ones: false
  // when there is none for an arrow
  function route(scene, view, inner, { known, isQuick } = {}) {
    const { nodes, edges, frame } = scene,
      { text } = view.style.arrows,
      tools = arrowTools(view, nodes),
      byId = new Map(nodes.map(n => [n.id, n])),
      boxes = nodes.map(boxOf),
      written = edges.filter(e => e.text.length),
      texts = scene.labelBoxes.map((l, i) => rectOf([l[0], l[1], Math.max(l[2], inkOf(written[i], text) + 2), l[3]])),
      lines = edges.map(e => e.pts),
      heads = lines.map(headOf),
      ends = lines.flatMap(p => [p[0], p.at(-1)]),
      isOut = r => !frame || !(r[0] > frame[0] && r[1] > frame[1] && r[2] < frame[2] && r[3] < frame[3]),
      around = [...boxes, ...(frame ? [frame] : [])],
      outside = frame ? [wider(frame, FRAME_TEXT)] : [],
      inside = frame ? beyond(frame, FRAME_TEXT) : [],
      reach = [];
    if (scene.titleBox) texts.push(scene.titleBox);
    // finds the way of each arrow, and adds it to the drawing
    const draw = (asked, kind, waysOf, border) => {
      const e = tools.makeEdge(asked, kind);
      Object.assign(e, writtenLines(e.blocks));
      const [w0, h] = textRoom(e),
        w = Math.max(w0, inkOf(e, text) * 1.1 + 2),
        found = [],
        take = (points, cost) => {
          const long = points.length > 2,
            pts = long ? densify(roundCorners(points, tools.corner)) : tools.straight(...points),
            spot = spotFor(e, pts, [w, h], text, { boxes, texts, border, heads, lines });
          let reading = 0;
          if (kind.inner && e.text.length) {
            const r = rectOf([...spot.at, w, h]),
              end = points[e.a === view.level ? 0 : points.length - 1];
            // one to the frame rather crosses another arrow than has its text over it
            reading = readingCost(spot.beside, r, scene.titleBox) + (spot.cost < OVER_LINE ? 0 : COVERED);
            // and its text may need the room of a side where the arrow does not arrive
            view.arrowRoom?.forEach((room, k) => {
              const depth = k < 2 ? 1 : -1,
                isEnd = Math.abs(end[k % 2] - frame[k]) < FRAME_GAP + 1;
              if (!isEnd && depth * (r[k] - frame[k]) < room + FRAME_TEXT) reading += room;
            });
          }
          found.push({ pts, elbow: points, long, spot, cost: cost + spot.cost + reading });
        };
      waysOf(e, [w, h], found, take);
      if (!found.length) return false;
      const { pts, elbow, long, spot } = found.reduce((x, y) => (y.cost < x.cost ? y : x));
      Object.assign(e, { pts, elbow, long, bent: false, labelAt: spot.at, beside: spot.beside });
      edges.push(e);
      lines.push(pts);
      heads.push(headOf(pts));
      ends.push(pts[0], pts.at(-1));
      reach.push(reachOf(pts));
      if (!e.text.length) return true;
      scene.labelBoxes.push([...spot.at, w, h]);
      texts.push(rectOf([...spot.at, w, h]));
      reach[reach.length - 1] = boundsOf([reach.at(-1), texts.at(-1)]);
      return true;
    };

    // Between a box and the frame around it: from any side of the box to any side of the frame
    const toFrame = (e, [w, h], found, take) => {
      if (known) return take(known.shift(), 0);
      const isOut = e.a === view.level,
        n = byId.get(isOut ? e.b : e.a),
        // it is looked for from the box, whichever way it points
        keep = (points, cost) => take(isOut ? [...points].reverse() : points, cost),
        wide = boxes.map(r => wider(r, BOX_ROOM - 1)),
        others = wide.filter((_, i) => nodes[i] !== n),
        wideTexts = texts.map(r => wider(r, TEXT_ROOM)),
        limits = beyond(frame, FRAME_BESIDE - 1),
        closed = [...others, ...wideTexts],
        isFree = stub => !closed.some(r => meet(stub, r)),
        endOn = (l, v) => {
          const k = isLevel(l) ? 0 : 1,
            far = l === 'r' || l === 'b',
            at = (d, p = [v, v]) => ((p[k] = far ? frame[k + 2] - d : frame[k] + d), p);
          return { at: at(FRAME_GAP), out: at(FRAME_STUB) };
        },
        ports = portsOf(n, tools.port, ends),
        rooms = view.arrowRoom ?? [0, 0, 0, 0],
        sideOf = { l: 0, t: 1, r: 2, b: 3 },
        // what it takes to arrive at a side of the frame that has room only for these arrows, or that other ones cross at an angle
        priceOf = l => rooms[sideOf[l]] + (scene.angled?.includes(sideOf[l]) ? CROWDED : 0);
      // straight ones, from the cheapest: how good the place of a text is takes longer to see, and only makes them cost more
      const near = lines.map(thinned),
        straight = ports
          .flatMap(({ side, at, cost }) => {
            const { at: end } = endOn(side, at[isLevel(side) ? 1 : 0]),
              points = [at, end],
              reach = wider(reachOf(points), 1);
            if (!isFree(reachOf(points))) return [];
            const pts = tools.straight(...points),
              crossed = lines.reduce((sum, l, i) => (meet(wider(near[i].reach, 1), reach) ? sum + countCrossings(pts, l) : sum), 0),
              price = priceOf(side);
            return [{ points, price, cost: price + cost + Math.hypot(end[0] - at[0], end[1] - at[1]) + crossed * CROSSING }];
          })
          .sort((a, b) => a.cost - b.cost);
      let easiest = Infinity;
      for (const { points, price, cost } of straight) {
        if (found.some(f => f.cost <= cost)) break;
        keep(points, cost);
        if (found.at(-1).spot.cost < OVER_LINE) easiest = Math.min(easiest, found.at(-1).cost - price);
      }
      const isGood = () => found.some(({ spot }) => spot.cost < OVER_LINE);
      if (isQuick || easiest < CROSSING) return;
      // two lanes side by side are one
      const lanes = [0, 1].map(k => {
          const size = k ? h : w,
            // in a large level a few px of a lane are not seen, and the search takes as long as there are lanes
            step = Math.max(INNER_STEP, Math.min(MOST_STEP, (frame[k + 2] - frame[k]) / MOST_LANES)),
            beside = (r, d) => [r[k] - d, r[k + 2] + d];
          return [
            ...boxes.flatMap(r => [...beside(r, STUB), ...beside(r, BOX_ROOM), ...beside(r, size + 8)]),
            ...texts.flatMap(r => beside(r, TEXT_ROOM + 4)),
            ...lines.flatMap(p => beside(reachOf(p), LINE_ROOM + 6)),
            ...beside(frame, -FRAME_BESIDE),
            ...beside(frame, -size - 12),
            (frame[k] + frame[k + 2]) / 2,
          ]
            .filter(v => v > frame[k] + FRAME_BESIDE - 1 && v < frame[k + 2] - FRAME_BESIDE + 1)
            .sort((a, b) => a - b)
            .filter((v, i, all) => !i || Math.floor(v / step) !== Math.floor(all[i - 1] / step));
        }),
        starts = ports.filter(({ at, out }) => isFree(reachOf([at, out])) && !limits.some(r => meet(reachOf([at, out]), r))),
        // it arrives at a side of the frame as at the opposite side of a box
        across = { r: 'l', l: 'r', t: 'b', b: 't' },
        stops = Object.keys(SIDES).flatMap(l => {
          const k = isLevel(l) ? 0 : 1,
            side = sideOf[l],
            room = rooms[side],
            // all that is near this side, which is little
            strip = [-1e6, -1e6, 1e6, 1e6];
          if (side < 2) strip[k + 2] = frame[k] + Math.max(room, FRAME_STUB) + w + BOX_ROOM;
          else strip[k] = frame[k + 2] - Math.max(room, FRAME_STUB) - w - BOX_ROOM;
          const walls = [...wide, ...wideTexts].filter(r => meet(r, strip)),
            heads = ends.filter(p => isWithin(p, strip)),
            // a text that would be over another arrow in the room that there is for it
            passing = room && e.text.length ? near.filter(q => meet(wider(q.reach, 1), strip)) : [],
            middle = side < 2 ? frame[k] + room / 2 : frame[k + 2] - room / 2;
          return lanes[1 - k].flatMap(v => {
            const { at, out } = endOn(l, v),
              stub = reachOf([at, out]),
              [x, y] = k ? [v, middle] : [middle, v],
              text = [x - w, y - h, x + w, y + h];
            if (walls.some(r => meet(stub, r))) return [];
            const crowd = heads.some(q => Math.hypot(q[0] - at[0], q[1] - at[1]) < 20),
              isOver = passing.some(q => meet(wider(q.reach, 1), text) && crossesRect(q.pts, text));
            return [{ side: across[l], at, out, cost: priceOf(l) + (crowd ? CROWDED : 0) + (isOver ? OVER_LINE : 0) }];
          });
        }),
        go = (from, walls) => {
          const path = search(from, stops, [...boxes.map(r => wider(r, BOX_ROOM)), ...walls, ...limits], lines, lanes, {});
          if (path) keep(path.points, path.cost);
        },
        walls = wideTexts;
      go(starts, walls);
      if (!isGood()) for (const l of Object.keys(SIDES)) go(starts.filter(p => p.side === l), walls);
      if (!found.length) go(starts, []);
      // with everything in the way, straight down or up
      if (!found.length) keep([tools.port(n, 't', 0), endOn('t', n.x + BOX_WIDTH / 2).at], 0);
    };

    const betweenOuter = (e, [w, h], found, take) => {
      const [a, b] = [byId.get(e.a), byId.get(e.b)],
        // a port with something right in front of it is of no use
        free = (n, isAround) =>
          portsOf(n, tools.port, ends).filter(({ at, out }) => {
            const stub = reachOf([at, out]);
            return (
              !boxes.some((r, i) => nodes[i] !== n && meet(stub, wider(r, BOX_ROOM - 1))) &&
              !texts.some(r => meet(stub, wider(r, TEXT_ROOM))) &&
              !(isAround && frame && meet(stub, wider(frame, BORDER_ROOM - 1)))
            );
          }),
        // the places to pass: beside each thing, and far enough from the boxes for the text to be on the line
        lanesOf = (all, isWide) =>
          [0, 1].map(k => {
            const size = k ? h : w,
              beside = (r, d) => [r[k] - d, r[k + 2] + d],
              lanesBy = r => [...beside(r, r === frame ? FRAME_LANE : STUB), ...(isWide ? beside(r, size + 8) : [])],
              edge = boundsOf([...around, ...texts, ...reach]);
            return [
              ...around.filter((r, i) => all || r === frame || nodes[i].ext).flatMap(lanesBy),
              ...texts.filter(r => all || isOut(r)).flatMap(r => beside(r, TEXT_ROOM + 4)),
              ...lines.slice(edges.length - reach.length).flatMap(p => beside(reachOf(p), LINE_ROOM + 6)),
              ...beside(edge, STUB),
              ...beside(edge, size + 12),
            ];
          });
      // straight, between two sides that face each other
      for (const k of [0, 1]) {
        const [p, q] = [a, b].map(n => (k ? n.y : n.x)),
          sides = k ? (q > p ? 'bt' : 'tb') : q > p ? 'rl' : 'lr';
        if (Math.abs(q - p) < (k ? BOX_HEIGHT : BOX_WIDTH)) continue;
        const [starts, stops] = [a, b].map((n, i) => portsOf(n, tools.port, ends).filter(x => x.side === sides[i]));
        for (const x of starts)
          for (const y of stops) {
            if (Math.abs(x.at[1 - k] - y.at[1 - k]) > 0.5) continue;
            const points = [x.at, y.at.map((v, i) => (i === k ? v : x.at[i]))],
              own = r => crossesRect(points, r);
            if (boxes.some((r, i) => nodes[i] !== a && nodes[i] !== b && own(wider(r, BOX_ROOM)))) continue;
            if (texts.some(r => own(wider(r, TEXT_ROOM))) || (frame && own(wider(frame, BORDER_ROOM)))) continue;
            const pts = tools.straight(...points),
              crossed = lines.reduce((s, l) => s + countCrossings(pts, l), 0);
            take(points, x.cost + y.cost + Math.abs(q - p) - (k ? BOX_HEIGHT : BOX_WIDTH) + crossed * CROSSING);
          }
      }
      const walls = [...boxes.map(r => wider(r, BOX_ROOM)), ...texts.map(r => wider(r, TEXT_ROOM))];
      // inside the frame there is nothing to go around: it is a wall as a whole
      const outside = frame ? [...walls.filter(isOut), wider(frame, BORDER_ROOM)] : walls,
        from = free(a, true),
        to = free(b, true),
        go = (from, to) => {
          for (const isWide of [false, true]) {
            const path = search(from, to, outside, lines, lanesOf(!frame, isWide), { hidden: frame });
            if (path) take(path.points, path.cost);
            // with its text on it, a path farther from everything has nothing to give
            if (path && !found.at(-1).spot.beside && found.at(-1).spot.cost < OVER_LINE) return;
          }
        };
      go(from, to);
      // the shortest way may have no room for the text, as between two boxes one above the other: then by each side
      if (found.every(({ spot }) => spot.cost >= OVER_LINE))
        for (const l of Object.keys(SIDES)) go(from.filter(p => p.side === l), to);
      // with no way around it, through the frame, and at last over a text, but never over a box
      for (const last of [walls, walls.slice(0, boxes.length)]) {
        if (found.length) break;
        const ports = [a, b].map(n => (last === walls ? free(n, false) : portsOf(n, tools.port, ends))),
          path = search(...ports, last, lines, lanesOf(true, false), { inside: frame });
        if (path) take(path.points, path.cost);
      }
      if (!found.length) take([tools.port(a, 'r', 0), tools.port(b, 'l', 0)], 0);
    };

    if (inner) {
      for (const asked of view.innerEdges) if (!draw(asked, { inner: true, whole: true }, toFrame, inside)) return false;
    } else for (const asked of view.outerEdges) draw(asked, { outer: true }, betweenOuter, outside);
    // the direction of the level is still the one that its boxes ask for
    scene.boxBounds ??= scene.bounds;
    const [x, y, width, height] = scene.bounds,
      [x0, y0, x1, y1] = boundsOf([[x, y, x + width, y + height], ...reach.map(r => wider(r, 20))]);
    scene.bounds = [x0, y0, x1 - x0, y1 - y0];
    return true;
  }

  // What is wrong with the arrows between a box and the frame: how many of their texts are over something, or read as the one
  // of another arrow, and how many texts of others they cover. Then how long they are and how many lines they cross
  function frameTroubles({ nodes, edges, frame, labelBoxes, titleBox }, { style }) {
    const { text } = style.arrows,
      written = edges.filter(e => e.text.length),
      // the letters, as large as they may be
      rects = new Map(written.map((e, i) => [e, rectOf([labelBoxes[i][0], labelBoxes[i][1], inkOf(e, text) * text.seen + 1, labelBoxes[i][3] - 4])])),
      boxes = nodes.map(boxOf),
      paths = edges.map(e => e.pts),
      reaches = paths.map(reachOf);
    let wrong = 0,
      cost = 0,
      length = 0;
    edges.forEach((e, i) => {
      if (!e.inner) return;
      const own = rects.get(e);
      length += Math.hypot(e.pts[0][0] - e.pts.at(-1)[0], e.pts[0][1] - e.pts.at(-1)[1]);
      edges.forEach((q, j) => {
        if (q === e) return;
        cost += countCrossings(e.pts, q.pts) * CROSSING;
        if (own && crossesRect(q.pts, own)) wrong++;
        const other = rects.get(q);
        if (other && crossesRect(e.pts, other)) wrong++;
        if (own && other && meet(own, other)) wrong++;
      });
      if (boxes.some((r, j) => ![e.a, e.b].includes(nodes[j].id) && crossesRect(e.pts, r))) wrong++;
      if (titleBox && crossesRect(e.pts, titleBox)) wrong++;
      if (!own) return;
      cost += readingCost(e.beside, own, titleBox);
      if ([...boxes, ...beyond(frame, 1), ...(titleBox ? [titleBox] : [])].some(r => meet(own, r))) wrong++;
      else if (!belongsTo(i, paths, reaches, own)) wrong++;
    });
    return { wrong, cost, length };
  }

  const routeOuterArrows = (scene, view) => route(scene, view, false),
    routeInnerArrows = (scene, view, options) => route(scene, view, true, options);

  // For arrows to a frame that has room for them at every side: the sides where one of them, or its text, needs that room, and
  // the points of each one with no room at the others. rooms has how much there is at each side
  function usedRooms({ edges, frame, labelBoxes }, rooms) {
    const before = frame.map((v, k) => (k < 2 ? v + rooms[k] : v - rooms[k])),
      used = new Set(),
      // how far beyond where a side would be
      past = (p, k) => (k < 2 ? before[k] - p[k] : p[k - 2] - before[k]),
      written = edges.filter(e => e.text.length),
      inner = edges.filter(e => e.inner),
      ends = inner.map(e => {
        const points = e.elbow,
          end = points[0].some((v, k) => Math.min(Math.abs(v - frame[k]), Math.abs(v - frame[k + 2])) < FRAME_GAP + 1) ? 0 : points.length - 1,
          side = [0, 1, 2, 3].find(k => Math.abs(points[end][k % 2] - frame[k]) < FRAME_GAP + 1);
        if (e.text.length) {
          const r = rectOf(labelBoxes[written.indexOf(e)]);
          for (let k = 0; k < 4; k++) if ((k < 2 ? r[k] - before[k] : before[k] - r[k]) < FRAME_TEXT) used.add(k);
        }
        points.forEach((p, i) => {
          for (let k = 0; k < 4; k++) if ((i !== end || k !== side) && past(p, k) > -FRAME_BESIDE) used.add(k);
        });
        return { points, end, side };
      });
    return {
      sides: [...used],
      points: ends.map(({ points, end, side }) =>
        points.map((p, i) => {
          if (i !== end || used.has(side)) return p;
          const q = [...p];
          q[side % 2] = before[side] + (side < 2 ? FRAME_GAP : -FRAME_GAP);
          return q;
        }),
      ),
    };
  }

  Object.assign(Arc23, { routeOuterArrows, routeInnerArrows, usedRooms, frameTroubles });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
