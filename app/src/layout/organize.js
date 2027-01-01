// An explicit edit, never part of automatic layout. Search a small grid first, then route only the finalists.
(Arc23 => {
  const BOX_SIZE = [Arc23.BOX_WIDTH, Arc23.BOX_HEIGHT];

  function graph(model, level, view) {
    const nodes = view.nodes, ids = new Map(nodes.map((n, i) => [n.id, i])),
      // each connection counts, as when the boxes of a level are placed. The drawings of the finalists have the arrows that show
      links = view.apart.edges, edges = links.map(e => [ids.get(e.a), ids.get(e.b)]),
      incoming = nodes.map(() => []), outgoing = nodes.map(() => []),
      inside = [], outside = [], people = [], late = [], fan = [], manual = new Map();
    edges.forEach(([a, b], i) => {
      outgoing[a].push(b);
      incoming[b].push(a);
      if (links[i].dash) late[b] = (late[b] || 0) + 1;
    });
    const person = nodes.map(n => n.kind === 'person'),
      caller = nodes.map((n, i) => person[i] || outgoing[i].length > incoming[i].length),
      degree = nodes.map((n, i) => outgoing[i].length + incoming[i].length),
      front = nodes.map((n, i) => !n.ext && !person[i] && incoming[i].some(j => person[j])),
      entry = nodes.map((n, i) => !n.ext && incoming[i].some(j => nodes[j].ext && caller[j])),
      hasFront = front.some(Boolean),
      guest = nodes.map((n, i) => hasFront && !front[i] && !n.ext && !person[i] && !entry[i] && !outgoing[i].some(j => person[j]));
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
    // the domain of each box, or -1, and null in a level without domains
    const domains = (!level && model.domains) || [],
      cluster = domains.length ? nodes.map(n => domains.findIndex(d => d.ids.includes(n.id))) : null;
    return { cluster, nodes, edges, inside, outside, degree, caller, front, guest, entry, incoming, outgoing, person, people, late, fan,
      manual: ordered, anchors, level };
  }

  // What a box in the outline of another domain takes from the score.
  const MIXED = 120;

  function search(g) {
    const { cluster, nodes, edges, inside, outside, degree, caller, front, guest, entry, incoming, outgoing, person, people, late, fan, manual } = g,
      n = nodes.length, m = edges.length, average = inside.reduce((s, i) => s + degree[i], 0) / inside.length,
      x = new Int32Array(n), y = new Int32Array(n), along = new Uint8Array(n), dirs = new Uint8Array(m),
      // Marks by turn instead of Sets: nothing to clear and nothing to allocate in each candidate.
      cells = new Int32Array(4096), inCell = new Int32Array(4096), columns = new Int32Array(64), rows = new Int32Array(64),
      constraints = Array.from(manual, ([i, { refs, row, sign, own }]) => ({
        i, refs, sign, axis: row ? x : y, align: own ? null : row ? y : x,
      })),
      chains = nodes.map((_, i) => i).filter(i => incoming[i].length && outgoing[i].length),
      outgoingEdges = nodes.map(() => []),
      from = Int32Array.from(edges, e => e[0]), to = Int32Array.from(edges, e => e[1]),
      // With more edges than boxes, reuse each cross product across pairs of edges.
      sides = m > n ? new Int16Array(m * n) : null,
      lefts = new Int32Array(m), rights = new Int32Array(m), tops = new Int32Array(m), bottoms = new Int32Array(m),
      // What the score of a box depends on, in flat lists: they are read for every candidate.
      external = Uint8Array.from(nodes, node => (node.ext ? 1 : 0)), lateOnes = nodes.map((_, i) => i).filter(i => late[i]),
      isLate = Uint8Array.from(nodes, (_, i) => (late[i] ? 1 : 0)),
      pull = Float64Array.from(nodes, (_, i) => .08 * (degree[i] - average)),
      // The most that a box away from the middle can take from the score, for each step away.
      slack = -inside.reduce((sum, i) => sum + Math.min(0, pull[i]), 0),
      leading = Uint8Array.from(nodes, (_, i) => (front[i] || (!g.level && person[i]) ? 1 : guest[i] ? 2 : 0)),
      entering = Uint8Array.from(nodes, (_, i) => (entry[i] ? (front[i] ? 1 : 2) : 0)),
      turn = (a, b, c) => (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);

    for (let k = 0; k < m; k++) outgoingEdges[from[k]].push(k);

    // The arrows that go on from each arrow, in one list. Without a circle of arrows, backwards has each one after all that
    // go on from it, and one pass gives the longest run in one line.
    const nexts = [], firstNext = [0], runs = new Int32Array(m);
    let backwards = [];
    for (let k = 0; k < m; k++) {
      nexts.push(...outgoingEdges[to[k]]);
      firstNext.push(nexts.length);
    }
    const isAfter = new Uint8Array(m);
    for (let before = -1; before < backwards.length; ) {
      before = backwards.length;
      for (let k = m - 1; k >= 0; k--)
        if (!isAfter[k] && outgoingEdges[to[k]].every(e => isAfter[e])) { isAfter[k] = 1; backwards.push(k); }
    }
    if (backwards.length < m) backwards = null;
    // The direction and the cost of an arrow by itself, for each distance between its two boxes. The span checks in cost()
    // bound each axis to 60.
    const REACH = 64, WIDE = 2 * REACH, directions = new Uint8Array(WIDE * WIDE), lengths = new Float64Array(WIDE * WIDE),
      directionOf = (dx, dy) => (!dy ? (dx > 0 ? 1 : 2) : !dx ? (dy > 0 ? 4 : 8) : 0),
      lengthCost = (d, dy, len) => (d ? 2.38 * Math.max(0, len - 1)
        : 8.315 + (len > 2 ? 2.6 * (len - 2) + 10 : 0) + (Math.abs(dy) > 1 ? 2 : 0)),
      backCost = dx => (dx < 0 ? 2 - 1.277 * dx : dx === 0 ? 2.841 : 0);
    for (let dx = 1 - REACH; dx < REACH; dx++) for (let dy = 1 - REACH; dy < REACH; dy++) {
      const at = (dx + REACH) * WIDE + dy + REACH, d = directions[at] = directionOf(dx, dy);
      lengths[at] = lengthCost(d, dy, Math.abs(dx) + Math.abs(dy)) + backCost(dx);
    }
    const arrows = new Float64Array(1), aligned = new Int32Array(1);
    // The longest run of arrows that any candidate can have in one line, up to 8.
    let longest = m && 1;
    for (let ends = new Set(from); longest && longest < 8; longest++) {
      ends = new Set(edges.filter(e => ends.has(e[1])).map(e => e[0]));
      if (!ends.size) break;
    }

    let turnNumber = 0;
    function placeManual() {
      for (let k = 0; k < constraints.length; k++) {
        const { i, refs, sign, axis, align } = constraints[k];
        let last = sign * axis[refs[0]];
        for (let j = 1; j < refs.length; j++) last = Math.max(last, sign * axis[refs[j]]);
        axis[i] = sign * (last + 1);
        if (align) align[i] = align[refs[0]];
      }
    }

    function cost(limit = Infinity) {
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, s = 0;
      for (let k = 0; k < inside.length; k++) {
        const i = inside[k], u = x[i], v = y[i];
        if (u < left) left = u;
        if (u > right) right = u;
        if (v < top) top = v;
        if (v > bottom) bottom = v;
      }
      if (right - left > 30 || bottom - top > 30) return Infinity;
      const w = right - left + 1, h = bottom - top + 1, mx = (left + right) / 2, my = (top + bottom) / 2;
      let l = left, r = right, t = top, b = bottom;
      for (let k = 0; k < outside.length; k++) {
        const i = outside[k], u = x[i], v = y[i];
        if (u < l) l = u;
        if (u > r) r = u;
        if (v < t) t = v;
        if (v > b) b = v;
      }
      if (l < left - 15 || r > right + 15 || t < top - 15 || b > bottom + 15) return Infinity;
      const bound = atLeast(l, r, t, b, w, h, my);
      if (bound - 6.778 * Math.min(aligned[0], longest) >= limit + 1e-6) return Infinity;
      const straight = 6.778 * straightRun();
      if (bound - straight >= limit + 1e-6) return Infinity;

      turnNumber++;
      let usedColumns = 0, usedRows = 0;
      for (let k = 0; k < inside.length; k++) {
        const u = x[inside[k]] & 63, v = y[inside[k]] & 63;
        if (columns[u] !== turnNumber) { columns[u] = turnNumber; usedColumns++; }
        if (rows[v] !== turnNumber) { rows[v] = turnNumber; usedRows++; }
      }
      for (let i = 0; i < n; i++) {
        const cell = (x[i] & 63) + 64 * (y[i] & 63);
        if (cells[cell] === turnNumber) { s += 200; inCell[cell]++; }
        else { cells[cell] = turnNumber; inCell[cell] = 1; }
        if (isLate[i]) s += 3.954 * (my - y[i]);
        if (external[i]) continue;
        s += pull[i] * (Math.abs(x[i] - mx) + Math.abs(y[i] - my));
        if (leading[i] === 1) s += 9 * (x[i] - left);
        else if (leading[i] === 2 && x[i] === left) s += 2.355;
        if (entering[i]) s += .58 * (y[i] - top) + (entering[i] === 1 ? 0 : 1.73 * (x[i] - left));
      }
      for (let k = 0; k < people.length; k++) {
        s += 5.889 * (y[people[k]] - my);
        for (let j = 0; j < k; j++) if (y[people[j]] > y[people[k]]) s += 12;
      }
      for (const i of outside) {
        const west = x[i] < left, east = x[i] > right, north = y[i] < top, south = y[i] > bottom;
        if (!west && !east && !north && !south) { s += 200; continue; }
        if ((west || east) && (north || south)) s += 3.557;
        s += 6 * Math.max(0, left - x[i] - 1, x[i] - right - 1, top - y[i] - 1, y[i] - bottom - 1);
        if (person[i]) s += west ? 0 : north ? 18 : 40;
        else if (caller[i]) s += west ? 0 : 11.188;
        else s += west && !north && !south ? 18 : east ? 0 : .2;
      }
      s += 32.366 * Math.max((r - l + 1) * .32, (h + (b - t + 1 - h) * .4) * .355);
      s += 10 * w + 4.246 * h + .1 * (r - l + b - t + 2 - w - h) + .055 * (w * h - inside.length);
      s += 30 * (w + h - usedColumns - usedRows);
      // what the domains add is never less than nothing: a score that already lost does not need it
      if (cluster) {
        if (s + arrows[0] - straight >= limit + 1e-6) return Infinity;
        s += mixed();
      }
      // The score so far with all the arrows: what comes next only adds.
      let least = s + arrows[0] - straight;
      if (least >= limit + 1e-6) return Infinity;
      along.fill(0);
      for (let k = 0; k < m; k++) {
        const a = from[k], z = to[k], dx = x[z] - x[a], dy = y[z] - y[a], len = Math.abs(dx) + Math.abs(dy);
        const d = dirs[k];
        along[a] |= d; along[z] |= d << 4;
        s += lengthCost(d, dy, len);
        s += backCost(dx);
        if (len > 2 || (len === 2 && d))
          for (let over = countOver(a, dx, dy); over > 0; over--) {
            s += 28; least += 28;
            if (least >= limit + 1e-6) return Infinity;
          }
      }
      s -= straight;
      if (s >= limit) return Infinity;
      for (const i of chains) if (!(along[i] & (along[i] >> 4))) s += .3;
      for (let k = 0; k < fan.length; k++) {
        const o = fan[k][0], a = fan[k][1], z = fan[k][2];
        if (x[a] !== x[z]) continue;
        if (x[a] !== x[o] && (y[a] - y[o]) * (y[z] - y[o]) > 0) s += 9;
        if ((a < z) !== (y[a] < y[z])) s += .08;
      }
      if (s >= limit) return Infinity;
      return withCrossings(s, limit);
    }

    // With domains: a box inside the outline of a domain that is not its own, and two outlines one over the other, are worse
    // than anything else. The cells that a domain leaves empty count a little, so that its outline is small.
    const members = cluster ? Array.from({ length: Math.max(...cluster) + 1 }, (_, c) => inside.filter(i => cluster[i] === c)) : [],
      groups = members.map(list => Int32Array.from(list)), most = groups.length,
      firstColumn = new Int32Array(most), lastColumn = new Int32Array(most), firstRow = new Int32Array(most), lastRow = new Int32Array(most);
    function mixed() {
      let s = 0;
      for (let c = 0; c < most; c++) {
        const own = groups[c];
        let l = x[own[0]], r = l, t = y[own[0]], b = t;
        for (let k = 1; k < own.length; k++) {
          const u = x[own[k]], v = y[own[k]];
          if (u < l) l = u; else if (u > r) r = u;
          if (v < t) t = v; else if (v > b) b = v;
        }
        firstColumn[c] = l; lastColumn[c] = r; firstRow[c] = t; lastRow[c] = b;
        s += 3 * ((r - l + 1) * (b - t + 1) - own.length);
        for (let q = 0; q < c; q++)
          if (l <= lastColumn[q] && firstColumn[q] <= r && t <= lastRow[q] && firstRow[q] <= b) s += MIXED;
      }
      for (let k = 0; k < inside.length; k++) {
        const i = inside[k], u = x[i], v = y[i];
        for (let c = 0; c < most; c++)
          if (u >= firstColumn[c] && u <= lastColumn[c] && v >= firstRow[c] && v <= lastRow[c] && cluster[i] !== c) s += MIXED;
      }
      return s;
    }

    // Most candidates lose by their size and by the length of their arrows alone. This adds only that and what could take
    // from the score, except for the straight run, so only the others go through every question. Their score is then summed
    // in its own order: these sums are only compared, with a margin for the rounding. It leaves the direction of each arrow
    // in dirs, what they cost by themselves in arrows, and how many are in line in aligned.
    function atLeast(l, r, t, b, w, h, my) {
      let s = 32.366 * Math.max((r - l + 1) * .32, (h + (b - t + 1 - h) * .4) * .355) + 10 * w + 4.246 * h - slack * (w + h - 2) / 2;
      for (let k = 0; k < lateOnes.length; k++) s += 3.954 * (my - y[lateOnes[k]]);
      for (let k = 0; k < people.length; k++) s += 5.889 * (y[people[k]] - my);
      let sum = 0, inLine = 0;
      for (let k = 0; k < m; k++) {
        const a = from[k], z = to[k], at = (x[z] - x[a] + REACH) * WIDE + y[z] - y[a] + REACH;
        dirs[k] = directions[at];
        if (dirs[k]) inLine++;
        sum += lengths[at];
      }
      aligned[0] = inLine;
      arrows[0] = sum;
      return s + sum;
    }

    // How many boxes an arrow goes over, besides its own two. It looks at the cells between them, which are few when the
    // arrow is short, or else at every box.
    function countOver(a, dx, dy) {
      const x0 = x[a], y0 = y[a], width = Math.abs(dx), height = Math.abs(dy), near = .34 * height + .32 * width;
      // Its own boxes are in the count: they are at the two ends of the line.
      let over = -2;
      if ((width + 1) * (height + 1) > n) {
        for (let i = 0; i < n; i++) {
          const u = x[i] - x0, v = y[i] - y0;
          if (u * (u - dx) <= 0 && v * (v - dy) <= 0 && Math.abs(dx * v - dy * u) < near) over++;
        }
        return over;
      }
      const right = dx < 0 ? -1 : 1, down = dy < 0 ? -1 : 1;
      for (let i = 0; i <= width; i++) for (let j = 0; j <= height; j++) {
        const cell = ((x0 + i * right) & 63) + 64 * ((y0 + j * down) & 63);
        if (cells[cell] === turnNumber && Math.abs(width * j - height * i) < near) over += inCell[cell];
      }
      return over;
    }

    // How many arrows in a row go the same way, up to 8.
    function straightRun() {
      let spine = 0;
      if (backwards) {
        for (let q = 0; q < m; q++) {
          const k = backwards[q], d = dirs[k];
          if (!d) continue;
          let run = 1;
          for (let j = firstNext[k]; j < firstNext[k + 1]; j++) if (dirs[nexts[j]] === d) {
            run += runs[nexts[j]];
            break;
          }
          runs[k] = run;
          if (run > spine) spine = run;
        }
        return Math.min(spine, 8);
      }
      for (let k = 0; k < m && spine < longest; k++) {
        const d = dirs[k];
        if (!d) continue;
        let run = 1;
        for (let e = k; run < 8; run++) {
          const list = outgoingEdges[to[e]];
          let j = 0;
          while (j < list.length && dirs[list[j]] !== d) j++;
          if (j === list.length) break;
          e = list[j];
        }
        if (run > spine) spine = run;
      }
      return spine;
    }

    function withCrossings(s, limit) {
      // For sparse graphs, testing pairs directly avoids building a mostly unused table.
      if (!sides) {
        for (let k = 0; k < m; k++) {
          const a = from[k], z = to[k],
            l = lefts[k] = Math.min(x[a], x[z]), r = rights[k] = Math.max(x[a], x[z]),
            t = tops[k] = Math.min(y[a], y[z]), b = bottoms[k] = Math.max(y[a], y[z]);
          for (let j = 0; j < k; j++) {
            // Most pairs are apart.
            if (lefts[j] > r || rights[j] < l || tops[j] > b || bottoms[j] < t) continue;
            const c = from[j], d = to[j];
            if (turn(a, z, c) * turn(a, z, d) < 0 && turn(c, d, a) * turn(c, d, z) < 0) {
              s += 28;
              if (s >= limit) return Infinity;
            }
          }
        }
        return s;
      }
      // The span checks above bound each axis to 60. Cross products fit in 16 bits.
      // Pairs sharing a box have a zero side, so they never count as a crossing.
      for (let k = 0; k < m; k++) {
        const a = from[k], z = to[k], u = x[a], v = y[a], dx = x[z] - u, dy = y[z] - v, row = k * n;
        for (let i = 0; i < n; i++) sides[row + i] = dx * (y[i] - v) - dy * (x[i] - u);
        for (let j = 0; j < k; j++) {
          if (sides[row + from[j]] * sides[row + to[j]] < 0 && sides[j * n + a] * sides[j * n + z] < 0) {
            s += 28;
            if (s >= limit) return Infinity;
          }
        }
      }
      return s;
    }

    // Deterministic annealing. Count work, not milliseconds: the same input gets the same candidates on slow machines.
    // The seed stays in a list: a variable that functions share would allocate a number at each step.
    const seed = Int32Array.of(66), random = () => {
      let v = seed[0];
      v ^= v << 13; v ^= v >>> 17; v ^= v << 5;
      seed[0] = v;
      return (v >>> 0) / 4294967296;
    }, pick = size => (random() * size) | 0,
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
    // With domains, half of the moves are of a whole domain or stay inside one.
    function domainMove() {
      const z = random(), c = pick(members.length), own = members[c];
      if (z < .35) {
        const dx = pick(3) - 1, dy = pick(3) - 1;
        for (const i of own) { x[i] += dx; y[i] += dy; }
      } else if (z < .6) {
        // two domains change places
        const other = members[pick(members.length)], corner = (axis, list) => list.reduce((v, i) => Math.min(v, axis[i]), Infinity);
        for (const axis of [x, y]) {
          const d = corner(axis, other) - corner(axis, own);
          for (const i of own) axis[i] += d;
          if (other !== own) for (const i of other) axis[i] -= d;
        }
      } else {
        const i = own[pick(own.length)], j = own[pick(own.length)];
        if (z < .85) { swap(x, i, j); swap(y, i, j); }
        else { x[i] = x[j] + pick(3) - 1; y[i] = y[j] + pick(3) - 1; }
      }
    }

    // A start where each domain is a block, as square as it can be, and the boxes of none are another one. The blocks change
    // places, and the boxes of each one among themselves, while their arrows get shorter: it only looks at the arrows of what
    // moves, so it also serves a drawing too large for the other moves.
    function inBlocks(shuffle) {
      const loners = inside.filter(i => cluster[i] < 0),
        blocks = [...members, ...(loners.length ? [loners] : [])].map(list => {
          const w = Math.ceil(Math.sqrt(list.length)), h = Math.ceil(list.length / w);
          // the cells that are left are also places to go to
          return { w, h, cells: Array.from({ length: w * h }, (_, k) => list[k] ?? -1) };
        }),
        across = Math.ceil(Math.sqrt(blocks.length)), slots = blocks.map((_, k) => k),
        incident = nodes.map(() => []);
      edges.forEach(([a, b], k) => { incident[a].push(k); incident[b].push(k); });
      const spread = () => {
        const widths = [], heights = [];
        blocks.forEach((b, k) => {
          const u = slots[k] % across, v = Math.floor(slots[k] / across);
          widths[u] = Math.max(widths[u] ?? 0, b.w); heights[v] = Math.max(heights[v] ?? 0, b.h);
        });
        blocks.forEach((b, k) => {
          const u = slots[k] % across, v = Math.floor(slots[k] / across), sum = list => list.reduce((a, q) => a + q, 0);
          b.x = sum(widths.slice(0, u)); b.y = sum(heights.slice(0, v));
          b.cells.forEach((i, q) => { if (i >= 0) put(b, q); });
        });
      }, put = (b, q) => { const i = b.cells[q]; if (i >= 0) { x[i] = b.x + q % b.w; y[i] = b.y + Math.floor(q / b.w); } },
        // an arrow in line with others goes over what is between its two boxes
        arrowCost = k => {
          const dx = x[to[k]] - x[from[k]], dy = y[to[k]] - y[from[k]], len = Math.abs(dx) + Math.abs(dy), d = directionOf(dx, dy);
          return lengthCost(d, dy, len) + backCost(dx) + (d ? 14 * (len - 1) : 0);
        },
        total = list => { let s = 0; for (const k of list) if (!external[from[k]] && !external[to[k]]) s += arrowCost(k); return s; },
        all = edges.map((_, k) => k);
      if (shuffle) for (let k = slots.length - 1; k > 0; k--) { const j = pick(k + 1); [slots[k], slots[j]] = [slots[j], slots[k]]; }
      spread();
      const rounds = 3, blockMoves = Math.min(200, 12 * blocks.length), boxMoves = Math.min(60 * inside.length, 3600);
      for (let r = 0; r < rounds; r++) {
        let now = total(all);
        for (let k = 0; k < blockMoves && blocks.length > 1; k++) {
          const a = pick(blocks.length), b = pick(blocks.length);
          if (a === b) continue;
          [slots[a], slots[b]] = [slots[b], slots[a]];
          spread();
          const next = total(all);
          if (next <= now) now = next;
          else { [slots[a], slots[b]] = [slots[b], slots[a]]; spread(); }
        }
        for (let k = 0; k < boxMoves; k++) {
          const b = blocks[pick(blocks.length)], p = pick(b.cells.length), q = pick(b.cells.length), i = b.cells[p], j = b.cells[q];
          if (p === q || i + j === -2) continue;
          const mine = [...(i >= 0 ? incident[i] : []), ...(j >= 0 ? incident[j].filter(e => i < 0 || !incident[i].includes(e)) : [])],
            before = total(mine), change = () => { [b.cells[p], b.cells[q]] = [b.cells[q], b.cells[p]]; put(b, p); put(b, q); },
            heat = 8 * (1 - (r * boxMoves + k) / (rounds * boxMoves));
          change();
          if (total(mine) - before > -heat * Math.log(random() + 1e-12)) change();
        }
      }
    }
    // The boxes of the domains apart, when a start or its moves left them mixed.
    function apart(p) {
      restore(p);
      if (mixed() < MIXED) return p;
      const u = inside.map(i => x[i]), v = inside.map(i => y[i]);
      Arc23.separateDomains({ u, v, cluster: inside.map(i => cluster[i]), loose: inside.map(() => false) });
      inside.forEach((i, k) => { x[i] = u[k]; y[i] = v[k]; });
      const right = Math.max(...u) + 1;
      for (const i of outside) x[i] = caller[i] ? -1 : right;
      placeManual();
      return save(cost());
    }

    // Every free cell for each box, every swap of two, and every swap of two rows or columns, until nothing improves.
    function polish(p) {
      let best = p;
      const better = () => {
        placeManual();
        const score = cost(best.score - 1e-6);
        if (score < best.score - 1e-6) best = save(score);
      };
      for (let pass = 0; pass < 8; pass++) {
        const before = best;
        for (let i = 0; i < n; i++) {
          if (manual.has(i) && !manual.get(i).own) continue;
          const l = Math.min(...best.x) - 1, r = Math.max(...best.x) + 1, t = Math.min(...best.y) - 1, b = Math.max(...best.y) + 1;
          for (let u = l; u <= r; u++) for (let v = t; v <= b; v++) {
            if (u === best.x[i] && v === best.y[i]) continue;
            restore(best); x[i] = u; y[i] = v; better();
          }
        }
        for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) {
          restore(best); swap(x, i, j); swap(y, i, j); better();
        }
        for (const axis of [x, y]) for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) {
          restore(best);
          if (axis[i] === axis[j]) continue;
          exchange(axis, axis[i], axis[j]); better();
        }
        if (before === best) break;
      }
      return best;
    }
    // The places that a rejected candidate goes back to.
    function keep() {
      for (let i = 0; i < n; i++) { savedX[i] = x[i]; savedY[i] = y[i]; }
    }
    function unchanged() {
      for (let i = 0; i < n; i++) if (x[i] !== savedX[i] || y[i] !== savedY[i]) return false;
      return true;
    }
    function walk(steps, hot, cold) {
      let score = cost(), best = save(score), heat = hot;
      keep();
      const cooling = Math.pow(cold / hot, 1 / steps);
      for (let k = 0; k < steps; k++) {
        if (cluster && random() < .5) domainMove(); else move();
        placeManual(); heat *= cooling;
        // An exchange of equal rows, a self-swap or a zero step leaves the score unchanged.
        // Still consume the draw and cool the walk, so later moves stay identical.
        const draw = random();
        if (unchanged()) continue;
        const limit = score - heat * Math.log(draw + 1e-12), next = cost(limit);
        if (next < limit) {
          score = next; keep();
          if (score < best.score - 1e-9) best = save(score);
        } else for (let i = 0; i < n; i++) { x[i] = savedX[i]; y[i] = savedY[i]; }
      }
      return best;
    }
    // Many short starts, the best ones again from where they stopped, and a last pass on each finalist. A drawing with
    // many arrows costs more for each candidate, so it gets fewer of them and takes about the same time.
    const order = (a, b) => a.score - b.score,
      different = list => list.sort(order).filter((p, i) => !i || p.score - list[i - 1].score > 1e-6),
      // Leave time to route the arrows after the search, especially when many pairs can cross.
      work = 12 * n + m * (n + 2 * m) + people.length ** 2 + fan.length,
      effort = Math.min(1, (n / 13) ** 1.5, 1100 / work) * Math.min(1, (1400 / work) ** 2),
      starts = effort < .01 ? 4 : effort < .1 ? 8 : 20,
      size = Math.ceil(Math.sqrt(inside.length)) + 1;
    let pool = [], connected;
    for (let k = 0; k < starts; k++) {
      const free = Array.from({ length: size * size }, (_, i) => i);
      inside.forEach((i, j) => {
        const cell = k ? free.splice(pick(free.length), 1)[0] : j;
        x[i] = cell % size; y[i] = Math.floor(cell / size);
      });
      if (cluster) inBlocks(k > 0);
      const end = cluster ? Math.max(...inside.map(i => x[i])) + 1 : size;
      let west = 0, east = 0;
      for (const i of outside) {
        x[i] = caller[i] ? -1 : end;
        y[i] = caller[i] ? west++ : east++;
      }
      placeManual();
      if (!k) pool.push(connected = save(cost()));
      pool.push(walk(Math.ceil(2500 * effort), 14, 4));
    }
    pool = different(pool).slice(0, 6).flatMap(p =>
      [p, ...[0, 1].map(() => { restore(p); return walk(Math.ceil(5000 * effort), 5, 1.2); })]);
    pool = different(pool).slice(0, 4).map(p => (effort > .1 ? polish(p) : p));
    if (cluster) pool = different([...pool, connected].map(apart));
    // The connected seed goes last: in a dense drawing, no finalist may have its boxes in line to be written as positions.
    return [...pool.sort(order), connected];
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

  // The arrows count as they are placed, before they go on to the outline of a shape
  function measure(composed) {
    const scene = composed.plain ?? composed,
      { edges, bounds } = scene,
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

  // A position between two domains, or between one and a box outside it, may have to give way to the outlines.
  function honors(g, scene) {
    const byId = new Map(scene.nodes.map(n => [n.id, n])), boxes = g.nodes.map(n => byId.get(n.id));
    for (const [i, { refs, row, sign, own }] of g.manual) {
      const axis = row ? 'x' : 'y', other = row ? 'y' : 'x';
      if (g.cluster && refs.some(j => g.cluster[j] !== g.cluster[i])) continue;
      // Translating the composed boxes can leave aligned coordinates a few floating-point steps apart.
      if (!own && Math.abs(boxes[i][other] - boxes[refs[0]][other]) > 1e-9) return false;
      if (!refs.every(j => sign * (boxes[i][axis] - boxes[j][axis]) > 0)) return false;
    }
    return true;
  }

  // ---------- a level with fewer than two boxes inside: its neighbors around the one in the middle, or around the frame

  const TURNED = { below: 'right', right: 'below', above: 'left', left: 'above' },
    SIDES = ['left', 'right', 'above', 'below'],
    // How much better a drawing has to be to change the text
    GAIN = 3,
    // What two neighbors on the same side take from the score, and a drawing with the middle at the edge of its neighbors
    TOGETHER = 12,
    OFF_CENTER = 60,
    // How far from the center, in the two directions, it may go
    AWAY = .3,
    // What an arrow takes when its text leaves less than SEEN of it to be seen, and a neighbor behind another one
    HIDDEN = 30,
    SEEN = 30,
    BEHIND = 50,
    // With more arrows than these, as they are drawn, a click could take more than half a second
    MOST_ARROWS = 30;

  // What a neighbor takes from the score by its side: the flow goes from left to right, as in the other levels
  const sideCost = (person, caller, side) =>
    side === (caller ? 'left' : 'right') ? 0 : side === 'above' || side === 'below' ? (person ? 18 : caller ? 6 : 2) : person ? 40 : 12;

  // The side of the frame where a box is, as the search sees it, from left to right: one in a corner is before or after it
  function sideOf(n, [l, t, r, b], vertical) {
    const [w, h] = BOX_SIZE, beyond = { left: l - n.x - w, right: n.x - r, above: t - n.y - h, below: n.y - b },
      gap = side => beyond[vertical ? TURNED[side] : side];
    return SIDES.find((side, i) => i < 2 && gap(side) > 0) ?? (gap('above') > gap('below') ? 'above' : 'below');
  }

  // What may not grow in a drawing: crossings, texts over others, and arrows and texts over boxes, the title or the frame
  function faultsAround(scene) {
    const { nodes, frame, titleBox } = scene, { edges, labelBoxes } = scene.plain ?? scene, [w, h] = BOX_SIZE,
      written = edges.filter(e => e.text.length), { cross, over } = measure(scene),
      { size, techSize, seen } = scene.style.arrows.text,
      // their letters, and not the room that is kept for them
      texts = labelBoxes.map(([x, y, , b], i) => {
        const a = Math.max(...written[i].text.map((t, j) => Arc23.emWidth(t) * (written[i].isTech[j] ? techSize : size))) / 2 * seen - 1;
        return [x - a, y - b + 5, x + a, y + b - 5];
      }),
      meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3],
      within = a => a[0] >= frame[0] && a[1] >= frame[1] && a[2] <= frame[2] && a[3] <= frame[3],
      count = (list, f) => list.filter(f).length;
    let arrows = 0, covered = 0;
    for (const n of nodes) {
      const box = [n.x + 3, n.y + 3, n.x + w - 3, n.y + h - 3];
      arrows += count(edges, e => e.a !== n.id && e.b !== n.id && Arc23.crossesRect(e.pts, box));
      covered += count(texts, t => meet(t, box));
    }
    return [
      cross, over, arrows, covered,
      titleBox ? count(edges, e => Arc23.crossesRect(e.pts, titleBox)) + count(texts, t => meet(t, titleBox)) : 0,
      frame ? count(written, (e, i) => meet(texts[i], frame) && !within(texts[i])) : 0,
    ];
  }

  // No position can name the open box: the neighbors hang from each other, and each drawing is made to see where they end.
  // The ones that the person placed, and the ones that these hang from, stay
  function organizeAround(model, level, style, withLines, { vertical = false, curved }, view) {
    const outer = view.nodes.filter(n => n.ext), inner = view.nodes.find(n => !n.ext && n.id !== level),
      shown = new Set(view.nodes.map(n => n.id)), name = id => model.shortName(id, level),
      anchor = inner && name(inner.id) != null ? inner.id : null,
      written = model.hints.filter(h => h.scope === level && shown.has(h.x) && shown.has(h.y)),
      // also by something that the level does not show: a box takes one position, and that line stays
      spoken = new Set(model.hints.filter(h => h.scope === level).map(h => h.x)),
      links = [...view.apart.edges, ...view.outerEdges].filter(e => e.a !== e.b),
      // every connection, also the ones to the whole level that it does not repeat: the drawing is made with them, so they take
      // time and choose the side of each neighbor. What is read or measured, below, has only the arrows that are drawn
      arrows = links.length + view.apart.wholeEdges.length,
      caller = new Map(outer.map(n => {
        const all = [...view.apart.edges, ...view.apart.wholeEdges];
        return [n.id, all.filter(e => e.a === n.id).length >= all.filter(e => e.b === n.id).length];
      })),
      // what a text takes in the smallest gap there is: between two columns a long word is enough, and between two rows a second line
      narrow = new Map(outer.map(n => {
        const longest = Math.max(0, ...[...view.edges, ...view.wholeEdges].filter(e => e.a === n.id || e.b === n.id).map(e => [...e.labels, ...e.techs].join(' ').length));
        return [n.id, longest > (vertical ? 10 : 18) ? 10 : 0];
      })),
      directions = new Map(model.directions).set(level, vertical ? 'vertical' : 'horizontal'),
      draw = (hints, quick) => Arc23.compose(
        { ...model, directions, hints: vertical ? hints.map(h => ({ ...h, side: TURNED[h.side] })) : hints },
        level, 1200, 750, undefined, style, undefined, quick, curved, quick,
      ),
      [w, h] = BOX_SIZE,
      // the frame, which a quick drawing does not have, or the box alone
      middleOf = scene => {
        if (scene.frame) return scene.frame;
        const n = scene.vacant ?? scene.nodes.find(q => !q.ext), [l, t, r, b] = view.alone ? [0, 0, 0, 0] : Arc23.frameMargins(Arc23.styleOf(style));
        return [n.x - l, n.y - t, n.x + w + r, n.y + h + b];
      },
      // whether the boxes of a position are on the sides that it says
      holds = (scene, { x, y, ys, side }) => {
        const at = id => scene.nodes.find(n => n.id === id), real = vertical ? TURNED[side] : side,
          axis = real === 'left' || real === 'right' ? 'x' : 'y', sign = real === 'left' || real === 'above' ? -1 : 1;
        return [y, ...ys].every(id => !shown.has(id) || sign * (at(x)[axis] - at(id)[axis]) > 0);
      };

    // no neighbors, as in the Overview or an empty drawing
    if (!outer.length) return null;

    // Each complete drawing of so many arrows may take more than 100 ms, and it needs at least two. Connections joined in one
    // arrow count once: they take almost no time. The ones that the level does not repeat count too: the drawing is made with them
    if (view.edges.length + view.allWhole.length + view.outerEdges.length > MOST_ARROWS) return false;

    // whether a position leads back to its own box, which the language does not accept
    function hasLoop(hints) {
      const refs = new Map(hints.map(q => [q.x, [q.y, ...q.ys]])), leads = (id, seen) => seen.includes(id) || (refs.get(id) ?? []).some(y => leads(y, [...seen, id]));
      return hints.some(q => leads(q.x, []));
    }

    // the arrows as they are drawn
    function drawnArrows(scene) {
      let { score } = measure(scene);
      const { edges, labelBoxes } = scene.plain ?? scene;
      edges.filter(e => e.text.length).forEach(({ pts }, i) => {
        const [x, y, a, b] = labelBoxes[i];
        let seen = 0;
        for (let k = 1; k < pts.length; k++) {
          const [[u, v], [p, q]] = [pts[k - 1], pts[k]], parts = Math.ceil(Math.hypot(p - u, q - v) / 4);
          for (let j = .5; j < parts; j++)
            if (Math.abs(u + (p - u) * j / parts - x) > a - 6 || Math.abs(v + (q - v) * j / parts - y) > b - 3) seen += Math.hypot(p - u, q - v) / parts;
        }
        if (seen < SEEN) score += HIDDEN;
      });
      return score;
    }

    // The arrows of a quick drawing, as straight lines. room has how wide and how high the texts of each box are
    function straightArrows(scene, room) {
      const middle = middleOf(scene), at = new Map(scene.nodes.map(n => [n.id, n])), [l, t, r, b] = middle,
        center = n => [n.x + w / 2, n.y + h / 2], outer = scene.nodes.filter(n => n.ext),
        boxes = [[l, t, r, b], ...outer.map(n => [n.x, n.y, n.x + w, n.y + h])],
        [left, top, right, bottom] = [0, 1, 2, 3].map(k => Math[k < 2 ? 'min' : 'max'](...boxes.map(q => q[k]))),
        lines = [];
      let score = 45 * Math.max((right - left) / 1250, (bottom - top) / 760);
      for (const n of outer) if (n.ext === 1) {
        const c = center(n), to = [Math.max(l + 20, Math.min(r - 20, c[0])), Math.max(t + 20, Math.min(b - 20, c[1]))],
          [u, v] = [Math.max(l - n.x - w, n.x - r), Math.max(t - n.y - h, n.y - b)], text = room.get(n.id);
        lines.push({ n, pts: [c, to] });
        if (text && (u > v ? u - text[0] : v - text[1]) < SEEN) score += HIDDEN;
      }
      for (const e of links) if (at.get(e.a)?.ext && at.get(e.b)?.ext) lines.push({ n: at.get(e.a), other: at.get(e.b), pts: [center(at.get(e.a)), center(at.get(e.b))] });
      lines.forEach(({ n, other, pts }, i) => {
        score += Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) / 60;
        for (let j = 0; j < i; j++) score += 80 * Arc23.countCrossings(pts, lines[j].pts);
        for (const q of outer) if (q !== n && q !== other && Arc23.crossesRect(pts, [q.x, q.y, q.x + w, q.y + h])) score += BEHIND;
        if (other && Arc23.crossesRect(pts, middle)) score += BEHIND;
      });
      return score;
    }

    function scoreOf(scene, arrows) {
      const middle = middleOf(scene), counts = { left: 0, right: 0, above: 0, below: 0 }, around = [...middle], near = [];
      let score = arrows;
      for (const n of scene.nodes) {
        if (!n.ext) continue;
        const side = sideOf(n, middle, vertical), real = vertical ? TURNED[side] : side, across = real === 'left' || real === 'right' ? 'y' : 'x';
        if (n.ext === 1) {
          // one behind the other: the arrow of the farther one goes around
          score += BEHIND * near.filter(q => q.side === side && Math.abs(q.n[across] - n[across]) < (across === 'y' ? h : w)).length;
          near.push({ n, side });
        }
        score += TOGETHER * counts[side]++ + sideCost(n.kind === 'person', caller.get(n.id), side);
        around[0] = Math.min(around[0], n.x); around[1] = Math.min(around[1], n.y);
        around[2] = Math.max(around[2], n.x + w); around[3] = Math.max(around[3], n.y + h);
      }
      // how far the middle is from the center of its neighbors, from 0 to 1 in each direction
      const off = [0, 1].map(k => Math.abs(around[k] + around[k + 2] - middle[k] - middle[k + 2]) / (around[k + 2] - around[k]));
      return { score: score + OFF_CENTER * (off[0] + off[1]), off: off[0] + off[1] };
    }

    // The lists of each side, from the first to the last box, where the boxes of `still` keep their places among the others
    function around(hints, today) {
      const placed = new Set(hints.map(q => q.x)), middle = middleOf(today),
        held = new Set([...model.hints.filter(q => q.scope === level), ...hints].flatMap(q => [q.y, ...q.ys])),
        places = new Map(today.nodes.filter(n => n.ext).map(n => [n.id, sideOf(n, middle, vertical)])),
        along = n => (vertical ? n.x : n.y),
        loose = today.nodes.filter(n => n.ext && !placed.has(n.id)).sort((a, b) => along(a) - along(b)),
        // further out than the ones linked to the middle: they go with the drawing
        still = new Set(loose.filter(n => n.ext > 1 || held.has(n.id) || spoken.has(n.id) || name(n.id) == null).map(n => n.id)),
        taken = { left: 0, right: 0, above: 0, below: 0 };
      for (const id of placed) if (places.has(id)) taken[places.get(id)]++;
      const start = { left: [], right: [], above: [], below: [] };
      for (const n of loose) if (n.ext === 1) start[caller.get(n.id) ? 'left' : 'right'].push(n.id);
      return { start, still, taken };
    }

    // How good the lists are, before any drawing: a cell for each box, and the one in the middle at (0, 0)
    function guess(lists, taken) {
      const cells = new Map(), people = id => model.nodes.get(id).kind === 'person';
      let score = 0;
      for (const side of SIDES) {
        const list = lists[side], all = list.length + taken[side];
        score += TOGETHER * all * (all - 1) / 2;
        list.forEach((id, i) => {
          const v = i - (list.length - 1) / 2;
          cells.set(id, side === 'left' ? [-1, v] : side === 'right' ? [1, v] : side === 'above' ? [0, -1.2] : [0, 1.2]);
          score += sideCost(people(id), caller.get(id), side);
          // beside the one in the middle there is less room for a text
          if (!anchor && (side === 'above' || side === 'below')) score += narrow.get(id);
        });
      }
      // with no box of its own arrows there, a side is reached past another box, and its gap is what is left
      if (!anchor) for (const side of ['left', 'right'])
        if (lists[side].length && !lists[side].some(id => (caller.get(id) ? 'left' : 'right') === side))
          score += lists.above.length + lists.below.length ? 15 : 1000;
      const sizes = SIDES.map(side => lists[side].length + taken[side]),
        off = (a, b) => (!a === !b ? 0 : OFF_CENTER / 5);
      score += off(sizes[0], sizes[1]) + off(sizes[2], sizes[3]) + 6 * Math.max(sizes[0], sizes[1]);
      const lines = links.map(e => [cells.get(e.a) ?? [0, 0], cells.get(e.b) ?? [0, 0]]).filter(([a, b]) => a[0] || a[1] || b[0] || b[1]),
        turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      lines.forEach(([a, b], i) => {
        score += 2 * (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]));
        for (let j = 0; j < i; j++) {
          const [c, d] = lines[j];
          if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) score += 28;
        }
        // over another box, or over the one in the middle
        for (const p of [...cells.values(), [0, 0]]) {
          if (p === a || p === b || (!p[0] && !p[1] && ((!a[0] && !a[1]) || (!b[0] && !b[1])))) continue;
          const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
          if (!length) continue;
          const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
          if (k > 0 && k < 1 && Math.abs(a[0] + k * dx - p[0]) < .35 && Math.abs(a[1] + k * dy - p[1]) < .4) score += 28;
        }
      });
      return score;
    }

    // The best lists found by moving one box at a time, and by changing two of them, until nothing improves. It counts its
    // steps, and not the time: the same drawing always has the same answer
    function search({ start, still, taken }) {
      const found = new Map(), keyOf = lists => SIDES.map(side => lists[side].join()).join('|'),
        size = SIDES.reduce((s, side) => s + start[side].length, 0);
      let steps = Math.ceil(60000 / (size + links.length ** 2 / 4 + 4));
      const look = lists => {
          const key = keyOf(lists);
          if (!found.has(key)) { steps--; found.set(key, { lists, score: guess(lists, taken) }); }
          return found.get(key);
        },
        copy = lists => Object.fromEntries(SIDES.map(side => [side, [...lists[side]]])),
        hasRoom = (lists, side) => side === 'left' || side === 'right' || lists[side].length + taken[side] < 1;
      let best = look(start);
      for (let before = null; before !== best && steps > 0; ) {
        before = best;
        const all = SIDES.flatMap(side => best.lists[side].map(id => [id, side])), from = best.lists;
        for (const [id, side] of all) {
          if (still.has(id)) continue;
          for (const to of SIDES) {
            const less = copy(from);
            less[side].splice(less[side].indexOf(id), 1);
            if (!hasRoom(less, to)) continue;
            for (let i = 0; i <= less[to].length && steps > 0; i++) {
              const next = copy(less);
              next[to].splice(i, 0, id);
              const seen = look(next);
              if (seen.score < best.score - 1e-6) best = seen;
            }
          }
        }
        for (let i = 1; i < all.length; i++) for (let j = 0; j < i && steps > 0; j++) {
          const [[a, from1], [b, from2]] = [all[i], all[j]];
          if (from1 !== from2 && (still.has(a) || still.has(b))) continue;
          const next = copy(from), p = next[from1].indexOf(a), q = next[from2].indexOf(b);
          next[from1][p] = b; next[from2][q] = a;
          const seen = look(next);
          if (seen.score < best.score - 1e-6) best = seen;
        }
      }
      // a few of each shape, so that the drawings are not all almost the same
      const shapes = new Map();
      return [...found.values()].sort((a, b) => a.score - b.score).filter(({ lists }) => {
        const shape = SIDES.map(side => lists[side].length).join(), seen = shapes.get(shape) ?? 0;
        shapes.set(shape, seen + 1);
        return seen < 2;
      });
    }

    // The positions that put the boxes in their lists. from says what the ones above and below hang from
    function positionsOf(lists, still, from) {
      const added = [], roots = {},
        put = (x, side, y, ...ys) => added.push({ x, side, y, ys, own: false, scope: level }),
        // without a position, a box goes to the side of its arrows
        stays = (id, side) => still.has(id) || (caller.get(id) ? 'left' : 'right') === side;
      for (const side of ['left', 'right']) {
        const middle = (lists[side].length - 1) / 2;
        roots[side] = lists[side].map((id, i) => i).filter(i => stays(lists[side][i], side)).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
      }
      const { left, right } = lists, [above] = lists.above, [below] = lists.below,
        beside = (x, first) => {
          const [base, where] = from.split(' '), [side, list] = base === 'right' ? ['left', right] : ['right', left], last = list.length - 1;
          if (!list.length) return false;
          // in the row of the one in the middle, the drawing itself finds the place above or below it
          put(x, side, list[where === 'middle' ? (first ? last >> 1 : last + 1 >> 1) : first ? 0 : last]);
          return true;
        };
      if (above && still.has(above) || below && still.has(below)) return null;
      if (anchor) {
        if (above) put(above, 'above', anchor);
        if (below) put(below, 'below', anchor);
      } else {
        if (above && !beside(above, true)) return null;
        if (below && !beside(below, false)) return null;
      }
      for (const side of ['left', 'right']) {
        const list = lists[side];
        if (!list.length) continue;
        let root = roots[side];
        if (root === undefined) {
          root = (list.length - 1) >> 1;
          const other = lists[side === 'left' ? 'right' : 'left'], past = above ?? below;
          if (anchor) put(list[root], side, anchor);
          // past the box above or below the middle, in the row of the other side
          else if (past && other.length) put(list[root], side, other[(other.length - 1) >> 1], past);
          else return null;
        }
        for (let i = root - 1; i >= 0; i--) if (!still.has(list[i])) put(list[i], 'above', list[i + 1]);
        for (let i = root + 1; i < list.length; i++) if (!still.has(list[i])) put(list[i], 'below', list[i - 1]);
      }
      return added.some(q => [q.x, q.y, ...q.ys].some(id => name(id) == null)) ? null : added;
    }

    // The ways to hang the boxes above and below the middle, and how many drawings each round makes. These are
    // quick ones, with no arrows, and only the best are then complete: in one with a frame, its title and the outer boxes of each
    // side take many attempts
    const ways = anchor ? ['left'] : ['left middle', 'right middle', 'left end', 'right end'],
      drawings = Math.max(20, Math.round(90 * Math.min(1, 16 / arrows))),
      complete = Math.max(1, Math.round((!view.alone ? 5 : view.outerEdges.length ? 10 : 30) * Math.min(1, 8 / arrows)));
    let hints = written, today = draw(hints);
    const room = new Map(), { edges: drawn, labelBoxes } = today.plain ?? today;
    drawn.filter(e => e.text.length).forEach((e, i) => {
      for (const id of [e.a, e.b]) {
        const [a, b] = room.get(id) ?? [0, 0];
        room.set(id, [Math.max(a, 2 * labelBoxes[i][2] - 12), Math.max(b, 2 * labelBoxes[i][3] - 6)]);
      }
    });
    const added = [];
    // Once more from what it found, until nothing improves: a second click then has nothing to do
    for (let round = 0; round < 4; round++) {
      const ready = around(hints, today);
      if (SIDES.every(side => ready.start[side].every(id => ready.still.has(id)))) break;
      const faults = faultsAround(today), { score: now, off: was } = scoreOf(today, drawnArrows(today)),
        kept = hints.filter(q => holds(today, q)), tried = new Set(), candidates = [];
      let best = null;
      for (const { lists } of search(ready)) {
        if (tried.size >= drawings) break;
        for (const from of ways) {
          const next = positionsOf(lists, ready.still, from), key = next && JSON.stringify(next);
          if (!next?.length || tried.has(key) || tried.size >= drawings) continue;
          tried.add(key);
          const all = [...hints, ...next];
          if (hasLoop([...model.hints.filter(q => q.scope === level), ...all])) continue;
          const scene = draw(all, true);
          candidates.push({ next, all, ...scoreOf(scene, straightArrows(scene, room)) });
        }
      }
      candidates.sort((a, b) => a.score - b.score);
      for (const { next, all } of candidates.slice(0, complete)) {
        const scene = draw(all), { score, off } = scoreOf(scene, drawnArrows(scene));
        // never with the middle away from the center, unless it already was
        if (score >= (best?.score ?? now - GAIN) || off > Math.max(was, AWAY)) continue;
        if (![...kept, ...next].every(q => holds(scene, q))) continue;
        if (faultsAround(scene).some((v, i) => v > faults[i])) continue;
        best = { score, scene, next, all };
      }
      if (!best) break;
      added.push(...best.next);
      [hints, today] = [best.all, best.scene];
    }
    return added.length ? withLines(added.map(({ x, side, y, ys }) => `${name(x)} ${Arc23.SIDE_KEYWORDS[side]} ${[y, ...ys].map(name).join(', ')}`)) : null;
  }

  // The new text, null when nothing is better, or false when there are too many arrows and it did not try.
  // vertical and curved are how the level is drawn on the screen. They only count with fewer than two boxes inside: the other
  // levels are arranged from left to right, and turned by who asks
  function organizeLevel(model, level, style, withLines, look = {}) {
    const view = Arc23.buildView(model, level);
    if (view.nodes.filter(n => !n.ext).length < 2) return organizeAround(model, level, style, withLines, look, view);
    const g = graph(model, level, view);
    if (!g || (g.inside.filter(i => !g.manual.has(i)).length < 2 && g.outside.every(i => g.manual.has(i)))) return null;
    const seen = new Set(), limit = g.edges.length + g.nodes.length > 24 ? 1 : 3;
    // Routing the arrows of a large drawing only to compare takes a good part of the time. With domains, the blocks are much
    // smaller than what the automatic layout draws, and the size is enough to tell
    const bySize = g.cluster && g.nodes.length > 40,
      sizeOf = ({ nodes }) => {
        const [w, h] = ['x', 'y'].map(k => Math.max(...nodes.map(n => n[k])) - Math.min(...nodes.map(n => n[k])));
        return Math.max(w / 1250, h / 760);
      };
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
      const onlyBoxes = limit === 1 && (g.manual.size > 0 || bySize);
      let scene;
      try { scene = Arc23.compose(Arc23.parse(text), level, 1200, 750, 'horizontal', style, undefined, onlyBoxes); }
      catch { continue; } // A landscape may already name the box on the opposite side of a hint.
      if (honors(g, scene)) {
        if (g.manual.size && onlyBoxes) return text;
        if (bySize) {
          const before = ['horizontal', 'vertical'].map(d => sizeOf(Arc23.compose(model, level, 1200, 750, d, style, undefined, true)));
          return sizeOf(scene) < Math.min(...before) ? text : null;
        }
        const measured = measure(scene), total = grid.score + 28 * measured.cross + 10 * measured.over;
        if (!best || total < best.total) best = { total, score: measured.score, text };
      }
    }
    if (!best || (!g.manual.size && measure(Arc23.compose(model, level, 1200, 750, 'auto', style)).score <= best.score)) return null;
    return best.text;
  }

  Object.assign(Arc23, { organizeLevel });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
