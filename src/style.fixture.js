// A style that does not exist, as whoever adds one would write it. It takes nothing from the others. The tests put it in a
// copy of the tool, here and in the folder of the browser tests: the tool never loads it.
(Arc23 => {
  const { escapeXml, wrap, pathData, arrowHead, textGaps, themeColors, boxesOf, BOX_WIDTH, BOX_HEIGHT } = Arc23,
    INK = { service: '#0a5c8a', other: '#7a3e00' },
    inkOf = kind => INK[kind] ?? INK.other,
    items = scene =>
      [...new Set(boxesOf(scene).map(n => (INK[n.kind] ? 'service' : 'other')))].map(k => ({ name: `Plan ${k}`, color: INK[k] }));
  (Arc23.STYLE_LIST ??= []).push({
    id: 'blueprint',
    place: 1.5,
    name: { en: 'Blueprint', pt: 'Planta' },
    icon: 'grid',
    themes: {
      light: { tone: 2, background: '#fdfdf5', line: '#333344', label: '#222233' },
      dark: { tone: 0, background: '#101820', line: '#ccccdd', label: '#eeeeff' },
    },
    image: { font: 'monospace', css: '', minWidth: 300, title: (model, level) => `Plan of ${level || 'everything'}` },
    box: { inset: () => [0, 0], sideDrop: () => 0, behind: 0 },
    frame: {
      margins: [40, 90, 40, 40],
      emptyMargins: [40, 60, 40, 40],
      title: { side: 'top', align: 'left', offset: 10, clear: [10, 40], middle: 25, halfHeight: 15, width: (model, n) => n.title.length * 14 },
    },
    arrows: { straight: true, writesAsync: false, text: { size: 14, techSize: 12, seen: 1, slack: 0 } },
    paints: (model, scene) => id => {
      const ink = inkOf(model.nodes.get(id).kind);
      return { fill: themeColors(scene).background, stroke: ink, text: ink, frame: ink };
    },
    paint(scene, model, level) {
      const { frame } = scene,
        { background, line, label } = themeColors(scene),
        text = (x, y, s, more = '') => `<text x="${x}" y="${y}" font-size="14" fill="${label}" ${more}>${escapeXml(s)}</text>`;
      return [
        frame && `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" fill="none" stroke="${line}"/>`,
        frame && text(scene.titleAt, scene.titleBase + 30, model.nodes.get(level).title),
        ...scene.edges.map((e, i) => {
          const [a, b] = arrowHead(e.pts),
            lines = e.text.map((t, j) => [t, e.labelAt[1] + 5 + j * 16, 14]);
          return `<g class="g" data-a="${e.a}" data-b="${e.b}" data-i="${i}"><path d="${pathData(e.pts)}${pathData([a, e.pts.at(-1), b])}" fill="none" stroke="${line}"/>${textGaps(e.labelAt[0], lines, background)}${lines.map(([t, y]) => text(e.labelAt[0], y, t, 'text-anchor="middle"')).join('')}</g>`;
        }),
        ...scene.nodes.map(
          n =>
            `<g class="n" data-id="${n.id}" tabindex="0" role="button" aria-label="${escapeXml(n.title)}"><rect class="hit" x="${n.x}" y="${n.y}" width="${BOX_WIDTH}" height="${BOX_HEIGHT}" fill="${background}" stroke="${inkOf(n.kind)}"/>${[n.title, ...wrap(n.description, 25)].map((t, i) => text(n.x + 12, n.y + 30 + i * 18, t)).join('')}</g>`,
        ),
      ].filter(Boolean).join('');
    },
    legend: {
      look: 'swatches',
      items,
      parts: (scene, model, level, x, y, w, textWidth, theme) => ({
        height: 40,
        parts: items(scene).flatMap(({ name, color }, i) => [
          { type: 'swatch', x: x + 20 + i * 140, y: y + 10, color, name },
          { type: 'text', x: x + 44 + i * 140, y: y + 23, size: 13, color: theme.label, text: name },
        ]),
      }),
      textWidth: t => t.length * 8,
    },
  });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
