// The toolbar by cloud: the selector, the types of each cloud and the choice of each drawing. A first try, apart from the
// rest, to be easy to change or to remove.
(Arc23 => {
  const { editor, CLOUD_LIST, escapeXml, interfaceIcon, parse } = Arc23;

  const { state, $, source, t, onLanguage, putTypes, fitToolbar, GENERIC, popupMenu, readRecent, readSavedData, save } = editor;

  // the choices, by drawing; in memory where the browser keeps nothing
  let memory = {};

  const readChoices = () => readSavedData('clouds') || memory;

  const keepChoice = id => {
    // only of the drawings that are still there
    const kept = [state.currentId, ...readRecent().map(d => d.i)];
    memory = Object.fromEntries(Object.entries({ ...readChoices(), [state.currentId]: id }).filter(([d]) => kept.includes(d)));
    save('clouds', JSON.stringify(memory));
  };

  // the cloud with the most boxes in the text of the drawing; with none, a tie, or an error in it, Generic. The model on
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
  const { list, close } = popupMenu(selector, 'clouds');

  const cloud = () => CLOUD_LIST.find(c => c.id === chosen);

  const label = () => {
    selector.innerHTML = cloud()?.name || interfaceIcon('shapes');
    selector.setAttribute('aria-label', t('cloud.selector', { name: cloud()?.name || t('cloud.generic') }));
    list.setAttribute('aria-label', t('cloud.list'));
    list.innerHTML = [{ id: '', fullName: t('cloud.generic') }, ...CLOUD_LIST]
      .map(
        c =>
          `<button type="button" role="menuitemradio" tabindex="-1" data-cloud="${c.id}" aria-checked="${c.id === chosen}">${escapeXml(c.fullName)}</button>`,
      )
      .join('');
  };

  // the types of a cloud between the ones that are in every toolbar, each in the position of the generic one most like it
  const typesOf = c => (c ? { toolbar: ['person', 'system', 'client', ...c.toolbar, 'external'] } : GENERIC);

  // The effect of a change of cloud: from the first to the last, each old icon goes down and out, and the new one comes from
  // above. The buttons are the new ones from the start: only the drawings move. Times in ms, distances in px
  const NEXT = 35,
    LEAVE = 150,
    WAIT = 70,
    ENTER = 240,
    FADE = 300,
    FAR = 8,
    reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let moving = [];

  const typeButtons = () => [...$('toolbar').querySelectorAll('[data-kind],#client')];
  // after the copy of the old one, during the effect
  const iconOf = b => b.querySelector('svg:last-of-type');

  // Client is not made again, so its icon and its copy would go on moving
  const endEffect = () => {
    moving.forEach(a => a.cancel());
    moving = [];
    $('toolbar')
      .querySelectorAll('.old-icon')
      .forEach(i => i.remove());
  };

  const move = (icon, frames, options) => {
    const a = icon.animate(frames, options);
    moving.push(a);
    return a;
  };

  // `old` has the icons there were, in the same positions. The types with no room take no part
  const showChange = old => {
    const shown = typeButtons()
      .map((b, i) => [b, iconOf(b), old[i]])
      .filter(([b]) => !b.hidden);
    if (reducedMotion.matches) return shown.forEach(([, icon]) => move(icon, { opacity: [0, 1] }, { duration: FADE }));
    shown.forEach(([b, icon, was], i) => {
      const copy = was.cloneNode(true),
        delay = i * NEXT;
      copy.classList.add('old-icon');
      b.prepend(copy);
      move(
        copy,
        { opacity: [1, 0], transform: ['none', `translateY(${FAR}px)`] },
        { delay, duration: LEAVE, easing: 'ease-in', fill: 'forwards' },
      ).onfinish = () => copy.remove();
      move(
        icon,
        { opacity: [0, 1], transform: [`translateY(${-FAR}px)`, 'none'] },
        { delay: delay + WAIT, duration: ENTER, easing: 'ease-out', fill: 'backwards' },
      );
    });
  };

  const choose = id => {
    endEffect();
    chosen = id;
    label();
    putTypes(typesOf(cloud()));
  };

  // puts the toolbar in a cloud, or in Generic with '', and keeps that choice for the drawing
  const setCloud = id => {
    const old = id !== chosen && typeButtons().map(iconOf);
    keepChoice(id);
    choose(id);
    // it says which types have room
    fitToolbar();
    if (old) showChange(old);
  };

  // when a drawing opens, and only then, the toolbar takes its cloud. Who calls it fits the toolbar after it
  const showCloud = () => {
    if (state.currentId === drawingShown) return;
    drawingShown = state.currentId;
    const kept = readChoices()[state.currentId];
    choose(kept === '' || CLOUD_LIST.some(c => c.id === kept) ? kept : cloudOfText());
  };

  // in More types, the types of the chosen cloud come first
  const typeGroups = groups => [...groups].sort((a, b) => (b[2] === chosen) - (a[2] === chosen));

  list.addEventListener('click', e => {
    const b = e.target.closest('[data-cloud]');
    if (!b) return;
    setCloud(b.dataset.cloud);
    close();
  });

  onLanguage(label);
  label();

  Object.assign(editor, { showCloud, setCloud, typeGroups });
})(globalThis.Arc23);
