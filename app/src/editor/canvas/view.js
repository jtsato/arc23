// The drawing of the open level.
(Arc23 => {
  const { editor, warningDetails, STYLE_LIST, styleOf, composer, paint, BOX_WIDTH, BOX_HEIGHT } = Arc23;

  const {
    state,
    $,
    drawing,
    isNarrow,
    DIRECTION_ICONS,
    t,
    coreText,
    onLanguage,
    readSaved,
    save,
    endSlide,
    keepFit,
    animateTo,
    leastHeight,
    frameView,
    fitMargin,
    withMargin,
    updateLegend,
    legendSpace,
    fadeLegend,
    showBar,
    showTheme,
  } = editor;

  // the boxes glide from the old place to the new one, so the change can be followed
  const smoothly = change => {
    const positions = () =>
        new Map([...drawing.querySelectorAll('.n')].map(g => [g.dataset.id, g.getBoundingClientRect()])),
      a = positions(),
      levelBefore = state.level,
      m = change();
    if (state.level !== levelBefore || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const k = state.view[2] / drawing.clientWidth;
    drawing.querySelectorAll('.n').forEach(g => {
      const r = a.get(g.dataset.id) || a.get(m?.[g.dataset.id]);
      if (!r) return g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
      const q = g.getBoundingClientRect(),
        x = (r.left - q.left) * k,
        y = (r.top - q.top) * k;
      if (Math.hypot(x, y) > 1)
        g.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }], {
          duration: 380,
          easing: 'cubic-bezier(.3,0,.2,1)',
        });
    });
    drawing
      .querySelectorAll('.g')
      .forEach(g => g.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 480 }));
  };

  const updateCanvasClass = () => {
    $('canvas').className = [state.scene?.theme, state.mode].join(' ');
    drawing.style.fontFamily = styleOf(state.style).image.font;
  };

  // Curved arrows, in the Preferences, for the styles that give the choice: until the person chooses, it follows
  // colors.js, and so it does with another value in the storage
  const curveChoices = new Map();
  for (const { choice } of STYLE_LIST.map(s => s.arrows))
    if (choice && !curveChoices.has(choice.id)) curveChoices.set(choice.id, readSaved(choice.saved));

  // of the open style or, if it gives no choice, of the first one that does
  const curvesArrows = (choice = [styleOf(state.style), ...STYLE_LIST].find(s => s.arrows.choice)?.arrows.choice) => {
    const chosen = curveChoices.get(choice?.id);
    return chosen === 'curved' || (chosen !== 'straight' && !!choice?.curved);
  };

  const setCurvedArrows = (choice, on) => {
    const chosen = on ? 'curved' : 'straight';
    curveChoices.set(choice.id, chosen);
    save(choice.saved, chosen);
    build();
    // the view stays where the person left it
    animateTo(state.view, 0);
  };

  // The style names each box by its title. Its name gets the other texts seen in it too, in their order: whoever uses the
  // voice says what is on the screen. Read from the drawing, they are right in every style and in every language. A title
  // broken in lines, or that ends in an ellipsis for lack of room, is still said whole, and once. The style supplies
  // the whole technology on its line when it too ends in an ellipsis
  function nameBoxes() {
    const joined = text => text.replace(/\s+/g, '');
    for (const box of drawing.querySelectorAll('.n')) {
      const title = box.getAttribute('aria-label'),
        whole = joined(title);
      let name = title,
        seen = '',
        between = ', ';
      for (const text of box.querySelectorAll('text'))
        for (const line of text.childElementCount ? text.children : [text]) {
          const words = (line.dataset.whole ?? line.textContent).trim();
          if (!words) continue;
          if (seen !== whole) {
            const start = seen + joined(words);
            if (whole.startsWith(start)) {
              seen = start;
              continue;
            }
            seen = whole;
            if (words.endsWith('…') && whole.startsWith(start.slice(0, -1))) continue;
          }
          name += (text.nextElementSibling?.matches('.opener') ? ', ' : between) + words;
          between = ' ';
        }
      box.setAttribute('aria-label', name);
    }
  }

  // The button that goes up lies over the drawing, at the right of the toolbar that stands. Only where it would cover a box,
  // a fitted drawing starts after it: at its right or below it, where it shows larger
  const clearOfUp = () => {
    const button = $('up-level');
    if (button.hidden || isNarrow()) return;
    const { scene } = state,
      [left, top, bottom] = scene.margins,
      room = 4,
      right = button.offsetLeft + button.offsetWidth + room,
      under = button.offsetTop + button.offsetHeight + room,
      // in an empty level, also where its first box would be
      areas = [...scene.nodes, ...(scene.vacant ? [scene.vacant] : [])].map(n => [n.x, n.y, BOX_WIDTH, BOX_HEIGHT]),
      fitted = withPanel => frameView(scene.fitArea, withPanel);
    const covers = [false, true].some(withPanel => {
      const [x, y, w] = fitted(withPanel),
        k = drawing.clientWidth / w;
      return areas.some(
        a =>
          (a[0] - x) * k < right &&
          (a[0] + a[2] - x) * k > button.offsetLeft - room &&
          (a[1] - y) * k < under &&
          (a[1] + a[3] - y) * k > button.offsetTop - room,
      );
    });
    if (!covers) return;
    const [aside, below] = [
      [Math.max(left, right), top, bottom],
      [left, Math.max(top, under), bottom],
    ].map(margins => {
      scene.margins = margins;
      return { margins, width: fitted(false)[2] };
    });
    scene.margins = (aside.width <= below.width ? aside : below).margins;
  };

  // the direction for a level that has none written: the one it had on the screen before the last action, or any
  const directionOf = level => (state.keptDirection?.level === level ? state.keptDirection.d : 'auto');

  function build() {
    // a slide ends here: whoever draws again keeps state.view, which would be a point of the way
    endSlide();
    keepFit();
    editor.followPanel({ redrawn: true });
    showBar();
    // Measure the drawing as it would be in the split, even while code-only hides the canvas.
    const hiddenCanvas = document.querySelector('main').classList.contains('screen-code-only');
    if (hiddenCanvas) document.querySelector('main').classList.remove('screen-code-only');
    const sceneFor = composer(state.model, state.level, directionOf(state.level), state.style, state.theme, false, curvesArrows());
    state.scene = sceneFor(600, 500);
    updateLegend(); // the height of the legend counts in the free space
    const width = drawing.clientWidth || 600,
      height = drawing.clientHeight || 400;
    // the toolbar takes the room that the legend leaves, and in a low window it moves the legend
    editor.showCloud?.();
    editor.fitToolbar();
    const bottom = legendSpace();
    fadeLegend();
    // the room the toolbar takes, at the side or, lying down, at the top
    const bar = $('toolbar').getBoundingClientRect(),
      canvas = $('canvas').getBoundingClientRect(),
      [left, top] = isNarrow()
        ? [8, bar.bottom - canvas.top + 6]
        : [bar.right - canvas.left + 4, 10],
      freeWidth = Math.max(80, width - left - 10),
      freeHeight = Math.max(leastHeight(), height - top - bottom);
    state.scene = sceneFor(freeWidth, freeHeight);
    state.scene.level = state.level;
    state.scene.margin = fitMargin(state.scene.bounds, [freeWidth, freeHeight]);
    // the copies place the legend by content, so it keeps the margin of the layout
    state.scene.content = state.scene.bounds;
    state.scene.fitArea = withMargin(state.scene.bounds, state.scene.margin);
    state.scene.margins = [left, top, bottom];
    clearOfUp();
    // the area it was made for
    state.scene.size = [width, height];
    // and the part of it that is free for the drawing
    state.scene.room = [freeWidth, freeHeight];
    state.scene.bounds = frameView(state.scene.fitArea);
    // the views that count as fitted: without the panel and with it
    state.scene.fits = [state.scene.bounds, frameView(state.scene.fitArea, true)];
    if (hiddenCanvas) document.querySelector('main').classList.add('screen-code-only');
    editor.keepFocus(() => {
      drawing.innerHTML =
        paint(state.scene, state.model, state.level, { open: n => t('drawing.open', { n }) }) + '<g id="overlay" pointer-events="none"></g>';
      editor.markLevelBox();
      editor.markDomains();
      nameBoxes();
    });
    updateCanvasClass();
    showTheme();
    // drawing again, as when the screen changes size, does not erase the message of an error in the text
    if (!state.errorLine) {
      const [kind, message] = warningDetails.length
        ? ['error', coreText(warningDetails[0]) + '.']
        : state.scene.lost
          ? ['', t('status.lost', { n: state.scene.lost })]
          : state.model.nodes.size
            ? ['together', t('status.together')]
            : ['', t('status.start')];
      $('status').className = kind;
      $('status').textContent = message;
    }
    $('auto-arrange').disabled = !editor.hasHints(state.level);
    $('direction').disabled = editor.boxes().length < 2;
    $('direction').innerHTML = DIRECTION_ICONS[+state.scene.horizontal];
    $('direction').title = t(state.scene.horizontal ? 'dir.toVertical' : 'dir.toHorizontal');
    $('direction').ariaLabel = $('direction').title;
    editor.drawOverlay();
  }

  onLanguage(() => {
    if (state.scene) build();
  });

  Object.assign(editor, { curvesArrows, setCurvedArrows, smoothly, updateCanvasClass, directionOf, build });
})(globalThis.Arc23);
