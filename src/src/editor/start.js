// Starts the editor: the drawing, the style and the theme of the last visit.
(Arc23 => {
  const { editor, parse, BLANK, STYLES, DEFAULT_STYLE } = Arc23;

  const {
    state,
    drawing: area,
    source,
    animateTo,
    build,
    levelFromHash,
    canOpen,
    readRecent,
    lastValidModel,
    isReadyMade,
    setCurrent,
    update,
    setMode,
    restingTool,
    readSaved,
  } = editor;

  // the drawing of the first visit, with none saved: the same as New
  const FIRST = BLANK;

  // the size of the area of the drawing at the last time the drawing was made for it
  let lastWidth = 0,
    lastHeight = 0;

  const start = saved => {
    let text = saved?.t;
    state.style = saved?.style || readSaved('style');
    state.theme = saved?.theme || readSaved('theme');
    if (state.theme !== 'dark') state.theme = 'light';
    if (!STYLES.includes(state.style)) state.style = DEFAULT_STYLE;
    // the drawing of this tab; in a new tab, the last one used
    const list = readRecent();
    const id = saved?.i || readSaved('openDrawing');
    const drawing =
      list.find(q => q.i === id) ||
      // the page was replaced with this drawing open, and it is not in the list: it goes on as the same one
      (saved?.i && text != null && { i: saved.i, t: null, n: 'architecture.arc' }) ||
      list[0] || { i: 'start', t: FIRST, n: 'architecture.arc' };
    if (text == null) text = drawing.t;
    setCurrent(drawing.i);
    state.fileName = saved?.n || drawing.n;
    // A page that was replaced may not know which text it had saved. The one in the list may be of another tab, so it is not
    // taken for it: with none, a text that is not the same becomes a copy. An example has nothing to keep
    state.savedText = saved?.t == null ? drawing.t : (saved.s ?? (isReadyMade(text) ? text : null));
    state.validText = saved?.v ?? drawing.v;
    editor.replaceSource(text, { cursor: 'start', scrollTop: 0, reveal: false });
    let wrong = false;
    try {
      state.model = parse(text);
    } catch {
      state.model = lastValidModel();
      wrong = true;
    }
    state.level = saved?.level || levelFromHash();
    if (!canOpen(state.model.nodes.get(state.level))) state.level = '';
    setMode(restingTool());
    // update draws the text, unless there is an error in it: then its last valid drawing, or none, shows behind the message
    if (wrong) {
      build();
      animateTo(state.scene.bounds, 0);
    }
    update();
    // the observer below draws again only if the area has another size. A hidden one is measured when it shows
    if (area.clientWidth) [lastWidth, lastHeight] = state.scene.size;
  };

  const hot = window.claude?.hot;

  hot?.snapshot?.(() => ({
    t: source.value,
    s: editor.storedText(),
    v: state.validText,
    level: state.level,
    style: state.style,
    theme: state.theme,
    i: state.currentId,
    n: state.fileName,
  }));

  hot?.ready ? hot.ready(start) : start(hot?.data);

  // Draws again for the size of now. A drawing that was fitted is fitted again; one that the person moved or zoomed keeps
  // the zoom and what is in the middle.
  // A hidden drawing has no usable dimensions. On reveal, build synchronously before a command uses the scene,
  // and record the dimensions so the observer cannot later replace that command's view.
  const prepareVisibleDrawing = () => {
    const width = area.clientWidth, height = area.clientHeight;
    if (!width || !height || !state.model) return false;
    // a change of level in the middle of its way arrives first
    if (state.arrive) editor.stopAnimation();
    const view = editor.homeView(),
      fitted = editor.isLeftFitted(view),
      moved = editor.isMovedUnderPanel();
    lastWidth = width;
    lastHeight = height;
    build();
    animateTo(fitted ? editor.levelView() : editor.viewForNow(view), 0);
    if (moved && !fitted) editor.followPanel({ kept: true });
    return true;
  };
  editor.prepareVisibleDrawing = prepareVisibleDrawing;

  const resizeObserver = new ResizeObserver(() => {
    const width = area.clientWidth, height = area.clientHeight;
    if (!width || !height || !state.model) return;
    if (Math.abs(width - lastWidth) > 1 || Math.abs(height - lastHeight) > 1) prepareVisibleDrawing();
  });

  resizeObserver.observe(area);
})(globalThis.Arc23);
