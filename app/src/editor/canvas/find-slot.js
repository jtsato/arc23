// The slot of the level for a box in the air.
(Arc23 => {
  const { editor, slotBeside, BOX_WIDTH, BOX_HEIGHT, parse, compose } = Arc23;

  const {
    state,
    SIDES,
    t,
    hintOf,
    referencesFor,
    unplacedText,
    AXIS,
  } = editor;

  // In the level of a box with nothing inside, where an outer box with a position goes without it: null when there is no
  // such place, or when the box is already there. The direction goes too, as with Automatic in the panel, but not when
  // that would turn the drawing: the box would not be where it was. The whole drawing may shift with the change, so the
  // place is measured from the box of the level or, in a frame, from where its first box would be. It is the same during a whole drag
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
        middle = s => s.vacant ?? s.nodes.find(n => n.id === level);
      if (n) {
        const [x, y] = ['x', 'y'].map(k => n[k] - middle(after)[k] + middle(scene)[k]);
        if (Math.hypot(x - box.x, y - box.y) >= 6) spot = { x, y, automatic: true, keepDirection };
      }
    }
    found = { scene, id: box.id, spot };
    return spot;
  }

  // the frame of the level or, in a component with nothing inside, its box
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

  Object.assign(editor, { levelArea, findSlot, describeSlot });
})(globalThis.Arc23);
