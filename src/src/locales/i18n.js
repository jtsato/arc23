// The language of the screen: chooses it, gives the text of a key and translates the page. The drawing, the images,
// the .arc text and the command line stay in English.
(Arc23 => {
  const { EXAMPLES, LANGUAGE_LIST, STYLE_LIST } = Arc23;

  LANGUAGE_LIST.sort((a, b) => a.place - b.place);
  // the texts of each language, by its id. The ones that a language does not have are in English
  const texts = Object.fromEntries(LANGUAGE_LIST.map(l => [l.id, { ...l.texts }]));

  // what has its texts in its own file, by language
  const add = (key, names) => {
    for (const language in texts) if (names?.[language]) texts[language][key] = names[language];
  };
  // a style: its name, the name of the choice it gives in the Preferences, and others
  for (const { id, name, arrows, texts: others } of STYLE_LIST) {
    add('style.' + id, name);
    add('menu.' + arrows.choice?.id, arrows.choice?.name);
    for (const language in texts) Object.assign(texts[language], others?.[language]);
  }
  // an example: its name in the Menu, and the message when it opens
  for (const { id, name, opened } of EXAMPLES) {
    add('example.' + id, name);
    add('opened.' + id, opened);
  }

  // a list, as the numbers of some lines, reads as "2 and 5"; the names to choose from, as "x.api or y.api"
  function translate(language, key, values = {}) {
    let text = texts[language][key] ?? texts.en[key] ?? key;
    if (Array.isArray(text)) text = text[values.n === 1 ? 0 : 1];
    return text.replace(/\{(\w+)\}/g, (all, name) => {
      const v = values[name];
      return v === undefined ? all : Array.isArray(v) ? v.join(translate(language, key === 'error.nameElsewhere' ? 'list.or' : 'list.and')) : v;
    });
  }

  Object.assign(Arc23, { texts, translate });
  if (typeof document === 'undefined') return;

  const { editor } = Arc23,
    find = test => LANGUAGE_LIST.find(test)?.id;

  // the language of a code of the browser, such as pt-BR: the one that answers to all of it or, if none does, to its start
  function languageOf(code) {
    for (let c = String(code).toLowerCase(); c; c = c.slice(0, Math.max(0, c.lastIndexOf('-')))) {
      const found = find(l => l.browser.includes(c));
      if (found) return found;
    }
  }

  const saved = editor.readSaved('language');
  // until the person chooses, the language of the browser
  let language = find(l => l.id === saved) || languageOf(navigator.language) || 'en';

  // with the finger as the main pointer, as on a phone, there are no keys to speak of. It may change with the page open, as
  // when a mouse is connected to a tablet
  const finger = matchMedia('(pointer: coarse)'),
    byFinger = () => finger.matches,
    onPointer = f => finger.addEventListener('change', f);

  // a text that speaks of keys may have another one for the finger, with the same key and Finger at its end
  const forPointer = key => (byFinger() && texts.en[key + 'Finger'] ? key + 'Finger' : key);

  const t = (key, values) => {
    // how to go back, which many messages say at their end
    if (key.startsWith('msg.'))
      values = { undo: translate(language, forPointer('msg.undo')), restore: translate(language, forPointer('msg.restore')), ...values };
    return translate(language, forPointer(key), values);
  };

  // an error of the core, or a warning about colors.js, in the language of the screen
  const coreText = e => (e.key ? t(e.key, e.values) : e.m);

  // what the page has written in it, marked with data-i18n and the like
  const ATTRIBUTES = { 'data-i18n-title': 'title', 'data-i18n-label': 'aria-label', 'data-i18n-placeholder': 'placeholder' };

  const locale = () => LANGUAGE_LIST.find(l => l.id === language).tag;

  function translatePage() {
    document.documentElement.lang = locale();
    document.querySelectorAll('[data-i18n]').forEach(e => (e.textContent = t(e.dataset.i18n)));
    for (const [data, name] of Object.entries(ATTRIBUTES))
      document.querySelectorAll(`[${data}]`).forEach(e => e.setAttribute(name, t(e.getAttribute(data))));
  }

  // each part of the editor that writes texts says how to write them again
  const listeners = [],
    onLanguage = f => listeners.push(f);

  function setLanguage(chosen) {
    language = chosen;
    editor.save('language', chosen);
    translatePage();
    listeners.forEach(f => f());
  }

  translatePage();
  // the page was hidden so that English would not show first
  document.documentElement.classList.remove('translating');

  Object.assign(editor, {
    t,
    coreText,
    onLanguage,
    byFinger,
    onPointer,
    setLanguage,
    currentLanguage: () => language,
    locale,
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
