// The end of a connection in the air.
(Arc23 => {
  const { editor } = Arc23;

  const {
    state,
    toast,
    sceneBox,
    boxes,
    sizeOf,
    drawOverlay,
    endProblem,
    t,
    toScene,
  } = editor;

  const drawRubberBand = (x, y) => {
    const n = sceneBox(state.linkFrom);
    if (!n) return;
    const [a, b] = toScene(x, y),
      [w, h] = sizeOf(n);
    drawOverlay(
      `<path d="M${n.x + w / 2} ${n.y + h / 2}L${a} ${b}" stroke="#e8590c" stroke-width="2.5" stroke-dasharray="7 6" fill="none"/>`,
    );
  };

  // the end of the arrow s goes with the pointer, at q
  function dragEnd(s, q) {
    const [a, b] = toScene(...q),
      n = (state.press.over = boxes().find(
        n => a > n.x - 8 && a < n.x + sizeOf(n)[0] + 8 && b > n.y - 8 && b < n.y + sizeOf(n)[1] + 8,
      )),
      o = state.press.end === 'a' ? s.pts[s.pts.length - 1] : s.pts[0],
      m = n && endProblem(state.press.end, n.id),
      c = m ? '#c1121f' : '#e8590c';
    drawOverlay(
      `<path d="M${o[0]} ${o[1]}L${a} ${b}" stroke="${c}" stroke-width="3" stroke-dasharray="7 6" fill="none"/><circle cx="${a}" cy="${b}" r="7" fill="${c}"/>` +
        (n
          ? `<rect x="${n.x - 8}" y="${n.y - 8}" width="${sizeOf(n)[0] + 16}" height="${sizeOf(n)[1] + 16}" rx="${n.r ? n.r + 8 : 22}" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="3"/>`
          : ''),
    );
    const key = !n ? 'drop.dragEnd' : state.press.end === 'a' ? 'drop.arrowStarts' : 'drop.arrowPoints';
    toast(m ? m.type : 'tip', m ? m.text : () => t(key, { title: n?.title }), 'drag');
  }

  Object.assign(editor, { drawRubberBand, dragEnd });
})(globalThis.Arc23);
