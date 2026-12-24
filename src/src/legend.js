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

  // the kinds of a role that are in the drawing, one for each different icon, at most three. They follow the list of
  // kinds, not the model, so that the same boxes always give the same legend
  function roleKinds(scene, role) {
    const present = new Set(scene.nodes.map(n => n.kind)),
      icons = new Map();
    for (const k of Object.keys(KIND_ROLES))
      if (KIND_ROLES[k] === role && present.has(k) && !icons.has(ICONS[k])) icons.set(ICONS[k], k);
    return [...icons.values()].slice(0, 3);
  }

  // colors shown in the level: by role in Sketch, by owner in C4
  function legendItems(scene, model) {
    if (scene.variant === 'c4-classic') return classicLegend(scene, model);
    if (scene.style === 'c4') {
      const c = ownerColors(model, themeColors(scene).tone),
        m = new Map();
      for (const n of scene.nodes) {
        const t = model.nodes.get(n.id.split('.')[0]);
        m.set(t.kind === 'person' ? 'People' : t.title, c(n.id));
      }
      return [...m].map(([name, colorOf]) => ({ name, color: colorOf }));
    }
    const present = new Set(scene.nodes.map(n => KIND_ROLES[n.kind]));
    const { tone } = themeColors(scene),
      items = Object.keys(ROLE_NAMES)
        .filter(p => present.has(p))
        .map(p => ({ name: ROLE_NAMES[p], color: ROLE_COLORS[p][tone], icons: roleKinds(scene, p) }));
    // the sample of the dashed line, in the color it has in the drawing
    if (scene.edges.some(e => e.dash)) items.push({ name: 'Asynchronous', color: MESSAGE_COLORS[tone], dashed: true });
    return items;
  }

  function sketchLegend(scene, model, x, y, w) {
    let a = x + 22,
      b = y + 6;
    const o = [];
    for (const { name, color: colorOf, icons = [], dashed } of legendItems(scene, model)) {
      // the sample: a square of the color, or a piece of the dashed line
      const start = dashed ? 38 : 25,
        end = start + name.length * 8.6,
        l = end + 19 + icons.length * 21;
      if (a + l > x + w - 8 && a > x + 22) {
        a = x + 22;
        b += 28;
      }
      o.push(
        dashed
          ? `<path d="M${a} ${b + 9}H${a + 30}" stroke="${colorOf}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="7 8"/>`
          : `<rect x="${a}" y="${b}" width="17" height="17" rx="5" fill="none" stroke="${colorOf}" stroke-width="2.4"/>`,
        `<text x="${a + start}" y="${b + 14}" font-size="15" fill="${themeColors(scene).label}">${escapeXml(name)}</text>`,
        ...icons.map(
          (k, i) =>
            `<g class="legend-icon" data-kind="${k}" fill="none" stroke="${colorOf}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${iconSvg(k, a + end + 4 + i * 21, b - 0.5, 0.75)}</g>`,
        ),
      );
      a += l;
    }
    return [o.join(''), b + 36 - y];
  }

  // title and legend of the shapes in use, below the image; returns [svg, height]
  function c4Legend(scene, model, level, x, y, w) {
    const theme = themeColors(scene),
      o = [
        `<text x="${x + 20}" y="${y + 24}" font-size="19" font-weight="700" fill="${theme.label}">${escapeXml(c4Title(model, level))}</text>`,
      ],
      fs = [...new Set(scene.nodes.map(n => shapeOf(n.kind)))],
      ns = [...new Map(fs.map(k => [SHAPE_NAMES[k], k])).entries()];
    let a = x + 20,
      b = y + 42;
    const add = (l, g) => {
      if (a + l > x + w - 10 && a > x + 20) {
        a = x + 20;
        b += 42;
      }
      o.push(g(a, b));
      a += l;
    };
    const onlySystems = scene.nodes.every(
      n => shapeOf(n.kind) !== 'box' || ['Software System', 'External System'].includes(c4Type(model, n)),
    );
    for (const [t0, k] of ns) {
      const t = k === 'box' ? (onlySystems ? 'Software system' : 'System or service') : t0;
      add(
        60 + t.length * 7.4,
        (a, b) =>
          `<g transform="translate(${a} ${b}) scale(.19)">${shapeParts(k, 0, 0)
            .map(p => partSvg(p, { fill: theme.background, stroke: theme.gray }, p[3] ? 9 : 0))
            .join('')}</g><text x="${a + 47}" y="${b + 20}" font-size="13" fill="${theme.label}">${t}</text>`,
      );
    }
    add(
      150,
      (a, b) =>
        `<path d="M${a} ${b + 15}H${a + 30}" stroke="${theme.line}" stroke-width="1.7" stroke-dasharray="7 6"/><path d="M${a + 42} ${b + 15}l-13 -5v10Z" fill="${theme.line}"/><text x="${a + 50}" y="${b + 20}" font-size="13" fill="${theme.label}">Relationship</text>`,
    );
    a = x + 20;
    b += 38;
    for (const { name, color: colorOf } of legendItems(scene, model))
      add(
        44 + name.length * 7.4,
        (a, b) =>
          `<rect x="${a + 1}" y="${b + 7}" width="16" height="16" rx="4" fill="${colorOf}"/><text x="${a + 25}" y="${b + 20}" font-size="13" fill="${theme.label}">${escapeXml(name)}</text>`,
      );
    return [o.join(''), b + 44 - y];
  }

  Object.assign(Arc23, { sketchLegend, c4Legend, legendItems });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
