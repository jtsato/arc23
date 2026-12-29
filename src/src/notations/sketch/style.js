// The Sketch style: hand-drawn boxes with an icon, in the color of their role, and curved arrows.
(Arc23 => {
  const {
    escapeXml,
    FONT_CSS,
    KIND_ROLES,
    KIND_COLORS,
    ROLE_COLORS,
    ROLE_NAMES,
    MESSAGE_COLORS,
    themeColors,
    frameOwner,
    BOX_WIDTH,
    BOX_HEIGHT,
    wrap,
    pathData,
    arrowHead,
    textGaps,
    ICONS,
    iconSvg,
    fitFontSize,
    boxesOf,
    titleSpans,
  } = Arc23;

  // what changes from one background to the other. tone is the position in PALETTE, of notations/palette
  const themes = {
    light: {
      tone: 2,
      background: '#ffffff',
      frame: '#000000',
      box: '#fafafa',
      text: '#1b1b1f',
      muted: '#5d5d68',
      line: '#4a4a52',
      label: '#3d3d45',
    },
    dark: {
      tone: 0,
      background: '#121212',
      frame: '#ffffff',
      box: '#17171a',
      text: '#f2f2f2',
      muted: '#a3a3a8',
      line: '#dcdcdc',
      label: '#cfcfd4',
    },
  };

  // the height of the band of the title of the frame, a multiple of 8
  const TITLE_BAND = 80;
  // the letters of that title, and the height of a line of it
  const FRAME_TITLE = { size: 22, line: 28, stretch: 1.12 };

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

  // returns the inside of the SVG; interactive is for the page only: the boxes are clickable, and its open(n) gives
  // the text that invites to open a box, in the language of the screen, which a style does not know
  function paintSketch(scene, model, level, interactive) {
    const frame = scene.frame,
      o = [],
      theme = themeColors(scene),
      empty = frame && scene.nodes.every(n => n.ext);
    // neutral and dashed, so that it is not taken for one more box
    if (frame)
      o.push(
        `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" rx="34" fill="none" stroke="${theme.frame}" stroke-width="1.8" stroke-dasharray="16 8"/>`,
      );
    scene.edges.forEach((e, i) => {
      const h = arrowHead(e.pts),
        c = e.dash ? MESSAGE_COLORS[theme.tone] : theme.line,
        lines = e.text.map((t, j) => [
          t,
          e.labelAt[1] + 5 + (j - (e.text.length - 1) / 2) * 18 + e.shift[j],
          e.isTech[j] ? 12.5 : 15,
        ]);
      o.push(
        `<g class="g" data-a="${e.a}" data-b="${e.b}" data-i="${i}">${interactive ? `<path class="hit-path" d="${pathData(e.pts)}" fill="none" stroke="transparent" stroke-width="20"/>` : ''}<g fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${pathData(e.pts)}"${e.dash ? ' stroke-dasharray="7 8"' : ''}/><path d="${pathData([h[0], e.pts[e.pts.length - 1], h[1]])}"/></g>${textGaps(e.labelAt[0], lines, theme.background)}<text x="${e.labelAt[0]}" text-anchor="middle" font-size="15" fill="${e.dash ? MESSAGE_COLORS[theme.tone] : theme.label}" stroke="${theme.background}" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${lines.map(([t, y, size]) => `<tspan x="${e.labelAt[0]}" y="${y}"${size < 15 ? ` font-size="${size}"` : ''}>${escapeXml(t)}</tspan>`).join('')}</text></g>`,
      );
    });
    // the title comes after the arrows, outlined with the background, in case there is no free place for it
    if (empty) o.push(emptySketch(scene, model.nodes.get(level), theme));
    else if (frame && scene.titleAt !== null)
      o.push(
        `<text x="${scene.titleAt}" y="${scene.titleBase + 40}" text-anchor="middle" font-size="${FRAME_TITLE.size}" font-weight="500" fill="${theme.text}" stroke="${theme.background}" stroke-width="8" stroke-linejoin="round" paint-order="stroke">${titleSpans(scene, frameOwner(model, level).title, FRAME_TITLE.line)}</text>`,
      );
    for (const n of scene.nodes) {
      const c = KIND_COLORS[n.kind][theme.tone],
        cx = n.x + BOX_WIDTH / 2,
        boxAttrs = d => `x="${n.x + d}" y="${n.y + d}" width="${BOX_WIDTH}" height="${BOX_HEIGHT}" rx="26"`;
      o.push(`<g class="n${n.kids ? ' in' : ''}" data-id="${n.id}" ${interactive ? `tabindex="0" role="button" aria-label="${escapeXml(n.title)}"` : ''}>${n.kids ? `<rect ${boxAttrs(7)} fill="${theme.background}" stroke="${c}" stroke-opacity=".55" stroke-width="1.6"/>` : ''}
<rect class="hit" ${boxAttrs(0)} fill="${n.ext ? theme.background : theme.box}" stroke="${c}" stroke-width="2.2"/>
${sketchContent(n, c, theme, sketchTextLines(n))}
${n.kids ? `<text x="${cx}" y="${n.y + 143}" text-anchor="middle" font-size="13" fill="${c}">${interactive ? escapeXml(interactive.open(n.kids)) : `${n.kids} ${n.kids > 1 ? 'parts' : 'part'} inside`}</text>${interactive ? `<rect class="opener" x="${cx - 62}" y="${n.y + 124}" width="124" height="29" fill="transparent"/>` : ''}` : ''}</g>`);
    }
    return o.join('');
  }

  // the colors of a box, by role, for a copy with no translation of its own
  const sketchPaints = (model, scene) => id => {
    const theme = themeColors(scene),
      color = KIND_COLORS[model.nodes.get(id).kind][theme.tone];
    return { fill: theme.box, stroke: color, text: theme.text, frame: theme.frame };
  };

  // the order in which the types lend their icon to their role: these before the others, which follow the order of the lists
  const FIRST = ['person', 'staff', 'web', 'mobile', 'gateway', 'system', 'service', 'function', 'worker'],
    CATALOG = [...new Set([...FIRST, ...Object.keys(KIND_ROLES)])];

  // Follow the catalog order rather than the model order. Support represents a mix with a lifebuoy.
  function roleKinds(scene, role) {
    const present = new Set(boxesOf(scene).map(n => n.kind)),
      kinds = CATALOG.filter(k => KIND_ROLES[k] === role && present.has(k));
    if (role === 'support' && new Set(kinds.map(k => ICONS[k])).size > 1) return [null];
    return kinds.slice(0, 1);
  }

  // the colors shown in the level, by role
  function sketchItems(scene, model, tone) {
    const present = new Set(boxesOf(scene).map(n => KIND_ROLES[n.kind])),
      items = Object.keys(ROLE_NAMES)
        .filter(p => present.has(p))
        .map(p => ({ name: ROLE_NAMES[p], key: 'role.' + p, color: ROLE_COLORS[p][tone], icons: roleKinds(scene, p) }));
    // the sample of the dashed line, in the color it has in the drawing
    if (scene.edges.some(e => e.dash))
      items.push({ name: 'Asynchronous', key: 'legend.async', color: MESSAGE_COLORS[tone], dashed: true });
    return items;
  }

  function sketchParts(scene, model, level, x, y, w, textWidth, theme) {
    let a = x + 22,
      b = y + 6;
    const parts = [];
    for (const { name, color, icons = [], dashed } of sketchItems(scene, model, theme.tone)) {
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

  (Arc23.STYLE_LIST ??= []).push({
    id: 'sketch',
    place: 1,
    isDefault: true,
    name: { en: 'Sketch', pt: 'Esboço' },
    icon: 'pencil',
    byRole: true,
    themes,
    image: {
      font: "'Comic Relief','Comic Sans MS',sans-serif",
      css: FONT_CSS,
      minWidth: 0,
      title: (model, level) => (level ? model.nodes.get(level).title : model.title || 'Overview'),
    },
    box: { inset: () => [0, 0], sideDrop: () => 0, behind: 6 },
    frame: {
      margins: [24, TITLE_BAND, 30, 36],
      emptyMargins: [24, 60, 30, 36],
      title: {
        side: 'top',
        align: 'middle',
        offset: TITLE_BAND / 2 - 32,
        clear: [14, 50],
        middle: 33,
        halfHeight: 16,
        ...FRAME_TITLE,
        width: (model, n) => n.title.length * 12 + 12,
      },
    },
    arrows: { straight: false, writesAsync: false, text: { size: 15, techSize: 12.5, seen: 1, slack: 0 } },
    paint: paintSketch,
    paints: sketchPaints,
    legend: { look: 'icons', items: sketchItems, parts: sketchParts, textWidth: t => t.length * 8.6 },
  });

  Object.assign(Arc23, { sketchTextLines });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
