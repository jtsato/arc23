// Exports the level to draw.io, with editable shapes and attached arrows. It is one way: there is no reading back.
(Arc23 => {
  const {
    BOX_WIDTH,
    BOX_HEIGHT,
    escapeXml,
    iconSvg,
    legendIconSvg,
    boxLines,
    fitFontSize,
    densify,
    roundCorners,
    themeColors,
    legendParts,
    textSpot,
    copySpots,
    emWidth,
    DRAWIO_STYLES,
    frameOwner,
  } = Arc23;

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

  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    isStraight = p => {
      const [a, b] = [p[0], p[p.length - 1]],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return p.every(q => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / length < 1);
    },
    // around a box, a curved arrow is not a curve: it goes in right angles with round corners
    goesAround = e => {
      if (!e.long) return false;
      const p = densify(roundCorners(e.elbow, 30));
      return p.length === e.pts.length && p.every((q, i) => Math.hypot(q[0] - e.pts[i][0], q[1] - e.pts[i][1]) < 0.5);
    };

  // A curve of the drawing is made of S shaped bends, which leave and arrive along the main direction, and of straight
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
    // share says what a straight stretch too short for both of its points does: it has none, or the two divide it
    const pointsWith = share =>
      quarter.flatMap((d, i) => {
        const [a, b] = [ends[i], ends[i + 1]];
        if (d) return [along(a, d), along(b, -d)];
        // a long straight stretch needs a point after the bend before it and one before the next bend, or it is cut short
        const [before = 0, after = 0] = [quarter[i - 1], quarter[i + 1]];
        const part = Math.abs(b[main] - a[main]) / Math.abs(before + after);
        if (part < 1 && !share) return [];
        const k = Math.min(1, part);
        return [...(before ? [along(a, before * k)] : []), ...(after ? [along(b, -after * k)] : [])];
      });
    // with none, the curve may leave the one of the screen: then the two points, if they bring it at least twice as near.
    // Less than 6 is not seen
    const farthest = points => {
        const line = curvedLine([p[0], ...points, p.at(-1)]);
        return Math.max(...p.map(q => Math.hypot(...closest(line, q).point.map((v, k) => v - q[k]))));
      },
      [none, shared] = [pointsWith(false), pointsWith(true)],
      away = shared.length > none.length ? farthest(none) : 0,
      points = away > 6 && farthest(shared) < away / 2 ? shared : none;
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

  // The translation of a style, in drawio/ and with its name. It says:
  // - font: the one of every text
  // - frame(id, level, pen): draws the frame of a level and its title
  // - domain(d, id, parent, level, pen): draws the outline of a domain and its name. Optional
  // - box(n, id, parent, level, pen): draws a box
  // - arrow(e, theme): the color, the width, the head and the size of the sentence of an arrow, and if it is dashed
  // - relationship(description, tech): the label and the data of an arrow. Optional
  // - onOutline(kind, point, w, h): where an arrow touches a box that is not a rectangle, if so. Optional
  // - turned(model, n, point): a point of a box that draw.io turns. Optional
  // - legendTheme(light), legendShape(shape): the legend, by default as in the image
  // And, for a copy made of the objects of a library of draw.io, as they are there, all optional:
  // - scale: how much larger than on the screen everything is. The frame, the boxes and the points of the arrows are given
  //   as on the screen
  // - meets(model, n, point): where an arrow that ends at a side of the place of a box meets its shape, in its pixels. No
  //   arrow of a copy with it is left to a router
  // - arrowStyle(way): the whole style of an arrow, with the way it goes, except its ends
  // - below(level, [x, y, width], pen): draws the title and the legend under the drawing, in the place of the ones of the
  //   image. Its pen also has add, which takes a cell already written
  // level has the scene, the model, paintOf (the colors of a box), the light theme and, for the frame, lines (the way of
  // each arrow in the copy, about); pen draws.
  // This one is for a style with no translation: rounded boxes in the colors of the style, with the texts of each box
  const GENERIC = {
    font: 'Helvetica',
    frame(id, { scene, node, theme, paintOf }, { vertex }) {
      const [x0, y0, x1, y1] = scene.frame,
        { align, middle, side, line = 0 } = scene.style.frame.title,
        lines = scene.titleLines ?? [node.title],
        extra = (lines.length - 1) * line,
        width = Math.max(...lines.map(t => t.length * 12), 180);
      vertex(
        id,
        '',
        `rounded=1;absoluteArcSize=1;arcSize=28;fillColor=none;strokeColor=${paintOf(node.id).frame};strokeWidth=2;container=1;collapsible=0;pointerEvents=0`,
        [x0, y0, x1 - x0, y1 - y0],
      );
      if (scene.titleAt === null) return;
      vertex(
        'title',
        html(lines.map(t => [t, 20, theme.label, true])),
        `text;align=${align === 'left' ? 'left' : 'center'};verticalAlign=middle;spacing=0`,
        [align === 'left' ? scene.titleAt : scene.titleAt - width / 2, scene.titleBase + middle - 17 - (side === 'top' ? 0 : extra), width, 34 + extra],
        id,
      );
    },
    // also for a style whose translation does not say
    domain({ name, lines, rect: [x0, y0, x1, y1], at, base }, id, parent, { scene, theme }, { vertex }) {
      const { align, size, line, under } = scene.style.domain,
        height = (lines.length - 1) * line + size * 1.3 + (under ?? 0),
        // as wide as the outline lets it be from there, as the letters of draw.io may be wider
        width = align === 'left' ? x1 - at - 4 : 2 * Math.min(at - x0, x1 - at) - 8;
      vertex(
        id,
        '',
        `rounded=1;absoluteArcSize=1;arcSize=40;fillColor=none;dashed=1;dashPattern=4 4;strokeColor=${theme.frame ?? theme.line};strokeWidth=1;container=1;collapsible=0;pointerEvents=0`,
        [x0, y0, x1 - x0, y1 - y0],
        parent,
      );
      vertex(
        id + '-name',
        html([...(lines.length > 1 ? lines : [name]).map(t => [t, size, theme.label, !!under]), ...(under ? [['[Domain]', 11, theme.label]] : [])]),
        `text;align=${align === 'left' ? 'left' : 'center'};verticalAlign=top;spacing=0`,
        [align === 'left' ? at : at - width / 2, base - size, width, height],
        id,
      );
    },
    box(n, id, parent, { paintOf }, { vertex }) {
      const c = paintOf(n.id);
      vertex(
        id,
        html([
          [n.title, fitFontSize(n.title, 20, BOX_WIDTH - 26), c.text, true],
          ...boxLines(n).map(t => [t, 14, c.text]),
        ]),
        `rounded=1;absoluteArcSize=1;arcSize=28;whiteSpace=wrap;fillColor=${c.fill};strokeColor=${c.stroke};strokeWidth=2;align=center;verticalAlign=middle`,
        [n.x, n.y, BOX_WIDTH, BOX_HEIGHT],
        parent,
      );
    },
    arrow: (e, theme) => ({ color: theme.line, width: 2, head: 'open', size: 15, dashed: e.dash }),
  };
  // the shape of a box in the legend and how much smaller than the box it is, when the translation does not say
  const BLOCK = ['rounded=1;arcSize=10;roundedPerimeter=1', [0, 0]];

  // the legend of the images, below the drawing and in a group, in the colors of the copy. Adds its cells
  function legendCells({ scene, model, level }, cells, vertex, place, copy, light) {
    const theme = copy.legendTheme?.(light) ?? light,
      // wide enough for Comic Sans MS and Helvetica
      textWidth = (s, size) => s.length * size * 0.62,
      // content: what is drawn. The bounds of the scene on the screen are the view
      [left, top, width, height] = scene.content,
      { parts } = legendParts(
        scene,
        model,
        level,
        left,
        top + height,
        Math.max(width, scene.style.image.minWidth),
        textWidth,
        theme,
      );
    if (!parts.length) return;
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
          shape([p.x, p.y, 16, 16], `rounded=1;absoluteArcSize=1;arcSize=8;fillColor=${p.color};strokeColor=none`),
        text: ({ x, y, size, color, text, bold, lines = [text], line = 0 }) =>
          shape(
            [x, y - size * 0.98, Math.max(...lines.map(t => textWidth(t, size))), size * 1.25 + (lines.length - 1) * line],
            'text;align=left;verticalAlign=middle;spacing=0',
            html(lines.map(t => [t, size, color, bold])),
          ),
        icon: ({ x, y, kind, color }) =>
          shape([x, y, 20, 20], `shape=image;imageAspect=0;image=${iconImage(kind, color)}`),
        // the shape of the boxes, smaller
        shape: ({ x, y, shape: k }) => {
          const [box, [dx, dy]] = copy.legendShape?.(k) ?? BLOCK,
            // the phone of draw.io is a solid block this small: a rounded rectangle stands for it
            style = k === 'mobile' ? 'rounded=1;absoluteArcSize=1;arcSize=40' : box,
            // sizes in pixels shrink; a radius in percent stays
            sizes = style.includes('absoluteArcSize=1') ? 'size|arcSize|tabWidth|tabHeight' : 'size|tabWidth|tabHeight',
            small = style.replace(new RegExp(`\\b(${sizes})=(\\d+)`, 'g'), (_, key, v) => `${key}=${round(v * 0.19)}`);
          return shape(
            [x + dx * 0.19, y + dy * 0.19, (BOX_WIDTH - 2 * dx) * 0.19, (BOX_HEIGHT - 2 * dy) * 0.19],
            `${small};fillColor=${theme.background};strokeColor=${theme.gray ?? theme.line};strokeWidth=1.7`,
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

  function drawioXml({ scene: shown, model, level }) {
    // the shapes here are the ones of draw.io, and not the slanted ones that a style may have on the screen
    const scene = shown.plain ? { ...shown, edges: shown.plain.edges, labelBoxes: shown.plain.labelBoxes } : shown,
      copy = DRAWIO_STYLES[scene.style.id] ?? GENERIC,
      light = { ...scene, theme: Object.keys(scene.style.themes)[0] },
      theme = themeColors(light),
      { straight } = scene.style.arrows,
      cells = [],
      { scale = 1 } = copy,
      // from the screen to the page
      scaled = v => round(v * scale),
      // position and size of each shape on the page
      place = new Map(),
      cellId = id => 'box-' + (id || 'level').replace(/\./g, '-');
    // with data, value is the label of an object, which takes the id in place of the cell
    const vertex = (id, value, style, [x, y, w, h], parent = '1', data) => {
      const [px, py] = parent === '1' ? [0, 0] : place.get(parent),
        own = data ? '' : ` id="${id}" value="${escapeXml(value)}"`,
        cell = `<mxCell${own} style="${escapeXml(style)}${copy.font ? `;html=1;fontFamily=${copy.font};` : ''}" vertex="1" parent="${parent}"><mxGeometry x="${scaled(x - px)}" y="${scaled(y - py)}" width="${scaled(w)}" height="${scaled(h)}" as="geometry"/></mxCell>`;
      cells.push(data ? object(id, value, data, cell) : cell);
      place.set(id, [x, y, w, h]);
    };

    // the line of an arrow in the copy, about: the one of the screen, or the straight stretches
    const copied = q => ((straight ? q.bent : !goesAround(q)) ? q.pts : q.elbow);
    // the frame holds its boxes: moving it takes them along
    const frameId = cellId(level);
    const paintOf = scene.style.paints(model, light),
      drawn = { scene, model, theme, paintOf, node: frameOwner(model, level), lines: scene.edges.map(copied) },
      pen = { vertex, html, iconImage, round, add: cell => cells.push(cell) };
    if (scene.frame) copy.frame(frameId, drawn, pen);

    // a domain holds its boxes too, inside the frame
    const holder = new Map(),
      inFrame = scene.frame ? frameId : '1',
      { domains = [] } = scene;
    domains.forEach((d, i) => {
      const id = 'domain-' + (i + 1);
      (copy.domain ?? GENERIC.domain)(d, id, inFrame, drawn, pen);
      for (const box of d.ids) holder.set(box, id);
    });
    for (const n of scene.nodes) copy.box(n, cellId(n.id), holder.get(n.id) ?? (n.ext ? '1' : inFrame), drawn, pen);

    const ways = scene.edges.map(e => {
      const around = (!straight || scene.curved) && goesAround(e),
        // what is a curve on the screen, by the style or by the choice of the person, is a curve in draw.io too; the
        // rest goes in straight stretches
        // an arrow to the frame says nothing about being bent, hence the !!
        curved = !!(straight ? e.bent : !around) && !isStraight(e.pts),
        p = curved ? e.pts : e.elbow,
        look = copy.arrow(e, theme),
        kindOf = id => model.nodes.get(id).kind,
        // where the arrow touches a shape, from 0 to 1
        touch = (id, [x, y]) => {
          const [bx, by, w, h] = place.get(cellId(id));
          const moved = id !== level && copy.onOutline?.(kindOf(id), [x - bx, y - by], w, h);
          if (moved) [x, y] = moved.map((v, k) => v + [bx, by][k]);
          if (copy.meets && id !== level) {
            const [u, v] = copy.meets(model, model.nodes.get(id), [(x - bx) * scale, (y - by) * scale]);
            [x, y] = [bx + u / scale, by + v / scale];
          }
          return [(x - bx) / w, (y - by) / h].map(v => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000);
        },
        end = (id, [x, y]) => {
          const [bx, by, w, h] = place.get(cellId(id));
          return [bx + x * w, by + y * h];
        },
        from = touch(e.a, p[0]),
        to = touch(e.b, p[p.length - 1]),
        ends = [end(e.a, from), end(e.b, to)],
        turned = (id, p) => (id !== level && copy.turned?.(model, model.nodes.get(id), p)) || p,
        [exitX, exitY] = turned(e.a, from),
        [entryX, entryY] = turned(e.b, to),
        curve = curved && curveOf(p, e.long),
        // a router chooses the side of an end by the rectangle of the box. Of a shape smaller than it, as a hexagon, the
        // end is inside that rectangle and could leave by the wrong side: then the points are written
        router = curve.single && !copy.meets && routed(curve.main, ...ends),
        // the points between the ends: the router finds its own, which are not written
        points = router ? router[1] : curved ? curve.points : p.slice(1, -1),
        written = router ? [] : points,
        // draw.io places the text along the points, which a curve does not go through: then it also needs an offset
        line = curved || copy.meets ? [ends[0], ...points, ends[1]] : p,
        passes = curved ? curvedLine(line) : line,
        // a text that left the border of the frame keeps a spot that is clear of it on this line, beside it if need be
        kept =
          e.moved &&
          textSpot(
            e,
            passes,
            scene.edges.filter(q => q !== e).map(copied),
            [Math.max(...e.text.map(t => t.length)) * 4.2 + 3, e.text.length * 9 + 3],
          ),
        // the text goes on the line, at the point closest to where it is on the screen
        onLine = closest(passes, kept || e.labelAt).point,
        // a spot on the line is written as such; only the text of one of two arrows may be beside its own
        isBeside = kept && Math.hypot(kept[0] - onLine[0], kept[1] - onLine[1]) > 10;
      return {
        look,
        from: [exitX, exitY],
        to: [entryX, entryY],
        curved,
        around,
        router,
        written,
        line,
        passes,
        kept,
        at: isBeside ? kept : onLine,
      };
    });
    // half the size of a text in draw.io
    const sizeOf = (e, { size, techSize = 12 }) =>
      [
        Math.max(...e.text.map((t, j) => emWidth(t) * (e.isTech[j] ? techSize : size))) / 2 + 2,
        e.text.length * size * 0.6 + (e.shift.at(-1) || 0) + 2,
      ].map(v => v / scale);
    // a text that would be over something else on the line goes to a better spot, on it or beside it
    const texts = scene.edges.flatMap((e, index) =>
      e.text.length ? [{ e, index, at: ways[index].at, size: sizeOf(e, ways[index].look), gap: 0 }] : [],
    );
    copySpots(
      scene,
      texts,
      ways.map(({ passes }) => ({ line: passes, head: 13 })),
      [...(scene.titleBox ? [scene.titleBox] : []), ...domains.map(d => d.box)],
    ).forEach((spot, i) => {
      if (spot) Object.assign(ways[texts[i].index], { at: spot.at, kept: spot.at });
    });
    scene.edges.forEach((e, i) => {
      const { look, from, to, curved, around, router, written, line, passes, kept, at } = ways[i],
        { color, width, head, size, dashed } = look,
        [exitX, exitY] = from,
        [entryX, entryY] = to,
        label = closest(passes, at),
        x = curved
          ? Math.round((closest(line, label.point).at * 2 - 1) * 1000) / 1000
          : round((label.at * 2 - 1) * 10) / 10,
        offset = (curved || kept) && pointAt(line, (x + 1) / 2).map((v, k) => scaled(at[k] - v)),
        shape = router
          ? router[0]
          : `edgeStyle=none;${curved ? 'curved=1' : around ? 'rounded=1;arcSize=60' : 'rounded=1'}`;
      const blocks = [[]];
      e.text.forEach((t, j) => {
        if (j && e.shift[j] !== e.shift[j - 1]) blocks.push([]);
        blocks.at(-1).push([t, e.isTech[j] ? 12 : size, color, false, e.isTech[j]]);
      });
      // An arrow may be an object of a library, its sentence and protocol in fields, in the lines of the screen. One that
      // joins several connections has the text of the screen too, with how many more there are
      const fields = copy.relationship,
        description = fields ? e.text.filter((_, j) => !e.isTech[j]).join('\n') : '',
        // without the brackets, which are of the label
        tech = fields
          ? e.text
              .filter((_, j) => e.isTech[j])
              .join('\n')
              .slice(1, -1)
          : '',
        related = fields && copy.relationship(description, tech),
        // an empty line of the height of the space of the screen: a small font alone would leave the line as tall
        value = fields
          ? related.label
          : blocks.map(html).join('<div style="font-size: 1px; line-height: 8px"><br></div>'),
        id = `arrow-${i + 1}`,
        own = fields ? '' : ` id="${id}" value="${escapeXml(value)}"`,
        styled = copy.arrowStyle
          ? copy.arrowStyle(shape)
          : `html=1;${shape};endArrow=${head};endSize=10;strokeColor=${color};strokeWidth=${width};${dashed ? 'dashed=1;dashPattern=7 6;' : ''}labelBackgroundColor=#ffffff;fontFamily=${copy.font};${fields ? `fontSize=13;fontColor=${color};metaEdit=1;` : ''}`,
        cell = `<mxCell${own} style="${styled}exitX=${exitX};exitY=${exitY};exitDx=0;exitDy=0;exitPerimeter=0;entryX=${entryX};entryY=${entryY};entryDx=0;entryDy=0;entryPerimeter=0;" edge="1" parent="1" source="${cellId(e.a)}" target="${cellId(e.b)}"><mxGeometry x="${x}" relative="1" as="geometry">${
          written.length
            ? `<Array as="points">${written
                .map(([x, y]) => `<mxPoint x="${scaled(x)}" y="${scaled(y)}"/>`)
                .join('')}</Array>`
            : ''
        }${offset && offset.some(v => Math.abs(v) >= 1) ? `<mxPoint x="${offset[0]}" y="${offset[1]}" as="offset"/>` : ''}</mxGeometry></mxCell>`;
      cells.push(fields ? object(id, value, related.data, cell) : cell);
    });

    // content: what is drawn. The bounds of the scene on the screen are the view
    if (copy.below) {
      const [x, y, w, h] = scene.content;
      // in from the margins of the drawing, as the legend of the images
      copy.below({ model, level }, [x + 20, y + h, w - 40].map(v => v * scale), pen);
    } else legendCells({ scene, model, level }, cells, vertex, place, copy, theme);

    return `<mxGraphModel dx="0" dy="0" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel>`;
  }

  (Arc23.EXPORT_LIST ??= []).push({
    id: 'drawio',
    place: 3,
    name: 'menu.drawio',
    icon: 'two-squares',
    copy: drawioXml,
    done: 'msg.levelCopiedDrawio',
  });
})(globalThis.Arc23);
