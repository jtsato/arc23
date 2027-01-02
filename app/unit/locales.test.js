const test = require('node:test'),
  assert = require('node:assert'),
  vm = require('node:vm'),
  { Arc23, read, filesIn, LANGUAGE_FILES, TEXTS, translate } = require('./helpers.js');

const placeholders = text => (text.match(/\{\w+\}/g) || []).sort().join();

test('both languages have the same texts, none empty, with the same placeholders', () => {
  const { en, pt } = TEXTS;
  assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort());
  for (const key in en) {
    const [a, b] = [en, pt].map(t => [t[key]].flat());
    assert.equal(Array.isArray(pt[key]), Array.isArray(en[key]), key + ': one text or two forms');
    assert.equal(b.length, a.length, key);
    a.forEach((text, i) => {
      assert.ok(text.trim() && b[i].trim(), key + ' is empty');
      assert.equal(placeholders(b[i]), placeholders(text), key);
    });
  }
});

test('every language says what it is, and has in its file the same texts as English, none empty', () => {
  const list = Arc23.LANGUAGE_LIST,
    english = list.find(l => l.id === 'en').texts;
  assert.deepEqual(list.map(l => `locales/${l.id}.js`).sort(), LANGUAGE_FILES);
  for (const key of ['id', 'name', 'tag', 'place']) assert.equal(new Set(list.map(l => l[key])).size, list.length, key);
  const codes = list.flatMap(l => l.browser);
  assert.equal(new Set(codes).size, codes.length, 'a code of the browser for two languages');
  for (const { id, name, tag, browser, place, texts } of list) {
    assert.ok(id && name && Number.isFinite(place), id);
    assert.equal(Intl.getCanonicalLocales(tag)[0], tag);
    assert.ok(browser.length && browser.every(c => /^[a-z]+(-[a-z0-9]+)*$/.test(c)), `${id}: in lower case`);
    assert.deepEqual(Object.keys(texts).sort(), Object.keys(english).sort(), id);
    for (const key in english) {
      const [a, b] = [english, texts].map(t => [t[key]].flat());
      assert.equal(b.length, a.length, `${id} ${key}: one text or two forms`);
      a.forEach((text, i) => {
        assert.ok(b[i].trim(), `${id} ${key} is empty`);
        assert.equal(placeholders(b[i]), placeholders(text), `${id} ${key}`);
      });
    }
  }
});

test('every text the screen uses exists, and every text is used', () => {
  const { en } = TEXTS,
    prefixes = [...new Set(Object.keys(en).map(k => k.split('.')[0]))].join('|'),
    html = read('editor.html'),
    sources = ['editor', 'examples', 'exports', 'locales']
      .flatMap(filesIn)
      .filter(f => !LANGUAGE_FILES.includes(f))
      .map(f => read('src/' + f)),
    used = new Set(
      [...sources, read('src/dsl/parse.js'), read('src/dsl/edit-model.js'), read('src/notations/palette.js'), read('src/clouds/equivalences.js')].flatMap(s =>
        [...s.matchAll(new RegExp(`'((?:${prefixes})\\.\\w+)'`, 'g'))].map(m => m[1]),
      ),
    );
  for (const m of html.matchAll(/data-i18n(?:-\w+)?="([^"]+)"/g)) used.add(m[1]);
  // the keys made from a name
  const names = (file, block, name) => [...read(file).match(block)[1].matchAll(name)].map(m => m[1]),
    kinds = names('src/editor/page.js', /KIND_NAMES = \{([^}]+)\}/, /^\s*(\w+):/gm),
    // the buttons of the toolbar, and the types in the menu of Client
    toolbar = [/\[\s*('person'[^\]]+)\]/, /CLIENT_KINDS = \[([^\]]+)\]/].flatMap(block =>
      names('src/editor/panels/toolbar.js', block, /'(\w+)'/g),
    );
  assert.equal(kinds.length, Object.keys(en).filter(k => k.startsWith('kind.')).length);
  for (const k of kinds) used.add('kind.' + k);
  // a cloud may have its own title for the list of its types
  for (const { id } of Arc23.CLOUD_LIST) if (en['types.' + id]) used.add('types.' + id);
  // what each style says: its name, its choice in the Preferences and the names of its legend
  for (const { id, arrows } of Arc23.STYLE_LIST) {
    used.add('style.' + id);
    if (arrows.choice) used.add('menu.' + arrows.choice.id);
  }
  for (const f of filesIn('notations')) for (const [, key] of read('src/' + f).matchAll(/'(legend\.\w+)'/g)) used.add(key);
  for (const k of ['hand', 'select', 'connect', 'more', ...toolbar]) used.add('tool.' + k);
  for (const k of ['hand', 'select', 'connect', 'more']) used.add(`tool.${k}Title`);
  for (const k of ['below', 'above', 'right', 'left']) ['side.', 'drop.'].forEach(p => used.add(p + k));
  for (const k of Object.keys(Arc23.ROLE_NAMES)) used.add('role.' + k);
  // the examples of the Menu
  for (const { id } of Arc23.EXAMPLES) ['example.', 'opened.'].forEach(p => used.add(p + id));
  // what each word, type and template of the models is for
  for (const { word } of Arc23.REFERENCE.words) used.add('word.' + word);
  for (const k in Arc23.REFERENCE.kinds) used.add('about.' + k);
  for (const { name } of Arc23.REFERENCE.templates) used.add('template.' + name);
  // the text for the finger goes with the one that speaks of keys
  for (const k in en) if (k.endsWith('Finger') && used.has(k.replace(/Finger$/, ''))) used.add(k);
  assert.deepEqual(
    [...used].filter(k => !(k in en)),
    [],
    'used and not written',
  );
  assert.deepEqual(
    Object.keys(en).filter(k => !used.has(k)),
    [],
    'written and not used',
  );
});

