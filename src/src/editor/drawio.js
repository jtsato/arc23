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
    fitFontSize,
    sketchTextLines,
    c4Paints,
    c4TextLines,
    c4Type,
    shapeOf,
  } = Arc23;

  const { state } = editor;

  // shapes of draw.io that match the ones of C4, and how much smaller than the box they are, at the sides and at the top and bottom
  const SHAPES = {
      person: ['shape=mxgraph.c4.person2', [24, 0]],
      web: ['shape=mxgraph.c4.webBrowserContainer2'],
      database: ['shape=cylinder3;boundedLbl=1;backgroundOutline=1;size=16'],
      bucket: ['shape=cylinder3;boundedLbl=1;backgroundOutline=1;size=16', [11, 0]],
      queue: ['shape=cylinder3;direction=south;boundedLbl=1;backgroundOutline=1;size=17', [0, 18]],
      folder: ['shape=folder;tabWidth=66;tabHeight=18;tabPosition=left'],
      component: ['shape=module;jettyWidth=26;jettyHeight=15'],
      mobile: ['rounded=1;absoluteArcSize=1;arcSize=40'],
    },
    BLOCK = 'rounded=1;absoluteArcSize=1;arcSize=24',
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
        `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${iconSvg(kind, 0, 0, 1)}</svg>`,
      );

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
    const vertex = (id, value, style, [x, y, w, h], parent = '1') => {
      const [px, py] = parent === '1' ? [0, 0] : place.get(parent);
      cells.push(
        `<mxCell id="${id}" value="${escapeXml(value)}" style="${escapeXml(style)};html=1;fontFamily=${font};" vertex="1" parent="${parent}"><mxGeometry x="${round(x - px)}" y="${round(y - py)}" width="${round(w)}" height="${round(h)}" as="geometry"/></mxCell>`,
      );
      place.set(id, [x, y, w, h]);
    };

    // the frame holds its boxes: moving it takes them along
    const frameId = cellId(level);
    if (scene.frame) {
      const n = model.nodes.get(level),
        [x0, y0, x1, y1] = scene.frame,
        color = isC4 ? paintOf(level).frame : KIND_COLORS[n.kind][2],
        width = Math.max(n.title.length * 12, 180);
      vertex(
        frameId,
        '',
        `rounded=1;absoluteArcSize=1;arcSize=${isC4 ? 28 : 68};fillColor=none;strokeColor=${color};strokeWidth=2;container=1;collapsible=0;pointerEvents=0`,
        [x0, y0, x1 - x0, y1 - y0],
      );
      if (isC4)
        vertex(
          'title',
          html([
            [n.title, 18, color, true],
            [`[${c4Type(model, n)}${n.tech ? ': ' + n.tech : ''}]`, 12, color],
          ]),
          'text;align=left;verticalAlign=middle;spacing=0',
          [scene.titleAt, y1 - 52, width, 44],
          frameId,
        );
      else
        vertex(
          'title',
          html([[n.title, 22, INK]]),
          'text;align=center;verticalAlign=middle;spacing=0',
          [scene.titleAt - width / 2, y0 + 16, width, 34],
          frameId,
        );
    }

    for (const n of scene.nodes) {
      const parent = scene.frame && !n.ext ? frameId : '1';
      if (isC4) {
        const colors = paintOf(n.id),
          [shape, [dx, dy] = [0, 0]] = SHAPES[shapeOf(n.kind)] || [BLOCK];
        vertex(
          cellId(n.id),
          html(c4TextLines(model, n, '').map(([t, , size, bold]) => [t, size, colors.text, bold])),
          `${shape};whiteSpace=wrap;fillColor=${colors.fill};strokeColor=${colors.stroke};strokeWidth=2;align=center;verticalAlign=middle${n.kind === 'person' ? ';spacingTop=28' : ''}`,
          [n.x + dx, n.y + dy, BOX_WIDTH - 2 * dx, BOX_HEIGHT - 2 * dy],
          parent,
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

    scene.edges.forEach((e, i) => {
      const p = e.elbow,
        color = isC4 ? '#4a4a4a' : e.dash ? MESSAGE_COLORS[2] : '#4a4a52',
        // where the arrow touches a shape, from 0 to 1
        touch = (id, [x, y]) => {
          const [bx, by, w, h] = place.get(cellId(id));
          const at = [(x - bx) / w, (y - by) / h].map(v => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000);
          // the queue is a cylinder lying down, and draw.io turns its points along with it
          return isC4 && id !== level && shapeOf(model.nodes.get(id).kind) === 'queue' ? [at[1], 1 - at[0]] : at;
        },
        [exitX, exitY] = touch(e.a, p[0]),
        [entryX, entryY] = touch(e.b, p[p.length - 1]),
        steps = p.slice(1).map((q, k) => Math.hypot(q[0] - p[k][0], q[1] - p[k][1])),
        total = steps.reduce((s, v) => s + v, 0) || 1;
      // the text goes on the line, at the point closest to where it is on the screen
      let best = [1e9, 0.5],
        done = 0;
      steps.forEach((length, k) => {
        for (let t = 0; t <= 1; t += 0.05) {
          const d = Math.hypot(
            p[k][0] + (p[k + 1][0] - p[k][0]) * t - e.labelAt[0],
            p[k][1] + (p[k + 1][1] - p[k][1]) * t - e.labelAt[1],
          );
          if (d < best[0] - 0.01) best = [d, (done + length * t) / total];
        }
        done += length;
      });
      const lines = e.text.map((t, j) => [t, j >= e.text.length - e.techLines ? 12 : isC4 ? 13.5 : 15, color]);
      cells.push(
        `<mxCell id="arrow-${i + 1}" value="${escapeXml(html(lines))}" style="html=1;edgeStyle=none;rounded=1;endArrow=${isC4 ? 'block;endFill=1' : 'open'};endSize=10;strokeColor=${color};strokeWidth=${isC4 ? 1.7 : 2};${e.dash || isC4 ? 'dashed=1;dashPattern=7 6;' : ''}labelBackgroundColor=#ffffff;fontFamily=${font};exitX=${exitX};exitY=${exitY};exitDx=0;exitDy=0;exitPerimeter=0;entryX=${entryX};entryY=${entryY};entryDx=0;entryDy=0;entryPerimeter=0;" edge="1" parent="1" source="${cellId(e.a)}" target="${cellId(e.b)}"><mxGeometry x="${round((best[1] * 2 - 1) * 10) / 10}" relative="1" as="geometry">${
          p.length > 2
            ? `<Array as="points">${p
                .slice(1, -1)
                .map(([x, y]) => `<mxPoint x="${round(x)}" y="${round(y)}"/>`)
                .join('')}</Array>`
            : ''
        }</mxGeometry></mxCell>`,
      );
    });

    return `<mxGraphModel dx="0" dy="0" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel>`;
  }

  document.getElementById('menu-drawio').onclick = () =>
    editor.copyText(drawioXml(), () => editor.t('msg.levelCopiedDrawio'));
})(globalThis.Arc23);
