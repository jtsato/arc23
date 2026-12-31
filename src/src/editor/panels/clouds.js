// The toolbar by cloud: the selector, the types of each cloud and the choice of each drawing. A first try, apart from the
// rest, to be easy to change or to remove.
(Arc23 => {
  const { editor, CLOUD_LIST, escapeXml, interfaceIcon, parse } = Arc23;

  const { state, $, source, isNarrow, t, onLanguage, putTypes, orderKinds, fitToolbar, GENERIC, popupMenu, readRecent, readSavedData, save } = editor;

  // the choices, by drawing; in memory where the browser keeps nothing
  let memory = {};

  const readChoices = () => readSavedData('clouds') || memory;

  const keepChoice = id => {
    // only of the drawings that are still there
    const kept = [state.currentId, ...readRecent().map(d => d.i)];
    memory = Object.fromEntries(Object.entries({ ...readChoices(), [state.currentId]: id }).filter(([d]) => kept.includes(d)));
    save('clouds', JSON.stringify(memory));
  };

  // the same drawing goes on with another id: it keeps its choice, and the toolbar stays as it is
  const copyCloud = (from, to) => {
    const choices = readChoices();
    if (from in choices) {
      memory = { ...choices, [to]: choices[from] };
      save('clouds', JSON.stringify(memory));
    }
    if (drawingShown === from && state.currentId === to) drawingShown = to;
  };

  // the cloud with the most boxes in the text of the drawing; with none, a tie, or an error in it, Cloud-agnostic. The model on
  // the screen is not asked: with an error, it is of another drawing
  const cloudOfText = () => {
    let kinds;
    try {
      kinds = [...parse(source.value).nodes.values()].map(n => n.kind);
    } catch {
      return '';
    }
    const counts = CLOUD_LIST.map(c => [kinds.filter(k => Object.hasOwn(c.kinds, k)).length, c.id]).sort((a, b) => b[0] - a[0]);
    return counts[0][0] && counts[0][0] !== counts[1]?.[0] ? counts[0][1] : '';
  };

  let chosen = '',
    drawingShown;

  const selector = document.createElement('button');
  selector.type = 'button';
  selector.id = 'cloud';
  $('toolbar').querySelector('hr').after(selector);
  const { list, close } = popupMenu(selector, 'clouds', { tips: true });

  const cloud = () => CLOUD_LIST.find(c => c.id === chosen);

  // a color of a cloud, in the light and in the dark theme. It follows a change of theme by itself, also in the effect
  const themed = c => c && `light-dark(${c.light}, ${c.dark})`;

  // what a cloud shows in its button and in the row that it opens: its short name or, in Cloud-agnostic, a cloud of nobody
  const faceOf = c => (c?.name ? escapeXml(c.name) : interfaceIcon('cloud'));

  const label = () => {
    selector.innerHTML = faceOf(cloud());
    selector.setAttribute('aria-label', t('cloud.selector', { name: cloud()?.name || t('cloud.generic') }));
    list.setAttribute('aria-label', t('cloud.list'));
    // the title is for the eye, as the name of the list says the same
    const row = [{ id: '', fullName: t('cloud.generic') }, ...CLOUD_LIST]
      .map(
        c =>
          // Cloud-agnostic and a cloud with no color do not take the one of the chosen cloud, which is around them
          `<button type="button" role="menuitemradio" tabindex="-1" data-cloud="${c.id}" aria-label="${escapeXml(c.fullName)}" aria-checked="${c.id === chosen}" style="--cloud: ${themed(c.color) || 'initial'}">${faceOf(c)}</button>`,
      )
      .join('');
    list.innerHTML = `<div class="popup-title" aria-hidden="true">${escapeXml(t('cloud.list'))}</div><div class="popup-row" role="none">${row}</div>`;
  };

  // the types of a cloud between the ones that are in every toolbar, each in the position of the generic one most like it
  const typesOf = c => (c ? { toolbar: ['person', 'system', 'client', ...c.toolbar, 'external'] } : GENERIC);

  // the button takes the color of its cloud, and so does the effect. Cloud-agnostic has none: toolbar.css says what it uses
  const paint = () => {
    const { color, glow } = cloud() || {};
    for (const [name, value] of [
      ['--cloud', themed(color)],
      ['--cloud-glow', themed(glow || color)],
    ])
      value ? $('canvas').style.setProperty(name, value) : $('canvas').style.removeProperty(name);
  };

  // The effect of a change of cloud: a band of light goes along the types, and as it passes each old icon goes down and out,
  // and the new one comes from above, larger and in the color of the cloud for a moment. Some leave a star. The buttons are
  // the new ones from the start. Times in ms, distances in px
  const PASS = 620,
    BAND = 96,
    BEFORE = 90,
    LEAVE = 150,
    WAIT = 70,
    ENTER = 420,
    FAR = 16,
    STAR = 460,
    STAR_WAIT = 20,
    // the center of each star in its button, at the right and at the left. With its whole size it stays in the toolbar
    STAR_PLACES = [
      [34, 30],
      [6, 7],
      [34, 34],
      [6, 7],
    ],
    BUTTON_COLOR = 300,
    STILL = 700,
    reducedMotion = matchMedia('(prefers-reduced-motion: reduce)'),
    forcedColors = matchMedia('(forced-colors: active)');
  let moving = [];

  const typeButtons = () => [...$('toolbar').querySelectorAll('[data-kind],#client')];
  // not the copy of the old one, which is in its own place during the effect
  const iconOf = b => b.querySelector(':scope > svg');

  // Client is not made again, so what the effect puts in it would stay
  const endEffect = () => {
    moving.forEach(a => a.cancel());
    moving = [];
    $('canvas')
      .querySelectorAll('.old-icon,.glow,.star')
      .forEach(i => i.remove());
  };

  const move = (element, frames, options) => {
    const a = element.animate(frames, options);
    moving.push(a);
    return a;
  };

  // something that is there only during its animation, for the eye
  const passing = (className, html = '') => {
    const e = document.createElement('span');
    e.className = className;
    e.setAttribute('aria-hidden', true);
    e.innerHTML = html;
    return e;
  };

  // The band goes over the toolbar and not in it, where it would count as something to scroll to. The first size is the one
  // it was made for: with another one, the types may be somewhere else
  const showGlow = (boxes, lying, length) => {
    const glow = passing('glow', '<i></i>'),
      origin = $('canvas').getBoundingClientRect(),
      { left, top, right, bottom } = { ...boxes[0].toJSON(), right: boxes.at(-1).right, bottom: boxes.at(-1).bottom };
    glow.style.left = left - origin.left + 'px';
    glow.style.top = top - origin.top + 'px';
    glow.style.width = right - left + 'px';
    glow.style.height = bottom - top + 'px';
    $('canvas').append(glow);
    let sizes = 0;
    const watch = new ResizeObserver(() => sizes++ && glow.remove());
    watch.observe($('toolbar'));
    move(
      glow.firstChild,
      { transform: [-BAND, length].map(at => `translate${lying ? 'X' : 'Y'}(${at}px)`) },
      { duration: PASS, fill: 'both' },
    ).finished.then(
      () => glow.remove(),
      () => {},
    ).finally(() => watch.disconnect());
  };

  // which of the types have a star: from the first to the last, at most four, and one for each two types
  const starsOf = n => {
    const stars = Math.min(4, Math.floor(n / 2));
    return Array.from({ length: stars }, (_, i) => (i ? Math.ceil((i * (n - 1)) / (stars - 1)) : 0));
  };

  // `old` has the icons there were, in the same positions, and `before` the cloud there was. The types with no room take no part
  const showChange = (old, before) => {
    const shown = typeButtons()
        .map((b, i) => [b, iconOf(b), old[i]])
        .filter(([b]) => !b.hidden),
      forced = forcedColors.matches,
      // with the colors of the system, no other. A frame that does not say the color has the one of the button
      color = forced ? {} : { color: 'var(--tint)' };
    if (reducedMotion.matches)
      return shown.forEach(([, icon]) =>
        move(icon, [{ opacity: 0, ...color }, { opacity: 1, ...color, offset: 0.35 }, { opacity: 1, ...color, offset: 0.55 }, { opacity: 1 }], {
          duration: STILL,
        }),
      );
    if (!forced) {
      const was = themed(before?.color);
      move(selector, [{ color: was || 'var(--ink)', borderColor: was || 'var(--neutral)' }, {}], { duration: BUTTON_COLOR });
    }
    if (!shown.length) return;
    // along the toolbar, which stands or lies down
    const boxes = shown.map(([b]) => b.getBoundingClientRect()),
      lying = isNarrow(),
      [start, end] = lying ? ['left', 'right'] : ['top', 'bottom'],
      length = boxes.at(-1)[end] - boxes[0][start],
      stars = forced ? [] : starsOf(shown.length);
    if (!forced) showGlow(boxes, lying, length);
    shown.forEach(([b, icon, was], i) => {
      const middle = (boxes[i][start] + boxes[i][end]) / 2 - boxes[0][start],
        // when the center of the band is at the middle of the button
        passes = (PASS * (middle + BAND / 2)) / (length + BAND),
        delay = Math.max(0, passes - BEFORE),
        copy = passing('old-icon', was.outerHTML),
        star = stars.indexOf(i);
      b.prepend(copy);
      move(
        copy.firstChild,
        { opacity: [1, 0], transform: ['none', `translateY(${FAR}px)`] },
        { delay, duration: LEAVE, easing: 'ease-in', fill: 'forwards' },
      ).onfinish = () => copy.remove();
      move(
        icon,
        [
          { opacity: 0, transform: `translateY(${-FAR}px) scale(0.8)`, ...color, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
          { opacity: 1, transform: 'translateY(0px) scale(1.18)', ...color, offset: 0.5, easing: 'ease-in-out' },
          { opacity: 1, transform: 'translateY(0px) scale(1)' },
        ],
        { delay: delay + WAIT, duration: ENTER, fill: 'backwards' },
      );
      if (star < 0) return;
      const spark = passing('star'),
        [x, y] = STAR_PLACES[star];
      spark.style.left = x + 'px';
      spark.style.top = y + 'px';
      icon.after(spark);
      move(
        spark,
        [
          { opacity: 0, transform: 'scale(0) rotate(-30deg)' },
          { opacity: 1, transform: 'scale(1.15) rotate(0deg)', offset: 0.4 },
          { opacity: 0, transform: 'scale(0.2) rotate(40deg)' },
        ],
        { delay: passes + STAR_WAIT, duration: STAR, easing: 'ease-out', fill: 'both' },
      ).onfinish = () => spark.remove();
    });
  };

  const choose = id => {
    endEffect();
    chosen = id;
    label();
    paint();
    putTypes(typesOf(cloud()));
    orderKinds();
  };

  // puts the toolbar in a cloud, or in Cloud-agnostic with '', and keeps that choice for the drawing
  const setCloud = id => {
    const old = id !== chosen && typeButtons().map(iconOf),
      before = cloud();
    keepChoice(id);
    choose(id);
    // it says which types have room
    fitToolbar();
    if (old) showChange(old, before);
  };

  // when a drawing opens, and only then, the toolbar takes its cloud. Who calls it fits the toolbar after it
  const showCloud = () => {
    if (state.currentId === drawingShown) return;
    drawingShown = state.currentId;
    const kept = readChoices()[state.currentId];
    choose(kept === '' || CLOUD_LIST.some(c => c.id === kept) ? kept : cloudOfText());
  };

  // in More types and in the type of a box, the types of the chosen cloud come first
  const typeGroups = groups => [...groups].sort((a, b) => (b[2] === chosen) - (a[2] === chosen));

  list.addEventListener('click', e => {
    const b = e.target.closest('[data-cloud]');
    if (!b) return;
    setCloud(b.dataset.cloud);
    close();
  });

  onLanguage(label);
  label();

  Object.assign(editor, { showCloud, setCloud, copyCloud, typeGroups });
})(globalThis.Arc23);