test('no message speaks of keys to whoever uses the finger', () => {
  for (const [id, texts] of Object.entries(TEXTS)) {
    const shown = Object.keys(texts).filter(k => /^(msg|drop|change|status)\./.test(k) && !texts[k + 'Finger']),
      ofKeys = texts => [texts].flat().some(text => /\b(Ctrl|Shift|Alt|Esc|Tab|Delete|Enter)\b/.test(text));
    assert.deepEqual(shown.filter(k => ofKeys(texts[k])), [], id);
    // and the text for the finger is there only where the other one does
    for (const k of shown.filter(k => k.endsWith('Finger'))) assert.ok(ofKeys(texts[k.replace(/Finger$/, '')]), k);
  }
});

test('in English, the page says what its texts say', () => {
  for (const [tag] of read('editor.html').matchAll(/<[a-z][^<>]*data-i18n-[^<>]*>/g))
    for (const [data, name] of [
      ['title', 'title'],
      ['label', 'aria-label'],
      ['placeholder', 'placeholder'],
    ]) {
      const key = tag.match(new RegExp(`data-i18n-${data}="([^"]+)"`))?.[1];
      if (key) assert.equal(tag.match(new RegExp(`\\s${name}="([^"]*)"`))[1], TEXTS.en[key], key);
    }
  for (const [, key, text] of read('editor.html').matchAll(/data-i18n="([^"]+)"[^<>]*>([^<]*)</g))
    assert.equal(text.trim(), TEXTS.en[key], key);
});

test('no text of the screen says box or caixa: it is an element, in Portuguese elemento', () => {
  const old = /(?<![\p{L}\p{N}_])(?:box(?:es)?|caixas?)(?![\p{L}\p{N}_])/iu,
    // the page as it opens: what it shows, and what a tip, a screen reader or a search engine reads
    page = read('editor.html').replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/g, ''),
    shown = [
      ...[...page.matchAll(/\s(title|aria-(?:label|description|roledescription|valuetext)|placeholder|alt|content|label|value)="([^"]*)"/g)].map(m => [`editor.html ${m[1]}`, m[2]]),
      ...page
        .replace(/<[a-z!/](?:"[^"]*"|[^">])*>/gi, '\n')
        .split('\n')
        .map(text => ['editor.html', text.trim()]),
    ];
  for (const [id, texts] of Object.entries(TEXTS))
    // a placeholder, such as {box}, is a name of the code
    for (const [key, text] of Object.entries(texts)) for (const t of [text].flat()) shown.push([`${id} ${key}`, t.replace(/\{\w+\}/g, '')]);
  for (const text of ['Find a box', 'BOXES', 'Uma caixa.', 'duas caixas']) assert.match(text, old);
  for (const text of ['Dropbox', 'encaixar', 'an element']) assert.doesNotMatch(text, old);
  // the reading of the page finds each kind of text
  for (const from of ['editor.html', ...['title', 'aria-label', 'placeholder', 'content'].map(name => 'editor.html ' + name)])
    assert.ok(shown.some(([f, text]) => f === from && text), from);
  assert.deepEqual(
    shown.filter(([, text]) => old.test(text)),
    [],
  );
});

