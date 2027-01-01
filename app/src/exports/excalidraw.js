// Copies the level to Excalidraw, with editable shapes and attached arrows.
(Arc23 => {
  const {
    ICONS,
    LEGEND_LIFEBUOY,
    BOX_WIDTH,
    BOX_HEIGHT,
    boxLines,
    fitFontSize,
    shapeParts,
    roundedPolygon,
    themeColors,
    legendAround,
    crossesRect,
    textSpot,
    copySpots,
    EXCALIDRAW_STYLES,
    frameOwner,
  } = Arc23;

  // The translation of a style, in excalidraw/ and with its name. It says:
  // - font: what the texts have, as fields of an element. Without it, they are handwritten
  // - frame(level, pen): draws the frame of a level and gives [the frame, the texts of its title]
  // - box(n, group, level, pen): draws a box and gives the element that the arrows are attached to
  // - arrow(e, theme): the color of an arrow, how long its head is and the other fields of its line
  // - legendTheme(light): the colors of the legend, by default the ones of the image
  // level has the scene, the model, paintOf (the colors of a box, from the style) and the light theme; pen draws.
  // This one is for a style with no translation: rounded boxes in the colors of the style, with the texts of each box
  const GENERIC = {
    font: { fontFamily: 2 },
    frame({ scene, node, theme, paintOf }, { el, text, radius }) {
      const [x0, y0, x1, y1] = scene.frame,
        { align, middle, side } = scene.style.frame.title,
        lines = scene.titleLines ?? [node.title],
        color = paintOf(node.id).frame,
        frame = el('rectangle', x0, y0, x1 - x0, y1 - y0, color, 0, { ...radius(14), roughness: 0 });
      if (scene.titleAt === null) return [frame, []];
      return [frame, [text(lines.join('\n'), scene.titleAt, scene.titleBase + middle - 12 - (side === 'top' ? 0 : (lines.length - 1) * 20 * 1.25), 20, theme.label, 0, align === 'left' ? 'left' : 'center')]];
    },
    // the outline of a domain and its name, in every style: gives the texts
    domain({ name, lines, rect: [x0, y0, x1, y1], at, base }, { scene, theme }, { el, text, radius }) {
      const { align, size, line, under } = scene.style.domain,
        place = align === 'left' ? 'left' : 'center',
        // the lines of Excalidraw are 1.25 of its letters, and the last one stays above the type
        more = under ? (lines.length - 1) * (size * 1.25 - line) : 0,
        top = base - size * 1.05;
      el('rectangle', x0, y0, x1 - x0, y1 - y0, theme.frame ?? theme.line, 0, { ...radius(14), roughness: 0, strokeWidth: 1, strokeStyle: 'dashed' });
      return [
        text(lines.length > 1 ? lines.join('\n') : name, at, top - more, size, theme.label, 0, place),
        ...(under ? [text('[Domain]', at, base + (lines.length - 1) * line + under - 12, 12, theme.label, 0, place)] : []),
      ];
    },
    box(n, group, { paintOf }, { el, text, radius }) {
      const c = paintOf(n.id),
        cx = n.x + BOX_WIDTH / 2,
        lines = boxLines(n),
        box = el('rectangle', n.x, n.y, BOX_WIDTH, BOX_HEIGHT, c.stroke, group, {
          ...radius(14),
          roughness: 0,
          backgroundColor: c.fill,
        });
      text(n.title, cx, n.y + 24, Math.round(fitFontSize(n.title, 20, BOX_WIDTH - 26)), c.text, group);
      if (lines.length) text(lines.join('\n'), cx, n.y + 60, 14, c.text, group);
      return box;
    },
    arrow: (e, theme) => ({
      color: theme.line,
      head: 25,
      line: { strokeStyle: e.dash ? 'dashed' : 'solid', roughness: 0, endArrowhead: 'arrow' },
    }),
  };

  function excalidrawJson({ scene, model, level: levelId }) {
    const elements = [],
      random = () => 1 + Math.floor(Math.random() * 2 ** 31),
      box = {};
    let k = 0;
    const prefix = 'a' + random().toString(36);
    const el = (type, x, y, width, height, strokeColor, g, x2 = {}) => {
      const e = {
        id: prefix + k++,
        type,
        x,
        y,
        width,
        height,
        angle: 0,
        strokeColor,
        backgroundColor: 'transparent',
        fillStyle: 'solid',
        strokeWidth: 2,
        strokeStyle: 'solid',
        roughness: 1,
        opacity: 100,
        groupIds: g ? [prefix + g] : [],
        frameId: null,
        roundness: null,
        seed: random(),
        version: 1,
        versionNonce: random(),
        isDeleted: false,
        boundElements: [],
        updated: 1,
        link: null,
        locked: false,
        ...x2,
      };
      elements.push(e);
      return e;
    };
    const text = (s, cx, y, z, c, g, al = 'center') => {
      const l = s.split('\n'),
        w = Math.max(...l.map(t => t.length)) * z * 0.55;
      return el('text', al === 'center' ? cx - w / 2 : cx, y, w, l.length * z * 1.25, c, g, {
        text: s,
        originalText: s,
        fontSize: z,
        fontFamily: 5,
        textAlign: al,
        verticalAlign: 'top',
        containerId: null,
        autoResize: true,
        lineHeight: 1.25,
      });
    };
    const poly = (type, p, c, g, x2) => {
      const [x, y] = p[0],
        q = p.map(a => [a[0] - x, a[1] - y]),
        X = q.map(a => a[0]),
        Y = q.map(a => a[1]);
      return el(type, x, y, Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y), c, g, {
        points: q,
        lastCommittedPoint: null,
        startBinding: null,
        endBinding: null,
        startArrowhead: null,
        endArrowhead: null,
        ...x2,
      });
    };
    const copy = EXCALIDRAW_STYLES[scene.style.id] ?? GENERIC,
      light = { ...scene, theme: Object.keys(scene.style.themes)[0] },
      theme = themeColors(light),
      paintOf = scene.style.paints(model, light);
    const radius = q => ({ roundness: q ? { type: 3, value: q } : null });
    const drawIcon = (l, ox, oy, s, c, g) =>
      l.forEach(o =>
        o[0] === 'L'
          ? poly(
              'line',
              o[1].map(([a, b]) => [ox + a * s, oy + b * s]),
              c,
              g,
              { roughness: 0 },
            )
          : o[0] === 'C'
            ? el('ellipse', ox + (o[1] - o[3]) * s, oy + (o[2] - o[4]) * s, 2 * o[3] * s, 2 * o[4] * s, c, g, {
                roughness: 0,
              })
            : el('rectangle', ox + o[1] * s, oy + o[2] * s, o[3] * s, o[4] * s, c, g, {
                roughness: 0,
                ...radius(3),
              }),
      );
    // the parts of a shape, as shapeParts gives them
    const drawShape = (path, c, g) =>
      path.forEach(([t, d, f, tr]) => {
        const fill = f === '-' ? {} : { backgroundColor: f === 'c' ? c.stroke : c.fill },
          o = { roughness: 0, strokeWidth: tr || 1, ...fill },
          q = tr ? c.stroke : 'transparent';
        if (t === 'R' && d[4] > Math.min(d[2], d[3]) * 0.25)
          poly(
            'line',
            roundedPolygon([
              [d[0], d[1], d[4]],
              [d[0] + d[2], d[1], d[4]],
              [d[0] + d[2], d[1] + d[3], d[4]],
              [d[0], d[1] + d[3], d[4]],
            ]),
            q,
            g,
            o,
          );
        else if (t === 'R') el('rectangle', d[0], d[1], d[2], d[3], q, g, { ...o, ...radius(d[4]) });
        else if (t === 'C') el('ellipse', d[0] - d[2], d[1] - d[3], 2 * d[2], 2 * d[3], q, g, o);
        else poly('line', d, q, g, o);
      });
    const styled = (...a) => Object.assign(text(...a), copy.font);
    // the lines of the title of the frame, which the texts of the arrows leave clear
    let titles = [];
    const level = { scene, model, theme, paintOf, node: frameOwner(model, levelId) },
      pen = { el, text: styled, radius, drawIcon, drawShape };
    if (scene.frame) [box[levelId], titles] = copy.frame(level, pen);
    for (const d of scene.domains ?? []) titles = [...titles, ...GENERIC.domain(d, level, pen)];
    scene.nodes.forEach((n, i) => (box[n.id] = copy.box(n, 'g' + i, level, pen)));
    // some points of a curve, about one in six: Excalidraw draws its own curve through them
    const some = p => {
      const n = Math.max(4, Math.round(p.length / 6));
      return Array.from({ length: n + 1 }, (_, i) => p[Math.round((i * (p.length - 1)) / n)]);
    };
    // whether two texts touch, with some room between them
    const touch = (a, b) =>
      a.x < b.x + b.width + 2 && b.x < a.x + a.width + 2 && a.y < b.y + b.height + 2 && b.y < a.y + a.height + 2;
    // how much of the head of an arrow a text leaves to be seen where it is. Excalidraw leaves the line out behind an
    // attached text and 5 px around it; a loose one covers only what is under it
    const headShown = (line, head, { words, at: [x, y], loose }) => {
      const l = words.split('\n'),
        room = loose ? 0 : 5,
        w = (Math.max(...l.map(t => t.length)) * 15 * 0.55) / 2 + room,
        h = (l.length * 15 * 1.25) / 2 + room,
        [tx, ty] = line[line.length - 1],
        [fx, fy] = line[line.length - 2],
        d = Math.hypot(tx - fx, ty - fy) || 1;
      let shown = 0;
      // the length of the head of Excalidraw, step by step from the tip
      for (let k = 0; k < head; k++)
        if (Math.abs(tx - ((tx - fx) / d) * k - x) > w || Math.abs(ty - ((ty - fy) / d) * k - y) > h) shown++;
      return shown;
    };
    // Excalidraw makes the path of an elbow arrow again when it is pasted and when a box moves, looking only at its two
    // boxes, and the way around the others would be lost. It keeps the segments that a person fixed: all of them here,
    // but the first and the last, which follow the boxes and which it does not let be fixed. index is the end of each one
    const fixedSegments = points =>
      points.slice(2, -1).map((end, i) => ({ index: i + 2, start: points[i + 1], end }));
    // half the width and half the height of a text of an arrow in Excalidraw
    const halfSize = words => {
      const l = words.split('\n');
      return [(Math.max(...l.map(t => t.length)) * 15 * 0.55) / 2, l.length * 9.4];
    };
    const rectOf = ([x, y], [w, h]) => [x - w, y - h, x + w, y + h],
      meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const roomOf = (n, by) => [n.x - by, n.y - by, n.x + BOX_WIDTH + by, n.y + BOX_HEIGHT + by];
    // whether a path keeps away from the boxes that are not its own
    const isClear = (path, e) => !scene.nodes.some(n => n.id !== e.a && n.id !== e.b && crossesRect(path, roomOf(n, 10)));
    // a text with an empty line to keep its blocks apart, since one of Excalidraw has one size of line
    const spaced = e => e.text.map((t, j) => (j && e.shift[j] !== e.shift[j - 1] ? '\n' + t : t)).join('\n');
    // whether the text that the screen has beside an arrow is also beside such a path, of horizontal and vertical segments
    const isBeside = (path, e) => {
      const [x0, y0, x1, y1] = rectOf(e.labelAt, halfSize(spaced(e)));
      return crossesRect(path, [x0 - 15, y0 - 15, x1 + 15, y1 + 15]);
    };
    // the path of an elbow arrow in the copy, and whether its segments are fixed. If the one that Excalidraw would make,
    // with a turn halfway, hits no box and has room for the text, the arrow takes it and nothing is fixed: it goes on
    // making the path as the boxes move. If not, the arrow goes around the boxes as in elbow, with its segments fixed
    const elbowPath = e => {
      const { elbow } = e,
        [a, z] = [elbow[0], elbow.at(-1)];
      // between two outer boxes, the turn halfway could go through the frame. To the frame, it may leave by one side and
      // arrive by another, and the path of Excalidraw is not sure. A text that left the border of the frame has a spot on
      // elbow, and does not follow the arrow
      if (elbow.length < 4 || elbow.length % 2 || e.whole || e.outer || e.moved) return [elbow, elbow.length > 3];
      // the axis along which it leaves a box and arrives at the other
      const k = a[1] === elbow[1][1] ? 0 : 1,
        turnAt = v => (k ? [a, [a[0], v], [z[0], v], z] : [a, [v, a[1]], [v, z[1]], z]),
        half = (a[k] + z[k]) / 2,
        free = a[1 - k] === z[1 - k] ? [a, z] : turnAt(half),
        boxes = scene.nodes.map(n => roomOf(n, 0)),
        texts = scene.edges.filter(q => q !== e && q.text.length).map(q => rectOf(q.labelAt, halfSize(spaced(q)))),
        // whether its text has a place: beside it, where the screen has it, or in the middle of the segment in the middle,
        // which is where Excalidraw shows an attached one
        fits = (path, taken) => {
          if (!e.text.length) return true;
          if (e.beside) return isBeside(path, e);
          const i = path.length / 2,
            text = rectOf([0, 1].map(j => (path[i - 1][j] + path[i][j]) / 2), halfSize(spaced(e)));
          return !taken.some(r => meet(text, r));
        },
        // the other places for the turns, from the nearest to the one of elbow
        places = Array.from({ length: Math.floor(Math.abs(z[k] - a[k]) / 4) }, (_, i) => Math.min(a[k], z[k]) + i * 4)
          .sort((p, q) => Math.abs(p - elbow[1][k]) - Math.abs(q - elbow[1][k]))
          .map(turnAt),
        paths = [free, elbow, ...places].filter(path => isClear(path, e)),
        // with no room for its text, away from the boxes at least
        path = paths.find(path => fits(path, [...boxes, ...texts])) ?? paths.find(path => fits(path, boxes)) ?? paths[0] ?? elbow;
      return [path, path !== free];
    };
    // the line of an arrow in the copy
    const lineOf = e => (e.bent ? e.pts : e.long ? elbowPath(e)[0] : e.elbow);
    // how an arrow is copied: its points, and whether it has right angles and goes around a box with fixed segments. line
    // is where it passes, and middle where Excalidraw shows an attached text: the middle point, or the middle of the
    // middle segment, which in a bent arrow is on its curve
    const wayOf = e => {
      const { bent } = e,
        elbowed = e.long && !bent,
        [elbow, around] = elbowed ? elbowPath(e) : [e.elbow, false],
        // no loose points in the middle: the arrow follows when the box moves. Only a straight arrow that the person
        // curved needs them
        p = bent ? some(e.pts) : elbow,
        z = p.length - 1,
        i = Math.floor(z / 2),
        j = z % 2 ? i + 1 : i,
        middle = bent
          ? e.pts[Math.round((((i + j) / 2) * (e.pts.length - 1)) / z)]
          : [(p[i][0] + p[j][0]) / 2, (p[i][1] + p[j][1]) / 2];
      return { p, elbowed, around, middle, line: bent ? e.pts : p, look: copy.arrow(e, theme) };
    };
    const ways = scene.edges.map(wayOf);
    // where the text of an arrow goes, by the middle of it, and whether loose or attached to its arrow
    const textOf = (e, { elbowed, line, middle: [mx, my], look: { head } }) => {
      const placed = words => {
        const [w, half] = halfSize(words);
        // a text that left the border of the frame stays where it went if the line of the copy passes there, which in
        // an arrow that goes around a box it may not: then it stays with its arrow if it is clear there, or goes to
        // another spot of the line of the copy
        let at = e.beside && e.labelAt;
        // beside the line of the screen, but not of the one of the copy: it goes with its arrow
        if (at && elbowed && !e.moved && !isBeside(line, e)) at = null;
        if (e.moved) {
          const others = scene.edges.filter(q => q !== e).map(lineOf);
          at = textSpot(e, line, others, [w, half], [mx, my]);
          if (at && at[0] === mx && at[1] === my) at = null;
        }
        if (at) return { words, half, at, loose: true };
        // there it would cover the title: it stays loose, where the screen has it
        const box = { x: mx - w, y: my - half, width: w * 2, height: words.split('\n').length * 15 * 1.25 };
        return titles.some(q => touch(box, q))
          ? { words, half, at: e.labelAt, loose: true }
          : { words, half, at: [mx, my], loose: false };
      };
      // the blocks are kept apart, unless it makes the text hide more of the head of the arrow, where each of the two
      // would be
      const apart = spaced(e),
        close = e.text.join('\n'),
        found = placed(apart);
      if (apart === close) return found;
      const tight = placed(close);
      return headShown(line, head, found) < headShown(line, head, tight) ? tight : found;
    };
    const texts = scene.edges.map((e, i) => (e.text.length ? textOf(e, ways[i]) : null)),
      written = scene.edges.flatMap((e, index) => {
        const t = texts[index];
        // without the empty lines between its blocks, a text takes less room
        if (!t) return [];
        const tight = halfSize(e.text.join('\n'));
        return [{ e, index, at: t.at, size: halfSize(t.words), tight, gap: t.loose ? 0 : 5 }];
      });
    // one that would be over something else there comes loose, at a better spot
    copySpots(
      scene,
      written,
      ways.map(({ line, look }) => ({ line, head: look.head })),
      titles.map(t => [t.x, t.y, t.x + t.width, t.y + t.height]),
    ).forEach((spot, i) => {
      if (!spot) return;
      const { index, tight, e } = written[i],
        words = spot.size === tight ? e.text.join('\n') : texts[index].words;
      texts[index] = { words, half: spot.size[1], at: spot.at, loose: true };
    });
    // the texts not attached to their arrows, each with the line of its arrow
    const loose = [];
    scene.edges.forEach((e, index) => {
      const { p, elbowed, around, line, look } = ways[index],
        { color: c, line: fields } = look;
      const bd = (q, [x, y]) => {
        const n = box[q];
        return {
          elementId: n.id,
          focus: 0,
          gap: 7,
          mode: 'orbit',
          fixedPoint: [(x - n.x) / n.width, (y - n.y) / n.height].map(v =>
            e.long || q === levelId ? v : Math.min(0.9, Math.max(0.1, v)),
          ),
        };
      };
      const a = poly('arrow', p, c, 0, {
        elbowed,
        roundness: e.bent ? { type: 2 } : null,
        ...fields,
        ...(elbowed ? { fixedSegments: null, startIsSpecial: null, endIsSpecial: null } : {}),
        startBinding: bd(e.a, p[0]),
        endBinding: bd(e.b, p.at(-1)),
      });
      if (around) a.fixedSegments = fixedSegments(a.points);
      for (const q of new Set([e.a, e.b])) box[q].boundElements.push({ id: a.id, type: 'arrow' });
      const found = texts[index];
      if (!found) return;
      const t = styled(found.words, found.at[0], found.at[1] - found.half, 15, c);
      if (found.loose) loose.push([t, line]);
      else {
        Object.assign(t, { containerId: a.id, verticalAlign: 'middle' });
        a.boundElements.push({ id: t.id, type: 'text' });
      }
    });
    // Excalidraw clears the line behind an attached text only. A loose one that lies over its line gets a background,
    // as on the screen. Both come after all the arrows, which would run over them
    loose.forEach(([t, line], i) => {
      if (!crossesRect(line, [t.x, t.y, t.x + t.width, t.y + t.height])) return;
      elements.splice(elements.indexOf(t), 1);
      t.groupIds = [prefix + 't' + i];
      el('rectangle', t.x, t.y, t.width, t.height, 'transparent', 't' + i, { backgroundColor: '#ffffff', roughness: 0 });
      elements.push(t);
    });
    // the legend of the images, in the same place and as one group, in the colors of the copy
    const legendTheme = copy.legendTheme?.(theme) ?? theme,
      // wide enough for the fonts of Excalidraw
      textWidth = (s, size) => s.length * size * 0.6,
      // content: what is drawn. The bounds of the scene on the screen are the view
      { parts } = legendAround(scene, model, levelId, scene.content, textWidth, legendTheme),
      flat = { roughness: 0 },
      LEGEND = 'legend';
    const draw = {
      square: ({ x, y, color }) => el('rectangle', x, y, 17, 17, color, LEGEND, { ...flat, ...radius(5) }),
      dashed: ({ x, y, color }) =>
        poly(
          'line',
          [
            [x, y + 9],
            [x + 30, y + 9],
          ],
          color,
          LEGEND,
          { ...flat, strokeStyle: 'dashed' },
        ),
      swatch: ({ x, y, color }) =>
        el('rectangle', x, y, 16, 16, color, LEGEND, { ...flat, ...radius(4), backgroundColor: color }),
      text: ({ x, y, size, color, text: s, lines = [s] }) =>
        Object.assign(styled(lines.join('\n'), x, y - size * 0.98, size, color, LEGEND, 'left'), {
          width: Math.max(...lines.map(l => textWidth(l, size))),
        }),
      icon: ({ x, y, kind, color }) => {
        // Preserve the 20px icon slot when a glyph does not touch the edge of its grid.
        el('rectangle', x, y, 20, 20, 'transparent', LEGEND, flat);
        drawIcon(kind === null ? LEGEND_LIFEBUOY : ICONS[kind], x, y, 20 / 24, color, LEGEND);
      },
      shape: ({ x, y, shape }) => {
        const at = ([a, b]) => [x + a * 0.19, y + b * 0.19],
          small = ([t, d, f, tr]) => [
            t,
            t === 'R' || t === 'C'
              ? [...(t === 'R' ? at(d) : at([d[0], d[1]])), ...d.slice(2).map(v => v * 0.19)]
              : d.map(at),
            f,
            tr && 1.7,
          ];
        drawShape(shapeParts(shape, 0, 0).map(small), { fill: theme.background, stroke: theme.gray ?? theme.line }, LEGEND);
      },
      // a line and its head, and not an arrow, which in the drawing links two boxes
      relationship: ({ x, y, color }) => {
        poly(
          'line',
          [
            [x, y + 15],
            [x + 30, y + 15],
          ],
          color,
          LEGEND,
          { ...flat, strokeStyle: 'dashed' },
        );
        poly(
          'line',
          [
            [x + 42, y + 15],
            [x + 29, y + 10],
            [x + 29, y + 20],
            [x + 42, y + 15],
          ],
          color,
          LEGEND,
          { ...flat, strokeWidth: 1, backgroundColor: color },
        );
      },
    };
    parts.forEach(p => draw[p.type](p));
    return JSON.stringify({ type: 'excalidraw/clipboard', elements: elements, files: {} });
  }

  (Arc23.EXPORT_LIST ??= []).push({
    id: 'excalidraw',
    place: 2,
    name: 'menu.excalidraw',
    icon: 'two-squares',
    copy: excalidrawJson,
    done: 'msg.levelCopiedExcalidraw',
  });
})(globalThis.Arc23);
