// The texts of the arrows: their lines, the spot of each one, and a text over the frame.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, wrapEven, emWidth, stretchesOf, someNear, headOf, crossesRect } = Arc23;

  // text of an arrow: the sentence in short lines and, below it, the protocol
  const sentenceLines = e =>
      e.labels.length > 2
        ? [...wrapEven(e.labels[0], 19), `+${e.labels.length - 1}`]
        : e.labels.flatMap(s => wrapEven(s, 19)),
    protocolText = (e, { writesAsync }) => [...e.techs, ...(writesAsync && e.dash ? ['async'] : [])].join(', ');

  // The blocks of the text of an arrow, each with its sentence and its protocol. Two sentences gathered in one arrow
  // are two blocks; with three or more there is only the first one and "+N". A protocol that both share is told once,
  // in a block of its own. A connection with no text only shows in its protocol
  const BLOCK_GAP = 8;
  const textBlocks = (e, arrows) => {
    const whole = [{ sentence: sentenceLines(e), tech: protocolText(e, arrows) }];
    if (e.labels.length !== 2) return whole;
    const parts = [...e.labels, '']
      .map(label => {
        const techs = [...new Set(e.rels.filter(r => (r.label || '') === label).map(r => r.tech))].filter(Boolean);
        return { label, techs };
      })
      .filter(p => p.label || p.techs.length);
    const same = parts.every(
        p => p.techs.length === parts[0].techs.length && p.techs.every(t => parts[0].techs.includes(t)),
      ),
      blocks = parts.map(p => ({
        sentence: p.label ? wrapEven(p.label, 19) : [],
        tech: same ? '' : protocolText({ techs: p.techs, dash: e.dash }, arrows),
      }));
    if (same) blocks.push({ sentence: [], tech: whole[0].tech });
    return blocks.filter(b => b.sentence.length || b.tech);
  };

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

  // half the width of the letters of a text of an arrow, in the sizes of the style
  const inkOf = (e, { size, techSize }) =>
    Math.max(
      0,
      ...e.text.map((t, j) => emWidth(t) * (e.isTech[j] ? techSize : size)),
    ) / 2;

  // the rectangle that the texts of the arrows leave for the title of the frame, as its middle and half its size
  const titleSpot = ({ titleWidth, style }, titleAt, titleBase) => {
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

  // A text over a side of the frame goes to another point of its own arrow, where it is whole on one side: outside if it
  // can, or else inside. It only goes to a clean spot, over no box, title, text, head or other arrow; the text of one of
  // two arrows between the same boxes may also lean on the side of its own. If there is no such spot, it stays. No other
  // text moves, and the bounds do not grow, which would change the size of the image and maybe its direction
  function offFrame(scene, view) {
    const { frame, nodes, edges, labelBoxes } = scene,
      { text } = view.style.arrows,
      [left, top, right, bottom] = frame,
      [bx, by, bw, bh] = scene.bounds,
      // in a level with nothing inside, the frame is a box with texts of its own
      empty = scene.own || nodes.every(n => n.ext),
      meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
      rect = (x, y, w, h) => [x - w, y - h, x + w, y + h],
      outside = r => !meet(r, [left - 2, top - 2, right + 2, bottom + 2]),
      inside = r => r[0] > left + 2 && r[2] < right - 2 && r[1] > top + 2 && r[3] < bottom - 2,
      blocked = nodes.map(n => [n.x - 7, n.y - 7, n.x + BOX_WIDTH + 13, n.y + BOX_HEIGHT + 13]);
    if (!empty && scene.titleAt !== null) blocked.push(rect(...titleSpot(view, scene.titleAt, scene.titleBase)));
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
          if ((!out && (empty || !inside(r))) || (nearest[out] && far >= nearest[out][0])) return;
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

  // The spot of the text of each arrow. It writes the lines of the text in each edge, and gives the rectangles: the one
  // of the title of the frame, if any, and from firstLabel on one for each edge
  function placeLabels(view, horizontal, { nodes, edges, frame, titleAt, titleBase, bends }) {
    const labels = [];
    // the texts of the arrows avoid the title of the frame
    if (titleAt !== null) labels.push(titleSpot(view, titleAt, titleBase));
    const firstLabel = labels.length;
    // label: the most central point of the line that hits no box, label or other line.
    // When the line is crowded, or there is another arrow between the same boxes, it may sit beside the line
    const labelsOverlap = (a, b) => Math.abs(a[0] - b[0]) < a[2] + b[2] - 3 && Math.abs(a[1] - b[1]) < a[3] + b[3] - 3;
    const stretches = new Map(edges.map(e => [e, stretchesOf(e.pts)]));
    edges.forEach(e => {
      // for each line of the text: whether it is of the protocol, and how far the space between blocks moves it
      const lines = textLines(e.blocks);
      e.text = lines.map(l => l[0]);
      e.isTech = lines.map(l => l[1]);
      e.shift = lines.map(l => (l[2] - lines[lines.length - 1][2] / 2) * BLOCK_GAP);
    });
    const placeLabel = (e, i) => {
      const w = Math.max(0, ...e.text.map((t, i) => t.length * (e.isTech[i] ? 3.5 : 4.2))) + 6,
        h = e.text.length * 9 + 3 + (e.shift[e.shift.length - 1] || 0),
        // in the second try, two texts that only touch are fine, as in labelsOverlap
        slack = i !== undefined ? view.style.arrows.text.slack : 0,
        al = [0];
      e.pts.forEach((p, i) => {
        if (i) al.push(al[i - 1] + Math.hypot(p[0] - e.pts[i - 1][0], p[1] - e.pts[i - 1][1]));
      });
      const middle = al[al.length - 1] * 0.5 || 1;
      let best = 1e9;
      // in a vertical drawing, the head of a gathered arrow, which its taller text could hide: the tip and the ends of
      // its two strokes
      const head = !horizontal && e.shift[e.shift.length - 1] ? headOf(e.pts) : null;
      const parent = edges.filter(q => q !== e && ((q.a === e.a && q.b === e.b) || (q.a === e.b && q.b === e.a))),
        cost = (x, y, c) => {
          for (const n of nodes) {
            const a = Math.min(x + w, n.x + BOX_WIDTH + 3) - Math.max(x - w, n.x - 3),
              b = Math.min(y + h, n.y + BOX_HEIGHT + 3) - Math.max(y - h, n.y - 3);
            if (a > 0 && b > 0) c += 300 + Math.min(a, b) * 20;
          }
          if (e.whole) {
            const a = Math.min(x + w, frame[2]) - Math.max(x - w, frame[0]),
              b = Math.min(y + h, frame[3]) - Math.max(y - h, frame[1]);
            if (a > 0 && b > 0) c += 60 + Math.min(a, b) * 4;
          }
          // worse than a spot beside the line or over a line, better than over another text or a box
          if (head && x - w < head[2] && x + w > head[0] && y - h < head[3] && y + h > head[1]) c += 40;
          for (const l of labels)
            if (Math.abs(l[0] - x) < l[2] + w - slack && Math.abs(l[1] - y) < l[3] + h - slack)
              c += 60 + Math.min(l[2] + w - Math.abs(l[0] - x), l[3] + h - Math.abs(l[1] - y));
          const under = p => Math.abs(p[0] - x) < w && Math.abs(p[1] - y) < h;
          for (const q of edges) {
            // it only grows: a spot that is already not the best one needs no more counting
            if (c >= best) break;
            if (q !== e && someNear(q.pts, stretches.get(q), x - w - 1, y - h - 1, x + w + 1, y + h + 1, under)) {
              c += parent.includes(q) || bends ? 20 : 5;
              // curves come closer to the texts of one another: with them, a line through the middle of a text is worse
              const through = p => Math.abs(p[0] - x) < w * 0.7 && Math.abs(p[1] - y) < h;
              if (bends && someNear(q.pts, stretches.get(q), x - w, y - h, x + w, y + h, through)) c += 20;
            }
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
      e.pts.forEach(([x, y], i) => attempt(x, y, (Math.abs(al[i] - middle) / middle) * 3, false));
      if (e.text.length && best > 12)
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
      const r = [...e.labelAt, w, h];
      if (i === undefined) labels.push(r);
      else labels[i] = r;
    };
    edges.forEach(e => placeLabel(e));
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
    return { labels, firstLabel };
  }

  Object.assign(Arc23, { textBlocks, textLines, textHeight, headRoom, textSpot, offFrame, placeLabels });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
