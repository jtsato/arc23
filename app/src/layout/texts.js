// The texts of the arrows: their lines, the spot of each one, and a text over the frame.
(Arc23 => {
  const {
    BOX_WIDTH,
    BOX_HEIGHT,
    wrapEven,
    emWidth,
    linesNear,
    headOf,
    crossesRect,
    boundsOf,
    awayFrom,
    gapTo,
    belongsTo,
  } = Arc23;

  // text of an arrow: the sentence in short lines and, below it, the protocol
  const BLOCK_GAP = 8;
  const textBlocks = (e, { writesAsync }) => [{
    sentence: e.labels.flatMap(s => wrapEven(s, 19)),
    tech: [...e.techs, ...(writesAsync && e.dash ? ['async'] : [])].join(', '),
  }];

  const protocolLines = tt =>
    tt
      ? ('[' + tt + ']')
          .split(', ')
          .flatMap((p, i, t) => {
            const x = p + (i < t.length - 1 ? ',' : '');
            return x.length > 24 ? wrapEven(x, 22) : [x];
          })
          .reduce((l, x) => {
            const u = l[l.length - 1];
            if (u && (u + ' ' + x).length <= 20) l[l.length - 1] = u + ' ' + x;
            else l.push(x);
            return l;
          }, [])
      : [];

  // The lines of a text of an arrow, each with whether it is of the protocol and the number of its block
  const textLines = blocks =>
      blocks.flatMap((b, i) =>
        [...b.sentence.map(t => [t, false]), ...protocolLines(b.tech).map(t => [t, true])].map(l => [...l, i]),
      ),
    // the height of those lines, with the spaces between blocks
    textHeight = lines => (lines.length ? lines.length * 18 + lines[lines.length - 1][2] * BLOCK_GAP : 0),
    // in a vertical drawing, a text of blocks is tall enough to reach the head of its arrow: room for the head
    headRoom = (lines, horizontal) => (!horizontal && lines.length && lines[lines.length - 1][2] ? 24 : 0);

  // what an arrow keeps of those lines: for each one, whether it is of the protocol, and how far the space between blocks
  // moves it
  const writtenLines = blocks => {
      const lines = textLines(blocks);
      return {
        text: lines.map(l => l[0]),
        isTech: lines.map(l => l[1]),
        shift: lines.map(l => (l[2] - lines[lines.length - 1][2] / 2) * BLOCK_GAP),
      };
    },
    // half the size of the room for them
    textRoom = e => [
      Math.max(0, ...e.text.map((t, i) => t.length * (e.isTech[i] ? 3.5 : 4.2))) + 6,
      e.text.length * 9 + 3 + (e.shift[e.shift.length - 1] || 0),
    ];

  // half the width of the letters of a text of an arrow, in the sizes of the style
  const inkOf = (e, { size, techSize }) =>
    Math.max(
      0,
      ...e.text.map((t, j) => emWidth(t) * (e.isTech[j] ? techSize : size)),
    ) / 2;

  // The same for the border of the frame, never less than the letters take on the screen: inkOf() counts every capital the
  // same, and a word of capitals may be wider. A style says with widthOf how wide a line is, in ems: as its own font has it or,
  // with isWidest, in the widest font of a computer, and with "seen" in the usual ones
  const halfWidth = (e, { widthOf = emWidth, size, techSize }, stretch) => Math.max(0, ...e.text.map((t, j) => widthOf(t, stretch) * (e.isTech[j] ? techSize : size))) / 2,
    lettersOfText = (e, sizes) => Math.max(inkOf(e, sizes) * sizes.seen, halfWidth(e, sizes));

  // the rectangle that the texts of the arrows leave for the title of the frame, as its middle and half its size
  const titleSpot = (style, { titleWidth, titleAt, titleBase }) => {
    const { align, middle, halfHeight } = style.frame.title,
      half = titleWidth / 2;
    return [align === 'left' ? titleAt + half : titleAt, titleBase + middle, half, halfHeight];
  };

  // the distance from a point to a stretch of a line
  const toSegment = (x, y, [ax, ay], [bx, by]) => {
    const dx = bx - ax,
      dy = by - ay,
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };

  // For a copy: where a text that moved goes on the line that the copy draws, or null if it has no clean spot there.
  // liked is where the copy would rather have it. It is kept apart from the arrows and the scene, which are only data
  const SPOTS = new WeakMap(),
    textSpot = (e, line, lines, size, liked) => SPOTS.get(e)?.(line, lines, size, liked);

  // Goes along a line, a point at every step px or less. For each one, visit gets the point, move, which gives the point
  // at a distance from it to one side of the line, and across, how far to the side half a text reaches
  const along = (line, step, visit) => {
    for (let j = 1; j < line.length; j++) {
      const [ax, ay] = line[j - 1],
        [zx, zy] = line[j],
        length = Math.hypot(zx - ax, zy - ay) || 1,
        nx = Math.abs(zy - ay) / length,
        ny = Math.abs(zx - ax) / length,
        turn = (zx - ax) * (zy - ay) > 0 ? -1 : 1,
        steps = Math.ceil(length / step),
        across = ([w, h]) => w * nx + h * ny;
      for (let k = 0; k < steps; k++) {
        const x = ax + ((zx - ax) * k) / steps,
          y = ay + ((zy - ay) * k) / steps;
        visit(x, y, d => [x + d * nx, y + d * ny * turn], across);
      }
    }
  };

  // For a copy, whose arrows may take another way and whose texts have other sizes: moves the texts that would be over the
  // border of the frame, a box, a title, another text or the head of an arrow. Each one goes to the clean spot nearest to
  // it, on its arrow or beside it, and with none to the one that disturbs the reading least. It never goes where another
  // arrow is nearer than its own. A text over the line of another arrow can still be read, and does not move for that.
  // lines has, for each arrow, its line in the copy and the length of its head. written has, for each text, its arrow e,
  // the index of that arrow in lines, its middle (at), half its size, [w, h], half of a smaller one if it can take less
  // room (tight), and how much of the line around it the copy leaves out (gap). titles are rectangles. Gives the new
  // middle and size of each text, or null for the ones that stay. isTrial is for who only compares drawings
  const COVERS = { box: 600, text: 400, head: 300, away: 200, frame: 100, ownHead: 60, line: 30, beside: 10 };
  function copySpots(scene, written, lines, titles, isTrial) {
    const { frame, nodes } = scene,
      meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
      rect = ([x, y], [w, h]) => [x - w, y - h, x + w, y + h],
      boxes = nodes.map(n => [n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT]),
      // the two strokes of the head of the line of an arrow, and the rectangle around them
      headOn = (line, length) => {
        const [x, y] = line.at(-1),
          // the points of a curve are closer than the head is long
          back = line.findLast(p => Math.hypot(p[0] - x, p[1] - y) >= length * 0.6) || line[0],
          angle = Math.atan2(y - back[1], x - back[0]),
          ends = [0.4, -0.4].map(a => [x - length * Math.cos(angle + a), y - length * Math.sin(angle + a)]);
        const strokes = [ends[0], [x, y], ends[1]];
        return { strokes, box: boundsOf(strokes.map(([u, v]) => [u, v, u, v])) };
      },
      heads = lines.map(({ line, head }) => headOn(line, head)),
      paths = lines.map(({ line }) => line),
      reaches = paths.map(line => boundsOf(line.map(([x, y]) => [x, y, x, y]))),
      wider = (r, d) => [r[0] - d, r[1] - d, r[2] + d, r[3] + d],
      now = written.map(t => rect(t.at, t.size));
    boxes.push(...titles);
    // gap is the one of a text where the copy would put it, and undefined for a new spot, which keeps a pixel from a box
    const cost = (r, i, most, gap) => {
      const { e, index } = written[i],
        isNew = gap === undefined,
        kept = isNew ? wider(r, 1) : r,
        before = wider(now[i], -3);
      let c = 0;
      // the quickest ones to see are first: a spot that already covers as much as the best one is of no use
      const whole = wider(r, 1);
      if (frame && meet(whole, frame)) {
        const [x0, y0, x1, y1] = frame;
        if (whole[0] < x0 || whole[1] < y0 || whole[2] > x1 || whole[3] > y1) c += COVERS.frame;
      }
      if (c >= most) return c;
      // the more of a box it covers, the worse
      for (const b of boxes)
        if (meet(kept, b)) c += COVERS.box + 40 * Math.min(kept[2] - b[0], b[2] - kept[0], kept[3] - b[1], b[3] - kept[1]);
      if (c >= most) return c;
      // no text goes over another one, or over the head of another arrow, unless it is there already
      now.forEach((q, j) => {
        if (j !== i && meet(r, q)) c += isNew && !meet(before, q) ? Infinity : COVERS.text;
      });
      heads.forEach(({ strokes, box }, j) => {
        const near = j === index ? wider(r, gap || 0) : r;
        // one line of text over a short arrow always covers some of its own head
        if (!meet(near, box) || (!isNew && !crossesRect(strokes, near))) return;
        if (j === index) c += e.shift[e.shift.length - 1] ? COVERS.head : COVERS.ownHead;
        else c += isNew && !meet(before, box) ? Infinity : COVERS.head;
      });
      if (c >= most) return c;
      for (let j = 0; j < lines.length && c < most; j++)
        if (j !== index && meet(r, wider(reaches[j], 1)) && crossesRect(paths[j], r)) c += COVERS.line;
      return c;
    };
    // where the copy would put it. A pixel over something is not seen, except on the border of the frame. When the copy
    // draws its arrow another way, that arrow may pass away from there, or farther than another one
    const costAsIs = ({ index, at, size, gap }, i) => {
      const r = rect(at, size),
        isOn = awayFrom(paths[index], ...at) < 2,
        isBeside = isOn || (crossesRect(paths[index], wider(r, 15)) && belongsTo(index, paths, reaches, r));
      return cost(wider(r, -1), i, Infinity, gap) + (isBeside ? 0 : COVERS.away);
    };
    const spots = written.map(() => null),
      // how many texts had moved when each one last found no spot: until another one moves, it would find none again
      tried = written.map(() => -1);
    let moves = 0;
    const place = (text, i) => {
      if (tried[i] === moves) return;
      const { index, at, size, tight } = text,
        line = paths[index];
      let best = spots[i] ? cost(now[i], i, Infinity) : costAsIs(text, i),
        spot = null;
      if (best < COVERS.frame) return;
      const attempt = (x, y, half, beside) => {
        const r = rect([x, y], half);
        // farther counts less than anything that it covers
        const from = (beside ? COVERS.beside : 0) + Math.min(9, Math.hypot(x - at[0], y - at[1]) / 100);
        if (from >= best) return;
        const c = from + cost(r, i, best);
        // never where it would be read as the text of another arrow
        if (c < best && belongsTo(index, paths, reaches, r)) [best, spot] = [c, { at: [x, y], size: half }];
      };
      const halves = tight ? [size, tight] : [size];
      for (const half of halves)
        if (best >= COVERS.frame)
          along(line, 6, (x, y, move, across) => {
            attempt(x, y, half, false);
            // beside a slanted stretch, less than the first ones may already be clear of it
            for (const room of [-20, -8, 4, 12])
              for (const side of [-1, 1]) {
                const [u, v] = move(side * (across(half) + room));
                if (!crossesRect(line, rect([u, v], half))) attempt(u, v, half, true);
              }
          });
      // all of these are over something: a finer search, of the spots where the middle of the text is off the line too
      if (best >= COVERS.frame)
        for (const half of halves)
          if (best >= COVERS.frame)
            along(line, 2, (x, y) => {
              const [w, h] = half;
              for (let d = 2; d <= w + 2; d += 2) for (const s of [-d, d]) attempt(x + s, y, half, true);
              for (let d = 2; d <= h + 2; d += 2) for (const s of [-d, d]) attempt(x, y + s, half, true);
            });
      if (!spot) {
        tried[i] = moves;
        return;
      }
      moves++;
      spots[i] = spot;
      now[i] = rect(spot.at, spot.size);
    };
    // the first ones were placed without knowing where the last ones would go
    for (let k = 0; k < 2; k++) written.forEach(place);
    // what was in the way of a text may have moved too: then this one goes back
    written.forEach((text, i) => {
      if (!spots[i] || costAsIs(text, i) >= COVERS.frame) return;
      spots[i] = null;
      now[i] = rect(text.at, text.size);
    });
    if (!frame || isTrial) return spots;
    // the ones still over the border, or over another one, which the screen may have put closer than their size here
    const texts = written.map((t, i) => {
        const { at, size } = spots[i] ?? t;
        return { index: t.index, at, size: size === t.size && t.tight ? t.tight : size, room: size };
      }),
      isAcross = i => {
        const q = wider(now[i], -1);
        return (
          (meet(q, frame) && !(q[0] > frame[0] && q[1] > frame[1] && q[2] < frame[2] && q[3] < frame[3])) ||
          now.some((o, j) => j !== i && meet(q, o))
        );
      },
      walls = [...boxes.map(b => wider(b, 1)), ...heads.map(({ box }) => box)];
    for (const i of offBorder({ frame, texts, lines: paths, walls }, isAcross).moved) spots[i] = texts[i];
    return spots;
  }

  // A text over a side of the frame goes to another point of its own arrow, where it is whole on one side: outside if it
  // can, or else inside. It only goes to a clean spot, over no box, title, text, head or other arrow; the text of one of
  // two arrows between the same boxes may also lean on the side of its own. If there is no such spot, it stays. No other
  // text moves, and the bounds do not grow, which would change the size of the image and maybe its direction
  function offFrame(scene, view) {
    const { frame, nodes, edges, labelBoxes } = scene,
      { text } = view.style.arrows,
      [left, top, right, bottom] = frame,
      [bx, by, bw, bh] = scene.bounds,
      meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
      rect = (x, y, w, h) => [x - w, y - h, x + w, y + h],
      outside = r => !meet(r, [left - 2, top - 2, right + 2, bottom + 2]),
      inside = r => r[0] > left + 2 && r[2] < right - 2 && r[1] > top + 2 && r[3] < bottom - 2,
      blocked = nodes.map(n => [n.x - 7, n.y - 7, n.x + BOX_WIDTH + 13, n.y + BOX_HEIGHT + 13]);
    if (scene.titleAt !== null) blocked.push(rect(...titleSpot(view.style, scene)));
    blocked.push(...(scene.domains ?? []).map(d => d.box));
    blocked.push(...edges.map(e => headOf(e.pts)));
    const written = edges.filter(e => e.text.length),
      // the room a text needs: the one kept for it, or more when its letters are wide
      room = written.map((e, i) => Math.max(labelBoxes[i][2], inkOf(e, text) * 1.1 + 2));
    written.forEach((e, i) => {
      const label = labelBoxes[i],
        [x, y, , h] = label,
        w = room[i],
        seen = rect(x, y, inkOf(e, text) * text.seen - 1, h - 4);
      if (!meet(seen, frame) || (seen[0] > left && seen[2] < right && seen[1] > top && seen[3] < bottom)) return;
      const others = edges.filter(q => q !== e),
        paired = others.some(q => (q.a === e.a && q.b === e.b) || (q.a === e.b && q.b === e.a));
      // the spot for the middle of a text of half size w by h along a line, clear of the lines of the other arrows: the
      // nearest one to where the text is, outside the frame or inside it. Outside is preferred, unless it is more than
      // twice as far. On the screen the lines are those of the drawing; a copy draws some arrows another way, and gives
      // its own
      const search = (line, lines, [w, h], [x, y], copy, liked) => {
        // the nearest spot inside and the nearest outside, each with its distance
        const nearest = [];
        const attempt = (px, py, beside) => {
          const r = rect(px, py, w, h),
            out = +outside(r),
            far = Math.hypot(px - x, py - y);
          if ((!out && !inside(r)) || (nearest[out] && far >= nearest[out][0])) return;
          if (!copy && (r[0] < bx || r[1] < by || r[2] > bx + bw || r[3] > by + bh)) return;
          if (blocked.some(b => meet(r, b))) return;
          if (labelBoxes.some((l, j) => j !== i && meet(r, rect(l[0], l[1], room[j], l[3])))) return;
          if ((beside ? [line, ...lines] : lines).some(q => crossesRect(q, r))) return;
          nearest[out] = [far, px, py];
        };
        // a copy first keeps the spot of the screen, if its line passes there about as the one of the screen does. Or
        // else the one it likes, which it had before, if the text is not on the frame there, nor on another arrow, a
        // box, the title or a head
        if (copy) {
          const away = l => Math.min(...l.slice(1).map((q, j) => toSegment(x, y, l[j], q)));
          const through = Math.max(away(e.pts) + 4, h * 0.75);
          if (away(line) <= through) attempt(x, y, away(e.pts) > 10);
          const found = nearest[0] || nearest[1];
          if (found) return [found[1], found[2]];
          const r = liked && rect(...liked, w, h);
          const clear = r && !blocked.some(q => meet(r, q)) && !lines.some(q => crossesRect(q, r));
          if (clear && (outside(r) || inside(r))) return liked;
        }
        for (let j = 1; j < line.length; j++) {
          const [ax, ay] = line[j - 1],
            [zx, zy] = line[j],
            steps = Math.max(1, Math.ceil(Math.hypot(zx - ax, zy - ay) / 4));
          for (let k = 0; k < steps; k++) {
            const px = ax + ((zx - ax) * k) / steps,
              py = ay + ((zy - ay) * k) / steps;
            attempt(px, py, false);
            if (!paired) continue;
            // beside this stretch of its own line, without covering it
            const t = Math.hypot(zx - ax, zy - ay) || 1,
              nx = Math.abs(zy - ay) / t,
              ny = Math.abs(zx - ax) / t,
              d = w * nx + h * ny + 3,
              sx = (zx - ax) * (zy - ay) > 0 ? -1 : 1;
            for (const s of [-1, 1]) attempt(px + s * d * nx, py + s * d * ny * sx, true);
          }
        }
        const [within, without] = nearest,
          best = without && (!within || without[0] <= 2 * within[0]) ? without : within;
        return best ? [best[1], best[2]] : null;
      };
      const spot = search(
        e.pts,
        others.map(q => q.pts),
        [w, h],
        [x, y],
      );
      if (!spot) return;
      e.labelAt = [label[0], label[1]] = spot;
      // no longer where a text attached to its arrow would be: the copy to Excalidraw leaves it loose, at this spot
      e.beside = true;
      e.moved = true;
      SPOTS.set(e, (line, lines, size, liked) => search(line, lines, size, e.labelAt, true, liked));
    });
  }

  // Takes texts off the border of the frame when no spot is free of everything. A text may also sit beside its arrow, or over
  // it but not in its middle; over the line of another arrow, which can still be read; and, with no spot, another text
  // leaves its place for it or, at last, it breaks into lines of other lengths, with the same words. It never covers a box, a
  // title, another text or a head, nor goes where it would be read as the text of another arrow.
  // texts has, for each one, the index of its line in lines, its middle (at), half the size of its letters, [w, h], and half
  // of the larger room it would rather have. walls are the rectangles that no text covers, outlines the ones that it does
  // not go across, and alone the lines that it does not go over. isAcross says if a text is over the border, and inLines,
  // if given, breaks one into other lines: it calls attempt() after each change, and undoes the last one if none is enough.
  // It changes at, and gives the indexes of the texts that moved and of the ones still over the border
  const MOST_AWAY = 16,
    // what each thing costs, in px away from where the text was
    ASIDE = 20,
    OFF_MIDDLE = 60,
    OVER_LINE = 100,
    CROWDED = 150;
  function offBorder({ frame, texts, lines, walls, outlines = [], alone = [] }, isAcross, inLines = () => null) {
    let across = texts.map((_, i) => i).filter(isAcross);
    if (!across.length) return { moved: [], across };
    const meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
      rect = ([x, y], [w, h]) => [x - w, y - h, x + w, y + h],
      wider = (r, d) => [r[0] - d, r[1] - d, r[2] + d, r[3] + d],
      isInside = (a, b) => a[0] > b[0] && a[1] > b[1] && a[2] < b[2] && a[3] < b[3],
      [around, within] = [wider(frame, 2), wider(frame, -2)],
      reaches = lines.map(pts => boundsOf(pts.map(([x, y]) => [x, y, x, y]))),
      now = texts.map(t => rect(t.at, t.size)),
      moved = new Set(),
      // for the text that looks for a spot, where each of the other ones may go with it out of the way
      leaves = new Map();
    // The spots for a text: the best one that is clear, as a list of [text, x, y], or null, and swap(), which gives the best
    // one that another text leaves for it, with the spot of that one in the list too. isFine looks at every spot around the
    // line, and not only on it and beside it. With all, it gives instead how to ask for the best clear one that is
    // not over a rectangle
    const spotsOf = (i, isFine, all) => {
      const { index, at: [x, y], size, room } = texts[i],
        [w, h] = size,
        own = lines[index],
        area = wider(reaches[index], 2 * (w + h) + 30),
        near = walls.filter(r => meet(r, area)),
        others = now.map((_, j) => j).filter(j => j !== i && meet(now[j], area)),
        crossed = lines.map((_, j) => j).filter(j => j !== index && meet(wider(reaches[j], 1), area));
      // the spots over nothing, and the ones over a single text, each with what it costs at the least
      const open = [],
        taken = [];
      // most is how far from its line the middle of the text may be
      const attempt = (px, py, extra, isBeside, most) => {
        const x0 = px - w,
          y0 = py - h,
          x1 = px + w,
          y1 = py + h;
        // most spots end here, and this runs many times: with no list for the rectangle yet
        if (x0 < around[2] && x1 > around[0] && y0 < around[3] && y1 > around[1] && !(x0 > within[0] && y0 > within[1] && x1 < within[2] && y1 < within[3])) return;
        for (let k = 0; k < near.length; k++) if (x0 < near[k][2] && x1 > near[k][0] && y0 < near[k][3] && y1 > near[k][1]) return;
        const r = [x0, y0, x1, y1],
          under = others.filter(j => meet(r, now[j]));
        if (under.length > (all ? 0 : 1) || outlines.some(q => meet(r, q) && !isInside(r, q))) return;
        (under.length ? taken : open).push({ cost: Math.hypot(px - x, py - y) + extra, at: [px, py], r, other: under[0], isBeside, most });
      };
      const costOf = ({ cost, at, r, other }, least) => {
          const wide = rect(at, room);
          for (const j of others) if (j !== other && meet(wide, rect(texts[j].at, texts[j].room))) cost += CROWDED;
          for (const j of crossed)
            if (cost < least && meet(wider(reaches[j], 1), r) && crossesRect(lines[j], r)) cost += alone.includes(j) ? Infinity : OVER_LINE;
          return cost;
        },
        // whether it is beside its line, and not over it if it says so, and would be read as the text of its arrow: these are
        // slow to know, and only asked of a spot that may be the best one
        isFit = ({ at, r, isBeside, most }) =>
          crossesRect(own, wider(r, MOST_AWAY)) &&
          !(isBeside && crossesRect(own, r)) &&
          !(most && awayFrom(own, ...at) >= most) &&
          belongsTo(index, lines, reaches, r),
        // the one that costs the least of those that isGood() takes too
        bestOf = (spots, isGood = () => true) => {
          let least = Infinity,
            best = null;
          for (const spot of spots.sort((a, b) => a.cost - b.cost)) {
            if (spot.cost >= least) break;
            // one asked of many times, which is quick to answer here, keeps what each spot costs
            if (all && !isGood(spot)) continue;
            const cost = (spot.whole ??= costOf(spot, all ? Infinity : least));
            if (cost < least && (all || isGood(spot)) && (spot.isFit ??= isFit(spot))) [least, best] = [cost, spot];
          }
          return best;
        };
      if (!isFine)
        along(own, 4, (px, py, move, side) => {
          attempt(px, py, 0, false);
          for (const gap of [3, 8, 14]) for (const s of [-1, 1]) attempt(...move(s * (side(size) + gap)), ASIDE, true);
        });
      else {
        // where it would touch the border or something else, on each axis, and no farther than any spot of its line
        const touching = k => {
            const half = size[k] + 0.1,
              all = [around, ...near, ...others.map(j => now[j])].flatMap(q => [q[k] - half, q[k + 2] + half]);
            return [...new Set([...all, within[k] + half, within[k + 2] - half])].filter(v => v > area[k] && v < area[k + 2]);
          },
          [X, Y] = [touching(0), touching(1)];
        along(own, 8, (px, py) => {
          for (const u of X) if (Math.abs(u - px) < w + 12) attempt(u, py, OFF_MIDDLE, false);
          for (const v of Y) if (Math.abs(v - py) < h + 12) attempt(px, v, OFF_MIDDLE, false);
        });
        for (const u of X) for (const v of Y) attempt(u, v, OFF_MIDDLE, false, w + 12);
      }
      // where another text may go with this one out of the way, and not over the spot that it leaves
      const leave = (j, r) => {
        if (!leaves.has(j)) {
          const was = now[i];
          now[i] = [Infinity, Infinity, -Infinity, -Infinity];
          leaves.set(j, spotsOf(j, false, true));
          now[i] = was;
        }
        return leaves.get(j)(r);
      };
      if (all) return r => bestOf(open, q => !meet(q.r, r));
      const clear = bestOf(open);
      return {
        clear: clear && [[i, ...clear.at]],
        swap() {
          const spot = bestOf(taken, t => leave(t.other, t.r));
          return spot && [[i, ...spot.at], [spot.other, ...leave(spot.other, spot.r).at]];
        },
      };
    };
    const look = i => {
      const coarse = spotsOf(i, false);
      if (coarse.clear) return coarse.clear;
      const fine = spotsOf(i, true);
      return fine.clear ?? coarse.swap() ?? fine.swap();
    };
    // one that finds no spot tries again when the others have moved
    for (let count = Infinity; across.length && across.length < count; ) {
      count = across.length;
      across = across.filter(i => {
        leaves.clear();
        const moves = look(i) ?? inLines(i, () => look(i));
        for (const [j, ...at] of moves ?? []) {
          texts[j].at = at;
          now[j] = rect(at, texts[j].size);
          moved.add(j);
        }
        return !moves;
      });
    }
    return { moved: [...moved], across };
  }

  // What offFrame() leaves over the border of the frame, as offBorder() says. Here a text takes the room of its letters, and
  // not the larger one kept for it, and the bounds grow if it goes out of them. Gives the sides of the frame, from 0 to 3,
  // where a text is still over the border
  const LENGTHS = [28, 40, 15, 12],
    // the same words in lines of that length, or null if they are as they were
    inLength = ({ text, isTech }, length) => {
      const all = [false, true].flatMap(tech => wrapEven(text.filter((_, j) => isTech[j] === tech).join(' '), length).map(t => [t, tech]));
      return all.length === text.length ? null : { text: all.map(l => l[0]), isTech: all.map(l => l[1]), shift: all.map(() => 0) };
    },
    // the lines that a text may have
    shapesOf = lines => [lines, ...LENGTHS.map(length => inLength(lines, length)).filter(Boolean)],
    // how far from a box a text stays
    WALL = 4,
    // half of the width that it takes when it leaves the border
    roomOfLetters = (e, sizes) => Math.max(inkOf(e, sizes) * 1.1 + 2, lettersOfText(e, sizes) + 2),
    // and the least that it may take, with no other place, by its letters in any font
    seenWidth = (e, sizes) => (sizes.isWidest ? halfWidth(e, sizes, sizes.seen) : lettersOfText(e, sizes)),
    leastOfLetters = (e, sizes) => seenWidth(e, sizes) + 2;
  // how far from the spot of the screen a copy may put a text, the nearest ones first
  const NUDGES = [-8, -4, 0, 4, 8].flatMap((x, _, all) => all.map(y => [x, y])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  function clearBorder(scene, view, side) {
    const { frame, edges, labelBoxes } = scene,
      { text: sizes } = view.style.arrows,
      written = edges.filter(e => e.text.length),
      rect = ([x, y], [w, h]) => [x - w, y - h, x + w, y + h],
      // what shows of a text, but for the 3 px over something that nobody sees
      seenOf = (i, widthOf = lettersOfText, slack = 3) => rect(labelBoxes[i], [widthOf(written[i], sizes) - slack, labelBoxes[i][3] - 7]),
      isOver = r => r[0] < frame[2] && r[2] > frame[0] && r[1] < frame[3] && r[3] > frame[1] && [0, 1, 2, 3].some(k => isOut(r, k)),
      // one that will not show: see hideRepeated()
      isRepeated = e => e.whole && view.repeated?.has(e.a + '>' + e.b),
      isOut = (r, k) => (k < 2 ? r[k] <= frame[k] : r[k] >= frame[k]),
      touches = ([x0, y0, x1, y1], t) => !!t && x0 < t[2] && x1 > t[0] && y0 < t[3] && y1 > t[1],
      isWithin = (a, b) => a[0] > b[0] && a[1] > b[1] && a[2] < b[2] && a[3] < b[3],
      isAcross = (i, widthOf, slack) => {
        const r = seenOf(i, widthOf, slack);
        // the name of the frame is as near to its border
        return !isRepeated(written[i]) && (side === undefined ? isOver(r) || touches(r, scene.titleBox) : isOver(r) && isOut(r, side));
      };
    // A text over another one, or over a box, leaves its place too and, where any text does, also one over the border of a
    // domain. No box goes away for these
    const shown = side === undefined ? written.map((_, i) => i).filter(i => !isRepeated(written[i])) : [],
      boxes = scene.nodes.map(n => [n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT]),
      isOnBox = i => boxes.some(q => touches(q, seenOf(i, seenWidth))),
      onOthers = withDomains => {
        const seen = shown.map(i => seenOf(i, seenWidth)),
          isCovered = (r, k) =>
            seen.some((q, n) => n !== k && touches(q, r)) ||
            boxes.some(q => touches(q, r)) ||
            (withDomains && (scene.domains ?? []).some(({ rect: d }) => touches(r, d) && !isWithin(r, d)));
        return shown.filter((_, k) => isCovered(seen[k], k));
      };
    // over the border, those 3 px count too where the letters have one font: a browser may draw them a little wider than the
    // drawing counts them. The widest font of a computer already has that room. Such a touch alone does not
    // move the texts over the border of a domain
    const mostOver = view.outward ? 0 : 3,
      mostTouch = sizes.isWidest ? mostOver : 0,
      isClearlyOver = written.some((_, i) => isAcross(i, lettersOfText, mostOver)) || onOthers(false).length > 0;
    if (!isClearlyOver && !written.some((_, i) => isAcross(i, lettersOfText, mostTouch))) return [];
    // two texts may touch in the room kept for them
    let roomOf = roomOfLetters;
    const roomsOf = i => ({
        size: [roomOf(written[i], sizes), labelBoxes[i][3] - 3],
        room: [labelBoxes[i][2] - 1.5, labelBoxes[i][3] - 1.5],
      }),
      texts = written.map((e, i) => ({ index: edges.indexOf(e), at: labelBoxes[i].slice(0, 2), ...roomsOf(i) })),
      resize = (i, lines, half = textRoom({ ...written[i], ...lines })) => {
        Object.assign(written[i], lines);
        labelBoxes[i].splice(2, 2, ...half);
        Object.assign(texts[i], roomsOf(i));
      },
      inLines = (i, attempt) => {
        const { text, isTech, shift } = written[i],
          half = labelBoxes[i].slice(2),
          tried = new Set();
        for (const length of LENGTHS) {
          const lines = inLength({ text, isTech }, length),
            key = lines?.text.join('\n');
          if (!lines || tried.has(key)) continue;
          tried.add(key);
          resize(i, lines);
          const moves = attempt();
          if (moves) return moves;
        }
        resize(i, { text, isTech, shift }, half);
        return null;
      },
      walls = [
        ...scene.nodes.map(n => [n.x - WALL, n.y - WALL, n.x + BOX_WIDTH + WALL, n.y + BOX_HEIGHT + WALL]),
        ...(scene.domains ?? []).map(d => d.box),
        ...(scene.titleBox ? [scene.titleBox] : []),
        ...edges.map(e => headOf(e.pts)),
      ],
      around = {
        frame,
        texts,
        walls,
        lines: edges.map(e => e.pts),
        outlines: (scene.domains ?? []).map(d => d.rect),
        alone: edges.flatMap((e, j) => (e.outer ? [j] : [])),
      };
    // The ones over it in any font go first, and the ones that only the widest one of a computer takes there do not take their
    // place. With no other, a text takes the least room that it may
    const moved = new Set(),
      // the ones that only left another text: a copy, where the letters have another size, places them as any other
      loose = new Set(),
      take = (isOne, room) => {
        roomOf = room;
        texts.forEach((t, i) => Object.assign(t, roomsOf(i)));
        const found = offBorder(around, isOne, inLines);
        for (const i of found.moved) {
          moved.add(i);
          labelBoxes[i].splice(0, 2, ...texts[i].at);
        }
        return found.across;
      },
      wanted = written.map((_, i) => i).filter(i => isAcross(i, seenWidth, mostTouch)),
      asTheyWere = written.map((e, i) => [{ text: e.text, isTech: e.isTech, shift: e.shift }, labelBoxes[i].slice()]);
    // what has no place in the least room has none in a larger one, and the slow search is only made once for it
    const across = take(i => wanted.includes(i), leastOfLetters);
    if (side === undefined) {
      if (moved.size) {
        moved.clear();
        asTheyWere.forEach(([lines, box], i) => {
          Object.assign(written[i], lines);
          labelBoxes[i].splice(0, 4, ...box);
          texts[i].at = box.slice(0, 2);
        });
        const left = take(i => wanted.includes(i) && !across.includes(i), roomOfLetters);
        across.push(...take(i => left.includes(i), leastOfLetters));
      }
      const others = onOthers(isClearlyOver).filter(i => !across.includes(i)),
        before = [...moved, ...others.filter(isOnBox)],
        last = take(i => others.includes(i), roomOfLetters);
      take(i => last.includes(i), leastOfLetters);
      for (const i of moved) if (!before.includes(i)) loose.add(i);
      if (sizes.isWidest) take(i => !wanted.includes(i) && isAcross(i), roomOfLetters);
    }
    for (const i of moved) {
      const e = written[i];
      // as the ones that offFrame() moves
      Object.assign(e, { labelAt: texts[i].at, beside: true, moved: true });
      // a copy keeps the spot of the screen, if it is beside its line too and clear in its size. Or else copySpots() finds one
      if (!loose.has(i)) SPOTS.set(e, (line, lines, size) => {
        const isClear = at => {
          const r = rect(at, size);
          return !isOver(r) && !walls.some(q => touches(r, q)) && gapTo(line, r) <= MOST_AWAY;
        };
        const [x, y] = e.labelAt;
        return [[0, 0], ...NUDGES].map(([dx, dy]) => [x + dx, y + dy]).find(isClear) ?? null;
      });
    }
    if (moved.size) {
      const [x, y, width, height] = scene.bounds,
        [x0, y0, x1, y1] = boundsOf([[x, y, x + width, y + height], ...[...moved].map(i => rect(labelBoxes[i], labelBoxes[i].slice(2).map(v => v + 20)))]);
      scene.bounds = [x0, y0, x1 - x0, y1 - y0];
    }
    return [0, 1, 2, 3].filter(k => across.some(i => isOver(seenOf(i)) && isOut(seenOf(i), k)));
  }

  // Move a label covering another arrow, a head or a box to the nearest clearer spot on its own line.
  function clearParallel(view, { nodes, edges, frame, titleBase, hasTitle, names }, labels, firstLabel, pairs) {
    const parallel = edges.map(e => pairs.get(e).length > 1);
    if (!parallel.includes(true)) return;
    const { text } = view.style.arrows,
      title = hasTitle && view.style.frame.title,
      heads = edges.map(e => headOf(e.pts)),
      // around each line: most of the spots are far from most of the lines
      paths = edges.map(e => e.pts),
      reaches = paths.map(pts => boundsOf(pts.map(([x, y]) => [x, y, x, y]))),
      // half the width of each text: of its letters, and the room for it, which is more when they are wide
      ink = edges.map(e => inkOf(e, text)),
      wide = edges.map((e, i) => Math.max(labels[firstLabel + i][2], ink[i] + 2)),
      boxes = [...nodes.map(n => [n.x - 3, n.y - 3, n.x + BOX_WIDTH + 3, n.y + BOX_HEIGHT + 3]), ...names],
      rect = (x, y, w, h) => [x - w, y - h, x + w, y + h],
      meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
      covers = (r, i) => heads.some((head, j) => (parallel[i] || parallel[j]) && meet(r, head));
    // what shows of the text of an arrow
    const seenOf = i => {
      const [x, y, , h] = labels[firstLabel + i];
      return rect(x, y, ink[i] * text.seen - 1, h - 4);
    };
    // the room kept for it
    const keptOf = i => {
      const [x, y, , h] = labels[firstLabel + i];
      return rect(x, y, wide[i], h);
    };
    const kept = edges.map((e, i) => (e.text.length ? keptOf(i) : null));
    // the middle of the title when the text of an arrow goes to r: where it is, or else the nearest place of its band with
    // no arrow and no text, or null
    const titleFor = (r, i) => {
      const [x, y, half, halfHeight] = labels[0];
      if (!meet(r, rect(x, y, half, halfHeight))) return x;
      const [top, bottom] = title.clear.map(d => titleBase + d),
        taken = [r, ...kept.filter((q, k) => k !== i && q)],
        isFree = u =>
          !taken.some(q => meet(q, rect(u, y, half + 6, halfHeight))) &&
          !edges.some(e => crossesRect(e.pts, [u - half - 6, top, u + half + 6, bottom]));
      let found = null;
      for (let u = frame[0] + 18 + half; u <= frame[2] - 18 - half; u += 8)
        if ((found === null || Math.abs(u - x) < Math.abs(found - x)) && isFree(u)) found = u;
      return found;
    };
    // how much a text covers there: a box, the title or another text is what no text moves over. A head is worse than an
    // arrow, and an arrow than the border of the frame
    const HIDES = 1000,
      all = edges.map((_, k) => k),
      everything = { boxes, heads, texts: all.filter(k => kept[k]), lines: all };
    // what a text may cover: everything or, while it looks for a spot, only what is near its line
    let close = everything;
    const cost = (r, i, limit) => {
      let c = 0;
      for (let k = 0; k < close.boxes.length; k++) if (meet(r, close.boxes[k])) c += HIDES;
      if (c >= limit) return c;
      // where a text is now, what counts is what shows of the two
      for (const k of close.texts) if (k !== i && meet(r, limit === Infinity ? seenOf(k) : kept[k])) c += HIDES;
      if (c >= limit) return c;
      if (limit === Infinity && title && meet(r, rect(...labels[0]))) c += HIDES;
      for (let k = 0; k < close.heads.length; k++) if (meet(r, close.heads[k])) c += 200;
      if (c >= limit) return c;
      if (frame && meet(r, frame) && !(r[0] > frame[0] && r[1] > frame[1] && r[2] < frame[2] && r[3] < frame[3])) c += 20;
      for (const j of close.lines) {
        if (c >= limit) break;
        if (j !== i && meet(r, reaches[j]) && crossesRect(paths[j], r)) c += 50;
      }
      return c;
    };
    edges.forEach((e, i) => {
      if (!e.text.length) return;
      const [x, y, w0, h] = labels[firstLabel + i],
        w = wide[i],
        seen = seenOf(i);
      if (!covers(seen, i) && !parallel[i]) return;
      let best = cost(seen, i, Infinity),
        far = 0,
        spot = null;
      if (best <= 20) return;
      const aside = 2 * (w + h) + 10,
        [left, top, right, bottom] = reaches[i],
        area = [left - aside, top - aside, right + aside, bottom + aside];
      close = {
        boxes: boxes.filter(q => meet(area, q)),
        heads: heads.filter(q => meet(area, q)),
        texts: everything.texts.filter(k => meet(area, kept[k])),
        lines: all.filter(k => reaches[k][0] <= area[2] && reaches[k][2] >= area[0] && reaches[k][1] <= area[3] && reaches[k][3] >= area[1]),
      };
      const attempt = (px, py, beside) => {
        const away = Math.hypot(px - x, py - y);
        if (spot && best === 0 && away >= far) return;
        const r = rect(px, py, w, h);
        // a farther spot is only for one that covers less
        const c = cost(r, i, Math.min(HIDES, away < far || !spot ? best + 1 : best));
        if (c >= HIDES || c > best || (c === best && (!spot || away >= far))) return;
        if (beside && crossesRect(e.pts, r)) return;
        // never where it would be read as the text of another arrow
        if (!belongsTo(i, paths, reaches, rect(px, py, ink[i] * text.seen - 1, h - 4))) return;
        const titleAt = title && titleFor(r, i);
        if (titleAt === null) return;
        [best, far, spot] = [c, away, [px, py, beside, titleAt]];
      };
      along(e.pts, 6, (px, py, move, across) => {
        attempt(px, py, false);
        for (const room of [3, 8])
          for (const side of [-1, 1]) attempt(...move(side * (across([w, h]) + room)), true);
      });
      close = everything;
      if (!spot) return;
      e.labelAt = spot.slice(0, 2);
      e.beside = spot[2];
      e.cleared = true;
      labels[firstLabel + i] = [...e.labelAt, w0, h];
      kept[i] = keptOf(i);
      if (title) labels[0][0] = spot[3];
    });
  }

  // The spot of the text of each arrow. It writes the lines of the text in each edge, and gives the rectangles: the one
  // of the title of the frame, if any, the ones of the names of the domains, and from firstLabel on one for each edge
  function placeLabels(view, horizontal, { nodes, edges, frame, title, bends, names = [] }) {
    const labels = [],
      { titleAt, titleBase } = title;
    // the texts of the arrows avoid the title of the frame
    if (titleAt !== null) labels.push(titleSpot(view.style, title));
    for (const [x0, y0, x1, y1] of names) labels.push([(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]);
    const firstLabel = labels.length;
    // label: the most central point of the line that hits no box, label or other line.
    // When the line is crowded, or there is another arrow between the same boxes, it may sit beside the line
    const labelsOverlap = (a, b) => Math.abs(a[0] - b[0]) < a[2] + b[2] - 3 && Math.abs(a[1] - b[1]) < a[3] + b[3] - 3;
    const linesUnder = linesNear(edges.map(e => e.pts));
    edges.forEach(e => {
      Object.assign(e, writtenLines(e.blocks));
    });
    const pairs = new Map();
    for (const group of Arc23.parallelGroups(edges)) for (const e of group) pairs.set(e, group);
    const placeLabel = (e, i) => {
      const [w, h] = textRoom(e),
        // in the second try, two texts that only touch are fine, as in labelsOverlap
        slack = i !== undefined ? view.style.arrows.text.slack : 0,
        al = [0];
      e.pts.forEach((p, i) => {
        if (i) al.push(al[i - 1] + Math.hypot(p[0] - e.pts[i - 1][0], p[1] - e.pts[i - 1][1]));
      });
      const middle = al[al.length - 1] * 0.5 || 1;
      // The boxes and the texts that this one may reach from its line, or from `aside` of it. Most of them are far
      const reach = boundsOf(e.pts.map(([x, y]) => [x, y, x, y]));
      let closeNodes, closeLabels;
      const lookAround = aside => {
        const left = reach[0] - w - aside - 4,
          top = reach[1] - h - aside - 4,
          right = reach[2] + w + aside + 4,
          bottom = reach[3] + h + aside + 4;
        closeNodes = nodes.filter(n => n.x < right && n.x + BOX_WIDTH > left && n.y < bottom && n.y + BOX_HEIGHT > top);
        closeLabels = labels.filter(l => l[0] - l[2] < right && l[0] + l[2] > left && l[1] - l[3] < bottom && l[1] + l[3] > top);
      };
      lookAround(0);
      let best = 1e9;
      // Staggered labels can slide towards the tip of a neighbouring line. Keep their own heads clear as well.
      const parent = pairs.get(e),
        head = parent.length > 1 ? headOf(e.pts) : null,
        cost = (x, y, c) => {
          for (let k = 0; k < closeNodes.length; k++) {
            const n = closeNodes[k],
              a = Math.min(x + w, n.x + BOX_WIDTH + 3) - Math.max(x - w, n.x - 3),
              b = Math.min(y + h, n.y + BOX_HEIGHT + 3) - Math.max(y - h, n.y - 3);
            if (a > 0 && b > 0) c += 300 + Math.min(a, b) * 20;
          }
          // it only grows: a spot that is already not the best one needs no more counting
          if (c >= best) return c;
          if (e.whole) {
            const a = Math.min(x + w, frame[2]) - Math.max(x - w, frame[0]),
              b = Math.min(y + h, frame[3]) - Math.max(y - h, frame[1]);
            if (a > 0 && b > 0) c += 60 + Math.min(a, b) * 4;
          }
          // worse than a spot beside the line or over a line, better than over another text or a box
          if (head && x - w < head[2] && x + w > head[0] && y - h < head[3] && y + h > head[1]) c += 40;
          for (let k = 0; k < closeLabels.length; k++) {
            const l = closeLabels[k];
            if (Math.abs(l[0] - x) < l[2] + w - slack && Math.abs(l[1] - y) < l[3] + h - slack)
              c += 60 + Math.min(l[2] + w - Math.abs(l[0] - x), l[3] + h - Math.abs(l[1] - y));
          }
          if (c >= best) return c;
          const under = linesUnder(x, y, w, h),
            // curves come closer to the texts of one another: with them, a line through the middle of a text is worse
            through = bends && under.length ? linesUnder(x, y, w * 0.7, h) : under;
          for (let k = 0; k < under.length && c < best; k++) {
            const q = edges[under[k]];
            if (q === e) continue;
            c += parent.includes(q) || bends ? 20 : 5;
            if (bends && through.includes(under[k])) c += 20;
          }
          return c;
        };
      e.beside = false;
      const attempt = (x, y, c, outer) => {
        if (c < best && (c = cost(x, y, c)) < best) {
          best = c;
          e.labelAt = [x, y];
          e.beside = outer;
        }
      };
      const written = parent.filter(q => q.text.length),
        index = written.indexOf(e),
        inside = (written.length > 3 || e.whole) && index > 0 && index < written.length - 1,
        part = inside ? (index - 0.5) / (written.length - 2) : 0.5,
        target = 2 * middle * (parent[0].a === e.a ? part : 1 - part);
      e.pts.forEach(([x, y], i) => attempt(x, y, (Math.abs(al[i] - target) / middle) * 3, false));
      if (e.text.length && best > 12 && (!inside || (!e.whole && best >= 60))) {
        lookAround(w + h + 3);
        e.pts.forEach(([x, y], i) => {
          if (!i || i === e.pts.length - 1) return;
          const c = 12 + (Math.abs(al[i] - middle) / middle) * 3;
          // leans on the side without covering its own line
          const [p, q] = [e.pts[i - 1], e.pts[i + 1]],
            t = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
            nx = Math.abs(q[1] - p[1]) / t,
            ny = Math.abs(q[0] - p[0]) / t,
            k = w * nx + h * ny + 3,
            sx = (q[0] - p[0]) * (q[1] - p[1]) > 0 ? -1 : 1;
          for (const d of [-1, 1]) attempt(x + d * k * nx, y + d * k * ny * sx, c, true);
        });
      }
      const r = [...e.labelAt, w, h];
      if (i === undefined) labels.push(r);
      else labels[i] = r;
    };
    // Reserve the line in the middle first: only the outside arrows have room on their free side.
    const order = edges.map((e, i) => {
      const pair = pairs.get(e);
      return { e, i, middle: pair.length > 2 && pair[0] !== e && pair.at(-1) !== e };
    });
    order.sort((a, b) => b.middle - a.middle);
    for (const { e } of order) placeLabel(e);
    const placed = labels.splice(firstLabel);
    order.forEach(({ i }, j) => (labels[firstLabel + i] = placed[j]));
    // the first labels were placed without knowing about the last ones: a label over another looks for a spot again
    for (let t = 0, m = true; t < 3 && m; t++) {
      m = false;
      edges.forEach((e, k) => {
        const i = firstLabel + k,
          a = labels[i],
          count = r =>
            labels.filter(
              (q, j) => j !== i && (j < firstLabel || edges[j - firstLabel].text.length) && labelsOverlap(q, r),
            ).length;
        if (!e.text.length || !count(a)) return;
        const n = count(a),
          v = [e.labelAt, e.beside];
        labels[i] = [1e7, 1e7, 0, 0];
        placeLabel(e, i);
        if (count(labels[i]) < n) m = true;
        else {
          labels[i] = a;
          [e.labelAt, e.beside] = v;
        }
      });
    }
    const before = labels[0]?.[0];
    clearParallel(view, { nodes, edges, frame, titleBase, hasTitle: titleAt !== null, names }, labels, firstLabel, pairs);
    return { labels, firstLabel, titleAt: titleAt === null ? null : titleAt + (labels[0][0] - before) };
  }

  Object.assign(Arc23, { along, textBlocks, textLines, writtenLines, textRoom, textHeight, headRoom, textSpot, copySpots, titleSpot, offFrame, offBorder, clearBorder, shapesOf, leastOfLetters, WALL, inkOf, placeLabels });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
