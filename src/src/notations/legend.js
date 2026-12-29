// Legends: the list of colors for the editor and the drawn legend of the images.
(Arc23 => {
  const { escapeXml, iconSvg, themeColors, frameOwner, shapeParts, partSvg, titleEm, wrapWhole } = Arc23;

  // the boxes that the legend speaks of: the ones of the scene and the one of a level with nothing inside
  const boxesOf = scene => (scene.levelBox ? [scene.levelBox, ...scene.nodes] : scene.nodes);

  // This symbol belongs only to the legend, not to the catalog of kinds.
  const LEGEND_LIFEBUOY = [
    ['C', 12, 12, 10, 10], ['C', 12, 12, 5, 5],
    ['L', [[4.9, 4.9], [8.5, 8.5]]], ['L', [[15.5, 15.5], [19.1, 19.1]]],
    ['L', [[19.1, 4.9], [15.5, 8.5]]], ['L', [[8.5, 15.5], [4.9, 19.1]]],
  ];

  const legendIconSvg = (kind, x, y, scale) => iconSvg(kind === null ? LEGEND_LIFEBUOY : kind, x, y, scale);

  // The colors shown in the level, as its style tells them. Each item has a name, in English, as the images show it, and
  // its color. key is the text of the name on the screen, when it is not a name of the model. icons are the types that
  // lend their icon, dashed is for the sample of a line, and text is the color of the name inside a band
  const legendItems = (scene, model, tone = themeColors(scene).tone) => scene.style.legend.items(scene, model, tone);

  // The legend as parts at their places, from which the images and both copies draw it. It starts at (x, y), below the
  // drawing, and breaks into rows within w. textWidth(text, size) says how wide a text is where it is drawn, and theme
  // the colors, by default the ones of the scene. Gives { parts, height }
  const legendParts = (scene, model, level, x, y, w, textWidth, theme = themeColors(scene)) =>
    scene.style.legend.parts(scene, model, level, x, y, w, textWidth, theme);

  // how much wider than emWidth counts a bold letter may be: the ones of DejaVu Sans, the font of Linux
  const BOLD_STRETCH = 1.25;

  // what is inside a text of the SVG: only the text or, when it has lines, each one at x and below the one before
  const spans = (text, lines, x, line) =>
    lines
      ? lines.map((t, i) => `<tspan x="${x}"${i ? ` dy="${line}"` : ''}>${escapeXml(t)}</tspan>`).join('')
      : escapeXml(text);
  // the title of a frame inside its text
  const titleSpans = ({ titleLines, titleAt }, title, line) => spans(title, titleLines, titleAt, line);

  // The title of the level under a drawing in C4, bold, in as many lines as it needs in the width w. Gives its part, with
  // the lines when there is more than one, and how much they move down what comes after it
  const IMAGE_TITLE = { size: 19, line: 24 };
  function imageTitle(text, x, y, w, theme) {
    const { size, line } = IMAGE_TITLE,
      lines = wrapWhole(text, w - 40, t => titleEm(t, BOLD_STRETCH) * size),
      isBroken = lines.length > 1;
    return {
      title: { type: 'text', x: x + 20, y: y + 24, size, color: theme.label, text, bold: true, ...(isBroken && { lines, line }) },
      extra: isBroken ? (lines.length - 1) * line : 0,
    };
  }

  // parts drawn from one corner, k times larger and from another
  const placedAt = (parts, k, [x0, y0], [x, y]) =>
    parts.map(p => ({
      ...p,
      x: x + (p.x - x0) * k,
      y: y + (p.y - y0) * k,
      size: p.size * k,
      ...(p.lines && { line: p.line * k }),
      ...(p.type === 'band' ? { w: p.w * k, h: p.h * k, pad: p.pad * k } : {}),
    }));

  // The legend around a drawing that takes [x, y, w, h], k times its size, for an image or a copy: below the drawing or,
  // in a style with legend.beside, at its right, with only the title of the level below. Gives { parts, width, height },
  // the size of the whole
  function legendAround(scene, model, level, [x, y, w, h], textWidth, theme = themeColors(scene), k = 1) {
    const { legend, image } = scene.style,
      room = Math.max(w, image.minWidth),
      { parts, height } = legendParts(scene, model, level, x, y + h, room, textWidth, theme),
      corner = [x + 20, y + h],
      below = k === 1 ? parts : placedAt(parts, k, corner, corner);
    if (!legend.beside) return { parts: below, width: room, height: h + height * k };
    const [title] = below,
      { lines = [title.text], line = 0 } = title,
      column = legend.beside(textWidth, theme),
      columnWidth = Math.ceil(column.width * k),
      columnHeight = Math.ceil(column.height * k),
      // the end and the top of the two texts that may be wider than the drawing: the title of the level, line by line,
      // and the one of its frame
      texts = lines.map((t, i) => [title.x - x + Math.ceil(textWidth(t, title.size)) + 20, title.y + i * line - y - title.size]);
    // in lines, the title of the frame is inside it
    if (scene.frame && !scene.levelBox && scene.titleAt !== null && !scene.titleLines) {
      const { width, middle, halfHeight } = scene.style.frame.title;
      texts.push([scene.titleAt - x + width(model, frameOwner(model, level)) + 20, scene.titleBase + middle - halfHeight - y]);
    }
    const tidy = v => +v.toFixed(1);
    // the legend goes after the drawing, and also after a text that it would cover
    const left = Math.max(w, ...texts.filter(([, top]) => top < columnHeight).map(([end]) => end));
    return {
      parts: [title, ...placedAt(column.parts, k, [0, 0], [x + left, y])],
      width: tidy(Math.max(left + columnWidth, ...texts.map(([end]) => end))),
      height: tidy(Math.max(title.y + (lines.length - 1) * line - y + 20, columnHeight)),
    };
  }

  const PART_SVG = {
    square: ({ x, y, color }) =>
      `<rect x="${x}" y="${y}" width="17" height="17" rx="5" fill="none" stroke="${color}" stroke-width="2.4"/>`,
    dashed: ({ x, y, color }) =>
      `<path d="M${x} ${y + 9}H${x + 30}" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="7 8"/>`,
    text: ({ x, y, size, color, text, bold, lines, line }) =>
      `<text x="${x}" y="${y}" font-size="${size}"${bold ? ' font-weight="700"' : ''} fill="${color}">${spans(text, lines, x, line)}</text>`,
    icon: ({ x, y, kind, color }) =>
      `<g class="legend-icon" data-kind="${kind === null ? 'lifebuoy' : kind}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${legendIconSvg(kind, x, y, 20 / 24)}</g>`,
    shape: ({ x, y, shape }, theme) =>
      `<g transform="translate(${x} ${y}) scale(.19)">${shapeParts(shape, 0, 0)
        .map(p => partSvg(p, { fill: theme.background, stroke: theme.gray }, p[3] ? 9 : 0))
        .join('')}</g>`,
    relationship: ({ x, y, color }) =>
      `<path d="M${x} ${y + 15}H${x + 30}" stroke="${color}" stroke-width="1.7" stroke-dasharray="7 6"/><path d="M${x + 42} ${y + 15}l-13 -5v10Z" fill="${color}"/>`,
    swatch: ({ x, y, color }) => `<rect x="${x}" y="${y}" width="16" height="16" rx="4" fill="${color}"/>`,
    band: ({ x, y, w, h, pad, size, color, textColor, text }) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${color}"/><text x="${x + pad}" y="${(y + h / 2 + size * 0.35).toFixed(1)}" font-size="${size}" font-weight="700" fill="${textColor}">${escapeXml(text)}</text>`,
  };

  // the legend of the images, and the size of an image with the drawing and it. The widths of the texts are the ones of
  // their fonts
  function drawnLegend(scene, model, level, bounds) {
    const theme = themeColors(scene),
      { parts, width, height } = legendAround(scene, model, level, bounds, scene.style.legend.textWidth, theme);
    return { svg: parts.map(p => PART_SVG[p.type](p, theme)).join(''), width, height };
  }

  Object.assign(Arc23, { BOLD_STRETCH, imageTitle, titleSpans, boxesOf, drawnLegend, legendAround, legendItems, legendParts, LEGEND_LIFEBUOY, legendIconSvg });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
