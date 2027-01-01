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
    nameDomains,
    arrowTools,
    spreadLayerPorts,
    routeLayers,
    routeSides,
    routeFrameArrows,
    routeOuterArrows,
    placeLabels,
    chooseSides,
  } = Arc23;

  const without = (view, loose) => ({ ...view, nodes: view.nodes.filter(n => !loose.includes(n)) });

  // With loose boxes, where the boxes of a level may be, without drawing any arrow: the two ways layout() can end. In
  // the first, the loose ones are missing and the others are in their places. The second is for when a loose box finds
  // no free spot. Without loose boxes, null
  function possibleBoxes(view, horizontal) {
    const loose = looseBoxes(view);
    if (!loose.length) return null;
    const bare = { ...view, onlyBoxes: true },
      // arrange() may leave the outer boxes with no groups because of a loose one
      both = view =>
        [without(view, loose), view].flatMap(v => {
          const [scene, isGrouped] = layoutLayers(v, horizontal);
          return isGrouped ? [scene.nodes, drawLayers(v, horizontal, new Map())[0].nodes] : [scene.nodes];
        }),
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
    if (!first.edges && (!breaks || view.quick)) return [view, first];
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
    if (scene.edges && view.repeated?.size) hideRepeated(scene, view);
    if (scene.edges && view.outerEdges?.length) routeOuterArrows(scene, view);
    // where the first box would be: what the style draws is only the frame around it
    if (view.empty) scene.vacant = scene.nodes.splice(scene.nodes.findIndex(n => !n.ext), 1)[0];
    return scene;
  }

  // Takes away the arrows to the whole of the level that repeat one to something inside. Everything else stays where it is,
  // and only the room of what was alone at the edge of the drawing goes
  function hideRepeated(scene, { repeated }) {
    const isShown = e => !e.whole || !repeated.has(e.a + '>' + e.b),
      written = scene.edges.filter(e => e.text.length);
    scene.labelBoxes = scene.labelBoxes.filter((_, i) => isShown(written[i]));
    // who asks what a box is connected to needs them too
    scene.repeated = scene.edges.filter(e => !isShown(e));
    scene.edges = scene.edges.filter(isShown);
    const { nodes, edges, labelBoxes, frame, titleBox } = scene,
      // the direction of the level is still the one that it had with them
      [x, y, w, h] = (scene.boxBounds = scene.bounds),
      b = boundsOf([
        ...nodes.map(n => [n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT]),
        ...edges.flatMap(e => e.pts.map(([x, y]) => [x, y, x, y])),
        ...labelBoxes.map(([x, y, w, h]) => [x - w, y - h, x + w, y + h]),
        frame,
        ...(titleBox ? [titleBox] : []),
      ]),
      [left, top, right, bottom] = [Math.max(x, b[0] - 20), Math.max(y, b[1] - 20), Math.min(x + w, b[2] + 20), Math.min(y + h, b[3] + 20)];
    scene.bounds = [left, top, right - left, bottom - top];
  }

  function arrange(view, horizontal) {
    const loose = looseBoxes(view);
    if (!loose.length) return layoutLayers(view, horizontal)[0];
    const [scene, isGrouped] = arrangeLoose(view, horizontal, loose, layoutLayers);
    if (!isGrouped) return scene;
    // no inner box moves because the outer ones go together, not even a loose one
    const [apart] = arrangeLoose(view, horizontal, loose, (v, h) => [drawLayers(v, h, new Map())[0], false]),
      isSame = scene.nodes.every((n, i) => n.ext || (n.x === apart.nodes[i].x && n.y === apart.nodes[i].y));
    return isSame ? scene : apart;
  }

  // Places the loose boxes in the drawing of the others, which layers() makes. Gives what layers() does
  function arrangeLoose(view, horizontal, loose, layers) {
    // the free spot of a loose box depends on where the arrows and their texts are: here the drawing is complete
    const whole = { ...view, onlyBoxes: false };
    const [scene, isGrouped] = layers(without(whole, loose), horizontal),
      margin = frameMargins(view.style),
      before = scene.frame,
      order = new Map(view.nodes.map((n, i) => [n.id, i]));
    for (const n of loose) {
      const v = findFreeSpot(scene, horizontal, margin, view);
      if (!v) {
        const [all, isAllGrouped] = layers(whole, horizontal);
        return [all, isGrouped || isAllGrouped];
      }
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
    return [scene, isGrouped];
  }

  const layoutLayers = (view, horizontal) => chooseSides(view, (v, ways) => drawLayers(v, horizontal, ways));

  // Gives the scene and the groups of outer boxes that share a side of the frame. ways says how to place each group
  function drawLayers(view, horizontal, ways) {
    const hasFrame = view.level || view.landscape,
      // around a single box, the outer ones are already in the middle of their side
      hasSides = hasFrame && !view.alone,
      // with hints, placeHints() is the one that places the groups
      // and, with domains, the one that puts the boxes in them
      isPlaced = view.hints.length > 0 || !!view.domains,
      placedLayers = placeLayers(view, horizontal, isPlaced ? new Map() : ways),
      { layers, size, mainSize, offset, lastRank, rankStart, toPoint, verticalGap, nodes } = placedLayers;
    // without hints, the boxes do not move anymore
    if (view.onlyBoxes && !isPlaced) return [{ nodes, horizontal }, hasSides ? placedLayers.sides : []];
    const tools = arrowTools(view, nodes),
      swappable = spreadLayerPorts(view, horizontal, placedLayers, tools);
    let edges,
      domains = null,
      sides = hasSides ? placedLayers.sides : [],
      frame = null;
    const inner = nodes.filter(n => !n.ext),
      empty = !inner.length,
      // The box of an empty component has no frame. For the positions, the room that the arrows need around it counts as one
      room = view.alone && [46, verticalGap - 96, 46, verticalGap - 96],
      frameAround = a => {
        const b = boundsOf(a),
          [left, top, right, bottom] = room || frameMargins(view.style, empty);
        return [b[0] - left, b[1] - top, b[2] + right, b[3] + bottom];
      },
      boxRect = n => [n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT];
    if (!isPlaced) {
      edges = routeLayers(view, horizontal, placedLayers, swappable, tools);
      if (hasFrame && !view.alone) {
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
      const hinted = placeHints(view, horizontal, placedLayers, ways, { inner, hasFrame, frameAround, boxRect });
      if (view.alone) Object.assign(hinted, { frame: null, sides: [] });
      ({ frame, sides, domains } = hinted);
      if (view.onlyBoxes) return [{ nodes, horizontal, ...(domains && { domains }) }, sides];
      edges = routeSides(view, horizontal, placedLayers, hinted, tools);
    }
    const title = titleOf(view, frame, empty, edges, nodes);
    routeFrameArrows(view, { nodes, edges, frame }, tools);
    if (domains) nameDomains(view, domains, edges);
    const { bends } = tools,
      { labels, firstLabel, titleAt } = placeLabels(view, horizontal, {
        nodes,
        edges,
        frame,
        title,
        bends,
        names: (domains ?? []).map(d => d.box),
      });
    const nb = nodes.map(boxRect);
    const all = [...nb, ...edges.flatMap(e => e.pts.map(p => [p[0], p[1], p[0], p[1]]))];
    if (frame) all.push(frame);
    else if (domains) all.push(...domains.map(d => d.rect));
    edges.forEach((e, i) => {
      if (!e.text.length) return;
      const [x, y, w, h] = labels[firstLabel + i],
        m = e.beside ? 0 : 16;
      all.push([x - w + m, y - h + m, x + w - m, y + h - m]);
    });
    const b = all.length ? boundsOf(all) : [0, 0, BOX_WIDTH, BOX_HEIGHT];
    const scene = {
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
      ...(domains && { domains }),
      bounds: [b[0] - 20, b[1] - 20, b[2] - b[0] + 40, b[3] - b[1] + 40],
    };
    return [scene, sides];
  }

  Object.assign(Arc23, { layout, possibleBoxes });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
