// The tour of the first visit: a card of welcome and up to four steps over the editor, each with a light on what it speaks
// of. It opens by itself once (start.js), and from the Menu. It leaves no trace: it writes nothing in the text, in the
// history or in the storage, and what it changes on the screen, to show it, goes back when it closes.
(Arc23 => {
  const { editor, escapeXml, STYLE_LIST } = Arc23;
  const { state, $, source, drawing, isNarrow, t, onPointer, savedScreen, setScreen, build, screenNow, showScreen, boxElement } = editor;

  const tour = $('tour'),
    shade = tour.querySelector('.shade'),
    holes = [...tour.querySelectorAll('.hole')],
    card = tour.querySelector('.card'),
    back = $('tour-back'),
    next = $('tour-next');

  // how long each style shows, in ms
  const STYLE_TIME = 3000;

  // on: the part of the screen that it needs. areas: what it lights, from what the tour found in the drawing.
  // A step with nothing to show is left out
  const STEPS = [
    {
      title: 'tour.createTitle',
      text: 'tour.createText',
      on: 'drawing',
      areas: () => {
        const buttons = [...$('toolbar').querySelectorAll('button')];
        return [around(areaOf(buttons.slice(buttons.findIndex(b => b.dataset.tool === 'connect'))), 6)];
      },
    },
    {
      title: 'tour.insideTitle',
      text: 'tour.insideText',
      on: 'drawing',
      has: () => found.inside,
      boxes: () => [found.inside],
      areas: () => [around(areaOf([boxElement(found.inside)]), 6)],
      // its text for the finger speaks of the title
      clear: () => areaOf([...$('levels').querySelectorAll('.level-step')]),
    },
    {
      title: 'tour.codeTitle',
      text: 'tour.codeText',
      on: 'code',
      has: () => found.lit.length,
      boxes: () => found.lit.map(n => n.id),
      areas: () => [areaOf([$('code-panel')]), ...found.lit.map(n => around(areaOf([boxElement(n.id)]), 7))],
    },
    {
      title: 'tour.styleTitle',
      text: 'tour.styleText',
      on: 'drawing',
      soft: true,
      areas: () => [around(areaOf([$('style-button')]), 6)],
    },
  ];

  // null while the tour is closed; how the screen was before it: the mode, the style, the view, and the scroll of the code
  let home = null,
    // the box with an inside, and the two of the lines of the code
    found = {},
    steps = [],
    // -1 is the welcome
    at = -1,
    turning = 0;

  // the rectangle around some elements, or null if none shows
  const areaOf = elements => {
    const l = elements.map(e => e?.getBoundingClientRect()).filter(r => r?.width);
    if (!l.length) return null;
    const edge = (side, pick) => pick(...l.map(r => r[side]));
    return [edge('left', Math.min), edge('top', Math.min), edge('right', Math.max), edge('bottom', Math.max)];
  };
  const around = (area, gap) => area && area.map((v, i) => (i < 2 ? v - gap : v + gap)),
    // how much one area covers of another
    over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

  // What the drawing has to show. With an error in the text, its lines are not the ones of the drawing. The two boxes are
  // the ones whose lines are the closest, so that both show in the code
  const look = () => {
    const { nodes } = state.scene,
      open = nodes.filter(n => n.id !== state.level && state.model.nodes.get(n.id)?.kids),
      line = n => state.model.nodes.get(n.id).lineIndex,
      written = state.errorLine ? [] : nodes.filter(n => state.model.nodes.has(n.id)).sort((a, b) => line(a) - line(b)),
      far = i => line(written[i + 1]) - line(written[i]);
    let best = 0;
    for (let i = 1; i < written.length - 1; i++) if (far(i) < far(best)) best = i;
    found = {
      // one of this level before one that is outside it
      inside: (open.find(n => editor.parentId(n.id) === state.level) || open[0])?.id,
      lit: written.slice(best, best + 2).map(n => ({ id: n.id, line: line(n) })),
    };
  };

  // the view of before, or fitted if it was
  const frame = () => (home.screen.fitted ? editor.refit() : showScreen(home.screen));

  // the drawing behind is not the one that the tour opened over
  const isGone = () => state.level !== home.screen.level || state.model !== home.model;

  // Another screen mode or style, only on the screen: neither is saved. The drawing is made again at once for its new area,
  // so that the observer of its size (start.js) finds nothing to do
  const dress = (mode, style) => {
    state.style = style;
    setScreen(mode, false, false);
    if (!editor.prepareVisibleDrawing()) return build();
    if (isGone()) editor.refit();
    else frame();
  };
  const dressAsNeeded = (mode, style) => {
    if (mode !== state.screenMode || style !== state.style) dress(mode, style);
  };

  // where the code or the drawing is hidden, the step shows it. A narrow screen has no room for the two
  const modeFor = step => {
    if (step?.on === 'code') return isNarrow() ? 'code' : 'both';
    if (step && home.mode === 'code') return isNarrow() ? 'diagram' : 'both';
    return home.mode;
  };

  const scrollCode = top => ($('highlight').scrollTop = source.scrollTop = top);

  const unlight = () => $('highlight').querySelectorAll('.lit').forEach(l => l.classList.remove('lit'));

  // every time, as the colored copy of the code may have been written again
  const light = () => {
    unlight();
    const lines = found.lit.map(n => $('highlight').children[n.line]).filter(Boolean);
    for (const l of lines) l.classList.add('lit');
    // where their text is, now
    return () =>
      areaOf(
        lines.map(l => {
          const text = document.createRange();
          text.selectNodeContents(l);
          return text;
        }),
      );
  };

  // the cover, with an opening for each area. A path, which every browser takes in clip-path with several openings
  const cut = areas => {
    const opening = ([x, y, right, bottom]) => {
      const k = Math.min(14, (right - x) / 2, (bottom - y) / 2);
      return `M${x + k} ${y}H${right - k}Q${right} ${y} ${right} ${y + k}V${bottom - k}Q${right} ${bottom} ${right - k} ${bottom}H${x + k}Q${x} ${bottom} ${x} ${bottom - k}V${y + k}Q${x} ${y} ${x + k} ${y}Z`;
    };
    shade.style.clipPath = areas.length ? `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${areas.map(opening).join('')}")` : '';
    holes.forEach((hole, i) => {
      hole.hidden = !areas[i];
      if (!areas[i]) return;
      const [x, y, right, bottom] = areas[i];
      Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: right - x + 'px', height: bottom - y + 'px' });
    });
  };

  // the boxes of the step show whole, whatever zoom the person had. home.moved: the step moved the drawing
  const showBoxes = ids => {
    if (!drawing.clientWidth) return;
    const canvas = drawing.getBoundingClientRect(),
      { left, top, right, bottom } = editor.freePart(),
      area = areaOf(ids.map(boxElement));
    if (area && (area[0] < canvas.left + left - 2 || area[1] < canvas.top + top - 2 || area[2] > canvas.right - right + 2 || area[3] > canvas.bottom - bottom + 2)) {
      editor.refit();
      home.moved = true;
    }
  };

  // moves the drawing so that the box of the step is at the top of the room for it, and the card fits under the box
  const raiseBox = ids => {
    const canvas = drawing.getBoundingClientRect(),
      [x, y, w, h] = state.view,
      up = areaOf(ids.map(boxElement))[1] - canvas.top - editor.freePart().top - 8;
    editor.animateTo([x, y + (up * h) / drawing.clientHeight, w, h], 0);
    home.moved = true;
  };

  // Puts the openings and the card where they go in the screen of now: beside what the step shows or, with no room for that,
  // where it covers the least of it
  const place = (raised = false) => {
    if (!home) return;
    if (isGone()) return closeTour();
    if (home.moved && !raised) {
      home.moved = false;
      if (drawing.clientWidth) frame();
    }
    const step = steps[at];
    if (!step) {
      card.style.left = card.style.top = '';
      return cut([]);
    }
    if (step.boxes && !raised) showBoxes(step.boxes());
    const width = innerWidth,
      height = innerHeight,
      gap = 16,
      edge = 12,
      inside = (v, size, room) => Math.max(edge, Math.min(v, room - size - edge)),
      areas = step
        .areas()
        .filter(Boolean)
        .map(([x, y, right, bottom]) => [Math.max(4, x), Math.max(4, y), Math.min(width - 4, right), Math.min(height - 4, bottom)]);
    let w, h, middle, low;
    const shape = wide => {
      card.classList.toggle('wide', wide);
      w = card.offsetWidth;
      h = card.offsetHeight;
      middle = (width - w) / 2;
      low = height - h;
    };
    shape(false);
    cut(areas);
    // nothing of it is on the screen: the card alone, in the middle
    if (!areas.length) return Object.assign(card.style, { left: middle + 'px', top: inside(low / 2, h, height) + 'px' });
    const [x, y, right, bottom] = areas[0];
    const best = (spots, clear) =>
        spots
          .map(([left, top]) => [inside(left, w, width), inside(top, h, height)])
          .map(([left, top]) => ({ left, top, covers: clear.reduce((sum, a) => sum + over(a, [left, top, left + w, top + h]), 0) }))
          .reduce((a, b) => (b.covers < a.covers ? b : a));
    let choose = () => {
      const spots = [
        [right + gap, y],
        [x, bottom + gap],
        [x, y - gap - h],
        [x - gap - w, y + 60],
        [middle, low],
      ];
      // the drawing changes with the styles: the card stays at a side of it
      if (step.soft) spots.splice(0, spots.length, width < 700 ? [middle, low] : [width - w, bottom + gap]);
      return best(spots, [...areas, step.clear?.()].filter(Boolean));
    };
    if (step.on === 'code') {
      const lines = light(),
        codeAlone = !drawing.clientWidth;
      home.scroll ??= source.scrollTop;
      const panel = source.getBoundingClientRect();
      // beside the drawing, the card is not over the code
      choose = () =>
        codeAlone
          ? best([[middle, low], [width - w, low], [middle, y]], [lines()].filter(Boolean))
          : best([[right + gap, low], [width - w, low], [right + gap, y], [width - w, y]], areas);
      // the lines go to the top of the code when they do not show, or the card would be over them
      const lit = lines();
      if (lit && (lit[1] < panel.top || lit[3] > panel.bottom || (codeAlone && choose().covers)))
        scrollCode(source.scrollTop + lit[1] - panel.top - edge);
    }
    let spot = choose();
    // with longer texts or another font there may be no place for it: wider, it is lower
    if (spot.covers && !step.soft) {
      const { covers } = spot;
      shape(true);
      spot = choose();
      if (spot.covers >= covers) {
        shape(false);
        spot = choose();
      }
    }
    if (spot.covers && step.clear && !raised) {
      raiseBox(step.boxes());
      return place(true);
    }
    Object.assign(card.style, { left: spot.left + 'px', top: spot.top + 'px' });
  };

  // The styles by their names of the screen. One whose name starts with the one of another has a shorter name: in the text,
  // without the word that both have; in its button, only what it adds
  const styleNames = () => {
    const names = STYLE_LIST.map(({ id }) => t('style.' + id));
    return STYLE_LIST.map(({ id }, i) => {
      const name = names[i],
        start = names.find(other => name.startsWith(other + ' ')),
        added = start && name.slice(start.length + 1);
      return {
        id,
        name,
        inText: start ? name.replace(t('tour.styleWord') + ' ', '') : name,
        short: start ? added[0].toLocaleUpperCase() + added.slice(1) : name,
      };
    });
  };

  const write = () => {
    const step = steps[at],
      names = styleNames(),
      last = names.at(-1).inText;
    tour.className = step ? (step.soft ? 'soft' : '') : 'hello';
    $('tour-count').textContent = step ? t('tour.count', { step: at + 1, steps: steps.length }) : '';
    $('tour-title').textContent = t(step?.title || 'tour.welcomeTitle');
    const text = t(step?.text || 'tour.welcomeText', {
      steps: steps.length,
      styles: names.slice(0, -1).map(n => n.inText).join(', ') + t('list.or') + last,
    });
    $('tour-text').innerHTML = escapeXml(text).replace(/\p{L}+(?:-\p{L}+)+/gu, '<span>$&</span>');
    $('tour-styles').hidden = !step?.soft;
    $('tour-styles').innerHTML = step?.soft
      ? names.map(n => `<button type="button" data-tour-style="${n.id}" title="${escapeXml(n.name)}">${escapeXml(n.short)}</button>`).join('')
      : '';
    markStyle();
    tour.querySelector('.dots').innerHTML = steps.map((_, i) => `<i${i === at ? ' class="on"' : ''}></i>`).join('');
    back.hidden = at === 0;
    back.textContent = t(step ? 'tour.back' : 'tour.notNow');
    next.textContent = t(!step ? 'menu.tour' : at < steps.length - 1 ? 'tour.next' : 'tour.start');
  };

  const markStyle = () => {
    for (const b of $('tour-styles').children) b.setAttribute('aria-pressed', b.dataset.tourStyle === state.style);
  };

  const wear = style => {
    if (isGone()) return closeTour();
    dressAsNeeded(state.screenMode, style);
    markStyle();
    place();
  };

  const stopTurning = () => clearTimeout(turning);

  // one round of the styles, from the one of the person back to it
  const turn = () => {
    const ids = STYLE_LIST.map(s => s.id),
      own = ids.indexOf(home.style),
      round = [...ids.slice(own + 1), ...ids.slice(0, own + 1)],
      go = i => {
        turning = setTimeout(() => {
          // it may have been asked for since the round began
          if (reducedMotion.matches) return wear(home.style);
          wear(round[i]);
          if (i + 1 < round.length) go(i + 1);
        }, STYLE_TIME);
      };
    if (!reducedMotion.matches) go(0);
  };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // the code as it was, on the way out of its step
  const leaveStep = () => {
    stopTurning();
    unlight();
    if (home.scroll !== null && source.offsetParent) scrollCode(home.scroll);
  };

  const show = i => {
    if (isGone()) return closeTour();
    leaveStep();
    at = i;
    const step = steps[at];
    dressAsNeeded(modeFor(step), home.style);
    write();
    place();
    // the focus stays in the button that was pressed, while there is one. A browser may not give it to a button with a click
    const active = document.activeElement;
    if (!card.contains(active) || !active.checkVisibility()) next.focus({ preventScroll: true });
    if (step?.soft) turn();
  };

  // the parts of the page that a step lights have the size of the window, of the texts and of the drawing. This one is
  // made when the tour opens, after the one of start.js, so it sees the drawing already made for the new size
  let sizes = null;

  const openTour = () => {
    if (home) return;
    editor.settleDrawing();
    editor.stopAnimation();
    const screen = screenNow();
    home = {
      screen,
      model: state.model,
      moved: false,
      mode: state.screenMode,
      style: state.style,
      // of a code that is hidden, it is read when it shows
      scroll: source.offsetParent ? source.scrollTop : null,
      panel: !$('panel').hidden,
    };
    // the properties would be over the drawing, which on a phone goes up with them
    if (home.panel) {
      $('panel').hidden = true;
      editor.animateTo(screen.view, 0);
      editor.followPanel();
    }
    look();
    steps = STEPS.filter(s => !s.has || s.has());
    at = -1;
    write();
    tour.showModal();
    next.focus({ preventScroll: true });
    place();
    sizes = new ResizeObserver(() => place());
    for (const e of [tour, card, drawing, $('toolbar'), $('code-panel'), $('style-button')]) sizes.observe(e);
  };

  const closeTour = () => {
    if (!home) return;
    sizes.disconnect();
    leaveStep();
    dressAsNeeded(home.mode, home.style);
    // over another level or drawing, the view is already the one of it, and what was selected may not be there
    if (!isGone()) {
      if (home.panel) $('panel').hidden = false;
      showScreen(home.screen);
    }
    if (home.scroll !== null && source.offsetParent) scrollCode(home.scroll);
    home = null;
    tour.close();
    // the button of the Menu, which has the tour
    $('menu-button').focus({ preventScroll: true });
  };

  const goOn = () => (at < steps.length - 1 ? show(at + 1) : closeTour()),
    goBack = () => at > 0 && show(at - 1);

  next.onclick = goOn;
  back.onclick = () => (at < 0 ? closeTour() : goBack());
  $('tour-close').onclick = closeTour;
  $('tour-styles').addEventListener('click', e => {
    const b = e.target.closest('[data-tour-style]');
    if (!b) return;
    stopTurning();
    wear(b.dataset.tourStyle);
    b.focus({ preventScroll: true });
  });

  // Esc, and the back button of a phone
  tour.addEventListener('cancel', e => {
    e.preventDefault();
    closeTour();
  });
  tour.addEventListener('close', closeTour);

  // a dialog keeps the page behind it out of reach, but its Tab goes on to the bars of the browser
  tour.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const buttons = [...card.querySelectorAll('button')].filter(b => b.checkVisibility()),
        i = buttons.indexOf(document.activeElement);
      buttons.at(e.shiftKey ? Math.max(i, 0) - 1 : (i + 1) % buttons.length).focus();
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.shiftKey) {
      e.preventDefault();
      // held down, it counts once
      if (!e.repeat) e.key === 'ArrowRight' ? goOn() : goBack();
    }
  });

  // The window became narrow or wide, as when a phone turns. Until the person chooses a screen mode it follows the width
  // (code.js), and so does the one to go back to
  const narrow = matchMedia('(max-width: 860px)');
  narrow.addEventListener('change', () => {
    if (!home) return;
    if (!savedScreen()) home.mode = narrow.matches ? 'diagram' : 'both';
    if (!isGone()) dress(modeFor(steps[at]), state.style);
    place();
  });

  onPointer(() => {
    if (!home) return;
    write();
    place();
  });

  // the logo of the bar
  card.prepend($('logo').querySelector('img').cloneNode());

  $('menu-tour').onclick = () => {
    editor.toggleMenu(false);
    openTour();
  };

  // the style that the person chose, also while the tour shows the others
  const ownStyle = () => home?.style ?? state.style;

  Object.assign(editor, { openTour, closeTour, ownStyle });
})(globalThis.Arc23);
