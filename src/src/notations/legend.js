// Legends: the list of colors for the editor and the drawn legend of the images.
(Arc23 => {
  const {
    escapeXml,
    KIND_ROLES,
    ROLE_COLORS,
    MESSAGE_COLORS,
    ICONS,
    iconSvg,
    themeColors,
    ROLE_NAMES,
    SHAPE_NAMES,
    shapeOf,
    shapeParts,
    partSvg,
    ownerColors,
    c4Type,
    c4Title,
    classicLegend,
  } = Arc23;

  // the boxes that the legend speaks of: the ones of the scene and the one of a level with nothing inside
  const boxesOf = scene => (scene.levelBox ? [scene.levelBox, ...scene.nodes] : scene.nodes);

  // This symbol belongs only to the legend, not to the catalog of kinds.
  const LEGEND_LIFEBUOY = [
    ['C', 12, 12, 10, 10], ['C', 12, 12, 5, 5],
    ['L', [[4.9, 4.9], [8.5, 8.5]]], ['L', [[15.5, 15.5], [19.1, 19.1]]],
    ['L', [[19.1, 4.9], [15.5, 8.5]]], ['L', [[8.5, 15.5], [4.9, 19.1]]],
  ];

  // the order in which the types lend their icon to their role: these before the others, which follow the order of the lists
  const FIRST = ['person', 'web', 'mobile', 'gateway', 'system', 'service', 'function', 'worker'],
    CATALOG = [...new Set([...FIRST, ...Object.keys(KIND_ROLES)])];

  // Follow the catalog order rather than the model order. Support represents a mix with a lifebuoy.
  function roleKinds(scene, role) {
    const present = new Set(boxesOf(scene).map(n => n.kind)),
      kinds = CATALOG.filter(k => KIND_ROLES[k] === role && present.has(k));
    if (role === 'support' && new Set(kinds.map(k => ICONS[k])).size > 1) return [null];
    return kinds.slice(0, 1);
  }

  const legendIconSvg = (kind, x, y, scale) => iconSvg(kind === null ? LEGEND_LIFEBUOY : kind, x, y, scale);

  // colors shown in the level: by role in Sketch, by owner in C4
  function legendItems(scene, model, tone = themeColors(scene).tone) {
    if (scene.variant === 'c4-classic') return classicLegend({ ...scene, nodes: boxesOf(scene) }, model);
    if (scene.style === 'c4') {
      const c = ownerColors(model, tone),
        m = new Map();
      for (const n of boxesOf(scene)) {
        const t = model.nodes.get(n.id.split('.')[0]);
        m.set(t.kind === 'person' ? 'People' : t.title, c(n.id));
      }
      return [...m].map(([name, colorOf]) => ({ name, color: colorOf }));
    }
    const present = new Set(boxesOf(scene).map(n => KIND_ROLES[n.kind]));
    const items = Object.keys(ROLE_NAMES)
        .filter(p => present.has(p))
        .map(p => ({ name: ROLE_NAMES[p], color: ROLE_COLORS[p][tone], icons: roleKinds(scene, p) }));
    // the sample of the dashed line, in the color it has in the drawing
    if (scene.edges.some(e => e.dash)) items.push({ name: 'Asynchronous', color: MESSAGE_COLORS[tone], dashed: true });
    return items;
  }

  // The legend as parts at their places, from which the images and both copies draw it. It starts at (x, y), below the
  // drawing, and breaks into rows within w. textWidth(text, size) says how wide a text is where it is drawn, and theme
  // the colors, by default the ones of the scene. Gives { parts, height }
  function sketchParts(scene, model, x, y, w, textWidth, theme) {
    let a = x + 22,
      b = y + 6;
    const parts = [];
    for (const { name, color, icons = [], dashed } of legendItems(scene, model, theme.tone)) {
      // One 20px icon before the name, or the unchanged asynchronous line sample.
      const start = dashed ? 38 : 27,
        end = start + textWidth(name, 15),
        l = end + 19;
      if (a + l > x + w - 8 && a > x + 22) {
        a = x + 22;
        b += 28;
      }
      parts.push(
        dashed ? { type: 'dashed', x: a, y: b, color } : { type: 'icon', kind: icons[0], x: a, y: b - 1, color },
        { type: 'text', x: a + start, y: b + 14, size: 15, color: theme.label, text: name },
      );
      a += l;
    }
    return { parts, height: b + 36 - y };
  }

  // in C4: the title, the shapes in use and the sample of an arrow, and below them the colors
  function c4Parts(scene, model, level, x, y, w, textWidth, theme) {
    const parts = [{ type: 'text', x: x + 20, y: y + 24, size: 19, color: theme.label, text: c4Title(model, level), bold: true }],
      fs = [...new Set(boxesOf(scene).map(n => shapeOf(n.kind)))],
      ns = [...new Map(fs.map(k => [SHAPE_NAMES[k], k])).entries()];
    let a = x + 20,
      b = y + 42;
    const add = (l, g) => {
        if (a + l > x + w - 10 && a > x + 20) {
          a = x + 20;
          b += 42;
        }
        parts.push(...g(a, b));
        a += l;
      },
      name = (a, b, text) => ({ type: 'text', x: a, y: b + 20, size: 13, color: theme.label, text });
    const onlySystems = boxesOf(scene).every(
      n => shapeOf(n.kind) !== 'box' || ['Software System', 'External System'].includes(c4Type(model, n)),
    );
    for (const [t0, k] of ns) {
      const t = k === 'box' ? (onlySystems ? 'Software system' : 'System or service') : t0;
      add(60 + textWidth(t, 13), (a, b) => [{ type: 'shape', shape: k, x: a, y: b }, name(a + 47, b, t)]);
    }
    add(Math.max(150, 61 + textWidth('Relationship', 13)), (a, b) => [
      { type: 'relationship', x: a, y: b, color: theme.line },
      name(a + 50, b, 'Relationship'),
    ]);
    a = x + 20;
    b += 38;
    for (const item of legendItems(scene, model, theme.tone))
      add(44 + textWidth(item.name, 13), (a, b) => [
        { type: 'swatch', x: a + 1, y: b + 7, color: item.color, name: item.name },
        name(a + 25, b, item.name),
      ]);
    return { parts, height: b + 44 - y };
  }

  // C4 Classic legend: the drawing title, the title of the legend, and the five types as stacked bands with their names
  // inside. The size of the letters, bold, is large enough for the minimum contrast of 3 with the white on the container
  // blue and on the gray. The images and copies stay in English.
  const CLASSIC_BAND = { size: 19, height: 28, gap: 2, padX: 10 };

  function classicParts(scene, model, level, x, y, w, textWidth, theme) {
    const items = legendItems(scene, model, theme.tone),
      title = (text, top) => ({
        type: 'text',
        x: x + 20,
        y: y + top,
        size: 19,
        color: theme.label,
        text,
        bold: true,
      }),
      parts = [title(c4Title(model, level), 24), title('Legend', 52)],
      width = Math.max(...items.map(i => textWidth(i.name, CLASSIC_BAND.size))) + 2 * CLASSIC_BAND.padX;
    let top = y + 70;
    for (const item of items) {
      parts.push({
        type: 'band',
        name: item.name,
        x: x + 20,
        y: top,
        w: width,
        h: CLASSIC_BAND.height,
        pad: CLASSIC_BAND.padX,
        size: CLASSIC_BAND.size,
        color: item.color,
        textColor: item.text,
        text: item.name,
      });
      top += CLASSIC_BAND.height + CLASSIC_BAND.gap;
    }
    return { parts, height: top - CLASSIC_BAND.gap + 14 - y };
  }

  const legendParts = (scene, model, level, x, y, w, textWidth, theme = themeColors(scene)) =>
    scene.variant === 'c4-classic'
      ? classicParts(scene, model, level, x, y, w, textWidth, theme)
      : scene.style === 'c4'
        ? c4Parts(scene, model, level, x, y, w, textWidth, theme)
        : sketchParts(scene, model, x, y, w, textWidth, theme);

  const PART_SVG = {
    square: ({ x, y, color }) =>
      `<rect x="${x}" y="${y}" width="17" height="17" rx="5" fill="none" stroke="${color}" stroke-width="2.4"/>`,
    dashed: ({ x, y, color }) =>
      `<path d="M${x} ${y + 9}H${x + 30}" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="7 8"/>`,
    text: ({ x, y, size, color, text, bold }) =>
      `<text x="${x}" y="${y}" font-size="${size}"${bold ? ' font-weight="700"' : ''} fill="${color}">${escapeXml(text)}</text>`,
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

  // the legend of the images; returns [svg, height]. The widths of the texts are the ones of their fonts
  function drawnLegend(scene, model, level, x, y, w) {
    const theme = themeColors(scene),
      perLetter = scene.style === 'c4' ? 7.4 : 8.6,
      widthOf =
        scene.variant === 'c4-classic'
          ? (t, size) => t.length * size * 0.66
          : t => t.length * perLetter,
      { parts, height } = legendParts(scene, model, level, x, y, w, widthOf, theme);
    return [parts.map(p => PART_SVG[p.type](p, theme)).join(''), height];
  }

  const sketchLegend = (scene, model, x, y, w) => drawnLegend(scene, model, '', x, y, w),
    c4Legend = drawnLegend;

  Object.assign(Arc23, { sketchLegend, c4Legend, legendItems, legendParts, LEGEND_LIFEBUOY, legendIconSvg });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
