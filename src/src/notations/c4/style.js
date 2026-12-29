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
  } = Arc23;

  const themes = {
    light: { tone: 2, background: '#ffffff', line: '#4a4a4a', label: '#333333', gray: '#666666' },
    dark: { tone: 0, background: '#121212', line: '#b4b4bc', label: '#e2e2e6', gray: '#9a9aa3' },
  };

  // the height of the band of the title of the frame, a multiple of 8
  const TITLE_BAND = 88;
  // the letters of that title, and the height of a line of it. The bold of DejaVu Sans is the widest one
  const FRAME_TITLE = { size: 18, line: 24, stretch: BOLD_STRETCH };

  // The font of C4 is the one of the computer. The one of Linux, DejaVu Sans, is about 1.125 times as wide as emWidth
  // counts at most: with this much more, the background reaches what the outline of the letters does not cover
  const C4_STRETCH = 1.08;

  // the three points of the head of an arrow
  const headOf = p => {
    const z = p[p.length - 1],
      q = p[Math.max(0, p.length - 3)],
      t = Math.atan2(z[1] - q[1], z[0] - q[0]);
    return [z, ...[0.36, -0.36].map(a => [z[0] - 16 * Math.cos(t + a), z[1] - 16 * Math.sin(t + a)])];
  };

  // What the wider part of the background of a text never hides: the heads of the arrows and the border of the frame,
  // each as [left, top, right, bottom]
  function inSight({ edges, frame }) {
    const heads = edges.map(e => {
      const x = headOf(e.pts).map(p => p[0]),
        y = headOf(e.pts).map(p => p[1]);
      return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
    });
    if (!frame) return heads;
    const [l, t, r, b] = frame;
    return [
      ...heads,
      [l - 1, t - 1, l + 1, b + 1],
      [r - 1, t - 1, r + 1, b + 1],
      [l - 1, t - 1, r + 1, t + 1],
      [l - 1, b - 1, r + 1, b + 1],
    ];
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
  function c4TextLines(model, n, openLabel) {
    const [a, b, p] = TEXT_AREA[shapeOf(n.kind)],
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
    let y = n.y + a + (BOX_HEIGHT - a - b - o.reduce((s, l) => s + l[2], 0)) / 2;
    return o.map(([t, z, h, g]) => {
      y += h;
      return [t, y - h * 0.24, z, g];
    });
  }

  // the lines of c4TextLines in a color; after(line, baseline) may add something next to one
  const textSvg = (lines, cx, color, after = () => '') =>
    lines
      .map(
        ([t, y, z, g]) =>
          `<text x="${cx}" y="${y.toFixed(1)}" text-anchor="middle" font-size="${z.toFixed(1)}"${g ? ' font-weight="700"' : ''} fill="${color}">${escapeXml(t)}</text>${after(t, y)}`,
      )
      .join('');

  // shapes with a mark besides the outline, which is their first part: the prompt of a service, the bar of a browser...
  const MARKED = ['service', 'web', 'mobile', 'component'];

  // the mark of a shape, in the same place of a frame as of a box. The tabs of a component go across the left side
  function marks(shape, [x0, y0, x1, y1], colors) {
    if (!MARKED.includes(shape)) return '';
    const out = shape === 'component' ? 13 : 0;
    return shapeParts(shape, x0 - out, y0, x1 - x0 + out, y1 - y0)
      .slice(1)
      .map(p => partSvg(p, colors))
      .join('');
  }

  // a level with nothing inside shows what its box shows from outside: the mark of its shape and, in the middle of its
  // frame, the texts, in the colors of paint
  function emptyC4({ frame, own }, model, node, paint) {
    const shape = shapeOf(node.kind),
      [a, b] = TEXT_AREA[shape],
      // without a kept place, the middle of the area of the text, which depends on the shape, goes to the middle of the
      // frame
      [x, y] = own || [(frame[0] + frame[2] - BOX_WIDTH) / 2, (frame[1] + frame[3] - (a + BOX_HEIGHT - b)) / 2];
    return (
      marks(shape, frame, paint) +
      textSvg(c4TextLines(model, { ...node, y }, ''), x + BOX_WIDTH / 2, paint.text)
    );
  }

  function paintC4(scene, model, level, interactive) {
    const frame = scene.frame,
      o = [],
      { fillsEmpty, paints } = scene.style,
      colorOf = paints(model, scene),
      theme = themeColors(scene),
      lineColor = theme.line,
      keep = inSight(scene);
    if (frame) {
      const n = frameOwner(model, level),
        c = colorOf(level).frame,
        empty = scene.nodes.every(n => n.ext),
        // the bar of a browser has the corners of its box
        radius = empty && shapeOf(n.kind) === 'web' ? 10 : 14,
        // the box of a level with nothing inside may be filled, as it is from outside. With no fill, its texts take the
        // color of the frame
        filled = empty && fillsEmpty,
        paint = filled ? colorOf(level) : { fill: theme.background, stroke: c, text: c };
      o.push(
        `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2] - frame[0]}" height="${frame[3] - frame[1]}" rx="${radius}" fill="${filled ? paint.fill : 'none'}" stroke="${paint.stroke}" stroke-width="2"/>`,
      );
      if (empty) o.push(emptyC4(scene, model, n, paint));
      else if (scene.titleAt !== null)
        o.push(
          `<text x="${scene.titleAt}" y="${scene.titleBase - 30 - ((scene.titleLines?.length ?? 1) - 1) * FRAME_TITLE.line}" font-size="${FRAME_TITLE.size}" font-weight="700" fill="${c}">${titleSpans(scene, n.title, FRAME_TITLE.line)}</text><text x="${scene.titleAt}" y="${scene.titleBase - 13}" font-size="12" fill="${c}">[${c4Type(model, n)}${n.tech ? ': ' + escapeXml(n.tech) : ''}]</text>`,
        );
    }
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
        k = shapeOf(n.kind),
        ab = n.kids && interactive ? interactive.open(n.kids) : '';
      o.push(
        `<g class="n${n.kids ? ' in' : ''}" data-id="${n.id}" ${interactive ? `tabindex="0" role="button" aria-label="${escapeXml(n.title)}"` : ''}>${shapeParts(
          k,
          n.x,
          n.y,
        )
          .map(p => partSvg(p, c))
          .join('')}${textSvg(c4TextLines(model, n, ab), cx, c.text, (t, y) =>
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
    for (const n of boxesOf(scene)) {
      const t = owner(n);
      m.set(isPerson(t.kind) ? 'People' : t.title, c(n.id));
    }
    const people = scene.nodes.some(n => isPerson(owner(n).kind));
    return [...m].map(([name, color]) => ({ name, color, ...(name === 'People' && people && { key: 'legend.people' }) }));
  }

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
      add(44 + textWidth(item.name, 13), (a, b) => [
        { type: 'swatch', x: a + 1, y: b + 7, color: item.color, name: item.name },
        name(a + 25, b, item.name),
      ]);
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
      text: { size: 13.5, techSize: 11.5, seen: 0.9, slack: 3 },
    },
    paint: paintC4,
    paints: c4Paints,
    fillsEmpty: false,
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

  Object.assign(Arc23, { C4_STYLE, ownerColors, c4Paints, c4TextLines });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
