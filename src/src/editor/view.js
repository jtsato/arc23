// What is on screen: zoom, position, the drawing of the level and its legend.
(Arc23 => {
  const { editor, warningDetails, ROLE_NAMES, ROLE_COLORS, legendItems, legendIconSvg, escapeXml, composer, paint, themesOf, C4_CURVED } = Arc23;
  const { state, $, drawing, isNarrow, THEME_ICONS, DIRECTION_ICONS, kindLabel, kindIcon, t, coreText, onLanguage } =
    editor;

  const setView = v => {
    state.view = v;
    const box = v.join(' ');
    // the boxes move away from under a still mouse
    if (box !== drawing.getAttribute('viewBox')) editor.dropMouseFocus?.();
    drawing.setAttribute('viewBox', box);
    $('zoom-level').textContent = Math.round((drawing.clientWidth / v[2]) * 100) + '%';
  };

  // Stops the animation. If it has an end callback, as on the way to another level, arrives at its end at once, and
  // at the end of the one that the callback starts
  const stopAnimation = () => {
    let arrived = false;
    cancelAnimationFrame(state.frameRequest);
    while (state.arrive) {
      const arrive = state.arrive;
      state.arrive = null;
      arrive();
      cancelAnimationFrame(state.frameRequest);
      arrived = true;
    }
    return arrived;
  };

  // ease says how much of the way, from one view to the other, is done at each fraction of the time; by default, it
  // starts fast and slows down
  const animateTo = (to, ms, done, ease = k => k * (2 - k)) => {
    cancelAnimationFrame(state.frameRequest);
    state.arrive = null;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches || !ms) {
      setView(to);
      done && done();
      return;
    }
    const a = state.view,
      t0 = performance.now(),
      f = t => {
        const k = Math.min(1, Math.max(0, (t - t0) / ms)),
          e = ease(k, a, to);
        setView(a.map((v, i) => v + (to[i] - v) * e));
        if (k < 1) state.frameRequest = requestAnimationFrame(f);
        else {
          state.arrive = null;
          done && done();
        }
      };
    state.arrive =
      done &&
      (() => {
        setView(to);
        done();
      });
    state.frameRequest = requestAnimationFrame(f);
  };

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

  // how much room the legend takes at the bottom; the toolbar and the drawing stop before it
  const legendSpace = () => {
    layoutClassicLegend();
    const gap = state.scene?.variant === 'c4-classic' ? 1 : 8;
    const h = $('legend').hidden ? 12 : $('canvas').clientHeight - $('legend').offsetTop + gap;
    $('canvas').style.setProperty('--legend-space', h + 'px');
    return Math.max(62, h);
  };

  const updateCanvasClass = () =>
    ($('canvas').className = [state.style === 'sketch' ? state.style : 'c4', state.scene?.theme, state.mode].join(' '));

  // the view that puts bounds in the middle of the free area, between the toolbar, the legend and the panel, if it is open
  function frameView(bounds, withPanel, max = 1.5) {
    const width = drawing.clientWidth || 600,
      height = drawing.clientHeight || 400,
      [left, top, bottom] = state.scene.margins,
      freeWidth = Math.max(80, width - left - (withPanel ? 296 : 10)),
      // in C4 Classic the taller legend may leave less room; the drawing shrinks to stay clear of it
      freeHeight = Math.max(state.scene.variant === 'c4-classic' ? 0.05 : 80, height - top - bottom),
      // no floor above the size that fits: a tall drawing must still stay clear of the legend in a low window
      k = Math.max(1e-6, Math.min(freeWidth / bounds[2], freeHeight / bounds[3], max));
    return [
      bounds[0] + bounds[2] / 2 - (left + freeWidth / 2) / k,
      bounds[1] + bounds[3] / 2 - (top + freeHeight / 2) / k,
      width / k,
      height / k,
    ];
  }

  const fitView = () => frameView(state.scene.content, !$('panel').hidden && !isNarrow());

  // true while the person has not changed the zoom or the position of the screen
  const isFitted = () =>
    [state.scene.bounds, frameView(state.scene.content, true)].some(q =>
      q.every((v, i) => Math.abs(v - state.view[i]) < 1),
    );

  // The name of the drawing and the path of levels come first in the bar, then the names of the styles, then the logo.
  // The styles show their names, and the logo shows, only if that does not change the height of the bar, nor wrap or cut
  // the name and the path. It starts from the icons alone and no logo, so the result depends only on what there is now,
  // and all is measured before the screen is painted again
  const fitBar = () => {
    const logo = $('logo'),
      styles = $('styles'),
      measure = () => [
        document.querySelector('header').offsetHeight,
        ...[$('levels'), ...$('levels').querySelectorAll('.level-step')].flatMap(e => [e.offsetHeight, e.scrollWidth - e.clientWidth]),
        document.documentElement.scrollWidth,
      ],
      // the first measure is the height of the bar, which stays; the others may not grow
      worseThan = least => measure().some((v, i) => (i ? v > least[i] : v !== least[i])),
      // what goes past the window has no way to be reached, and another part as wide would hide it from the measure
      past = () =>
        [...document.querySelectorAll('header button')].some(
          e => e.checkVisibility() && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1,
        );
    // the logo out of the flow, where it keeps the focus
    logo.hidden = false;
    logo.style.position = 'absolute';
    styles.classList.add('icons');
    const icons = measure();
    styles.classList.remove('icons');
    styles.classList.toggle('icons', worseThan(icons) || past());
    const without = measure();
    logo.style.position = '';
    logo.hidden = worseThan(without) || past();
  };
  addEventListener('resize', fitBar);

  // Curved arrows in C4, in the Preferences: until the person chooses, it follows colors.js, and so it does with another
  // value in the storage
  let curveChoice = '';
  try {
    curveChoice = localStorage.getItem('c4-arrows-v1');
  } catch {}

  const curvesArrows = () => curveChoice === 'curved' || (curveChoice !== 'straight' && C4_CURVED);

  const setCurvedArrows = on => {
    curveChoice = on ? 'curved' : 'straight';
    try {
      localStorage.setItem('c4-arrows-v1', curveChoice);
    } catch {}
    build();
    // the view stays where the person left it
    animateTo(state.view, 0);
  };

  function build() {
    // Measure the drawing as it would be in the split, even while code-only hides the canvas.
    const hiddenCanvas = document.querySelector('main').classList.contains('screen-code-only');
    if (hiddenCanvas) document.querySelector('main').classList.remove('screen-code-only');
    const direction = state.keptDirection?.level === state.level ? state.keptDirection.d : 'auto';
    const sceneFor = composer(state.model, state.level, direction, state.style, state.theme, false, curvesArrows());
    state.scene = sceneFor(600, 500);
    updateLegend(); // the height of the legend counts in the free space
    const width = drawing.clientWidth || 600,
      height = drawing.clientHeight || 400;
    // the toolbar takes the room that the legend leaves, and in a low window it moves the legend
    editor.showCloud?.();
    editor.fitToolbar();
    const bottom = legendSpace();
    // the room the toolbar takes, at the side or, lying down, at the top
    const bar = $('toolbar').getBoundingClientRect(),
      canvas = $('canvas').getBoundingClientRect(),
      [left, top] = isNarrow()
        ? [8, bar.bottom - canvas.top + (state.scene.variant === 'c4-classic' ? 1 : 6)]
        : [bar.right - canvas.left + 4, 10],
      freeWidth = Math.max(80, width - left - 10),
      // in C4 Classic the taller legend may leave less room; the drawing shrinks to stay clear of it
      freeHeight = Math.max(state.scene.variant === 'c4-classic' ? 0.05 : 80, height - top - bottom);
    state.scene = sceneFor(freeWidth, freeHeight);
    state.scene.level = state.level;
    state.scene.content = state.scene.bounds;
    state.scene.margins = [left, top, bottom];
    state.scene.bounds = frameView(state.scene.content);
    if (hiddenCanvas) document.querySelector('main').classList.add('screen-code-only');
    editor.keepFocus(() => {
      drawing.innerHTML =
        paint(state.scene, state.model, state.level, true) + '<g id="overlay" pointer-events="none"></g>';
      editor.boxTheFrame();
    });
    updateCanvasClass();
    // the icon shows the current theme; it goes away when the style has only one
    const otherTheme = themesOf(state.style).find(t => t !== state.scene.theme);
    $('theme').hidden = !otherTheme;
    if (otherTheme) {
      $('theme').innerHTML = THEME_ICONS[state.scene.theme];
      $('theme').title = t(otherTheme === 'light' ? 'theme.toLight' : 'theme.toDark');
      $('theme').ariaLabel = $('theme').title;
    }
    const styleItem = document.querySelector(`#style-menu [data-style="${state.style}"]`),
      styleButton = $('style-button');
    if (styleItem && styleButton) {
      document.querySelectorAll('#style-menu [data-style]').forEach(b => b.setAttribute('aria-checked', b === styleItem));
      const current = styleButton.querySelector('.style-current');
      current.replaceChildren(styleItem.querySelector('svg').cloneNode(true), document.createTextNode(styleItem.querySelector('span').textContent));
      styleButton.title = styleItem.title;
      styleButton.setAttribute('aria-label', t('bar.styles') + ': ' + styleItem.querySelector('span').textContent);
    }
    const path = state.level ? state.level.split('.') : [];
    // from here on the model says what the title is: translating the page does not write over it
    delete $('title').dataset.i18n;
    $('title').textContent = state.model.title || t('bar.untitled');
    const diagramName = state.model.title || t('bar.untitled'),
      diagramIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h10l4 4v14H5zM15 3v4h4M8 12h3v3H8zM14 16h2M11 13h3v3" /></svg>',
      parent = id => id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '',
      siblings = state.level ? [...state.model.nodes.values()].filter(n => parent(n.id) === parent(state.level) && n.kids > 0) : [],
      steps = ['', ...path.map((_, i) => path.slice(0, i + 1).join('.'))];
    $('levels').innerHTML = steps.map(p => {
      const node = p && state.model.nodes.get(p),
        name = escapeXml(node ? node.title : diagramName),
        icon = node ? kindIcon(node.kind) : diagramIcon,
        label = node ? name : escapeXml(t('bar.overview') + ': ' + diagramName),
        current = p === state.level,
        trigger = `<button type="button" class="level-step" data-level="${escapeXml(p)}" aria-label="${label}" title="${label}"${current ? ' aria-current="page"' : ''}>${icon}<span>${name}</span></button>`;
      if (!current || siblings.length < 2) return trigger;
      const items = siblings.map(n => `<button type="button" role="menuitemradio" tabindex="-1" data-sibling="${escapeXml(n.id)}" aria-checked="${n.id === p}">${kindIcon(n.kind)}<span>${escapeXml(n.title)}</span></button>`).join('');
      return `<span class="level-current">${trigger}<button type="button" class="level-more" aria-label="${escapeXml(t('bar.siblings'))}" aria-haspopup="menu" aria-expanded="false" aria-controls="level-menu"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg></button><span id="level-menu" class="float" role="menu" aria-label="${escapeXml(t('bar.siblings'))}" hidden>${items}</span></span>`;
    }).join('<i aria-hidden="true">/</i>');
    fitBar();
    // drawing again, as when the screen changes size, does not erase the message of an error in the text
    if (!state.errorLine) {
      const [kind, message] = warningDetails.length
        ? ['error', coreText(warningDetails[0]) + '.']
        : state.scene.lost
          ? ['', t('status.lost', { n: state.scene.lost })]
          : state.level && !state.model.nodes.get(state.level).kids
            ? ['', t('status.emptyLevel')]
            : state.model.nodes.size
              ? ['together', t('status.together')]
              : ['', t('status.start')];
      $('status').className = kind;
      $('status').textContent = message;
    }
    $('auto-arrange').disabled = !editor.hasHints(state.level);
    $('direction').disabled = state.scene.nodes.length < 2;
    $('direction').innerHTML = DIRECTION_ICONS[+state.scene.horizontal];
    $('direction').title = t(state.scene.horizontal ? 'dir.toVertical' : 'dir.toHorizontal');
    $('direction').ariaLabel = $('direction').title;
    editor.drawOverlay();
  }

  // the names of the legend beside the drawing; the one in the images stays in English
  const CLASSIC_NAMES = {
    Person: 'legend.person',
    'Software System': 'legend.system',
    Container: 'legend.container',
    Component: 'legend.component',
    'External System': 'legend.externalSystem',
  };

  const legendName = name => {
    if (state.scene.variant === 'c4-classic') return t(CLASSIC_NAMES[name]);
    // in C4, the names are the titles of the systems, and one word for the people
    if (state.scene.style === 'c4')
      return name === 'People' && state.scene.nodes.some(n => state.model.nodes.get(n.id.split('.')[0]).kind === 'person')
        ? t('legend.people')
        : name;
    if (name === 'Asynchronous') return t('legend.async');
    return t('role.' + Object.keys(ROLE_NAMES).find(role => ROLE_NAMES[role] === name));
  };

  // With no height for the five stacked bands, they go side by side and break into rows, leaving room for the buttons.
  const layoutClassicLegend = () => {
    const legend = $('legend');
    if (legend.dataset.classic !== 'true') {
      delete legend.dataset.flow;
      return;
    }
    const canvas = $('canvas'),
      style = getComputedStyle(canvas),
      size = name => parseFloat(style.getPropertyValue(name)) || 0,
      edge = size('--edge'),
      gap = size('--gap'),
      pad = size('--pad'),
      button = size('--button'),
      // --group is a calc() in the style sheet; its real height is the height of the controls group
      group = $('controls').getBoundingClientRect().height || button + 2 * pad,
      // the toolbar keeps at least Select, Connect, External and More, with its rule, and on a wide screen undo and redo;
      // some room is also kept for the drawing between the buttons and the legend
      buttons = isNarrow() ? edge + group + gap : edge + 4 * button + 2 * pad + 9 + gap + group,
      drawing = isNarrow() ? edge + group + 6 + 80 + 8 : 10 + 80 + 8,
      reserve = Math.max(buttons, drawing);
    legend.dataset.flow = 'false';
    const top = legend.getBoundingClientRect().top - canvas.getBoundingClientRect().top;
    legend.dataset.flow = String(top < reserve);
  };

  const updateLegend = () => {
    const l = legendItems(state.scene, state.model),
      sketch = state.scene.style !== 'c4',
      classic = state.scene.variant === 'c4-classic',
      sample = x => {
        if (x.dashed) return '<i class="dashed" aria-hidden="true"></i>';
        if (!sketch) return `<i style="background:${x.color}"></i>`;
        const kind = x.icons[0], role = Object.keys(ROLE_NAMES).find(r => ROLE_NAMES[r] === x.name),
          label = kind === null ? '' : kindLabel(kind), name = legendName(x.name),
          redundant = !label || label.toLocaleLowerCase() === name.toLocaleLowerCase() || (role === 'people' && kind === 'person'),
          colors = ROLE_COLORS[role];
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="color:light-dark(${colors[2]},${colors[0]})" ${redundant ? 'aria-hidden="true"' : `role="img" aria-label="${escapeXml(label)}"`}>${legendIconSvg(kind, 0, 0, 1)}</svg>`;
      },
      h = l
        .map(x =>
          classic
            ? `<span class="band" style="background:${x.color};color:${x.text}">${escapeXml(legendName(x.name))}</span>`
            : `<span>${sample(x)}${escapeXml(legendName(x.name))}</span>`,
        )
        .join('');
    $('legend').dataset.sketch = String(sketch);
    $('legend').dataset.classic = String(classic);
    $('legend').hidden = !l.length;
    if ($('legend-items').innerHTML !== h) $('legend-items').innerHTML = h;
    layoutClassicLegend();
  };

  const toScene = (x, y) => {
    const p = new DOMPoint(x, y).matrixTransform(drawing.getScreenCTM().inverse());
    return [p.x, p.y];
  };

  const zoomBy = (k, cx, cy) => {
    // the wheel, the pinch, the buttons and the keys end the wait and the focus of a box
    editor.focusBox();
    // the zoom is about a spot of the screen: arriving at once changes what is under it
    const spot = new DOMPoint(cx, cy).matrixTransform(drawing.getScreenCTM());
    if (stopAnimation()) [cx, cy] = toScene(spot.x, spot.y);
    const w = Math.min(state.scene.bounds[2] * 6, Math.max(160, state.view[2] * k));
    k = w / state.view[2];
    setView([cx - (cx - state.view[0]) * k, cy - (cy - state.view[1]) * k, w, state.view[3] * k]);
  };

  const viewCenter = () => [state.view[0] + state.view[2] / 2, state.view[1] + state.view[3] / 2];

  onLanguage(() => {
    if (state.scene) build();
  });

  Object.assign(editor, {
    curvesArrows,
    setCurvedArrows,
    legendSpace,
    setView,
    animateTo,
    stopAnimation,
    smoothly,
    updateCanvasClass,
    frameView,
    fitView,
    isFitted,
    build,
    toScene,
    zoomBy,
    viewCenter,
  });
})(globalThis.Arc23);
