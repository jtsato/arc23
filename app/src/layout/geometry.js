// Geometry shared by the layout and the drawing: sizes, spots and paths.
(Arc23 => {
  const { ICONS } = Arc23;

  const BOX_WIDTH = 204,
    BOX_HEIGHT = 158;

  // The title of a frame has a band of its own, that no box enters. With nothing inside, there is no band. The style says
  // how high it is, inside the room between the frame and its inner boxes: left, top, right and bottom
  const frameMargins = ({ frame }, empty) => (empty ? frame.emptyMargins : frame.margins);
  // the height that the title is placed from, which keeps it in the middle of its band: it hangs from the top of the
  // frame, or stands on its bottom
  const titleBaseOf = ({ frame: { title } }, [, top, , bottom], empty) => {
    const offset = empty ? 0 : title.offset;
    return title.side === 'bottom' ? bottom - offset : top + offset;
  };

  // How far what is outside the frame goes from each of its sides: for the texts over the border, and for the room that the
  // frame has for the arrows from a box to it. The frame grows by the second
  const NONE = [0, 0, 0, 0],
    awayOf = ({ outward = NONE, arrowRoom = NONE }) => outward.map((v, k) => v + arrowRoom[k]),
    withRoom = (frame, { arrowRoom = NONE }) => frame && frame.map((v, k) => v + (k < 2 ? -arrowRoom[k] : arrowRoom[k]));

  // The two outer labels can sit on either side. Each additional label needs a place along the lines. The connections
  // joined in one arrow still count as they would apart: joining them moves no box
  const gapUnits = group =>
    Math.max(1, group.flatMap(e => e.rels ?? []).filter(r => r.label || r.tech || r.dash).length - 2);

  // the spot of x beside y; an outer box always stays outside the frame
  function slotBeside(x, y, side, scene, others = [], own = false) {
    // own: stays in its own column or row, and only the other axis changes
    if (own) {
      const v = slotBeside(x, y, side, scene, others);
      return side === 'below' || side === 'above' ? [x.x, v[1]] : [v[0], x.y];
    }
    // aligned with y and after all the others mentioned
    if (others.length)
      return [y, ...others].map(q => slotBeside(x, q, side, scene)).reduce((a, b) => alignedSpot(side, a, b));
    // the arrow between two outer boxes takes no room: it goes where there is some
    const group = scene.edges.filter(e => !e.outer && ((e.a === x.id && e.b === y.id) || (e.a === y.id && e.b === x.id))),
      units = gapUnits(group),
      gv = group.length || !scene.horizontal ? (scene.verticalGap || 132) * units : 60,
      gh = group.length || scene.horizontal ? 196 * units : 84,
      f = x.ext && !y.ext && scene.frame;
    if (side === 'below') return [y.x, f ? f[3] + 96 : y.y + BOX_HEIGHT + gv];
    if (side === 'above') return [y.x, f ? f[1] - 96 - BOX_HEIGHT : y.y - BOX_HEIGHT - gv];
    return side === 'right'
      ? [f ? f[2] + 150 : y.x + BOX_WIDTH + gh, y.y]
      : [f ? f[0] - 150 - BOX_WIDTH : y.x - BOX_WIDTH - gh, y.y];
  }

  // of the spots beside two boxes: aligned with the first, and after both
  function alignedSpot(side, a, b) {
    if (side === 'below') return [a[0], Math.max(a[1], b[1])];
    if (side === 'above') return [a[0], Math.min(a[1], b[1])];
    return [side === 'right' ? Math.max(a[0], b[0]) : Math.min(a[0], b[0]), a[1]];
  }

  // how many segments share one rectangle in countCrossings
  const PART = 8;
  // the rectangles of a line: around each stretch of it and, last, around all of it. They are kept, so a
  // line cannot change after it is measured here
  const known = new WeakMap();
  const rectanglesOf = q => {
    let found = known.get(q);
    if (found) return found;
    const parts = [],
      all = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 1 < q.length; i += PART) {
      const r = [q[i][0], q[i][1], q[i][0], q[i][1]];
      for (let j = i + 1; j < q.length && j <= i + PART; j++) {
        r[0] = Math.min(r[0], q[j][0]);
        r[1] = Math.min(r[1], q[j][1]);
        r[2] = Math.max(r[2], q[j][0]);
        r[3] = Math.max(r[3], q[j][1]);
      }
      all[0] = Math.min(all[0], r[0]);
      all[1] = Math.min(all[1], r[1]);
      all[2] = Math.max(all[2], r[2]);
      all[3] = Math.max(all[3], r[3]);
      parts.push(r);
    }
    found = { parts, all };
    known.set(q, found);
    return found;
  };

  // Gives the items, which are whole numbers, back from the lowest cost; with the same cost, in the order they came. The
  // three lists are a heap. It is emptied, and not made again, for each path
  let costs = new Float64Array(1024),
    orders = new Int32Array(1024),
    items = new Int32Array(1024),
    waiting = 0,
    count = 0;
  const emptyQueue = () => (waiting = count = 0),
    grown = (Type, list) => {
      const larger = new Type(2 * list.length);
      larger.set(list);
      return larger;
    };
  function push(cost, item) {
    if (waiting === costs.length) {
      costs = grown(Float64Array, costs);
      orders = grown(Int32Array, orders);
      items = grown(Int32Array, items);
    }
    // the newest is after all the others of the same cost
    let i = waiting++;
    while (i) {
      const up = (i - 1) >> 1;
      if (cost >= costs[up]) break;
      costs[i] = costs[up];
      orders[i] = orders[up];
      items[i] = items[up];
      i = up;
    }
    costs[i] = cost;
    orders[i] = count++;
    items[i] = item;
  }
  // gives the item, or -1 when there is nothing left
  function pop() {
    if (!waiting) return -1;
    const first = items[0],
      length = --waiting,
      cost = costs[length],
      order = orders[length],
      item = items[length];
    let i = 0;
    for (let down = 1; down < length; down = 2 * i + 1) {
      const other = down + 1;
      if (other < length && (costs[other] < costs[down] || (costs[other] === costs[down] && orders[other] < orders[down])))
        down = other;
      if (costs[down] > cost || (costs[down] === cost && orders[down] > order)) break;
      costs[i] = costs[down];
      orders[i] = orders[down];
      items[i] = items[down];
      i = down;
    }
    costs[i] = cost;
    orders[i] = order;
    items[i] = item;
    return first;
  }

  const pathQueue = { empty: emptyQueue, push, pop };

  // how many times two lines cross
  function countCrossings(p, q) {
    let c = 0;
    // the rectangles of each line skip at once the segments that are far from the other
    const { parts, all } = rectanglesOf(q),
      { parts: ownParts, all: own } = rectanglesOf(p);
    if (own[2] < all[0] || own[0] > all[2] || own[3] < all[1] || own[1] > all[3]) return 0;
    const L = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (let i = 1; i < p.length; i++) {
      if (i % PART === 1) {
        const r = ownParts[(i - 1) / PART];
        if (all[2] < r[0] || all[0] > r[2] || all[3] < r[1] || all[1] > r[3]) {
          i += PART - 1;
          continue;
        }
      }
      const a = p[i - 1],
        b = p[i],
        x0 = Math.min(a[0], b[0]),
        x1 = Math.max(a[0], b[0]),
        y0 = Math.min(a[1], b[1]),
        y1 = Math.max(a[1], b[1]);
      if (all[2] < x0 || all[0] > x1 || all[3] < y0 || all[1] > y1) continue;
      for (let k = 0; k < parts.length; k++) {
        const r = parts[k];
        if (r[2] < x0 || r[0] > x1 || r[3] < y0 || r[1] > y1) continue;
        for (let j = k * PART + 1; j < q.length && j <= (k + 1) * PART; j++) {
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

  // A path beside the border of the frame looks like part of it. Closer than BORDER_ROOM, each px costs as much as
  // BORDER_COST px: it is taken only when there is no other way. BORDER_LANE is where a path beside the border goes, on
  // both sides of it, but inside only when LANE_ROOM is left to the boxes there
  const BORDER_ROOM = 12,
    BORDER_COST = 20,
    BORDER_LANE = 14,
    LANE_ROOM = 20;

  // right-angled path around the boxes, with as few turns as possible, and away from the border of the frame, if there is one
  function routeAround(A, la, B, lb, nodes, frame) {
    const N = { r: [1, 0], l: [-1, 0], b: [0, 1], t: [0, -1] },
      start = 26,
      // The first turn of an arrow, out of the room that no path enters around a box. A shape narrower than its box, such
      // as a person, has the end of the arrow inside the box: there, it is counted from the side of the box
      turnOf = ([x, y], l) => {
        const [u, v] = N[l],
          own = nodes.find(n => x > n.x && x < n.x + BOX_WIDTH && y > n.y && y < n.y + BOX_HEIGHT),
          deep = own ? { r: own.x + BOX_WIDTH - x, l: x - own.x, b: own.y + BOX_HEIGHT - y, t: y - own.y }[l] : 0,
          far = start - deep < 16 ? start + deep : start;
        return [x + u * far, y + v * far];
      },
      a = turnOf(A, la),
      b = turnOf(B, lb),
      un = l => [...new Set(l.map(v => Math.round(v * 10) / 10))].sort((x, y) => x - y);
    // the lines of the grid along an axis: beside the boxes and, where one of these is too close to a border of the
    // frame, beside that border
    const linesOf = (k, size) => {
      const at = n => (k ? n.y : n.x),
        lines = [a[k], b[k], (a[k] + b[k]) / 2, ...nodes.flatMap(n => [at(n) - 34, at(n) + size + 34])],
        lanes = (frame ? [frame[k], frame[k + 2]] : []).flatMap((border, last) => {
          if (!lines.some(v => Math.abs(v - border) < BORDER_ROOM)) return [];
          const out = last ? BORDER_LANE : -BORDER_LANE,
            inside = border - out,
            room = n => (last ? inside - at(n) - size : at(n) - inside);
          return nodes.some(n => !n.ext && room(n) < LANE_ROOM) ? [border + out] : [border + out, inside];
        });
      return un([...lines, ...lanes]);
    };
    const X = linesOf(0, BOX_WIDTH),
      Y = linesOf(1, BOX_HEIGHT),
      nx = X.length,
      nearest = (l, v) => l.reduce((k, x, i) => (Math.abs(x - v) < Math.abs(l[k] - v) ? i : k), 0);
    // the steps of the grid that a box is in the way of: to the right of a point, and below it
    const ny = Y.length,
      right = new Uint8Array(nx * ny),
      below = new Uint8Array(nx * ny);
    // where the values of a sorted list start to be larger than v
    const after = (l, v) => {
      let lo = 0,
        hi = l.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (l[mid] > v) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    };
    for (const n of nodes) {
      const x0 = n.x - 15,
        x1 = n.x + BOX_WIDTH + 15,
        y0 = n.y - 15,
        y1 = n.y + BOX_HEIGHT + 15,
        i0 = after(X, x0),
        j0 = after(Y, y0);
      // the points inside the box, and the step that comes into it
      for (let j = j0; j < ny && Y[j] < y1; j++)
        for (let i = Math.max(0, i0 - 1); i + 1 < nx && X[i] < x1; i++) right[j * nx + i] = 1;
      for (let i = i0; i < nx && X[i] < x1; i++)
        for (let j = Math.max(0, j0 - 1); j + 1 < ny && Y[j] < y1; j++) below[j * nx + i] = 1;
    }
    // the lines of the grid too close to a border, and how much of a step on one of them goes beside it
    const closeTo = (l, k) =>
        l.map(v => !!frame && Math.min(Math.abs(v - frame[k]), Math.abs(v - frame[k + 2])) < BORDER_ROOM),
      closeX = closeTo(X, 0),
      closeY = closeTo(Y, 1),
      beside = (v, w, k) => Math.max(0, Math.min(Math.max(v, w), frame[k + 2]) - Math.max(Math.min(v, w), frame[k]));
    const D = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ],
      from = nearest(Y, a[1]) * nx + nearest(X, a[0]),
      goal = nearest(Y, b[1]) * nx + nearest(X, b[0]),
      d0 = D.findIndex(d => d[0] === N[la][0] && d[1] === N[la][1]),
      d1 = D.findIndex(d => d[0] === -N[lb][0] && d[1] === -N[lb][1]);
    const dist = new Float64Array(nx * ny * 4).fill(1e12),
      de = new Int32Array(nx * ny * 4);
    emptyQueue();
    dist[from * 4 + d0] = 0;
    de[from * 4 + d0] = -1;
    push(0, from * 4 + d0);
    const end = goal * 4 + d1,
      done = new Uint8Array(nx * ny * 4);
    let g = null;
    for (let e = pop(); e >= 0; e = pop()) {
      // the first time that one comes is the one of its lowest cost
      if (done[e]) continue;
      done[e] = 1;
      if (e === end) {
        g = e;
        break;
      }
      const c = dist[e],
        v = e >> 2,
        d = e & 3,
        i = v % nx,
        j = (v - i) / nx;
      for (let t = 0; t < 4; t++) {
        if ((t ^ 2) === d) continue;
        let w = v,
          cc = c + 90;
        if (t === d) {
          const p = i + (t === 0 ? 1 : t === 2 ? -1 : 0),
            q = j + (t === 1 ? 1 : t === 3 ? -1 : 0);
          if (p < 0 || q < 0 || p >= nx || q >= ny) continue;
          if (p !== i) {
            if (right[j * nx + Math.min(i, p)]) continue;
            cc = c + Math.abs(X[p] - X[i]);
            if (closeY[j]) cc += BORDER_COST * beside(X[i], X[p], 0);
          } else {
            if (below[Math.min(j, q) * nx + i]) continue;
            cc = c + Math.abs(Y[q] - Y[j]);
            if (closeX[i]) cc += BORDER_COST * beside(Y[j], Y[q], 1);
          }
          w = q * nx + p;
        }
        const s = w * 4 + t;
        // one that costs more than a path already found to the end would never be used
        if (cc < dist[s] && cc <= dist[end]) {
          dist[s] = cc;
          de[s] = e;
          push(cc, s);
        }
      }
    }
    if (g === null) return null;
    const p = [];
    for (let e = g; e !== -1; e = de[e]) {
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

  // ---------- what the drawings are written with
  const pathData = p => 'M' + p.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L');

  const arrowHead = p => {
    const [u, v] = p[p.length - 1],
      q = p[Math.max(0, p.length - 3)],
      t = Math.atan2(v - q[1], u - q[0]);
    return [0.45, -0.45].map(d => [u - 15 * Math.cos(t + d), v - 15 * Math.sin(t + d)]);
  };

  // How wide each kind of letter is, in ems, which fits the fonts of every style. The first that fits counts
  const LETTER_WIDTHS = [
    [/[ !'(),.:;I[\]ijl|{}]/, 0.32],
    [/[frt"\-/]/, 0.43],
    [/[mw]/, 0.83],
    [/[MW@%]/, 0.95],
    // the half-width letters of East Asia, and then the ones that fill a whole em
    [/[\uff61-\uffdc]/, 0.54],
    [/[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303f\uff01-\uff60]/u, 1],
    [/[\p{Lu}0-9&#+<=>_~]/u, 0.68],
    [/./su, 0.54],
  ];
  const widthOf = c => LETTER_WIDTHS.find(([letters]) => letters.test(c))[1],
    // of the characters of ASCII, by their codes
    PLAIN_WIDTHS = Array.from({ length: 128 }, (_, i) => widthOf(String.fromCharCode(i)));
  // An accent does not change the width of its letter. The syllables of Korean come apart with the accents, and join again
  const emWidth = text => {
    let width = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code > 127)
        return [...text.normalize('NFD').replace(/\p{Mn}/gu, '').normalize('NFC')].reduce((w, c) => w + widthOf(c), 0);
      width += PLAIN_WIDTHS[code];
    }
    return width;
  };

  // How wide a title is at most, in ems, in any font of any computer: stretch is how much wider than emWidth counts the
  // letters may be. An emoji is wider than any letter
  const titleEm = (text, stretch) =>
    (emWidth(text) + (text.match(/\p{Extended_Pictographic}/gu)?.length ?? 0) * 0.8) * stretch;

  // The outline of the letters leaves holes in the text of an arrow, between two words and between two lines, where its
  // line would show through. A rectangle for each line of the text closes them, from the top of its letters to the
  // bottom, and on to the lines next to it, as wide as the line and 2 px more at each side.
  // Each line comes as its text, baseline and font size. A font wider than emWidth counts stretches the width, but what
  // it adds stops at what must stay in sight: each of "keep" is [left, top, right, bottom]
  const textGaps = (x, lines, fill, stretch = 1, keep = []) =>
    lines
      .map(([text, y, size], i) => {
        const above = lines[i - 1],
          below = lines[i + 1],
          top = above ? above[1] + above[2] * 0.25 : y - size * 0.75,
          bottom = below ? below[1] - below[2] * 0.75 : y + size * 0.25,
          plain = (emWidth(text) * size + 4) / 2,
          wide = (emWidth(text) * size * stretch + 4) / 2;
        // how far the rectangle goes to each side
        let left = wide,
          right = wide;
        for (const [x0, y0, x1, y1] of keep) {
          if (y1 <= top || y0 >= bottom) continue;
          if (x0 < x + right && x1 > x + plain) right = Math.max(plain, x0 - x);
          if (x1 > x - left && x0 < x - plain) left = Math.max(plain, x - x1);
        }
        return `<rect x="${(x - left).toFixed(1)}" y="${top.toFixed(1)}" width="${(left + right).toFixed(1)}" height="${(bottom - top).toFixed(1)}" fill="${fill}"/>`;
      })
      .join('');

  const iconSvg = (k, x, y, s) =>
    (Array.isArray(k) ? k : ICONS[k])
      .map(o =>
        o[0] === 'L'
          ? `<path d="${pathData(o[1].map(([a, b]) => [x + a * s, y + b * s]))}"/>`
          : o[0] === 'C'
            ? `<ellipse cx="${x + o[1] * s}" cy="${y + o[2] * s}" rx="${o[3] * s}" ry="${o[4] * s}"/>`
            : `<rect x="${x + o[1] * s}" y="${y + o[2] * s}" width="${o[3] * s}" height="${o[4] * s}" rx="3"/>`,
      )
      .join('');

  Object.assign(Arc23, {
    gapUnits,
    BOX_WIDTH,
    BOX_HEIGHT,
    BORDER_ROOM,
    pathQueue,
    frameMargins,
    awayOf,
    withRoom,
    titleBaseOf,
    slotBeside,
    alignedSpot,
    countCrossings,
    densify,
    roundCorners,
    routeAround,
    pathData,
    arrowHead,
    emWidth,
    titleEm,
    textGaps,
    iconSvg,
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
