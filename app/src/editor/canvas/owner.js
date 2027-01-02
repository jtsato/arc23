// The change of owner of a box.
(Arc23 => {
  const { editor, setKind, moveBox, movesTooDeep, takesBoxes, takesDomain, slotBeside, BOX_WIDTH, BOX_HEIGHT, parse, isPerson, compose } = Arc23;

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
    levelOf,
    SIDES,
    t,
    coreText,
    positions,
    asIf,
    releaseFollowers,
    clearSelection,
    AXIS,
    putText,
    countSwaps,
    attempts,
    fullyHintedText,
    dropExtraHints,
    textFor,
    levelArea,
    inOwnBlock,
  } = editor;

  const isDomain = id => state.model.nodes.get(id)?.kind === 'domain';

  // why a box cannot go into another, as the message of the drag says it, or null. '' is the Overview
  const refusedIn = (id, to) =>
    to && isPerson(state.model.nodes.get(id).kind)
      ? 'drop.peopleOutside'
      : isDomain(to)
        ? (takesDomain(state.model.nodes.get(id).kind) ? null : 'drop.onlySystems')
      : movesTooDeep(state.model, id, to)
        ? 'drop.componentInside'
        : null;

  // whether a box is a place to put this one in, as the menu and the drag see it. What it refuses is in refusedIn
  const isOwnerFor = (id, n) => editor.canOpen(n) && !isDomain(id) && !(n.id + '.').startsWith(id + '.') && n.id !== levelOf(id);

  // Every box that may take this one inside, in any level, also out of the screen and with nothing inside yet. For a system in
  // a domain, the Overview too, which is how it leaves with no mouse
  const destinationsOf = id => [
    ...(isDomain(levelOf(id)) ? [{ id: '', kind: 'overview', title: t('bar.overview'), description: '', tech: '' }] : []),
    ...[...state.model.nodes.values()].filter(n => isOwnerFor(id, n) && !refusedIn(id, n.id)),
  ];

  // whether dropping in the middle of a box with nothing inside is for entering it: a system or a domain, or a container, which is
  // known by its place and not by its type (decision 5). In a component, and in a loose box of the Overview that is not
  // of the type system, the middle is for the position too
  const entersEmpty = n => n.kind === 'system' || n.kind === 'domain' || (!!parentId(n.id) && takesBoxes(n.id));

  // Where the inner boxes of the open level are, without this one, for keepOrder
  const innerSpots = id => new Map(state.scene.nodes.filter(x => !x.ext && x.id !== id).map(x => [x.id, [x.x, x.y]]));

  // Right after a box left them: the others go back to the order that they had in before, in the same step of undo.
  // keeps: what a text without some position still has to have
  const keepOrder = (before, keeps) => inOwnBlock(ordered)(before, keeps);
  function ordered(before, keeps = () => true) {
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
    if (!isDomain(to) && movesTooDeep(state.model, id, to)) return toast('warning', () => t('msg.componentInside'));
    const box = state.model.nodes.get(id),
      stayedExternal = box.kind === 'external' && to;
    let moved;
    const release = levelOf(id) === state.level,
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
    // the open level may be the box that moved: with nothing inside, it is one of the boxes of the screen
    const shows = i => state.scene.self?.id === i || state.scene.nodes.some(x => x.id === i),
      inside = !shows(moved.id),
      follows = inside && !shows(to);
    const gone =
      state.level === levelBefore && !follows
        ? [...shown]
            .filter(([i]) => i !== id && !i.startsWith(id + '.') && !state.scene.nodes.some(x => x.id === i))
            .map(([, title]) => `“${title}”`)
        : [];
    const news = editor.news?.(),
      message = () =>
      [
        t(to ? 'msg.nowIn' : 'msg.nowInOverview', { box: box.title, level }),
        moved.links && t('msg.movedLinks', { n: moved.links }),
        gone.length && t('msg.gone', { n: gone.length, titles: gone.join(', ') }),
        stayedExternal && t('msg.stayedExternal'),
        newName !== oldName && t('msg.renamed', { name: newName, old: oldName }),
        moved.hints && t('msg.hintsRemoved', { n: moved.hints }),
        news?.(),
      ]
        .filter(Boolean)
        .join(' ');
    toast('done', Object.assign(() => t('msg.undoIt', { message: message() }), { isLive: !!news }));
    const mark = i => {
      state.found = i;
      editor.drawOverlay?.();
    };
    if (inside && !follows) mark(to);
    const step = editor.keepScreens?.(screen, { before: id, after: inside && !follows ? to : moved.id });
    if (follows)
      editor.goTo(levelOf(moved.id), true, {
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

  Object.assign(editor, { changeOwner, leaveCompany, destinationsOf, findOwner });
})(globalThis.Arc23);
