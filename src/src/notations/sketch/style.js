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
    ICONS,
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
  // baseline that a text may have: in a box, over the line that says what is inside, and in the frame of an empty level
  const ICON_TOP = [20, 16, 16],
    FIRST_BASE = [84, 79, 77],
    UNDER = [23, 21, 21],
    TEXT_LINE = 17,
    LAST_BASE = { box: 146, open: 124, alone: 166 };

  // Under the title, a description of up to two lines and then the technology. alone is for an empty level, which has room
  // for the technology even after the two lines. most is how many lines a long title leaves: there, a text that does not
  // fit says so with an ellipsis
  function textLines({ description, tech }, alone, most = Infinity) {
    const some = (text, width, count) => {
        const all = wrap(text, width),
          seen = all.slice(0, count);
        if (most < Infinity && seen.length && seen.length < all.length) seen.push(ellipsis(seen.pop()));
        return seen;
      },
      lines = some(description, 25, Math.min(2, most));
    if (tech && (alone || lines.length < 2)) lines.push(...some(tech, 28, Math.min(alone ? 2 : 1, most - lines.length)));
    return lines;
  }

  // the texts of a box: the lines of its title and the ones under it, with the baseline of the first of each, and the
  // top of its icon. place is a key of LAST_BASE
  function sketchTexts(n, place = 'box') {
    const { title } = titleRows(n.title),
      extra = title.length - 1,
      titleBase = FIRST_BASE[extra],
      base = titleBase + extra * TITLE.line + UNDER[extra],
      most = extra ? Math.max(0, Math.floor((LAST_BASE[place] - base) / TEXT_LINE) + 1) : undefined;
    return { iconTop: ICON_TOP[extra], title, titleBase, base, lines: textLines(n, place === 'alone', most) };
  }

  // what is inside a box: icon, title and lines; the lines from apart on come a little lower
  const sketchContent = (n, color, theme, { iconTop, title, titleBase, base, lines }, apart = lines.length) => {
    const cx = n.x + BOX_WIDTH / 2,
      titleLines = title.length > 1 && title;
    return `<g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconSvg(n.kind, cx - 18, n.y + iconTop, 1.5)}</g>
<text x="${cx}" y="${n.y + titleBase}" text-anchor="middle" font-size="${TITLE.size}" font-weight="500" fill="${theme.text}">${titleSpans({ titleLines, titleAt: cx }, n.title, TITLE.line)}</text>
<text text-anchor="middle" font-size="14" fill="${theme.muted}">${lines.map((t, j) => `<tspan x="${cx}" y="${n.y + base + j * TEXT_LINE + (j < apart ? 0 : GAP)}">${escapeXml(t)}</tspan>`).join('')}</text>`;
  };

  // between a description of two lines and the technology, which would read as one sentence
  const GAP = 8;

  // a level with nothing inside shows what its box shows from outside: in the middle of its frame, or in the place the
  // layout kept for it between the arrows of the outer boxes (scene.own)
  function emptySketch({ frame, own }, node, theme) {
    const texts = sketchTexts(node, 'alone'),
      { lines } = texts,
      apart = node.tech && wrap(node.description, 25).length > 1 ? 2 : lines.length,
      top = texts.iconTop,
      bottom = lines.length
        ? texts.base + 4 + (lines.length - 1) * TEXT_LINE + (apart < lines.length ? GAP : 0)
        : texts.titleBase + (texts.title.length - 1) * TITLE.line + 6,
      [x, y] = own || [(frame[0] + frame[2] - BOX_WIDTH) / 2, (frame[1] + frame[3] - top - bottom) / 2],
      n = { ...node, x, y };
    return sketchContent(n, KIND_COLORS[n.kind][theme.tone], theme, texts, apart);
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
        `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" rx="34" fill="none" stroke="${theme.frame}" stroke-width="1.8" stroke-dasharray="12 7"/>`,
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
${sketchContent(n, c, theme, sketchTexts(n, n.kids ? 'open' : 'box'))}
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
    box: { inset: () => [0, 0], sideDrop: () => 0, behind: 6, cutsTitle: title => titleRows(title).cut },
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
    arrows: { straight: false, writesAsync: false, text: { size: 15, techSize: 12.5, seen: 1, slack: 0 } },
    paint: paintSketch,
    paints: sketchPaints,
    legend: { look: 'icons', items: sketchItems, parts: sketchParts, textWidth: t => t.length * 8.6 },
  });

  Object.assign(Arc23, { sketchTexts, titleWidth });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
