// What is on screen: zoom, position, the drawing of the level and its legend.
(Arc23 => {
  const { editor, warningDetails, isPerson, STYLE_LIST, styleOf, legendItems, legendIconSvg, boxesOf, escapeXml, interfaceIcon, lineIcon, composer, paint, BOX_WIDTH, BOX_HEIGHT } = Arc23;
  const { state, $, drawing, isNarrow, THEME_ICONS, DIRECTION_ICONS, kindLabel, kindIcon, t, coreText, onLanguage, readSaved, save } =
    editor;

  // where the screen is going: during an animation, state.view is a point of the way
  let heading,
    // the view that slideTo goes to, until it arrives
    sliding = null;

  // Whoever uses the voice says what is seen in the button, so its name has the percentage. The title is the same, or a
  // screen reader would read both
  const nameZoom = () => {
    const button = $('zoom-level');
    button.title = button.ariaLabel = `${t('bar.zoomOptions')}: ${button.textContent.trim()}`;
  };
  nameZoom();
  onLanguage(nameZoom);

  // The two names would take the room of the legend, whose rows then take types off the toolbar. Auto-arrange is an icon
  // beside the code or on a small screen. Clear positions is one too on a phone, and wherever its name would make the
  // legend taller: this is measured, for it depends on the language, the font and the style. The name stays, unseen
  const fitPositions = () => {
    const width = $('canvas').clientWidth,
      clear = $('auto-arrange').classList,
      legendHeight = icon => {
        clear.toggle('as-icon', icon);
        controlsWidth();
        return $('legend').offsetHeight;
      };
    $('organize').classList.toggle('as-icon', width <= 960);
    const least = legendHeight(true);
    if (width <= 540) return;
    // up to 760 the legend is above the group, and 240 px are for undo and redo with a short legend
    if (legendHeight(false) > least || (width <= 760 && width - $('controls').offsetWidth < 240)) legendHeight(true);
  };

  // the legend ends where the group at the right starts. Rounded up: offsetWidth may round down, over the gap. Only the
  // legend has the width: on the canvas, each measure would look at the style of the whole drawing again
  const controlsWidth = () =>
    $('legend').style.setProperty('--controls-width', Math.ceil($('controls').getBoundingClientRect().width) + 'px');

  const showView = v => {
    state.view = v;
    const box = v.join(' ');
    // the boxes move away from under a still mouse
    if (box !== drawing.getAttribute('viewBox')) editor.dropMouseFocus?.();
    drawing.setAttribute('viewBox', box);
    editor.placeLabel?.();
    editor.placeDomainField?.();
    const percent = Math.round((drawing.clientWidth / v[2]) * 100) + '%';
    // not in every step of an animation, but only when it changes
    if ($('zoom-level').textContent === percent) return;
    $('zoom-level').textContent = percent;
    nameZoom();
  };

  // The scene that was open when the view was chosen: a view is of the area that this scene was made for. Setting the same
  // view again after a new drawing, as when the theme changes, does not choose another one
  let viewScene = null;
  const headTo = v => {
    if (v !== heading && v !== state.view) viewScene = state.scene;
    heading = v;
  };

  const setView = v => {
    headTo(v);
    showView(v);
  };

  const headedTo = () => heading;

  const endSlide = () => {
    if (!sliding) return false;
    cancelAnimationFrame(state.frameRequest);
    setView(sliding);
    sliding = null;
    return true;
  };

  // Stops the animation. If it has an end callback, as on the way to another level, arrives at its end at once, and
  // at the end of the one that the callback starts. A slide arrives too
  const stopAnimation = () => {
    let arrived = endSlide();
    cancelAnimationFrame(state.frameRequest);
    while (state.arrive) {
      const arrive = state.arrive;
      state.arrive = null;
      arrive();
      cancelAnimationFrame(state.frameRequest);
      arrived = true;
    }
    heading = state.view;
    return arrived;
  };

  // ease says how much of the way, from one view to the other, is done at each fraction of the time; by default, it
  // starts fast and slows down
  const animateTo = (to, ms, done, ease = k => k * (2 - k)) => {
    cancelAnimationFrame(state.frameRequest);
    state.arrive = null;
    sliding = null;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches || !ms) {
      setView(to);
      done && done();
      return;
    }
    headTo(to);
    const a = state.view,
      t0 = performance.now(),
      f = t => {
        const k = Math.min(1, Math.max(0, (t - t0) / ms)),
          e = ease(k, a, to);
        showView(a.map((v, i) => v + (to[i] - v) * e));
        if (k < 1) state.frameRequest = requestAnimationFrame(f);
        else {
          state.arrive = null;
          sliding = null;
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

  // Transition animations, in the Preferences: the zoom from one level to another. Until the person chooses, or with another
  // value in the storage, it follows the system, as Animate arrows. With the system asking for less motion, animateTo moves
  // nothing even if the person chose it, and a zoom that had begun arrives
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let transitionChoice = readSaved('animateTransitions');

  const animatesTransitions = () => transitionChoice === 'on' || (transitionChoice !== 'off' && !reducedMotion.matches);
  // the choice of the person and what the system asks for
  const movesTransitions = () => animatesTransitions() && !reducedMotion.matches;

  // a zoom that had begun has already arrived: a click or a key does that first (levels.js)
  const setTransitions = on => {
    transitionChoice = on ? 'on' : 'off';
    save('animateTransitions', transitionChoice);
  };

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && state.arrive) stopAnimation();
  });

  // An animation that arrives at once when something else comes in the middle, as a press or a new drawing. It is not
  // state.arrive, which means the way to another level
  const slideTo = (to, ms) => {
    animateTo(to, ms);
    if (state.view !== to) sliding = to;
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

  // the least height that a drawing is fitted to. In a style whose legend never covers it, it shrinks to what there is
  const leastHeight = () => (state.scene.style.legend.keepsClear ? 0.05 : 80);

  // how much room the legend takes at the bottom; the toolbar and the drawing stop before it
  const legendSpace = () => {
    const h = $('legend').hidden ? 12 : $('canvas').clientHeight - $('legend').offsetTop + 8;
    $('canvas').style.setProperty('--legend-space', h + 'px');
    return Math.max(62, h);
  };

  // at the right, the panel or only a gap
  const rightRoom = withPanel => (withPanel ? 296 : 10);

  // The free part of the canvas: how much is taken at each side, in pixels, by the toolbar, the legend and the panel, if it
  // is open. On a narrow screen the panel is at the bottom, over the legend
  const freePart = () => {
    const [left, top, bottom] = state.scene.margins,
      open = !$('panel').hidden,
      narrow = isNarrow();
    return {
      left,
      top,
      right: rightRoom(open && !narrow),
      bottom: open && narrow ? Math.max(bottom, $('canvas').clientHeight - $('panel').offsetTop) : bottom,
    };
  };

  const updateCanvasClass = () => {
    $('canvas').className = [state.scene?.theme, state.mode].join(' ');
    drawing.style.fontFamily = styleOf(state.style).image.font;
  };

  // the view that puts bounds in the middle of the free area, between the toolbar, the legend and the panel, if it is open
  function frameView(bounds, withPanel, max = 1.5) {
    const width = drawing.clientWidth || 600,
      height = drawing.clientHeight || 400,
      [left, top, bottom] = state.scene.margins,
      freeWidth = Math.max(80, width - left - rightRoom(withPanel)),
      freeHeight = Math.max(leastHeight(), height - top - bottom),
      // no floor above the size that fits: a tall drawing must still stay clear of the legend in a low window
      k = Math.max(1e-6, Math.min(freeWidth / bounds[2], freeHeight / bounds[3], max));
    return [
      bounds[0] + bounds[2] / 2 - (left + freeWidth / 2) / k,
      bounds[1] + bounds[3] / 2 - (top + freeHeight / 2) / k,
      width / k,
      height / k,
    ];
  }

  // The last view that the tool chose to fit the drawing. It still counts as fitted when the area has another size and the
  // drawing was not made for it yet, or when it was made again without fitting it, as when the theme changes
  let lastFit = null;

  const fitView = () => (lastFit = frameView(state.scene.fitArea, !$('panel').hidden && !isNarrow()));

  // Fits the drawing at once, by the tool and not by the person: with the panel over the drawing, this is known by it, also
  // when no new drawing comes with it
  const refit = () => {
    animateTo(fitView(), 0);
    editor.followPanel({ refitted: true });
  };

  const isNear = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1);

  // true while the person has not changed the zoom or the position of the screen. It compares with the views of the area
  // that the scene was made for, so it is still right after the area changes size and before the drawing is made again
  const isFitted = (view = state.view) => state.scene.fits.some(q => isNear(q, view));

  // the same, also for a view that the tool fitted before the last drawing
  const isLeftFitted = view => isFitted(view) || editor.isFreeFit() || (!!lastFit && isNear(lastFit, view));

  // the middle of the part of an area that the toolbar and the legend leave, in pixels
  const middleOf = ({ size: [width, height], margins: [left, top, bottom] }) => [
    (left + width - rightRoom(false)) / 2,
    (top + height - bottom) / 2,
  ];

  // For the area of now, the view with the same zoom as this one, which may be of another area, and the same point in the
  // middle
  const viewForNow = (view, area = viewScene || state.scene) => {
    const unit = view[2] / area.size[0],
      [x, y] = middleOf(area),
      [toX, toY] = middleOf(state.scene),
      [width, height] = state.scene.size;
    return [view[0] + (x - toX) * unit, view[1] + (y - toY) * unit, width * unit, height * unit];
  };

  // How the screen is, or is going to be, for Undo and Redo to bring it back (history.js). The view is without what the
  // panel over the drawing moved it
  const screenNow = (view = editor.homeView()) => ({
    level: state.level,
    view,
    size: state.scene.size,
    margins: state.scene.margins,
    fitted: isLeftFitted(view),
    found: state.found,
  });

  // Goes to the view of screenNow, with its level open. In an area of another size, as in any change of size, a fitted
  // drawing is fitted, and another one keeps its zoom and what is in the middle
  const showScreen = ({ view, size, margins, fitted }) => {
    const same = [...size, ...margins].every((v, i) => v === [...state.scene.size, ...state.scene.margins][i]);
    animateTo(same ? view : fitted ? editor.levelView() : viewForNow(view, { size, margins }), 0);
    editor.followPanel({ refitted: true });
  };

  // The room around the drawing on the screen, in units of it: FIT_MARGIN pixels, or what the ring of the focus needs around
  // a box at the edge, of which RING_GAP pixels may be of the gap before the toolbar. The 20 units that the layout leaves,
  // which the images use, are fewer pixels in a drawing seen from far, and there they stay
  const LAYOUT_MARGIN = 20,
    FIT_MARGIN = 8,
    RING_ROOM = 16,
    RING_GAP = 4;
  const fitMargin = ([, , w, h], room) => {
    const zooms = [w, h].flatMap((side, i) => {
        const inner = side - 2 * LAYOUT_MARGIN;
        return [(room[i] - 2 * FIT_MARGIN) / inner, (room[i] + 2 * RING_GAP) / (inner + 2 * RING_ROOM)];
      }),
      zoom = Math.min(...zooms, 1.5);
    return zoom > 0 ? Math.min(LAYOUT_MARGIN, Math.max(FIT_MARGIN / zoom, RING_ROOM - RING_GAP / zoom)) : LAYOUT_MARGIN;
  };
  const withMargin = ([x, y, w, h], margin) => {
    const less = LAYOUT_MARGIN - margin;
    return [x + less, y + less, w - 2 * less, h - 2 * less];
  };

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

  // The top bar: the style in use, the title of the drawing and the path of the levels. It comes before the drawing, which
  // has the room that the bar leaves
  function showBar() {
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
      diagramIcon = lineIcon('house', 1.6),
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
      return `<span class="level-current">${trigger}<button type="button" class="level-more" aria-label="${escapeXml(t('bar.siblings'))}" aria-haspopup="menu" aria-expanded="false" aria-controls="level-menu">${interfaceIcon('chevron')}</button><span id="level-menu" class="float" role="menu" aria-label="${escapeXml(t('bar.siblings'))}" hidden>${items}</span></span>`;
    }).join('<i aria-hidden="true">/</i>');
    // the button that goes up. On the Overview there is nowhere to go, and it does not take the focus with it
    const up = $('up-level');
    if (!state.level && document.activeElement === up) editor.setLevelByKeys(true);
    up.hidden = !state.level;
    fitBar();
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
      areas = scene.nodes.map(n => [n.x, n.y, BOX_WIDTH, BOX_HEIGHT]),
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

  function build() {
    // a slide ends here: whoever draws again keeps state.view, which would be a point of the way
    endSlide();
    if (state.scene && isLeftFitted(editor.homeView())) lastFit = editor.homeView();
    editor.followPanel({ redrawn: true });
    showBar();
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
    // the page follows the theme of the drawing (base.css), and the icon shows it
    document.documentElement.dataset.theme = state.theme;
    $('theme').innerHTML = THEME_ICONS[state.theme];
    $('theme').title = t(state.theme === 'dark' ? 'theme.toLight' : 'theme.toDark');
    $('theme').ariaLabel = $('theme').title;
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
    $('direction').disabled = state.scene.nodes.length < 2;
    $('direction').innerHTML = DIRECTION_ICONS[+state.scene.horizontal];
    $('direction').title = t(state.scene.horizontal ? 'dir.toVertical' : 'dir.toHorizontal');
    $('direction').ariaLabel = $('direction').title;
    editor.drawOverlay();
  }

  const updateLegend = () => {
    const l = legendItems(state.scene, state.model),
      { look, keepsClear } = state.scene.style.legend,
      present = new Set(boxesOf(state.scene).map(n => n.kind)),
      nameOf = x => (x.key ? t(x.key) : x.name),
      sample = x => {
        if (x.dashed) return `<i class="dashed" style="border-color:${x.color}" aria-hidden="true"></i>`;
        if (look !== 'icons')
          return x.outline
            ? `<i class="outlined" style="background:${x.color};outline-color:${x.outline}"></i>`
            : `<i style="background:${x.color}"></i>`;
        const kind = x.icons[0],
          // the generic icon is named only when the level has a box of that type
          label = present.has(kind) ? kindLabel(kind) : '', name = nameOf(x),
          redundant = !label || label.toLocaleLowerCase() === name.toLocaleLowerCase() || (x.key === 'role.people' && isPerson(kind));
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="color:${x.color}" ${redundant ? 'aria-hidden="true"' : `role="img" aria-label="${escapeXml(label)}"`}>${legendIconSvg(kind, 0, 0, 1)}</svg>`;
      },
      h = l.map(x => `<span>${sample(x)}${escapeXml(nameOf(x))}</span>`).join('');
    $('legend').dataset.look = look;
    $('legend').toggleAttribute('data-keeps-clear', !!keepsClear);
    $('legend').hidden = !l.length;
    if ($('legend-items').innerHTML !== h) $('legend-items').innerHTML = h;
  };

  // on a narrow screen the legend is one row, which scrolls: it fades at a side only while there is more of it there. A
  // fraction of a pixel left by the rounding is not more
  const fadeLegend = () => {
    const l = $('legend-items'),
      rest = l.scrollWidth - l.clientWidth - l.scrollLeft;
    l.classList.toggle('more-before', l.scrollLeft > 1);
    l.classList.toggle('more-after', rest > 1);
  };
  $('legend-items').addEventListener('scroll', fadeLegend);
  new ResizeObserver(fadeLegend).observe($('legend-items'));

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
    fitPositions,
    controlsWidth,
    setView,
    headedTo,
    animateTo,
    slideTo,
    stopAnimation,
    animatesTransitions,
    movesTransitions,
    setTransitions,
    smoothly,
    updateCanvasClass,
    frameView,
    freePart,
    fitView,
    refit,
    isFitted,
    isLeftFitted,
    viewForNow,
    screenNow,
    showScreen,
    build,
    toScene,
    zoomBy,
    viewCenter,
  });
})(globalThis.Arc23);
