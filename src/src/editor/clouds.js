// The toolbar by cloud: the selector, the types of each cloud and the choice of each drawing. A first try, apart from the
// rest, to be easy to change or to remove.
(Arc23 => {
  const { editor, GCP, escapeXml, parse } = Arc23;

  const { state, $, source, t, onLanguage, isNarrow, showTypes, GENERIC, toggleTypes, readRecent } = editor;

  // One entry for each cloud, and all that there is about it in the toolbar. Each type takes the place of the generic one
  // most like it. The ones in leaves go out in that order when the room is short, the least used first
  const CLOUDS = [
    {
      id: 'gcp',
      short: 'GCP',
      name: 'Google Cloud (GCP)',
      group: 'types.gcp',
      products: GCP,
      toolbar: ['person', 'system', 'storage', 'apigee', 'cloudrun', 'cloudsql', 'pubsub', 'bigquery', 'external'],
      leaves: ['bigquery', 'apigee', 'storage', 'pubsub', 'cloudsql', 'cloudrun'],
    },
  ];

  const GENERIC_ICON =
    '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="M12 3l4.5 7.5h-9zM4 14h6.5v6.5H4z"/><circle cx="17" cy="17.2" r="3.4"/></svg>';

  // the choices, by drawing; in memory where the browser keeps nothing
  let memory = {};

  const readChoices = () => {
    try {
      return JSON.parse(localStorage.getItem('clouds-v1')) || memory;
    } catch {
      return memory;
    }
  };

  const keepChoice = id => {
    // only of the drawings that are still there
    const kept = [state.currentId, ...readRecent().map(d => d.i)];
    memory = Object.fromEntries(Object.entries({ ...readChoices(), [state.currentId]: id }).filter(([d]) => kept.includes(d)));
    try {
      localStorage.setItem('clouds-v1', JSON.stringify(memory));
    } catch {}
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
    const counts = CLOUDS.map(c => [kinds.filter(k => c.products[k]).length, c.id]).sort((a, b) => b[0] - a[0]);
    return counts[0][0] && counts[0][0] !== counts[1]?.[0] ? counts[0][1] : '';
  };

  let chosen = '',
    drawingShown;

  const selector = document.createElement('button'),
    list = document.createElement('div');
  selector.type = 'button';
  selector.id = 'cloud';
  selector.setAttribute('aria-haspopup', 'menu');
  selector.setAttribute('aria-expanded', false);
  selector.setAttribute('aria-controls', 'clouds');
  list.id = 'clouds';
  list.className = 'float';
  list.hidden = true;
  list.setAttribute('role', 'menu');
  $('toolbar').querySelector('hr').after(selector);
  $('canvas').append(list);

  const cloud = () => CLOUDS.find(c => c.id === chosen);

  const label = () => {
    selector.innerHTML = cloud()?.short || GENERIC_ICON;
    selector.setAttribute('aria-label', t('cloud.selector', { name: cloud()?.short || t('cloud.generic') }));
    list.setAttribute('aria-label', t('cloud.list'));
    list.innerHTML = [{ id: '', name: t('cloud.generic') }, ...CLOUDS]
      .map(
        c =>
          `<button type="button" role="menuitemradio" tabindex="-1" data-cloud="${c.id}" aria-checked="${c.id === chosen}">${escapeXml(c.name)}</button>`,
      )
      .join('');
  };

  const choose = id => {
    chosen = id;
    label();
    showTypes(cloud() || GENERIC);
  };

  // when a drawing opens, and only then, the toolbar takes its cloud
  const showCloud = () => {
    if (state.currentId === drawingShown) return;
    drawingShown = state.currentId;
    const kept = readChoices()[state.currentId];
    choose(kept === '' || CLOUDS.some(c => c.id === kept) ? kept : cloudOfText());
  };

  // in More types, the types of the chosen cloud come first
  const typeGroups = generic => {
    const groups = CLOUDS.map(c => [t(c.group), Object.keys(c.products), c.id]);
    return [generic, ...groups].sort((a, b) => (b[2] === chosen) - (a[2] === chosen));
  };

  const toggleList = on => {
    list.hidden = !on;
    selector.setAttribute('aria-expanded', on);
    if (!on) return;
    toggleTypes(false);
    // beside the selector, or under it where the toolbar lies down
    const origin = $('canvas').getBoundingClientRect(),
      r = selector.getBoundingClientRect(),
      lying = isNarrow();
    list.style.left = Math.max(4, Math.min((lying ? r.left : r.right + 8) - origin.left, origin.width - list.offsetWidth - 4)) + 'px';
    list.style.top = (lying ? r.bottom + 8 : r.top) - origin.top + 'px';
    list.querySelector('[aria-checked=true]').focus();
  };

  const close = () => {
    toggleList(false);
    selector.focus();
  };

  selector.addEventListener('click', () => toggleList(list.hidden));
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-cloud]');
    if (!b) return;
    keepChoice(b.dataset.cloud);
    choose(b.dataset.cloud);
    close();
  });
  // a press between the items would take the focus, and Esc, out of the list
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('keydown', e => {
    const items = [...list.children],
      at = items.indexOf(document.activeElement),
      to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[e.key];
    // Tab leaves from the selector, so that the list does not stay open behind
    if (e.key === 'Tab') return close();
    if (e.key !== 'Escape' && to === undefined) return;
    // these keys are of the list, and not of the drawing
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return close();
    items.at(to % items.length).focus();
  });
  // Tab, or a press anywhere else, closes it
  list.addEventListener('focusout', e => {
    if (e.relatedTarget && !list.contains(e.relatedTarget) && e.relatedTarget !== selector) toggleList(false);
  });
  document.addEventListener(
    'pointerdown',
    e => {
      if (!list.hidden && !list.contains(e.target) && !selector.contains(e.target)) toggleList(false);
    },
    true,
  );
  addEventListener('resize', () => toggleList(false));

  onLanguage(label);
  label();

  Object.assign(editor, { showCloud, typeGroups });
})(globalThis.Arc23);
