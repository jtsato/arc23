// Draws a level in the Sketch style.
(Arc23 => {
  const {
    escapeXml,
    KIND_COLORS,
    MESSAGE_COLORS,
    themeColors,
    BOX_WIDTH,
    BOX_HEIGHT,
    wrap,
    pathData,
    arrowHead,
    textGaps,
    iconSvg,
    fitFontSize,
  } = Arc23;

  // with room, the technology comes even after a description of two lines
  const sketchTextLines = (n, room) => {
    const l = wrap(n.description, 25).slice(0, 2);
    if (n.tech && (room || l.length < 2)) l.push(...wrap(n.tech, 28).slice(0, room ? 2 : 1));
    return l;
  };

  // what is inside a box: icon, title and lines; the lines from apart on come a little lower
  const sketchContent = (n, color, theme, lines, apart = lines.length) => {
    const cx = n.x + BOX_WIDTH / 2;
    return `<g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconSvg(n.kind, cx - 18, n.y + 20, 1.5)}</g>
<text x="${cx}" y="${n.y + 84}" text-anchor="middle" font-size="${fitFontSize(n.title, 21, BOX_WIDTH - 26)}" font-weight="500" fill="${theme.text}">${escapeXml(n.title)}</text>
<text text-anchor="middle" font-size="14" fill="${theme.muted}">${lines.map((t, j) => `<tspan x="${cx}" y="${n.y + 107 + j * 17 + (j < apart ? 0 : GAP)}">${escapeXml(t)}</tspan>`).join('')}</text>`;
  };

  // between a description of two lines and the technology, which would read as one sentence
  const GAP = 8;

  // a level with nothing inside shows what its box shows from outside: in the middle of its frame, or in the place the
  // layout kept for it between the arrows of the outer boxes (scene.own)
  function emptySketch({ frame, own }, node, theme) {
    const lines = sketchTextLines(node, true),
      apart = node.tech && wrap(node.description, 25).length > 1 ? 2 : lines.length,
      top = 20,
      bottom = lines.length ? 111 + (lines.length - 1) * 17 + (apart < lines.length ? GAP : 0) : 90,
      [x, y] = own || [(frame[0] + frame[2] - BOX_WIDTH) / 2, (frame[1] + frame[3] - top - bottom) / 2],
      n = { ...node, x, y };
    return sketchContent(n, KIND_COLORS[n.kind][theme.tone], theme, lines, apart);
  }

  // returns the inside of the SVG; interactive = clickable boxes, for the page
  function paintSketch(scene, model, level, interactive) {
    const frame = scene.frame,
      o = [],
      theme = themeColors(scene),
      empty = frame && scene.nodes.every(n => n.ext);
    if (frame)
      o.push(
        `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" rx="34" fill="none" stroke="${KIND_COLORS[model.nodes.get(level).kind][theme.tone]}" stroke-width="1.8"/>`,
      );
    scene.edges.forEach((e, i) => {
      const h = arrowHead(e.pts),
        c = e.dash ? MESSAGE_COLORS[theme.tone] : theme.line,
        lines = e.text.map((t, j) => [
          t,
          e.labelAt[1] + 5 + (j - (e.text.length - 1) / 2) * 18,
          j >= e.text.length - e.techLines ? 12.5 : 15,
        ]);
      o.push(
        `<g class="g" data-a="${e.a}" data-b="${e.b}" data-i="${i}">${interactive ? `<path class="hit-path" d="${pathData(e.pts)}" fill="none" stroke="transparent" stroke-width="20"/>` : ''}<g fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${pathData(e.pts)}"${e.dash ? ' stroke-dasharray="7 8"' : ''}/><path d="${pathData([h[0], e.pts[e.pts.length - 1], h[1]])}"/></g>${textGaps(e.labelAt[0], lines, theme.background)}<text x="${e.labelAt[0]}" text-anchor="middle" font-size="15" fill="${e.dash ? MESSAGE_COLORS[theme.tone] : theme.label}" stroke="${theme.background}" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${lines.map(([t, y, size]) => `<tspan x="${e.labelAt[0]}" y="${y}"${size < 15 ? ` font-size="${size}"` : ''}>${escapeXml(t)}</tspan>`).join('')}</text></g>`,
      );
    });
    // the title comes after the arrows, outlined with the background, in case there is no free place for it
    if (empty) o.push(emptySketch(scene, model.nodes.get(level), theme));
    else if (frame)
      o.push(
        `<text x="${scene.titleAt}" y="${scene.titleBase + 40}" text-anchor="middle" font-size="22" font-weight="500" fill="${theme.text}" stroke="${theme.background}" stroke-width="8" stroke-linejoin="round" paint-order="stroke">${escapeXml(model.nodes.get(level).title)}</text>`,
      );
    for (const n of scene.nodes) {
      const c = KIND_COLORS[n.kind][theme.tone],
        cx = n.x + BOX_WIDTH / 2,
        boxAttrs = d => `x="${n.x + d}" y="${n.y + d}" width="${BOX_WIDTH}" height="${BOX_HEIGHT}" rx="26"`;
      o.push(`<g class="n${n.kids ? ' in' : ''}" data-id="${n.id}" ${interactive ? `tabindex="0" role="button" aria-label="${escapeXml(n.title)}"` : ''}>${n.kids ? `<rect ${boxAttrs(7)} fill="${theme.background}" stroke="${c}" stroke-opacity=".55" stroke-width="1.6"/>` : ''}
<rect class="hit" ${boxAttrs(0)} fill="${n.ext ? theme.background : theme.box}" stroke="${c}" stroke-width="2.2"/>
${sketchContent(n, c, theme, sketchTextLines(n))}
${n.kids ? `<text x="${cx}" y="${n.y + 143}" text-anchor="middle" font-size="13" fill="${c}">${interactive ? 'Open: ' : ''}${n.kids} ${n.kids > 1 ? 'parts' : 'part'}${interactive ? '' : ' inside'}</text>${interactive ? `<rect class="opener" x="${cx - 62}" y="${n.y + 124}" width="124" height="29" fill="transparent"/>` : ''}` : ''}</g>`);
    }
    return o.join('');
  }

  Object.assign(Arc23, { paintSketch, sketchTextLines });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
