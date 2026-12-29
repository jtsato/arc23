// The Sketch style in Excalidraw: its boxes and icons, in the colors that Excalidraw inverts by itself in its dark mode.
(Arc23 => {
  const { ICONS, KIND_COLORS, MESSAGE_COLORS, BOX_WIDTH, BOX_HEIGHT, fitFontSize, sketchTextLines } = Arc23;

  const GRAY = '#5c636a',
    INK = '#1e1e1e',
    FRAME = '#000000';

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
          lines = sketchTextLines(n),
          box = el('rectangle', n.x, n.y, BOX_WIDTH, BOX_HEIGHT, c, g, { ...radius(26), roughness: 0 });
        drawIcon(ICONS[n.kind], cx - 18, n.y + 20, 1.5, c, g);
        text(n.title, cx, n.y + 66, Math.round(fitFontSize(n.title, 20, BOX_WIDTH - 26)), INK, g);
        if (lines.length) text(lines.join('\n'), cx, n.y + 96, 14, GRAY, g);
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
