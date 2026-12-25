// Starts the editor: the drawing, the style and the theme of the last visit.
(Arc23 => {
  const { editor, parse, STYLES } = Arc23;

  const {
    state,
    EXAMPLE,
    drawing,
    source,
    animateTo,
    build,
    levelFromHash,
    canOpen,
    readRecent,
    setCurrent,
    update,
    setMode,
  } = editor;

  // some names of the items saved in the browser are in Portuguese
  const start = saved => {
    let text = saved?.t;
    state.style = saved?.style;
    if (!state.style)
      try {
        state.style = localStorage.getItem('estilo-v1');
      } catch {}
    state.theme = saved?.theme || '';
    if (!state.theme)
      try {
        state.theme = localStorage.getItem('tema-v1') || '';
      } catch {}
    if (!STYLES.includes(state.style)) state.style = 'sketch';
    // the drawing of this tab; in a new tab, the last one used
    const list = readRecent();
    let id = saved?.i;
    if (!id)
      try {
        id = sessionStorage.getItem('desenho-v1');
      } catch {}
    const drawing = list.find(q => q.i === id) || list[0] || { i: 'start', t: EXAMPLE, n: 'architecture.arc' };
    if (text == null) text = drawing.t;
    setCurrent(drawing.i);
    state.fileName = saved?.n || drawing.n;
    state.savedText = drawing.t;
    source.value = text;
    try {
      state.model = parse(text);
    } catch {
      state.model = parse(EXAMPLE);
    }
    state.level = saved?.level || levelFromHash();
    if (!canOpen(state.model.nodes.get(state.level))) state.level = '';
    setMode('hand');
    build();
    animateTo(state.scene.bounds, 0);
    update();
  };

  const hot = window.claude?.hot;

  hot?.snapshot?.(() => ({
    t: source.value,
    level: state.level,
    style: state.style,
    theme: state.theme,
    i: state.currentId,
    n: state.fileName,
  }));

  hot?.ready ? hot.ready(start) : start(hot?.data);

  let lastSize = 0;

  const resizeObserver = new ResizeObserver(() => {
    const w = drawing.clientWidth * 3 + drawing.clientHeight;
    if (state.model && Math.abs(w - lastSize) > 4) {
      lastSize = w;
      build();
      animateTo(state.scene.bounds, 0);
    }
  });

  resizeObserver.observe(drawing);
})(globalThis.Arc23);
