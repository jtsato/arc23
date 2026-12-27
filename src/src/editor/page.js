// The page: its parts, names of the kinds, messages and questions.
(Arc23 => {
  const { editor, PRODUCTS, iconSvg, FONT_CSS, VERSION } = Arc23;
  const { t, onLanguage } = editor;

  const $ = i => document.getElementById(i);

  document.head.appendChild(document.createElement('style')).textContent = FONT_CSS;

  const showVersion = () => ($('version').textContent = t('menu.version', { version: VERSION }));
  showVersion();
  onLanguage(showVersion);

  // the names that go into the model, when a box is added; kindLabel gives the ones of the screen
  const KIND_NAMES = {
    person: 'Person',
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

  let toastTimer, toastMessage;

  // the message is a function, when it has to be written again in another language
  const textOf = m => (typeof m === 'function' ? m() : m);

  const toast = (message, keep, ms = 4500) => {
    clearTimeout(toastTimer);
    toastMessage = message;
    $('toast').textContent = textOf(message);
    $('toast').hidden = !message;
    if (message && !keep) toastTimer = setTimeout(() => ($('toast').hidden = true), ms);
  };

  onLanguage(() => {
    if (!$('toast').hidden) $('toast').textContent = textOf(toastMessage);
  });

  const isNarrow = () => main.clientWidth <= 860;

  const SVG_START =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
    THEME_ICONS = {
      light:
        SVG_START +
        '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M18.7 5.3l-1.5 1.5M6.8 17.2l-1.5 1.5"/></svg>',
      dark: SVG_START + '<path d="M20 14.2A8.3 8.3 0 019.8 4a8.3 8.3 0 1010.2 10.2z"/></svg>',
    };

  const isMac = /Mac|iP(hone|ad)/.test(navigator.platform),
    keysHtml = k =>
      k
        .split(/\+(?!$)/)
        .map(q => `<kbd>${isMac && q === 'Ctrl' ? '⌘' : q}</kbd>`)
        .join('');

  const DIRECTIONS = ['vertical', 'horizontal'],
    DIRECTION_ICONS = ['M7.5 2.5h9V9h-9zM7.5 15h9v6.5h-9zM12 9v6', 'M2.5 7.5H9v9H2.5zM15 7.5h6.5v9H15zM9 12h6'].map(
      d =>
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`,
    );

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
