// Writing in the text the position of a box dropped in a slot.
(Arc23 => {
  const { editor, slotBeside, alignedSpot, BOX_WIDTH, BOX_HEIGHT, parse, compose, boxesMayBe, addBlock } = Arc23;

  const {
    state,
    source,
    toast,
    smoothly,
    update,
    canEdit,
    SIDES,
    t,
    positions,
    hintText,
    placedText,
    unplacedText,
    AXIS,
  } = editor;

  const putText = text => (editor.replaceSource ? editor.replaceSource(text) : (source.value = text));

  // where each box should be when the box enters the slot: whatever is in the way is pushed to the side of the hint
  function pushedSpots(box, slot) {
    const list = state.scene.nodes
        .filter(n => !n.ext)
        .map(n => (n.id === box.id ? { id: n.id, x: slot.x, y: slot.y } : { id: n.id, x: n.x, y: n.y })),
      [vertical, sign] = AXIS[slot.side],
      queue = [list.find(n => n.id === box.id)],
      fixed = new Set([box.id]);
    for (let t = 0; queue.length && t < 200; t++) {
      const a = queue.shift();
      for (const z of list)
        if (
          !fixed.has(z.id) &&
          z !== a &&
          Math.abs(z.x - a.x) < BOX_WIDTH + 40 &&
          Math.abs(z.y - a.y) < BOX_HEIGHT + 40
        ) {
          if (vertical) z.y = a.y + sign * (BOX_HEIGHT + 60);
          else z.x = a.x + sign * (BOX_WIDTH + 84);
          queue.push(z);
        }
    }
    return new Map(list.map(n => [n.id, [n.x, n.y]]));
  }

  // removes the hints that are not needed: the text keeps the minimum that still gives the same drawing
  function dropExtraHints(text, isGood) {
    const hints = parse(text).hints.filter(d => d.scope === state.level);
    if (hints.length > 24) return text;
    let lines = text.split('\n');
    for (const d of hints.reverse()) {
      const c = lines.map((l, i) => (i === d.line - 1 ? null : l)),
        q = c.filter(l => l !== null).join('\n');
      let v = false;
      try {
        v = isGood(q);
      } catch {}
      if (v) lines = c;
    }
    return lines.filter(l => l !== null).join('\n');
  }

  // pairs of boxes that swapped order compared to where they were
  const countSwaps = (before, ns) => {
    const l = ns.filter(n => !n.ext && before.has(n.id));
    let c = 0;
    l.forEach((p, i) =>
      l.slice(0, i).forEach(q => {
        const a = before.get(p.id),
          b = before.get(q.id);
        for (const [u, v] of [
          [a[0] - b[0], p.x - q.x],
          [a[1] - b[1], p.y - q.y],
        ])
          if (Math.abs(u) > 40 && Math.abs(v) > 40 && u * v < 0) {
            c++;
            break;
          }
      }),
    );
    return c;
  };

  // Rates the texts tried in one drop by where the boxes go: rate(nodes, all) is a number, the smaller the better, that
  // a missing box must not make larger. all has every box. Gives (text, isEnough) => the rating of the text, or null if
  // it is not enough. isEnough must hold for every rating below one that it holds for.
  // Each text is composed once, and only as far as the boxes. With loose boxes this takes the complete drawing, which is
  // only made when the places that the boxes may be in, without it, are not already enough to refuse the text
  const attempts = rate => {
    const made = new Map(),
      direction = state.scene.horizontal ? 'horizontal' : 'vertical',
      { level, style } = state;
    return (t, isEnough) => {
      try {
        let m = made.get(t);
        if (!m) {
          const model = parse(t),
            maybe = boxesMayBe(model, level, direction, style);
          made.set(t, (m = { model, least: maybe && Math.min(...maybe.map(nodes => rate(nodes, maybe[1]))) }));
        }
        if (m.rating === undefined) {
          if (m.least !== null && !isEnough(m.least)) return null;
          const { nodes } = compose(
            m.model,
            level,
            1200,
            750,
            direction,
            style,
            undefined,
            true,
            // the code tests load this file without the view
            editor.curvesArrows?.(),
          );
          m.rating = rate(nodes, nodes);
        }
        return isEnough(m.rating) ? m.rating : null;
      } catch {
        return null;
      }
    };
  };

  // For fullyHintedText: the pending box that moves the least to be beside a placed one, and aligned with a second one or not.
  // Calls add() for each box that is placed, and next() takes the one to place. A tie goes to the first pending box, side,
  // box beside and box aligned with. What was already compared stays, and only what the new box brings is evaluated
  function nearestSpots(pending) {
    const placed = [],
      sides = SIDES,
      tries = new Map(
        pending.map(z => {
          const scene = { ...state.scene, edges: state.scene.edges.filter(e => e.a === z.id || e.b === z.id) };
          return [z, sides.map(l => ({ l, scene, spots: [], v: 1e9 }))];
        }),
      );
    // i is the box beside, j is the box aligned with, counting from 1, or 0 for none
    const take = (z, s, i, j) => {
      const [a, c] = j ? alignedSpot(s.l, s.spots[i], s.spots[j - 1]) : s.spots[i],
        v = Math.hypot(a - z.x, c - z.y) + (j ? 6 : 0);
      if (v < s.v || (v === s.v && (i < s.i || (i === s.i && j < s.j)))) Object.assign(s, { v, i, j, a, c });
    };
    return {
      add(p) {
        const n = placed.push(p) - 1;
        for (const z of pending)
          for (const s of tries.get(z)) {
            s.spots.push(slotBeside(z, p, s.l, s.scene));
            for (let j = 0; j <= n; j++) take(z, s, n, j);
            for (let i = 0; i < n; i++) take(z, s, i, n + 1);
          }
      },
      next() {
        let b = null,
          k = null;
        for (const z of pending)
          for (const s of tries.get(z))
            if (!b || s.v < b.v) {
              b = s;
              k = z;
            }
        return { z: k, l: b.l, y: placed[b.i], q: b.j ? placed[b.j - 1] : null, a: b.a, c: b.c };
      },
    };
  }

  function fullyHintedText(spots, root) {
    const target = new Map(
        state.scene.nodes
          .filter(n => !n.ext && spots.has(n.id))
          .map(n => {
            const [x, y] = spots.get(n.id);
            return [n.id, { ...n, x, y }];
          }),
      ),
      pending = [...target.values()].filter(n => n.id !== root),
      nearest = nearestSpots(pending),
      hints = [],
      { lines } = positions();
    nearest.add(target.get(root));
    while (pending.length) {
      const k = nearest.next();
      hints.push(hintText(lines, k.z.id, k.l, k.y.id, k.q ? [k.q.id] : [], false));
      k.z.x = k.a;
      k.z.y = k.c;
      pending.splice(pending.indexOf(k.z), 1);
      nearest.add(k.z);
    }
    return withHints(hints, target);
  }

  // The text with these positions in the place of the ones that these boxes have
  function withHints(hints, boxes) {
    const { hints: written, lines } = positions(),
      n = state.model.nodes.get(state.level),
      levelHints = written.filter(d => d.scope === state.level),
      drop = new Set(levelHints.filter(d => boxes.has(d.x)).map(d => d.line - 1)),
      indent = n ? lines[n.lineIndex].match(/^\s*/)[0] + '  ' : '',
      direction = state.model.directions.has(state.level)
        ? []
        : [`${indent}direction ${state.scene.horizontal ? 'horizontal' : 'vertical'}`],
      out = [];
    if (n && n.endIndex === undefined) {
      addBlock(lines, n, [...direction, ...hints]);
      return lines.join('\n');
    }
    const insertAt = drop.size ? Math.min(...drop) : n ? n.endIndex : lines.length;
    lines.forEach((t, i) => {
      if (i === insertAt) out.push(...(drop.size ? [] : ['']), ...direction, ...hints);
      if (!drop.has(i)) out.push(t);
    });
    if (insertAt >= lines.length) out.push('', ...direction, ...hints);
    return out.join('\n');
  }

  // On drop, tries the ways to write the same slot and gives the text that puts the box closest to the outline, moving the others the least,
  // or null. A hole left by the box may close. What matters: it stays where the outline showed it next to its neighbor, and nobody swaps order
  function textFor(box, slot) {
    const spots = box.ext
        ? new Map(
            state.scene.nodes.filter(n => n.ext).map(n => [n.id, n.id === box.id ? [slot.x, slot.y] : [n.x, n.y]]),
          )
        : pushedSpots(box, slot),
      reference = spots.get(slot.reference.id) || [slot.reference.x, slot.reference.y],
      vertical = AXIS[slot.side][0];
    let best = 1e18,
      bestText = null;
    // a box that is missing, or not there yet, counts nothing
    const rate = (nodes, all) => {
        const has = id => all.some(n => n.id === id);
        if (!has(box.id) || !has(slot.reference.id)) return 1e18;
        const n = nodes.find(n => n.id === box.id),
          y = nodes.find(n => n.id === slot.reference.id);
        let e = 0;
        if (n && y) {
          const d = [n.x - y.x - (slot.x - reference[0]), n.y - y.y - (slot.y - reference[1])];
          e =
            slot.onEdge || (slot.others.length && !slot.gap)
              ? slot.own
                ? 0
                : Math.abs(d[1 - vertical])
              : Math.hypot(...d);
        }
        const others = m => spots.has(m.id) && m.id !== box.id,
          moved = y
            ? nodes
                .filter(others)
                .reduce(
                  (s, q) =>
                    s +
                    Math.min(
                      300,
                      Math.hypot(
                        q.x - y.x - (spots.get(q.id)[0] - reference[0]),
                        q.y - y.y - (spots.get(q.id)[1] - reference[1]),
                      ),
                    ),
                  0,
                )
            : 0;
        return (
          countSwaps(spots, box.ext ? nodes.filter(n => n.ext).map(n => ({ ...n, ext: 0 })) : nodes) * 1000 +
          (e > 6 ? e : 0) * 4 +
          (moved / (all.filter(others).length || 1)) * 0.5
        );
      },
      attempt = attempts(rate);
    for (const q of [slot, ...slot.same].slice(0, 9))
      for (const release of [true, false]) {
        const t = placedText(box.id, q.side, q.reference.id, q.others, q.own, release),
          extra = q === slot ? 0 : 2,
          r = attempt(t, r => r + extra < best - 1);
        if (r !== null) {
          best = r + extra;
          bestText = t;
        }
      }
    // if the short way is not enough, writes the position of every box and then removes what is not needed
    if (!box.ext && best > 150) {
      let better = null;
      for (const root of [...spots.keys()].sort((a, b) => (a === box.id) - (b === box.id)).slice(0, 8)) {
        const t = fullyHintedText(spots, root),
          r = attempt(t, r => r < best - 1);
        if (r !== null) {
          best = r;
          better = t;
        }
        if (best < 20) break;
      }
      if (better) bestText = dropExtraHints(better, q => attempt(q, r => r <= best + 8) !== null);
    }
    return bestText;
  }

  function writeSlot(box, slot) {
    if (!canEdit()) return;
    const text = slot.cell ? editor.domainText(box, slot) : slot.automatic ? unplacedText(box.id, slot.keepDirection) : textFor(box, slot);
    // the same text would leave the action before as the one to undo
    if (slot.cell && (text === null || text === source.value)) return toast('tip', () => t('drop.stays'));
    if (text === null) return toast('error', () => t('msg.cannotPlace'));
    if (state.selection?.type === 'arrow') state.selection = null;
    // a box may only change domain, with no position to keep the direction
    if (slot.cell) state.keptDirection = { level: state.level, d: state.scene.horizontal ? 'horizontal' : 'vertical' };
    smoothly(() => {
      putText(text);
      update();
    });
    return slot;
  }

  // screen: how it was before, for Undo. The code tests load this file without the screen
  function dropInto(box, slot, screen = editor.screenNow?.()) {
    const text = source.value,
      done = writeSlot(box, slot);
    if (done && source.value !== text) editor.keepScreens?.(screen);
    return done;
  }

  Object.assign(editor, { putText, dropInto, withHints, dropExtraHints, countSwaps, attempts, fullyHintedText, textFor });
})(globalThis.Arc23);
