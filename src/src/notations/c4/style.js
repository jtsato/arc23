// Draws a level in the C4 style.
(Arc23 => {
  const {
    escapeXml,
    C4_EXTERNAL_COLORS,
    C4_PERSON_COLORS,
    C4_SYSTEM_COLORS,
    themeColors,
    BOX_WIDTH,
    BOX_HEIGHT,
    wrap,
    pathData,
    textGaps,
    fitFontSize,
    shapeOf,
    shapeParts,
    TEXT_AREA,
    c4Type,
    classicPaints,
  } = Arc23;

  // The font of C4 is the one of the computer. The one of Linux, DejaVu Sans, is about 1.125 times as wide as emWidth
  // counts at most: with this much more, the background reaches what the outline of the letters does not cover
  const C4_STRETCH = 1.08;

  // the three points of the head of an arrow
  const headOf = p => {
    const z = p[p.length - 1],
      q = p[Math.max(0, p.length - 3)],
      t = Math.atan2(z[1] - q[1], z[0] - q[0]);
    return [z, ...[0.36, -0.36].map(a => [z[0] - 16 * Math.cos(t + a), z[1] - 16 * Math.sin(t + a)])];
  };

  // What the wider part of the background of a text never hides: the heads of the arrows and the border of the frame,
  // each as [left, top, right, bottom]
  function inSight({ edges, frame }) {
    const heads = edges.map(e => {
      const x = headOf(e.pts).map(p => p[0]),
        y = headOf(e.pts).map(p => p[1]);
      return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
    });
    if (!frame) return heads;
    const [l, t, r, b] = frame;
    return [
      ...heads,
      [l - 1, t - 1, l + 1, b + 1],
      [r - 1, t - 1, r + 1, b + 1],
      [l - 1, t - 1, r + 1, t + 1],
      [l - 1, b - 1, r + 1, b + 1],
    ];
  }

  // fill of the box and stroke
  const partSvg = ([t, d, f, tr], { fill, stroke: c }, sw = tr) => {
    const a = `fill="${f === 'b' ? fill : f === 'c' ? c : 'none'}" stroke="${c}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"`;
    return t === 'R'
      ? `<rect x="${d[0]}" y="${d[1]}" width="${d[2]}" height="${d[3]}" rx="${d[4]}" ${a}/>`
      : t === 'C'
        ? `<ellipse cx="${d[0]}" cy="${d[1]}" rx="${d[2]}" ry="${d[3]}" ${a}/>`
        : `<path d="${pathData(d)}" ${a}/>`;
  };

  // color by owner: people in green, the detailed system in blue, each other system with its own
  function ownerColors(model, i = 2) {
    const m = new Map(),
      t = [...model.nodes.values()].filter(n => !n.id.includes('.')),
      detailed = t.find(n => n.kids);
    let k = 0;
    for (const n of t)
      m.set(
        n.id,
        (n.kind === 'person'
          ? C4_PERSON_COLORS
          : n === detailed
            ? C4_SYSTEM_COLORS
            : C4_EXTERNAL_COLORS[k++ % C4_EXTERNAL_COLORS.length])[i],
      );
    return id => m.get(id.split('.')[0]);
  }

  // how to paint each C4 box: fill, stroke, text and the color of the frame when it is open
  const c4Paints = (model, scene) => {
    if (scene.variant === 'c4-classic') return classicPaints(model, scene);
    const theme = themeColors(scene),
      c = ownerColors(model, theme.tone);
    return id => ({ fill: theme.background, stroke: c(id), text: c(id), frame: c(id) });
  };

  // text lines of a box, already centered: [text, baseline y, size, bold]
  function c4TextLines(model, n, openLabel) {
    const [a, b, p] = TEXT_AREA[shapeOf(n.kind)],
      w = BOX_WIDTH - 2 * p,
      titleLines = wrap(n.title, Math.floor(w / 9.4)).slice(0, 2),
      type = c4Type(model, n),
      o = [],
      descriptionLines = wrap(n.description === n.tech ? '' : n.description, Math.floor(w / 6.7));
    titleLines.forEach(t => o.push([t, fitFontSize(t, 17, w, 0.6), 20, 1]));
    const typeText = `[${type}${n.tech ? ': ' + n.tech : ''}]`;
    o.push([typeText, fitFontSize(typeText, 11.5, w, 0.55), 16, 0]);
    const fits = Math.max(
      1,
      Math.floor((BOX_HEIGHT - a - b - o.reduce((s, l) => s + l[2], 0) - (openLabel ? 17 : 0)) / 16),
    );
    descriptionLines
      .slice(0, fits)
      .forEach((t, i) =>
        o.push([i === fits - 1 && descriptionLines.length > fits ? t + '…' : t, fitFontSize(t, 13, w, 0.56), 16, 0]),
      );
    if (openLabel) o.push([openLabel, 12, 17, 1]);
    let y = n.y + a + (BOX_HEIGHT - a - b - o.reduce((s, l) => s + l[2], 0)) / 2;
    return o.map(([t, z, h, g]) => {
      y += h;
      return [t, y - h * 0.24, z, g];
    });
  }

  // the lines of c4TextLines in a color; after(line, baseline) may add something next to one
  const textSvg = (lines, cx, color, after = () => '') =>
    lines
      .map(
        ([t, y, z, g]) =>
          `<text x="${cx}" y="${y.toFixed(1)}" text-anchor="middle" font-size="${z.toFixed(1)}"${g ? ' font-weight="700"' : ''} fill="${color}">${escapeXml(t)}</text>${after(t, y)}`,
      )
      .join('');

  // shapes with a mark besides the outline, which is their first part: the prompt of a service, the bar of a browser...
  const MARKED = ['service', 'web', 'mobile', 'component'];

  // the mark of a shape, in the same place of a frame as of a box. The tabs of a component go across the left side
  function marks(shape, [x0, y0, x1, y1], colors) {
    if (!MARKED.includes(shape)) return '';
    const out = shape === 'component' ? 13 : 0;
    return shapeParts(shape, x0 - out, y0, x1 - x0 + out, y1 - y0)
      .slice(1)
      .map(p => partSvg(p, colors))
      .join('');
  }

  // a level with nothing inside shows what its box shows from outside: the mark of its shape and, in the middle of its
  // frame, the texts, in the colors of paint
  function emptyC4({ frame, own }, model, node, paint) {
    const shape = shapeOf(node.kind),
      [a, b] = TEXT_AREA[shape],
      // without a kept place, the middle of the area of the text, which depends on the shape, goes to the middle of the
      // frame
      [x, y] = own || [(frame[0] + frame[2] - BOX_WIDTH) / 2, (frame[1] + frame[3] - (a + BOX_HEIGHT - b)) / 2];
    return (
      marks(shape, frame, paint) +
      textSvg(c4TextLines(model, { ...node, y }, ''), x + BOX_WIDTH / 2, paint.text)
    );
  }

  function paintC4(scene, model, level, interactive) {
    const frame = scene.frame,
      o = [],
      colorOf = c4Paints(model, scene),
      theme = themeColors(scene),
      lineColor = theme.line,
      keep = inSight(scene);
    if (frame) {
      const n = model.nodes.get(level),
        c = colorOf(level).frame,
        empty = scene.nodes.every(n => n.ext),
        // the bar of a browser has the corners of its box
        radius = empty && shapeOf(n.kind) === 'web' ? 10 : 14,
        // in C4 Classic the box of a level with nothing inside is filled, as it is from outside. With no fill, its texts
        // take the color of the frame
        filled = empty && scene.variant === 'c4-classic',
        paint = filled ? colorOf(level) : { fill: theme.background, stroke: c, text: c };
      o.push(
        `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" rx="${radius}" fill="${filled ? paint.fill : 'none'}" stroke="${paint.stroke}" stroke-width="2"/>`,
      );
      if (empty) o.push(emptyC4(scene, model, n, paint));
      else
        o.push(
          `<text x="${scene.titleAt}" y="${scene.titleBase - 30}" font-size="18" font-weight="700" fill="${c}">${escapeXml(n.title)}</text><text x="${scene.titleAt}" y="${scene.titleBase - 13}" font-size="12" fill="${c}">[${c4Type(model, n)}${n.tech ? ': ' + escapeXml(n.tech) : ''}]</text>`,
        );
    }
    for (const [i, e] of scene.edges.entries()) {
      const p = e.pts,
        k = e.text.length,
        lines = e.text.map((x, j) => [x, e.labelAt[1] + 4.5 + (j - (k - 1) / 2) * 16 + e.shift[j], e.isTech[j] ? 11.5 : 13.5]);
      o.push(
        `<g class="g" data-a="${e.a}" data-b="${e.b}" data-i="${i}">${interactive ? `<path class="hit-path" d="${pathData(e.pts)}" fill="none" stroke="transparent" stroke-width="20"/>` : ''}<path d="${pathData(p)}" fill="none" stroke="${lineColor}" stroke-width="1.7" stroke-dasharray="7 6"/><path d="${pathData(headOf(p))}Z" fill="${lineColor}"/>${textGaps(e.labelAt[0], lines, theme.background, C4_STRETCH, keep)}<text text-anchor="middle" fill="${theme.label}" stroke="${theme.background}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${lines.map(([x, y, size]) => `<tspan x="${e.labelAt[0]}" y="${y}" font-size="${size}">${escapeXml(x)}</tspan>`).join('')}</text></g>`,
      );
    }
    for (const n of scene.nodes) {
      const c = colorOf(n.id),
        cx = n.x + BOX_WIDTH / 2,
        k = shapeOf(n.kind),
        ab = n.kids && interactive ? `Open: ${n.kids} ${n.kids > 1 ? 'parts' : 'part'}` : '';
      o.push(
        `<g class="n${n.kids ? ' in' : ''}" data-id="${n.id}" ${interactive ? `tabindex="0" role="button" aria-label="${escapeXml(n.title)}"` : ''}>${shapeParts(
          k,
          n.x,
          n.y,
        )
          .map(p => partSvg(p, c))
          .join('')}${textSvg(c4TextLines(model, n, ab), cx, c.text, (t, y) =>
          ab && t === ab
            ? `<rect class="opener" x="${cx - 62}" y="${y - 18}" width="124" height="27" fill="transparent"/>`
            : '',
        )}</g>`,
      );
    }
    return o.join('');
  }

  Object.assign(Arc23, { partSvg, ownerColors, paintC4, c4Paints, c4TextLines });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
