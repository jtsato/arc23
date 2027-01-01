// The C4 Model Classic style in draw.io: the copy is made of the objects of the C4 library of draw.io, with their styles,
// labels and sizes, and only takes from the model the name, technology, description, place and connections.
//
// The templates below come from the C4 library of draw.io (Sidebar-C4.js), version 33.0.9, Apache License 2.0. They are
// written as in tests/c4.drawio, the library saved by draw.io, and a test compares every object of the copy with it.
// Whatever the copy changes in a template has its reason beside it, at the word "Exception".
(Arc23 => {
  const { DRAWIO_STYLES, BOX_WIDTH, BOX_HEIGHT, c4Type, convertCloud, shapeOf, isLandscape, crossesRect, escapeXml, drawioWidth: widthOf, drawioBreaks: BREAKS, isTooWide } = Arc23;

  // ---------- the templates

  // where the library lets a person attach arrows, in the shapes with three points on each side
  const POINTS =
    'points=[[0.25,0,0],[0.5,0,0],[0.75,0,0],[1,0.25,0],[1,0.5,0],[1,0.75,0],[0.75,1,0],[0.5,1,0],[0.25,1,0],[0,0.75,0],[0,0.5,0],[0,0.25,0]];';

  // the label of a box. The sizes are the ones of the library, or smaller, in the place of a text that does not fit
  const boxLabel =
    (color, space = ' ') =>
    (tech, { name = 16, type, text = 11 } = {}) =>
      `<font style="font-size: ${name}px"><b>%c4Name%</b></font><div${type ? ` style="font-size: ${type}px"` : ''}>[%c4Type%${tech ? `:${space}%c4Technology%` : ''}]</div><br><div${text < 11 ? ` style="font-size: ${text}px"` : ''}><font style="font-size: ${text}px">${color ? `<font color="${color}">` : ''}%c4Description%</font></div>`;

  const HEXAGON = [
    [50, 0],
    [150, 0],
    [200, 85],
    [150, 170],
    [50, 170],
    [0, 85],
  ];

  // each box: its type, its size, the size of the letters of its type, its label and its style; and, from the code of the
  // shape in draw.io, its outline, the room [x, y, width, height] where it centers the text and, if it is not the first
  // outline, the one that the text stays inside of
  const BOXES = {
    person: {
      type: 'Person',
      size: [200, 180],
      font: 11,
      label: boxLabel('#cccccc'),
      style:
        'html=1;fontSize=11;dashed=0;whiteSpace=wrap;fillColor=#083F75;strokeColor=#06315C;fontColor=#ffffff;shape=mxgraph.c4.person2;align=center;metaEdit=1;points=[[0.5,0,0],[1,0.5,0],[1,0.75,0],[0.75,1,0],[0.5,1,0],[0.25,1,0],[0,0.75,0],[0,0.5,0]];resizable=0;',
      outline: [roundRect(0, 64.8, 200, 115.2, 40.5), ellipse(100, 40.5, 40.5, 40.5)],
      room: [0, 64.8, 200, 115.2],
    },
    system: {
      type: 'Software System',
      size: [240, 120],
      font: 12,
      label: boxLabel('#cccccc'),
      style: `rounded=1;whiteSpace=wrap;html=1;labelBackgroundColor=none;fillColor=#1061B0;fontColor=#ffffff;align=center;arcSize=10;strokeColor=#0D5091;metaEdit=1;resizable=0;roundedPerimeter=1;${POINTS}`,
      outline: [roundRect(0, 0, 240, 120, 12)],
    },
    external: {
      type: 'Software System',
      size: [240, 120],
      font: 12,
      label: boxLabel('#cccccc'),
      style: `rounded=1;whiteSpace=wrap;html=1;labelBackgroundColor=none;fillColor=#8C8496;fontColor=#ffffff;align=center;arcSize=10;strokeColor=#736782;metaEdit=1;resizable=0;roundedPerimeter=1;${POINTS}`,
      outline: [roundRect(0, 0, 240, 120, 12)],
    },
    container: {
      type: 'Container',
      size: [240, 120],
      font: 11,
      label: boxLabel('#E6E6E6'),
      style: `rounded=1;whiteSpace=wrap;html=1;fontSize=11;labelBackgroundColor=none;fillColor=#23A2D9;fontColor=#ffffff;align=center;arcSize=10;strokeColor=#0E7DAD;metaEdit=1;resizable=0;roundedPerimeter=1;${POINTS}`,
      outline: [roundRect(0, 0, 240, 120, 12)],
    },
    data: {
      type: 'Container',
      size: [240, 120],
      font: 12,
      label: boxLabel('#E6E6E6', '&nbsp;'),
      style:
        'shape=cylinder3;size=15;whiteSpace=wrap;html=1;boundedLbl=1;rounded=0;labelBackgroundColor=none;fillColor=#23A2D9;fontSize=12;fontColor=#ffffff;align=center;strokeColor=#0E7DAD;metaEdit=1;points=[[0.5,0,0],[1,0.25,0],[1,0.5,0],[1,0.75,0],[0.5,1,0],[0,0.75,0],[0,0.5,0],[0,0.25,0]];resizable=0;',
      outline: [[...ellipse(120, 15, 120, 15, 180, 360), ...ellipse(120, 105, 120, 15, 0, 180)]],
      room: [0, 30, 240, 85.5],
    },
    microservice: {
      type: 'Container',
      size: [200, 170],
      font: 12,
      label: boxLabel('#E6E6E6', '&nbsp;'),
      style:
        'shape=hexagon;size=50;perimeter=hexagonPerimeter2;whiteSpace=wrap;html=1;fixedSize=1;rounded=1;labelBackgroundColor=none;fillColor=#23A2D9;fontSize=12;fontColor=#ffffff;align=center;strokeColor=#0E7DAD;metaEdit=1;points=[[0.5,0,0],[1,0.25,1],[1,0.5,0],[1,0.75,1],[0.5,1,0],[0,0.75,1],[0,0.5,0],[0,0.25,1]];resizable=0;',
      outline: [roundCorners(HEXAGON)],
    },
    bus: {
      type: 'Container',
      size: [240, 120],
      font: 12,
      label: boxLabel('#E6E6E6', '&nbsp;'),
      style:
        'shape=cylinder3;size=15;direction=south;whiteSpace=wrap;html=1;boundedLbl=1;rounded=0;labelBackgroundColor=none;fillColor=#23A2D9;fontSize=12;fontColor=#ffffff;align=center;strokeColor=#0E7DAD;metaEdit=1;points=[[0.5,0,0],[1,0.25,0],[1,0.5,0],[1,0.75,0],[0.5,1,0],[0,0.75,0],[0,0.5,0],[0,0.25,0]];resizable=0;',
      outline: [[...ellipse(225, 60, 15, 60, -90, 90), ...ellipse(15, 60, 15, 60, 90, 270)]],
      room: [4.5, 0, 205.5, 120],
      // without the lid, at the right
      inside: [...ellipse(225, 60, 15, 60, 270, 90), ...ellipse(15, 60, 15, 60, 90, 270)],
      turned: true,
    },
    web: {
      type: 'Container',
      size: [240, 160],
      font: 12,
      label: boxLabel('#E6E6E6', '&nbsp;'),
      style:
        'shape=mxgraph.c4.webBrowserContainer2;whiteSpace=wrap;html=1;boundedLbl=1;rounded=0;labelBackgroundColor=none;strokeColor=#118ACD;fillColor=#23A2D9;strokeColor=#118ACD;strokeColor2=#0E7DAD;fontSize=12;fontColor=#ffffff;align=center;metaEdit=1;points=[[0.5,0,0],[1,0.25,0],[1,0.5,0],[1,0.75,0],[0.5,1,0],[0,0.75,0],[0,0.5,0],[0,0.25,0]];resizable=0;',
      outline: [roundRect(0, 0, 240, 160, 8)],
      // draw.io centers the text in the whole shape: what is above the bar of the browser is left free below too
      room: [0, 24, 240, 112],
      inside: roundRect(5, 22, 230, 133, 8),
    },
    mobile: {
      type: 'Container',
      size: [240, 160],
      font: 12,
      label: boxLabel('#E6E6E6', '&nbsp;'),
      style:
        'shape=mxgraph.c4.mobileDeviceContainer;whiteSpace=wrap;html=1;boundedLbl=1;rounded=0;labelBackgroundColor=none;fillColor=#23A2D9;strokeColor=#118ACD;strokeColor2=#0E7DAD;fontSize=12;fontColor=#ffffff;align=center;metaEdit=1;points=[[0.5,0,0],[1,0.25,0],[1,0.5,0],[1,0.75,0],[0.5,1,0],[0,0.75,0],[0,0.5,0],[0,0.25,0]];resizable=0;',
      outline: [roundRect(0, 0, 240, 160, 12)],
      room: [24, 8, 192, 144],
      inside: roundRect(24, 8, 192, 144, 4),
    },
    console: {
      type: 'Container',
      size: [240, 120],
      font: 12,
      label: boxLabel('#E6E6E6', '&nbsp;'),
      style: `shape=mxgraph.c4.consoleAppContainer;whiteSpace=wrap;html=1;boundedLbl=1;labelBackgroundColor=none;fillColor=#23A2D9;fontSize=12;fontColor=#ffffff;align=center;metaEdit=1;resizable=0;strokeColor=#0E7DAD;strokeColor2=#ffffff;${POINTS}`,
      outline: [roundRect(0, 0, 240, 120, 12)],
      room: [0, 22, 240, 98],
    },
    blob: {
      type: 'Container',
      size: [240, 120],
      font: 12,
      label: boxLabel('#E6E6E6', '&nbsp;'),
      style:
        'shape=mxgraph.c4.blobStoreContainer;size=10;taper=0.1;whiteSpace=wrap;html=1;boundedLbl=1;labelBackgroundColor=none;fillColor=#23A2D9;fontSize=12;fontColor=#ffffff;align=center;metaEdit=1;resizable=0;strokeColor=#0E7DAD;points=[[0.5,0,0],[1,0.1,0],[0.975,0.25,0],[0.95,0.5,0],[0.925,0.75,0],[0.5,1,0],[0.075,0.75,0],[0.05,0.5,0],[0.025,0.25,0],[0,0.1,0]];',
      outline: [[...ellipse(120, 10, 120, 10, 180, 360), ...ellipse(120, 110, 96, 10, 0, 180)]],
      room: [24, 20, 192, 90],
    },
    files: {
      type: 'Container',
      size: [240, 130],
      font: 12,
      label: boxLabel('#E6E6E6', '&nbsp;'),
      style:
        'shape=folder;tabWidth=80;tabHeight=14;tabPosition=left;rounded=1;absoluteArcSize=1;arcSize=12;whiteSpace=wrap;html=1;boundedLbl=1;labelBackgroundColor=none;fillColor=#23A2D9;fontSize=12;fontColor=#ffffff;align=center;metaEdit=1;resizable=0;strokeColor=#0E7DAD;points=[[0,0,0,46,0],[0.5,0,0,0,14],[0.75,0,0,0,14],[1,0.25,0],[1,0.5,0],[1,0.75,0],[0.75,1,0],[0.5,1,0],[0.25,1,0],[0,0.75,0],[0,0.5,0],[0,0.25,0]];',
      outline: [roundRect(0, 14, 240, 116, 6), roundRect(0, 0, 80, 20, 6)],
      room: [0, 14, 240, 116],
    },
    component: {
      type: 'Component',
      size: [240, 120],
      font: 12,
      label: boxLabel(''),
      style: `rounded=1;whiteSpace=wrap;html=1;labelBackgroundColor=none;fillColor=#63BEF2;fontColor=#ffffff;align=center;arcSize=6;strokeColor=#2086C9;metaEdit=1;resizable=0;roundedPerimeter=1;${POINTS}`,
      outline: [roundRect(0, 0, 240, 120, 7.2)],
    },
  };

  const BOUNDARY = {
    label:
      '<font style="font-size: 16px"><b><div style="text-align: left">%c4Name%</div></b></font><div style="text-align: left">[%c4Application%]</div>',
    style: `rounded=1;fontSize=11;whiteSpace=wrap;html=1;dashed=1;arcSize=20;fillColor=none;strokeColor=#666666;fontColor=#333333;labelBackgroundColor=none;align=left;verticalAlign=bottom;labelBorderColor=none;spacingTop=0;spacing=10;dashPattern=8 4;metaEdit=1;rotatable=0;perimeter=rectanglePerimeter;noLabel=0;labelPadding=0;allowArrows=0;connectable=0;expand=0;recursiveResize=0;editable=1;pointerEvents=0;absoluteArcSize=1;${POINTS}`,
  };

  // the library has three labels, one of them empty
  const line = text => `<div style="text-align: center">${text}</div>`,
    DESCRIPTION = line('<b>%c4Description%</b>'),
    TECHNOLOGY = line('[%c4Technology%]'),
    RELATIONSHIP = {
      label: (description, tech) =>
        description && tech
          ? `<div style="text-align: left">${DESCRIPTION}${TECHNOLOGY}</div>`
          : description
            ? `<div style="text-align: left">${DESCRIPTION}`
            : tech
              ? // Exception: the library has no arrow with only a technology
                `<div style="text-align: left">${TECHNOLOGY}</div>`
              : '',
      style:
        'endArrow=blockThin;html=1;fontSize=10;fontColor=#404040;strokeWidth=1;endFill=1;strokeColor=#828282;elbow=vertical;metaEdit=1;endSize=14;startSize=14;jumpStyle=arc;jumpSize=16;rounded=0;edgeStyle=orthogonalEdgeStyle;defaultLabelBackgroundColor=page;labelPadding=0 4;curved=1;libavoidRouting=1;libavoidLanes=1;',
    };

  // the types are the ones of the library, which gives the title of a System Context the one of a boundary
  const TITLE = {
    types: { 'System Context': 'ContainerScopeBoundary', 'System Landscape': 'ContainerScopeBoundary', Containers: 'ContainerDiagramTitle', Components: 'ContainerDiagramTitle' },
    size: [260, 40],
    label:
      '<font style="font-size: 16px"><b><div style="text-align: left">%c4Name%</div></b></font><div style="text-align: left">%c4Description%</div>',
    style: `text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=top;whiteSpace=wrap;rounded=0;metaEdit=1;allowArrows=0;resizable=1;rotatable=0;connectable=0;recursiveResize=0;expand=0;pointerEvents=0;${POINTS}`,
  };

  // a table with a row for each type
  const LEGEND = {
    size: [180, 210],
    row: 30,
    rows: [
      ['Person', '#083F75'],
      ['Software System', '#1061B0'],
      ['Container', '#23A2D9'],
      ['Component', '#63BEF2'],
      ['External Person', '#6C6477'],
      ['External Software System', '#8C8496'],
    ],
    style:
      'shape=table;startSize=30;container=1;collapsible=0;childLayout=tableLayout;fontSize=16;align=left;verticalAlign=top;fillColor=none;strokeColor=none;fontColor=#4D4D4D;fontStyle=1;spacingLeft=6;spacing=0;resizable=0;',
    rowStyle:
      'shape=tableRow;horizontal=0;startSize=0;swimlaneHead=0;swimlaneBody=0;strokeColor=inherit;top=0;left=0;bottom=0;right=0;collapsible=0;dropTarget=0;fillColor=none;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;fontSize=12;',
    cellStyle: color =>
      `shape=partialRectangle;html=1;whiteSpace=wrap;connectable=0;strokeColor=inherit;overflow=hidden;fillColor=${color};top=0;left=0;bottom=0;right=0;pointerEvents=1;fontSize=12;align=left;fontColor=#FFFFFF;gradientColor=none;spacingLeft=10;spacingRight=4;`,
  };

  // ---------- which template each box takes

  // the container of the library for each generic type, and for a product of a cloud with the generic type it corresponds to
  const CONTAINERS = {
    service: 'microservice',
    worker: 'console',
    web: 'web',
    mobile: 'mobile',
    database: 'data',
    nosql: 'data',
    warehouse: 'data',
    cache: 'data',
    queue: 'bus',
    streaming: 'bus',
    files: 'files',
  };
  // for a product that Change cloud does not know, as one of a cloud that a team adds
  const BY_SHAPE = { service: 'microservice', web: 'web', mobile: 'mobile', database: 'data', queue: 'bus', folder: 'files' };

  // the generic type that a type corresponds to, as the table of clouds/equivalences says; nothing for the ones not there
  const known = new Map(),
    genericOf = kind => {
      if (!known.has(kind)) known.set(kind, convertCloud(`a = ${kind} "A"`, '').changed[0]?.to);
      return known.get(kind);
    };

  function templateOf(model, n) {
    const type = c4Type(model, n),
      shape = shapeOf(n.kind);
    if (type === 'Person') return BOXES.person;
    if (type === 'External System') return BOXES.external;
    if (n.kind === 'system') return BOXES.system;
    // a part of a service, or one drawn on its own, outside any system
    if (type === 'Component' || (type !== 'Container' && shape === 'component')) return BOXES.component;
    // the storage of objects corresponds to generic files, and the library has a shape for each of the two
    if (shape === 'bucket') return BOXES.blob;
    const generic = Object.hasOwn(CONTAINERS, n.kind) ? n.kind : genericOf(n.kind);
    return BOXES[(generic ? CONTAINERS[generic] : n.kind !== 'function' && BY_SHAPE[shape]) || 'container'];
  }

  // ---------- outlines, in the pixels of the shape

  // Every place of a box, 204 x 158 on the screen, takes the largest shape of the library, 240 px wide
  const SCALE = 240 / BOX_WIDTH;

  function ellipse(cx, cy, rx, ry, from = 0, to = 360) {
    return Array.from({ length: 49 }, (_, i) => {
      const t = ((from + ((to - from) * i) / 48) * Math.PI) / 180;
      return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
    });
  }
  function roundRect(x, y, w, h, r) {
    return [
      ...ellipse(x + w - r, y + r, r, r, -90, 0),
      ...ellipse(x + w - r, y + h - r, r, r, 0, 90),
      ...ellipse(x + r, y + h - r, r, r, 90, 180),
      ...ellipse(x + r, y + r, r, r, 180, 270),
    ];
  }
  // as draw.io rounds the corners of a polygon: a curve from 10 px before each corner to 10 px after it
  function roundCorners(points) {
    return points.flatMap((c, i) => {
      const towards = q => {
          const d = Math.hypot(q[0] - c[0], q[1] - c[1]);
          return [0, 1].map(k => c[k] + ((q[k] - c[k]) * 10) / d);
        },
        a = towards(points.at(i - 1)),
        b = towards(points[(i + 1) % points.length]);
      return Array.from({ length: 9 }, (_, j) => {
        const t = j / 8;
        return [0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * c[k] + t * t * b[k]);
      });
    });
  }
  const sidesOf = outlines => outlines.flatMap(p => p.map((a, i) => [a, p[(i + 1) % p.length]]));

  // Where an arrow that ends on a side of the place of a box meets the outline of its shape, which is smaller: straight in
  // from that side. The arrows of a side keep their order, so that none crosses another one there, and the stretches in
  // right angles stay so. If that passes beside the shape, the nearest point of the outline
  function meets(template, [x, y]) {
    const [w, h] = template.size,
      [dx, dy] = [(BOX_WIDTH * SCALE - w) / 2, (BOX_HEIGHT * SCALE - h) / 2],
      // how far the point is from each side, and the way in from it
      [, [ux, uy]] = [
        [Math.abs(x + dx), [1, 0]],
        [Math.abs(w + dx - x), [-1, 0]],
        [Math.abs(y + dy), [0, 1]],
        [Math.abs(h + dy - y), [0, -1]],
      ].reduce((a, b) => (b[0] < a[0] ? b : a));
    let first = Infinity,
      near = [Infinity];
    for (const [a, b] of sidesOf(template.outline)) {
      // the coordinate across the way in, and the one along it
      const across = p => (ux ? p[1] - y : p[0] - x),
        along = p => (p[0] - x) * ux + (p[1] - y) * uy,
        [s, t] = [across(a), across(b)];
      if (s > 0 !== t > 0) first = Math.min(first, along(a) + ((along(b) - along(a)) * s) / (s - t));
      const [sx, sy] = [b[0] - a[0], b[1] - a[1]],
        u = Math.max(0, Math.min(1, ((x - a[0]) * sx + (y - a[1]) * sy) / (sx * sx + sy * sy || 1))),
        q = [a[0] + u * sx, a[1] + u * sy],
        d = Math.hypot(q[0] - x, q[1] - y);
      if (d < near[0]) near = [d, q];
    }
    return first < Infinity ? [x + ux * first, y + uy * first] : near[1];
  }

  // ---------- the texts of a box in its shape

  // draw.io only breaks lines between words and after a hyphen, and not at the space after "Container:"
  const wordsOf = text => text.split(/[ \n\t]+|(?<=-)/),
    // the width of each line of a text in a column
    linesOf = (text, size, width, weight) => {
      const lines = [];
      let line = '';
      for (const word of wordsOf(text)) {
        const longer = line && !line.endsWith('-') ? `${line} ${word}` : line + word;
        if (line && widthOf(longer, size, weight) > width) {
          lines.push(widthOf(line, size, weight));
          line = word;
        } else line = longer;
      }
      if (line) lines.push(widthOf(line, size, weight));
      return lines;
    };

  // the width that an outline leaves between two heights, for a text centered at cx
  function widthBetween(outline, cx, y0, y1) {
    let half = cx;
    for (const y of [y0, (y0 + y1) / 2, y1]) {
      const hits = [];
      for (const [[ax, ay], [bx, by]] of sidesOf([outline]))
        if (ay > y !== by > y) hits.push(Math.abs(ax + ((bx - ax) * (y - ay)) / (by - ay) - cx));
      half = Math.min(half, hits.length ? Math.min(...hits) : 0);
    }
    return 2 * half;
  }

  // The sizes of the name, of the type and of the description, and the room at each side of the text. They are the ones of
  // the library where the text fits, and only what does not fit gets smaller. draw.io breaks the lines at the width of the
  // shape: where its sides come in, as in a hexagon, the text needs a narrower column
  function fit(template, name, type, description) {
    const [x0, y0, w, h] = template.room ?? [0, 0, ...template.size],
      { font, inside = template.outline[0] } = template,
      GAP = 6,
      cache = new Map();
    // the lines of the three texts and the height of the block, for a column
    const lines = (text, size, width, weight) => {
      const key = [text, size, width, weight].join('|');
      if (!cache.has(key)) cache.set(key, linesOf(text, size, width, weight));
      return cache.get(key);
    };
    const fitsIn = (sizes, width) => {
      const rows = [
          ...lines(name, sizes.name, width, 'bold').map(l => [l, Math.max(sizes.name, font) * 1.2]),
          ...lines(type, sizes.type, width).map(l => [l, sizes.type * 1.2]),
          [0, font * 1.2],
          ...lines(description, sizes.text, width).map(l => [l, (sizes.text < 11 ? sizes.text : font) * 1.2]),
        ],
        height = rows.reduce((s, r) => s + r[1], 0);
      if (height > h - 2 || rows.some(([wide]) => wide > width)) return false;
      let y = y0 + (h - height) / 2;
      return rows.every(([wide, tall]) => {
        y += tall;
        return !wide || wide + 2 * GAP <= widthBetween(inside, x0 + w / 2, y - tall, y);
      });
    };
    // a word that barely fits in a line may go to the next one or not: the text has to fit both ways
    const fits = (sizes, width) => fitsIn(sizes, width) && fitsIn(sizes, width + 1.5);
    const steps = (max, min) => Array.from({ length: max - min + 1 }, (_, i) => max - i),
      options = steps(16, 4)
        .flatMap(name => steps(font, 5).flatMap(type => steps(11, 5).map(text => ({ name, type, text }))))
        // the letters that lose the most count the most, so that the three get smaller together
        .map(o => ({ ...o, loss: (16 - o.name) ** 2 / 2 + 2 * (font - o.type) ** 2 + 2 * (11 - o.text) ** 2 }))
        .sort((a, b) => a.loss - b.loss),
      rooms = Array.from({ length: 12 }, (_, i) => 4 * i);
    // draw.io takes a pixel from each side of the column
    for (const { loss, ...sizes } of options)
      for (const room of rooms) if (fits(sizes, w - 2 - 2 * room)) return { ...sizes, type: sizes.type < font ? sizes.type : 0, room };
    // nothing fits, as with a word of a hundred letters: the smallest ones
    return { name: 4, type: 5, text: 5, room: 0 };
  }

  // the style of a template with other values; null takes a key away
  const changed = (style, values) =>
    style
      .split(';')
      .filter(v => v && !(v.split('=')[0] in values))
      .concat(Object.entries(values).flatMap(([k, v]) => (v === null ? [] : [`${k}=${v}`])))
      .join(';') + ';';

  // Exception: a word of a name wider than its boundary is broken, which the library leaves whole
  const breaking = label => label.replace('text-align: left', '$&' + BREAKS);

  // ---------- the copy

  Object.assign(DRAWIO_STYLES, {
    'c4-classic': {
      scale: SCALE,
      frame(id, { scene, model, node, lines }, { vertex, round }) {
        const [x0, y0, x1, y1] = scene.frame,
          // Exception: the library has no boundary of a company. The one of a system takes the word
          type = node.id ? templateOf(model, node).type : c4Type(model, node),
          // the title is at the corner, as in the library: the name and, under it, the type, which may be the wider one
          wide = Math.max(widthOf(node.title, 16, 'bold'), widthOf(`[${type}]`, 11)),
          corner = [x0, y1 - 50 / SCALE, x0 + (20 + wide) / SCALE, y1],
          crossed = rect => lines.some(p => crossesRect(p, rect)),
          // in lines, the name is as high as on the screen, and as wide as the frame or, beside an arrow, as on the screen
          { titleLines, titleBox } = scene,
          isBeside = !!titleLines && crossed([x0, titleBox[1], x1, y1]),
          moved = titleLines ? isBeside : scene.titleAt !== null && crossed(corner),
          room = isBeside ? (titleBox[2] - titleBox[0]) * SCALE : (x1 - x0) * SCALE - 20,
          isWide = !!titleLines && isTooWide(node.title, 16, room);
        vertex(
          id,
          isWide ? breaking(BOUNDARY.label) : BOUNDARY.label,
          changed(BOUNDARY.style, {
            // Exception: the library stops arrows from attaching to a boundary, and Arc23 has arrows to it
            allowArrows: null,
            connectable: null,
            // Exception: moving the boundary takes its boxes along, and nothing folds it
            container: 1,
            collapsible: 0,
            // Exception: under an arrow the title could not be read, so it goes to the clear spot of the screen. In
            // lines, it is there as wide as on the screen
            ...(moved && {
              spacingLeft: Math.max(0, round((scene.titleAt - x0) * SCALE - 10)),
              // in the middle of the height of the one of the screen: half of its 32 px, and the spacing of the library
              spacingBottom: Math.max(0, Math.round((y1 - scene.titleBase - scene.style.frame.title.middle) * SCALE - 16 - 10)),
            }),
            ...(isBeside && { spacingRight: Math.max(0, round((x1 - titleBox[2]) * SCALE - 10)) }),
          }),
          [x0, y0, x1 - x0, y1 - y0],
          '1',
          {
            c4Name: node.title,
            c4Type: type === 'Software System' || !node.id ? 'SystemScopeBoundary' : 'ContainerScopeBoundary',
            c4Application: type,
            // not in the label, which has no place for it, but in the fields that a double click edits
            ...(node.tech && { c4Technology: node.tech }),
          },
        );
      },
      // Exception: the library has no boundary of a domain. The one of a system takes the word, as for the company
      domain({ name, rect: [x0, y0, x1, y1], at, box }, id, parent, { scene, lines }, { vertex, round }) {
        const wide = Math.max(widthOf(name, 16, 'bold'), widthOf('[Domain]', 11)),
          corner = [x0, y1 - 50 / SCALE, Math.min(x1, x0 + (20 + wide) / SCALE), y1],
          // at the corner, as in the library, or where it is on the screen when an arrow goes over the corner
          moved = at > x0 + scene.style.domain.margins[0] && lines.some(p => crossesRect(p, corner)),
          start = moved ? box[0] : x0 + 10 / SCALE;
        vertex(
          id,
          isTooWide(name, 16, (x1 - start) * SCALE - 10) ? breaking(BOUNDARY.label) : BOUNDARY.label,
          changed(BOUNDARY.style, {
            // Exception: moving the boundary takes its boxes along, and nothing folds it
            container: 1,
            collapsible: 0,
            ...(moved && { spacingLeft: round((start - x0) * SCALE - 10) }),
          }),
          [x0, y0, x1 - x0, y1 - y0],
          parent,
          { c4Name: name, c4Type: 'SystemScopeBoundary', c4Application: 'Domain' },
        );
      },
      box(n, id, parent, { model }, { vertex }) {
        const template = templateOf(model, n),
          [w, h] = template.size.map(v => v / SCALE),
          // Exception: a person and a system of the library have no technology in the label, and a container always has it.
          // Here each one has it when the model does: an empty one would leave [Container: ]
          tech = !!n.tech,
          space = /:&nbsp;/.test(template.label(true)) ? '\u00a0' : ' ',
          description = n.description === n.tech ? '' : n.description,
          { room, ...sizes } = fit(
            template,
            n.title,
            `[${template.type}${tech ? `:${space}${n.tech}` : ''}]`,
            description,
          );
        vertex(
          id,
          template.label(tech, sizes),
          // Exception: room at the sides of a text that would touch the outline, or go over it. The library breaks the lines
          // at the width of the shape, even in a hexagon
          room ? changed(template.style, { spacingLeft: room, spacingRight: room }) : template.style,
          [n.x + (BOX_WIDTH - w) / 2, n.y + (BOX_HEIGHT - h) / 2, w, h],
          parent,
          {
            c4Name: n.title,
            c4Type: template.type,
            ...(tech && { c4Technology: n.tech }),
            c4Description: description,
          },
        );
      },
      arrow: () => ({ color: '#404040', size: 10, techSize: 10 }),
      // Exception: the arrow keeps the way of Arc23, with its points written, so that it goes over no box and no text. The
      // routers of the library would find another one. In right angles its corners are round, more around a box when
      // the arrows are curved, and a curve stays a curve
      arrowStyle: way =>
        changed(
          RELATIONSHIP.style,
          Object.fromEntries([
            ...['curved', 'libavoidRouting', 'libavoidLanes', 'edgeStyle'].map(k => [k, null]),
            ...way.split(';').map(v => v.split('=')),
          ]),
        ),
      relationship: (description, tech) => ({
        label: RELATIONSHIP.label(description, tech),
        data: {
          c4Type: 'Relationship',
          ...(tech && { c4Technology: tech }),
          ...(description && { c4Description: description }),
        },
      }),
      meets: (model, n, point) => meets(templateOf(model, n), point),
      turned: (model, n, [x, y]) => (templateOf(model, n).turned ? [y, 1 - x] : null),

      // the title of the diagram below the drawing and, at its right, the legend, in the place of the ones of the images
      below({ model, level }, [x, y, width], { vertex, add }) {
        const node = level && model.nodes.get(level),
          kind = !level ? (isLandscape(model) ? 'System Landscape' : 'System Context') : node.kind === 'system' ? 'Containers' : 'Components',
          name = [`[${kind}]`, level ? node.title : model.title].filter(Boolean).join(' '),
          description = (node && node.description) || '',
          [legendWidth, legendHeight] = LEGEND.size,
          // on one line, if the drawing leaves room for it beside the legend
          whole = Math.ceil(Math.max(widthOf(name, 16, 'bold'), widthOf(description, 12))) + 12,
          room = Math.max(TITLE.size[0], width - legendWidth - 40),
          // the page has no end: the title is as wide as its widest word, and its label stays the one of the library
          widest = Math.ceil(Math.max(...wordsOf(name).map(w => widthOf(w, 16, 'bold')))) + 12,
          titleWidth = Math.max(TITLE.size[0], Math.min(whole, room), widest),
          height = linesOf(name, 16, titleWidth - 8, 'bold').length * 20 + linesOf(description, 12, titleWidth - 8).length * 15 + 6,
          place = ([x, y, w, h]) => [x, y, w, h].map(v => v / SCALE);
        vertex('title', TITLE.label, TITLE.style, place([x, y, titleWidth, Math.max(TITLE.size[1], height)]), '1', {
          c4Name: name,
          c4Type: TITLE.types[kind],
          c4Description: description,
        });
        const left = Math.max(x + width - legendWidth, x + titleWidth + 40),
          geometry = y => `<mxGeometry${y} width="${legendWidth}" height="${LEGEND.row}" as="geometry"`;
        const cell = (id, value, style, parent, inside) =>
          add(
            `<mxCell id="${id}" value="${value}" style="${escapeXml(style)}" vertex="1" parent="${parent}">${inside}</mxCell>`,
          );
        const round = v => Math.round(v * 10) / 10;
        cell(
          'legend',
          'Legend',
          LEGEND.style,
          '1',
          `<mxGeometry x="${round(left)}" y="${round(y)}" width="${legendWidth}" height="${legendHeight}" as="geometry"/>`,
        );
        LEGEND.rows.forEach(([text, color], i) => {
          cell(`legend-row-${i + 1}`, '', LEGEND.rowStyle, 'legend', geometry(` y="${(i + 1) * LEGEND.row}"`) + '/>');
          cell(
            `legend-${i + 1}`,
            text,
            LEGEND.cellStyle(color),
            `legend-row-${i + 1}`,
            `${geometry('')}><mxRectangle width="${legendWidth}" height="${LEGEND.row}" as="alternateBounds"/></mxGeometry>`,
          );
        });
      },
    },
  });
})(globalThis.Arc23);
