// The page: its parts, names of the kinds, messages and questions.
(Arc23 => {
  const { editor, PRODUCTS, iconSvg, lineIcon, noticeIcon, FONT_CSS, VERSION } = Arc23;
  const { state, t, onLanguage, onPointer } = editor;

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

  // the message is a function, when it has to be written again in another language
  const textOf = m => (typeof m === 'function' ? m() : m);

  // Every message says its type, which gives its icon; the colors are in panels/lists.css
  const NOTICE_ICONS = { info: 'letter-i', tip: 'light-bulb', done: 'check-mark', warning: 'triangle', error: 'cross-in-circle' },
    NOTICE_TIME = 8000;

  // the box of a message, with its icon, its text, which the screen reader reads, and the button that closes it
  const notice = $('notice');
  let noticeTimer = 0,
    noticeStart = 0,
    // what is left of its time
    noticeLeft = 0,
    noticeMessage,
    // it stays while something is being done, as connecting: it says what to do now, and not what was done
    noticeStays = false,
    underPointer = false,
    // where the focus was before the button that closes the message, or null while it is not there
    focusBefore = null;

  const stopNoticeTime = () => {
    if (!noticeTimer) return;
    clearTimeout(noticeTimer);
    noticeTimer = 0;
    noticeLeft -= performance.now() - noticeStart;
  };
  // the time does not run with the pointer over the message or the focus in it
  const runNoticeTime = () => {
    stopNoticeTime();
    if ($('toast').hidden || noticeStays || underPointer || focusBefore) return;
    noticeStart = performance.now();
    noticeTimer = setTimeout(hideToast, Math.max(0, noticeLeft));
  };

  const codeOnly = () => state.screenMode === 'code';

  // the button is about to leave the screen: the focus goes back to where it was
  const giveFocusBack = () => {
    if (!focusBefore) return;
    const before = focusBefore;
    before.focus({ preventScroll: true });
    if (document.activeElement !== before) (codeOnly() ? source : drawing).focus({ preventScroll: true });
    focusBefore = null;
  };

  function hideToast() {
    $('toast').hidden = true;
    giveFocusBack();
    stopNoticeTime();
  }

  // lasts: nothing, for the usual time; 'stays', until what is being done ends; or 'drag', the same during a drag, when
  // there is nothing to press in it
  const toast = (type, message, lasts) => {
    if (!NOTICE_ICONS[type]) throw Error(`A message without a type: ${type}`);
    stopNoticeTime();
    noticeMessage = message;
    noticeStays = !!lasts;
    noticeLeft = NOTICE_TIME;
    if (lasts === 'drag') giveFocusBack();
    if (notice.dataset.type !== type) $('notice-icon').innerHTML = noticeIcon(NOTICE_ICONS[type]);
    notice.dataset.type = type;
    notice.dataset.lasts = lasts || '';
    $('toast').textContent = textOf(message);
    $('toast').hidden = false;
    runNoticeTime();
  };

  notice.addEventListener('pointerenter', () => {
    underPointer = true;
    stopNoticeTime();
  });
  notice.addEventListener('pointerleave', () => {
    underPointer = false;
    runNoticeTime();
  });
  $('notice-close').addEventListener('focus', e => {
    focusBefore = e.relatedTarget || drawing;
    stopNoticeTime();
  });
  $('notice-close').addEventListener('blur', () => {
    focusBefore = null;
    runNoticeTime();
  });
  // the click leaves the focus where it is, as in a field being written
  notice.addEventListener('mousedown', e => e.preventDefault());
  $('notice-close').onclick = hideToast;
  // the wheel is for the drawing, as if the message were not there; with Ctrl, the browser would zoom the whole page. With
  // only the code on the screen it is for the code, and Ctrl is of the browser
  notice.addEventListener(
    'wheel',
    e => {
      if (codeOnly() && e.ctrlKey) return;
      e.preventDefault();
      if (codeOnly()) {
        // in pixels, lines or pages
        source.scrollTop += e.deltaY * [1, 22, source.clientHeight][e.deltaMode];
        return;
      }
      drawing.dispatchEvent(new WheelEvent('wheel', e));
    },
    { passive: false },
  );

  // what was done is not so any more, as after undo: the message that told it goes at once
  const endNotice = () => noticeStays || hideToast();

  const writeAgain = () => {
    if (!$('toast').hidden) $('toast').textContent = textOf(noticeMessage);
  };
  // the same for one that names lines of the code, which change as the person writes: with none left, it goes
  const refreshNotice = () => {
    if ($('toast').hidden || !noticeMessage?.isLive) return;
    if (textOf(noticeMessage)) writeAgain();
    else hideToast();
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
    hideToast,
    endNotice,
    refreshNotice,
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
