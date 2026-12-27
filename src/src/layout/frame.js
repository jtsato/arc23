// The title of the frame.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, titleBaseOf, crossesRect } = Arc23;

  // where the title of the frame goes: the x of its middle in Sketch, of its left end in C4. It slides along the border
  // until no arrow goes over it. In a frame too narrow for that, the frame grows to one side, if that side is free.
  // base is where the title is placed from, as titleBaseOf says
  function placeTitle(frame, width, isC4, base, edges, outer) {
    const half = width / 2,
      margin = 18,
      gap = 6,
      [top, bottom] = isC4 ? [base - 52, base - 6] : [base + 14, base + 50],
      first = frame[0] + margin + half,
      last = Math.max(first, frame[2] - margin - half),
      wanted = isC4 ? first : (frame[0] + frame[2]) / 2,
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
      const options = [];
      for (const side of [2, 0])
        for (let d = 8; d < width + 2 * margin; d += 8) {
          const x = side ? frame[2] + d - margin - half : frame[0] - d + margin + half;
          if (covered(x)) continue;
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
    return isC4 ? best - half : best;
  }

  // the two spots of the title of a frame, over the arrows given
  const titleOf = (view, frame, empty, edges, nodes) => {
    const isC4 = view.style === 'c4',
      titleBase = frame && titleBaseOf(isC4, frame, empty),
      outer = nodes.filter(n => n.ext);
    return {
      titleBase,
      titleAt: frame && view.title ? placeTitle(frame, view.titleWidth, isC4, titleBase, edges, outer) : null,
    };
  };

  Object.assign(Arc23, { titleOf });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
