// The Sketch style in Excalidraw: its boxes and icons, in the colors that Excalidraw inverts by itself in its dark mode.
(Arc23 => {
  const { ICONS, KIND_COLORS, MESSAGE_COLORS, BOX_WIDTH, BOX_HEIGHT, sketchTexts } = Arc23;

  const GRAY = '#5c636a',
    INK = '#1e1e1e',
    FRAME = '#777777';

  Object.assign((Arc23.EXCALIDRAW_STYLES ??= {}), {
    sketch: {
      frame({ scene, node }, { el, text, radius }) {
        const f = scene.frame;
        return [
          el('rectangle', f[0], f[1], f[2] - f[0], f[3] - f[1], FRAME, 0, { ...radius(26), roughness: 0, strokeStyle: 'dashed' }),
          scene.titleAt === null ? [] : [text(scene.titleLines?.join('\n') ?? node.title, scene.titleAt, scene.titleBase + 18, 22, INK, 0)],
        ];
      },
      box(n, g, level, { el, text, radius, drawIcon }) {
        const c = KIND_COLORS[n.kind][1],
          cx = n.x + BOX_WIDTH / 2,
          { title, lines, hasTech } = sketchTexts(n),
          // the title grows up and down from the place of one line, and the lines under it start where it ends
          top = n.y + 66 - [0, 5, 9][title.length - 1],
          box = el('rectangle', n.x, n.y, BOX_WIDTH, BOX_HEIGHT, c, g, { ...radius(26), roughness: 0 });
        drawIcon(ICONS[n.kind], cx - 18, n.y + 20, 1.5, c, g);
        text(title.join('\n'), cx, top, 20, INK, g);
        // a text has a single color there: the technology is one, and the description another, a line of 14 below.
        // Excalidraw cuts what passes the width of a text, so both have the one of the longest line
        const under = title.length > 1 ? top + title.length * 25 + 1 : n.y + 96,
          about = hasTech ? lines.slice(1) : lines,
          texts = [];
        if (hasTech) texts.push(text(lines[0], cx, under, 14, c, g));
        if (about.length) texts.push(text(about.join('\n'), cx, hasTech ? under + 14 * 1.25 : under, 14, GRAY, g));
        const width = Math.max(...texts.map(t => t.width));
        for (const t of texts) Object.assign(t, { x: cx - width / 2, width });
        return box;
      },
      arrow: e => ({
        color: e.dash ? MESSAGE_COLORS[1] : INK,
        head: 25,
        line: { strokeStyle: e.dash ? 'dashed' : 'solid', endArrowhead: 'arrow' },
      }),
      legendTheme: light => ({ ...light, tone: 1, label: INK }),
    },
  });
})(globalThis.Arc23);
