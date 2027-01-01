// The C4 Model style in draw.io, with the objects and shapes of the C4 library of draw.io.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, shapeOf, c4Type } = Arc23;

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
    // a name in lines may have a word wider than the boundary, which draw.io would leave whole
    BREAKS = '; overflow-wrap: anywhere',
    boundaryLabel = (tech, breaks) =>
      `<font style="font-size: 16px"><b><div style="text-align: left${breaks ? BREAKS : ''}">%c4Name%</div></b></font><div style="text-align: left">[%c4Application%${tech ? ': %c4Technology%' : ''}]</div>`,
    relationshipLabel = (description, tech) => {
      const line = t => `<div style="text-align: center">${t}</div>`,
        lines = (description ? line('<b>%c4Description%</b>') : '') + (tech ? line('[%c4Technology%]') : '');
      return lines && `<div style="text-align: left">${lines}</div>`;
    };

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
    // whether a word of a bold name is wider than its room
    isTooWide = (name, size, width) => words(name).some(word => widthOf(word, size, 'bold') > width),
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
  // wide for the shape, for a description too long for it, and for a name that leaves no room for the others
  function sizesOf(name, type, description, [width, height]) {
    const kind = fitting(type, 11, width),
      most = fitting(description, 11, width),
      // with the blank line above the description
      fits = (title, text) =>
        heightOf(name, title, width, 'bold') +
          heightOf(type, kind, width) +
          11 * 1.2 +
          heightOf(description, text, width) <=
        height;
    let title = fitting(name, 16, width, 'bold'),
      text = most;
    if (!fits(title, Math.min(most, 6))) while (title > 10 && !fits(title, Math.min(most, 9))) title = Math.max(10, title - 0.5);
    while (text > 6 && !fits(title, text)) text = Math.max(6, text - 0.5);
    return [title, kind, text];
  }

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

  // C4 Model Classic measures its texts with the same letters
  Arc23.drawioWidth = widthOf;
  Object.assign(Arc23, { drawioBreaks: BREAKS, isTooWide });

  Object.assign((Arc23.DRAWIO_STYLES ??= {}), {
    c4: {
      font: 'Helvetica',
      // the shapes that take the color of their outer line apart. The browser keeps the one of the library
      outlined: ['mobile'],
      frame(id, { scene, model, node, paintOf }, { vertex, round }) {
        const [x0, y0, x1, y1] = scene.frame,
          color = paintOf(node.id).frame,
          type = c4Type(model, node),
          // the boundary of the library, which writes its own title, at the bottom left. It has boundaries of a system
          // and of a container: a component takes the latter. Left out: what would stop arrows from attaching to it
          indent = scene.titleAt === null ? 0 : round(scene.titleAt - x0 - 10),
          // in lines, the title keeps to the width that it has on the screen
          narrower = scene.titleLines ? `;spacingRight=${Math.max(0, round(x1 - scene.titleBox[2] - 10))}` : '';
        vertex(
          id,
          boundaryLabel(node.tech, scene.titleLines && isTooWide(node.title, 16, scene.titleBox[2] - scene.titleBox[0])),
          `rounded=1;absoluteArcSize=1;arcSize=20;whiteSpace=wrap;dashed=1;dashPattern=8 4;fillColor=none;strokeColor=${color};strokeWidth=2;fontColor=${color};fontSize=11;labelBackgroundColor=none;align=left;verticalAlign=bottom;spacing=10;spacingLeft=${indent}${narrower};metaEdit=1;rotatable=0;expand=0;recursiveResize=0;container=1;collapsible=0;pointerEvents=0`,
          [x0, y0, x1 - x0, y1 - y0],
          '1',
          {
            c4Name: node.title,
            // Exception: the library has no boundary of a company. The one of a system takes the word
            c4Type: type.endsWith('System') || type === 'Enterprise' ? 'SystemScopeBoundary' : 'ContainerScopeBoundary',
            c4Application: type,
            ...(node.tech && { c4Technology: node.tech }),
          },
        );
      },
      // Exception: the library has no boundary of a domain. The one of a system takes the word, as for the company
      domain({ name, rect: [x0, y0, x1, y1], at }, id, parent, { theme }, { vertex, round }) {
        vertex(
          id,
          boundaryLabel('', isTooWide(name, 16, x1 - at - 10)),
          `rounded=1;absoluteArcSize=1;arcSize=20;whiteSpace=wrap;dashed=1;dashPattern=8 4;fillColor=none;strokeColor=${theme.line};strokeWidth=1;fontColor=${theme.line};fontSize=11;labelBackgroundColor=none;align=left;verticalAlign=bottom;spacing=10;spacingLeft=${Math.max(0, round(at - x0 - 10))};metaEdit=1;rotatable=0;expand=0;recursiveResize=0;container=1;collapsible=0;pointerEvents=0`,
          [x0, y0, x1 - x0, y1 - y0],
          parent,
          { c4Name: name, c4Type: 'SystemScopeBoundary', c4Application: 'Domain' },
        );
      },
      box(n, id, parent, { model, paintOf }, { vertex }) {
        const colors = paintOf(n.id),
          kind = shapeOf(n.kind),
          [shape, [dx, dy] = [0, 0]] = SHAPES[kind] || [BLOCK],
          outer = this.outlined.includes(kind) ? `;strokeColor2=${colors.stroke}` : '',
          type = c4Type(model, n),
          description = n.description === n.tech ? '' : n.description,
          sizes = sizesOf(
            n.title,
            `[${type}${n.tech ? ': ' + n.tech : ''}]`,
            description,
            ROOM[kind] || [BOX_WIDTH - 10, BOX_HEIGHT],
          );
        vertex(
          id,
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
      },
      arrow: () => ({ color: '#4a4a4a', width: 1.7, head: 'block;endFill=1', size: 13.5, dashed: true }),
      relationship: (description, tech) => ({
        label: relationshipLabel(description, tech),
        data: {
          c4Type: 'Relationship',
          ...(tech && { c4Technology: tech }),
          ...(description && { c4Description: description }),
        },
      }),
      onOutline: (kind, point, w, h) => (shapeOf(kind) === 'bucket' ? onBucket(point, w, h) : null),
      // the queue is a cylinder lying down, and draw.io turns its points along with it: the style takes them unturned
      turned: (model, { kind }, [x, y]) => (shapeOf(kind) === 'queue' ? [y, 1 - x] : null),
      legendShape: shape => {
        const [style, smaller = [0, 0]] = SHAPES[shape] || [BLOCK];
        return [style, smaller];
      },
    },
  });
})(globalThis.Arc23);
