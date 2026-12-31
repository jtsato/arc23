// Questions about the lines of the arrows: what is near them, what they go through and what they cover.
(Arc23 => {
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
  // For many questions about many lines: the points of all of them in the cells of a grid. Gives the function that finds
  // the lines with a point closer than w and h to a spot, by their numbers and in their order
  const CELL = 64,
    NONE = [];
  function linesNear(lines) {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity,
      count = 0;
    for (const pts of lines)
      for (const [x, y] of pts) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
        count++;
      }
    if (!count) return () => NONE;
    const columns = Math.floor((right - left) / CELL) + 1,
      rows = Math.floor((bottom - top) / CELL) + 1,
      cellOf = ([x, y]) => Math.floor((y - top) / CELL) * columns + Math.floor((x - left) / CELL),
      // the points of the cell c go from first[c] to first[c + 1]
      first = new Int32Array(columns * rows + 1),
      line = new Int32Array(count),
      xs = new Float64Array(count),
      ys = new Float64Array(count);
    for (const pts of lines) for (const p of pts) first[cellOf(p) + 1]++;
    for (let c = 0; c < columns * rows; c++) first[c + 1] += first[c];
    const next = first.slice();
    lines.forEach((pts, i) => {
      for (const p of pts) {
        const at = next[cellOf(p)]++;
        line[at] = i;
        xs[at] = p[0];
        ys[at] = p[1];
      }
    });
    return (x, y, w, h) => {
      // with 1 px of slack
      const c0 = Math.max(0, Math.floor((x - w - 1 - left) / CELL)),
        c1 = Math.min(columns - 1, Math.floor((x + w + 1 - left) / CELL)),
        r0 = Math.max(0, Math.floor((y - h - 1 - top) / CELL)),
        r1 = Math.min(rows - 1, Math.floor((y + h + 1 - top) / CELL));
      let found = NONE;
      for (let r = r0; r <= r1; r++)
        for (let k = first[r * columns + c0], end = c0 <= c1 ? first[r * columns + c1 + 1] : k; k < end; k++) {
          if (Math.abs(xs[k] - x) >= w || Math.abs(ys[k] - y) >= h || found.includes(line[k])) continue;
          if (found === NONE) found = [];
          let j = found.push(line[k]) - 1;
          for (; j && found[j - 1] > line[k]; j--) found[j] = found[j - 1];
          found[j] = line[k];
        }
      return found;
    };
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

  // whether a line goes through a rectangle
  const crossesRect = (pts, rect) => {
    const x0 = rect[0],
      y0 = rect[1],
      x1 = rect[2],
      y1 = rect[3];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i],
        q = pts[i + 1] || p,
        px = p[0],
        py = p[1],
        qx = q[0],
        qy = q[1];
      // far from the rectangle: the calculation below is not needed
      if (
        (px < x0 - 1 && qx < x0 - 1) ||
        (px > x1 + 1 && qx > x1 + 1) ||
        (py < y0 - 1 && qy < y0 - 1) ||
        (py > y1 + 1 && qy > y1 + 1)
      )
        continue;
      let from = 0,
        to = 1;
      if (px === qx) {
        if (px < x0 || px > x1) continue;
      } else {
        const u = (x0 - px) / (qx - px),
          v = (x1 - px) / (qx - px);
        from = Math.max(from, Math.min(u, v));
        to = Math.min(to, Math.max(u, v));
      }
      if (py === qy) {
        if (py < y0 || py > y1) continue;
      } else {
        const u = (y0 - py) / (qy - py),
          v = (y1 - py) / (qy - py);
        from = Math.max(from, Math.min(u, v));
        to = Math.min(to, Math.max(u, v));
      }
      if (from <= to) return true;
    }
    return false;
  };

  const boundsOf = a => [
    Math.min(...a.map(p => p[0])),
    Math.min(...a.map(p => p[1])),
    Math.max(...a.map(p => p[2])),
    Math.max(...a.map(p => p[3])),
  ];

  // the distance from a point to a line
  const awayFrom = (pts, x, y) => {
    let least = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[i + 1] || a,
        ax = a[0],
        ay = a[1],
        dx = b[0] - ax,
        dy = b[1] - ay,
        t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))),
        u = ax + t * dx - x,
        v = ay + t * dy - y;
      // the exact distance is slow, and only a closer point needs it
      if (Math.abs(u) < least && Math.abs(v) < least) least = Math.min(least, Math.hypot(u, v));
    }
    return least;
  };
  // the distance from a rectangle to a line, 0 if it goes through
  const gapTo = (pts, r) => {
    if (crossesRect(pts, r)) return 0;
    const [x0, y0, x1, y1] = r,
      corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => awayFrom(pts, x, y));
    return Math.min(
      ...corners,
      ...pts.map(([x, y]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))),
    );
  };
  // whether a text there is read as the one of its arrow: no other line is as near to its middle, nor nearer to its
  // rectangle, with 2 px to spare. So none passes between the text and its own line. reaches has the rectangle around each
  const belongsTo = (index, lines, reaches, r) => {
    const [x0, y0, x1, y1] = r,
      [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2],
      away = awayFrom(lines[index], x, y),
      // the rectangle is never farther than its middle
      near = lines.filter((line, j) => {
        const [left, top, right, bottom] = reaches[j];
        return j !== index && left <= x1 + away && right >= x0 - away && top <= y1 + away && bottom >= y0 - away;
      });
    if (near.some(line => awayFrom(line, x, y) < away + 2)) return false;
    const gap = near.length && gapTo(lines[index], r);
    return !gap || near.every(line => gapTo(line, r) >= gap + 2);
  };

  Object.assign(Arc23, { stretchesOf, someNear, linesNear, headOf, crossesRect, boundsOf, awayFrom, gapTo, belongsTo });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
