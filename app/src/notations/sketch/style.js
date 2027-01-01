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
    wrapWhole,
    titleEm,
    pathData,
    arrowHead,
    textGaps,
    iconSvg,
    boxesOf,
    titleSpans,
  } = Arc23;

  // what changes from one background to the other. tone is the position in PALETTE, of notations/palette
  const themes = {
    light: {
      tone: 2,
      background: '#ffffff',
      frame: '#777777',
      box: '#fafafa',
      text: '#1b1b1f',
      muted: '#5d5d68',
      line: '#4a4a52',
      label: '#3d3d45',
    },
    dark: {
      tone: 0,
      background: '#121212',
      frame: '#777777',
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
  // the outline of a domain: as the frame of the company, and smaller. first is from its top to the first line of its name
  const DOMAIN = { margins: [26, 54, 26, 26], side: 'top', align: 'middle', size: 18, line: 22, stretch: 1.12, first: 35 };

  // the title of a box: its letters, which are always of this size, the height of a line, the most lines it takes and how
  // wide one may be, in a box of 204
  const TITLE = { size: 21, line: 24, most: 3, width: BOX_WIDTH - 16 };
  // How wide each character of the font of Sketch is, in parts of 2048 of the em, which are the units of the font. It has no
  // kerning: a line is as wide as its characters together. An accented letter up to \u017f that is not here is as wide as its
  // letter. With another font, a test of unit/notations-sketch.test.js reads the file of the font and says what changes here
  // prettier-ignore
  const FONT_WIDTHS = {
    369: '‘’‛', 465: 'ł', 487: '!¡', 510: '.·', 561: 'l', 567: ',', 574: 'iı', 612: ' \u00a0:;‚', 750: '(){}', 771: '[]',
    781: '<>‹›', 793: '•', 795: '\'', 806: '“”', 809: 'ŀ', 826: 'j', 828: '¦', 838: '°', 853: '-\u00ad', 863: '|', 869: '"',
    904: '–', 908: 'ß', 922: '1', 951: 'ľ', 965: 'tŧ', 984: '+r¬±×÷', 996: 'v', 997: 's', 1041: 'fſ', 1042: 'ð',
    1045: '=', 1048: '/a', 1052: 'c', 1065: 'quµ', 1066: 'PyÞ', 1072: 'nŋ', 1073: '?¿', 1077: 'oºø', 1079: 'ª', 1085: '*',
    1086: 'ĳ', 1087: 'g', 1095: 'pþ', 1102: 'z', 1106: 'kĸ', 1119: 'I', 1122: 'e', 1126: '\\', 1128: 'LĿŁ', 1139: '`¨´¸',
    1183: 'h«»ħ', 1190: '^', 1203: 'd', 1209: 'x', 1215: 'b', 1224: '~', 1234: 'Cđ', 1243: 'F', 1250: '023456789€',
    1251: 'K', 1253: '¤', 1272: 'ŉ', 1276: '¢', 1279: 'E', 1284: '_¯', 1287: 'R', 1291: 'B', 1300: '§', 1301: 'Y',
    1302: '¥', 1309: 'ť', 1331: 'V', 1333: '²³¹¼½¾', 1340: '&', 1362: 'J', 1383: '…', 1392: 'GTŦ', 1401: 'w', 1420: '$SZ',
    1421: '¶', 1478: 'DÐĐ', 1482: 'X', 1498: 'A', 1509: 'U', 1573: 'HĦ', 1591: 'm', 1625: '£', 1629: '©®', 1632: 'NŊ',
    1635: 'OØ', 1680: '%', 1698: 'ď', 1726: '#', 1795: 'Q', 1808: 'M—', 1837: 'œ', 1867: 'æ', 1907: '@', 2129: 'W',
    2226: 'Æ', 2307: 'Ĳ', 2445: 'Œ',
  };
  const WIDTH_OF = new Map(Object.entries(FONT_WIDTHS).flatMap(([width, letters]) => [...letters].map(c => [c, width / 2048])));
  // The characters that this font does not have come from one of the computer, and here is about how wide: these, in ems,
  // the others as emWidth counts, and all of them a little more, since that font may be a wider one
  const OTHER_WIDTHS = [
      [/[іїјІЇЈ]/, 0.32],
      [/[гзксть]/, 0.49],
      [/[дох]/, 0.59],
      [/[ийлпцъπ]/, 0.65],
      [/[мАДИЙЛНОХЦЪΔΣ✓]/, 0.77],
      [/[жфшщыюЖМП⇒™ωΩ]/, 0.87],
      [/[ШЩЫЮ←→↔№∞]/, 1.05],
    ],
    OTHER_STRETCH = 1.05;
  const letterWidth = c =>
    WIDTH_OF.get(c) ??
    (c <= '\u017f' ? WIDTH_OF.get(c.normalize('NFD')[0]) : undefined) ??
    (OTHER_WIDTHS.find(([letters]) => letters.test(c))?.[1] ?? titleEm(c, 1)) * OTHER_STRETCH;
  const titleWidth = text => TITLE.size * [...text.normalize('NFC')].reduce((w, c) => w + letterWidth(c), 0);

  // the lines of the title of a box, and whether it is cut: then the last one ends in an ellipsis, inside the width too
  function titleRows(title) {
    const lines = wrapWhole(title, TITLE.width, titleWidth);
    if (lines.length < 2) return { title: [title], cut: false };
    if (lines.length <= TITLE.most) return { title: lines, cut: false };
    const [last] = wrapWhole(lines[TITLE.most - 1], TITLE.width - titleWidth('\u2026'), titleWidth);
    return { title: [...lines.slice(0, TITLE.most - 1), ellipsis(last)], cut: true };
  }
  const ellipsis = text => text.replace(/[,;:.]+$/, '') + '\u2026';

  // Where things go in a box, from its top. By how many lines the title has: the icon, which goes up a little to leave the
  // accents of the capitals clear, the baseline of the first line, and from the last one to the text under it. And the last
  // baseline a text may have, leaving room for the line that says what is inside when the box has children
  const ICON_TOP = [20, 16, 16],
    FIRST_BASE = [84, 79, 77],
    UNDER = [23, 21, 21],
    TEXT_LINE = 17,
    LAST_BASE = { box: 146, open: 124 };

  // A box with a title of three lines, a technology and parts inside only has room for all of them with a smaller icon
  const TIGHT = { iconTop: 8, iconScale: 1, titleBase: 55 };

  // the technology in one line, and whether it is cut: then it ends in an ellipsis, inside the width too
  const TEXT_SIZE = 14,
    textWidth = text => (titleWidth(text) * TEXT_SIZE) / TITLE.size;
  function techRow(tech) {
    const lines = wrapWhole(tech, TITLE.width, textWidth);
    if (lines.length < 2) return { rows: lines, cut: false };
    const [first] = wrapWhole(lines[0], TITLE.width - textWidth('\u2026'), textWidth);
    return { rows: [ellipsis(first)], cut: true };
  }

  // Under the title, the technology in a line of its own and then up to two lines of description, of the ones that fit.
  // Where the technology or a long title takes the place of a line of it, the description says so with an ellipsis
  function textLines(description, tech, fit, isLong) {
    const all = wrap(description, 25),
      room = fit - tech.length,
      seen = all.slice(0, Math.min(2, room));
    if ((isLong || room < 2) && seen.length && seen.length < all.length) seen.push(ellipsis(seen.pop()));
    return [...tech, ...seen];
  }

  // the texts of a box: the lines of its title and the ones under it, with the baseline of the first of each, and the
  // top and the scale of its icon. hasTech says that the first line is the technology. place is a key of LAST_BASE
  function sketchTexts(n, place = 'box') {
    const { title } = titleRows(n.title),
      { rows: tech, cut: cutsTech } = techRow(n.tech),
      extra = title.length - 1,
      spots = { iconTop: ICON_TOP[extra], iconScale: 1.5, titleBase: FIRST_BASE[extra] };
    if (place === 'open' && title.length === TITLE.most && tech.length) Object.assign(spots, TIGHT);
    const base = spots.titleBase + extra * TITLE.line + UNDER[extra],
      fit = Math.max(tech.length, Math.floor((LAST_BASE[place] - base) / TEXT_LINE) + 1);
    return { ...spots, title, base, lines: textLines(n.description, tech, fit, extra > 0), hasTech: tech.length > 0, cutsTech };
  }

  // what is inside a box: icon, title and lines, with the technology in the color of the border
  const sketchContent = (n, color, theme, { iconTop, iconScale, title, titleBase, base, lines, hasTech, cutsTech }, interactive) => {
    const whole = interactive && cutsTech ? ` data-whole="${escapeXml(n.tech)}"` : '',
      cx = n.x + BOX_WIDTH / 2,
      titleLines = title.length > 1 && title,
      spans = lines.map((t, j) => `<tspan x="${cx}" y="${n.y + base + j * TEXT_LINE}"${j === 0 ? whole : ''}>${escapeXml(t)}</tspan>`),
      under = (fill, some) => `<text text-anchor="middle" font-size="${TEXT_SIZE}" fill="${fill}">${some.join('')}</text>`;
    return `<g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconSvg(n.kind, cx - 12 * iconScale, n.y + iconTop, iconScale)}</g>
<text x="${cx}" y="${n.y + titleBase}" text-anchor="middle" font-size="${TITLE.size}" font-weight="500" fill="${theme.text}">${titleSpans({ titleLines, titleAt: cx }, n.title, TITLE.line)}</text>
${hasTech ? under(color, spans.splice(0, 1)) : ''}${hasTech && !spans.length ? '' : under(theme.muted, spans)}`;
  };

  // returns the inside of the SVG; interactive is for the page only: the boxes are clickable, and its open(n) gives
  // the text that invites to open a box, in the language of the screen, which a style does not know
  function paintSketch(scene, model, level, interactive) {
    const frame = scene.frame,
      o = [],
      theme = themeColors(scene);
    // neutral and dashed, so that it is not taken for one more box
    if (frame)
      o.push(
        `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" rx="34" fill="none" stroke="${theme.frame}" stroke-width="1.8" stroke-dasharray="12 7"/>`,
      );
    for (const { name, lines, rect: [l, t, r, b], at, base } of scene.domains ?? [])
      o.push(
        `<g class="domain" data-domain="${escapeXml(name)}"><rect x="${l}" y="${t}" width="${r - l}" height="${b - t}" rx="26" fill="none" stroke="${theme.frame}" stroke-width="1.5" stroke-dasharray="4 6" stroke-linecap="round"/><text x="${at}" y="${base}" text-anchor="middle" font-size="${DOMAIN.size}" font-weight="500" fill="${theme.label}">${titleSpans({ titleLines: lines.length > 1 && lines, titleAt: at }, name, DOMAIN.line)}</text></g>`,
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
    if (frame && scene.titleAt !== null)
      o.push(
        `<text x="${scene.titleAt}" y="${scene.titleBase + 40}" text-anchor="middle" font-size="${FRAME_TITLE.size}" font-weight="500" fill="${theme.text}" stroke="${theme.background}" stroke-width="8" stroke-linejoin="round" paint-order="stroke">${titleSpans(scene, frameOwner(model, level).title, FRAME_TITLE.line)}</text>`,
      );
    for (const n of scene.nodes) {
      const c = KIND_COLORS[n.kind][theme.tone],
        cx = n.x + BOX_WIDTH / 2,
        boxAttrs = d => `x="${n.x + d}" y="${n.y + d}" width="${BOX_WIDTH}" height="${BOX_HEIGHT}" rx="26"`;
      o.push(`<g class="n${n.kids ? ' in' : ''}" data-id="${n.id}" ${interactive ? `tabindex="0" role="button" aria-label="${escapeXml(n.title)}"` : ''}>${n.kids ? `<rect ${boxAttrs(7)} fill="${theme.background}" stroke="${c}" stroke-opacity=".55" stroke-width="1.6"/>` : ''}
<rect class="hit" ${boxAttrs(0)} fill="${n.ext ? theme.background : theme.box}" stroke="${c}" stroke-width="2.2"/>
${sketchContent(n, c, theme, sketchTexts(n, n.kids ? 'open' : 'box'), interactive)}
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

  // The same symbol for a role at every level. The lifebuoy (null) belongs only to the legend.
  const ROLE_ICON = {
    people: 'person', system: 'system', entry: 'gateway', compute: 'service', data: 'database',
    messaging: 'queue', component: 'component', external: 'external', support: null,
  };

  // the colors shown in the level, by role
  function sketchItems(scene, model, tone) {
    const present = new Set(boxesOf(scene).map(n => KIND_ROLES[n.kind])),
      items = Object.keys(ROLE_NAMES)
        .filter(p => present.has(p))
        .map(p => ({ name: ROLE_NAMES[p], key: 'role.' + p, color: ROLE_COLORS[p][tone], icons: [ROLE_ICON[p]] }));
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
      // the letters as wide as FONT_WIDTHS says, and not rounded for the size on the screen: see canvas.css
      css: FONT_CSS + 'text{text-rendering:geometricPrecision}',
      minWidth: 0,
      title: (model, level) => (level ? model.nodes.get(level).title : model.title || 'Overview'),
    },
    box: {
      inset: () => [0, 0],
      sideDrop: () => 0,
      behind: 6,
      cutsTitle: title => titleRows(title).cut,
      cutsTech: tech => techRow(tech).cut,
    },
    frame: {
      preferOuterAlignment: true,
      margins: [36, TITLE_BAND, 36, 36],
      emptyMargins: [36, 60, 36, 36],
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
    domain: DOMAIN,
    arrows: { straight: false, writesAsync: false, text: { size: 15, techSize: 12.5, seen: 1, slack: 0, widthOf: text => titleWidth(text) / TITLE.size } },
    paint: paintSketch,
    paints: sketchPaints,
    legend: { look: 'icons', items: sketchItems, parts: sketchParts, textWidth: t => t.length * 8.6 },
  });

  Object.assign(Arc23, { sketchTexts, titleWidth });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
