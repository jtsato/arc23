// Exports the level to draw.io, with editable shapes and attached arrows. It is one way: there is no reading back.
(Arc23 => {
  const {
    editor,
    KIND_COLORS,
    MESSAGE_COLORS,
    BOX_WIDTH,
    BOX_HEIGHT,
    escapeXml,
    iconSvg,
    legendIconSvg,
    fitFontSize,
    sketchTextLines,
    c4Paints,
    c4Type,
    shapeOf,
    densify,
    roundCorners,
    themeColors,
    legendParts,
    textSpot,
  } = Arc23;

  const { state } = editor;

  // In C4 the copy is made of the objects of the C4 library of draw.io (Sidebar-C4.js): name, type, technology and
  // description are attributes, which the label shows through %c4Name%..., so that a double click edits the fields.
  // The shape of each box, and how much smaller than the box it is, at the sides and at the top and bottom. The library
  // has one rectangle for a container and one for a component, and no pair for the other shapes of the screen
  const BUCKET = { size: 10, taper: 0.1 },
    // The room for the text in each shape of draw.io, width and height: what the label margins of the shape leave of the
    // box, less the padding of the text. The one of the browser keeps a centered text below its bar
    ROOM = {
      person: [146, 102],
      web: [194, 114],
      mobile: [146, 142],
      bucket: [BOX_WIDTH * (1 - 2 * BUCKET.taper) - 10, 128],
      database: [194, 123],
      queue: [159, 122],
      folder: [194, 144],
    },
    rectangle = arc => `rounded=1;arcSize=${arc};roundedPerimeter=1`,
    SHAPES = {
      person: ['shape=mxgraph.c4.person2', [24, 0]],
      web: ['shape=mxgraph.c4.webBrowserContainer2;boundedLbl=1'],
      mobile: ['shape=mxgraph.c4.mobileDeviceContainer;boundedLbl=1'],
      database: ['shape=cylinder3;size=15;boundedLbl=1'],
      // its sides lean in: the ends of the arrows are moved to them
      bucket: [`shape=mxgraph.c4.blobStoreContainer;size=${BUCKET.size};taper=${BUCKET.taper};boundedLbl=1`],
      queue: ['shape=cylinder3;size=15;direction=south;boundedLbl=1', [0, 18]],
      folder: [
        'shape=folder;tabWidth=80;tabHeight=14;tabPosition=left;rounded=1;absoluteArcSize=1;arcSize=12;boundedLbl=1',
      ],
      component: [rectangle(6)],
    },
    BLOCK = rectangle(10),
    // the labels of the library: of a box, of a boundary and of a relationship
    // the sizes are the ones of the library, or smaller for a text with a word too wide for the shape
    boxLabel = (tech, [name, type, description]) =>
      `<font style="font-size: ${name}px"><b>%c4Name%</b></font><div${type < 11 ? ` style="font-size: ${type}px"` : ''}>[%c4Type%${tech ? ': %c4Technology%' : ''}]</div><br><div${description < 11 ? ` style="font-size: ${description}px"` : ''}><font style="font-size: ${description}px">%c4Description%</font></div>`,
    boundaryLabel = tech =>
      `<font style="font-size: 16px"><b><div style="text-align: left">%c4Name%</div></b></font><div style="text-align: left">[%c4Application%${tech ? ': %c4Technology%' : ''}]</div>`,
    relationshipLabel = (description, tech) => {
      const line = t => `<div style="text-align: center">${t}</div>`,
        lines = (description ? line('<b>%c4Description%</b>') : '') + (tech ? line('[%c4Technology%]') : '');
      return lines && `<div style="text-align: left">${lines}</div>`;
    },
    INK = '#1b1b1f',
    GRAY = '#5d5d68',
    // in C4 Classic the copy takes the colors of the C4 library of draw.io: fill, border and text. The frame takes the
    // border, which can be read on a light page
    DRAWIO_C4 = {
      Person: ['#083F75', '#06315C', '#ffffff'],
      'Software System': ['#1061B0', '#0D5091', '#ffffff'],
      Container: ['#23A2D9', '#0E7DAD', '#ffffff'],
      Component: ['#63BEF2', '#2086C9', '#10263d'],
      'External System': ['#8C8496', '#736782', '#ffffff'],
    };

  const drawioPaints = model => id => {
    const [fill, stroke, text] = DRAWIO_C4[c4Type(model, model.nodes.get(id))];
    return { fill, stroke, text, frame: stroke };
  };

  const round = v => Math.round(v * 10) / 10,
    html = lines =>
      lines
        .map(([t, size, color, bold]) => {
          const s = `<font style="font-size: ${Math.round(size)}px" color="${color}">${escapeXml(t)}</font>`;
          return bold ? `<b>${s}</b>` : s;
        })
        .join('<br>'),
    // the icon goes inside the style, where ; separates the items: draw.io takes base64 without the word
    iconImage = (kind, color) =>
      'data:image/svg+xml,' +
      btoa(
        `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${kind === null ? legendIconSvg(kind, 0, 0, 1) : iconSvg(kind, 0, 0, 1)}</svg>`,
      );

  const pen = document.createElement('canvas').getContext('2d');
  // draw.io only breaks lines between words and after a hyphen
  const words = text => text.split(/\s+|(?<=-)/),
    widthOf = (text, size, weight = 'normal') => {
      pen.font = `${weight} ${size}px Helvetica, Arial, sans-serif`;
      return pen.measureText(text).width;
    },
    // the size, at most max, at which the widest word of a text fits in a width
    fitting = (text, max, width, weight) => {
      const widest = Math.max(...words(text).map(word => widthOf(word, max, weight)));
      return widest > width ? Math.floor(((max * width) / widest) * 10) / 10 : max;
    },
    // the height of a text broken into lines of a width
    heightOf = (text, size, width, weight) => {
      let lines = 0,
        line = '';
      for (const word of words(text)) {
        const longer = line ? `${line} ${word}` : word;
        if (line && widthOf(longer, size, weight) > width) {
          lines++;
          line = word;
        } else line = longer;
      }
      return (lines + (line ? 1 : 0)) * size * 1.2;
    };

  // The sizes of the name, of the type and of the description of a box: those of the library, smaller for a word too
  // wide for the shape, and for a description too long for it
  function sizesOf(name, type, description, [width, height]) {
    const title = fitting(name, 16, width, 'bold'),
      kind = fitting(type, 11, width),
      // with the blank line above the description
      above = heightOf(name, title, width, 'bold') + heightOf(type, kind, width) + 11 * 1.2;
    let text = fitting(description, 11, width);
    while (text > 6 && above + heightOf(description, text, width) > height) text = Math.max(6, text - 0.5);
    return [title, kind, text];
  }

  // draw.io puts the value of a field in the HTML of the label as it is: what would be read as a tag or as a character
  // reference is written as text. The rest, as in "R&D", stays as typed in the field
  // The references first: the & of the ones written for the tags must stay
  const asText = v =>
      v
        .replace(/&#?\w+;?/g, m =>
          new DOMParser().parseFromString(m, 'text/html').body.textContent === m ? m : '&amp;' + m.slice(1),
        )
        .replace(/<(?=[a-zA-Z/!?])/g, '&lt;'),
    // a line break would turn into a space in an attribute of XML
    attribute = v => escapeXml(v).replace(/\n/g, '&#10;'),
    // an object of draw.io: a cell with data, which the label takes through placeholders
    object = (id, label, data, cell) =>
      `<object placeholders="1"${Object.entries(data)
        .map(([k, v]) => ` ${k}="${attribute(asText(v))}"`)
        .join('')} label="${attribute(label)}" id="${id}">${cell}</object>`;

  // The point of the outline of the bucket of draw.io (mxShapeC4BlobStoreContainer) for the end of an arrow on its box:
  // at the same height on a side, and at the same distance across on the rim or on the bottom
  function onBucket([x, y], w, h) {
    const s = Math.min(BUCKET.size, h / 4),
      t = BUCKET.taper * w,
      arc = radius => s * Math.sqrt(Math.max(0, 1 - ((x - w / 2) / radius) ** 2));
    if (y <= 0) return [x, s - arc(w / 2)];
    if (y >= h) return [x, h - s + arc(w / 2 - t)];
    const lean = t * Math.max(0, Math.min(1, (y - s) / (h - 2 * s)));
    return [x < w / 2 ? lean : w - lean, y];
  }

  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    isStraight = p => {
      const [a, b] = [p[0], p[p.length - 1]],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return p.every(q => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / length < 1);
    },
    // around a box, a Sketch arrow is not a curve: it goes in right angles with round corners
    goesAround = e => {
      if (!e.long) return false;
      const p = densify(roundCorners(e.elbow, 30));
      return p.length === e.pts.length && p.every((q, i) => Math.hypot(q[0] - e.pts[i][0], q[1] - e.pts[i][1]) < 0.5);
    };

  // A curve of Sketch is made of S shaped bends, which leave and arrive along the main direction, and of straight
  // stretches between them. With curved=1, draw.io goes through the middle of every two points and bends towards each one,
  // so a bend takes a point at a quarter of its way from each end. Returns the main direction (0 across, 1 down), whether
  // the curve is a single bend and the points
  function curveOf(p, long) {
    // some points come twice, where two parts of the line join
    const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6,
      next = p.find(q => !same(q, p[0])),
      main = Math.abs(next[0] - p[0][0]) >= Math.abs(next[1] - p[0][1]) ? 0 : 1,
      // the straight stretch of a long arrow may be tilted by a little
      tilt = long ? 0.01 : 0,
      level = (a, b) => Math.abs(a[1 - main] - b[1 - main]) <= tilt * Math.abs(a[main] - b[main]) + 1e-6,
      ends = p
        .filter((q, i) => !i || i === p.length - 1 || level(p[i - 1], q) !== level(q, p[i + 1]))
        .filter((q, i, all) => !i || !same(q, all[i - 1])),
      quarter = ends.slice(1).map((q, i) => (level(ends[i], q) ? 0 : (q[main] - ends[i][main]) / 4)),
      along = (q, d) => (main ? [q[0], q[1] + d] : [q[0] + d, q[1]]);
    const points = quarter.flatMap((d, i) => {
      const [a, b] = [ends[i], ends[i + 1]];
      if (d) return [along(a, d), along(b, -d)];
      // a long straight stretch needs a point after the bend before it and one before the next bend, or it is cut short
      const [before = 0, after = 0] = [quarter[i - 1], quarter[i + 1]];
      if (Math.abs(b[main] - a[main]) < Math.abs(before + after)) return [];
      return [...(before ? [along(a, before)] : []), ...(after ? [along(b, -after)] : [])];
    });
    return { main, single: ends.length === 2, points };
  }

  // A single bend is left to a router of draw.io, which draws it again when a box is dragged, while given points stay
  // behind. Across, entityRelation takes the same two points as curveOf. It does not go down: there the orthogonal one
  // puts both in the middle, a sharper bend. Returns the style and the points the router will find
  function routed(main, [x0, y0], [x1, y1]) {
    if (main) {
      const y = (y0 + y1) / 2;
      return [
        'edgeStyle=orthogonalEdgeStyle;curved=1',
        [
          [x0, y],
          [x1, y],
        ],
      ];
    }
    const segment = round(Math.abs(x1 - x0) / 4),
      d = Math.sign(x1 - x0) * segment;
    return [
      `edgeStyle=entityRelationEdgeStyle;segment=${segment};curved=1`,
      [
        [x0 + d, y0],
        [x1 - d, y1],
      ],
    ];
  }

  // the line that draw.io draws with curved=1 through these points
  const curvedLine = p =>
    p.slice(1, -1).reduce(
      (line, c, i) => {
        const a = line[line.length - 1],
          b = i === p.length - 3 ? p[p.length - 1] : mid(c, p[i + 2]);
        for (let j = 1; j <= 8; j++) {
          const t = j / 8,
            u = 1 - t;
          line.push([0, 1].map(k => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k]));
        }
        return line;
      },
      [p[0]],
    );

  // the length of each step of a line, and of the whole line
  const measure = p => {
    const steps = p.slice(1).map((q, k) => Math.hypot(q[0] - p[k][0], q[1] - p[k][1]));
    return [steps, steps.reduce((s, v) => s + v, 0)];
  };

  // the point of a line closest to another one, and how far along the line it is, from 0 to 1
  function closest(p, [x, y]) {
    const [steps, length] = measure(p),
      total = length || 1;
    let best = [1e9, 0.5, p[0]],
      done = 0;
    steps.forEach((length, k) => {
      for (let t = 0; t <= 1; t += 0.05) {
        const q = [p[k][0] + (p[k + 1][0] - p[k][0]) * t, p[k][1] + (p[k + 1][1] - p[k][1]) * t],
          d = Math.hypot(q[0] - x, q[1] - y);
        if (d < best[0] - 0.01) best = [d, (done + length * t) / total, q];
      }
      done += length;
    });
    return { at: best[1], point: best[2] };
  }

  // the point at a fraction of the length of a line
  function pointAt(p, at) {
    const [steps, length] = measure(p);
    let left = at * length,
      k = 0;
    while (k < steps.length - 1 && left > steps[k]) left -= steps[k++];
    const t = left / (steps[k] || 1);
    return [p[k][0] + (p[k + 1][0] - p[k][0]) * t, p[k][1] + (p[k + 1][1] - p[k][1]) * t];
  }

  // the legend of the images, below the drawing and in a group, in the colors of the copy. Adds its cells
  function legendCells(cells, vertex, place) {
    const { scene, model, level } = state,
      isC4 = scene.style === 'c4',
      light = themeColors({ ...scene, theme: 'light' }),
      theme = isC4 ? light : { ...light, label: INK },
      // wide enough for Comic Sans MS and Helvetica
      textWidth = (s, size) => s.length * size * 0.62,
      // the ink of the bands of C4 Classic: white on the Container blue of the library does not reach a contrast of 3,
      // so the band uses the dark ink that the library already has; the fills and the boxes keep the library colors
      DRAWIO_BAND_INK = { Container: '#10263d' },
      // content: what is drawn. The bounds of the scene on the screen are the view
      [left, top, width, height] = scene.content,
      { parts } = legendParts(
        scene,
        model,
        level,
        left,
        top + height,
        isC4 ? Math.max(width, 560) : width,
        textWidth,
        theme,
      );
    if (!parts.length) return;
    // the swatches and bands of C4 Classic take the colors of the boxes of the C4 library of draw.io
    const classicType = name =>
        scene.variant === 'c4-classic' && Object.keys(DRAWIO_C4).find(k => k.toLowerCase() === (name || '').toLowerCase()),
      fillOf = p => {
        const type = classicType(p.name);
        return type ? DRAWIO_C4[type][0] : p.color;
      },
      textOf = p => {
        const type = classicType(p.name);
        return type ? (DRAWIO_BAND_INK[type] ?? DRAWIO_C4[type][2]) : p.textColor ?? p.color;
      };
    const line =
      (x0, x1, y, color, style) =>
      (id, [px, py]) =>
        `<mxCell id="${id}" value="" style="html=1;${style};dashed=1;strokeColor=${color};" edge="1" parent="legend"><mxGeometry relative="1" as="geometry"><mxPoint x="${round(x0 - px)}" y="${round(y - py)}" as="sourcePoint"/><mxPoint x="${round(x1 - px)}" y="${round(y - py)}" as="targetPoint"/></mxGeometry></mxCell>`;
    // for each part, the rectangle it takes and what adds its cell
    const shape = (rect, style, value = '') => [rect, id => vertex(id, value, style, rect, 'legend')],
      DRAW = {
        square: ({ x, y, color }) =>
          shape(
            [x, y, 17, 17],
            `rounded=1;absoluteArcSize=1;arcSize=10;fillColor=none;strokeColor=${color};strokeWidth=2.4`,
          ),
        swatch: p =>
          shape([p.x, p.y, 16, 16], `rounded=1;absoluteArcSize=1;arcSize=8;fillColor=${fillOf(p)};strokeColor=none`),
        band: p => {
          const fill = fillOf(p),
            ink = textOf(p);
          return shape(
            [p.x, p.y, p.w, p.h],
            `rounded=0;whiteSpace=wrap;fillColor=${fill};strokeColor=none;align=left;verticalAlign=middle;spacing=0;spacingLeft=${p.pad};fontStyle=1;fontColor=${ink}`,
            html([[p.text, p.size, ink, true]]),
          );
        },
        text: ({ x, y, size, color, text, bold }) =>
          shape(
            [x, y - size * 0.98, textWidth(text, size), size * 1.25],
            'text;align=left;verticalAlign=middle;spacing=0',
            html([[text, size, color, bold]]),
          ),
        icon: ({ x, y, kind, color }) =>
          shape([x, y, 20, 20], `shape=image;imageAspect=0;image=${iconImage(kind, color)}`),
        // the shape of the boxes, smaller
        shape: ({ x, y, shape: k }) => {
          const [box, [dx, dy] = [0, 0]] = SHAPES[k] || [BLOCK],
            // the phone of draw.io is a solid block this small: a rounded rectangle stands for it
            style = k === 'mobile' ? 'rounded=1;absoluteArcSize=1;arcSize=40' : box,
            // sizes in pixels shrink; a radius in percent stays
            sizes = style.includes('absoluteArcSize=1') ? 'size|arcSize|tabWidth|tabHeight' : 'size|tabWidth|tabHeight',
            small = style.replace(new RegExp(`\\b(${sizes})=(\\d+)`, 'g'), (_, key, v) => `${key}=${round(v * 0.19)}`);
          return shape(
            [x + dx * 0.19, y + dy * 0.19, (BOX_WIDTH - 2 * dx) * 0.19, (BOX_HEIGHT - 2 * dy) * 0.19],
            `${small};fillColor=${theme.background};strokeColor=${theme.gray};strokeWidth=1.7` +
              (scene.variant === 'c4-classic' && k === 'web' ? `;strokeColor2=${theme.gray}` : ''),
          );
        },
        dashed: ({ x, y, color }) => [
          [x, y + 9, 30, 0],
          id => cells.push(line(x, x + 30, y + 9, color, 'endArrow=none;strokeWidth=1.8')(id, place.get('legend'))),
        ],
        relationship: ({ x, y, color }) => [
          [x, y + 10, 42, 10],
          id =>
            cells.push(
              line(
                x,
                x + 42,
                y + 15,
                color,
                'endArrow=block;endFill=1;endSize=8;strokeWidth=1.7',
              )(id, place.get('legend')),
            ),
        ],
      };
    const drawn = parts.map(p => DRAW[p.type](p)),
      x0 = Math.min(...drawn.map(([r]) => r[0])),
      y0 = Math.min(...drawn.map(([r]) => r[1])),
      size = [Math.max(...drawn.map(([r]) => r[0] + r[2])) - x0, Math.max(...drawn.map(([r]) => r[1] + r[3])) - y0];
    cells.push(
      `<mxCell id="legend" value="" style="group" vertex="1" connectable="0" parent="1"><mxGeometry x="${round(x0)}" y="${round(y0)}" width="${round(size[0])}" height="${round(size[1])}" as="geometry"/></mxCell>`,
    );
    place.set('legend', [x0, y0, ...size]);
    drawn.forEach(([, add], i) => add('legend-' + (i + 1)));
  }

  function drawioXml() {
    const { scene, model, level } = state,
      isC4 = scene.style === 'c4',
      paintOf =
        isC4 && (scene.variant === 'c4-classic' ? drawioPaints(model) : c4Paints(model, { ...scene, theme: 'light' })),
      font = isC4 ? 'Helvetica' : 'Comic Sans MS',
      cells = [],
      // position and size of each shape on the page
      place = new Map(),
      cellId = id => 'box-' + (id || 'level').replace(/\./g, '-');
    // with data, value is the label of an object, which takes the id in place of the cell
    const vertex = (id, value, style, [x, y, w, h], parent = '1', data) => {
      const [px, py] = parent === '1' ? [0, 0] : place.get(parent),
        own = data ? '' : ` id="${id}" value="${escapeXml(value)}"`,
        cell = `<mxCell${own} style="${escapeXml(style)};html=1;fontFamily=${font};" vertex="1" parent="${parent}"><mxGeometry x="${round(x - px)}" y="${round(y - py)}" width="${round(w)}" height="${round(h)}" as="geometry"/></mxCell>`;
      cells.push(data ? object(id, value, data, cell) : cell);
      place.set(id, [x, y, w, h]);
    };

    // the frame holds its boxes: moving it takes them along
    const frameId = cellId(level);
    if (scene.frame) {
      const n = model.nodes.get(level),
        [x0, y0, x1, y1] = scene.frame,
        rect = [x0, y0, x1 - x0, y1 - y0];
      if (isC4) {
        // in C4 Classic the box of a level with nothing inside is filled, as it is from outside
        const filled = scene.variant === 'c4-classic' && scene.nodes.every(q => q.ext) && paintOf(level),
          color = filled ? filled.text : paintOf(level).frame,
          type = c4Type(model, n),
          // the boundary of the library, which writes its own title, at the bottom left. It has boundaries of a system
          // and of a container: a component takes the latter. Left out: what would stop arrows from attaching to it
          indent = scene.titleAt === null ? 0 : round(scene.titleAt - x0 - 10);
        vertex(
          frameId,
          boundaryLabel(n.tech),
          `rounded=1;absoluteArcSize=1;arcSize=20;whiteSpace=wrap;dashed=1;dashPattern=8 4;fillColor=${filled ? filled.fill : 'none'};strokeColor=${filled ? filled.stroke : color};strokeWidth=2;fontColor=${color};fontSize=11;labelBackgroundColor=none;align=left;verticalAlign=bottom;spacing=10;spacingLeft=${indent};metaEdit=1;rotatable=0;expand=0;recursiveResize=0;container=1;collapsible=0;pointerEvents=0`,
          rect,
          '1',
          {
            c4Name: n.title,
            c4Type: type.endsWith('System') ? 'SystemScopeBoundary' : 'ContainerScopeBoundary',
            c4Application: type,
            ...(n.tech && { c4Technology: n.tech }),
          },
        );
      } else {
        const width = Math.max(n.title.length * 12, 180);
        vertex(
          frameId,
          '',
          `rounded=1;absoluteArcSize=1;arcSize=68;fillColor=none;strokeColor=${KIND_COLORS[n.kind][2]};strokeWidth=2;container=1;collapsible=0;pointerEvents=0`,
          rect,
        );
        vertex(
          'title',
          html([[n.title, 22, INK]]),
          'text;align=center;verticalAlign=middle;spacing=0',
          [scene.titleAt - width / 2, scene.titleBase + 16, width, 34],
          frameId,
        );
      }
    }

    for (const n of scene.nodes) {
      const parent = scene.frame && !n.ext ? frameId : '1';
      if (isC4) {
        const colors = paintOf(n.id),
          [shape, [dx, dy] = [0, 0]] = SHAPES[shapeOf(n.kind)] || [BLOCK],
          // the browser and the phone of draw.io take the color of their outer line apart. In C4 Model the browser keeps
          // the one of the library
          outer =
            shapeOf(n.kind) === 'mobile' || (scene.variant === 'c4-classic' && shapeOf(n.kind) === 'web')
              ? `;strokeColor2=${colors.stroke}`
              : '',
          type = c4Type(model, n),
          description = n.description === n.tech ? '' : n.description,
          sizes = sizesOf(
            n.title,
            `[${type}${n.tech ? ': ' + n.tech : ''}]`,
            description,
            ROOM[shapeOf(n.kind)] || [BOX_WIDTH - 10, BOX_HEIGHT],
          );
        vertex(
          cellId(n.id),
          boxLabel(n.tech, sizes),
          `${shape}${outer};whiteSpace=wrap;fillColor=${colors.fill};strokeColor=${colors.stroke};strokeWidth=2;fontColor=${colors.text};fontSize=11;labelBackgroundColor=none;align=center;verticalAlign=middle;metaEdit=1`,
          [n.x + dx, n.y + dy, BOX_WIDTH - 2 * dx, BOX_HEIGHT - 2 * dy],
          parent,
          {
            c4Name: n.title,
            c4Type: type,
            ...(n.tech && { c4Technology: n.tech }),
            c4Description: description,
          },
        );
      } else {
        const color = KIND_COLORS[n.kind][2];
        vertex(
          cellId(n.id),
          html([
            [n.title, fitFontSize(n.title, 20, BOX_WIDTH - 26), INK, true],
            ...sketchTextLines(n).map(t => [t, 14, GRAY]),
          ]),
          `shape=label;rounded=1;absoluteArcSize=1;arcSize=52;whiteSpace=wrap;fillColor=#fafafa;strokeColor=${color};strokeWidth=2;align=center;verticalAlign=top;spacing=12;spacingTop=50;image=${iconImage(n.kind, color)};imageAlign=center;imageVerticalAlign=top;imageWidth=36;imageHeight=36`,
          [n.x, n.y, BOX_WIDTH, BOX_HEIGHT],
          parent,
        );
      }
    }

    // the line of an arrow in the copy, about: the one of the screen, or the straight stretches
    const copied = q => ((isC4 ? q.bent : !((!isC4 || scene.curved) && goesAround(q))) ? q.pts : q.elbow);
    scene.edges.forEach((e, i) => {
      const around = (!isC4 || scene.curved) && goesAround(e),
        // what is a curve on the screen, in Sketch or in C4 with curved arrows, is a curve in draw.io too; the rest goes
        // in straight stretches
        // an arrow to the frame says nothing about being bent, hence the !!
        curved = !!(isC4 ? e.bent : !around) && !isStraight(e.pts),
        p = curved ? e.pts : e.elbow,
        color = isC4 ? '#4a4a4a' : e.dash ? MESSAGE_COLORS[2] : '#4a4a52',
        // where the arrow touches a shape, from 0 to 1
        touch = (id, [x, y]) => {
          const [bx, by, w, h] = place.get(cellId(id));
          if (isC4 && id !== level && shapeOf(model.nodes.get(id).kind) === 'bucket')
            [x, y] = onBucket([x - bx, y - by], w, h).map((v, k) => v + [bx, by][k]);
          return [(x - bx) / w, (y - by) / h].map(v => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000);
        },
        end = (id, [x, y]) => {
          const [bx, by, w, h] = place.get(cellId(id));
          return [bx + x * w, by + y * h];
        },
        from = touch(e.a, p[0]),
        to = touch(e.b, p[p.length - 1]),
        ends = [end(e.a, from), end(e.b, to)],
        // the queue is a cylinder lying down, and draw.io turns its points along with it: the style takes them unturned
        turned = (id, [x, y]) =>
          isC4 && id !== level && shapeOf(model.nodes.get(id).kind) === 'queue' ? [y, 1 - x] : [x, y],
        [exitX, exitY] = turned(e.a, from),
        [entryX, entryY] = turned(e.b, to),
        curve = curved && curveOf(p, e.long),
        router = curve.single && routed(curve.main, ...ends),
        // the points between the ends: the router finds its own, which are not written
        points = router ? router[1] : curved ? curve.points : p.slice(1, -1),
        written = router ? [] : points,
        // draw.io places the text along the points, which a curve does not go through: then it also needs an offset
        line = curved ? [ends[0], ...points, ends[1]] : p,
        // a text that left the border of the frame keeps a spot that is clear of it on this line, beside it if need be
        kept =
          e.moved &&
          textSpot(e, curved ? curvedLine(line) : line, scene.edges.filter(q => q !== e).map(copied), [
            Math.max(...e.text.map(t => t.length)) * 4.2 + 3,
            e.text.length * 9 + 3,
          ]),
        // the text goes on the line, at the point closest to where it is on the screen
        label = closest(curved ? curvedLine(line) : line, kept || e.labelAt),
        x = curved
          ? Math.round((closest(line, label.point).at * 2 - 1) * 1000) / 1000
          : round((label.at * 2 - 1) * 10) / 10,
        // a spot on the line is written as such; only the text of one of two arrows may be beside its own
        target = kept && Math.hypot(kept[0] - label.point[0], kept[1] - label.point[1]) > 10 ? kept : label.point,
        offset = (curved || kept) && pointAt(line, (x + 1) / 2).map((v, k) => round(target[k] - v)),
        shape = router
          ? router[0]
          : `edgeStyle=none;${curved ? 'curved=1' : around ? 'rounded=1;arcSize=60' : 'rounded=1'}`;
      const blocks = [[]];
      e.text.forEach((t, j) => {
        if (j && e.shift[j] !== e.shift[j - 1]) blocks.push([]);
        blocks.at(-1).push([t, e.isTech[j] ? 12 : isC4 ? 13.5 : 15, color]);
      });
      // In C4, an arrow of one sentence is a relationship of the library, its sentence and protocol in fields, in the lines
      // of the screen. The fields hold one of each: an arrow that gathers two sentences or more keeps its blocks
      const fields = isC4 && new Set(e.rels.map(r => r.label).filter(Boolean)).size <= 1,
        description = fields ? e.text.filter((_, j) => !e.isTech[j]).join('\n') : '',
        // without the brackets, which are of the label
        tech = fields
          ? e.text
              .filter((_, j) => e.isTech[j])
              .join('\n')
              .slice(1, -1)
          : '',
        // an empty line of the height of the space of the screen: a small font alone would leave the line as tall
        value = fields
          ? relationshipLabel(description, tech)
          : blocks.map(html).join('<div style="font-size: 1px; line-height: 8px"><br></div>'),
        id = `arrow-${i + 1}`,
        own = fields ? '' : ` id="${id}" value="${escapeXml(value)}"`,
        cell = `<mxCell${own} style="html=1;${shape};endArrow=${isC4 ? 'block;endFill=1' : 'open'};endSize=10;strokeColor=${color};strokeWidth=${isC4 ? 1.7 : 2};${e.dash || isC4 ? 'dashed=1;dashPattern=7 6;' : ''}labelBackgroundColor=#ffffff;fontFamily=${font};${fields ? `fontSize=13;fontColor=${color};metaEdit=1;` : ''}exitX=${exitX};exitY=${exitY};exitDx=0;exitDy=0;exitPerimeter=0;entryX=${entryX};entryY=${entryY};entryDx=0;entryDy=0;entryPerimeter=0;" edge="1" parent="1" source="${cellId(e.a)}" target="${cellId(e.b)}"><mxGeometry x="${x}" relative="1" as="geometry">${
          written.length
            ? `<Array as="points">${written
                .map(([x, y]) => `<mxPoint x="${round(x)}" y="${round(y)}"/>`)
                .join('')}</Array>`
            : ''
        }${offset && offset.some(v => Math.abs(v) >= 1) ? `<mxPoint x="${offset[0]}" y="${offset[1]}" as="offset"/>` : ''}</mxGeometry></mxCell>`;
      const data = {
        c4Type: 'Relationship',
        ...(tech && { c4Technology: tech }),
        ...(description && { c4Description: description }),
      };
      cells.push(fields ? object(id, value, data, cell) : cell);
    });

    legendCells(cells, vertex, place);

    return `<mxGraphModel dx="0" dy="0" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel>`;
  }

  Object.assign(editor, { drawioXml });

  document.getElementById('menu-drawio').onclick = () => {
    editor.settleDrawing();
    editor.copyText(drawioXml(), () => editor.t('msg.levelCopiedDrawio'));
  };
})(globalThis.Arc23);
