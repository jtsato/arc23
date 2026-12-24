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
    writeRecent,
    setCurrent,
    update,
    setMode,
    OLD_EXAMPLES,
    textHash,
  } = editor;

  // The names of the saved items are in Portuguese since the first versions: changing them would lose the drawings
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
    let list = readRecent(),
      id = saved?.i;
    if (!id)
      try {
        id = sessionStorage.getItem('desenho-v1');
      } catch {}
    // before version 27 there was a single text
    if (!list.length)
      try {
        const v = localStorage.getItem('modelo-v1');
        if (v !== null) list = [{ i: 'v26', t: v, n: 'architecture.arc', q: Date.now() }];
      } catch {}
    // an old example that nobody changed gives way to the current one
    list = list.filter(d => !OLD_EXAMPLES.includes(textHash(d.t)));
    const drawing = list.find(q => q.i === id) || list[0] || { i: 'start', t: EXAMPLE, n: 'architecture.arc' };
    if (text == null) text = drawing.t;
    if (list.length !== readRecent().length) writeRecent(list);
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
