// Legends: the list of colors for the editor and the drawn legend of the images.
(Arc23 => {
  const { escapeXml, iconSvg, themeColors, shapeParts, partSvg } = Arc23;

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
      { parts, height } = legendParts(scene, model, level, x, y, w, scene.style.legend.textWidth, theme);
    return [parts.map(p => PART_SVG[p.type](p, theme)).join(''), height];
  }

  Object.assign(Arc23, { boxesOf, drawnLegend, legendItems, legendParts, LEGEND_LIFEBUOY, legendIconSvg });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
