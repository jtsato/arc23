// An explicit edit, never part of automatic layout. Search a small grid first, then route only the finalists.
(Arc23 => {
  function graph(model, level) {
    const view = Arc23.buildView(model, level), nodes = view.nodes, ids = new Map(nodes.map((n, i) => [n.id, i])),
      edges = view.edges.map(e => [ids.get(e.a), ids.get(e.b)]),
      incoming = nodes.map(() => []), outgoing = nodes.map(() => []),
      inside = [], outside = [], people = [], late = [], fan = [], manual = new Map();
    edges.forEach(([a, b], i) => {
      outgoing[a].push(b);
      incoming[b].push(a);
      if (view.edges[i].dash) late[b] = (late[b] || 0) + 1;
    });
    const person = nodes.map(n => n.kind === 'person'),
      caller = nodes.map((n, i) => person[i] || outgoing[i].length > incoming[i].length),
      degree = nodes.map((n, i) => outgoing[i].length + incoming[i].length),
      front = nodes.map((n, i) => !n.ext && !person[i] && incoming[i].some(j => person[j])),
      entry = nodes.map((n, i) => !n.ext && incoming[i].some(j => nodes[j].ext && caller[j])),
      guest = nodes.map((n, i) => front.some(Boolean) && !front[i] && !n.ext && !person[i] && !entry[i] && !outgoing[i].some(j => person[j]));
    nodes.forEach((n, i) => {
      (n.ext ? outside : inside).push(i);
      if (person[i]) people.push(i);
      late[i] = !person[i] && incoming[i].length > 0 && late[i] === incoming[i].length;
      for (const list of [incoming[i], outgoing[i]])
        for (let a = 1; a < list.length; a++) for (let b = 0; b < a; b++) fan.push([i, list[a], list[b]]);
    });
    people.sort((a, b) => nodes[a].lineIndex - nodes[b].lineIndex);
    for (const h of view.landscape ? Arc23.landscapeHints(model) : model.hints) {
      if (h.scope !== level || !ids.has(h.x)) continue;
      const refs = [h.y, ...h.ys].map(y => ids.get(y));
      if (refs.includes(undefined)) return null;
      manual.set(ids.get(h.x), { refs, row: ['left', 'right'].includes(h.side), sign: ['left', 'above'].includes(h.side) ? -1 : 1, own: h.own });
    }
    // Apply the user's relations in dependency order, including the furthest of multiple references.
    const ordered = new Map(), written = new Set(model.hints.filter(h => h.scope === level).map(h => h.x));
    while (ordered.size < manual.size) {
      const before = ordered.size;
      for (const [i, h] of manual)
        if (h.refs.every(j => !manual.has(j) || ordered.has(j))) ordered.set(i, h);
      if (before === ordered.size) return null;
    }
    // Landscape layout can reverse several independent hints. Each original subject is already positioned.
    const anchors = inside.filter(i => written.has(nodes[i].id) && !manual.has(i));
    return { nodes, edges, inside, outside, degree, caller, front, guest, entry, incoming, outgoing, person, people, late, fan,
      manual: ordered, anchors, level };
  }

  function search(g) {
    const { nodes, edges, inside, outside, degree, caller, front, guest, entry, incoming, outgoing, person, people, late, fan, manual } = g,
      n = nodes.length, m = edges.length, average = inside.reduce((s, i) => s + degree[i], 0) / inside.length,
      x = new Int32Array(n), y = new Int32Array(n), along = new Uint8Array(n), dirs = new Uint8Array(m),
      occupied = new Set(), columns = new Set(), rows = new Set(), stride = 16 * n + 128,
      turn = (a, b, c) => (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);

    // A straight segment passing through another box (not just touching its corner).
    function blocked(a, b, i) {
      const dx = x[b] - x[a], dy = y[b] - y[a], u = x[i] - x[a], v = y[i] - y[a];
      return u * (u - dx) <= 0 && v * (v - dy) <= 0 && Math.abs(dx * v - dy * u) < .34 * Math.abs(dy) + .32 * Math.abs(dx);
    }

    function cost(limit = Infinity) {
      for (const [i, { refs, row, sign, own }] of manual) {
        const axis = row ? x : y, other = row ? y : x;
        let last = -Infinity;
        for (const j of refs) last = Math.max(last, sign * axis[j]);
        axis[i] = sign * (last + 1);
        if (!own) other[i] = other[refs[0]];
      }
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, s = 0;
      columns.clear(); rows.clear(); occupied.clear();
      for (const i of inside) {
        left = Math.min(left, x[i]); right = Math.max(right, x[i]);
        top = Math.min(top, y[i]); bottom = Math.max(bottom, y[i]);
        columns.add(x[i]); rows.add(y[i]);
      }
      const w = right - left + 1, h = bottom - top + 1, mx = (left + right) / 2, my = (top + bottom) / 2;
      let l = left, r = right, t = top, b = bottom;
      for (let i = 0; i < n; i++) {
        const cell = x[i] + stride * y[i];
        if (occupied.has(cell)) s += 200;
        occupied.add(cell);
        if (late[i]) s += 3.954 * (my - y[i]);
        if (nodes[i].ext) continue;
        s += .08 * (degree[i] - average) * (Math.abs(x[i] - mx) + Math.abs(y[i] - my));
        if (front[i] || (!g.level && person[i])) s += 9 * (x[i] - left);
        else if (guest[i] && x[i] === left) s += 2.355;
        if (entry[i]) s += .58 * (y[i] - top) + (front[i] ? 0 : 1.73 * (x[i] - left));
      }
      for (let k = 0; k < people.length; k++) {
        s += 5.889 * (y[people[k]] - my);
        for (let j = 0; j < k; j++) if (y[people[j]] > y[people[k]]) s += 12;
      }
      for (const i of outside) {
        const west = x[i] < left, east = x[i] > right, north = y[i] < top, south = y[i] > bottom;
        l = Math.min(l, x[i]); r = Math.max(r, x[i]); t = Math.min(t, y[i]); b = Math.max(b, y[i]);
        if (!west && !east && !north && !south) { s += 200; continue; }
        if ((west || east) && (north || south)) s += 3.557;
        s += 6 * Math.max(0, left - x[i] - 1, x[i] - right - 1, top - y[i] - 1, y[i] - bottom - 1);
        if (person[i]) s += west ? 0 : north ? 18 : 40;
        else if (caller[i]) s += west ? 0 : 11.188;
        else s += west && !north && !south ? 18 : east ? 0 : .2;
      }
      if (l < left - 15 || r > right + 15 || t < top - 15 || b > bottom + 15) return Infinity;
      s += 32.366 * Math.max((r - l + 1) * .32, (h + (b - t + 1 - h) * .4) * .355);
      s += 10 * w + 4.246 * h + .1 * (r - l + b - t + 2 - w - h) + .055 * (w * h - inside.length);
      s += 30 * (w + h - columns.size - rows.size);
      // The length of the longest possible chain is constant across candidates. Only the straight run varies.
      if (s >= limit + 8 * 6.778) return Infinity;
      along.fill(0);
      for (let k = 0; k < m; k++) {
        const [a, z] = edges[k], dx = x[z] - x[a], dy = y[z] - y[a], len = Math.abs(dx) + Math.abs(dy);
        if (!dx || !dy) {
          s += 2.38 * Math.max(0, len - 1);
          const d = !dy ? (dx > 0 ? 1 : 2) : (dy > 0 ? 4 : 8);
          dirs[k] = d; along[a] |= d; along[z] |= d << 4;
        } else {
          dirs[k] = 0; s += 8.315 + (len > 2 ? 2.6 * (len - 2) + 10 : 0) + (Math.abs(dy) > 1 ? 2 : 0);
        }
        s += dx < 0 ? 2 - 1.277 * dx : dx === 0 ? 2.841 : 0;
        if (len > 2 || (len === 2 && dirs[k]))
          for (let i = 0; i < n; i++) if (i !== a && i !== z && blocked(a, z, i)) s += 28;
        if (s >= limit + 8 * 6.778) return Infinity;
      }
      let spine = 0;
      for (let k = 0; k < m; k++) if (dirs[k]) {
        let at = edges[k][1], run = 1;
        while (run < 8) {
          let j = 0;
          while (j < m && (dirs[j] !== dirs[k] || edges[j][0] !== at)) j++;
          if (j === m) break;
          at = edges[j][1]; run++;
        }
        spine = Math.max(spine, run);
      }
      s -= 6.778 * spine;
      for (let i = 0; i < n; i++) if (incoming[i].length && outgoing[i].length && !(along[i] & (along[i] >> 4))) s += .3;
      for (const [o, a, z] of fan) if (x[a] === x[z]) {
        if (x[a] !== x[o] && (y[a] - y[o]) * (y[z] - y[o]) > 0) s += 9;
        if ((a < z) !== (y[a] < y[z])) s += .08;
      }
      if (s >= limit) return Infinity;
      for (let k = 1; k < m; k++) for (let j = 0; j < k; j++) {
        const [a, z] = edges[k], [c, d] = edges[j];
        if (turn(a, z, c) * turn(a, z, d) < 0 && turn(c, d, a) * turn(c, d, z) < 0) s += 28;
      }
      return s;
    }

    // Deterministic annealing. Count work, not milliseconds: the same input gets the same candidates on slow machines.
    let seed = 7919;
    const random = () => {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    }, pick = size => Math.floor(random() * size),
      savedX = x.slice(), savedY = y.slice(),
      save = score => ({ score, x: x.slice(), y: y.slice() }),
      restore = p => { x.set(p.x); y.set(p.y); },
      swap = (axis, a, b) => { const v = axis[a]; axis[a] = axis[b]; axis[b] = v; },
      exchange = (axis, a, b) => {
        for (let i = 0; i < n; i++) axis[i] = axis[i] === a ? b : axis[i] === b ? a : axis[i];
      };
    function move() {
      const z = random(), i = pick(n), j = pick(n), axis = random() < .6 ? y : x;
      if (z < .15) exchange(axis, axis[i], axis[j]);
      else if (z < .18) for (let k = 0; k < n; k++) y[k] = -y[k];
      else if (z < .3) {
        const other = axis === y ? x : y, start = axis[i], delta = random() < .5 ? 1 : -1, width = 1 + pick(2);
        for (let k = 0; k < n; k++) if (axis[k] === start && Math.abs(other[k] - other[i]) <= width) axis[k] += delta;
      } else if (z < .5) { swap(x, i, j); swap(y, i, j); }
      else if (z < .7 || !m) { x[i] += pick(3) - 1; y[i] += pick(3) - 1; }
      else if (z < .95) {
        const edge = edges[pick(m)], f = pick(2), a = edge[f], b = edge[1 - f], sign = f ? -1 : 1, d = pick(4);
        x[b] = x[a] + (d < 2 ? sign : 0); y[b] = y[a] + (d < 2 ? 0 : d === 2 ? sign : -sign);
      } else {
        const start = axis[i], delta = random() < .5 ? 1 : -1;
        for (let k = 0; k < n; k++) if (delta * (axis[k] - start) >= 0) axis[k] += delta;
      }
    }
    function walk(steps, hot, cold) {
      let score = cost(), best = save(score), heat = hot;
      const cooling = Math.pow(cold / hot, 1 / steps);
      for (let k = 0; k < steps; k++) {
        savedX.set(x); savedY.set(y); move(); heat *= cooling;
        const limit = score - heat * Math.log(random() + 1e-12), next = cost(limit);
        if (next < limit) {
          score = next;
          if (score < best.score - 1e-9) best = save(score);
        } else { x.set(savedX); y.set(savedY); }
      }
      return best;
    }
    const work = Math.min(5000, Math.floor(550000 / (12 * n + m * (n + 2 * m) + people.length ** 2 + fan.length))),
      starts = work >= 5000 ? 6 : work >= 1000 ? 3 : 1, pool = [], size = Math.ceil(Math.sqrt(inside.length)) + 1;
    // A connected seed also gives dense drawings a usable candidate without waiting for random cells to line up.
    for (let k = 0; k < starts; k++) {
      const cells = Array.from({ length: size * size }, (_, i) => i);
      inside.forEach((i, j) => {
        const cell = k ? cells.splice(pick(cells.length), 1)[0] : j;
        x[i] = cell % size; y[i] = Math.floor(cell / size);
      });
      let west = 0, east = 0;
      for (const i of outside) {
        x[i] = caller[i] ? -1 : Math.min(size, inside.length);
        y[i] = caller[i] ? west++ : east++;
      }
      if (!k) pool.push(save(cost()));
      pool.push(walk(Math.floor(work * .45 / starts), 14, 4));
    }
    // Stable sorting breaks ties by seed and move order. Refine the best starts, then polish individual slots and swaps.
    const order = (a, b) => a.score - b.score, keep = Math.min(starts, 3);
    for (const p of pool.sort(order).slice(0, keep)) {
      restore(p);
      let best = walk(Math.floor(work * .4 / keep), 5, 1.2), left = Math.floor(work * .15 / keep);
      for (let pass = 0; pass < 2 && left > 0; pass++) {
        const before = best;
        for (let i = 0; i < n && left > 0; i++) for (let j = -8; j < i && left > 0; j++, left--) {
          restore(best);
          if (j < 0) { const d = j + 8 + (j >= -4 ? 1 : 0); x[i] += d % 3 - 1; y[i] += Math.floor(d / 3) - 1; }
          else { swap(x, i, j); swap(y, i, j); }
          const score = cost(best.score);
          if (score < best.score - 1e-6) best = save(score);
        }
        if (before === best) break;
      }
      pool.push(best);
    }
    return pool.sort(order);
  }

  // Turn aligned cells into an acyclic set of hints. Never rewrite an existing hint or use a shadowed name.
  function hintLines(g, grid, model) {
    const { inside, outside, nodes, degree, manual, outgoing, level } = g, { x, y } = grid,
      name = i => model.shortName(nodes[i].id, level), done = new Set(g.anchors), lines = [],
      linked = (a, b) => outgoing[a].includes(b) || outgoing[b].includes(a),
      roots = inside.filter(i => !manual.has(i)).sort((a, b) => degree[b] - degree[a] || a - b);
    if (!roots.length) return null;
    if (!done.size) done.add(roots[0]);
    const left = Math.min(...inside.map(i => x[i])), right = Math.max(...inside.map(i => x[i]));
    for (const group of [inside, outside]) {
      const external = group === outside;
      while (group.some(i => !done.has(i))) {
        let best = null, progress = false;
        for (const i of group) {
          if (done.has(i)) continue;
          if (manual.has(i)) {
            if (manual.get(i).refs.every(j => done.has(j))) { done.add(i); progress = true; }
            continue;
          }
          for (const j of done) {
            const dx = x[i] - x[j], dy = y[i] - y[j];
            if ((!dx && !dy) || (dx && dy)) continue;
            const row = !dy, d = row ? dx : dy, refs = [j], axis = row ? x : y;
            let rank;
            if (external) {
              if (!nodes[j].ext && row !== (x[i] < left || x[i] > right)) continue;
              rank = (nodes[j].ext ? 1000 : 0) + (linked(i, j) ? 0 : 100) + Math.abs(d);
            } else {
              if (Math.abs(d) > 1) {
                const other = inside.find(k => done.has(k) && axis[k] === axis[i] - Math.sign(d));
                if (other === undefined) continue;
                refs.push(other);
              }
              rank = (refs.length > 1 ? 6 : 0) + (linked(i, j) ? 0 : row ? 8 : 9) + (row ? 0 : .5);
            }
            if (!best || rank < best.rank) best = { rank, i, refs, side: row ? (d > 0 ? 'right-of' : 'left-of') : (d > 0 ? 'below' : 'above') };
          }
        }
        if (!best) { if (progress) continue; return null; }
        if ([best.i, ...best.refs].some(i => name(i) == null)) return null;
        lines.push(`${name(best.i)} ${best.side} ${best.refs.map(name).join(', ')}`);
        done.add(best.i);
      }
    }
    return lines;
  }

  function measure(scene) {
    const { edges, bounds } = scene,
      boxes = scene.labelBoxes.map(([x, y, w, h]) => [x - w + 6, y - h + 3, x + w - 6, y + h - 3]);
    let cross = 0, over = 0, bent = 0, length = 0;
    edges.forEach(({ pts }, i) => {
      for (let j = 0; j < i; j++) cross += Arc23.countCrossings(pts, edges[j].pts);
      const a = pts[0], b = pts[pts.length - 1];
      if (Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) >= 25) bent++;
      for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    });
    boxes.forEach(([l, t, r, b], i) => {
      for (let j = 0; j < i; j++) {
        const q = boxes[j];
        if (l < q[2] && q[0] < r && t < q[3] && q[1] < b) over++;
      }
      edges.forEach(({ pts }, j) => {
        if (j !== i && pts.some(([x, y]) => x > l + 2 && x < r - 2 && y > t + 2 && y < b - 2)) over++;
      });
    });
    return { cross, over, score: 80 * cross + 30 * over + 16 * bent + Math.round(length) / 60 + 45 * Math.max(bounds[2] / 1250, bounds[3] / 760) };
  }

  function honors(g, scene) {
    const byId = new Map(scene.nodes.map(n => [n.id, n])), boxes = g.nodes.map(n => byId.get(n.id));
    for (const [i, { refs, row, sign, own }] of g.manual) {
      const axis = row ? 'x' : 'y', other = row ? 'y' : 'x';
      // Translating the composed boxes can leave aligned coordinates a few floating-point steps apart.
      if (!own && Math.abs(boxes[i][other] - boxes[refs[0]][other]) > 1e-9) return false;
      if (!refs.every(j => sign * (boxes[i][axis] - boxes[j][axis]) > 0)) return false;
    }
    return true;
  }

  function organizeLevel(model, level, style, withLines) {
    const g = graph(model, level);
    if (!g || g.inside.length < 2 || (g.inside.filter(i => !g.manual.has(i)).length < 2 && g.outside.every(i => g.manual.has(i)))) return null;
    const seen = new Set(), limit = g.edges.length + g.nodes.length > 24 ? 1 : 3;
    let best = null;
    for (const grid of search(g)) {
      if (seen.size >= limit) break;
      if (!Number.isFinite(grid.score)) continue;
      const lines = hintLines(g, grid, model);
      if (!lines?.length) continue;
      const text = withLines(lines);
      if (seen.has(text)) continue;
      seen.add(text);
      // With one finalist and manual hints there is no score to compare. Validate the same box positions
      // without routing every arrow here and then again when the editor draws the result.
      const onlyBoxes = limit === 1 && g.manual.size > 0;
      let scene;
      try { scene = Arc23.compose(Arc23.parse(text), level, 1200, 750, 'horizontal', style, undefined, onlyBoxes); }
      catch { continue; } // A landscape may already name the box on the opposite side of a hint.
      if (honors(g, scene)) {
        if (onlyBoxes) return text;
        const measured = measure(scene), total = grid.score + 28 * measured.cross + 10 * measured.over;
        if (!best || total < best.total) best = { total, score: measured.score, text };
      }
    }
    if (!best || (!g.manual.size && measure(Arc23.compose(model, level, 1200, 750, 'auto', style)).score <= best.score)) return null;
    return best.text;
  }

  Object.assign(Arc23, { organizeLevel });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