test('every error of the core has a key, in both languages, with the English message of the command line', () => {
  const sources = ['src/dsl/parse.js', 'src/dsl/edit-model.js', 'src/notations/palette.js', 'src/clouds/equivalences.js'].map(read),
    keys = new Set();
  for (const s of sources) {
    // nothing fails or warns without a key
    assert.doesNotMatch(s, /\bfail\((?!\s*'error\.)/);
    assert.doesNotMatch(s, /\bwarn\((?!\s*'warning\.)(?!key)/);
    assert.equal(s.match(/warnings\.push/g)?.length || 0, s.includes('warnings.push(m)') ? 1 : 0);
    for (const [block] of s.matchAll(/throw \{[\s\S]{0,200}?\};/g)) assert.match(block, /\bkey\b/, block);
    for (const [, key] of s.matchAll(/'((?:error|warning)\.\w+)'/g)) keys.add(key);
    // a message written as it is
    for (const [, key, quote, m] of s.matchAll(/(?:fail|warn)\(\s*'([\w.]+)',\s*(['"])((?:(?!\2)[^\\])*)\2/g))
      assert.equal(translate('en', key), m, `${key} ${quote}`);
  }
  const seen = new Set();
  const check = e => {
    assert.ok(e.key, e.m);
    assert.equal(translate('en', e.key, e.values), e.m);
    const pt = translate('pt', e.key, e.values);
    assert.notEqual(pt, e.m);
    assert.doesNotMatch(pt, /\{\w+\}/, e.key);
    seen.add(e.key);
  };
  const fails = f => {
    try {
      f();
    } catch (e) {
      return check(e);
    }
    assert.fail('no error: ' + f);
  };
  const boxes = 'a = web "A"\nb = web "B"\nc = web "C"\n';
  for (const text of [
    '}',
    'a = blah "A"',
    'a = web "A"\na = web "B"',
    boxes + 'b below a own-row',
    boxes + 'b right-of a own-column',
    '???',
    'title “Store”',
    '{',
    'a = web "A" { }',
    'a -> b calls',
    'a b = web "A"',
    'a = web A',
    'title Store',
    'direction up',
    'domain "Payments"',
    's = system "S" {\n domain "Payments": s\n}',
    's = system "S" {\n x = web "X"\n}\ndomain "Payments": x',
    'p = person "P"\nd = domain "People" {\n systems: p\n}',
    boxes + 'd = domain "D" {\n systems: a\n systems: b\n}',
    boxes + 'd = domain "D" {\n a -> b\n}',
    boxes + 'd = domain "D" "What it is" "Java"',
    's = system "S"\nx = system "X"\nd = domain "D" {\n systems: s\n}\nx -> d',
    'x = system "X"\nd = domain "D"\nx -> d',
    's = system "S"\ndomain "One": s\ndomain "Two": s',
    boxes + 'domain "One": a\ndomain "One": b',
    'a under b below',
    'a = web "A" {\nmetadata {\n: "1"\n}\n}',
    'a = web "A" {\nmetadata {\nk: "1" }\n}',
    boxes + 'c below a\nc right-of b',
    boxes + 'c below a\nc below b',
    's = system "S" {',
    's = system "S" {\n x = web "X"\n}\nt = system "T" {\n x = web "X"\n}\na = web "A"\na -> x',
    'a -> b',
    boxes + 'a below a',
    's = system "S" {\n x = web "X"\n x below s\n}',
    boxes + 's = system "S" {\n x = web "X"\n x below a\n}',
    boxes + 'a below b\na above c',
    boxes + 'a below b\nb below a',
    'metadata {\n}',
    's = web "S" {\n Metadata {\n }\n}',
    's = web "S" {\n metadata {\n }\n metadata {\n }\n}',
    's = web "S" {\n metadata {\n x\n }\n}',
    's = web "S" {\n metadata {\n x y: "1"\n }\n}',
    's = web "S" {\n metadata {\n x: 1\n }\n}',
    's = web "S" {\n metadata {\n x: "1"\n x: "2"\n }\n}',
  ])
    fails(() => Arc23.parse(text));
  fails(() => Arc23.moveBox('s = system "S"', 's', 's'));
  fails(() => Arc23.moveBox('p = person "P"\ns = system "S"', 'p', 's'));
  fails(() => Arc23.moveBox('api = service "Top"\nworker = service "Worker" {\n child = service "Child"\n child -> api\n}\nroot = system "Root" {\n api = service "Local"\n}', 'worker', 'root'));
  fails(() => Arc23.moveBox('q = queue "Q"\nd = domain "D"', 'q', 'd'));
  fails(() => Arc23.pasteBoxes(boxes, '', ''));
  const pasted = Arc23.pasteBoxes('s = system "Destination"', 'ex = external "External" {\n s = service "Shadow"\n child = service "Child"\n child -> b\n}\nb = service "Target"', 's');
  assert.equal(Arc23.parse(pasted.src).rels[0].b, 's.b');
  // the warnings about colors.js and clouds.js, which are read when the core loads
  const core = { COLORS: {} };
  Object.assign(core.COLORS, {
    typo: 1,
    roles: { nothing: 'data', web: 'nothing' },
    sketch: { entry: 'nothing' },
    c4: { externals: 'red' },
    c4Arrows: 'wavy',
  });
  core.CLOUDS = {
    typo: 1,
    concepts: { nothing: {}, cache: { oracle: 'x', aws: 'storage' } },
    generic: { web: {}, service: 'gke' },
  };
  vm.createContext(core);
  const icons = filesIn('icons').filter(f => f !== 'icons/pen.js').map(f => f.slice(0, -3));
  for (const f of ['text', 'icons/pen', ...icons, 'clouds/aws', 'clouds/azure', 'clouds/gcp', 'dsl/kinds', 'notations/palette', 'clouds/equivalences']) vm.runInContext(read(`src/${f}.js`), core);
  const warnings = vm.runInContext('Arc23.warningDetails.map((w, i) => ({ ...w, printed: Arc23.warnings[i] }))', core);
  for (const w of warnings) {
    assert.equal(w.printed, w.m);
    check(w);
  }
  // the two that need a model the editor does not make are written as they are, and were compared above
  for (const key of ['error.moveChangesLinks', 'error.pasteHere']) seen.add(key);
  assert.deepEqual([...seen].sort(), [...keys].sort());
});

test('the names written in two places agree: the types, the roles and the legend of C4 Classic', () => {
  const block = (file, name) => read(file)
      .replace(/\r\n/g, '\n')
      .match(new RegExp(`const ${name} = \\{\n([\\s\\S]*?)\n  \\};`))[1],
    entries = text => [...text.matchAll(/^\s*'?([\w ]+?)'?: '([^']*)',$/gm)].map(m => [m[1], m[2]]),
    kinds = entries(block('src/editor/page.js', 'KIND_NAMES')),
    classic = entries(block('src/notations/c4-classic/style.js', 'CLASSIC_NAMES')),
    colors = [...block('src/notations/c4-classic/style.js', 'CLASSIC_COLORS').matchAll(/^\s*'?([\w ]+?)'?: \[/gm)].map(m => m[1]);
  const written = prefix => Object.entries(TEXTS.en).filter(([k]) => k.startsWith(prefix));
  assert.deepEqual(written('kind.').sort(), kinds.map(([k, name]) => ['kind.' + k, name]).sort());
  assert.deepEqual(
    written('role.').sort(),
    Object.entries(Arc23.ROLE_NAMES)
      .map(([k, name]) => ['role.' + k, name])
      .sort(),
  );
  assert.deepEqual(classic.map(([name]) => name).sort(), colors.sort());
  for (const [name, key] of classic) assert.equal(TEXTS.en[key], name, key);
});
