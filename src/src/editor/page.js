// The page: its parts, names of the kinds, messages and questions.
(Arc23 => {
  const { editor, PRODUCTS, iconSvg, lineIcon, FONT_CSS, VERSION } = Arc23;
  const { t, onLanguage, onPointer } = editor;

  const $ = i => document.getElementById(i);

  document.head.appendChild(document.createElement('style')).textContent = FONT_CSS;

  const showVersion = () => ($('version').textContent = t('menu.version', { version: VERSION }));
  showVersion();
  onLanguage(showVersion);

  // the names that go into the model, when a box is added; kindLabel gives the ones of the screen
  const KIND_NAMES = {
    person: 'Person',
    staff: 'Staff',
    system: 'System',
    web: 'Web app',
    mobile: 'Mobile app',
    gateway: 'API Gateway',
    service: 'Service',
    component: 'Component',
    api: 'API',
    rules: 'Business rules',
    repository: 'Repository',
    publisher: 'Publisher',
    integration: 'Integration',
    function: 'Function',
    worker: 'Worker',
    auth: 'Authentication',
    database: 'Database',
    nosql: 'NoSQL Database',
    warehouse: 'Data Warehouse',
    cache: 'Cache',
    files: 'Files',
    queue: 'Queue',
    streaming: 'Streaming',
    external: 'External system',
    ai: 'AI model',
  };

  const kindName = k => PRODUCTS[k]?.name || KIND_NAMES[k],
    // the generic types are translated, the names of products are not
    kindLabel = k => PRODUCTS[k]?.name || t('kind.' + k),
    kindIcon = (k, c = 'currentColor') =>
      `<svg viewBox="-1 -1 26 26" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconSvg(k, 0, 0, 1)}</svg>`;

  const drawing = $('drawing'),
    source = $('source'),
    main = document.querySelector('main');

  let toastTimer,
    toastMessage,
    // it stays while something is being done, as connecting: it says what to do now, and not what was done
    toastKept = false;

  // the message is a function, when it has to be written again in another language
  const textOf = m => (typeof m === 'function' ? m() : m);

  const toast = (message, keep, ms = 4500) => {
    clearTimeout(toastTimer);
    toastMessage = message;
    toastKept = keep;
    $('toast').textContent = textOf(message);
    $('toast').hidden = !message;
    if (message && !keep) toastTimer = setTimeout(() => ($('toast').hidden = true), ms);
  };

  // what was done is not so any more, as after undo: the message that told it goes at once
  const endNotice = () => {
    if (toastKept) return;
    clearTimeout(toastTimer);
    $('toast').hidden = true;
  };

  const writeAgain = () => {
    if (!$('toast').hidden) $('toast').textContent = textOf(toastMessage);
  };
  onLanguage(writeAgain);
  onPointer(writeAgain);

  const isNarrow = () => main.clientWidth <= 860;

  const THEME_ICONS = { light: lineIcon('sun', 1.8), dark: lineIcon('moon', 1.8) };

  const isMac = /Mac|iP(hone|ad)/.test(navigator.platform),
    keysHtml = k =>
      k
        .split(/\+(?!$)/)
        .map(q => `<kbd>${isMac && q === 'Ctrl' ? '⌘' : q}</kbd>`)
        .join('');

  const DIRECTIONS = ['vertical', 'horizontal'],
    DIRECTION_ICONS = [lineIcon('boxes-down', 1.8), lineIcon('boxes-across', 1.8)];

  const withoutAccents = s =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const ask = (title, m, ok) =>
    new Promise(r => {
      const d = $('confirm');
      $('confirm-title').textContent = title;
      $('confirm-text').textContent = m;
      $('confirm-ok').textContent = ok;
      d.returnValue = '';
      d.addEventListener('close', () => r(d.returnValue === 'ok'), { once: true });
      d.showModal();
    });

  Object.assign(editor, {
    $,
    KIND_NAMES,
    kindName,
    kindLabel,
    kindIcon,
    drawing,
    source,
    main,
    toast,
    endNotice,
    textOf,
    isNarrow,
    isMac,
    THEME_ICONS,
    keysHtml,
    DIRECTIONS,
    DIRECTION_ICONS,
    withoutAccents,
    ask,
  });
})(globalThis.Arc23);
