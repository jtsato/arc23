// Dropping a box: the best slot, the new position and the change of owner.
(Arc23 => {
  const { editor, moveBox, slotBeside, BOX_WIDTH, BOX_HEIGHT, parse, compose } = Arc23;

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
    SIDE_LABELS,
    hintOf,
    referencesFor,
    hintText,
    releaseFollowers,
    placedText,
    levelName,
    plural,
    clearSelection,
    AXIS,
  } = editor;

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

  const composeText = t =>
    compose(parse(t), state.level, 1200, 750, state.scene.horizontal ? 'horizontal' : 'vertical', state.style);

  function fullyHintedText(spots, root) {
    const target = new Map(
        state.scene.nodes
          .filter(n => !n.ext && spots.has(n.id))
          .map(n => {
            const [x, y] = spots.get(n.id);
            return [n.id, { ...n, x, y }];
          }),
      ),
      placed = [target.get(root)],
      pending = [...target.values()].filter(n => n.id !== root),
      hints = [],
      lines = sourceLines();
    while (pending.length) {
      let b = 1e9,
        k = null;
      for (const z of pending)
        for (const l in SIDE_LABELS)
          for (const y of placed)
            for (const q of [null, ...placed]) {
              if (q === y) continue;
              const [a, c] = slotBeside(z, y, l, state.scene, q ? [q] : []),
                v = Math.hypot(a - z.x, c - z.y) + (q ? 6 : 0);
              if (v < b) {
                b = v;
                k = { z, l, y, q, a, c };
              }
            }
      hints.push(hintText(lines, k.z.id, k.l, k.y.id, k.q ? [k.q.id] : [], false));
      k.z.x = k.a;
      k.z.y = k.c;
      placed.push(k.z);
      pending.splice(pending.indexOf(k.z), 1);
    }
    const n = state.model.nodes.get(state.level),
      levelHints = state.model.hints.filter(d => d.scope === state.level),
      drop = new Set(levelHints.filter(d => target.has(d.x)).map(d => d.line - 1)),
      indent = n ? lines[n.lineIndex].match(/^\s*/)[0] + '  ' : '',
      direction = state.model.directions.has(state.level)
        ? []
        : [`${indent}direction ${state.scene.horizontal ? 'horizontal' : 'vertical'}`],
      out = [];
    const insertAt = drop.size ? Math.min(...drop) : n ? n.endIndex : lines.length;
    lines.forEach((t, i) => {
      if (i === insertAt) out.push(...(drop.size ? [] : ['']), ...direction, ...hints);
      if (!drop.has(i)) out.push(t);
    });
    if (insertAt >= lines.length) out.push('', ...direction, ...hints);
    return out.join('\n');
  }

  // On drop, tries the ways to write the same slot and keeps the one that puts the box closest to the outline, moving the others the least.
  // A hole left by the box may close. What matters: it stays where the outline showed it next to its neighbor, and nobody swaps order
  function dropInto(box, slot) {
    if (!canEdit()) return;
    const spots = box.ext
        ? new Map(
            state.scene.nodes.filter(n => n.ext).map(n => [n.id, n.id === box.id ? [slot.x, slot.y] : [n.x, n.y]]),
          )
        : pushedSpots(box, slot),
      reference = spots.get(slot.reference.id) || [slot.reference.x, slot.reference.y],
      vertical = AXIS[slot.side][0];
    let best = 1e18,
      bestText = null,
      bestSlot = slot;
    const score = t => {
      let N;
      try {
        N = composeText(t);
      } catch {
        return 1e18;
      }
      const n = N.nodes.find(n => n.id === box.id),
        y = N.nodes.find(n => n.id === slot.reference.id);
      if (!n || !y) return 1e18;
      const d = [n.x - y.x - (slot.x - reference[0]), n.y - y.y - (slot.y - reference[1])],
        e =
          slot.onEdge || (slot.others.length && !slot.gap)
            ? slot.own
              ? 0
              : Math.abs(d[1 - vertical])
            : Math.hypot(...d);
      const o = N.nodes.filter(n => spots.has(n.id) && n.id !== box.id);
      return (
        countSwaps(spots, box.ext ? N.nodes.filter(n => n.ext).map(n => ({ ...n, ext: 0 })) : N.nodes) * 1000 +
        (e > 6 ? e : 0) * 4 +
        (o.reduce(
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
        ) /
          (o.length || 1)) *
          0.5
      );
    };
    for (const q of [slot, ...slot.same].slice(0, 9))
      for (const release of [true, false]) {
        const t = placedText(box.id, q.side, q.reference.id, q.others, q.own, release),
          c = score(t) + (q === slot ? 0 : 2);
        if (c < best - 1) {
          best = c;
          bestText = t;
        }
      }
    // if the short way is not enough, writes the position of every box and then removes what is not needed
    if (!box.ext && best > 150) {
      let better = null;
      for (const root of [...spots.keys()].sort((a, b) => (a === box.id) - (b === box.id)).slice(0, 8)) {
        const t = fullyHintedText(spots, root),
          c = score(t);
        if (c < best - 1) {
          best = c;
          better = t;
        }
        if (best < 20) break;
      }
      if (better) bestText = dropExtraHints(better, q => score(q) <= best + 8);
    }
    if (bestText === null) return toast('Could not place the box there.');
    if (state.selection?.type === 'arrow') state.selection = null;
    smoothly(() => {
      source.value = bestText;
      update();
    });
    return bestSlot;
  }

  function changeOwner(id, to) {
    if (!canEdit()) return;
    const box = state.model.nodes.get(id),
      from = parentId(id),
      stayedExternal = box.kind === 'external' && to;
    let moved;
    const lines = sourceLines(),
      shown = new Map(state.scene.nodes.map(x => [x.id, x.title])),
      levelBefore = state.level,
      wasHorizontal = state.scene.horizontal,
      before = new Map(state.scene.nodes.filter(x => !x.ext && x.id !== id).map(x => [x.id, [x.x, x.y]]));
    if (parentId(id) === state.level) releaseFollowers(lines, id);
    try {
      moved = moveBox(lines.filter(l => l !== null).join('\n'), id, to);
    } catch (e) {
      toast(e.m ? e.m[0].toUpperCase() + e.m.slice(1) + '.' : 'Could not move this box.');
      return;
    }
    if (moved.src === source.value) return;
    const place = levelName(to),
      newName = moved.id.split('.').pop(),
      oldName = id.split('.').pop();
    clearSelection();
    source.value = moved.src;
    if (state.level === id || state.level.startsWith(id + '.')) state.level = moved.id + state.level.slice(id.length);
    state.keptDirection = { level: state.level, d: wasHorizontal ? 'horizontal' : 'vertical' };
    smoothly(() => {
      update();
      if (state.level === levelBefore) {
        const spots = new Map([...before].filter(([i]) => state.scene.nodes.some(n => n.id === i && !n.ext)));
        if (spots.size > 1 && countSwaps(spots, state.scene.nodes)) {
          let b = null,
            bv = 1e9;
          for (const root of [...spots.keys()].slice(0, 8)) {
            const t = fullyHintedText(spots, root),
              v = countSwaps(spots, composeText(t).nodes);
            if (v < bv) {
              bv = v;
              b = t;
            }
            if (!v) break;
          }
          if (b && bv < countSwaps(spots, state.scene.nodes)) {
            source.value = dropExtraHints(b, t => countSwaps(spots, composeText(t).nodes) <= bv);
            undoStack.length = state.undoIndex + 1;
            undoStack[state.undoIndex] = source.value;
            update(false);
          }
        }
      }
      return { [moved.id]: id };
    });
    const gone =
      state.level === levelBefore
        ? [...shown]
            .filter(([i]) => i !== id && !i.startsWith(id + '.') && !state.scene.nodes.some(x => x.id === i))
            .map(([, t]) => `“${t}”`)
        : [];
    const visible = state.scene.nodes.some(x => x.id === moved.id || x.id === to);
    toast(
      `“${box.title}” is now in ${place}.` +
        (moved.links ? ` ${plural(moved.links, 'connection moved with it', 'connections moved with it')}.` : '') +
        (visible ? '' : ' It is not shown at this level because nothing here connects to it.') +
        (gone.length
          ? ` ${gone.join(', ')} ${gone.length > 1 ? 'are' : 'is'} no longer shown at this level, because nothing here connects to ${gone.length > 1 ? 'them' : 'it'}.`
          : '') +
        (stayedExternal ? ' Its type is still External system; change it in the panel if it is yours.' : '') +
        (newName !== oldName ? ` In the code it became ${newName}, because ${oldName} already existed.` : '') +
        (moved.hints ? ` ${plural(moved.hints, 'position hint was removed', 'position hints were removed')}.` : '') +
        ' Ctrl+Z undoes it.',
      false,
      8000,
    );
  }

  function findSlot(box, px, py) {
    const all = [];
    let best = null,
      bestDistance = Math.hypot(px - box.x, py - box.y) * 1.05;
    const frame = state.scene.frame,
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
    for (const l of edge ? [edge] : Object.keys(SIDE_LABELS)) {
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
    if (best && Math.hypot(best.x - box.x, best.y - box.y) < 6) return null;
    if (best)
      best.same = all.filter(
        q =>
          Math.hypot(q.x - best.x, q.y - best.y) < 14 &&
          !(
            q.reference === best.reference &&
            q.side === best.side &&
            q.others + '' === best.others + '' &&
            !q.own === !best.own
          ),
      );
    return best;
  }

  const describeSlot = slot =>
    slot.gap
      ? `in the empty spot in the ${AXIS[slot.side][0] ? 'column' : 'row'} of “${slot.reference.title}”`
      : slot.onEdge || slot.own || slot.others.length
        ? `in a new ${AXIS[slot.side][0] ? 'row' : 'column'}` +
          (slot.own ? '' : `, in the ${AXIS[slot.side][0] ? 'column' : 'row'} of “${slot.reference.title}”`)
        : `${SIDE_LABELS[slot.side].toLowerCase()} “${slot.reference.title}”`;

  // dropped well outside the frame: leaves its owner. An outer box with its center inside the frame: enters
  // In the middle of a closed system, or of a box with something inside: enters it
  function findOwner(box, px, py, u, v) {
    const frame = state.scene.frame,
      nearMiddle = (n, a, b) =>
        Math.abs(a - n.x - BOX_WIDTH / 2) < BOX_WIDTH * 0.3 && Math.abs(b - n.y - BOX_HEIGHT / 2) < BOX_HEIGHT * 0.3,
      z =
        box.kind !== 'person' &&
        state.scene.nodes.find(
          n =>
            n !== box &&
            (n.kids || n.kind === 'system') &&
            (nearMiddle(n, u, v) || nearMiddle(n, px + BOX_WIDTH / 2, py + BOX_HEIGHT / 2)),
        );
    if (z) return { to: z.id, target: z };
    if (!state.level || !frame) return null;
    if (!box.ext)
      return px > frame[2] + 30 ||
        px + BOX_WIDTH < frame[0] - 30 ||
        py > frame[3] + 30 ||
        py + BOX_HEIGHT < frame[1] - 30
        ? { to: parentId(state.level), leaves: true }
        : null;
    const a = px + BOX_WIDTH / 2,
      b = py + BOX_HEIGHT / 2;
    return a > frame[0] && a < frame[2] && b > frame[1] && b < frame[3]
      ? { to: state.level, refused: box.kind === 'person' }
      : null;
  }

  Object.assign(editor, { dropInto, changeOwner, findSlot, describeSlot, findOwner });
})(globalThis.Arc23);
