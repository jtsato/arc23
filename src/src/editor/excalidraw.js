// Copies the level to Excalidraw, with editable shapes and attached arrows.
(Arc23 => {
  const {
    editor,
    ICONS,
    KIND_COLORS,
    MESSAGE_COLORS,
    BOX_WIDTH,
    BOX_HEIGHT,
    fitFontSize,
    sketchTextLines,
    c4Paints,
    shapeOf,
    shapeParts,
    roundedPolygon,
    shapeBody,
    c4TextLines,
    c4Type,
  } = Arc23;

  const { state } = editor;

  function excalidrawJson() {
    const elements = [],
      random = () => 1 + Math.floor(Math.random() * 2 ** 31),
      box = {};
    let k = 0;
    const prefix = 'a' + random().toString(36);
    const el = (type, x, y, width, height, strokeColor, g, x2 = {}) => {
      const e = {
        id: prefix + k++,
        type,
        x,
        y,
        width,
        height,
        angle: 0,
        strokeColor,
        backgroundColor: 'transparent',
        fillStyle: 'solid',
        strokeWidth: 2,
        strokeStyle: 'solid',
        roughness: 1,
        opacity: 100,
        groupIds: g ? [prefix + g] : [],
        frameId: null,
        roundness: null,
        seed: random(),
        version: 1,
        versionNonce: random(),
        isDeleted: false,
        boundElements: [],
        updated: 1,
        link: null,
        locked: false,
        ...x2,
      };
      elements.push(e);
      return e;
    };
    const text = (s, cx, y, z, c, g, al = 'center') => {
      const l = s.split('\n'),
        w = Math.max(...l.map(t => t.length)) * z * 0.55;
      return el('text', al === 'center' ? cx - w / 2 : cx, y, w, l.length * z * 1.25, c, g, {
        text: s,
        originalText: s,
        fontSize: z,
        fontFamily: 5,
        textAlign: al,
        verticalAlign: 'top',
        containerId: null,
        autoResize: true,
        lineHeight: 1.25,
      });
    };
    const poly = (type, p, c, g, x2) => {
      const [x, y] = p[0],
        q = p.map(a => [a[0] - x, a[1] - y]),
        X = q.map(a => a[0]),
        Y = q.map(a => a[1]);
      return el(type, x, y, Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y), c, g, {
        points: q,
        lastCommittedPoint: null,
        startBinding: null,
        endBinding: null,
        startArrowhead: null,
        endArrowhead: null,
        ...x2,
      });
    };
    const isC4 = state.style !== 'sketch',
      paintOf = isC4 && c4Paints(state.model, { ...state.scene, theme: 'light' }),
      c4Font = isC4 ? { fontFamily: 2 } : {};
    const radius = q => ({ roundness: q ? { type: 3, value: q } : null }),
      round = radius(26),
      GRAY = '#5c636a',
      INK = '#1e1e1e';
    if (state.scene.frame && isC4) {
      const n = state.model.nodes.get(state.level),
        c = paintOf(state.level).frame,
        f = state.scene.frame;
      box[state.level] = el('rectangle', f[0], f[1], f[2] - f[0], f[3] - f[1], c, 0, { ...radius(14), roughness: 0 });
      Object.assign(text(n.title, state.scene.titleAt, state.scene.titleBase - 50, 18, c, 0, 'left'), c4Font);
      Object.assign(text(`[${c4Type(state.model, n)}]`, state.scene.titleAt, state.scene.titleBase - 26, 12, c, 0, 'left'), c4Font);
    } else if (state.scene.frame) {
      const n = state.model.nodes.get(state.level),
        c = KIND_COLORS[n.kind][1],
        f = state.scene.frame;
      box[state.level] = el('rectangle', f[0], f[1], f[2] - f[0], f[3] - f[1], c, 0, { ...round, roughness: 0 });
      text(n.title, state.scene.titleAt, state.scene.titleBase + 18, 22, INK, 0);
    }
    if (isC4)
      state.scene.nodes.forEach((n, i) => {
        const c = paintOf(n.id),
          g = 'g' + i,
          k = shapeOf(n.kind),
          path = shapeParts(k, n.x, n.y),
          cx = n.x + BOX_WIDTH / 2,
          fl = f => (f === '-' ? {} : { backgroundColor: f === 'c' ? c.stroke : c.fill });
        // the arrows are attached to the body of the shape, in an invisible rectangle
        const [bx, by, bw, bh] = shapeBody(k, n.x, n.y);
        box[n.id] = el('rectangle', bx, by, bw, bh, 'transparent', g, { roughness: 0 });
        path.forEach(([t, d, f, tr]) => {
          const o = { roughness: 0, strokeWidth: tr || 1, ...fl(f) },
            q = tr ? c.stroke : 'transparent';
          if (t === 'R' && d[4] > Math.min(d[2], d[3]) * 0.25)
            poly(
              'line',
              roundedPolygon([
                [d[0], d[1], d[4]],
                [d[0] + d[2], d[1], d[4]],
                [d[0] + d[2], d[1] + d[3], d[4]],
                [d[0], d[1] + d[3], d[4]],
              ]),
              q,
              g,
              o,
            );
          else if (t === 'R') el('rectangle', d[0], d[1], d[2], d[3], q, g, { ...o, ...radius(d[4]) });
          else if (t === 'C') el('ellipse', d[0] - d[2], d[1] - d[3], 2 * d[2], 2 * d[3], q, g, o);
          else poly('line', d, q, g, o);
        });
        c4TextLines(state.model, n, '').forEach(([t, y, z]) =>
          Object.assign(text(t, cx, y - z * 0.98, Math.round(z), c.text, g), c4Font),
        );
      });
    else
      state.scene.nodes.forEach((n, i) => {
        const c = KIND_COLORS[n.kind][1],
          g = 'g' + i,
          cx = n.x + BOX_WIDTH / 2,
          s = 1.5,
          ox = cx - 18,
          oy = n.y + 20;
        box[n.id] = el('rectangle', n.x, n.y, BOX_WIDTH, BOX_HEIGHT, c, g, { ...round, roughness: 0 });
        const drawIcon = (l, ox, oy, s, c) =>
          l.forEach(o =>
            o[0] === 'L'
              ? poly(
                  'line',
                  o[1].map(([a, b]) => [ox + a * s, oy + b * s]),
                  c,
                  g,
                  { roughness: 0 },
                )
              : o[0] === 'C'
                ? el('ellipse', ox + (o[1] - o[3]) * s, oy + (o[2] - o[4]) * s, 2 * o[3] * s, 2 * o[4] * s, c, g, {
                    roughness: 0,
                  })
                : el('rectangle', ox + o[1] * s, oy + o[2] * s, o[3] * s, o[4] * s, c, g, {
                    roughness: 0,
                    ...radius(3),
                  }),
          );
        drawIcon(ICONS[n.kind], ox, oy, s, c);
        text(n.title, cx, n.y + 66, Math.round(fitFontSize(n.title, 20, BOX_WIDTH - 26)), INK, g);
        if (sketchTextLines(n).length) text(sketchTextLines(n).join('\n'), cx, n.y + 96, 14, GRAY, g);
      });
    // some points of a curve, about one in six: Excalidraw draws its own curve through them
    const some = p => {
      const n = Math.max(4, Math.round(p.length / 6));
      return Array.from({ length: n + 1 }, (_, i) => p[Math.round((i * (p.length - 1)) / n)]);
    };
    // no loose points in the middle: the arrow follows when the box moves. Only a curved arrow of C4 needs them
    state.scene.edges.forEach(e => {
      const bent = isC4 && e.bent,
        elbowed = e.long && !bent,
        p = bent ? some(e.pts) : e.elbow,
        c = isC4 ? '#4a4a4a' : e.dash ? MESSAGE_COLORS[1] : INK,
        z = p.length - 1;
      const bd = (q, [x, y]) => {
        const n = box[q];
        return {
          elementId: n.id,
          focus: 0,
          gap: 7,
          mode: 'orbit',
          fixedPoint: [(x - n.x) / n.width, (y - n.y) / n.height].map(v =>
            e.long || q === state.level ? v : Math.min(0.9, Math.max(0.1, v)),
          ),
        };
      };
      const a = poly('arrow', p, c, 0, {
        endArrowhead: 'arrow',
        elbowed,
        roundness: bent ? { type: 2 } : null,
        strokeStyle: e.dash || isC4 ? 'dashed' : 'solid',
        ...(isC4 ? { roughness: 0, endArrowhead: 'triangle' } : {}),
        ...(elbowed ? { fixedSegments: null, startIsSpecial: null, endIsSpecial: null } : {}),
        startBinding: bd(e.a, p[0]),
        endBinding: bd(e.b, p[z]),
      });
      for (const q of new Set([e.a, e.b])) box[q].boundElements.push({ id: a.id, type: 'arrow' });
      if (e.text.length && e.beside)
        Object.assign(text(e.text.join('\n'), e.labelAt[0], e.labelAt[1] - e.text.length * 9.4, 15, c), c4Font);
      else if (e.text.length) {
        const i = Math.floor(z / 2),
          j = z % 2 ? i + 1 : i,
          mx = (p[i][0] + p[j][0]) / 2,
          my = (p[i][1] + p[j][1]) / 2,
          t = text(e.text.join('\n'), mx, my - e.text.length * 9.4, 15, c);
        Object.assign(t, { containerId: a.id, verticalAlign: 'middle', ...c4Font });
        a.boundElements.push({ id: t.id, type: 'text' });
      }
    });
    return JSON.stringify({ type: 'excalidraw/clipboard', elements: elements, files: {} });
  }

  Object.assign(editor, { excalidrawJson });
})(globalThis.Arc23);
