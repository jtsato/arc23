// Domains: the outlines around boxes of the same subject, on the level of the company. They are not a level: here the boxes
// of a level that has them go to a grid where no outline goes over another one, nor around a box that is not in it.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, gapUnits, titleEm, wrapWhole, crossesRect } = Arc23;

  // the room between an outline and what is beside it, and between its border and its name
  const APART = 28,
    NAME_MARGIN = 16;

  // ---------- the grid. cluster has the domain of each box, or -1. u is the way the arrows go, and v the other one

  // How tall a drawing of these columns and rows looks on a screen, to compare one with another
  const sizeOf = (w, h) => Math.max((w * 288) / 1.6, h * 218);

  // Puts the boxes of each domain in a block, and each other box in one of its own. loose boxes have no place of their own:
  // they fill their block. With tight, no block has an empty row, and where dense says, no empty cell before a box
  function blocksOf({ u, v, cluster, loose, dense }, tight) {
    const blocks = new Map();
    cluster.forEach((c, i) => {
      const key = c < 0 ? 'box' + i : c;
      if (!blocks.has(key)) blocks.set(key, { key, all: [], isDomain: c >= 0 });
      blocks.get(key).all.push(i);
    });
    return [...blocks.values()].map(({ key, all, isDomain }) => {
      const placed = all.filter(i => !loose[i]),
        cells = new Map(),
        taken = new Set(),
        put = (i, a, b) => {
          cells.set(i, [a, b]);
          taken.add(a + ',' + b);
        };
      let u0 = 0,
        v0 = 0,
        w = 0,
        h = 0;
      if (placed.length) {
        u0 = Math.min(...placed.map(i => u[i]));
        const rows = [...new Set(placed.map(i => v[i]))].sort((a, b) => a - b),
          next = new Map();
        v0 = rows[0];
        for (const i of [...placed].sort((a, b) => v[a] - v[b] || u[a] - u[b])) {
          const a = u[i] - u0;
          let b = tight ? rows.indexOf(v[i]) : v[i] - v0;
          if (tight && dense?.[key]) next.set(a, (b = (next.get(a) ?? -1) + 1));
          put(i, a, b);
          w = Math.max(w, a + 1);
          h = Math.max(h, b + 1);
        }
      }
      for (const i of all.filter(i => loose[i])) {
        let spot = null;
        while (!spot) {
          for (let b = 0; b < h && !spot; b++) for (let a = 0; a < w && !spot; a++) if (!taken.has(a + ',' + b)) spot = [a, b];
          if (!spot) w <= h ? w++ : h++;
          w ||= 1;
          h ||= 1;
        }
        put(i, ...spot);
      }
      const middle = placed.reduce((s, i) => s + v[i], 0) / placed.length;
      return { all, cells, w, h, u0, v0, middle, isDomain, isFree: !placed.length };
    });
  }

  const overlap = (a, b) => a.u0 < b.u0 + b.w && b.u0 < a.u0 + a.w && a.v0 < b.v0 + b.h && b.v0 < a.v0 + a.h;

  // Changes u and v so that no domain is over another one or has a box of others in it. Boxes that already are like that
  // stay where they are. Otherwise, each block keeps its place along the arrows and goes to the nearest free place across
  // them: the larger domains choose first. Blocks with no place of their own go where the drawing stays largest on screen
  function separateDomains(grid) {
    const { u, v } = grid;
    let blocks = blocksOf(grid, false),
      own = blocks.filter(b => !b.isFree);
    const settled = [],
      isFreeAt = b => !settled.some(q => overlap(b, q));
    if (own.every((b, i) => !own.some((q, j) => j < i && overlap(b, q)))) settled.push(...own);
    else {
      blocks = blocksOf(grid, true);
      own = blocks.filter(b => !b.isFree);
      for (const b of own.sort((a, b) => b.isDomain - a.isDomain || b.w * b.h - a.w * a.h || a.middle - b.middle)) {
        const wanted = Math.round(b.middle - (b.h - 1) / 2);
        for (let d = 0; ; d = d > 0 ? -d : 1 - d) {
          b.v0 = wanted + d;
          if (isFreeAt(b)) break;
        }
        settled.push(b);
      }
    }
    for (const b of blocks.filter(b => b.isFree).sort((a, b) => b.isDomain - a.isDomain || b.w * b.h - a.w * a.h)) {
      const u1 = Math.min(0, ...settled.map(q => q.u0)),
        v1 = Math.min(0, ...settled.map(q => q.v0)),
        u2 = Math.max(0, ...settled.map(q => q.u0 + q.w)),
        v2 = Math.max(0, ...settled.map(q => q.v0 + q.h));
      let best = null;
      for (let b0 = v1; b0 <= v2; b0++)
        for (let a0 = u1; a0 <= u2; a0++) {
          if (!isFreeAt({ ...b, u0: a0, v0: b0 })) continue;
          const size = sizeOf(Math.max(u2, a0 + b.w) - u1, Math.max(v2, b0 + b.h) - v1);
          if (!best || size < best[0]) best = [size, a0, b0];
        }
      [, b.u0, b.v0] = best;
      settled.push(b);
    }
    for (const b of blocks)
      for (const [i, [a, c]] of b.cells) {
        u[i] = b.u0 + a;
        v[i] = b.v0 + c;
      }
    // no row and no column without a box
    for (const axis of [u, v]) {
      const used = [...new Set(axis)].sort((a, b) => a - b);
      for (let i = 0; i < axis.length; i++) axis[i] = used.indexOf(axis[i]);
    }
  }

  // ---------- the boxes of a level

  // the row or the column of each place: each one is after all that end before it starts
  function ranksOf(places, size) {
    const order = places.map((_, i) => i).sort((a, b) => places[a] - places[b]),
      ranks = places.map(() => 0);
    for (const i of order)
      for (const j of order) if (places[j] + size <= places[i] + 1) ranks[i] = Math.max(ranks[i], ranks[j] + 1);
    return ranks;
  }

  // With a position in all the boxes but one, as auto-arrange leaves them, they say the grid by themselves. null when they
  // do not, or put two boxes in the same cell
  function writtenCells(nodes, hints) {
    const at = new Map(nodes.map((n, i) => [n.id, i])),
      own = hints.filter(d => at.has(d.x)),
      cells = new Map(nodes.filter(n => !own.some(d => d.x === n.id)).map(n => [n.id, [0, 0]]));
    if (cells.size !== 1 || own.some(d => d.own || ![d.y, ...d.ys].every(i => at.has(i)))) return null;
    for (let before = 0; before !== cells.size && cells.size < nodes.length; ) {
      before = cells.size;
      for (const { x, y, ys, side } of own) {
        const refs = [y, ...ys].map(i => cells.get(i));
        if (cells.has(x) || refs.includes(undefined)) continue;
        const k = side === 'left' || side === 'right' ? 0 : 1,
          sign = side === 'left' || side === 'above' ? -1 : 1,
          cell = [...refs[0]];
        cell[k] = sign * (Math.max(...refs.map(r => sign * r[k])) + 1);
        cells.set(x, cell);
      }
    }
    if (cells.size < nodes.length || new Set([...cells.values()].map(String)).size < nodes.length) return null;
    return nodes.map(n => cells.get(n.id));
  }

  // how much of a style's margins each domain takes: one line more of its name is one line more of room
  function marginsOf({ margins: [left, top, right, bottom], side, line }, lines) {
    const more = (lines - 1) * line;
    return side === 'top' ? [left, top + more, right, bottom] : [left, top, right, bottom + more];
  }

  // Moves the inner boxes, which are already where the layers and the positions put them, and gives the outline of each
  // domain: its name, the lines of it, its rectangle and its boxes
  function placeDomains(view, nodes, horizontal, verticalGap) {
    const { domains, hints, style } = view,
      { edges } = view.apart,
      cluster = nodes.map(n => domains.findIndex(d => d.ids.includes(n.id))),
      written = writtenCells(nodes, hints),
      columns = written ? written.map(c => c[0]) : ranksOf(nodes.map(n => n.x), BOX_WIDTH),
      rows = written ? written.map(c => c[1]) : ranksOf(nodes.map(n => n.y), BOX_HEIGHT),
      kept = new Set([...edges.flatMap(e => [e.a, e.b]), ...hints.flatMap(d => [d.x, d.y, ...d.ys])]),
      hintedTogether = d => hints.some(h => d.ids.includes(h.x) && d.ids.includes(h.y));
    separateDomains({
      u: horizontal ? columns : rows,
      v: horizontal ? rows : columns,
      cluster,
      loose: nodes.map(n => !kept.has(n.id)),
      dense: domains.map(d => !hintedTogether(d)),
    });
    const at = new Map(nodes.map((n, i) => [n.id, i])),
      outlines = domains.map((d, k) => {
        const mine = nodes.map((_, i) => i).filter(i => cluster[i] === k),
          range = axis => [Math.min(...mine.map(i => axis[i])), Math.max(...mine.map(i => axis[i]))];
        return { name: d.name, ids: d.ids, lines: [d.name], columns: range(columns), rows: range(rows) };
      });
    // The room between each column and the next, or each row and the next: for the arrows, as slotBeside() gives to two
    // boxes, and for the borders of the domains that are there
    const placesOf = (axis, across, size, free, linked, base, [before, after], rangeOf) => {
      const last = Math.max(...axis),
        gaps = Array.from({ length: last }, () => ({ gap: free, isLinked: base > free }));
      if (base > free) gaps.forEach(g => (g.gap = base));
      for (const e of edges) {
        const [i, j] = [at.get(e.a), at.get(e.b)];
        if (i === undefined || j === undefined || across[i] !== across[j] || Math.abs(axis[i] - axis[j]) !== 1) continue;
        const g = gaps[Math.min(axis[i], axis[j])];
        g.isLinked = true;
        g.gap = Math.max(g.gap, linked * gapUnits(edges.filter(q => (q.a === e.a && q.b === e.b) || (q.a === e.b && q.b === e.a))));
      }
      const places = [0];
      gaps.forEach(({ gap, isLinked }, k) => {
        const room =
          Math.max(0, ...outlines.filter(o => rangeOf(o)[1] === k).map(o => marginsOf(style.domain, o.lines.length)[after])) +
          Math.max(0, ...outlines.filter(o => rangeOf(o)[0] === k + 1).map(o => marginsOf(style.domain, o.lines.length)[before]));
        places.push(places[k] + size + (isLinked ? gap + room : room ? Math.max(gap, APART + room) : gap));
      });
      return places;
    };
    const left = Math.min(...nodes.map(n => n.x)),
      top = Math.min(...nodes.map(n => n.y)),
      xs = placesOf(columns, rows, BOX_WIDTH, 84, 196, horizontal ? 196 : 84, [0, 2], o => o.columns),
      { stretch, size } = style.domain,
      [l, , r] = style.domain.margins;
    for (const o of outlines) {
      const width = xs[o.columns[1]] - xs[o.columns[0]] + BOX_WIDTH + l + r;
      o.lines = wrapWhole(o.name, width - 2 * NAME_MARGIN, t => titleEm(t, stretch) * size);
    }
    const ys = placesOf(rows, columns, BOX_HEIGHT, 60, verticalGap, horizontal ? 60 : verticalGap, [1, 3], o => o.rows);
    nodes.forEach((n, i) => {
      n.x = left + xs[columns[i]];
      n.y = top + ys[rows[i]];
    });
    return outlines.map(({ name, ids, lines, columns: [c0, c1], rows: [r0, r1] }) => {
      const m = marginsOf(style.domain, lines.length);
      return {
        name,
        ids,
        lines,
        rect: [left + xs[c0] - m[0], top + ys[r0] - m[1], left + xs[c1] + BOX_WIDTH + m[2], top + ys[r1] + BOX_HEIGHT + m[3]],
      };
    });
  }

  // Where the name of each domain goes: along its band, where the fewest arrows go over it and nearest to its usual place.
  // at is its left end or its middle, as the style says; base the height of its first line, and box the room it takes
  function nameDomains(view, domains, edges) {
    const { side, align, size, line, stretch, first, under = 0, underWidth = 0 } = view.style.domain;
    for (const d of domains) {
      const [left, top, right, bottom] = d.rect,
        width = Math.max(underWidth, ...d.lines.map(t => titleEm(t, stretch) * size)),
        more = (d.lines.length - 1) * line,
        base = side === 'top' ? top + first : bottom - first - more,
        y0 = base - size,
        y1 = base + more + under + size * 0.3,
        start = left + NAME_MARGIN,
        end = Math.max(start, right - NAME_MARGIN - width),
        wanted = align === 'left' ? start : (start + end) / 2,
        covered = x => edges.filter(e => crossesRect(e.pts, [x - 5, y0, x + width + 5, y1])).length;
      let best = wanted,
        least = covered(wanted);
      for (let x = start; least && x <= end; x += 8) {
        const c = covered(x);
        if (c < least || (c === least && Math.abs(x - wanted) < Math.abs(best - wanted))) [best, least] = [x, c];
      }
      d.at = align === 'left' ? best : best + width / 2;
      d.base = base;
      d.box = [best, y0, best + width, y1];
    }
    return domains;
  }

  Object.assign(Arc23, { separateDomains, placeDomains, nameDomains });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
