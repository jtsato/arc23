// The C4 Model style in Excalidraw: the shapes of the boxes, each with a body that the arrows are attached to.
(Arc23 => {
  const { BOX_WIDTH, shapeParts, shapeBody, c4TextLines, c4Type } = Arc23;

  Object.assign((Arc23.EXCALIDRAW_STYLES ??= {}), {
    c4: {
      font: { fontFamily: 2 },
      frame({ scene, model, node, paintOf }, { el, text, radius }) {
        const f = scene.frame,
          paint = paintOf(node.id),
          // the box of a level with nothing inside may be filled, as it is from outside
          filled = scene.style.fillsEmpty && scene.nodes.every(q => q.ext),
          c = filled ? paint.text : paint.frame,
          lines = scene.titleLines ?? [node.title];
        const border = el('rectangle', f[0], f[1], f[2] - f[0], f[3] - f[1], filled ? paint.stroke : c, 0, {
            ...radius(14),
            roughness: 0,
            ...(filled ? { backgroundColor: paint.fill } : {}),
          });
        if (scene.titleAt === null) return [border, []];
        return [
          border,
          [
            // the last line stays where the only one would be, above the type
            text(lines.join('\n'), scene.titleAt, scene.titleBase - 50 - (lines.length - 1) * 18 * 1.25, 18, c, 0, 'left'),
            text(`[${c4Type(model, node)}]`, scene.titleAt, scene.titleBase - 26, 12, c, 0, 'left'),
          ],
        ];
      },
      box(n, g, { scene, model, paintOf }, { el, text, drawShape }) {
        const c = paintOf(n.id),
          k = scene.style.shapeOf(model, n),
          // the arrows are attached to the body of the shape, in an invisible rectangle
          [x, y, width, height] = shapeBody(k, n.x, n.y),
          body = el('rectangle', x, y, width, height, 'transparent', g, { roughness: 0 });
        drawShape(shapeParts(k, n.x, n.y), c, g);
        c4TextLines(model, n, '', k).forEach(([t, y, z]) => text(t, n.x + BOX_WIDTH / 2, y - z * 0.98, Math.round(z), c.text, g));
        return body;
      },
      arrow: () => ({
        color: '#4a4a4a',
        head: 15,
        line: { strokeStyle: 'dashed', roughness: 0, endArrowhead: 'triangle' },
      }),
    },
  });
})(globalThis.Arc23);
