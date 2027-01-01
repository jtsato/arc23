// The C4 Model style: a shape for each kind of box, in the color of its owner, and straight arrows, or curved by choice.
(Arc23 => {
  const {
    escapeXml,
    BOLD_STRETCH,
    imageTitle,
    titleSpans,
    C4_CURVED,
    C4_EXTERNAL_COLORS,
    C4_PERSON_COLORS,
    C4_SYSTEM_COLORS,
    themeColors,
    isPerson,
    frameOwner,
    BOX_WIDTH,
    BOX_HEIGHT,
    wrap,
    emWidth,
    pathData,
    textGaps,
    fitFontSize,
    shapeOf,
    shapeParts,
    partSvg,
    SHAPE_INSET,
    SHAPE_NAMES,
    TEXT_AREA,
    boxesOf,
    c4Type,
    c4Title,
    hexagonHalf,
  } = Arc23;

  const themes = {
    light: { tone: 2, background: '#ffffff', line: '#4a4a4a', label: '#333333', gray: '#666666' },
    dark: { tone: 0, background: '#121212', line: '#b4b4bc', label: '#e2e2e6', gray: '#9a9aa3' },
  };

  // the height of the band of the title of the frame, a multiple of 8
  const TITLE_BAND = 88;
  // the letters of that title, and the height of a line of it. The bold of DejaVu Sans is the widest one
  const FRAME_TITLE = { size: 18, line: 24, stretch: BOLD_STRETCH };

  // The outline of a domain: as the frame of the company, and smaller. first is from its bottom to the last line of its name,
  // and under what goes below that line
  const DOMAIN = {
    margins: [22, 24, 22, 62],
    side: 'bottom',
    align: 'left',
    size: 15,
    line: 20,
    stretch: BOLD_STRETCH,
    first: 31,
    under: 17,
    underWidth: 62,
  };

  // The font of C4 is the one of the computer. The one of Linux, DejaVu Sans, is about 1.125 times as wide as emWidth
  // counts at most: with C4_STRETCH, the background reaches what the outline of the letters does not cover
  const C4_WIDEST = 1.125,
    C4_STRETCH = 1.08;
  // emWidth counts every capital the same, and a word of capitals may be much wider than that. Each one in ems, in the wider of
  // the fonts of Windows and Linux, and the other letters as emWidth, stretched
  const CAPITALS = Object.fromEntries(
      [684, 686, 698, 770, 632, 575, 775, 752, 295, 357, 656, 557, 898, 748, 787, 603, 787, 695, 635, 611, 732, 684, 989, 685, 611, 685].map((w, i) => [
        String.fromCharCode(65 + i),
        w / 1000,
      ]),
    ),
    lineWidth = (text, stretch = C4_WIDEST) => {
      let width = 0,
        rest = '';
      for (const c of text.normalize('NFD'))
        if (CAPITALS[c]) width += CAPITALS[c];
        else rest += c;
      return width + emWidth(rest) * stretch;
    };

  // the three points of the head of an arrow
  const headOf = p => {
    const z = p[p.length - 1],
      q = p[Math.max(0, p.length - 3)],
      t = Math.atan2(z[1] - q[1], z[0] - q[0]);
    return [z, ...[0.36, -0.36].map(a => [z[0] - 16 * Math.cos(t + a), z[1] - 16 * Math.sin(t + a)])];
  };

  // What the wider part of the background of a text never hides: the heads of the arrows and the border of the frame,
  // each as [left, top, right, bottom]
  function inSight({ edges, frame, domains = [] }) {
    const heads = edges.map(e => {
      const x = headOf(e.pts).map(p => p[0]),
        y = headOf(e.pts).map(p => p[1]);
      return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
    });
    const sides = [...(frame ? [frame] : []), ...domains.map(d => d.rect)].flatMap(([l, t, r, b]) => [
      [l - 1, t - 1, l + 1, b + 1],
      [r - 1, t - 1, r + 1, b + 1],
      [l - 1, t - 1, r + 1, t + 1],
      [l - 1, b - 1, r + 1, b + 1],
    ]);
    return [...heads, ...sides];
  }

  // color by owner: people in green, the detailed system in blue, each other system with its own
  function ownerColors(model, i = 2) {
    const m = new Map(),
      t = [...model.nodes.values()].filter(n => !n.id.includes('.')),
      detailed = t.find(n => n.kids);
    let k = 0;
    for (const n of t)
      m.set(
        n.id,
        (isPerson(n.kind)
          ? C4_PERSON_COLORS
          : n === detailed
            ? C4_SYSTEM_COLORS
            : C4_EXTERNAL_COLORS[k++ % C4_EXTERNAL_COLORS.length])[i],
      );
    return id => m.get(id.split('.')[0]);
  }

  // how to paint each C4 box: fill, stroke, text and the color of the frame when it is open. The company has no id, and
  // its frame no owner to take the color of: it is neutral, as the arrows
  const c4Paints = (model, scene) => {
    const theme = themeColors(scene),
      c = ownerColors(model, theme.tone);
    return id => {
      const color = id ? c(id) : theme.line;
      return { fill: theme.background, stroke: color, text: color, frame: color };
    };
  };

  // The size of a title and the height of its line, and the smallest size of a title of more than two lines
  const TITLE = { size: 17, line: 20, smallest: 10 };

  // the width of a bold text of 1 px, for the fonts of any computer: capitals and wide letters take more than the others
  const boldWidth = text => Math.max(text.normalize('NFC').length * 0.6, emWidth(text) * 1.1);

  // The lines of a title in a width and a height: [text, size, height]. One that does not fit in two lines takes the
  // largest letters that show it whole in up to three. One too long even for the smallest ends in an ellipsis.
  function titleRows(title, w, room) {
    const usual = wrap(title, Math.floor(w / 9.4));
    if (usual.length <= 2) return usual.map(t => [t, fitFontSize(t, TITLE.size, w, 0.6), TITLE.line]);
    const ratio = TITLE.line / TITLE.size,
      fitted = [];
    for (let size = TITLE.size; size >= TITLE.smallest; size -= 0.5) {
      const lines = wrap(title, w / size, boldWidth);
      if (lines.length <= 3 && lines.length * size * ratio <= room) fitted.push([lines, size]);
    }
    const isWithin = ([lines, size]) => lines.every(t => boldWidth(t) * size <= w);
    // with a word too wide even for the smallest letters, only the line of that word gets smaller
    let [lines, size] = fitted.find(isWithin) || fitted[0] || [wrap(title, w / TITLE.smallest, boldWidth), TITLE.smallest];
    if (lines.length > 3) lines = [...lines.slice(0, 2), lines[2].replace(/[,;:.]+$/, '') + '…'];
    return lines.map(t => [t, Math.min(size, w / boldWidth(t)), size * ratio]);
  }

  // text lines of a box, already centered: [text, baseline y, size, bold]
  function c4TextLines(model, n, openLabel, shape = shapeOf(n.kind)) {
    if (shape === 'hexagon') return hexagonLines(model, n, openLabel);
    const [a, b, p] = TEXT_AREA[shape],
      w = BOX_WIDTH - 2 * p,
      type = c4Type(model, n),
      o = [],
      descriptionLines = wrap(n.description === n.tech ? '' : n.description, Math.floor(w / 6.7)),
      // what the kind, a line of the description and the open label leave, and never less than two usual lines
      room = BOX_HEIGHT - a - b - 16 - (descriptionLines.length ? 16 : 0) - (openLabel ? 17 : 0);
    for (const [t, size, height] of titleRows(n.title, w, Math.max(room, 2 * TITLE.line))) o.push([t, size, height, 1]);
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
    return placedLines(o, n.y + a, BOX_HEIGHT - a - b);
  }

  // rows of [text, size, height, bold] in the middle of a room that starts at top: [text, baseline y, size, bold]
  function placedLines(rows, top, room) {
    let y = top + (room - rows.reduce((s, l) => s + l[2], 0)) / 2;
    return rows.map(([t, z, h, g]) => {
      y += h;
      return [t, y - h * 0.24, z, g];
    });
  }

  // the width of a text of 1 px that is not bold, for the fonts of any computer
  const plainWidth = text => Math.max(text.length * 0.55, emWidth(text) * C4_STRETCH);

  // A text in up to two lines before its letters get smaller: [text, size]
  function twoLines(text, largest, w) {
    for (let size = largest; size >= 5; size -= 0.5) {
      const lines = wrap(text, w / size, plainWidth);
      if (lines.length <= 2 && lines.every(t => plainWidth(t) * size <= w)) return lines.map(t => [t, size]);
    }
    // too long even so: the two most even lines
    const words = text.split(/\s+/),
      halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]),
      widest = lines => Math.max(...lines.map(plainWidth)),
      best = halves.reduce((a, b) => (widest(b) < widest(a) ? b : a), [text]);
    return best.map(t => [t, Math.min(largest, w / plainWidth(t))]);
  }

  // The texts of a box in a hexagon, whose sides leave less room far from the middle. Of the columns whose lines are all
  // inside, the one that keeps the letters largest and the description whole; between two as good, the widest
  function hexagonLines(model, n, openLabel) {
    const EDGE = 8,
      GAP = 6,
      room = BOX_HEIGHT - 2 * EDGE,
      type = `[${c4Type(model, n)}${n.tech ? ': ' + n.tech : ''}]`,
      description = n.description === n.tech ? '' : n.description,
      height = rows => rows.reduce((s, r) => s + r[2], 0),
      isInside = lines =>
        lines.every(([t, y, size, bold]) => {
          const half = ((bold ? boldWidth(t) : plainWidth(t)) * size) / 2 + GAP;
          return [y - size * 0.75, y + size * 0.22].every(
            v => half <= hexagonHalf(v - n.y - BOX_HEIGHT / 2),
          );
        });
    // the narrowest one is inside at any height
    const narrowest = 2 * Math.floor(hexagonHalf(room / 2) - GAP);
    let best = null,
      least = Infinity;
    for (let w = 160; ; w = Math.max(narrowest, w - 4)) {
      const types = twoLines(type, 11.5, w).map(([t, size]) => [t, size, 16, 0]),
        texts = wrap(description, w / 13, plainWidth),
        left = room - height(types) - (texts.length ? 16 : 0) - (openLabel ? 17 : 0),
        rows = titleRows(n.title, w, Math.max(left, 2 * TITLE.line)).map(([t, size, h]) => [t, Math.min(size, w / boldWidth(t)), h, 1]);
      const fits = Math.max(1, Math.floor((room - height(rows) - height(types) - (openLabel ? 17 : 0)) / 16)),
        shown = texts
          .slice(0, fits)
          .map((t, i) => (i === fits - 1 && texts.length > fits ? t + '…' : t))
          .map(t => [t, Math.min(13, w / plainWidth(t)), 16, 0]);
      const lines = placedLines([...rows, ...types, ...shown, ...(openLabel ? [[openLabel, 12, 17, 1]] : [])], n.y + EDGE, room),
        smallest = l => Math.min(...l.map(r => r[1])),
        loss =
          (TITLE.size - smallest(rows)) * 3 +
          (rows.at(-1)[0].endsWith('…') ? 60 : 0) +
          (11.5 - smallest(types)) * 2 +
          (shown.length ? 13 - smallest(shown) : 0) +
          Math.max(0, texts.length - fits) * 4;
      if ((w === narrowest && !best) || (loss < least && isInside(lines))) [best, least] = [lines, loss];
      if (w === narrowest) return best;
    }
  }

  // the lines of c4TextLines in a color; after(line, baseline) may add something next to one
  const textSvg = (lines, cx, color, after = () => '') =>
    lines
      .map(
        ([t, y, z, g]) =>
          `<text x="${cx}" y="${y.toFixed(1)}" text-anchor="middle" font-size="${z.toFixed(1)}"${g ? ' font-weight="700"' : ''} fill="${color}">${escapeXml(t)}</text>${after(t, y)}`,
      )
      .join('');

  function paintC4(scene, model, level, interactive) {
    const frame = scene.frame,
      o = [],
      { paints } = scene.style,
      colorOf = paints(model, scene),
      theme = themeColors(scene),
      lineColor = theme.line,
      keep = inSight(scene);
    if (frame) {
      const n = frameOwner(model, level),
        c = colorOf(level).frame;
      o.push(
        `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" rx="14" fill="none" stroke="${c}" stroke-width="2"/>`,
      );
      if (scene.titleAt !== null)
        o.push(
          `<text x="${scene.titleAt}" y="${scene.titleBase - 30 - ((scene.titleLines?.length ?? 1) - 1) * FRAME_TITLE.line}" font-size="${FRAME_TITLE.size}" font-weight="700" fill="${c}">${titleSpans(scene, n.title, FRAME_TITLE.line)}</text><text x="${scene.titleAt}" y="${scene.titleBase - 13}" font-size="12" fill="${c}">[${c4Type(model, n)}${n.tech ? ': ' + escapeXml(n.tech) : ''}]</text>`,
        );
    }
    for (const { name, lines, rect: [l, t, r, b], at, base } of scene.domains ?? [])
      o.push(
        `<g class="domain" data-domain="${escapeXml(name)}"><rect x="${l}" y="${t}" width="${r - l}" height="${b - t}" rx="12" fill="none" stroke="${lineColor}" stroke-width="1.4" stroke-dasharray="6 5"/><text x="${at}" y="${base}" font-size="${DOMAIN.size}" font-weight="700" fill="${lineColor}">${titleSpans({ titleLines: lines.length > 1 && lines, titleAt: at }, name, DOMAIN.line)}</text><text x="${at}" y="${b - 14}" font-size="11.5" fill="${lineColor}">[Domain]</text></g>`,
      );
    for (const [i, e] of scene.edges.entries()) {
      const p = e.pts,
        k = e.text.length,
        lines = e.text.map((x, j) => [x, e.labelAt[1] + 4.5 + (j - (k - 1) / 2) * 16 + e.shift[j], e.isTech[j] ? 11.5 : 13.5]);
      o.push(
        `<g class="g" data-a="${e.a}" data-b="${e.b}" data-i="${i}">${interactive ? `<path class="hit-path" d="${pathData(e.pts)}" fill="none" stroke="transparent" stroke-width="20"/>` : ''}<path d="${pathData(p)}" fill="none" stroke="${lineColor}" stroke-width="1.7" stroke-dasharray="7 6"/><path d="${pathData(headOf(p))}Z" fill="${lineColor}"/>${textGaps(e.labelAt[0], lines, theme.background, C4_STRETCH, keep)}<text text-anchor="middle" fill="${theme.label}" stroke="${theme.background}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${lines.map(([x, y, size]) => `<tspan x="${e.labelAt[0]}" y="${y}" font-size="${size}">${escapeXml(x)}</tspan>`).join('')}</text></g>`,
      );
    }
    for (const n of scene.nodes) {
      const c = colorOf(n.id),
        cx = n.x + BOX_WIDTH / 2,
        k = scene.style.shapeOf(model, n),
        ab = n.kids && interactive ? interactive.open(n.kids) : '';
      o.push(
        `<g class="n${n.kids ? ' in' : ''}" data-id="${n.id}" ${interactive ? `tabindex="0" role="button" aria-label="${escapeXml(n.title)}"` : ''}>${shapeParts(
          k,
          n.x,
          n.y,
        )
          .map(p => partSvg(p, c))
          .join('')}${textSvg(c4TextLines(model, n, ab, k), cx, c.text, (t, y) =>
          ab && t === ab
            ? `<rect class="opener" x="${cx - 62}" y="${y - 18}" width="124" height="27" fill="transparent"/>`
            : '',
        )}</g>`,
      );
    }
    return o.join('');
  }

  // the colors, by owner. The names are the titles of the systems, and one word for the people
  function c4Items(scene, model, tone) {
    const c = ownerColors(model, tone),
      owner = n => model.nodes.get(n.id.split('.')[0]),
      m = new Map();
    // the frame of a level with nothing inside has the color of its system too
    for (const n of [...(scene.vacant ? [scene.vacant] : []), ...boxesOf(scene)]) {
      const t = owner(n);
      m.set(isPerson(t.kind) ? 'People' : t.title, c(n.id));
    }
    const people = scene.nodes.some(n => isPerson(owner(n).kind));
    return [...m].map(([name, color]) => ({ name, color, ...(name === 'People' && people && { key: 'legend.people' }) }));
  }

  // a color of the legend: its square and, beside it, its name
  const swatchParts = ({ name, color, outline }, x, y, theme) => [
    { type: 'swatch', x: x + 1, y: y + 7, color, name, ...(outline && { outline }) },
    { type: 'text', x: x + 25, y: y + 20, size: 13, color: theme.label, text: name },
  ];

  // the title, the shapes in use and the sample of an arrow, and below them the colors
  function c4Parts(scene, model, level, x, y, w, textWidth, theme) {
    const { title, extra } = imageTitle(c4Title(model, level), x, y, w, theme),
      parts = [title],
      fs = [...new Set(boxesOf(scene).map(n => shapeOf(n.kind)))],
      ns = [...new Map(fs.map(k => [SHAPE_NAMES[k], k])).entries()];
    let a = x + 20,
      b = y + 42 + extra;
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
    for (const item of c4Items(scene, model, theme.tone))
      add(44 + textWidth(item.name, 13), (a, b) => swatchParts(item, a, b, theme));
    return { parts, height: b + 44 - y };
  }

  // C4 Model Classic starts from this one
  const C4_STYLE = {
    id: 'c4',
    place: 2,
    name: { en: 'C4 Model', pt: 'Modelo C4' },
    icon: 'boxes',
    themes,
    image: {
      font: "system-ui,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
      css: '',
      minWidth: 560,
      title: c4Title,
    },
    shapeOf: (model, n) => shapeOf(n.kind),
    box: {
      inset: kind => SHAPE_INSET[shapeOf(kind)] || [0, 0],
      // the arrows enter a person below the head
      sideDrop: kind => (isPerson(kind) ? 5 : 0),
      behind: 0,
    },
    frame: {
      margins: [26, 30, 26, TITLE_BAND],
      emptyMargins: [26, 30, 26, 66],
      title: {
        side: 'bottom',
        align: 'left',
        offset: TITLE_BAND / 2 - 28,
        clear: [-52, -6],
        middle: -29,
        halfHeight: 22,
        ...FRAME_TITLE,
        width: (model, n) =>
          Math.max(n.title.length * 10, (c4Type(model, n).length + (n.tech ? n.tech.length + 4 : 2)) * 6.4),
      },
    },
    domain: DOMAIN,
    arrows: {
      straight: true,
      // 'c4-arrows-v1' is in the browsers of who uses the tool: it never changes
      choice: {
        id: 'curved',
        name: { en: 'Curved arrows in C4', pt: 'Setas curvas no C4' },
        saved: 'c4-arrows-v1',
        curved: C4_CURVED,
      },
      writesAsync: true,
      // its font is narrower than emWidth counts
      text: { size: 13.5, techSize: 11.5, seen: 0.9, slack: 3, widthOf: lineWidth, isWidest: true },
    },
    paint: paintC4,
    paints: c4Paints,
    legend: { look: 'swatches', items: c4Items, parts: c4Parts, textWidth: t => t.length * 7.4 },
    // the warnings about its options in colors.js
    texts: {
      en: {
        'warning.c4Arrows': "colors.js: c4Arrows is 'straight' or 'curved', not \"{value}\"",
        'warning.externalsList': "colors.js: c4.externals must be a list, like ['red', 'purple']",
      },
      pt: {
        'warning.c4Arrows': "colors.js: c4Arrows é 'straight' ou 'curved', e não \"{value}\"",
        'warning.externalsList': "colors.js: c4.externals precisa ser uma lista, como ['red', 'purple']",
      },
    },
  };
  (Arc23.STYLE_LIST ??= []).push(C4_STYLE);

  Object.assign(Arc23, { C4_STYLE, ownerColors, c4Paints, c4TextLines, swatchParts });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
