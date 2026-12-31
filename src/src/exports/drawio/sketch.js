// The Sketch style in draw.io: rounded boxes with their icon, and lines of a handwritten font.
(Arc23 => {
  const { KIND_COLORS, MESSAGE_COLORS, BOX_WIDTH, BOX_HEIGHT, sketchTexts } = Arc23;

  const INK = '#1b1b1f',
    GRAY = '#5d5d68',
    FRAME = '#777777';

  Object.assign((Arc23.DRAWIO_STYLES ??= {}), {
    sketch: {
      font: 'Comic Sans MS',
      frame(id, { scene, node }, { vertex, html }) {
        const [x0, y0, x1, y1] = scene.frame,
          lines = scene.titleLines ?? [node.title],
          width = Math.max(...lines.map(t => t.length * 12), 180);
        // draw.io multiplies the dashes by the width of the line: these are the 12 and 7 of the drawing
        vertex(
          id,
          '',
          `rounded=1;absoluteArcSize=1;arcSize=68;fillColor=none;dashed=1;dashPattern=6 3.5;strokeColor=${FRAME};strokeWidth=2;container=1;collapsible=0;pointerEvents=0`,
          [x0, y0, x1 - x0, y1 - y0],
        );
        if (scene.titleAt === null) return;
        vertex(
          'title',
          html(lines.map(t => [t, 22, INK])),
          'text;align=center;verticalAlign=middle;spacing=0',
          [scene.titleAt - width / 2, scene.titleBase + 16, width, 34 + (lines.length - 1) * scene.style.frame.title.line],
          id,
        );
      },
      box(n, id, parent, level, { vertex, html, iconImage }) {
        const color = KIND_COLORS[n.kind][2],
          { title, lines, hasTech } = sketchTexts(n);
        // the sides leave to a line of the title all the width that it may have, or draw.io would break it again
        vertex(
          id,
          html([
            ...title.map(t => [t, 20, INK, true]),
            ...lines.map((t, j) => [t, 14, j === 0 && hasTech ? color : GRAY]),
          ]),
          `shape=label;rounded=1;absoluteArcSize=1;arcSize=52;whiteSpace=wrap;fillColor=#fafafa;strokeColor=${color};strokeWidth=2;align=center;verticalAlign=top;spacing=12;spacingLeft=-8;spacingRight=-8;spacingTop=50;image=${iconImage(n.kind, color)};imageAlign=center;imageVerticalAlign=top;imageWidth=36;imageHeight=36`,
          [n.x, n.y, BOX_WIDTH, BOX_HEIGHT],
          parent,
        );
      },
      arrow: e => ({ color: e.dash ? MESSAGE_COLORS[2] : '#4a4a52', width: 2, head: 'open', size: 15, dashed: e.dash }),
      legendTheme: light => ({ ...light, label: INK }),
    },
  });
})(globalThis.Arc23);
