// Dropping a box: the best slot, the new position and the change of owner.
(Arc23 => {
  const { editor, setKind, moveBox, movesTooDeep, takesBoxes, slotBeside, alignedSpot, BOX_WIDTH, BOX_HEIGHT, parse, isPerson, compose, boxesMayBe, addBlock } = Arc23;

  const {
    state,
    source,
    undoStack,
    toast,
    smoothly,
    update,
    canEdit,
    sourceLines,
    parentId,
    SIDES,
    t,
    coreText,
    positions,
    asIf,
    hintOf,
    referencesFor,
    hintText,
    releaseFollowers,
    placedText,
    unplacedText,
    clearSelection,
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

  // why a box cannot go into another, as the message of the drag says it, or null. '' is the Overview
  const refusedIn = (id, to) =>
    to && isPerson(state.model.nodes.get(id).kind)
      ? 'drop.peopleOutside'
      : movesTooDeep(state.model, id, to)
        ? 'drop.componentInside'
        : null;

  // whether a box is a place to put this one in, as the menu and the drag see it. What it refuses is in refusedIn
  const isOwnerFor = (id, n) => editor.canOpen(n) && !(n.id + '.').startsWith(id + '.') && n.id !== parentId(id);

  // every box that may take this one inside, in any level, also out of the screen and with nothing inside yet
  const destinationsOf = id => [...state.model.nodes.values()].filter(n => isOwnerFor(id, n) && !refusedIn(id, n.id));

  // whether dropping in the middle of a box with nothing inside is for entering it: a system, or a container, which is
  // known by its place and not by its type (decision 5). In a component, and in a loose box of the Overview that is not
  // of the type system, the middle is for the position too
  const entersEmpty = n => n.kind === 'system' || (!!parentId(n.id) && takesBoxes(n.id));

  // Where the inner boxes of the open level are, without this one, for keepOrder
  const innerSpots = id => new Map(state.scene.nodes.filter(x => !x.ext && x.id !== id).map(x => [x.id, [x.x, x.y]]));

  // Right after a box left them: the others go back to the order that they had in before, in the same step of undo.
  // keeps: what a text without some position still has to have
  function keepOrder(before, keeps = () => true) {
    const spots = new Map([...before].filter(([i]) => state.scene.nodes.some(n => n.id === i && !n.ext)));
    if (spots.size < 2 || !countSwaps(spots, state.scene.nodes)) return;
    const attempt = attempts(nodes => countSwaps(spots, nodes));
    let b = null,
      bv = 1e9;
    for (const root of [...spots.keys()].slice(0, 8)) {
      const t = fullyHintedText(spots, root),
        v = attempt(t, v => v < bv);
      if (v !== null) {
        bv = v;
        b = t;
      }
      if (!bv) break;
    }
    if (b && bv < countSwaps(spots, state.scene.nodes)) {
      putText(dropExtraHints(b, t => attempt(t, v => v <= bv) !== null && keeps(t)));
      undoStack.length = state.undoIndex + 1;
      undoStack[state.undoIndex] = source.value;
      update(false);
    }
  }

  // Gives the new path of the box, or nothing when it stays. When neither the box nor its new owner shows in the open
  // level, the screen goes to the level of the box. screen: how it was before, for Undo. arrived(id, followed): the box is
  // on the screen, or the owner that has it inside
  function changeOwner(id, to, { screen = editor.screenNow?.(), arrived } = {}) {
    if (!canEdit()) return;
    if (movesTooDeep(state.model, id, to)) return toast('warning', () => t('msg.componentInside'));
    const box = state.model.nodes.get(id),
      from = parentId(id),
      stayedExternal = box.kind === 'external' && to;
    let moved;
    const release = parentId(id) === state.level,
      lines = release ? positions().lines : sourceLines(),
      shown = new Map(state.scene.nodes.map(x => [x.id, x.title])),
      levelBefore = state.level,
      wasHorizontal = state.scene.horizontal,
      before = innerSpots(id);
    if (release) releaseFollowers(lines, id);
    try {
      moved = moveBox(lines.filter(l => l !== null).join('\n'), id, to);
    } catch (e) {
      toast('error', () => {
        const m = e.m && coreText(e);
        return m ? m[0].toUpperCase() + m.slice(1) + '.' : t('msg.cannotMove');
      });
      return;
    }
    if (moved.src === source.value) return;
    const level = to && state.model.nodes.get(to).title,
      newName = moved.id.split('.').pop(),
      oldName = id.split('.').pop();
    clearSelection();
    const textBefore = source.value;
    putText(moved.src);
    if (state.level === id || state.level.startsWith(id + '.')) {
      editor.keepLevelMove({ before: textBefore, after: source.value, from: id, to: moved.id });
      state.level = moved.id + state.level.slice(id.length);
      try {
        editor.writeAddress(state.level);
      } catch {}
    }
    state.keptDirection = { level: state.level, d: wasHorizontal ? 'horizontal' : 'vertical' };
    smoothly(() => {
      update();
      if (state.level === levelBefore) keepOrder(before);
      return { [moved.id]: id };
    });
    const shows = i => state.scene.nodes.some(x => x.id === i),
      inside = !shows(moved.id),
      follows = inside && !shows(to);
    const gone =
      state.level === levelBefore && !follows
        ? [...shown]
            .filter(([i]) => i !== id && !i.startsWith(id + '.') && !state.scene.nodes.some(x => x.id === i))
            .map(([, title]) => `“${title}”`)
        : [];
    const message = () =>
      [
        t(to ? 'msg.nowIn' : 'msg.nowInOverview', { box: box.title, level }),
        moved.links && t('msg.movedLinks', { n: moved.links }),
        gone.length && t('msg.gone', { n: gone.length, titles: gone.join(', ') }),
        stayedExternal && t('msg.stayedExternal'),
        newName !== oldName && t('msg.renamed', { name: newName, old: oldName }),
        moved.hints && t('msg.hintsRemoved', { n: moved.hints }),
      ]
        .filter(Boolean)
        .join(' ');
    toast('done', () => t('msg.undoIt', { message: message() }));
    const mark = i => {
      state.found = i;
      editor.drawOverlay?.();
    };
    if (inside && !follows) mark(to);
    const step = editor.keepScreens?.(screen, { before: id, after: inside && !follows ? to : moved.id });
    if (follows)
      editor.goTo(parentId(moved.id), true, {
        arrived: () => {
          mark(moved.id);
          step.after = editor.screenNow(editor.levelView());
          arrived?.(moved.id, true);
        },
      });
    else arrived?.(inside ? to : moved.id, false);
    return moved.id;
  }

  // on which side of the frame an outer box is; at a corner, the one that it is farther from
  const sideOf = ({ x, y }, frame) => {
    const beyond = { right: x - frame[2], left: frame[0] - x - BOX_WIDTH, below: y - frame[3], above: frame[1] - y - BOX_HEIGHT };
    return SIDES.reduce((a, b) => (beyond[b] > beyond[a] ? b : a));
  };

  // The text with the box in the slot. A slot beside another outer box follows it, and that one may change sides when the
  // connections across the frame change: then the box goes beside the closest inner one, on the side of the slot
  function outsideText(box, slot) {
    const { frame, nodes, horizontal } = state.scene,
      side = sideOf(slot, frame),
      text = textFor(box, slot);
    if (!slot.reference.ext || text === null) return text;
    const { nodes: after, frame: frameAfter } = compose(
      parse(text), '', 1200, 750, horizontal ? 'horizontal' : 'vertical', state.style, undefined, false, editor.curvesArrows?.(),
    );
    if (!frameAfter || sideOf(after.find(n => n.id === box.id), frameAfter) === side) return text;
    const cross = AXIS[side][0] ? 'x' : 'y',
      reference = nodes.filter(n => !n.ext).sort((a, b) => Math.abs(a[cross] - slot[cross]) - Math.abs(b[cross] - slot[cross]))[0],
      [x, y] = slotBeside(box, reference, side, state.scene);
    return textFor(box, { reference, side, x, y, others: [], same: [] }) ?? text;
  }

  // In a System Landscape, a system dropped outside the frame of the company with the key held: it becomes external, and
  // goes to a slot of the outer boxes. Only its type changes, so what is inside it and its connections stay as they are.
  // The boxes that had a position beside it stay where they are, beside another one
  function leaveCompany(box, slot, screen = editor.screenNow?.()) {
    if (!canEdit()) return;
    const { id, title } = box,
      { scene } = state,
      { hints, lines } = positions(),
      besideIt = hints.filter(d => !d.scope && [d.y, ...d.ys].includes(id));
    releaseFollowers(lines, id);
    const removed = besideIt.filter(d => lines[d.line - 1] === null).length,
      changed = besideIt.length - removed,
      before = innerSpots(id),
      text = setKind(lines.filter(l => l !== null).join('\n'), id, 'external'),
      outer = { ...box, kind: 'external', ext: 1 },
      placed =
        slot &&
        asIf({ text, model: parse(text), scene: { ...scene, nodes: scene.nodes.map(n => (n.id === id ? outer : n)) } }, () =>
          outsideText(outer, slot),
        ),
      // who has a position and is not one of the inner boxes
      placedOuter = model => model.hints.filter(d => !d.scope && !before.has(d.x)).length;
    clearSelection();
    state.keptDirection = { level: '', d: scene.horizontal ? 'horizontal' : 'vertical' };
    smoothly(() => {
      putText(placed ?? text);
      update();
      const n = placedOuter(state.model);
      keepOrder(before, t => placedOuter(parse(t)) === n);
    });
    editor.keepScreens?.(screen, { before: id, after: id });
    const message = () =>
      [
        t('msg.nowExternal', { box: title }),
        changed && t('msg.hintsChanged', { n: changed }),
        removed && t('msg.hintsRemoved', { n: removed }),
      ]
        .filter(Boolean)
        .join(' ');
    toast('done', () => t('msg.undoIt', { message: message() }));
  }

  // In the level of a box with nothing inside, where an outer box with a position goes without it: null when there is no
  // such place, or when the box is already there. The direction goes too, as with Automatic in the panel, but not when
  // that would turn the drawing: the box would not be where it was. The whole drawing may shift with the change, so the
  // place is measured from the box of the level. It is the same during a whole drag
  let found = {};
  function automaticSpot(box) {
    const { scene, model, level } = state;
    if (found.scene === scene && found.id === box.id) return found.spot;
    let spot = null;
    if (box.ext && scene.self && hintOf(box.id)) {
      // as the drawing will be made (view.js)
      const direction = state.keptDirection?.level === level ? state.keptDirection.d : 'auto',
        sceneOf = keepDirection =>
          compose(
            parse(unplacedText(box.id, keepDirection)),
            level,
            ...scene.room,
            direction,
            state.style,
            undefined,
            false,
            editor.curvesArrows?.(),
          );
      let after = sceneOf(false);
      const keepDirection = model.directions.has(level) && after.horizontal !== scene.horizontal;
      if (keepDirection) after = sceneOf(true);
      const n = after.nodes.find(n => n.id === box.id),
        self = after.nodes.find(n => n.id === level);
      if (n) {
        const [x, y] = [n.x - self.x + scene.self.x, n.y - self.y + scene.self.y];
        if (Math.hypot(x - box.x, y - box.y) >= 6) spot = { x, y, automatic: true, keepDirection };
      }
    }
    found = { scene, id: box.id, spot };
    return spot;
  }

  // the frame of the level or, with nothing inside, its box
  const levelArea = () => {
    const { frame, self } = state.scene;
    return frame || (self && [self.x, self.y, self.x + BOX_WIDTH, self.y + BOX_HEIGHT]);
  };

  // leaving: the box does not go back to where it was, so there is always a slot, however far, and one over another outer
  // box, which would only push it aside, is the last choice
  function findSlot(box, px, py, leaving = false) {
    if (state.scene.domains && !box.ext) return editor.domainSlot(box, px, py);
    const all = [];
    let best = null,
      bestDistance = leaving ? Infinity : Math.hypot(px - box.x, py - box.y) * 1.05;
    const frame = levelArea(),
      candidates = referencesFor(box),
      point = [px, py],
      size = [BOX_WIDTH, BOX_HEIGHT];
    // where the top left corners of the inner boxes can be
    const inside = candidates.filter(q => !q.ext),
      corners = [
        Math.min(...inside.map(q => q.x)),
        Math.min(...inside.map(q => q.y)),
        Math.max(...inside.map(q => q.x)),
        Math.max(...inside.map(q => q.y)),
      ];
    const beyond = {
        below: frame ? py + BOX_HEIGHT - frame[3] : 0,
        above: frame ? frame[1] - py : 0,
        right: frame ? px + BOX_WIDTH - frame[2] : 0,
        left: frame ? frame[0] - px : 0,
      },
      hint = hintOf(box.id),
      edge =
        frame && !box.ext
          ? Object.keys(beyond)
              .filter(l => beyond[l] > 0)
              .sort((a, b) => beyond[b] - beyond[a])[0]
          : null;
    for (const l of edge ? [edge] : SIDES) {
      const [vertical, sign] = AXIS[l],
        axis = vertical ? 'y' : 'x',
        cross = vertical ? 'x' : 'y',
        last = candidates.filter(y => !y.ext === !box.ext).sort((a, b) => sign * (b[axis] - a[axis]))[0];
      // its own column, when nobody else is on that side of it
      if (
        last &&
        !box.ext &&
        (!hint || hint.own) &&
        !candidates.some(
          q =>
            !q.ext && Math.abs(q[cross] - box[cross]) < size[1 - vertical] * 0.6 && sign * (q[axis] - box[axis]) > -1,
        )
      ) {
        const [a, c] = slotBeside(box, last, l, state.scene, [], true),
          d = edge ? Math.abs(point[1 - vertical] - [a, c][1 - vertical]) : Math.hypot(px - a, py - c);
        all.push({ reference: last, side: l, x: a, y: c, others: [], own: true });
        if (sign * ([a, c][vertical] - box[axis]) > 1 && (edge ? !best || d < best.distance : d < bestDistance)) {
          bestDistance = d;
          best = { reference: last, side: l, x: a, y: c, others: [], distance: d, onEdge: !!edge, own: true };
        }
      }
      // slots where a row crosses a column, with nobody next to them: aligned with y and right after another box
      const gaps = y =>
        edge || box.ext
          ? []
          : candidates.filter(q => q !== y && q !== last && !q.ext && sign * (q[axis] - y[axis]) > 1).map(q => [q]);
      for (const y of candidates)
        for (const [i, others] of [
          [],
          last && last !== y && sign * (last[axis] - y[axis]) > 1 ? [last] : null,
          ...gaps(y),
        ].entries()) {
          if (!others || (others.length && box.ext)) continue;
          const v = slotBeside(box, y, l, state.scene, others),
            [a, c] = v,
            gap = i > 1;
          if (
            gap &&
            (y.ext ||
              a < corners[0] - 1 ||
              c < corners[1] - 1 ||
              a > corners[2] + 1 ||
              c > corners[3] + 1 ||
              candidates.some(q => Math.abs(q.x - a) < BOX_WIDTH + 20 && Math.abs(q.y - c) < BOX_HEIGHT + 20))
          )
            continue;
          if (box.ext && frame && a < frame[2] && a + BOX_WIDTH > frame[0] && c < frame[3] && c + BOX_HEIGHT > frame[1])
            continue;
          if (edge && last && sign * (v[vertical] - last[axis]) < size[vertical] * 0.8) continue;
          // for a new row, aligns with the closest box in that column
          if (
            others.length &&
            candidates.some(
              q =>
                q !== y &&
                !q.ext === !box.ext &&
                Math.abs(q[cross] - y[cross]) < size[1 - vertical] * 0.6 &&
                sign * (q[axis] - y[axis]) > 1,
            )
          )
            continue;
          // on the edge only the column matters: the distance to it already says where to drop
          const d =
            (edge ? Math.abs(point[1 - vertical] - v[1 - vertical]) : Math.hypot(px - a, py - c)) +
            (others.length ? 12 : 0) +
            (leaving && candidates.some(q => q.ext && Math.abs(q.x - a) < BOX_WIDTH && Math.abs(q.y - c) < BOX_HEIGHT) ? 400 : 0) +
            (state.scene.edges.some(e => [e.a, e.b].includes(box.id) && [e.a, e.b].includes(y.id)) ? 0 : 8);
          all.push({ reference: y, side: l, x: a, y: c, others: others.map(q => q.id) });
          if (edge ? !best || d < best.distance : d < bestDistance) {
            bestDistance = d;
            best = {
              reference: y,
              side: l,
              x: a,
              y: c,
              others: others.map(q => q.id),
              distance: d,
              onEdge: !!edge,
              gap,
            };
          }
        }
    }
    // where a slot and the automatic place are the same, the text stays without the position
    const automatic = automaticSpot(box);
    if (automatic && Math.hypot(px - automatic.x, py - automatic.y) < bestDistance + 1) return automatic;
    if (best && Math.hypot(best.x - box.x, best.y - box.y) < 6) return null;
    // A spot beside the frame can nearly coincide with the next spot in an outer column or row.
    // Keep the closer outer alignment even when the inner box has a connection to the dragged one.
    const overlaps = q => Math.hypot(q.x - best.x, q.y - best.y) < 14,
      distance = q => Math.hypot(px - q.x, py - q.y),
      preferOuter = box.ext && state.scene.style.frame.preferOuterAlignment;
    if (best && preferOuter && !best.reference.ext) {
      for (const q of all.filter(overlaps))
        if (q.reference.ext && distance(q) < distance(best)) best = q;
    }
    if (best)
      best.same = all.filter(
        q =>
          overlaps(q) &&
          !(preferOuter && best.reference.ext && !q.reference.ext && distance(best) < distance(q)) &&
          !(
            q.reference === best.reference &&
            q.side === best.side &&
            q.others + '' === best.others + '' &&
            !q.own === !best.own
          ),
      );
    return best;
  }

  const describeSlot = slot => {
    const place = placeOfSlot(slot);
    if (!slot.changes) return place;
    return slot.to
      ? t('drop.entersDomain', { place, domain: slot.to.name })
      : t('drop.leavesDomain', { place, domain: slot.from.name });
  };
  const placeOfSlot = slot => {
    if (slot.automatic) return t('drop.automatic');
    const vertical = AXIS[slot.side][0],
      { title } = slot.reference;
    if (slot.gap) return t(vertical ? 'drop.gapColumn' : 'drop.gapRow', { title });
    if (!(slot.onEdge || slot.own || slot.others.length)) return t('drop.' + slot.side, { title });
    if (slot.own) return t(vertical ? 'drop.newRow' : 'drop.newColumn');
    return t(vertical ? 'drop.newRowInColumn' : 'drop.newColumnInRow', { title });
  };

  // dropped well outside the frame: leaves its owner. An outer box with its center inside the frame: enters
  // In the middle of a system or container, even with nothing inside, or of a box with something inside: enters it. In a
  // System Landscape the type says who is outside the frame: an outer box dropped in it goes back, and an inner one stays
  // inside, wherever it is dropped. With the key held (freed), a system with its center outside the frame becomes external
  function findOwner(box, px, py, u, v, freed = false) {
    const frame = levelArea(),
      nearMiddle = (n, a, b) =>
        Math.abs(a - n.x - BOX_WIDTH / 2) < BOX_WIDTH * 0.3 && Math.abs(b - n.y - BOX_HEIGHT / 2) < BOX_HEIGHT * 0.3,
      z =
        !isPerson(box.kind) &&
        state.scene.nodes.find(
          n =>
            n !== state.scene.self &&
            isOwnerFor(box.id, n) &&
            (n.kids || entersEmpty(n)) &&
            (nearMiddle(n, u, v) || nearMiddle(n, px + BOX_WIDTH / 2, py + BOX_HEIGHT / 2)),
        );
    if (z) return { to: z.id, target: z, refused: refusedIn(box.id, z.id) };
    if (!frame) return null;
    const a = px + BOX_WIDTH / 2,
      b = py + BOX_HEIGHT / 2,
      within = a > frame[0] && a < frame[2] && b > frame[1] && b < frame[3];
    if (freed && !within && !state.level && !box.ext && box.kind === 'system') return { external: true, leaves: true, area: frame };
    if (!box.ext)
      return state.level && (px > frame[2] + 30 ||
        px + BOX_WIDTH < frame[0] - 30 ||
        py > frame[3] + 30 ||
        py + BOX_HEIGHT < frame[1] - 30)
        ? { to: parentId(state.level), leaves: true, area: frame, refused: refusedIn(box.id, parentId(state.level)) }
        : null;
    return within
      ? {
          to: state.level,
          area: frame,
          refused: !state.level ? 'drop.outsideFrame' : refusedIn(box.id, state.level),
        }
      : null;
  }

  Object.assign(editor, { dropInto, changeOwner, leaveCompany, destinationsOf, withHints, dropExtraHints, findSlot, describeSlot, findOwner });
})(globalThis.Arc23);
