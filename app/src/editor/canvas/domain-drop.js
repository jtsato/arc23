// Dropping a box in a drawing with domains: its cell in the grid of the level, and the domain that it joins or leaves.
(Arc23 => {
  const { editor, parse, compose, domainOf, joinDomain, leaveDomains, BOX_WIDTH, BOX_HEIGHT } = Arc23;
  const { state, positions, asIf, placedText, hintText, withHints, dropExtraHints } = editor;

  // the rows and columns of boxes in place: people, in some styles, are a little higher than the others of their row
  const TOUCH = 20;
  const tracksOf = places => {
    const tracks = [];
    for (const p of [...places].sort((a, b) => a - b)) if (!tracks.length || p - tracks[tracks.length - 1] > TOUCH) tracks.push(p);
    return tracks;
  };
  const trackAt = (tracks, p) => tracks.findLastIndex(q => q <= p + 0.5);

  // The domain of a box dropped there: the one whose outline has the middle of the box. One that is only partly out of its
  // own outline is still in it, so that it can make a new row or column of it
  function domainAt(box, px, py) {
    if (!Arc23.takesDomain(box.kind)) return null;
    const x = px + BOX_WIDTH / 2,
      y = py + BOX_HEIGHT / 2,
      { domains } = state.scene,
      over = domains.find(({ rect }) => x > rect[0] && x < rect[2] && y > rect[1] && y < rect[3]),
      own = domains.find(d => d.ids.includes(box.id));
    if (over || !own) return over ?? null;
    const [l, t, r, b] = own.rect;
    return px < r && px + BOX_WIDTH > l && py < b && py + BOX_HEIGHT > t ? own : null;
  }

  // The same rows and columns with no number left out, by box
  function closed(cells) {
    const ranks = [0, 1].map(k => [...new Set([...cells.values()].map(c => c[k]))].sort((a, b) => a - b));
    return new Map([...cells].map(([id, c]) => [id, c.map((v, k) => ranks[k].indexOf(v))]));
  }

  const span = list => [0, 1].flatMap(k => [Math.min(...list.map(c => c[k])), Math.max(...list.map(c => c[k]))]),
    overlap = (a, b) => a[0] <= b[1] && b[0] <= a[1] && a[2] <= b[3] && b[2] <= a[3];

  // One row or column joined to the one before it, or null: two with boxes of different parts, where no box is in the way and
  // no outline goes over another. The row and the column of the dropped box are the last choice
  function joinTracks(cells, groups, box, partOf) {
    const fits = next =>
      new Set([...next.values()].map(String)).size === next.size &&
      groups.every((ids, i) => {
        const area = span(ids.map(id => next.get(id)));
        return (
          groups.slice(0, i).every(other => !overlap(area, span(other.map(id => next.get(id))))) &&
          [...next].every(([id, c]) => ids.includes(id) || !overlap(area, [c[0], c[0], c[1], c[1]]))
        );
      });
    for (const mayMove of [false, true])
      for (const k of [1, 0])
        for (let t = Math.max(...[...cells.values()].map(c => c[k])); t > 0; t--) {
          const own = cells.get(box)[k],
            parts = [...cells].filter(([, c]) => c[k] === t || c[k] === t - 1).map(([id]) => partOf(id));
          if ((!mayMove && (own === t || own === t - 1)) || new Set(parts).size < 2) continue;
          const next = new Map([...cells].map(([id, c]) => [id, c.map((v, q) => (q === k && v >= t ? v - 1 : v))]));
          if (fits(next)) return next;
        }
    return null;
  }

  // Positions always go along a row or a column, so a group of boxes that shares none with the others cannot be said: one of
  // its rows or columns joins the next one
  function joined(cells, groups, box) {
    for (let now = cells; ; ) {
      // the group of each box: the ones that rows and columns link
      const group = new Map([...now.keys()].map(id => [id, id]));
      for (const k of [0, 1]) {
        const first = new Map();
        for (const [id, c] of now) {
          const other = first.get(c[k]);
          if (other === undefined) first.set(c[k], id);
          else {
            const [a, b] = [group.get(id), group.get(other)];
            if (a !== b) for (const [q, g] of group) if (g === a) group.set(q, b);
          }
        }
      }
      const next = new Set(group.values()).size > 1 && joinTracks(now, groups, box, id => group.get(id));
      if (!next) return now;
      now = next;
    }
  }

  // The nearest cell where the drawing can really put the box, or null when it is where it is. In the grid here, the even
  // numbers are the rows and the columns that there are, and the odd ones a new one between two of them
  // With asked, { side, reference }, the nearest cells on that side of that box, in its row or column, and always in the
  // domain where the box is
  function domainSlot(box, px, py, asked = null) {
    const { scene } = state,
      inner = scene.nodes.filter(n => !n.ext),
      others = inner.filter(n => n.id !== box.id),
      xs = tracksOf(inner.map(n => n.x)),
      ys = tracksOf(inner.map(n => n.y)),
      cellOf = n => [2 * trackAt(xs, n.x), 2 * trackAt(ys, n.y)],
      cells = new Map(others.map(n => [n.id, cellOf(n)])),
      from = scene.domains.find(d => d.ids.includes(box.id)) ?? null,
      to = asked ? from : domainAt(box, px, py),
      changes = to !== from,
      around = list => [
        Math.min(...list.map(c => c[0])),
        Math.min(...list.map(c => c[1])),
        Math.max(...list.map(c => c[0])),
        Math.max(...list.map(c => c[1])),
      ],
      has = ([l, t, r, b], [u, v]) => u >= l && u <= r && v >= t && v <= b,
      meets = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3],
      left = d => d.ids.filter(i => i !== box.id && cells.has(i)).map(i => cells.get(i)),
      outlines = scene.domains.filter(d => d !== to && left(d).length).map(d => around(left(d))),
      mine = to ? left(to) : [],
      strangers = others.filter(n => !to?.ids.includes(n.id)).map(n => cells.get(n.id)),
      allowed = cell => {
        if (outlines.some(o => has(o, cell))) return false;
        if (!mine.length) return true;
        const o = around([...mine, cell]);
        return !strangers.some(c => has(o, c)) && !outlines.some(q => meets(o, q));
      },
      placeOf = (tracks, k, size, gap) =>
        k < 0
          ? tracks[0] - size - gap
          : k > 2 * (tracks.length - 1)
            ? tracks[tracks.length - 1] + size + gap
            : (tracks[Math.floor(k / 2)] + tracks[Math.ceil(k / 2)]) / 2,
      taken = new Set([...cells.values()].map(String)),
      now = cellOf(box);
    const spots = [];
    for (let u = -2; u <= 2 * xs.length; u++)
      for (let v = -2; v <= 2 * ys.length; v++) {
        // -1 and the last odd one would be the same as the one beyond them
        if ([u, v].some((k, i) => k === -1 || k === 2 * [xs, ys][i].length - 1)) continue;
        if ((u % 2 && v % 2) || taken.has([u, v] + '') || !allowed([u, v])) continue;
        const x = placeOf(xs, u, BOX_WIDTH, 84),
          y = placeOf(ys, v, BOX_HEIGHT, 60),
          distance = Math.hypot(px - x, py - y) + (u % 2 || v % 2 ? 12 : 0);
        spots.push({ x, y, distance, cell: [u, v] });
      }
    spots.sort((a, b) => a.distance - b.distance);
    const isAsked = ([u, v]) => {
        const [a, b] = cells.get(asked.reference.id),
          k = asked.side === 'above' || asked.side === 'below' ? 1 : 0,
          sign = asked.side === 'above' || asked.side === 'left' ? -1 : 1;
        return [u, v][1 - k] === [a, b][1 - k] && sign * ([u, v][k] - [a, b][k]) > 0;
      },
      nearest = (asked ? spots.filter(s => isAsked(s.cell)) : spots).slice(0, 40);
    const groups = scene.domains
        .map(d => [...d.ids.filter(i => cells.has(i)), ...(d === to ? [box.id] : [])])
        .filter(ids => ids.length),
      before = new Map([...cells, [box.id, now]]),
      // on the same side of every other box, or in the same row or column: it is where it was
      isWhereItWas = after =>
        others.every(n => [0, 1].every(k => Math.sign(after.get(box.id)[k] - after.get(n.id)[k]) === Math.sign(before.get(box.id)[k] - before.get(n.id)[k])));
    // each attempt draws the boxes some times, and the help waits for it: a large drawing gets one
    const most = inner.length > 24 ? 1 : 8;
    let attempts = 0,
      tried = 0;
    for (const spot of nearest) {
      const exact = closed(new Map([...cells, [box.id, spot.cell]]));
      const mayStay = asked || changes;
      if (!mayStay && spot.cell + '' === now + '') return null;
      // an empty row or column closes, and so another cell may be the place where it is
      if (!mayStay && isWhereItWas(exact)) continue;
      let wanted = joined(exact, groups, box.id),
        { steps, left: unsaid } = stepsOf(wanted, box.id, asked);
      // in a large drawing with long outlines, two parts may wait one for the other: the nearest places join more of them
      for (let k = 0; !steps && tried < 3 && k < 20; k++) {
        const next = joinTracks(wanted, groups, box.id, id => unsaid.has(id));
        if (!next) break;
        wanted = next;
        ({ steps, left: unsaid } = stepsOf(wanted, box.id, asked));
      }
      tried++;
      if (!mayStay && isWhereItWas(wanted)) continue;
      const at = wanted.get(box.id),
        isAlone = k => others.every(n => wanted.get(n.id)[k] !== at[k]),
        isBeyond = [xs, ys].some((tracks, k) => (spot.cell[k] < 0 || spot.cell[k] >= 2 * tracks.length) && isAlone(k)),
        slot = { ...spot, onEdge: isBeyond, ...besideOf(box, at, wanted, others, to), others: [], same: [], wanted, to, from, changes, asked };
      if (asked) Object.assign(slot, asked, { beside: [asked], own: false });
      if (steps) return Object.assign(slot, { steps });
      // positions cannot say these rows and columns: only a place that an attempt reaches is offered
      if (attempts++ < most && (slot.text = reachedText(box, slot)) !== null) return slot;
    }
    return null;
  }

  // what the message says of a cell: the nearest box of its row or column, one connected to it first
  function besideOf(box, cell, cells, others, to) {
    const isLinked = linksOf(),
      beside = others
        .flatMap(n => {
          const [u, v] = cells.get(n.id),
            [a, c] = cell;
          if (u !== a && v !== c) return [];
          const side = u === a ? (c > v ? 'below' : 'above') : a > u ? 'right' : 'left';
          return [{ reference: n, side, far: Math.abs(u - a) + Math.abs(v - c) - (isLinked(n.id, box.id) ? 0.5 : 0) + (to && !to.ids.includes(n.id) ? 1 : 0) }];
        })
        .sort((a, b) => a.far - b.far);
    return { reference: beside[0]?.reference ?? others[0], side: beside[0]?.side ?? 'below', beside, own: !beside.length };
  }

  const linksOf = () => {
    const linked = new Set(state.scene.edges.flatMap(e => [e.a + ' ' + e.b, e.b + ' ' + e.a]));
    return (a, b) => linked.has(a + ' ' + b);
  };

  // The positions that say a whole grid, each box beside one that already has its place, or the boxes
  // that are left when no order of them says it. A box far from the other needs a second one, in the row or the column before its own
  function stepsOf(cells, box, asked) {
    const ids = [...cells.keys()],
      isLinked = linksOf(),
      // the ones in the same row or column of each box
      near = new Map(
        ids.map(i => [
          i,
          ids.flatMap(j => {
            const d = [0, 1].map(k => cells.get(i)[k] - cells.get(j)[k]);
            // the position that was asked for is the one to write
            if (!d[0] === !d[1] || (asked && i === box && j !== asked.reference.id)) return [];
            const k = d[0] ? 0 : 1,
              sign = Math.sign(d[k]),
              isFar = Math.abs(d[k]) > 1;
            return [{ box: i, reference: j, k, before: isFar ? cells.get(i)[k] - sign : null, side: [['left', 'right'], ['above', 'below']][k][+(sign > 0)], rank: (isFar ? 6 : 0) + (isLinked(i, j) ? 0 : 4) + k }];
          }),
        ]),
      );
    // goes from a box to all that it can: take chooses one of the steps that there are
    const walk = (root, take) => {
      const left = new Set(ids),
        // the first box in each column and in each row
        first = [new Map(), new Map()],
        steps = [],
        put = id => {
          left.delete(id);
          for (const k of [0, 1]) if (!first[k].has(cells.get(id)[k])) first[k].set(cells.get(id)[k], id);
        },
        isReady = s => !left.has(s.reference) && (s.before === null || first[s.k].has(s.before));
      put(root);
      for (let step; left.size && (step = take(left, isReady)); put(step.box)) steps.push({ ...step, second: first[step.k].get(step.before) });
      return { steps: left.size ? null : steps, left };
    };
    const any = (left, isReady) => {
        for (const i of left) {
          const step = near.get(i).find(isReady);
          if (step) return step;
        }
      },
      best = (left, isReady) => {
        let found;
        for (const i of left) for (const step of near.get(i)) if ((!found || step.rank < found.rank) && isReady(step)) found = step;
        return found;
      };
    let fewest = null;
    for (const root of ids) {
      const { steps, left } = walk(root, any);
      if (steps) return walk(root, best);
      if (!fewest || left.size < fewest.size) fewest = left;
    }
    return { steps: null, left: fewest };
  }

  // the text with the box in the domain of the slot, and a function that counts, for a text, the pairs of boxes that are not
  // on the side of each other, or in the row or column, that the slot asks for
  function changedText(box, slot) {
    const { lines } = positions(),
      text = lines.filter(l => l !== null).join('\n');
    if (!slot.changes) return text;
    return slot.to ? joinDomain(text, [box.id], slot.to.name) : leaveDomains(text, [box.id]);
  }
  function judge(box, { wanted, beside, asked }) {
    const ids = [...wanted.keys()],
      made = new Map(),
      direction = state.scene.horizontal ? 'horizontal' : 'vertical';
    return t => {
      if (made.has(t)) return made.get(t);
      let n = Infinity;
      try {
        const model = parse(t),
          isWritten = !asked || model.hints.some(d => !d.scope && d.x === box.id && d.y === asked.reference.id && d.side === asked.side),
          { nodes } = compose(model, '', 1200, 750, direction, state.style, undefined, true, editor.curvesArrows?.()),
          inner = nodes.filter(q => !q.ext),
          xs = tracksOf(inner.map(q => q.x)),
          ys = tracksOf(inner.map(q => q.y)),
          at = new Map(inner.map(q => [q.id, [trackAt(xs, q.x), trackAt(ys, q.y)]])),
          isOff = (a, b) => [0, 1].filter(k => Math.sign(at.get(a)[k] - at.get(b)[k]) !== Math.sign(wanted.get(a)[k] - wanted.get(b)[k])).length;
        // what the message says has to be true
        if (isWritten && beside.length && !isOff(box.id, beside[0].reference.id))
          n = ids.reduce((s, a, i) => s + ids.slice(0, i).reduce((s, b) => s + isOff(a, b) * (a === box.id || b === box.id ? 3 : 1), 0), 0);
      } catch {}
      made.set(t, n);
      return n;
    };
  }

  // The short ways to write the slot: [text, faults] of the best one, with no fault or the fewest
  function shortText(box, slot, text, faults) {
    let best = [text, faults(text)];
    for (const { side, reference } of slot.beside.slice(0, slot.wanted.size > 24 ? 1 : 4))
      for (const release of [true, false]) {
        if (!best[1]) return best;
        const t = placedText(box.id, side, reference.id, [], false, release);
        if (t !== null && faults(t) < best[1]) best = [t, faults(t)];
      }
    return best;
  }

  // For a slot that the positions of every box cannot say: a text that puts the box there and leaves most others, or null
  const reached = new WeakMap();
  function reachedText(box, slot) {
    if (slot.asked) return findText(box, slot);
    if (!reached.has(state.scene)) reached.set(state.scene, new Map());
    const known = reached.get(state.scene),
      key = [box.id, slot.to?.name, slot.cell].join();
    if (!known.has(key)) known.set(key, findText(box, slot));
    return known.get(key);
  }
  function findText(box, slot) {
    const text = changedText(box, slot),
      faults = judge(box, slot);
    return asIf({ text, model: parse(text), scene: state.scene }, () => {
      const [best, n] = shortText(box, slot, text, faults);
      return best !== editor.source.value && n <= slot.wanted.size ** 2 / 6 ? best : null;
    });
  }

  // The text of a drop. The short ways are tried first, and then the position of every box
  function domainText(box, slot) {
    if (!slot.steps) return slot.text;
    const text = changedText(box, slot),
      faults = judge(box, slot);
    return asIf({ text, model: parse(text), scene: state.scene }, () => {
      const [best, n] = shortText(box, slot, text, faults);
      if (!n) return best;
      const { lines } = positions(),
        whole = withHints(slot.steps.map(s => hintText(lines, s.box, s.side, s.reference, s.second ? [s.second] : [], false)), slot.wanted);
      if (faults(whole) >= n) return n < Infinity ? best : null;
      const least = faults(whole);
      return dropExtraHints(whole, t => faults(t) <= least);
    });
  }

  // The text with the box on a side of another one, as the panel asks, or null when the outlines do not let it be there
  function domainBeside(id, side, reference) {
    const at = i => state.scene.nodes.find(n => n.id === i),
      [box, other] = [at(id), at(reference)],
      slot = domainSlot(box, other.x, other.y, { side, reference: other });
    return slot && domainText(box, slot);
  }

  // the domain where a person was dropped, which the person does not join
  const domainRefusing = (box, px, py) =>
    (Arc23.isPerson(box.kind) &&
      state.scene.domains?.find(({ rect: [l, t, r, b] }) => px + BOX_WIDTH / 2 > l && px + BOX_WIDTH / 2 < r && py + BOX_HEIGHT / 2 > t && py + BOX_HEIGHT / 2 < b)) ||
    null;

  Object.assign(editor, { domainSlot, domainText, domainBeside, domainRefusing });
})(globalThis.Arc23);
