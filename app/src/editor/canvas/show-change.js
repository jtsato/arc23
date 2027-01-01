// Where the screen goes for Undo and Redo to show what they changed.
(Arc23 => {
  const { editor, whereChanged, matchBoxes, compose, paint } = Arc23;
  const { state, $, drawing, isNarrow, freePart, fitView, isLeftFitted, homeView, boxArea, viewShowing, canOpen, directionOf } = editor;

  const around = areas => [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...areas.map(a => a[i])));

  // The place of a change in a scene: the whole of it, and the part that is enough to see it. Of an arrow, its text; of a
  // domain, its name; of the open box, the title of its frame. undefined for what has no place of its own
  const placeOf = ({ box, arrow, domain }, scene) => {
    if (box) {
      const n = scene.nodes.find(n => n.id === box),
        area = n ? boxArea(n) : box === scene.level ? scene.titleBox : undefined;
      return area && [area, area];
    }
    if (domain !== undefined) {
      const d = scene.domains?.find(d => d.name === domain);
      return d && [around([d.rect, d.box]), d.box];
    }
    // the same pair, the same connection shown and as many of them: the models may have been read apart
    const shownIn = ({ a, b, rels: [r, ...others] }) => [a, b, others.length, r.a, r.b, r.dash, r.label, r.tech].join('\n'),
      edge = arrow && scene.edges.find(e => shownIn(e) === shownIn(arrow));
    if (!edge) return;
    const [x, y] = edge.labelAt,
      text = [x - 10, y - 10, x + 10, y + 10];
    return [around([...edge.pts.map(([x, y]) => [x, y, x, y]), text]), text];
  };

  // Called before the text changes. keepLevel() is for the new text, before it is drawn: the open box may have another name
  // in the code, and the level goes along. look() is for the new drawing, still of that level: it gives the view for it, and
  // the level to go to
  const watchChange = () => {
    const before = editor.readText() ?? state.model,
      { scene } = state,
      // not with something typed that is not drawn yet
      isDrawn = before === state.model,
      home = homeView(),
      fitted = isLeftFitted(home),
      // moved by the tool to the left of the panel, which closes now: the drawing goes back to the middle
      beside = fitted && !$('panel').hidden && !isNarrow() && scene.fits[0].some((v, i) => Math.abs(v - home[i]) >= 1);
    let { level } = state;
    return {
      keepLevel() {
        const after = level && editor.readText(),
          now = after && matchBoxes(before, after).get(level);
        if (!now || now === level) return;
        if (state.keptDirection?.level === level) state.keptDirection = { ...state.keptDirection, level: now };
        state.level = level = now;
        try {
          editor.writeAddress(level);
        } catch {}
      },
      look() {
        const { model, scene: drawn } = state,
          { style, theme, room } = drawn,
          found = whereChanged(before, model, state.level, {
            canOpen,
            // the two drawings of the open level are made already
            draw: (model, l) => {
              const made = model === before ? isDrawn && l === scene.level && scene : l === drawn.level && drawn;
              return paint(made || compose(model, l, ...room, directionOf(l), style.id, theme, false, editor.curvesArrows()), model, l, false);
            },
          });
        // the open box is gone, or the drawing is hidden, and fits when it shows again
        if (state.level !== level || !drawing.clientWidth) return { view: fitView(), level: found?.level ?? state.level };
        if (found && found.level !== level) return { view: home, level: found.level };
        if (beside) return { view: fitView(), level };
        return { view: found ? viewFor(found.changes, scene, home, fitted) : home, level };
      },
    };
  };

  // the part of the drawing that a view leaves free
  const freeOf = ([x, y, w]) => {
    const k = w / drawing.clientWidth,
      { left, top, right, bottom } = freePart();
    return [x + left * k, y + top * k, x + (drawing.clientWidth - right) * k, y + (drawing.clientHeight - bottom) * k];
  };

  // The view stays while anything of the change is in sight. One that the tool fitted shows all the drawing, and is fitted
  // again when it would not any more. One that the person chose keeps its zoom and moves just enough to show the change, or is
  // fitted when the change is larger than the screen. before is the scene that had what is gone
  const viewFor = (changes, before, home, fitted) => {
    const free = freeOf(home),
      sizeOf = ([l, t, r, b]) => Math.max(0, r - l) * Math.max(0, b - t),
      // in sight: half of it shows, or it takes half of the free part
      shows = (a, f = free) =>
        sizeOf([Math.max(a[0], f[0]), Math.max(a[1], f[1]), Math.min(a[2], f[2]), Math.min(a[3], f[3])]) >= Math.min(sizeOf(a), sizeOf(f)) / 2,
      fits = a => [0, 1].every(i => a[i + 2] - a[i] <= free[i + 2] - free[i]),
      hasBoxes = ({ nodes }, f) => nodes.some(n => shows(boxArea(n), f)),
      placesOf = gone => changes.filter(c => !!c.gone === gone).map(c => placeOf(c, gone ? before : state.scene)),
      [now, gone] = [placesOf(false), placesOf(true).filter(Boolean)],
      known = now.filter(Boolean),
      [x, y, w, h] = state.scene.fitArea,
      // the rounding of the view that fits the drawing is less than half a pixel
      slack = home[2] / drawing.clientWidth / 2,
      isSeen = places => places.some(([, part]) => shows(part));
    if (fitted) return x >= free[0] - slack && y >= free[1] - slack && x + w <= free[2] + slack && y + h <= free[3] + slack ? home : fitView();
    if (isSeen(known)) return home;
    // what has no place of its own, as a direction, shows in all the level
    if (known.length < now.length && hasBoxes(state.scene)) return home;
    // and where something was, the new drawing may have nothing
    if (isSeen(gone)) return hasBoxes(state.scene) || !hasBoxes(before) ? home : fitView();
    const places = known.length ? known : gone,
      area = places.length && [0, 1].map(i => around(places.map(p => p[i]))).find(fits),
      view = area ? viewShowing(area, home) : fitView();
    return known.length || hasBoxes(state.scene, freeOf(view)) ? view : fitView();
  };

  Object.assign(editor, { watchChange });
})(globalThis.Arc23);
