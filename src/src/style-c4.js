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
    fitFontSize,
    shapeOf,
    shapeParts,
    TEXT_AREA,
    c4Type,
    classicPaints,
  } = Arc23;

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

  function paintC4(scene, model, level, interactive) {
    const frame = scene.frame,
      o = [],
      colorOf = c4Paints(model, scene),
      theme = themeColors(scene),
      lineColor = theme.line;
    if (frame) {
      const n = model.nodes.get(level),
        c = colorOf(level).frame;
      o.push(
        `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" rx="14" fill="none" stroke="${c}" stroke-width="2"/><text x="${scene.titleAt}" y="${frame[3] - 30}" font-size="18" font-weight="700" fill="${c}">${escapeXml(n.title)}</text><text x="${scene.titleAt}" y="${frame[3] - 13}" font-size="12" fill="${c}">[${c4Type(model, n)}${n.tech ? ': ' + escapeXml(n.tech) : ''}]</text>`,
      );
    }
    for (const [i, e] of scene.edges.entries()) {
      const p = e.pts,
        z = p[p.length - 1],
        q = p[Math.max(0, p.length - 3)],
        t = Math.atan2(z[1] - q[1], z[0] - q[0]),
        d = [0.36, -0.36].map(a => [z[0] - 16 * Math.cos(t + a), z[1] - 16 * Math.sin(t + a)]),
        k = e.text.length;
      o.push(
        `<g class="g" data-a="${e.a}" data-b="${e.b}" data-i="${i}">${interactive ? `<path class="hit-path" d="${pathData(e.pts)}" fill="none" stroke="transparent" stroke-width="20"/>` : ''}<path d="${pathData(p)}" fill="none" stroke="${lineColor}" stroke-width="1.7" stroke-dasharray="7 6"/><path d="${pathData([z, ...d])}Z" fill="${lineColor}"/><text text-anchor="middle" fill="${theme.label}" stroke="${theme.background}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${e.text.map((x, j) => `<tspan x="${e.labelAt[0]}" y="${e.labelAt[1] + 4.5 + (j - (k - 1) / 2) * 16}" font-size="${j >= k - e.techLines ? 11.5 : 13.5}">${escapeXml(x)}</tspan>`).join('')}</text></g>`,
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
          .join('')}${c4TextLines(model, n, ab)
          .map(
            ([t, y, z, g]) =>
              `<text x="${cx}" y="${y.toFixed(1)}" text-anchor="middle" font-size="${z.toFixed(1)}"${g ? ' font-weight="700"' : ''} fill="${c.text}">${escapeXml(t)}</text>${ab && t === ab ? `<rect class="opener" x="${cx - 62}" y="${y - 18}" width="124" height="27" fill="transparent"/>` : ''}`,
          )
          .join('')}</g>`,
      );
    }
    return o.join('');
  }

  Object.assign(Arc23, { partSvg, ownerColors, paintC4, c4Paints, c4TextLines });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
