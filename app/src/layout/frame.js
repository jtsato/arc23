// The title of the frame: its lines and its place.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, BORDER_ROOM, frameMargins, titleBaseOf, titleEm, wrapWhole, crossesRect } = Arc23;

  // the room that a title leaves at each side of its frame
  const TITLE_MARGIN = 18,
    // how many times wider than its boxes ask for a frame may be to have its title clear of the arrows
    MOST_GROWTH = 3,
    // what an arrow from a box to the frame takes besides its text
    ARROW_ROOM = 64;

  // where the title of the frame goes: the x of its middle or of its left end, as the style says. It slides along the border
  // until no arrow goes over it. In a frame too narrow for that, the frame grows to one side, if that side is free.
  // base is where the title is placed from, as titleBaseOf says, and reach how far that side may grow
  function placeTitle(frame, width, { align, clear }, base, edges, outer, reach = width + 2 * TITLE_MARGIN) {
    const half = width / 2,
      margin = TITLE_MARGIN,
      gap = 6,
      atLeft = align === 'left',
      [top, bottom] = clear.map(d => base + d),
      first = frame[0] + margin + half,
      last = Math.max(first, frame[2] - margin - half),
      wanted = atLeft ? first : (frame[0] + frame[2]) / 2,
      covered = x => edges.filter(e => crossesRect(e.pts, [x - half - gap, top, x + half + gap, bottom])).length;
    const atWanted = covered(wanted);
    let best = wanted,
      least = atWanted;
    for (let x = first; atWanted && x <= last; x += 8) {
      const c = covered(x);
      if (c < least || (c === least && Math.abs(x - wanted) < Math.abs(best - wanted))) {
        best = x;
        least = c;
      }
    }
    if (least) {
      const options = [],
        // a side of the larger frame cannot stop beside an arrow that goes around the boxes
        besideArrow = x =>
          edges.some(({ pts }) =>
            pts.some(([u, v], i) => {
              const [w, z] = pts[i + 1] ?? [u, v];
              return Math.abs(u - w) < 1 && Math.abs(v - z) > 20 && Math.abs(u - x) < BORDER_ROOM;
            }),
          );
      for (const side of [2, 0])
        for (let d = 8; d < reach; d += 8) {
          const x = side ? frame[2] + d - margin - half : frame[0] - d + margin + half;
          if (covered(x) || besideArrow(side ? frame[2] + d : frame[0] - d)) continue;
          options.push([side, x, d]);
          break;
        }
      for (const [side, x, d] of options.sort((a, b) => a[2] - b[2])) {
        const grown = [...frame];
        grown[side] += side ? d : -d;
        if (
          outer.some(
            n =>
              n.x < grown[2] + 20 &&
              n.x + BOX_WIDTH > grown[0] - 20 &&
              n.y < grown[3] + 20 &&
              n.y + BOX_HEIGHT > grown[1] - 20,
          )
        )
          continue;
        frame[side] = grown[side];
        best = x;
        break;
      }
    }
    return atLeft ? best - half : best;
  }

  // How wide the letters of a name are at most. The width that a style keeps for a title counts every letter the same: it
  // places the titles in one line, but only the letters say whether a name is inside its frame
  const lettersWidth = ({ style }, text, stretch = style.frame.title.stretch) => titleEm(text, stretch) * style.frame.title.size,
    linesIn = (view, width) => wrapWhole(view.title, width, t => lettersWidth(view, t)),
    widestOf = (view, lines, stretch) => Math.max(...lines.map(t => lettersWidth(view, t, stretch))),
    roomIn = ([left, , right]) => right - left - 2 * TITLE_MARGIN;

  // from where to where the letters of the name go, in the widest font or stretched as asked
  function lettersOf(view, { titleLines = [view.title], titleAt }, stretch) {
    const width = widestOf(view, titleLines, stretch),
      left = view.style.frame.title.align === 'left' ? titleAt : titleAt - width / 2;
    return [left, left + width];
  }
  // whether they are inside the frame, clear of its border
  const isNameInside = (view, scene) => {
    const [left, right] = lettersOf(view, scene);
    return left > scene.frame[0] + 2 && right < scene.frame[2] - 2;
  };
  // how many arrows go over the letters of the name
  const nameCrossings = (view, scene) => {
    const [left, right] = lettersOf(view, scene),
      [top, bottom] = view.style.frame.title.clear.map(d => scene.titleBase + d);
    return scene.edges.filter(e => crossesRect(e.pts, [left, top, right, bottom])).length;
  };

  // no name is broken into lines narrower than this for an arrow, nor in the middle of a word that fits in the frame
  const LEAST_ROOM = 120,
    leastWidth = (view, room) => Math.min(room, Math.max(LEAST_ROOM, widestOf(view, view.title.split(/\s+/))));

  // The narrowest lines of a name, at most as many as the frame has room for
  function narrowestLines(view, room) {
    for (let width = leastWidth(view, room); width < room; width += 8) {
      const lines = linesIn(view, width);
      if (lines.length <= view.titleRows) return lines;
    }
    return linesIn(view, room);
  }

  // The title of a frame, over the arrows given: its lines, if the view has room for them, how wide it is and its two spots.
  // It may make the frame wider
  function titleOf(view, frame, empty, edges, nodes) {
    const titleBase = frame && titleBaseOf(view.style, frame, empty),
      { titleWidth } = view,
      // before it grows for its title
      untitledWidth = frame && frame[2] - frame[0];
    if (!frame || !view.title) return { titleBase, titleWidth, untitledWidth, titleAt: null };
    const outer = nodes.filter(n => n.ext),
      place = (frame, width, reach) => placeTitle(frame, width, view.style.frame.title, titleBase, edges, outer, reach);
    if (!view.titleRows) return { titleBase, titleWidth, untitledWidth, titleAt: place(frame, titleWidth) };
    const room = roomIn(frame),
      attempt = (titleLines, most = room) => {
        const grown = [...frame],
          titleWidth = Math.max(view.underTitle, widestOf(view, titleLines)),
          titleAt = place(grown, Math.min(titleWidth, most), (MOST_GROWTH - 1) * untitledWidth),
          title = { titleBase, titleWidth, untitledWidth, titleLines, titleAt };
        return { title, grown, over: nameCrossings(view, { ...title, edges }), growth: roomIn(grown) - room };
      };
    // beside an arrow, the frame may grow enough to have the name in one line
    if (view.titleRows === 1 && widestOf(view, [view.title]) > room) {
      const { title, grown } = attempt([view.title], Infinity);
      if (isNameInside(view, { ...title, frame: grown })) {
        frame.splice(0, 4, ...grown);
        return title;
      }
    }
    // The lines fit in the frame, so every place for them is inside it. What is under them, such as the type, may be wider
    // than the frame, and then it does not count for the place. They are as wide as the frame or, when an arrow is in the
    // way there, as narrow as they can be
    let best = attempt(linesIn(view, room));
    if (best.over || best.growth) {
      const other = attempt(narrowestLines(view, room));
      if ((other.over - best.over || other.growth - best.growth) < 0) best = other;
    }
    frame.splice(0, 4, ...best.grown);
    return best.title;
  }

  // the narrowest frame around these boxes, from side to side
  function widthAround(view, nodes) {
    const [left, , right] = frameMargins(view.style),
      x = nodes.filter(n => !n.ext).map(n => n.x);
    return Math.max(...x) - Math.min(...x) + BOX_WIDTH + left + right;
  }

  // Whether the name may need more than one line around these boxes: one that fits there always has a place in one line
  function mayBreak(view, nodes) {
    if (!view.style.frame.title.line || !view.title || !view.titleWidth) return false;
    // not for what is under the title, which has no lines
    const kept = view.titleWidth > view.underTitle ? view.titleWidth : 0;
    return Math.max(kept, lettersWidth(view, view.title)) > widthAround(view, nodes) - 2 * TITLE_MARGIN;
  }

  // the most lines that the title may have: in the narrowest frame, or beside an arrow
  const mostLines = view => Math.max(...[BOX_WIDTH, leastWidth(view, BOX_WIDTH)].map(width => linesIn(view, width).length));

  // The view of a level whose frame has room for this many lines of its title: what keeps away from the title keeps away
  // from all of them. The first line at the bottom goes up, and the last one at the top goes down
  function withRows(view, rows) {
    const { frame } = view.style,
      { title } = frame,
      extra = (rows - 1) * title.line,
      atTop = title.side === 'top',
      margins = [...frame.margins],
      [top, bottom] = title.clear;
    margins[atTop ? 1 : 3] += extra;
    return {
      ...view,
      titleRows: rows,
      titleRoom: extra,
      style: {
        ...view.style,
        frame: {
          ...frame,
          margins,
          title: {
            ...title,
            clear: atTop ? [top, bottom + extra] : [top - extra, bottom],
            middle: title.middle + (atTop ? extra : -extra) / 2,
            halfHeight: title.halfHeight + extra / 2,
          },
        },
      },
    };
  }

  // How much larger the frame has to be at each side asked, from 0 to 3, for the arrows that go from its boxes to it to have room
  // for their texts: above and below, for all the texts of the box with the most of them, and at the left and the right, for
  // the widest one
  function arrowRooms(view) {
    const { textBlocks, writtenLines, textRoom, inkOf } = Arc23,
      { frame, arrows } = view.style,
      heights = new Map(),
      titleSide = frame.title.side === 'top' ? 1 : 3;
    let width = 0;
    for (const e of view.innerEdges) {
      const id = e.a === view.level ? e.b : e.a,
        written = writtenLines(textBlocks(e, arrows)),
        hasText = written.text.length,
        [w, h] = hasText ? textRoom(written) : [0, 0];
      heights.set(id, (heights.get(id) ?? 0) + 2 * h);
      if (hasText) width = Math.max(width, 2 * Math.max(w, inkOf(written, arrows.text) * 1.1 + 2));
    }
    const height = Math.max(...heights.values()),
      // the title keeps its own room
      rooms = frame.margins.map((m, k) => (k === titleSide ? height + ARROW_ROOM / 2 : Math.max(0, (k % 2 ? height : width) + ARROW_ROOM - m)));
    return sides => rooms.map((room, k) => (sides.includes(k) ? room : 0));
  }

  const rowsIn = (view, frame) => linesIn(view, roomIn(frame)).length;

  Object.assign(Arc23, { MOST_GROWTH, titleOf, lettersOf, isNameInside, nameCrossings, mayBreak, mostLines, withRows, arrowRooms, rowsIn, widthAround });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
