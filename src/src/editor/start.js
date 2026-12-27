// Starts the editor: the drawing, the style and the theme of the last visit.
(Arc23 => {
  const { editor, parse, EXAMPLES, STYLES, DEFAULT_STYLE } = Arc23;

  const {
    state,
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

  // the drawing of the first visit
  const FIRST = EXAMPLES[0].text;

  // some names of the items saved in the browser are in Portuguese
  const start = saved => {
    let text = saved?.t;
    state.style = saved?.style;
    if (!state.style)
      try {
        state.style = localStorage.getItem('estilo-v1');
      } catch {}
    state.theme = saved?.theme;
    if (!state.theme)
      try {
        state.theme = localStorage.getItem('tema-v1');
      } catch {}
    if (state.theme !== 'dark') state.theme = 'light';
    if (!STYLES.includes(state.style)) state.style = DEFAULT_STYLE;
    // the drawing of this tab; in a new tab, the last one used
    const list = readRecent();
    let id = saved?.i;
    if (!id)
      try {
        id = sessionStorage.getItem('desenho-v1');
      } catch {}
    const drawing = list.find(q => q.i === id) || list[0] || { i: 'start', t: FIRST, n: 'architecture.arc' };
    if (text == null) text = drawing.t;
    setCurrent(drawing.i);
    state.fileName = saved?.n || drawing.n;
    state.savedText = drawing.t;
    editor.replaceSource(text, { cursor: 'start', scrollTop: 0, reveal: false });
    try {
      state.model = parse(text);
    } catch {
      state.model = parse(FIRST);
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

  let lastWidth = 0, lastHeight = 0;

  // A hidden drawing has no usable dimensions. On reveal, build synchronously before a command uses the scene,
  // and record the dimensions so the observer cannot later replace that command's view.
  const prepareVisibleDrawing = () => {
    const width = drawing.clientWidth, height = drawing.clientHeight;
    if (!width || !height || !state.model) return false;
    lastWidth = width;
    lastHeight = height;
    build();
    return true;
  };
  editor.prepareVisibleDrawing = prepareVisibleDrawing;

  const resizeObserver = new ResizeObserver(() => {
    const width = drawing.clientWidth, height = drawing.clientHeight;
    if (!width || !height || !state.model) return;
    if (Math.abs(width - lastWidth) > 1 || Math.abs(height - lastHeight) > 1) {
      prepareVisibleDrawing();
      animateTo(state.scene.bounds, 0);
    }
  });

  resizeObserver.observe(drawing);
})(globalThis.Arc23);
