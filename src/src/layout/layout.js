// Places the boxes and routes the arrows of a level.
(Arc23 => {
  const {
    BOX_WIDTH,
    BOX_HEIGHT,
    frameMargins,
    boundsOf,
    offFrame,
    titleSpot,
    MOST_GROWTH,
    titleOf,
    isNameInside,
    nameCrossings,
    mayBreak,
    mostLines,
    withRows,
    rowsIn,
    widthAround,
    looseBoxes,
    cover,
    findFreeSpot,
    placeLayers,
    placeHints,
    arrowTools,
    spreadLayerPorts,
    routeLayers,
    routeSides,
    routeFrameArrows,
    placeLabels,
  } = Arc23;

  const without = (view, loose) => ({ ...view, nodes: view.nodes.filter(n => !loose.includes(n)) });

  // With loose boxes, where the boxes of a level may be, without drawing any arrow: the two ways layout() can end. In
  // the first, the loose ones are missing and the others are in their places. The second is for when a loose box finds
  // no free spot. Without loose boxes, null
  function possibleBoxes(view, horizontal) {
    const loose = looseBoxes(view);
    if (!loose.length) return null;
    const bare = { ...view, onlyBoxes: true },
      both = view => [layoutLayers(without(view, loose), horizontal).nodes, layoutLayers(view, horizontal).nodes],
      found = both(bare);
    // the boxes also depend on how many lines the title of the frame has, which only the complete drawing knows
    if (mayBreak(view, found[0])) for (let k = mostLines(view); k > 1; k--) found.push(...both(withRows(bare, k)));
    return found;
  }

  // The drawing with the title of the frame where it always was, in one line, if its letters are inside the frame there.
  // Or else the drawing is made again with room for as many lines as the name needs in the frame, and for one more while
  // an arrow goes over them. Gives the scene and the view it was made of
  function fitTitle(view, horizontal) {
    let first = arrange(view, horizontal);
    const loose = looseBoxes(view),
      // a loose box may be in the room that the frame only has because of its title
      breaks = mayBreak(view, first.nodes.filter(n => !loose.some(l => l.id === n.id)));
    // a name that is not broken moves no box, but a text that leaves its way may move a loose one: with these, the drawing
    // is already complete
    if (!first.edges && !breaks) return [view, first];
    const whole = { ...view, onlyBoxes: false };
    if (!first.edges) first = arrange(whole, horizontal);
    // what a copy of the view learns of the size counts for the view: see composer()
    const learn = from => (view.usedSize ||= from.usedSize);
    learn(whole);
    if (!view.style.frame.title.line || !view.titleWidth || first.titleAt === null) return [whole, first];
    const isInside = isNameInside(whole, first),
      growth = (first.frame[2] - first.frame[0]) / Math.max(first.untitledWidth, widthAround(view, first.nodes)),
      isStrip = breaks && view.titleWidth > view.underTitle && growth > MOST_GROWTH;
    if (isInside && !isStrip) return [whole, first];
    let best = null,
      least = isInside ? nameCrossings(whole, first) + 1 : Infinity;
    const most = breaks ? mostLines(view) : 1;
    for (let rows = growth > 1 && !isStrip ? 1 : Math.min(most, rowsIn(view, first.frame)); rows <= most && least; ) {
      const drawn = withRows(whole, rows),
        scene = arrange(drawn, horizontal),
        needed = scene.titleLines.length;
      learn(drawn);
      if (needed > rows) {
        rows = needed;
        continue;
      }
      const crossings = nameCrossings(drawn, scene);
      if (crossings < least) [best, least] = [[drawn, scene], crossings];
      rows++;
    }
    return best ?? [whole, first];
  }

  // With view.onlyBoxes, the scene may come without the arrows, the frame and the bounds: only the boxes, in the same places
  function layout(asked, horizontal) {
    const [view, scene] = fitTitle(asked, horizontal);
    // with one line, a style and the copies write the title of the model
    if (scene.titleLines?.length === 1) delete scene.titleLines;
    // the last thing, when nothing else will change the frame
    if (scene.frame && scene.edges) offFrame(scene, view);
    if (scene.frame && scene.edges && scene.titleAt !== null) {
      const [x, y, w, h] = titleSpot(view.style, scene);
      // for the copies, which keep their texts off the title
      scene.titleBox = [x - w, y - h, x + w, y + h];
    }
    return scene;
  }

  function arrange(view, horizontal) {
    // Nothing inside, but arrows between outer boxes, which would cross what the frame shows: a box that is not drawn
    // holds its place while they are routed, and the style draws there (scene.own)
    if (view.level && view.edges.length && view.nodes.every(n => n.ext)) {
      const hole = { id: view.level + '._', ext: 0, kind: 'service', title: '', description: '', tech: '', kids: 0 },
        scene = layoutLayers({ ...view, empty: true, nodes: [hole, ...view.nodes] }, horizontal);
      const at = scene.nodes.find(n => n.id === hole.id);
      scene.own = [at.x, at.y];
      scene.nodes = scene.nodes.filter(n => n !== at);
      return scene;
    }
    const loose = looseBoxes(view);
    if (!loose.length) return layoutLayers(view, horizontal);
    // the free spot of a loose box depends on where the arrows and their texts are: here the drawing is complete
    const whole = { ...view, onlyBoxes: false };
    const scene = layoutLayers(without(whole, loose), horizontal),
      margin = frameMargins(view.style),
      before = scene.frame,
      order = new Map(view.nodes.map((n, i) => [n.id, i]));
    for (const n of loose) {
      const v = findFreeSpot(scene, horizontal, margin, view);
      if (!v) return layoutLayers(whole, horizontal);
      const [x, y, frame] = v;
      scene.nodes.push({ ...n, x, y });
      if (frame) scene.frame = frame;
      scene.bounds = cover(scene.bounds, scene.frame || [x, y, x + BOX_WIDTH, y + BOX_HEIGHT]);
    }
    // the title was placed for the smaller frame: now that the frame has its final size, it is placed again
    if (scene.frame !== before) {
      const { titleAt, titleLines, titleWidth } = scene;
      Object.assign(scene, titleOf(view, scene.frame, false, scene.edges, scene.nodes));
      // one that left its place to a text of an arrow does not go back there
      if (scene.titleMoved) Object.assign(scene, { titleAt, titleLines, titleWidth });
      // placing it may make the frame wider
      scene.bounds = cover(scene.bounds, scene.frame);
    }
    scene.nodes.sort((a, b) => order.get(a.id) - order.get(b.id));
    return scene;
  }

  function layoutLayers(view, horizontal) {
    const placedLayers = placeLayers(view, horizontal),
      { layers, size, mainSize, offset, lastRank, rankStart, toPoint, verticalGap, nodes } = placedLayers;
    // without hints, the boxes do not move anymore
    if (view.onlyBoxes && !view.hints.length) return { nodes, horizontal };
    const tools = arrowTools(view, nodes),
      swappable = spreadLayerPorts(view, horizontal, placedLayers, tools);
    let edges,
      frame = null;
    const inner = nodes.filter(n => !n.ext),
      empty = view.empty || !inner.length,
      frameAround = a => {
        const b = boundsOf(a),
          [left, top, right, bottom] = frameMargins(view.style, empty);
        return [b[0] - left, b[1] - top, b[2] + right, b[3] + bottom];
      },
      boxRect = n => [n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT],
      hasFrame = view.level || view.landscape;
    if (!view.hints.length) {
      edges = routeLayers(view, horizontal, placedLayers, swappable, tools);
      if (hasFrame) {
        const a = inner.map(boxRect);
        // an open box with nothing inside still shows its frame, with room for one box
        if (!a.length) {
          const c = nodes.length ? layers.flat().reduce((s, o) => s + o.p, 0) / nodes.length : 0,
            [x, y] = toPoint(rankStart(offset), c - size / 2);
          a.push([x, y, x + BOX_WIDTH, y + BOX_HEIGHT]);
        }
        const lo = rankStart(offset),
          hi = rankStart(lastRank + offset) + mainSize;
        edges.forEach(e =>
          e.pts.forEach(([x, y]) => {
            const m = horizontal ? x : y;
            if (m >= lo && m <= hi) a.push([x, y, x, y]);
          }),
        );
        frame = frameAround(a);
      }
    } else {
      const hinted = placeHints(view, horizontal, placedLayers, { inner, hasFrame, frameAround, boxRect });
      frame = hinted.frame;
      if (view.onlyBoxes) return { nodes, horizontal };
      edges = routeSides(view, horizontal, placedLayers, hinted, tools);
    }
    const title = titleOf(view, frame, empty, edges, nodes);
    routeFrameArrows(view, { nodes, edges, frame }, tools);
    const { bends } = tools,
      { labels, firstLabel, titleAt } = placeLabels(view, horizontal, {
        nodes,
        edges,
        frame,
        title,
        bends,
      });
    const nb = nodes.map(boxRect);
    const all = [...nb, ...edges.flatMap(e => e.pts.map(p => [p[0], p[1], p[0], p[1]]))];
    if (frame) all.push(frame);
    edges.forEach((e, i) => {
      if (!e.text.length) return;
      const [x, y, w, h] = labels[firstLabel + i],
        m = e.beside ? 0 : 16;
      all.push([x - w + m, y - h + m, x + w - m, y + h - m]);
    });
    const b = all.length ? boundsOf(all) : [0, 0, BOX_WIDTH, BOX_HEIGHT];
    return {
      nodes,
      edges,
      frame,
      ...title,
      titleAt,
      titleMoved: titleAt !== title.titleAt,
      horizontal,
      verticalGap,
      labelBoxes: edges.map((e, i) => (e.text.length ? labels[firstLabel + i] : null)).filter(Boolean),
      hints: view.hints,
      bounds: [b[0] - 20, b[1] - 20, b[2] - b[0] + 40, b[3] - b[1] + 40],
    };
  }

  Object.assign(Arc23, { layout, possibleBoxes });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
