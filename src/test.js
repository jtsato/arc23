// node --test test.js
const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process'),
  vm = require('node:vm'),
  Arc23 = require('./src/index.js');
const EXAMPLE = path.join(__dirname, 'example/ecommerce.arc'),
  folders = new Set(),
  newFolder = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'arc23-'));
    folders.add(d);
    return d;
  };
// after each test, passed or failed. Windows may hold a file for a moment, so it tries again
test.afterEach(() => {
  for (const d of folders)
    try {
      fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (e) {
      console.warn(`temporary folder left behind: ${d}: ${e.message}`);
    }
  folders.clear();
});
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
// files that the page loads, in order
const PAGE_FILES = [...read('editor.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
// the .js files of a folder of src/ and of the folders inside it, such as editor/canvas/view.js
const filesIn = (folder = '') =>
  fs
    .readdirSync(path.join(__dirname, 'src', folder), { recursive: true })
    .map(f => path.posix.join(folder, f.replaceAll('\\', '/')))
    .filter(f => f.endsWith('.js'))
    .sort();
const cli = (...a) => spawnSync('node', [path.join(__dirname, 'cli.js'), ...a], { encoding: 'utf8' });

test('the page and Node load the same core files, in the same order, and no file is left out', () => {
  const core = read('src/index.js')
      .match(/'[\w/-]+',/g)
      .map(x => `src/${x.slice(1, -2)}.js`),
    editor = ['editor', 'examples', 'exports', 'locales'].flatMap(filesIn);
  // the icons of the screen come first, and before the body, or the page would show for a moment without them
  assert.equal(PAGE_FILES[0], 'src/editor/icons.js');
  assert.ok(read('editor.html').indexOf(PAGE_FILES[0]) < read('editor.html').indexOf('<body>'));
  assert.deepEqual(PAGE_FILES.slice(1, core.length + 3), ['colors.js', 'clouds.js', ...core]);
  assert.deepEqual([PAGE_FILES[0], ...PAGE_FILES.slice(core.length + 3)].sort(), editor.map(f => `src/${f}`).sort());
  assert.deepEqual(filesIn(), [...core.map(f => f.slice(4)), ...editor, 'index.js', 'namespace.js'].sort());
});

test('an export loads before the Menu, and a language before the choice of the language', () => {
  const at = f => PAGE_FILES.indexOf(`src/${f}`);
  for (const f of filesIn('exports')) assert.ok(at(f) < at('editor/panels/menu.js'), f);
  for (const f of filesIn('locales').filter(f => f !== 'locales/i18n.js')) assert.ok(at(f) < at('locales/i18n.js'), f);
});

// What each folder may not use, as in CONTRIBUTING.md
const CORE_FOLDERS = ['dsl', 'layout', 'notations', 'clouds', 'icons'],
  FORBIDDEN = {
    ...Object.fromEntries(CORE_FOLDERS.map(f => [f, ['editor', 'exports', 'locales']])),
    exports: ['editor'],
  };

const fullName = (holder, name) => (holder === 'editor' ? 'editor.' : '') + name;

// The names of Arc23 and of Arc23.editor that a file uses, from its text without comments. The two objects may only be taken
// apart by a flat list, such as const { a, b: c } = Arc23, or followed by the name of what is used. Anything else could hide
// a use, so it fails: a list inside a list, a value by default, another name for the object, or the object given to a
// function. The lists, and Object.assign, which gives the object back, only count as whole statements
const namesUsed = (file, text) => {
  const body = text.match(
    /^\s*\(Arc23 => \{([\s\S]*)\}\)\((?:typeof module === 'object' \? require\('[./]+namespace\.js'\) : \(globalThis\.Arc23 \?\?= \{\}\)|globalThis\.Arc23)\);\s*$/,
  )?.[1];
  assert.ok(body, `${file} is not a function that takes Arc23, as the others`);
  const used = new Set(),
    use = (holder, name) => {
      used.add(fullName(holder, name));
      return '';
    };
  // whether the parenthesis that is open at i closes at the end of a statement
  const endsStatement = (text, i) => {
    for (let depth = 1; i < text.length; i++) {
      if (text[i] === '(') depth++;
      if (text[i] === ')' && !--depth) return /^\s*;/.test(text.slice(i + 1));
    }
    return false;
  };
  const rest = body
    .replace(/(?<=(?:^|[;{}])\s*const )\{([^{}]*)\}\s*=\s*(Arc23|editor)(?=\s*[;,])/g, (all, list, holder) => {
      for (const item of list.split(',').map(x => x.trim()).filter(Boolean)) {
        const [, name, alias] = item.match(/^([\w$]+)(?:\s*:\s*([\w$]+))?$/) || [];
        assert.ok(name && !(name === 'editor' && alias), `${file} takes "${item}" from ${holder}, which this test cannot follow`);
        use(holder, name);
      }
      return '';
    })
    .replace(/(?<=(?:^|[;{}])\s*)Object\.assign\((Arc23|editor), (?=\{)/g, (all, holder, at, text) =>
      endsStatement(text, at + all.length) ? '(' : all,
    )
    .replace(/\bArc23\??\.editor(?=\??\.[\w$])/g, () => use('Arc23', 'editor') + 'editor')
    .replace(/\b(Arc23|editor)\??\.(?!editor\b)([\w$]+)/g, (all, holder, name) => use(holder, name));
  const whole = used.has('editor') ? /\b(?:Arc23|editor|globalThis)\b.*/ : /\b(?:Arc23|globalThis)\b.*/;
  assert.doesNotMatch(rest, whole, `${file} uses "${rest.match(whole)?.[0]}" as a whole value, which this test cannot follow`);
  return used;
};

// the files that break the rule, with what they use. code has the text of each file, without comments
const forbiddenUses = code => {
  // the names between the { and its }, without what is inside each one
  const namesFrom = (text, start) => {
      const names = [];
      let depth = 0;
      for (let i = start; i < text.length; i++) {
        if ('{[('.includes(text[i])) depth++;
        if ('}])'.includes(text[i]) && !--depth) break;
        if (depth === 1 && '{,'.includes(text[i])) names.push(text.slice(i + 1).match(/^\s*([\w$]*)/)[1]);
      }
      return names.filter(Boolean);
    },
    folderOf = file => (file.includes('/') ? file.split('/')[0] : ''),
    // each name that a file puts in Arc23 or in Arc23.editor, and the folder of that file
    owner = new Map();
  for (const [file, text] of Object.entries(code)) {
    const offered = [
      ...[...text.matchAll(/Object\.assign\((Arc23|editor), (?=\{)/g)].flatMap(m =>
        namesFrom(text, m.index + m[0].length).map(n => fullName(m[1], n)),
      ),
      ...[...text.matchAll(/\b(Arc23|editor)\.([\w$]+) (?:\?\?)?=(?![=>])/g)].map(m => fullName(m[1], m[2])),
    ];
    for (const m of text.matchAll(/\bArc23\.editor = (?=\{)/g))
      offered.push(...namesFrom(text, m.index + m[0].length).map(n => 'editor.' + n));
    for (const name of offered) {
      assert.equal(owner.get(name) ?? folderOf(file), folderOf(file), `${name} is offered by two folders`);
      owner.set(name, folderOf(file));
    }
  }
  const found = {};
  for (const [file, text] of Object.entries(code)) {
    const forbidden = FORBIDDEN[folderOf(file)];
    if (!forbidden) continue;
    // a name made while running, or a file loaded by its path, would not be seen here
    assert.doesNotMatch(text, /\b(?:Arc23|editor)(?:\?\.)?\[/, file);
    for (const [, target] of text.matchAll(/\brequire\(([^)]*)\)/g))
      assert.ok(/^'[./]+(namespace|colors|clouds)\.js'$/.test(target), `${file} loads ${target}`);
    const used = namesUsed(file, text);
    for (const name of used) assert.ok(owner.has(name), `${file} uses ${name}, which no file offers`);
    const broken = [...used].filter(name => forbidden.includes(owner.get(name))).sort();
    if (broken.length) found[file] = broken;
  }
  return found;
};

test('the folders of the core use nothing of the screen, and the exports nothing of the editor', () => {
  const code = Object.fromEntries(filesIn().map(f => [f, read('src/' + f).replace(/(^|\s)\/\/.*$/gm, '')]));
  assert.deepEqual(forbiddenUses(code), {});
  // and a file that breaks it is found
  const breaking = (file, line) => forbiddenUses({ ...code, [file]: code[file].replace('(Arc23 => {', `$&\n  ${line}`) });
  assert.deepEqual(breaking('exports/png.js', 'const { editor } = Arc23;\n  const { state } = editor;'), {
    'exports/png.js': ['editor', 'editor.state'],
  });
  assert.deepEqual(breaking('exports/drawio.js', 'const f = () => Arc23.editor.toast();'), { 'exports/drawio.js': ['editor', 'editor.toast'] });
  assert.deepEqual(breaking('layout/view.js', 'const { EXPORT_LIST } = Arc23;'), { 'layout/view.js': ['EXPORT_LIST'] });
  assert.deepEqual(breaking('dsl/parse.js', 'const { translate: say } = Arc23;'), { 'dsl/parse.js': ['translate'] });
});

// the files of exports/ as the page loads them, over the core and with no editor
const loadExports = () => {
  const core = { ...Arc23 },
    // the pen that measures texts, which a translation makes when it loads
    document = { createElement: () => ({ getContext: () => ({}) }) };
  delete core.editor;
  for (const f of PAGE_FILES.filter(f => f.startsWith('src/exports/'))) vm.runInNewContext(read(f), { Arc23: core, document });
  return core.EXPORT_LIST;
};

test('each export says its name, its icon and what it does, and loads with no editor', () => {
  const list = loadExports();
  assert.deepEqual(list.map(x => `exports/${x.id}.js`).sort(), filesIn('exports').filter(f => f.split('/').length === 2));
  for (const key of ['id', 'place']) assert.equal(new Set(list.map(x => x[key])).size, list.length, key);
  for (const { id, place, name, icon, copy, file, extension, done, failed } of list) {
    assert.ok(Number.isFinite(place) && icon, id);
    // a text for the clipboard, or a file to save, which may fail
    assert.deepEqual([typeof copy, typeof file].sort(), ['function', 'undefined'], id);
    if (file) assert.match(extension, /^\.\w+$/, id);
    for (const key of [name, done, ...(file ? [failed] : [])]) for (const l of Arc23.LANGUAGE_LIST) assert.ok(l.texts[key], `${id}: ${key} in ${l.id}`);
  }
});

test('a use of Arc23 or of the editor that the test of the folders cannot follow fails', () => {
  const names = code => [...namesUsed('x.js', `(Arc23 => {\n${code}\n})(globalThis.Arc23);\n`)].sort();
  assert.deepEqual(names('const { a, b: c } = Arc23,\n  d = Arc23.e;\nObject.assign(Arc23, { f });'), ['a', 'b', 'e']);
  assert.deepEqual(names('const { editor } = Arc23;\nconst { a, b: c } = editor;\neditor.d(editor?.e);'), [
    'editor',
    'editor.a',
    'editor.b',
    'editor.d',
    'editor.e',
  ]);
  assert.deepEqual(names('Arc23.editor.a();'), ['editor', 'editor.a']);
  for (const code of [
    'const { editor: { state } } = Arc23;',
    'const { x = {} } = Arc23;',
    'const { x = 1 } = Arc23;',
    'const { editor: e } = Arc23;',
    'const { ...all } = Arc23;',
    'const A = Arc23;\nA.translate();',
    'const A = Arc23, b = 1;',
    'const f = (A = Arc23) => A.translate();',
    'draw(Arc23);',
    'draw({ Arc23 });',
    'const e = Arc23.editor;\ne.t();',
    'const { t } = Arc23.editor;',
    'const { editor } = Arc23;\nconst { state: { level } } = editor;',
    'const { editor } = Arc23;\nconst e = editor;',
    'const { editor } = Arc23;\ndraw(editor);',
    "Arc23['translate']();",
    'globalThis.Arc23.translate();',
    'const A = globalThis;',
    'const A = Object.assign(Arc23, { x });',
    'draw(Object.assign(Arc23, { x }));',
    'Object.assign(Arc23, { x }).translate();',
    'const { editor } = Arc23;\nconst e = Object.assign(editor, { x });',
    'const A = { a } = Arc23;',
    'draw({ a } = Arc23, 1);',
  ])
    assert.throws(() => names(code), assert.AssertionError, code);
  assert.throws(() => namesUsed('x.js', 'const A = 1;'), assert.AssertionError);
});

// The keyboard and the help of the editor, with the rest of the screen left out. press gives the lines of the table that ran
// with a key, written as in the help, and what the browser was told
function keyboardInNode() {
  const listeners = [],
    listenTo = target => (type, run, capture) => listeners.push({ target, type, run, capture }),
    elements = {},
    // each part of the page, open or not
    $ = id => (elements[id] ??= { hidden: true, open: false, addEventListener: listenTo(id) }),
    box = { isConnected: true, dataset: { id: 'a' } },
    page = { dialog: false },
    known = {
      $,
      state: { selection: { type: 'box', id: 'a' }, mode: 'select' },
      source: { tagName: 'TEXTAREA' },
      drawing: { addEventListener: listenTo('drawing') },
      pointers: new Map(),
      t: key => key,
      keysHtml: keys => keys,
    },
    // what a file takes from the editor and is not here does nothing
    editor = new Proxy(known, { get: (all, name) => all[name] ?? (() => {}) });
  const context = vm.createContext({
    Arc23: { editor },
    addEventListener: listenTo('page'),
    document: { querySelector: () => (page.dialog ? {} : null) },
  });
  for (const file of ['keyboard', 'panels/shortcuts']) vm.runInContext(read(`src/editor/${file}.js`), context);
  const lines = known.SHORTCUTS.flatMap(([, group]) => group),
    ran = [];
  for (const line of lines.filter(l => l.run)) line.run = () => ran.push(line);
  const press = (keys, place = 'page') => {
    const parts = keys.split(/\+(?!$)/),
      name = parts.pop(),
      key = { Esc: 'Escape', Space: ' ' }[name] ?? name,
      held = k => parts.includes(k),
      told = { prevented: false, stopped: false };
    page.dialog = place === 'dialog';
    for (const dialog of ['search', 'shortcuts']) $(dialog).open = page.dialog;
    ran.length = 0;
    const event = {
      key: key.length === 1 && !held('Shift') ? key.toLowerCase() : key,
      code: name === 'Space' ? 'Space' : /^\d$/.test(name) ? 'Digit' + name : /^[A-Z]$/.test(name) ? 'Key' + name : name,
      ctrlKey: held('Ctrl'),
      metaKey: held('Meta'),
      shiftKey: held('Shift'),
      altKey: held('Alt'),
      target: { tagName: 'g', closest: at => (place === 'box' && at !== '[role="menu"]' ? box : null) },
      preventDefault: () => (told.prevented = true),
      stopPropagation: () => (told.stopped = true),
    };
    for (const on of ['capture', 'drawing', 'page'])
      for (const { target, type, run, capture } of listeners)
        if (type === 'keydown' && !told.stopped && (capture ? 'capture' : target) === on && (on !== 'drawing' || place === 'box')) run(event);
    return { ran: [...ran], ...told };
  };
  return { groups: known.SHORTCUTS, lines, help: $('shortcuts-list').innerHTML, press };
}

test('the help shows every shortcut of the table, in its order, but the ones that say why not', () => {
  const { groups, lines, help } = keyboardInNode();
  assert.deepEqual(
    [...help.matchAll(/<h3>([^<]*)<\/h3>|<p>([^<]*)<span>(.*?)<\/span><\/p>/g)].map(m => m[1] ?? [m[2], m[3].replace(/<\/kbd><kbd>/g, '+').replace(/<\/?kbd>/g, '')]),
    groups.flatMap(([group, list]) => [group, ...list.filter(l => !l.hidden).map(l => [l.does, l.keys])]),
  );
  assert.equal(lines.filter(l => !l.hidden).length, 37);
  for (const line of lines) {
    const { keys, does, hidden, by, run, on, code } = line;
    // it is in the help, or it says why not
    assert.ok(keys && !does !== !hidden, keys);
    for (const text of [keys, does].filter(k => /^(keys|code)\./.test(k))) assert.ok(TEXTS.en[text] && TEXTS.pt[text], text);
    // it is done here, with a key, or in a file that exists
    assert.ok(by ? !run && !on && !code : run && !on !== !code, keys);
    if (by && by !== 'the browser') assert.ok(filesIn('editor').includes(`editor/${by}.js`), by);
  }
});

test('each key of the table, as the help writes it, runs its own line and no other', () => {
  const { lines, press } = keyboardInNode(),
    done = lines.filter(l => l.run);
  for (const line of done)
    for (const keys of [line.keys, ...(line.also || [])]) {
      const all = { 'keys.space': ['Space'], 'keys.arrows': ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] }[keys] || [keys];
      for (const key of all) {
        // on a box, the space bar gives the hand unless the focus came with Tab
        if (line.place === 'box') press('Tab', 'box');
        const { ran, prevented } = press(key, line.place),
          where = `${key} in ${line.place || 'page'}`;
        assert.equal(ran.length, 1, where);
        // the two lines of Esc are one key, and what it does depends on what is open
        assert.ok(ran[0] === line || (key === 'Esc' && ran[0].keys === 'Esc'), where);
        assert.equal(prevented, !line.native, where);
        // with Command, on a Mac
        if (key.startsWith('Ctrl+')) assert.deepEqual(press(key.replace('Ctrl', 'Meta'), line.place).ran, ran, where);
      }
    }
  // a letter with another key held is of the browser, and with a dialog open the page answers to nothing
  for (const key of ['Ctrl+V', 'Ctrl+L', 'Alt+V', 'Ctrl+C', 'Ctrl+Shift+1', 'Alt+Shift+1', 'Ctrl+Alt+0', 'F', 'Enter', 'G']) assert.deepEqual(press(key).ran, [], key);
  for (const key of ['V', 'L', 'Esc', 'Delete', 'Ctrl+Z', 'Ctrl+S', 'Shift+1', 'Space', 'Shift+Alt+F']) assert.deepEqual(press(key, 'dialog').ran, [], key);
  for (const key of ['Shift+G', 'Ctrl+G', 'Shift+ArrowUp', 'Alt+ArrowUp']) assert.deepEqual(press(key, 'box').ran, [], key);
});

// editor/storage over storages made for a test
const storageOver = page => {
  const editor = {};
  vm.runInNewContext(read('src/editor/storage.js'), { Arc23: { editor }, ...page });
  return editor;
};
const fakeStorage = (values = {}) => ({
  values,
  getItem: key => (Object.hasOwn(values, key) ? values[key] : null),
  setItem: (key, value) => void (values[key] = String(value)),
});

test('only one file talks to the storage of the browser, and the scripts of the head read it with its keys', () => {
  const uses = text => (text.match(/\b(?:local|session)Storage\b/g) || []).length,
    html = read('editor.html');
  assert.deepEqual(filesIn().filter(f => uses(read('src/' + f))), ['editor/storage.js']);
  for (const f of ['colors.js', 'clouds.js']) assert.equal(uses(read(f)), 0, f);
  // what each of the two asks for is what the file gives for that name
  const guards = [...html.matchAll(/<script data-guard="(\w+)">([\s\S]*?)<\/script>/g)];
  assert.deepEqual(guards.map(m => m[1]), ['theme', 'language']);
  assert.equal(uses(html), guards.length);
  for (const [, name, code] of guards) {
    const [, key] = code.match(/\blocalStorage\.getItem\('([^']+)'\)/),
      storage = storageOver({ localStorage: fakeStorage({ [key]: 'kept' }), sessionStorage: fakeStorage() });
    assert.equal(storage.readSaved(name), 'kept', name);
  }
});

test('what is kept in the browser keeps its keys, and a storage blocked, full or with something else gives nothing', () => {
  const local = fakeStorage(),
    session = fakeStorage(),
    { save, readSaved, readSavedData } = storageOver({ localStorage: local, sessionStorage: session }),
    // the names that the editor uses, taken from its code
    names = [...new Set(filesIn().flatMap(f => [...read('src/' + f).matchAll(/\b(?:save|readSaved|readSavedData)\('(\w+)'/g)].map(m => m[1])))];
  for (const name of names) {
    assert.equal(readSaved(name), null);
    assert.equal(save(name, name), true);
    assert.equal(readSaved(name), name);
  }
  // the keys of version 50. The drawings of people are there: a key never changes
  assert.deepEqual(local.values, {
    'desenhos-v1': 'drawings',
    'clouds-v1': 'clouds',
    'estilo-v1': 'style',
    'tema-v1': 'theme',
    'language-v1': 'language',
    'animate-arrows-v1': 'animateArrows',
    'largura-v1': 'codeWidth',
    'screen-mode-v1': 'screenMode',
  });
  assert.deepEqual(session.values, { 'desenho-v1': 'openDrawing' });
  // the choice of a style has the key that the style gives
  save('c4-arrows-v1', 'curved');
  assert.equal(local.values['c4-arrows-v1'], 'curved');
  // another tab wrote since
  local.values['tema-v1'] = 'dark';
  assert.equal(readSaved('theme'), 'dark');
  assert.equal(readSavedData('drawings'), null);
  local.values['desenhos-v1'] = '[{"i":"a"}]';
  assert.equal(JSON.stringify(readSavedData('drawings')), '[{"i":"a"}]');

  const full = storageOver({
    localStorage: { ...fakeStorage({ 'tema-v1': 'dark' }), setItem() { throw new Error('full'); } },
    sessionStorage: fakeStorage(),
  });
  assert.deepEqual([full.save('theme', 'light'), full.readSaved('theme')], [false, 'dark']);
  // blocked: the browser fails as soon as the page names the storage, which here does not exist
  const blocked = storageOver({});
  for (const name of names) assert.deepEqual([blocked.readSaved(name), blocked.readSavedData(name), blocked.save(name, 'x')], [null, null, false], name);
});

test('the examples of the editor are the ones in the example folder', () => {
  // node manual.js writes them
  const file = read(manual.EXAMPLES_FILE).replace(/\r\n/g, '\n');
  assert.deepEqual(Arc23.EXAMPLES.map(e => e.id), ['ecommerce', 'digital-bank']);
  for (const { id, icon, name, opened, text } of Arc23.EXAMPLES) {
    assert.equal(text, read(`example/${id}.arc`).replace(/\r\n/g, '\n'), id);
    assert.ok(icon && name.en && name.pt && opened.en && opened.pt, id);
  }
  assert.equal(manual.examples(file), file);
  // as git may check it out on Windows
  assert.equal(manual.examples(file.replace(/\n/g, '\r\n')), file.replace(/\n/g, '\r\n'));
  // an original that changed, with what has a meaning between backticks
  const changed = 'title "A `b` ${c} $& \\n"\r\n',
    written = manual.examples(file, () => changed);
  assert.notEqual(written, file);
  const core = {};
  vm.runInNewContext(written, { Arc23: core });
  assert.deepEqual(Array.from(core.EXAMPLES, e => e.text), Arc23.EXAMPLES.map(() => 'title "A `b` ${c} $& \\n"\n'));
});

test('one image per level, always the same', () => {
  const d = newFolder();
  assert.equal(cli(EXAMPLE, d).status, 0);
  assert.deepEqual(fs.readdirSync(d).sort(), ['ecommerce-orders.svg', 'ecommerce.svg', 'overview.svg']);
  assert.match(cli(EXAMPLE, d).stdout, /unchanged .*ecommerce\.svg/);
  assert.equal(cli(EXAMPLE, d, '--check').status, 0);
});

test('check points out outdated images, and a removed level goes away', () => {
  const d = newFolder(),
    m = path.join(d, 'm.arc'),
    s = path.join(d, 's');
  fs.writeFileSync(m, 'a = system "A" {\n b = database "B"\n}');
  cli(m, s);
  fs.writeFileSync(path.join(s, 'mine.svg'), '<svg/>');
  fs.writeFileSync(m, 'a = system "A"');
  assert.equal(cli(m, s, '--check').status, 1);
  cli(m, s);
  assert.deepEqual(fs.readdirSync(s).sort(), ['mine.svg', 'overview.svg']);
});

test('a folder of models gives a folder of images for each one, and an error in one writes nothing', () => {
  const d = newFolder(),
    models = path.join(d, 'models'),
    out = path.join(d, 'out'),
    list = f =>
      fs
        .readdirSync(f, { recursive: true })
        .filter(x => x.endsWith('.svg'))
        .map(x => x.split(path.sep).join('/'))
        .sort();
  fs.mkdirSync(path.join(models, 'team'), { recursive: true });
  fs.writeFileSync(path.join(models, 'shop.arc'), 'a = system "A" {\n b = database "B"\n}');
  fs.writeFileSync(path.join(models, 'team/pay.arc'), 'a = web "A"');
  fs.writeFileSync(path.join(models, 'notes.txt'), 'not a model');
  assert.equal(cli(models, out, '--style', 'c4').status, 0);
  assert.deepEqual(list(out), ['shop/a.svg', 'shop/overview.svg', 'team/pay/overview.svg']);
  // the same images as one by one
  const alone = newFolder();
  cli(path.join(models, 'shop.arc'), alone, '--style', 'c4');
  assert.equal(
    fs.readFileSync(path.join(out, 'shop/a.svg'), 'utf8'),
    fs.readFileSync(path.join(alone, 'a.svg'), 'utf8'),
  );
  assert.equal(cli(models, out, '--style', 'c4', '--check').status, 0);
  // two wrong models: both are pointed out, and nothing changes in the images
  fs.writeFileSync(path.join(models, 'shop.arc'), 'a = system "New title"');
  fs.writeFileSync(path.join(models, 'team/pay.arc'), 'a = web "A"\na -> x');
  fs.writeFileSync(path.join(models, 'zoo.arc'), 'a = lion "A"');
  const r = cli(models, out, '--style', 'c4');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /pay\.arc:2: "x" is not defined.*\n.*zoo\.arc:1: unknown type "lion"/);
  assert.deepEqual(list(out), ['shop/a.svg', 'shop/overview.svg', 'team/pay/overview.svg']);
  // a model that is gone: its images stay, with a note
  fs.rmSync(path.join(models, 'team'), { recursive: true });
  fs.rmSync(path.join(models, 'zoo.arc'));
  const outdated = cli(models, out, '--style', 'c4', '--check');
  assert.equal(outdated.status, 1);
  assert.match(outdated.stderr, /shop.overview\.svg, .*shop.a\.svg/);
  const s = cli(models, out, '--style', 'c4');
  assert.equal(s.status, 0);
  assert.match(s.stderr, /Note: .*pay has images, but its model is not in/);
  assert.deepEqual(list(out), ['shop/overview.svg', 'team/pay/overview.svg']);
  const empty = cli(newFolder(), out);
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /there are no \.arc files/);
});

test('an error points to the line and fails the pipeline', () => {
  const m = path.join(newFolder(), 'm.arc');
  fs.writeFileSync(m, 'a = web "A"\na -> missing');
  const r = cli(m, newFolder());
  assert.equal(r.status, 1);
  assert.match(r.stderr, /:2: "missing" is not defined/);
});

test('a connection goes up to the visible box', () => {
  const M = Arc23.parse('a = web "A"\ns = system "S" {\n b = service "B"\n}\na -> s.b "x"'),
    S = Arc23.compose(M, '');
  assert.deepEqual(
    S.edges.map(e => [e.a, e.b]),
    [['a', 's']],
  );
});

test('text of the model does not become markup', () =>
  assert.ok(!Arc23.renderSvg(Arc23.parse('a = web "<script>x</script>"'), '').includes('<script')));

test('the C4 style shows the type, the technology and the owner by color', () => {
  const M = Arc23.parse(
      'u = person "U"\ns = system "S" {\n b = cloudsql "B" "Data"\n}\ne = external "E"\nu -> s.b "Reads" "SQL"\ns.b --> e "Notifies"',
    ),
    c = Arc23.ownerColors(M),
    x = Arc23.renderSvg(M, 's', 'auto', 'c4');
  for (const t of ['[Person]', '[Container: Cloud SQL]', '[Software System]', '[SQL]', '[async]', 'Containers: S'])
    assert.ok(x.includes(t), t);
  assert.equal(c('s.b'), c('s'));
  assert.equal(new Set([c('u'), c('s'), c('e')]).size, 3);
});
const HINTED =
  'u = person "U"\ns = system "S" {\n a = web "A"\n b = service "B"\n c = database "C"\n a -> b "x"\n b -> c "y"\n#\n}\ne = external "E"\nu -> s.a\ns.b -> e';
const find = (S, i) => S.nodes.find(n => n.id === i);

test('a hint puts the box in place and the arrow changes side', () => {
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(
          Arc23.parse(HINTED.replace('#', ' c below b\n b right-of a')),
          's',
          1200,
          750,
          direction,
          style,
        ),
        b = find(S, 's.b'),
        c = find(S, 's.c'),
        a = find(S, 's.a');
      assert.ok(
        Math.abs(b.x - c.x) < 1 &&
          c.y >= b.y + Arc23.BOX_HEIGHT + 100 &&
          b.x >= a.x + Arc23.BOX_WIDTH + 150 &&
          Math.abs(a.y - b.y) < 1,
      );
      const p = S.edges.find(e => e.a === 's.b' && e.b === 's.c').pts,
        q = S.edges.find(e => e.a === 's.a').pts;
      assert.ok(
        p[0][1] > b.y + Arc23.BOX_HEIGHT - 20 && p.at(-1)[1] < c.y + 20,
        'leaves from below, arrives from above',
      );
      assert.ok(
        q[0][0] > a.x + Arc23.BOX_WIDTH - 30 && q.at(-1)[0] < b.x + 30,
        'leaves from the right, arrives from the left',
      );
    }
});

test('an outer box stays outside the frame', () => {
  for (const l of ['below', 'above', 'right-of', 'left-of']) {
    const S = Arc23.compose(Arc23.parse(HINTED.replace('#', ` e ${l} b`)), 's'),
      e = find(S, 'e'),
      f = S.frame;
    assert.ok(e.x > f[2] || e.x + Arc23.BOX_WIDTH < f[0] || e.y > f[3] || e.y + Arc23.BOX_HEIGHT < f[1], l);
  }
});

test('wrong hints point to the line', () => {
  const errorOf = t => {
    try {
      Arc23.parse(HINTED.replace('#', t));
      return '';
    } catch (e) {
      return e.line + ': ' + e.m;
    }
  };
  assert.match(errorOf(' a below b\n b below a'), /lines 8 and 9 contradict/);
  assert.match(errorOf(' a below b\n a above c'), /^9: .*line 8/);
  assert.match(errorOf(' a below e'), /cannot be placed by "e", outside it/);
  assert.match(errorOf(' a below zz'), /is not defined/);
});

test('a direction written in the model wins over the size of the screen', () => {
  const M = Arc23.parse(HINTED.replace('#', ' direction vertical'));
  assert.equal(Arc23.compose(M, 's', 3000, 300).horizontal, false);
  assert.equal(Arc23.compose(M, 's', 300, 3000).horizontal, false);
});
// in the dark theme, where a light color of colors.js stays as it is written
const withColors = c => {
  const d = newFolder();
  for (const f of ['cli.js', 'src']) fs.cpSync(path.join(__dirname, f), path.join(d, f), { recursive: true });
  if (c !== null) fs.writeFileSync(path.join(d, 'colors.js'), `module.exports=${c}`);
  fs.writeFileSync(path.join(d, 'm'), 'a = auth "A"\nb = database "B"\na --> b');
  const r = spawnSync('node', [path.join(d, 'cli.js'), path.join(d, 'm'), path.join(d, 's'), '--theme', 'dark'], { encoding: 'utf8' });
  return { r, x: r.status ? '' : fs.readFileSync(path.join(d, 's/overview.svg'), 'utf8') };
};

test('colors.js changes color and role, and the legend follows', () => {
  const p = withColors(null);
  assert.equal(p.r.status, 0);
  assert.ok(p.x.includes('Support') && !p.x.includes('Entry'));
  const { x } = withColors("{sketch:{data:'#00ffcc',entry:'yellow'},roles:{auth:'entry'}}");
  assert.ok(x.includes('#00ffcc') && x.includes('#ffec57') && x.includes('Entry') && !x.includes('Support'));
});

test('in Sketch, people have a role of their own, and authentication is in Support', () => {
  const { items } = sketchLegendOf('a = person "A"\nb = web "B"\nc = auth "C"\nd = identity "D"\ne = armor "E"');
  assert.deepEqual(
    items.map(i => [i.name, i.icons]),
    [
      ['People', ['person']],
      ['Entry', ['web']],
      ['Support', ['auth']],
    ],
  );
  assert.equal(items[0].color, Arc23.ROLE_COLORS.people[2]);
});

test('a colors.js from before the role of people gives no warning, and one with it is followed', () => {
  assert.equal(withColors("{sketch:{entry:'blue',support:'gray'}}").r.status, 0);
  const { r, x } = withColors("{sketch:{people:'#00ffcc'},roles:{auth:'people'}}");
  assert.equal(r.status, 0);
  assert.ok(x.includes('#00ffcc') && x.includes('People'));
});

test('a wrong color stops the pipeline with a clear message', () => {
  const { r } = withColors("{sketch:{data:'greenish',info:'blue'}}");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /"greenish" in sketch\.data/);
  assert.match(r.stderr, /"info" in sketch/);
});

test('a Portuguese word in the language is an error, and the interface in Portuguese still works', () => {
  const { translate } = Arc23;
  const boxes = 'a = web "A"\nb = web "B"\n';
  for (const [text, key] of [
    ['título "Loja"', 'error.unreadable'],
    ['direção vertical', 'error.unreadable'],
    ...['acima-de', 'abaixo-de', 'direita-de', 'esquerda-de'].map(w => [boxes + `a ${w} b`, 'error.unreadable']),
    ...['pessoa', 'sistema', 'serviço', 'banco', 'fila', 'arquivos'].map(k => [`x = ${k} "X"`, 'error.unknownType']),
  ])
    assert.throws(
      () => Arc23.parse(text),
      e => {
        assert.equal(e.key, key, text);
        assert.notEqual(translate('pt', e.key, e.values), translate('en', e.key, e.values), text);
        return true;
      },
    );
  assert.equal(translate('pt', 'menu.new'), 'Novo');
  // the content of a model is written in any language
  assert.equal(Arc23.parse('title "Título"\np = person "Pessoa da fila"').title, 'Título');
});

test('each word of position puts the box on its side', () => {
  for (const [word, side] of [
    ['above', 'above'],
    ['below', 'below'],
    ['right-of', 'right'],
    ['left-of', 'left'],
  ])
    assert.equal(Arc23.parse(`a = web "A"\nb = web "B"\na ${word} b`).hints[0].side, side);
});

test('the C4 image does not mix languages', () => {
  const M = Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8'));
  for (const level of Arc23.levelsOf(M))
    assert.doesNotMatch(
      Arc23.renderSvg(M, level, 'auto', 'c4'),
      /Pessoas?[\]<]|Contêiner|Componente|Sistema de|Ligação|assíncrono|Contexto|Fila|Banco de dados</,
    );
});

test('in the examples, arrow texts are not behind boxes or over other texts', () => {
  for (const name of ['ecommerce', 'digital-bank', 'always-on-agent']) {
    const M = Arc23.parse(fs.readFileSync(path.join(__dirname, 'example', name + '.arc'), 'utf8'));
    for (const style of Arc23.STYLES)
      for (const direction of ['horizontal', 'vertical'])
        for (const level of Arc23.levelsOf(M)) {
          const S = Arc23.compose(M, level, 1200, 750, direction, style);
          for (const e of S.edges) {
            const w = Math.max(...e.text.map((t, i) => t.length * (e.isTech[i] ? 3.1 : 3.6))),
              h = e.text.length * 8 + (e.shift.at(-1) || 0);
            for (const n of S.nodes)
              assert.ok(
                !(
                  e.labelAt[0] + w > n.x &&
                  e.labelAt[0] - w < n.x + Arc23.BOX_WIDTH &&
                  e.labelAt[1] + h > n.y &&
                  e.labelAt[1] - h < n.y + Arc23.BOX_HEIGHT
                ),
                `${style} ${direction} ${level}: ${e.text.join(' ')}`,
              );
            e.half = [w, h];
          }
          S.edges.forEach((a, i) =>
            S.edges
              .slice(i + 1)
              .forEach(b =>
                assert.ok(
                  !(
                    Math.abs(a.labelAt[0] - b.labelAt[0]) < a.half[0] + b.half[0] &&
                    Math.abs(a.labelAt[1] - b.labelAt[1]) < a.half[1] + b.half[1]
                  ),
                  `${style} ${direction} ${level}: ${a.text.join(' ')} x ${b.text.join(' ')}`,
                ),
              ),
          );
        }
  }
});
const OWNED =
  'shop = system "Shop" {\n  api = service "API" { // door\n    r = rules "R"\n  }\n  db = database "Database" "B"\n  api.r -> db "Reads the" "SQL"\n  direction vertical\n  db below api\n}\npag = external "Pag"\nshop.db --> pag "Notifies"';

test('changing owner takes the connections, keeps the kind and removes the old hint', () => {
  const q = Arc23.moveBox(OWNED, 'shop.db', ''),
    M = Arc23.parse(q.src);
  assert.deepEqual([q.id, q.links, q.hints], ['db', 2, 1]);
  assert.equal(M.nodes.get('db').kind, 'database');
  assert.equal(Arc23.c4Type(M, M.nodes.get('db')), 'Software System');
  assert.deepEqual(
    M.rels.map(r => [r.a, r.b, r.dash, r.label]),
    [
      ['shop.api.r', 'db', false, 'Reads the'],
      ['db', 'pag', true, 'Notifies'],
    ],
  );
  const v = Arc23.parse(Arc23.moveBox(q.src, 'db', 'shop').src);
  assert.deepEqual(
    v.rels.map(r => [r.a, r.b]),
    [
      ['shop.api.r', 'shop.db'],
      ['shop.db', 'pag'],
    ],
  );
  const x = Arc23.moveBox(OWNED, 'shop.api', '');
  assert.match(x.src, /^api = service "API" \{ \/\/ door\n  r = rules/m);
  assert.ok(Arc23.parse(x.src).nodes.has('api.r'));
  assert.ok(
    Arc23.parse(Arc23.moveBox(OWNED, 'pag', 'shop.db').src).nodes.has('shop.db.pag'),
    'opens a box that had nothing inside',
  );
});

test('changing owner does not mix up boxes with the same name', () => {
  const s = 'a = system "A" {\n  db = database "One"\n  x = service "X"\n  x -> db\n}\ndb = database "Two"\na.x -> db',
    q = Arc23.moveBox(s, 'a.db', ''),
    M = Arc23.parse(q.src);
  assert.notEqual(q.id, 'db');
  assert.equal(M.nodes.get(q.id).title, 'One');
  assert.deepEqual(
    M.rels.map(r => M.nodes.get(r.b).title),
    ['One', 'One'].map((_, i) => ['One', Arc23.parse(s).nodes.get(Arc23.parse(s).rels[1].b).title][i]),
  );
  assert.throws(
    () => Arc23.moveBox(s, 'a', 'a.x'),
    e => /inside itself/.test(e.m),
  );
  assert.throws(
    () => Arc23.moveBox('p = person "P"\ns = system "S"', 'p', 's'),
    e => /people/.test(e.m),
  );
});

test('a new row in its own column and below two boxes', () => {
  const b =
      's = system "S" {\n a = web "A"\n b = service "B"\n c = database "C"\n d = database "D"\n a -> b\n b -> c\n b -> d\n#}',
    S0 = Arc23.compose(Arc23.parse(b.replace('#', '')), 's', 1200, 750, 'horizontal');
  for (const style of Arc23.STYLES) {
    const S = Arc23.compose(
        Arc23.parse(b.replace('#', ' b below d own-column\n')),
        's',
        1200,
        750,
        'horizontal',
        style,
      ),
      x = find(S, 's.b'),
      d = find(S, 's.d');
    assert.ok(
      Math.abs(x.x - find(S0, 's.b').x) < 1 && x.y >= d.y + Arc23.BOX_HEIGHT + 50,
      'goes down in the same column',
    );
    assert.ok(S.frame[3] > x.y + Arc23.BOX_HEIGHT, 'the frame grows');
  }
  const S = Arc23.compose(Arc23.parse(b.replace('#', ' b below a, c, d\n')), 's', 1200, 750, 'horizontal'),
    x = find(S, 's.b');
  assert.ok(
    Math.abs(x.x - find(S, 's.a').x) < 1 &&
      ['s.a', 's.c', 's.d'].every(i => x.y >= find(S, i).y + Arc23.BOX_HEIGHT + 50),
  );
  assert.throws(
    () => Arc23.parse(b.replace('#', ' b below c own-row\n')),
    e => /own-column/.test(e.m),
  );
  assert.throws(
    () => Arc23.parse(b.replace('#', ' b below c, d\n d below b\n')),
    e => /contradict/.test(e.m),
  );
});

test('a loose box does not hide what is linked only to it', () => {
  const s =
      'app = system "App" {\n  run = service "Run"\n  proxy = auth "Proxy"\n  run -> proxy\n}\nout = external "Out"\nfar = external "Far"\napp.proxy -> out\nout -> far',
    M = Arc23.parse(Arc23.moveBox(s, 'app.proxy', '').src);
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(M, 'app', 1200, 750, direction, style),
        ids = S.nodes.map(n => n.id).sort();
      assert.deepEqual(ids, ['app.run', 'out', 'proxy']);
      assert.ok(S.edges.some(e => e.a === 'proxy' && e.b === 'out'));
      const p = find(S, 'proxy'),
        o = find(S, 'out');
      assert.ok(Math.abs(p.x - o.x) >= Arc23.BOX_WIDTH || Math.abs(p.y - o.y) >= Arc23.BOX_HEIGHT);
    }
});

test('the Sketch title is centered, with no background in the frame', () => {
  const x = Arc23.renderSvg(Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8')), 'ecommerce', 'horizontal', 'sketch');
  assert.match(x, /rx="34" fill="none"/);
  assert.match(x, /text-anchor="middle" font-size="22"[^>]*fill="#1b1b1f"[^>]*>E-commerce Platform</);
});

test('repeating the GCP product in the technology does not duplicate it', () => {
  const t = x => Arc23.parse(`a = cloudrun "A" "" "${x}"`).nodes.get('a').tech;
  assert.equal(t('Cloud Run'), 'Cloud Run');
  assert.equal(t('Java'), 'Cloud Run, Java');
});

// the AWS and Azure types: [type, the GCP type it is like, product name, full name]
const CLOUD_TYPES = {
  AWS: [
    ['elb', 'loadbalancer', 'Elastic Load Balancing', 'Elastic Load Balancing'],
    ['cloudfront', 'cdn', 'CloudFront', 'Amazon CloudFront'],
    ['awswaf', 'armor', 'AWS WAF', 'AWS WAF'],
    ['apigateway', 'apigee', 'Amazon API Gateway', 'Amazon API Gateway'],
    ['cognito', 'identity', 'Cognito', 'Amazon Cognito'],
    ['fargate', 'cloudrun', 'Fargate', 'AWS Fargate'],
    ['lambda', 'functions', 'Lambda', 'AWS Lambda'],
    ['eks', 'gke', 'EKS', 'Amazon EKS'],
    ['ec2', 'vm', 'EC2', 'Amazon EC2'],
    ['flink', 'dataflow', 'Managed Flink', 'Managed Service for Apache Flink'],
    ['rds', 'cloudsql', 'RDS', 'Amazon RDS'],
    ['aurora', 'alloydb', 'Aurora', 'Amazon Aurora'],
    ['auroradsql', 'spanner', 'Aurora DSQL', 'Amazon Aurora DSQL'],
    ['dynamodb', 'firestore', 'DynamoDB', 'Amazon DynamoDB'],
    ['elasticache', 'memorystore', 'ElastiCache', 'Amazon ElastiCache'],
    ['s3', 'storage', 'S3', 'Amazon S3'],
    ['redshift', 'bigquery', 'Redshift', 'Amazon Redshift'],
    ['sns', 'pubsub', 'SNS', 'Amazon SNS'],
    ['msk', 'managedkafka', 'MSK', 'Amazon MSK'],
    ['eventbridge', 'eventarc', 'EventBridge', 'Amazon EventBridge'],
    ['sqs', 'pubsub', 'SQS', 'Amazon SQS'],
    ['eventscheduler', 'scheduler', 'EventBridge Scheduler', 'Amazon EventBridge Scheduler'],
    ['stepfunctions', 'workflows', 'Step Functions', 'AWS Step Functions'],
    ['secretsmanager', 'secrets', 'Secrets Manager', 'AWS Secrets Manager'],
    ['cloudwatch', 'monitoring', 'CloudWatch', 'Amazon CloudWatch'],
    ['codebuild', 'build', 'CodeBuild', 'AWS CodeBuild'],
    ['ecr', 'registry', 'ECR', 'Amazon ECR'],
    ['sagemaker', 'agentplatform', 'SageMaker AI', 'Amazon SageMaker AI'],
  ],
  AZURE: [
    ['azurelb', 'loadbalancer', 'Azure Load Balancer', 'Azure Load Balancer'],
    ['frontdoor', 'cdn', 'Azure Front Door', 'Azure Front Door'],
    ['azurewaf', 'armor', 'Azure WAF', 'Azure Web Application Firewall'],
    ['apim', 'apigee', 'Azure API Management', 'Azure API Management'],
    ['entra', 'identity', 'Entra External ID', 'Microsoft Entra External ID'],
    ['containerapps', 'cloudrun', 'Container Apps', 'Azure Container Apps'],
    ['azurefunctions', 'functions', 'Azure Functions', 'Azure Functions'],
    ['aks', 'gke', 'AKS', 'Azure Kubernetes Service'],
    ['azurevm', 'vm', 'Azure Virtual Machines', 'Azure Virtual Machines'],
    ['streamanalytics', 'dataflow', 'Azure Stream Analytics', 'Azure Stream Analytics'],
    ['azuresql', 'cloudsql', 'Azure SQL', 'Azure SQL Database'],
    ['cosmosdb', 'firestore', 'Cosmos DB', 'Azure Cosmos DB'],
    ['azureredis', 'memorystore', 'Azure Managed Redis', 'Azure Managed Redis'],
    ['blobstorage', 'storage', 'Blob Storage', 'Azure Blob Storage'],
    ['synapse', 'bigquery', 'Synapse', 'Azure Synapse Analytics'],
    ['servicebus', 'pubsub', 'Service Bus', 'Azure Service Bus'],
    ['eventhubs', 'managedkafka', 'Event Hubs', 'Azure Event Hubs'],
    ['eventgrid', 'eventarc', 'Event Grid', 'Azure Event Grid'],
    ['queuestorage', 'tasks', 'Azure Queue Storage', 'Azure Queue Storage'],
    ['logicapps', 'workflows', 'Logic Apps', 'Azure Logic Apps'],
    ['keyvault', 'secrets', 'Key Vault', 'Azure Key Vault'],
    ['azuremonitor', 'monitoring', 'Azure Monitor', 'Azure Monitor'],
    ['azuredevops', 'build', 'Azure DevOps', 'Azure DevOps'],
    ['acr', 'registry', 'Azure Container Registry', 'Azure Container Registry'],
    ['foundry', 'agentplatform', 'Microsoft Foundry', 'Microsoft Foundry'],
  ],
};

// the types of a cloud, by its id
const kindsOf = id => Arc23.CLOUD_LIST.find(c => c.id === id).kinds;

const boxOf = (kind, tech) => Arc23.parse(`a = ${kind} "A" ""${tech ? ` "${tech}"` : ''}`).nodes.get('a');

test('no type name repeats between GCP, AWS, Azure, the generic types and the other accepted names', () => {
  const generic = [...read('src/editor/page.js').match(/KIND_NAMES = \{([^}]+)\}/)[1].matchAll(/^\s*(\w+):/gm)];
  const all = [
    ...Arc23.CLOUD_LIST.flatMap(c => Object.keys(c.kinds)),
    ...generic.map(m => m[1]),
    ...Object.keys(Arc23.KIND_ALIASES),
  ];
  assert.deepEqual(
    all.filter((k, i) => all.indexOf(k) !== i),
    [],
  );
});

test('the AWS and Azure types have the role, the icon and the shape of the GCP type they are like', () => {
  for (const [cloud, types] of Object.entries(CLOUD_TYPES)) {
    assert.deepEqual(
      Object.keys(kindsOf(cloud.toLowerCase())),
      types.map(t => t[0]),
    );
    for (const [kind, like, name, full] of types) {
      assert.equal(boxOf(kind).kind, kind);
      assert.deepEqual([Arc23.PRODUCTS[kind].name, Arc23.PRODUCTS[kind].fullName], [name, full], kind);
      assert.equal(Arc23.KIND_ROLES[kind], Arc23.KIND_ROLES[like], kind);
      assert.equal(Arc23.ICONS[kind], Arc23.ICONS[like], kind);
      assert.equal(Arc23.shapeOf(kind), Arc23.shapeOf(like), kind);
    }
  }
});

test('the product name of an AWS or Azure type goes to the technology once, written short, full or not at all', () => {
  for (const [kind, , name, full] of Object.values(CLOUD_TYPES).flat()) {
    assert.equal(boxOf(kind).tech, name);
    assert.equal(boxOf(kind, name).tech, name);
    assert.equal(boxOf(kind, full).tech, name);
    assert.equal(boxOf(kind, 'Java').tech, `${name}, Java`);
    assert.equal(boxOf(kind, 'Java').ownTech, 'Java');
  }
});

test('every type has a role, an icon and a shape that exist, and every drawing is of some type', () => {
  for (const [kind, { role, icon, shape }] of Object.entries(Arc23.KINDS)) {
    assert.ok(Object.hasOwn(Arc23.ROLE_NAMES, role), `${kind}: ${role}`);
    assert.ok(Object.hasOwn(Arc23.DRAWINGS, icon), `${kind}: ${icon}`);
    assert.ok(Object.hasOwn(Arc23.SHAPE_NAMES, shape), `${kind}: ${shape}`);
  }
  const used = new Set(Object.values(Arc23.KINDS).map(k => k.icon));
  assert.deepEqual(Object.keys(Arc23.DRAWINGS).filter(d => !used.has(d)), []);
  // one drawing each, never a copy with another name
  assert.equal(new Set(Object.values(Arc23.DRAWINGS).map(d => JSON.stringify(d))).size, Object.keys(Arc23.DRAWINGS).length);
});

test('each drawing is in the file of the role of a type that uses it, and has no name of a product', () => {
  // who has no file of its own is with the components
  const fileOf = { component: 'components', external: 'components' },
    names = Object.values(Arc23.PRODUCTS).flatMap(p => [p.name, p.fullName || '']).map(n => n.toLowerCase());
  let count = 0;
  for (const file of filesIn('icons').filter(f => f !== 'icons/pen.js')) {
    const drawings = [...read('src/' + file).matchAll(/^    '?([\w-]+)'?: \[/gm)].map(m => m[1]);
    count += drawings.length;
    for (const name of drawings) {
      const roles = Object.values(Arc23.KINDS).filter(k => k.icon === name).map(k => fileOf[k.role] || k.role);
      assert.ok(roles.includes(path.basename(file, '.js')), `${name} in ${file}`);
      assert.ok(!names.includes(name), name);
    }
  }
  assert.equal(count, Object.keys(Arc23.DRAWINGS).length);
});

test('the icons of the screen are all in one file, each one is used, and none is drawn anywhere else', () => {
  const icons = [...read('src/editor/icons.js').match(/const SHAPES = \{\n([\s\S]*?)\n  \};/)[1].matchAll(/^    '?([\w-]+)'?: '(.*)',$/gm)],
    names = icons.map(m => m[1]),
    html = read('editor.html'),
    page = [...html.matchAll(/<ui-icon name="([^"]+)"/g)].map(m => m[1]),
    code = filesIn('editor').filter(f => f !== 'editor/icons.js').map(f => read('src/' + f)).join('\n'),
    // the ones of the menu of styles, which each style chooses
    styles = Arc23.STYLE_LIST.map(s => s.icon),
    // and the ones of the menu of examples
    examples = Arc23.EXAMPLES.map(e => e.icon),
    // and the ones of the menu of exports
    exports = loadExports().map(x => x.icon),
    called = [...code.matchAll(/\b(?:interfaceIcon|lineIcon)\('([^']+)'/g)].map(m => m[1]),
    // the lists that give each button its icon
    listed = [...code.matchAll(/const (?:TOOL|MENU|WAY)_ICONS = \{([^}]*)\}/g)].flatMap(m => [...m[1].matchAll(/: '([^']+)'/g)].map(x => x[1]));
  assert.equal(new Set(icons.map(m => m[2])).size, names.length, 'no drawing twice');
  assert.deepEqual([...new Set([...page, ...called, ...listed, ...styles, ...examples, ...exports])].sort(), [...names].sort());
  assert.doesNotMatch(html, /<svg (?!id="drawing")/);
  // the other frames are the ones of the icons of the types and of the legend, which come from the core
  for (const [svg] of code.matchAll(/<svg .*/g)) assert.match(svg, /\$\{(?:iconSvg|legendIconSvg)\(/, svg);
});

// a copy of the tool in a temporary folder, with one more way to change its files
const copyOfTool = change => {
  const d = newFolder(),
    edit = (file, f) => fs.writeFileSync(path.join(d, file), f(fs.readFileSync(path.join(d, file), 'utf8')));
  for (const f of ['cli.js', 'colors.js', 'clouds.js', 'manual.js', 'editor.html', 'src', ...manual.FILES])
    fs.cpSync(path.join(__dirname, f), path.join(d, f), { recursive: true });
  // the originals of the examples, without their images
  fs.mkdirSync(path.join(d, 'example'));
  for (const { id } of Arc23.EXAMPLES) fs.cpSync(path.join(__dirname, `example/${id}.arc`), path.join(d, `example/${id}.arc`));
  change(edit, d);
  return d;
};

test('changing the icon, the role and the shape of a type of a cloud changes no other type', () => {
  // what each type is, and its images in Sketch and in C4
  const catalog = core =>
    Object.fromEntries(
      Object.keys(core.KINDS).map(k => {
        const M = core.parse(`a = ${k} "A"`);
        return [k, [core.KIND_ROLES[k], core.ICONS[k], core.shapeOf(k), core.renderSvg(M, ''), core.renderSvg(M, '', 'auto', 'c4')]];
      }),
    );
  const before = catalog(Arc23);
  // in each cloud, two types that are like the ones of the others
  for (const [cloud, kinds] of Object.entries({ gcp: ['cloudrun', 'pubsub'], aws: ['fargate', 'sqs'], azure: ['containerapps', 'servicebus'] }))
    for (const kind of kinds) {
      const d = copyOfTool(edit =>
          edit(`src/clouds/${cloud}.js`, t =>
            t.replace(
              new RegExp(`(\\b${kind}: \\{ name: '[^']+'), role: '\\w+', icon: '[\\w-]+', shape: '\\w+'`),
              "$1, role: 'people', icon: 'clock', shape: 'folder'",
            ),
          ),
        ),
        after = catalog(require(path.join(d, 'src/index.js')));
      assert.deepEqual(after[kind].slice(0, 3), ['people', Arc23.DRAWINGS.clock, 'folder']);
      assert.deepEqual(
        Object.keys(before).filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k])),
        [kind],
      );
    }
});

// a cloud that does not exist, as whoever adds one would write it
const NIMBUS = `(Arc23 => {
  (Arc23.CLOUD_LIST ??= []).push({
    id: 'nimbus',
    name: 'Nimbus',
    fullName: 'Nimbus Cloud',
    manualName: 'Nimbus Cloud',
    place: 4,
    toolbar: ['nimbusrun', 'nimbusdb'],
    kinds: {
      nimbusrun: { name: 'Nimbus Run', role: 'compute', icon: 'gear', shape: 'service', like: 'cloudrun' },
      nimbusdb: { name: 'Nimbus DB', role: 'data', icon: 'cylinder', shape: 'database', fullName: 'Nimbus Database', like: 'database' },
    },
    aliases: { nimbusdatabase: 'nimbusdb' },
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
`;

test('a new cloud needs only its file and its line in the page and in the list of Node', () => {
  const d = copyOfTool((edit, folder) => {
      fs.writeFileSync(path.join(folder, 'src/clouds/nimbus.js'), NIMBUS);
      edit('editor.html', t => t.replace(/( *<script src="src\/clouds\/)azure(\.js"><\/script>\r?\n)/, '$&$1nimbus$2'));
      edit('src/index.js', t => t.replace("'clouds/azure',", "$& 'clouds/nimbus',"));
    }),
    file = path.join(d, 'm.arc'),
    run = (...a) => spawnSync('node', [path.join(d, 'cli.js'), file, ...a], { encoding: 'utf8' });
  assert.match(fs.readFileSync(path.join(d, 'editor.html'), 'utf8'), /clouds\/nimbus\.js/);
  fs.writeFileSync(file, 'a = nimbusrun "A"\nb = nimbus-database "B" "" "Nimbus Database"\nc = sqs "C"\na -> b\na --> c');
  // the language and the command line
  const { status, stdout, stderr } = run('--json');
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  for (const text of ['nimbusrun', 'nimbusdb', 'Nimbus Run', 'Nimbus DB']) assert.ok(stdout.includes(`"${text}"`), text);
  for (const [style, texts] of [
    ['sketch', ['Nimbus Run', 'Nimbus DB', 'Compute', 'Data']],
    ['c4', ['Nimbus Run', 'Nimbus DB']],
  ]) {
    const out = path.join(d, style),
      r = run(out, '--style', style);
    assert.equal(r.status, 0, r.stderr);
    const svg = fs.readFileSync(path.join(out, 'overview.svg'), 'utf8');
    for (const text of texts) assert.ok(svg.includes(text), `${style}: ${text}`);
  }
  // the manuals
  assert.equal(spawnSync('node', ['manual.js'], { cwd: d }).status, 0);
  assert.match(fs.readFileSync(path.join(d, 'LANGUAGE.md'), 'utf8'), /### Nimbus Cloud\n[\s\S]*\| `nimbusrun` \| Nimbus Run \| Compute \|/);
  assert.match(fs.readFileSync(path.join(d, 'LANGUAGE-AI.md'), 'utf8'), /^- cloudrun, fargate, containerapps, nimbusrun: /m);
  // the other clouds stay as they were, and Change cloud, which has no place for this one, leaves its boxes alone
  const core = require(path.join(d, 'src/index.js'));
  for (const { id } of Arc23.CLOUD_LIST) assert.deepEqual(core.CLOUD_LIST.find(c => c.id === id), Arc23.CLOUD_LIST.find(c => c.id === id));
  assert.deepEqual(core.warnings, []);
  assert.deepEqual(core.CHANGE_CLOUDS.map(c => c.id), CLOUDS);
  assert.deepEqual(convert('nimbusrun', 'aws', core).changed, []);
  assert.equal(convert('pubsub', 'aws', core).changed[0].to, 'sqs');
});

// the style that does not exist, which the browser tests share
const BLUEPRINT = read('style.fixture.js');

// a copy of the tool with that style: its file, and its line in the page and in the list of Node
const toolWithBlueprint = () =>
  copyOfTool((edit, folder) => {
    fs.mkdirSync(path.join(folder, 'src/notations/blueprint'));
    fs.writeFileSync(path.join(folder, 'src/notations/blueprint/style.js'), BLUEPRINT);
    edit('editor.html', t => t.replace(/( *<script src="src\/notations\/)sketch(\/style\.js"><\/script>\r?\n)/, '$&$1blueprint$2'));
    edit('src/index.js', t => t.replace("'notations/sketch/style',", "$& 'notations/blueprint/style',"));
  });

test('a new style needs only its file and its line in the page and in the list of Node', () => {
  const d = toolWithBlueprint(),
    file = path.join(d, 'm.arc'),
    run = (...a) => spawnSync('node', [path.join(d, 'cli.js'), ...a], { encoding: 'utf8' }),
    images = (style, folder, ...more) => {
      const r = run(file, folder, '--style', style, ...more);
      assert.equal(r.status, 0, r.stderr);
      return Object.fromEntries(fs.readdirSync(folder).map(f => [f, fs.readFileSync(path.join(folder, f), 'utf8')]));
    };
  assert.match(fs.readFileSync(path.join(d, 'editor.html'), 'utf8'), /notations\/blueprint\/style\.js/);
  fs.writeFileSync(file, 'u = person "User"\ns = system "Shop" {\n  a = service "API" "Sells"\n  b = database "Data"\n  a -> b "Reads" "SQL"\n}\nu --> s.a "Buys"');
  // the command line: the list of styles, in the place its file says, and its themes
  assert.match(run().stderr, /\[--style sketch\|blueprint\|c4\|c4-classic\] \[--theme light\|dark\]/);
  assert.match(run(file, path.join(d, 'x'), '--style', 'blueprint', '--theme', 'pink').stderr, /^blueprint does not have the theme "pink"\. Use light or dark\./);
  // the drawing, with its legend, font, frame and colors
  const light = images('blueprint', path.join(d, 'light')),
    dark = images('blueprint', path.join(d, 'dark'), '--theme', 'dark');
  assert.deepEqual(Object.keys(light), ['overview.svg', 's.svg']);
  for (const text of ['font-family="monospace"', '<title>Plan of s</title>', '>Shop</text>', '>API</text>', '>Reads</text>', '>[SQL]</text>', '>Plan service</text>', '>Plan other</text>', '#fdfdf5'])
    assert.ok(light['s.svg'].includes(text), text);
  assert.doesNotMatch(light['s.svg'], /\[async\]|@font-face|undefined|NaN/);
  assert.ok(dark['s.svg'].includes('#101820') && !dark['s.svg'].includes('#fdfdf5'));
  // the other styles stay as they were
  for (const style of Arc23.STYLES) {
    const model = Arc23.parse(fs.readFileSync(file, 'utf8')),
      found = images(style, path.join(d, style));
    assert.equal(found['overview.svg'], Arc23.renderSvg(model, '', 'auto', style), style);
    assert.equal(found['s.svg'], Arc23.renderSvg(model, 's', 'auto', style), style);
  }
  const core = require(path.join(d, 'src/index.js'));
  assert.deepEqual([core.warnings, core.DEFAULT_STYLE, core.styleOf('blueprint').id], [[], 'sketch', 'blueprint']);
});

// The words of the names of the styles in a file, from its code. What only points to the file of a style is left out, as is
// what is not code: comments, colors, the paths of the icons, the font and the description of the page for search engines.
// A name made in parts while running, such as 'sk' + 'etch', is not seen
const styleWords = (file, text) => {
  const strings = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/.source,
    // a string goes first, and stays: what looks like a comment inside it is not one
    comments = new RegExp(`${strings}|/\\*[\\s\\S]*?\\*/|(?<=^|\\s)//.*$`, 'gm'),
    words = new RegExp(`.{0,30}(?:${[...new Set(Arc23.STYLES.flatMap(s => s.split('-')))].join('|')}|esbo[cç]o|clássico).{0,20}`, 'gi'),
    code = text
      .replace(file.endsWith('.html') ? /<!--[\s\S]*?-->|<meta\s+name="claude:search"[^>]*>/g : comments, m => (/^['"]/.test(m) ? m : ''))
      .replace(/<script src="src\/(?:notations|exports\/\w+)\/[\w/-]+\.js"><\/script>/g, '')
      .replace(file === 'src/index.js' ? /^ *'notations\/[\w/-]+',$/gm : /$^/, '')
      .replace(/#[0-9a-f]{3,8}\b|\bd="[^"$]*"|[A-Za-z0-9+/=]{100,}/gi, '');
  return [...code.matchAll(words)].map(m => `${file}: ${m[0].trim()}`);
};

test('outside its folder, its translations and colors.js, no file names a style', () => {
  const own = /^(?:notations\/|exports\/\w+\/)/,
    files = ['editor.html', 'cli.js', 'manual.js', 'clouds.js', 'src/editor/editor.css', ...filesIn().filter(f => !own.test(f)).map(f => 'src/' + f)];
  assert.ok(files.length > 60, 'every file was read');
  assert.deepEqual(files.flatMap(f => styleWords(f, read(f))), []);
  // each translation has the name of its style, and a copy without the one of a style uses its generic one
  for (const folder of ['exports/drawio', 'exports/excalidraw'])
    assert.deepEqual(filesIn(folder).map(f => path.basename(f, '.js')).sort(), [...Arc23.STYLES].sort());
  // and the reader sees a name wherever the code may have one
  for (const [file, text] of [
    ['src/editor/x.js', "if (state.style === 'sketch') draw();"],
    ['src/layout/x.js', 'const curvedC4 = 1; // no'],
    ['src/exports/x.js', "f(scene.style.id !== 'c4-classic');"],
    ['src/editor/editor.css', '#canvas.c4 #drawing { color: red }'],
    ['editor.html', '<button data-style="sketch">'],
    ['src/locales/x.js', "'style.a': 'Esboço',"],
    ['cli.js', '`[--style sketch|other]`'],
    ['src/editor/x.js', "const u = 'a // b', s = 'sketch';"],
    ['src/editor/x.js', "`<path d=\"${style === 'sketch' ? a : b}\"/>`"],
  ])
    assert.equal(styleWords(file, text).length, 1, text);
});

test('managedkafka, nosql and warehouse: technology, role, icon and shape', () => {
  assert.equal(boxOf('managedkafka').tech, 'Managed Kafka');
  assert.equal(boxOf('managedkafka', 'Managed Kafka').tech, 'Managed Kafka');
  assert.equal(boxOf('managedkafka', 'Managed Service for Apache Kafka').tech, 'Managed Kafka');
  assert.equal(Arc23.KIND_ROLES.managedkafka, Arc23.KIND_ROLES.streaming);
  assert.equal(Arc23.ICONS.managedkafka, Arc23.ICONS.streaming);
  assert.equal(Arc23.shapeOf('managedkafka'), Arc23.shapeOf('streaming'));
  for (const kind of ['nosql', 'warehouse']) {
    assert.equal(boxOf(kind).tech, '');
    assert.equal(Arc23.KIND_ROLES[kind], 'data');
    assert.equal(Arc23.shapeOf(kind), 'database');
    assert.equal(Object.values(Arc23.ICONS).filter(i => i === Arc23.ICONS[kind]).length, 1);
  }
  assert.notDeepEqual(Arc23.ICONS.nosql, Arc23.ICONS.warehouse);
});

test('a type with the name of something every object has is unknown, with its line', () => {
  for (const type of ['constructor', 'Constructor', 'con_structor'])
    assert.throws(
      () => Arc23.parse(`a = service "A"\nb = ${type} "B"`),
      { line: 2, key: 'error.unknownType', values: { type } },
      type,
    );
});

test('a connection to the whole system shows in the image, with the arrow outside the frame', () => {
  const b =
      's = system "S" {\n  a = web "A"\n}\nx = ai "Model X"\nu = person "U"\ns -> x "Asks"\nu -> s.a "Uses"\nu -> s "Knows"',
    M = Arc23.parse(b);
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(M, 's', 1200, 750, direction, style),
        [x0, y0, x1, y1] = S.frame;
      assert.deepEqual(S.nodes.map(n => n.id).sort(), ['s.a', 'u', 'x']);
      assert.deepEqual(S.edges.map(e => `${e.a}>${e.b}`).sort(), ['s>x', 'u>s', 'u>s.a']);
      for (const e of S.edges.filter(e => e.a === 's' || e.b === 's'))
        assert.ok(
          e.pts.every(([x, y]) => x < x0 || x > x1 || y < y0 || y > y1),
          `${e.a} > ${e.b} outside the frame`,
        );
      const v = Arc23.renderSvg(M, 's', direction, style);
      assert.ok(v.includes('Model X') && v.includes('Asks') && v.includes('Knows'));
    }
  assert.deepEqual(
    Arc23.compose(M, 's').wholeOnly.map(p => [p.id, p.rels.length]),
    [['x', 1]],
  );
  assert.equal(Arc23.compose(M, '').wholeOnly.length, 0);
  assert.equal(Arc23.compose(Arc23.parse('s = system "S" {\n  a = web "A"\n  a -> s\n}'), 's').lost, 1);
});

test('copy and paste: names, references and what is left out', () => {
  const s =
    's = system "S" {\n  a = service "A" {\n    x = component "X"\n    y = component "Y"\n    x -> y\n    y -> b "leaves"\n    y below x\n  }\n  b = database "B"\n  a.y -> b "Reads"\n}\nu = person "U"\nu -> s.a.x "Uses"\n';
  assert.equal(
    Arc23.copyBoxes(s, ['s.a']),
    'a = service "A" {\n  x = component "X"\n  y = component "Y"\n  x -> y\n  y below x\n}\n',
  );
  assert.equal(Arc23.copyBoxes(s, ['s.b', 's.a']).trim().split('\n').pop(), 'a.y -> b "Reads"');
  // The connection from the top keeps reaching the same nested box by its path.
  const r = Arc23.pasteBoxes(s, Arc23.copyBoxes(s, ['s.a']), 's'),
    M = Arc23.parse(r.src);
  assert.deepEqual(r.ids, ['s.a2']);
  assert.ok(M.nodes.has('s.a2.x'));
  assert.ok(M.rels.some(q => q.a === 'u' && q.b === 's.a.x'));
  assert.equal(M.hints.length, 2);
  // at the top, a name equal to that of an inner box would be mistaken for it
  const q = 's = system "S" {\n  m = web "M"\n  k = web "K"\n}\n',
    N = Arc23.parse(Arc23.pasteBoxes(q, 'j = web "J"\nm = external "Outside"\nj -> m\n', 's.k').src);
  assert.ok(N.rels.some(z => z.a === 's.k.j' && N.nodes.get(z.b).title === 'Outside'));
  assert.equal(Arc23.pasteBoxes('', 'a = web "A"\n', '').src, 'a = web "A"\n');
  assert.throws(
    () => Arc23.pasteBoxes(s, '// nothing', 's'),
    e => /no boxes/.test(e.m),
  );
});

test('a whole model copied and pasted into another one stays complete', () => {
  const t = fs.readFileSync(EXAMPLE, 'utf8'),
    M = Arc23.parse(t),
    tops = [...M.nodes.keys()].filter(i => !i.includes('.')),
    r = Arc23.pasteBoxes(t, Arc23.copyBoxes(t, tops), 'ecommerce'),
    N = Arc23.parse(r.src);
  assert.equal(N.nodes.size, 2 * M.nodes.size);
  assert.equal(N.rels.length, 2 * M.rels.length);
});

test('light theme of Sketch, the default: only the colors change, and every text is readable', () => {
  const M = Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8')),
    luminance = h =>
      [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0),
    withoutColors = s => s.replace(/#[0-9a-f]{6}/g, '#');
  for (const level of Arc23.levelsOf(M)) {
    const c = Arc23.renderSvg(M, level, 'auto', 'sketch', 'light');
    const dark = Arc23.renderSvg(M, level, 'auto', 'sketch', 'dark');
    assert.notEqual(dark, c);
    assert.equal(withoutColors(c), withoutColors(dark));
    assert.equal(Arc23.renderSvg(M, level, 'auto', 'sketch'), c);
    assert.doesNotMatch(c, /#121212|#17171a/);
    for (const m of c.matchAll(/<text[^>]*fill="(#[0-9a-f]{6})"/g))
      assert.ok(1.05 / (luminance(m[1]) + 0.05) >= 4.5, m[1]);
  }
  for (const e of Arc23.STYLES) assert.deepEqual(Arc23.themesOf(e), ['light', 'dark']);
  assert.deepEqual(Arc23.STYLES, ['sketch', 'c4', 'c4-classic']);
});

test('a box with no connection takes a free spot and does not move the others', () => {
  const isInside = (n, f) =>
    n.x >= f[0] && n.y >= f[1] && n.x + Arc23.BOX_WIDTH <= f[2] && n.y + Arc23.BOX_HEIGHT <= f[3];
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical'])
      for (const level of ['ecommerce', 'ecommerce.orders'])
        for (const atEnd of [true, false]) {
          const s = fs.readFileSync(EXAMPLE, 'utf8'),
            M = Arc23.parse(s),
            A = Arc23.compose(M, level, 880, 780, direction, style),
            L = s.split('\n'),
            n = M.nodes.get(level);
          L.splice(atEnd ? n.endIndex : n.lineIndex + 1, 0, '  extra = web "Extra"');
          const B = Arc23.compose(Arc23.parse(L.join('\n')), level, 880, 780, direction, style),
            x = B.nodes.find(q => q.id === level + '.extra');
          for (const q of A.nodes) {
            const r = B.nodes.find(z => z.id === q.id);
            assert.ok(Math.abs(r.x - q.x) < 1 && Math.abs(r.y - q.y) < 1, q.id);
          }
          assert.ok(isInside(x, B.frame));
          assert.ok(
            !B.nodes.some(
              q => q !== x && Math.abs(q.x - x.x) < Arc23.BOX_WIDTH + 30 && Math.abs(q.y - x.y) < Arc23.BOX_HEIGHT + 30,
            ),
          );
          assert.ok(
            !B.edges.some(e =>
              e.pts.some(([u, v]) => u > x.x && u < x.x + Arc23.BOX_WIDTH && v > x.y && v < x.y + Arc23.BOX_HEIGHT),
            ),
            'no arrow goes over it',
          );
          if (level === 'ecommerce') assert.deepEqual(B.frame, A.frame, 'the frame does not grow when there is room');
        }
  // many loose boxes make a block, not a line
  const S = Arc23.compose(
      Arc23.parse(
        's = system "S" {\n' + Array.from({ length: 9 }, (_, i) => `  c${i} = web "C${i}"`).join('\n') + '\n}',
      ),
      's',
    ),
    w = S.frame[2] - S.frame[0],
    h = S.frame[3] - S.frame[1];
  assert.ok(w / h < 3 && h / w < 3, `${w} x ${h}`);
});

test('in C4, the arrow between a person and another box in the same row is straight', () => {
  for (const style of ['c4', 'c4-classic'])
    for (const k of ['system', 'web', 'database', 'queue', 'storage', 'mobile', 'files', 'service'])
      for (const [a, b] of [
        ['u', 'x'],
        ['x', 'u'],
      ])
        for (const hint of ['', 'x right-of u\n']) {
          const S = Arc23.compose(
              Arc23.parse(`u = person "U"\nx = ${k} "X"\n${a} -> ${b} "Uses"\n${hint}`),
              '',
              1200,
              750,
              'horizontal',
              style,
            ),
            p = S.edges[0].pts;
          assert.ok(
            Math.abs(p[0][1] - p[p.length - 1][1]) < 0.6,
            `${style} ${k} ${hint}: ${p[0][1]} ${p[p.length - 1][1]}`,
          );
        }
});

test('changing owner in random models: the same boxes and connections, there and back', () => {
  let s = 1,
    n = 0;
  const R = k => {
      s = (s * 48271) % 2147483647;
      return s % k;
    },
    parentOf = i => (i.includes('.') ? i.slice(0, i.lastIndexOf('.')) : '');
  for (let t = 0; t < 400; t++) {
    const ids = [],
      L = [],
      generate = (p, d, r) => {
        const u = [];
        for (const c of 'abcde')
          if (R(3)) {
            const i = (p ? p + '.' : '') + c,
              k = !d && !R(4) ? 'person' : ['service', 'database', 'system'][R(3)];
            ids.push(i);
            u.push(c);
            if (k !== 'person' && d < 2 && R(2)) {
              L.push(`${r}${c} = ${k} "T${i}" { // x`);
              generate(i, d + 1, r + '  ');
              L.push(r + '}');
            } else L.push(`${r}${c} = ${k} "T${i}"`);
          }
        if (p && u.length > 1 && R(2)) L.push(`${r}${u[0]} below ${u[1]}`, `${r}${u[1]} --> ${u[0]} "l"`);
      };
    generate('', 0, '');
    for (let i = 0; i < 6 && ids.length > 1; i++) {
      const a = ids[R(ids.length)],
        b = ids[R(ids.length)];
      if (a !== b) L.push(`${a} -> ${b} "r${i}"`);
    }
    const src = L.join('\n'),
      M = Arc23.parse(src),
      allowed = [''].concat(ids.filter(i => M.nodes.get(i).kind !== 'person')),
      x = ids[R(ids.length)];
    if (!x || M.nodes.get(x).kind === 'person') continue;
    const targets = allowed.filter(i => i !== x && !i.startsWith(x + '.')),
      q = Arc23.moveBox(src, x, targets[R(targets.length)]),
      N = Arc23.parse(q.src);
    const links = K => K.rels.map(r => [K.nodes.get(r.a).title, K.nodes.get(r.b).title, r.label, r.dash] + '').sort();
    assert.deepEqual(links(N), links(M));
    assert.deepEqual(
      [...N.nodes.values()].map(c => c.title + c.kind).sort(),
      [...M.nodes.values()].map(c => c.title + c.kind).sort(),
    );
    assert.deepEqual(links(Arc23.parse(Arc23.moveBox(q.src, q.id, parentOf(x)).src)), links(M));
    n++;
  }
  assert.ok(n > 200);
});

test('a very long arrow text does not touch boxes or leave the image', () => {
  const M = Arc23.parse(
    'a = web "A"\nb = web "B"\na -> b "Forwards each payment, already validated and with the exchange rate worked out, to the" "gRPC with mTLS, port 8443, 2 seconds at most"',
  );
  for (const e of Arc23.STYLES) {
    const S = Arc23.compose(M, '', 1200, 750, 'vertical', e),
      q = S.edges[0],
      h = q.text.length * 8,
      [a, b] = S.nodes;
    assert.ok(q.labelAt[1] - h > a.y + Arc23.BOX_HEIGHT && q.labelAt[1] + h < b.y);
  }
});

// an outer box beside another outer box does not push the inner ones out of the frame
test('inner boxes stay inside the frame and outer boxes stay outside, wherever the hints put them', () => {
  let seed = 5;
  const random = n => (seed = (seed * 48271) % 2147483647) % n,
    text = read('example/ecommerce.arc').replace(
      /(topic = pubsub "[^"]*" "[^"]*")/,
      '$1 {\n    part = component "Part"\n  }',
    ),
    model = Arc23.parse(text);
  let count = 0;
  for (let i = 0; i < 1200; i++) {
    const level = ['ecommerce', 'ecommerce.orders', 'ecommerce.topic'][random(3)],
      nodes = Arc23.compose(model, level).nodes,
      hints = [],
      used = new Set();
    for (let q = 0; q < 1 + random(3); q++) {
      const wantsOuter = random(3) > 0,
        list = nodes.filter(n => !n.ext === !wantsOuter),
        [a, b] = [list[random(list.length)], list[random(list.length)]];
      if (!a || a === b || used.has(a.id)) continue;
      used.add(a.id);
      const side = ['below', 'above', 'right-of', 'left-of'][random(4)];
      hints.push(`${model.shortName(a.id, level)} ${side} ${model.shortName(b.id, level)}`);
    }
    const lines = text.split('\n');
    lines.splice(model.nodes.get(level).endIndex, 0, `direction ${['horizontal', 'vertical'][random(2)]}`, ...hints);
    let hinted;
    try {
      hinted = Arc23.parse(lines.join('\n'));
    } catch {
      continue; // hints that contradict each other
    }
    for (const style of ['sketch', 'c4']) {
      const scene = Arc23.compose(hinted, level, 900, 600, 'auto', style),
        [x0, y0, x1, y1] = scene.frame,
        { BOX_WIDTH: w, BOX_HEIGHT: h } = Arc23;
      for (const n of scene.nodes) {
        const inside = n.x >= x0 && n.y >= y0 && n.x + w <= x1 && n.y + h <= y1,
          apart = n.x + w <= x0 || n.x >= x1 || n.y + h <= y0 || n.y >= y1;
        assert.ok(n.ext ? apart : inside, `${style} ${level}, ${hints.join(' | ')}: ${n.id}`);
      }
      scene.nodes.forEach((a, k) =>
        scene.nodes
          .slice(0, k)
          .forEach(b =>
            assert.ok(
              Math.abs(a.x - b.x) >= w || Math.abs(a.y - b.y) >= h,
              `${style} ${level}, ${hints.join(' | ')}: ${a.id} over ${b.id}`,
            ),
          ),
      );
      count++;
    }
  }
  assert.ok(count > 800);
});

test('the image says in words what it shows', () => {
  const M = Arc23.parse(
      'u = person "User"\ns = system "Shop" {\n a = web "Site <1>"\n b = service "API" {\n  x = component "X"\n  y = component "Y"\n }\n q = queue "Events"\n a -> b.x "Places orders using the" "JSON/HTTPS"\n a -> b.y "SQL goes to the"\n b --> q "Publishes" \n q -> a\n}\nu -> s.a "Shops on the"',
    ),
    text = level => {
      const svg = Arc23.renderSvg(M, level);
      const [, d] = svg.match(/<desc>([\s\S]*?)<\/desc>/);
      assert.equal(svg.match(/aria-description="([^"]*)"/)[1], d);
      return d.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
    };
  assert.equal(text(''), 'Shows: User, Shop. User shops on the Shop.');
  assert.equal(
    text('s'),
    'Shop contains: Site <1>, API, Events. Site <1> places orders using the API (JSON/HTTPS). Site <1> SQL goes to the API. API publishes Events (asynchronous). Events connects to Site <1>. User shops on the Site <1>.',
  );
});

test('colors that show side by side can be told apart, also with color blindness, and are readable', () => {
  // what each kind of color blindness sees: Machado, Oliveira and Fernandes, 2009, at full strength
  const SEEN = {
      common: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      protanopia: [
        [0.152286, 1.052583, -0.204868],
        [0.114503, 0.786281, 0.099216],
        [-0.003882, -0.048116, 1.051998],
      ],
      deuteranopia: [
        [0.367322, 0.860646, -0.227968],
        [0.280085, 0.672501, 0.047413],
        [-0.01182, 0.04294, 0.968881],
      ],
      tritanopia: [
        [1.255528, -0.076749, -0.178779],
        [-0.078411, 0.930809, 0.147602],
        [0.004733, 0.691367, 0.3039],
      ],
    },
    linear = h =>
      [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
    // OKLab, where the distance follows what the eye sees
    lab = ([r, g, b]) => {
      const [l, m, s] = [
        [0.4122214708, 0.5363325363, 0.0514459929],
        [0.2119034982, 0.6806995451, 0.1073969566],
        [0.0883024619, 0.2817188376, 0.6299787005],
      ].map(([x, y, z]) => Math.cbrt(x * r + y * g + z * b));
      return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
      ];
    },
    seen = (h, matrix) =>
      lab(
        matrix.map(row =>
          Math.max(
            0,
            Math.min(
              1,
              row.reduce((t, v, i) => t + v * linear(h)[i], 0),
            ),
          ),
        ),
      ),
    contrast = (a, b) => {
      const [x, y] = [a, b].map(h => linear(h).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0.05));
      return Math.max(x, y) / Math.min(x, y);
    },
    groups = [
      Object.values(Arc23.ROLE_COLORS),
      [Arc23.C4_PERSON_COLORS, Arc23.C4_SYSTEM_COLORS, ...Arc23.C4_EXTERNAL_COLORS],
    ];
  for (const group of groups)
    for (const [tone, background] of [
      [0, '#17171a'],
      [1, '#ffffff'],
      [2, '#ffffff'],
    ]) {
      const colors = group.map(c => c[tone]);
      for (const c of colors) assert.ok(contrast(c, background) >= 4.5, `${c} on ${background}`);
      colors.forEach((a, i) =>
        colors.slice(0, i).forEach(b => {
          for (const [kind, matrix] of Object.entries(SEEN)) {
            const [p, q] = [seen(a, matrix), seen(b, matrix)],
              distance = 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
            assert.ok(distance >= 7, `${a} and ${b}, ${kind}: ${distance.toFixed(1)}`);
          }
        }),
      );
    }
});

// in the vertical direction, no arrow goes over the title of the frame
test('no arrow goes over the title of the frame, which stays inside it', () => {
  let count = 0;
  const check = (model, level, style, direction, width) => {
    const S = Arc23.compose(model, level, width, 750, direction, style),
      n = model.nodes.get(level),
      [x0, y0, x1, y1] = S.frame,
      w = n.title.length * (style === 'sketch' ? 11 : 10),
      at =
        style === 'sketch'
          ? [S.titleAt - w / 2, y0 + 22, S.titleAt + w / 2, y0 + 44]
          : [S.titleAt, y1 - 46, S.titleAt + w, y1 - 10],
      name = `${level} ${style} ${direction}`;
    for (const e of S.edges) assert.ok(!Arc23.crossesRect(e.pts, at), `${name}: ${e.a} > ${e.b}`);
    assert.ok(at[0] >= x0 + 8 && at[2] <= x1 - 8, `${name}: title out of the frame`);
    for (const q of S.nodes)
      if (q.ext)
        assert.ok(
          q.x >= x1 || q.x + Arc23.BOX_WIDTH <= x0 || q.y >= y1 || q.y + Arc23.BOX_HEIGHT <= y0,
          `${name}: ${q.id} in the frame`,
        );
    count++;
  };
  for (const name of ['ecommerce', 'digital-bank', 'always-on-agent']) {
    const M = Arc23.parse(read(`example/${name}.arc`));
    for (const level of Arc23.levelsOf(M).filter(Boolean))
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical']) check(M, level, style, direction, 1200);
  }
  // a frame with a single column: it grows to the side to fit the title beside the arrow
  const narrow = Arc23.parse(
    'u = person "U"\ns = system "A very long name of a system" {\n a = web "A"\n b = web "B"\n a -> b\n}\ne = external "E"\nu -> s.a\ns.b -> e',
  );
  for (const style of ['sketch', 'c4']) check(narrow, 's', style, 'vertical', 1200);
  assert.ok(count > 25);
  // with no arrow in the way, the title stays in its usual place
  const S = Arc23.compose(Arc23.parse(read('example/ecommerce.arc')), 'ecommerce', 1200, 750, 'horizontal');
  assert.equal(S.titleAt, (S.frame[0] + S.frame[2]) / 2);
});

test('a level with nothing inside has a frame, and who connects to it stays outside', () => {
  const M = Arc23.parse(
    'u = person "U"\ns = system "S"\ne = external "E"\nu -> s "Uses"\ns -> e "Calls"\nz = system "Alone"',
  );
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(M, 's', 1200, 750, direction, style),
        [x0, y0, x1, y1] = S.frame;
      assert.deepEqual(S.nodes.map(n => n.id).sort(), ['e', 'u']);
      assert.equal(S.edges.length, 2);
      assert.ok(x1 - x0 >= Arc23.BOX_WIDTH && y1 - y0 >= Arc23.BOX_HEIGHT);
      for (const n of S.nodes)
        assert.ok(n.x >= x1 || n.x + Arc23.BOX_WIDTH <= x0 || n.y >= y1 || n.y + Arc23.BOX_HEIGHT <= y0);
      assert.ok(Arc23.compose(M, 'z', 1200, 750, direction, style).frame.every(Number.isFinite));
    }
  assert.deepEqual(Arc23.levelsOf(M), [''], 'and it does not become an image');
});

// the arrows between two boxes in the same row or column, with nothing in the way. The point where an arrow enters a
// person is a little lower, and the person is drawn higher by as much
const alignedArrows = S => {
  const middle = n => [n.x + Arc23.BOX_WIDTH / 2, n.y + Arc23.BOX_HEIGHT / 2 + (n.kind === 'person' ? 5 : 0)],
    byId = new Map(S.nodes.map(n => [n.id, n]));
  return S.edges.flatMap(e => {
    if (e.whole) return [];
    const [a, b] = [middle(byId.get(e.a)), middle(byId.get(e.b))],
      k = [0, 1].find(k => Math.abs(a[k] - b[k]) < 1),
      between = n =>
        n.id !== e.a &&
        n.id !== e.b &&
        Math.abs(middle(n)[k] - a[k]) < (k ? Arc23.BOX_HEIGHT : Arc23.BOX_WIDTH) &&
        (middle(n)[1 - k] - a[1 - k]) * (middle(n)[1 - k] - b[1 - k]) < 0;
    if (k === undefined || S.nodes.some(between)) return [];
    const at = e.pts.map(p => p[k] - a[k]);
    return [{ e, straight: Math.max(...at) - Math.min(...at) < 1, offset: at[0] }];
  });
};

test('the bank example shows the outbox as in the pattern: saved with the entries, and read by the relay', () => {
  const M = Arc23.parse(read('example/digital-bank.arc')),
    of = id => M.rels.filter(r => r.a === id || r.b === id).map(r => [r.a, r.b, r.label, r.tech, r.dash]),
    [relay, repository, db] = ['bank.accounts.outbox', 'bank.accounts.entries', 'bank.accountsDb'];
  assert.equal(M.nodes.get(relay).title, 'Outbox Relay');
  assert.deepEqual(of(relay), [
    [relay, db, 'Reads pending messages from the', of(repository).find(r => r[1] === db)[3], false],
    [relay, 'bank.events', 'Publishes to', 'Kafka, port 9092', true],
  ]);
});

test('in C4, the arrow between two aligned boxes is straight and in the middle, whatever else shares the side', () => {
  const found = new Set();
  for (const name of ['ecommerce', 'digital-bank']) {
    const text = read(`example/${name}.arc`),
      plain = text.replace(/^ *([\w.]+ (left-of|right-of|above|below) .*|direction .*)\n/gm, '');
    for (const src of [text, plain])
      for (const style of ['c4', 'c4-classic'])
        for (const direction of ['horizontal', 'vertical']) {
          const M = Arc23.parse(src);
          for (const level of Arc23.levelsOf(M))
            for (const { e, straight, offset } of alignedArrows(Arc23.compose(M, level, 1200, 750, direction, style))) {
              assert.ok(straight && Math.abs(offset) < 1, `${name} ${style} ${direction} ${level}: ${e.a} -> ${e.b}`);
              if (src === text) found.add(`${e.a} -> ${e.b}`);
            }
        }
  }
  for (const arrow of [
    'bank.backoffice -> bank.gateway',
    'bank.gateway -> bank.accounts',
    'ecommerce.storefront -> ecommerce.gateway',
    'ecommerce.orders -> payment',
  ])
    assert.ok(found.has(arrow), arrow);
});

test('in C4, the arrows between the same two aligned boxes are straight and parallel', () => {
  const boxes = 'a = KIND "A"\nb = service "B"\nc = service "C"\nd = service "D"\n',
    arrows = 'a -> b "Asks"\na --> b "Tells"\nb -> a "Answers"\n';
  for (const kind of ['web', 'person'])
    for (const others of ['', 'a -> c "Uses"\n', 'a -> c "Uses"\na -> d "Uses"\nd -> b "Uses"\n'])
      for (const hints of ['b right-of a\nc below b\nd above b\n', 'b below a\nc right-of b\nd left-of b\n']) {
        const M = Arc23.parse(boxes.replace('KIND', kind) + arrows + others + hints),
          found = alignedArrows(Arc23.compose(M, '', 1200, 750, 'horizontal', 'c4')).filter(
            q => q.e.a + q.e.b === 'ab' || q.e.a + q.e.b === 'ba',
          );
        assert.equal(found.length, 3);
        assert.ok(found.every(q => q.straight), kind + others + hints);
        const at = found.map(q => q.offset).sort((p, q) => p - q);
        assert.ok(at[1] - at[0] > 10 && Math.abs(at[2] - at[1] - (at[1] - at[0])) < 1, 'the same distance apart');
      }
});

// the core of a copy of the tool with other options in colors.js
const coreWith = options => {
  const d = newFolder();
  fs.cpSync(path.join(__dirname, 'src'), path.join(d, 'src'), { recursive: true });
  fs.writeFileSync(path.join(d, 'colors.js'), `module.exports = { ${options} }`);
  return require(path.join(d, 'src/index.js'));
};

// a system with loose boxes, outer boxes and hints, or not
const crowd = ({ loose = 0, outer = false, hints = false }) =>
  's = system "S" {\n' +
  Array.from({ length: 9 + loose }, (_, i) => `  b${i} = ${['service', 'web', 'database'][i % 3]} "Box ${i}"\n`).join(
    '',
  ) +
  Array.from({ length: 8 }, (_, i) => `  b${i >> 1} -> b${i + 1} "Sends data to the" "HTTP"\n`).join('') +
  '  b7 -> b2 "Reads from the"\n' +
  (hints ? '  b3 below b0\n  b5 right-of b3\n  b8 left-of b1\n' : '') +
  '}\n' +
  (outer
    ? 'p = person "Customer"\ne = external "Bank"\np -> s.b0 "Uses"\ns.b4 -> e "Charges"\ne -> s "Calls back"\n'
    : '');
const CROWDS = [0, 3].flatMap(loose =>
  [false, true].flatMap(outer => [false, true].map(hints => ({ loose, outer, hints }))),
);

test('composing only the boxes puts them exactly where the complete drawing does', () => {
  for (const options of CROWDS)
    for (const style of Arc23.STYLES)
      for (const direction of ['auto', 'horizontal', 'vertical']) {
        const model = Arc23.parse(crowd(options)),
          place = scene => scene.nodes.map(n => [n.id, n.x, n.y]),
          args = [model, 's', 1200, 750, direction, style, undefined];
        assert.deepStrictEqual(
          place(Arc23.compose(...args, true)),
          place(Arc23.compose(...args)),
          `${JSON.stringify(options)} ${style} ${direction}`,
        );
      }
});

test('a composer gives, for each size of screen, the same scene as compose', () => {
  for (const options of CROWDS)
    for (const direction of ['auto', 'vertical']) {
      const model = Arc23.parse(crowd(options)),
        sceneFor = Arc23.composer(model, 's', direction);
      for (const [w, h] of [
        [600, 500],
        [1300, 300],
        [300, 1300],
      ])
        assert.deepStrictEqual(sceneFor(w, h), Arc23.compose(model, 's', w, h, direction), JSON.stringify(options));
    }
});

// The part of the editor that drops a box or changes its owner, with the screen left out. complete counts the drawings
// made with arrows for the attempts, and texts keeps the text of each composition
function editorInNode() {
  const made = { complete: 0, texts: [] },
    textOf = new WeakMap(),
    parse = t => {
      const model = Arc23.parse(t);
      textOf.set(model, t);
      return model;
    },
    compose = (...a) => {
      made.texts.push(textOf.get(a[0]));
      const scene = Arc23.compose(...a);
      if (scene.edges) made.complete++;
      return scene;
    },
    saved = globalThis.Arc23;
  globalThis.Arc23 = { ...Arc23, compose, parse };
  const load = f => {
    delete require.cache[require.resolve(`./src/editor/${f}.js`)];
    require(`./src/editor/${f}.js`);
  };
  load('state');
  const { editor } = globalThis.Arc23,
    { state } = editor,
    source = { value: '' },
    // what the screen does: reads the text and draws the level
    update = () => {
      state.model = Arc23.parse(source.value);
      state.scene = Arc23.compose(state.model, state.level, 1200, 750, 'vertical');
    };
  Object.assign(editor, {
    source,
    update,
    undoStack: [],
    $: () => ({}),
    toast: () => {},
    smoothly: change => change(),
    settleDrawing: () => true,
    parentId: id => id.split('.').slice(0, -1).join('.'),
    levelName: id => id,
    plural: (n, one, more) => `${n} ${n === 1 ? one : more}`,
    clearSelection: () => {},
  });
  load('code/edit');
  load('canvas/positions');
  load('canvas/drop');
  globalThis.Arc23 = saved;
  const act = (text, level, change) => {
    source.value = text;
    state.level = level;
    update();
    made.complete = 0;
    made.texts = [];
    return change() === false ? null : { ...made, text: source.value };
  };
  return {
    // drops the box on a point of a level of the text, and gives the text after it
    drop: (text, level, id, x, y) =>
      act(text, level, () => {
        const box = state.scene.nodes.find(n => n.id === id),
          slot = editor.findSlot(box, x, y);
        if (!slot) return false;
        editor.dropInto(box, slot);
      }),
    changeOwner: (text, level, id, to) => act(text, level, () => editor.changeOwner(id, to)),
  };
}

test('dropping a box composes no arrows for the attempts, and each text only once', () => {
  const { drop } = editorInNode(),
    text = crowd({ outer: true, hints: true }),
    scene = Arc23.compose(Arc23.parse(text), 's', 1200, 750, 'vertical'),
    boxes = scene.nodes.filter(n => !n.ext);
  let attempts = 0;
  for (const box of boxes)
    for (const to of boxes) {
      if (box === to) continue;
      const after = drop(text, 's', box.id, to.x + 30, to.y + 90);
      if (!after) continue;
      assert.equal(after.complete, 0);
      assert.equal(new Set(after.texts).size, after.texts.length);
      attempts += after.texts.length;
    }
  assert.ok(attempts > boxes.length ** 2);
});

// a system with one box for each letter, and the lines given
const small = (letters, ...lines) =>
  's = system "S" {\n' +
  [...letters].map(i => `  ${i} = service "${i.toUpperCase()}"\n`).join('') +
  lines.map(l => `  ${l}\n`).join('') +
  '}\n';
// the same text once every position had to be written
const written = (text, ...hints) =>
  text.replace('}\n', ['', 'direction vertical', ...hints].map(l => (l ? `  ${l}\n` : '\n')).join('') + '}\n');

test('of the paths around a box that cost the same, the one found first stays', () => {
  // the other one, with the same cost, goes straight along the bottom of the box
  assert.deepEqual(Arc23.routeAround([-50, 150], 'b', [850, 150], 't', [{ x: 0, y: 0 }]), [
    [-50, 150],
    [-50, 176],
    [238, 176],
    [238, 124],
    [850, 124],
    [850, 150],
  ]);
});

test('writing the position of every box chooses the same text among positions equally close', () => {
  const { drop } = editorInNode();
  // these drops have equally close positions to choose from
  for (const [text, id, x, y, hints] of [
    [small('abcde', 'a -> b', 'b -> e'), 's.b', 148, 670, ['d below c', 'b below c, e']],
    [small('abcd', 'c -> d'), 's.b', 216, 490, ['d below c']],
    [small('abcd', 'a -> c', 'c -> d'), 's.c', -252, 250, []],
  ])
    assert.equal(drop(text, 's', id, x, y).text, written(text, ...hints));
});

test('with a loose box, only the attempts that may win or be accepted are drawn in full', () => {
  const { drop } = editorInNode(),
    text = small('abcdefg', 'a -> b', 'a -> c', 'b -> d', 'c -> d', 'f below d'),
    after = drop(text, 's', 's.e', 20, 380);
  assert.equal(after.complete, 2);
  assert.equal(new Set(after.texts).size, after.texts.length);
});

test('changing the owner of a box composes no arrows for the attempts', () => {
  const { changeOwner } = editorInNode(),
    text =
      's = system "S" {\n  a = service "A" {\n    z = service "Z"\n  }\n' +
      [...'bcde'].map(i => `  ${i} = service "${i.toUpperCase()}"\n`).join('') +
      '  a -> b\n  b -> c\n  c -> d\n  c -> e\n}\n',
    after = changeOwner(text, 's', 's.e', 's.a');
  assert.equal(after.complete, 0);
  assert.equal(
    after.text,
    's = system "S" {\n  a = service "A" {\n    z = service "Z"\n    e = service "E"\n  }\n  b = service "B"\n  c = service "C"\n  d = service "D"\n  a -> b\n  b -> c\n  c -> d\n  c -> a.e\n\n  direction vertical\n  b below a\n}\n',
  );
});

// the rule of the arrow keys, with the little of the page that selection.js uses when it loads
function arrowsInNode() {
  const editor = { $: () => ({}), drawing: { addEventListener: () => {} }, readSaved: () => null },
    page = vm.createContext({
      Arc23: { editor, BOX_WIDTH: Arc23.BOX_WIDTH, BOX_HEIGHT: Arc23.BOX_HEIGHT },
      matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    });
  vm.runInContext(read('src/editor/canvas/selection.js'), page);
  return editor.nearestBox;
}
const RIGHT = [1, 0],
  LEFT = [-1, 0],
  DOWN = [0, 1],
  UP = [0, -1],
  at = places => Object.entries(places).map(([id, [x, y]]) => ({ id, x, y }));

test('an arrow key goes to the closest box on that side, one in line before a diagonal one', () => {
  const nearest = arrowsInNode(),
    // near is closer, but diagonal; far is in line with o, even if not exactly
    boxes = at({ o: [0, 0], far: [900, 100], near: [300, 200], below: [0, 500] });
  assert.equal(nearest(boxes, 'o', RIGHT), 'far');
  assert.equal(nearest(boxes, 'o', DOWN), 'below');
  // with no box in line, a diagonal one counts
  assert.equal(nearest(boxes, 'far', DOWN), 'near');
  assert.equal(nearest(boxes, 'o', LEFT), undefined);
  assert.equal(nearest(boxes, 'o', UP), undefined);
  // a box hardly ahead is not on that side
  assert.equal(nearest(at({ o: [0, 0], beside: [1, 400] }), 'o', RIGHT), undefined);
});

test('of two boxes as close to an arrow key, the higher one, and then the one more to the left', () => {
  const nearest = arrowsInNode();
  for (const [places, way, expected] of [
    [{ o: [0, 0], low: [400, 100], high: [400, -100] }, RIGHT, 'high'],
    [{ o: [0, 0], right: [100, 400], left: [-100, 400] }, DOWN, 'left'],
    // the same sum of ahead and twice across, 500: the higher one
    [{ o: [0, 0], low: [300, 100], high: [500, 0] }, RIGHT, 'high'],
  ]) {
    const boxes = at(places);
    assert.equal(nearest(boxes, 'o', way), expected);
    assert.equal(nearest(boxes.reverse(), 'o', way), expected);
  }
});

test('what differs only by rounding is a tie for an arrow key', () => {
  const nearest = arrowsInNode();
  for (const [places, way, expected] of [
    // as far as each other: the higher one, and these are as high, so the one more to the left
    [{ o: [0, 0], left: [-150.00000009, 138], right: [150, 137.99999991] }, DOWN, 'left'],
    [{ o: [0, 0], left: [-150, 138], right: [149.99999991, 137.99999991] }, DOWN, 'left'],
    // as far, at different heights: the higher one
    [{ o: [0, 0], low: [137.99999991, 100], high: [138.00000009, -100] }, RIGHT, 'high'],
  ]) {
    const boxes = at(places);
    assert.equal(nearest(boxes, 'o', way), expected);
    assert.equal(nearest(boxes.reverse(), 'o', way), expected);
  }
});

test('a diagonal box counts for an arrow key only when it is half the height of a box ahead', () => {
  const nearest = arrowsInNode(),
    half = Arc23.BOX_HEIGHT / 2;
  assert.equal(nearest(at({ o: [0, 0], aside: [1200, 14] }), 'o', DOWN), undefined);
  assert.equal(nearest(at({ o: [0, 0], aside: [1200, half - 1] }), 'o', DOWN), undefined);
  assert.equal(nearest(at({ o: [0, 0], aside: [1200, half] }), 'o', DOWN), 'aside');
  assert.equal(nearest(at({ o: [0, 0], aside: [half - 1, 1200] }), 'o', RIGHT), undefined);
  // one in line needs only to be ahead
  assert.equal(nearest(at({ o: [0, 0], below: [100, 14] }), 'o', DOWN), 'below');
});

test('in every level of the examples and of the test models, the arrow keys reach every box from any other', () => {
  const nearest = arrowsInNode(),
    // a copy of src alone has no tests folder
    folders = ['example', '../tests/models', '../tests/tests'].map(f => path.join(__dirname, f)).filter(f => fs.existsSync(f));
  let levels = 0;
  for (const folder of folders)
    for (const name of fs.readdirSync(folder).filter(f => f.endsWith('.arc'))) {
      const M = Arc23.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical'])
          for (const level of Arc23.levelsOf(M)) {
            const boxes = Arc23.compose(M, level, 1200, 750, direction, style).nodes,
              steps = new Map(boxes.map(n => [n.id, [RIGHT, LEFT, DOWN, UP].map(d => nearest(boxes, n.id, d))]));
            for (const { id } of boxes) {
              const reached = new Set([id]);
              for (const from of reached) for (const to of steps.get(from)) if (to) reached.add(to);
              assert.equal(reached.size, boxes.length, `${name} ${style} ${direction} ${level} from ${id}`);
            }
            levels++;
          }
    }
  console.log(`arrow keys checked in ${levels} levels`);
});

// every language of the folder, the examples, and then the choice between the languages
const LANGUAGE_FILES = filesIn('locales').filter(f => f !== 'locales/i18n.js');
for (const f of [...LANGUAGE_FILES, 'examples/examples.js', 'locales/i18n.js']) require('./src/' + f);
const { texts: TEXTS, translate } = Arc23;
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
  for (const k of ['select', 'connect', 'more', ...toolbar]) used.add('tool.' + k);
  for (const k of ['select', 'connect', 'more']) used.add(`tool.${k}Title`);
  for (const k of ['below', 'above', 'right', 'left']) ['side.', 'drop.'].forEach(p => used.add(p + k));
  for (const k of Object.keys(Arc23.ROLE_NAMES)) used.add('role.' + k);
  // the examples of the Menu
  for (const { id } of Arc23.EXAMPLES) ['example.', 'opened.'].forEach(p => used.add(p + id));
  // what each word, type and template of the models is for
  for (const { word } of Arc23.REFERENCE.words) used.add('word.' + word);
  for (const k in Arc23.REFERENCE.kinds) used.add('about.' + k);
  for (const { name } of Arc23.REFERENCE.templates) used.add('template.' + name);
  for (const level of ['', 'Overview'])
    for (const k of ['Positions', 'Direction', 'Both']) used.add('dialog.rearrange' + level + k);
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
  for (const f of ['text', 'icons/pen', ...icons, 'clouds/gcp', 'clouds/aws', 'clouds/azure', 'dsl/kinds', 'notations/palette', 'clouds/equivalences']) vm.runInContext(read(`src/${f}.js`), core);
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

test('an external system is called so in C4, and the boxes stay where they were', () => {
  const M = Arc23.parse(
    'u = person "User"\ns = system "Shop" {\n api = service "API"\n pay = external "Payments"\n api -> pay "Charges"\n}\nbank = external "Bank"\nu -> s.api "Buys"\ns.api --> bank "Sends the order"',
  );
  assert.equal(Arc23.c4Type(M, M.nodes.get('bank')), 'External System');
  assert.equal(Arc23.c4Type(M, M.nodes.get('s.pay')), 'External System');
  assert.equal(Arc23.c4Type(M, M.nodes.get('s')), 'Software System');
  // the label of an external box, longer or shorter, does not move the boxes
  const height = 321 + Arc23.frameMargins(Arc23.styleOf('c4'))[3];
  const boxes = {
    '': 'u 0,-84; s 400,-79; bank 800,-79 in -20,-104,1044,203',
    s: `s.api 400,637; s.pay 800,544; u 0,632; bank 1200,694 in -20,494,1444,${height}`,
  };
  for (const style of ['c4', 'c4-classic'])
    for (const [level, expected] of Object.entries(boxes)) {
      const scene = Arc23.compose(M, level, 1200, 750, 'auto', style),
        placed = scene.nodes.map(n => `${n.id} ${Math.round(n.x)},${Math.round(n.y)}`).join('; ');
      assert.equal(`${placed} in ${scene.bounds.map(Math.round)}`, expected, style + ' ' + level);
      const svg = Arc23.renderSvg(M, level, 'auto', style);
      assert.ok(svg.includes('>[External System]<'), style);
      assert.ok(!level || svg.includes('>[Container]<'), style);
    }
  const context = Arc23.renderSvg(M, '', 'auto', 'c4');
  assert.ok(context.includes('>[Software System]<'));
  assert.ok(context.includes('>Software system</text>'), 'the name of the shape in the legend does not change');
});

test('the C4 Classic legend always has the five bands, in order, with the colors of their boxes and the drawing title', () => {
  const expected = [
      ['Person', '#08427b', '#ffffff'],
      ['Software System', '#1168bd', '#ffffff'],
      ['Container', '#438dd5', '#ffffff'],
      ['Component', '#85bbf0', '#10263d'],
      ['External System', '#7d7d7d', '#ffffff'],
    ],
    models = [
      Arc23.parse('p = person "P"'),
      Arc23.parse('a = service "A"'),
      Arc23.parse(
        'p = person "P"\ns = system "S" {\n c = service "C" {\n  k = component "K"\n }\n}\ne = external "E"\np -> s',
      ),
    ];
  for (const model of models)
    for (const level of ['', ...model.nodes.keys()]) {
      const scene = Arc23.compose(model, level, 1200, 750, 'auto', 'c4-classic'),
        items = Arc23.legendItems(scene, model);
      assert.deepEqual(
        items.map(i => [i.name, i.color, i.text]),
        expected,
        `${level}: five bands with the colors of the boxes`,
      );
      const { parts } = Arc23.legendParts(scene, model, level, -20, 0, 560, (t, size) => t.length * size * 0.66);
      assert.deepEqual(parts.map(p => p.type), ['text', 'text', 'band', 'band', 'band', 'band', 'band']);
      assert.equal(parts[0].text, Arc23.c4Title(model, level));
      assert.equal(parts[1].text, 'Legend');
      for (const title of parts.slice(0, 2)) assert.deepEqual([title.size, title.bold], [19, true]);
      assert.deepEqual(
        parts.slice(2).map(p => [p.text, p.color, p.textColor, p.size]),
        expected.map(([name, color, text]) => [name, color, text, 19]),
      );
      const svg = Arc23.renderSvg(model, level, 'auto', 'c4-classic');
      assert.deepEqual(
        [...svg.matchAll(/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="28" rx="2" fill="(#[0-9a-f]{6})"\/>/g)].map(
          m => m[1],
        ),
        expected.map(([, color]) => color),
        `${level}: five band rectangles`,
      );
      for (const [name, color, text] of expected) {
        const label = name.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        assert.ok(
          svg.includes(`font-size="19" font-weight="700" fill="${text}">${label}</text>`),
          `${level}: ${name} inside its band, in its text color`,
        );
      }
      assert.ok(svg.includes(`>${Arc23.c4Title(model, level).replace(/&/g, '&amp;')}<`), `${level}: drawing title`);
      assert.ok(svg.includes('>Legend</text>'), `${level}: legend title`);
    }
  // every box takes the fill and the text color of its band
  const painted = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C" {\n  k = component "K"\n }\n}\ne = external "E"'),
    paints = Arc23.classicPaints(painted, { theme: 'light' }),
    byType = new Map([...painted.nodes.values()].map(n => [Arc23.c4Type(painted, n), paints(n.id)]));
  for (const [name, color, text] of expected) {
    const p = byType.get(name);
    assert.ok(p, `${name}: a box of this type`);
    assert.deepEqual([p.fill, p.text], [color, text], `${name}: box fill and text color`);
  }
  // The old shape line, relationship arrow and color swatches are only gone in C4 Classic.
  const model = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C"\n}'),
    c4 = Arc23.compose(model, '', 1200, 750, 'auto', 'c4'),
    types = Arc23.legendParts(c4, model, '', 0, 0, 560, t => t.length * 7.4).parts.map(p => p.type);
  assert.ok(types.includes('shape') && types.includes('relationship') && types.includes('swatch'));
});

test('the C4 Classic bands have bold large letters for a contrast of at least 3', () => {
  const luminance = h =>
      [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0),
    contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05),
    items = Arc23.classicLegend();
  for (const { name, color, text } of items) assert.ok(contrast(color, text) >= 3, `${name}: ${contrast(color, text)}`);
  // white on the Container blue and on the gray is below 4.5, as in C4-PlantUML, and the C4 blues stay as they are
  assert.ok(contrast('#438dd5', '#ffffff') < 4.5 && contrast('#438dd5', '#ffffff') >= 3);
  assert.ok(contrast('#7d7d7d', '#ffffff') < 4.5 && contrast('#7d7d7d', '#ffffff') >= 3);
  assert.deepEqual(
    items.map(i => i.color),
    ['#08427b', '#1168bd', '#438dd5', '#85bbf0', '#7d7d7d'],
  );
  const model = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C" {\n  k = component "K"\n }\n}\ne = external "E"');
  // The title of the drawing, the title of the legend and the five names are 19px bold in both themes, and the bands keep
  // the colors of the boxes.
  const expectedTexts = [Arc23.c4Title(model, ''), 'Legend', ...items.map(i => i.name)];
  for (const theme of ['light', 'dark']) {
    const svg = Arc23.renderSvg(model, '', 'auto', 'c4-classic', theme),
      seen = [];
    for (const [, size, weight, , name] of svg.matchAll(
      /<text x="[\d.-]+" y="[\d.-]+" font-size="([\d.]+)" font-weight="(\d+)" fill="(#[0-9a-f]{6})">([^<]+)<\/text>/g,
    )) {
      seen.push(name);
      assert.ok(+size >= 18.66, `${theme}: ${name} ${size}`);
      assert.equal(weight, '700', `${theme}: ${name} bold`);
    }
    assert.deepEqual(seen, expectedTexts, `${theme}: every bold title and band was checked`);
  }
});

// the legend of a Sketch image: its items, and the icons of each one
function sketchLegendOf(text) {
  const M = Arc23.parse(text),
    scene = Arc23.compose(M, '', 1200, 750),
    items = Arc23.legendItems(scene, M);
  return { items, svg: Arc23.renderSvg(M, '') };
}

test('the Sketch legend chooses one icon per role in catalog order', () => {
  const data = ['a = database "A"', 'b = cache "B"', 'c = files "C"', 'd = bigquery "D"'];
  const icons = lines => sketchLegendOf(lines.join('\n')).items.find(i => i.name === 'Data').icons;
  assert.deepEqual(icons(data.slice(0, 1)), ['database']);
  assert.deepEqual(icons(data), ['database']);
  assert.deepEqual(icons([...data].reverse()), ['database']);
  const entry = sketchLegendOf('a = gateway "A"\nb = apigee "B"').items.find(i => i.name === 'Entry');
  assert.deepEqual(entry.icons, ['gateway']);
  const { svg } = sketchLegendOf(data.join('\n'));
  assert.deepEqual([...svg.matchAll(/class="legend-icon" data-kind="([^"]+)"/g)].map(m => m[1]), ['database']);
});

test('each Sketch role has its first present icon; mixed Support has a legend-only lifebuoy', () => {
  const roles = ['person', 'gateway', 'service', 'database', 'queue', 'component', 'external', 'ai'];
  const { items, svg } = sketchLegendOf(roles.map((kind, i) => `n${i} = ${kind} "N${i}"`).join('\n'));
  assert.deepEqual(items.map(i => i.icons[0]), roles);
  assert.equal((svg.match(/class="legend-icon"/g) || []).length, roles.length);
  const support = Object.keys(Arc23.KIND_ROLES).filter(k => Arc23.KIND_ROLES[k] === 'support');
  const pair = support.flatMap(a => support.map(b => [a, b])).find(([a, b]) => Arc23.ICONS[a] !== Arc23.ICONS[b]);
  assert.ok(pair);
  const mixed = sketchLegendOf(`a = ${pair[0]} "A"\nb = ${pair[1]} "B"`);
  assert.deepEqual(mixed.items.find(i => i.name === 'Support').icons, [null]);
  assert.match(mixed.svg, /data-kind="lifebuoy"/);
  assert.equal(Arc23.ICONS.lifebuoy, undefined);
});

test('Sketch images and the CLI use the drawing theme for role icons', () => {
  const text = 'a = auth "A"\nb = ai "B"', model = Arc23.parse(text),
    d = newFolder(), file = path.join(d, 'model.arc'), out = path.join(d, 'out');
  fs.writeFileSync(file, text);
  assert.equal(cli(file, out).status, 0);
  assert.equal(fs.readFileSync(path.join(out, 'overview.svg'), 'utf8'), Arc23.renderSvg(model, ''));
  for (const [theme, tone] of [['dark', 0], ['light', 2]]) {
    const svg = Arc23.renderSvg(model, '', 'auto', 'sketch', theme),
      group = svg.match(/<g class="legend-icon" data-kind="lifebuoy"[^>]*>/)[0];
    assert.ok(group.includes(`stroke="${Arc23.ROLE_COLORS.support[tone]}"`), theme);
  }
});

test('the legend change leaves the drawings and C4 image unchanged', () => {
  const hash = s => require('node:crypto').createHash('sha256').update(s).digest('hex'),
    model = Arc23.parse('a = auth "A"\nb = ai "B"\na --> b'),
    expected = {
      sketch: ['e48df9323618a94cc7bcbe43d03ed07a778e1de1f97afe63905c37224441d15d'],
      c4: ['27abe1aab19baac70410863cefbe1dbb931298cae2ca3eb472c5347a6c748eed', 'acad4f6bf8da49c91d9edc95a75d521590662b4fa6c7c5a4ecfe2338102624ab'],
      'c4-classic': ['fc6dbe8e7212a45f7b0bcbc60b203248f23f9a11518853244ba9c8cbdc405e29', '3f8d7b6a361051ade9866099ef9ddd5e77e2cc45addfb706be7ebb993b3137b7'],
    };
  for (const [style, [drawing, image]] of Object.entries(expected)) {
    const scene = Arc23.compose(model, '', 1200, 750, 'auto', style);
    assert.equal(hash(Arc23.paint(scene, model, '', false)), drawing, style);
    if (image) assert.equal(hash(Arc23.renderSvg(model, '', 'auto', style)), image, style);
  }
  const dark = Arc23.compose(model, '', 1200, 750, 'auto', 'sketch', 'dark');
  assert.equal(hash(Arc23.paint(dark, model, '', false)), '330edab60fb02827a986071c80260c2b93b51a95d8fa042f63d63c5f420bf43a');
});

test('the Sketch legend has a dashed sample only when an arrow is asynchronous', () => {
  const sync = sketchLegendOf('a = service "A"\nb = database "B"\na -> b'),
    async = sketchLegendOf('a = service "A"\nb = database "B"\na --> b');
  assert.ok(!sync.svg.includes('>Asynchronous</text>'));
  assert.ok(async.svg.includes('>Asynchronous</text>'));
  // the sample is a piece of line, with gaps: not a solid one, nor a square as the roles have
  const [, sample] = async.svg.match(/(<[^<>]+\/>)<text [^<>]*>Asynchronous<\/text>/),
    [, from, to] = sample.match(/^<path d="M([\d.-]+) [\d.-]+H([\d.-]+)"/),
    [dash, gap] = sample.match(/stroke-dasharray="([^"]+)"/)[1].split(' ').map(Number);
  assert.ok(dash > 0 && gap > 0 && to - from > dash + gap, sample);
  // the dashed arrow alone does not make the legend speak of boxes that are not there
  assert.ok(!async.svg.includes('>Messaging</text>'));
  const queue = sketchLegendOf('a = service "A"\nq = queue "Q"\na --> q');
  assert.ok(queue.svg.includes('>Messaging</text>') && queue.svg.includes('>Asynchronous</text>'));
});

test('the Sketch legend does not go out of the image', () => {
  const all =
    'a = gateway "A"\nb = web "B"\nc = mobile "C"\nd = service "D"\ne = worker "E"\nf = function "F"\n' +
    'g = database "G"\nh = cache "H"\ni = files "I"\nj = queue "J"\nk = streaming "K"\nl = component "L"\n' +
    'm = external "M"\nn = integration "N"\no = ai "O"\na --> d';
  // a narrow drawing with every role: the legend takes more rows
  const narrow =
    'direction vertical\na = gateway "A"\nb = service "B"\nc = database "C"\nd = queue "D"\n' +
    'e = component "E"\nf = external "F"\ng = ai "G"\na -> b\nb -> c\nc -> d\nd -> e\ne -> f\nf --> g';
  for (const text of [all, narrow, 'a = queue "A"', 'a = queue "A"\nb = streaming "B"\nc = pubsub "C"\na --> b']) {
    const svg = Arc23.renderSvg(Arc23.parse(text), ''),
      [x, y, w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    for (const [, tx, ty, name] of svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" font-size="15" fill="[^"]+">([^<]+)</g)) {
      assert.ok(+tx + name.length * 8.6 <= x + w, name);
      assert.ok(+ty <= y + h, name);
    }
    // every point of the icons, too
    for (const [group] of svg.matchAll(/<g class="legend-icon".*?<\/g>/g))
      for (const [, px] of group.matchAll(/(?:[ML]|cx="| x=")(-?[\d.]+)/g)) assert.ok(+px >= x && +px <= x + w, group);
  }
});

test('a level with nothing inside shows in its frame what its box shows from outside', () => {
  const model = Arc23.parse('shop = system "Shop" "Sells to people all over the country and ships the orders" "Java"');
  for (const style of Arc23.STYLES) {
    const svg = Arc23.renderSvg(model, 'shop', 'auto', style),
      drawing = svg.slice(svg.indexOf('<rect x='));
    assert.equal(drawing.match(/>Shop</g).length, style === 'c4' ? 2 : 1, `${style}: once in the frame, and the owner in the C4 legend`);
    assert.match(drawing, /Sells to people/, style);
    // in Sketch a description of two lines takes the place of the technology in the box, but not in the frame
    assert.match(drawing, style === 'sketch' ? />Java</ : /\[Software System: Java\]/, style);
  }
});

test('in a level with nothing inside, the arrows between outer boxes go around what the frame shows', () => {
  const model = Arc23.parse(`customer = person "Customer"
shop = system "Shop"
pay = external "Payments"
db = database "Database"
box = service "Loose"
box2 = service "Loose two"
customer -> shop
shop -> pay
shop -> db
box2 -> db
box -> pay
box2 -> customer`);
  for (const style of ['sketch', 'c4'])
    for (const direction of ['horizontal', 'vertical']) {
      const scene = Arc23.compose(model, 'shop', 1200, 750, direction, style),
        [x, y] = scene.own,
        inside = ([u, v]) => u > x + 7 && u < x + 197 && v > y + 14 && v < y + 144;
      assert.ok(!scene.nodes.some(n => !n.ext), 'no box was added');
      for (const e of scene.edges)
        e.pts.slice(1).forEach((q, i) => {
          const p = e.pts[i];
          for (let k = 0; k <= 20; k++)
            assert.ok(
              !inside([p[0] + ((q[0] - p[0]) * k) / 20, p[1] + ((q[1] - p[1]) * k) / 20]),
              `${style} ${direction}: ${e.a} -> ${e.b}`,
            );
        });
    }
});

test('the frame of a level with nothing inside has the mark of the shape, in the same place as in the box', () => {
  const at = (svg, part) => svg.match(new RegExp(part))?.slice(1).map(Number),
    drawn = (kind, style) => {
      const model = Arc23.parse(`x = ${kind} "X"`),
        scene = Arc23.compose(model, 'x', 1200, 750, 'auto', style);
      return { svg: Arc23.paint(scene, model, 'x', false), frame: scene.frame };
    };
  // where the first mark of each shape is, from the left and the top of what has it
  const marks = {
    service: ['d="M(-?[\\d.]+) (-?[\\d.]+)L', 14, 13],
    web: ['<ellipse cx="([\\d.-]+)" cy="([\\d.-]+)" rx="4"', 14, 12],
    mobile: ['<ellipse cx="([\\d.-]+)" cy="([\\d.-]+)" rx="4.5"', null, null],
    component: ['<rect x="([\\d.-]+)" y="([\\d.-]+)" width="26" height="15"', -13, 26],
  };
  for (const [kind, [part, left, top]] of Object.entries(marks))
    for (const style of ['c4', 'c4-classic']) {
      const { svg, frame } = drawn(kind, style),
        found = at(svg, part);
      assert.ok(found, `${kind} has its mark in ${style}`);
      // the home button of a phone is at the middle of its right side
      const [x, y] = left === null ? [frame[2] - 10, (frame[1] + frame[3]) / 2] : [frame[0] + left, frame[1] + top];
      assert.deepEqual(found.map(Math.round), [x, y].map(Math.round), `${kind} in ${style}`);
    }
  for (const kind of ['system', 'database', 'queue', 'files'])
    assert.doesNotMatch(drawn(kind, 'c4').svg, /<ellipse|<path/, `${kind} has no mark`);
});

test('in the Sketch frame of an empty level, the technology is apart from a description of two lines', () => {
  const steps = description => {
    const model = Arc23.parse(`x = system "X" "${description}" "Java"`),
      y = [...Arc23.renderSvg(model, 'x').matchAll(/<tspan x="[\d.-]+" y="([\d.-]+)"/g)].map(m => +m[1]);
    return y.slice(1).map((v, i) => Math.round(v - y[i]));
  };
  assert.deepEqual(steps('Sells to people all over the country'), [17, 25]);
  assert.deepEqual(steps('Sells'), [17]);
});

test('the tab icon and the logo of the bar are src/assets/logo.svg, inside the page', () => {
  const logo = read('src/assets/logo.svg').trim(),
    icons = [...read('editor.html').matchAll(/(?:href|src)="data:image\/svg\+xml,([^"]+)"/g)].map(m => m[1]);
  assert.equal(icons.length, 2);
  for (const data of icons) {
    assert.doesNotMatch(data, /[<>#]/, 'encoded, so that a browser does not read it as its own');
    assert.equal(decodeURIComponent(data), logo);
  }
});

const MODELS = ['example', '../tests/models'].flatMap(folder =>
  fs
    .readdirSync(path.join(__dirname, folder))
    .filter(f => f.endsWith('.arc'))
    .map(f => `${folder}/${f}`),
);
const BOX = [204, 158];
// how high the band of the title of a frame is, and where: at its top in Sketch and at its bottom in C4
const bandHeight = isC4 => Arc23.frameMargins(Arc23.styleOf(isC4 ? 'c4' : 'sketch'))[isC4 ? 3 : 1],
  bandOf = (isC4, [x0, y0, x1, y1]) => [x0, isC4 ? y1 - bandHeight(isC4) : y0, x1, isC4 ? y1 : y0 + bandHeight(isC4)];
// positions fixed by the person, on every side, and a box with no connection
const PLACED =
  'a = system "A" {\n b = service "B"\n c = service "C"\n d = database "D"\n e = queue "E"\n f = cache "F"\n b -> c\n c below b\n d above b\n e right-of d\n}\nu = person "User"\nu -> a.b\nu above a';

// the lines of the title, as drawn
function assertTitleInBand(scene, model, level, where) {
  const isC4 = scene.style.id !== 'sketch',
    [, y0, , y1] = bandOf(isC4, scene.frame),
    svg = Arc23.paint(scene, model, level, false);
  for (const size of isC4 ? [18, 12] : [22]) {
    const found = svg.match(new RegExp(`<text x="[^"]+" y="([^"]+)"[^>]* font-size="${size}"`));
    // the letters go up and down from the line by less than these parts of their size
    assert.ok(found[1] - size * 0.8 >= y0 + 8 && +found[1] + size * 0.3 <= y1 - 8, `title of ${where}`);
  }
}

test('no box enters the band of the title of the frame, and the title is inside it', () => {
  let frames = 0;
  for (const isC4 of [false, true]) assert.equal(bandHeight(isC4) % 8, 0, 'a multiple of 8');
  for (const [name, text] of [...MODELS.map(f => [f, read(f)]), ['placed', PLACED]]) {
    const model = Arc23.parse(text);
    for (const level of Arc23.levelsOf(model))
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical'])
          for (const [w, h] of [
            [1200, 750],
            [500, 900],
          ]) {
            const scene = Arc23.compose(model, level, w, h, direction, style);
            if (!scene.frame || scene.nodes.every(n => n.ext)) continue;
            const isC4 = style !== 'sketch',
              [x0, y0, x1, y1] = bandOf(isC4, scene.frame),
              where = `${name}, ${level}, ${style}, ${direction}, ${w}x${h}`;
            for (const n of scene.nodes)
              assert.ok(
                n.x >= x1 || n.x + BOX[0] <= x0 || n.y >= y1 - 0.01 || n.y + BOX[1] <= y0 + 0.01,
                `${n.id} in the band of ${where}`,
              );
            assertTitleInBand(scene, model, level, where);
            frames++;
          }
  }
  assert.ok(frames > 200, `${frames} frames`);
});

// with a box with no connection the frame grows, and the title goes with it
test('when a box with no connection makes the frame grow, the title goes to the band of the final frame', () => {
  const linked = loose =>
      `s = system "Shop" {\n a = web "A"\n b = service "B"\n a -> b "x"\n${loose}}\nu = person "U"\nu -> s.a "Uses"\ne = external "E"\ns.b -> e "Pays"`,
    one = linked(' l0 = service "L0"\n'),
    four = `s = system "Shop" {\n${[0, 1, 2, 3].map(i => ` l${i} = service "L${i}"\n`).join('')}}\ne = external "E"\ns -> e "Pays"`;
  for (const [text, smaller, style, direction, width, height, side] of [
    [one, linked(''), 'c4', 'horizontal', 1200, 750, 3],
    [one, linked(''), 'sketch', 'vertical', 1200, 750, 2],
    [four, four.replace(' l3 = service "L3"\n', ''), 'sketch', 'vertical', 500, 900, 1],
  ]) {
    const model = Arc23.parse(text),
      scene = Arc23.compose(model, 's', width, height, direction, style),
      { frame } = Arc23.compose(Arc23.parse(smaller), 's', width, height, direction, style),
      where = `${style} ${direction}, side ${side}`;
    assert.ok(Math.abs(scene.frame[side] - frame[side]) > 100, `the frame grows: ${where}`);
    assertTitleInBand(scene, model, 's', where);
    // no arrow goes near the title of these, in Sketch: it is in the middle
    if (style === 'sketch') assert.equal(scene.titleAt, (scene.frame[0] + scene.frame[2]) / 2, where);
  }
});

test('a level with nothing inside has no band', () => {
  const model = Arc23.parse('a = system "A" {\n}\nb = external "B"\nc = external "C"\nd = system "D" {\n}\nb -> a\na -> c');
  for (const style of Arc23.STYLES)
    for (const [level, direction] of [
      ['a', 'horizontal'],
      ['a', 'vertical'],
      ['d', 'vertical'],
    ]) {
      const { frame } = Arc23.compose(model, level, 1200, 750, direction, style);
      // one box and the room around it, as with no band
      assert.deepEqual(
        [frame[2] - frame[0], frame[3] - frame[1]],
        style === 'sketch' ? [258, 254] : [256, 254],
        `${level} ${style} ${direction}`,
      );
    }
});

test('c4Arrows takes straight or curved, a wrong value warns, and a colors.js without it gives no warning', () => {
  for (const colors of ['{}', "{ c4Arrows: 'straight' }", "{ c4Arrows: 'curved' }", null])
    assert.equal(withColors(colors).r.status, 0, String(colors));
  const { r } = withColors("{ c4Arrows: 'wavy' }");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /c4Arrows is 'straight' or 'curved', not "wavy"/);
  const wrong = coreWith("c4Arrows: 'wavy'"),
    svg = core => core.renderSvg(core.parse(read('example/ecommerce.arc')), 'ecommerce', 'auto', 'c4');
  assert.equal(svg(wrong), svg(Arc23), 'and the arrows are straight');
});

// whether the three points are in a line
const inLine = (a, b, c) => Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) < 1e-3;
const isStraight = pts => pts.every(p => inLine(pts[0], p, pts.at(-1)));
// whether a line goes into a box that it does not link, or into the title of the frame
const boxHit = (scene, e) =>
  scene.nodes.filter(
    n =>
      n.id !== e.a &&
      n.id !== e.b &&
      e.pts.some(([x, y]) => x > n.x && x < n.x + BOX[0] && y > n.y && y < n.y + BOX[1]),
  ).length;

test('c4Arrows curved: smooth curves where the arrow is free, straight when aligned, the same way around boxes', () => {
  const Curved = coreWith("c4Arrows: 'curved'"),
    Straight = Arc23;
  let curves = 0,
    aligned = 0;
  for (const [name, text] of [...MODELS.map(f => [f, read(f)]), ['placed', PLACED]]) {
    const [A, B] = [Straight, Curved].map(core => core.parse(text));
    for (const level of Straight.levelsOf(A))
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical']) {
          const [s, c] = [
              [Straight, A],
              [Curved, B],
            ].map(([core, m]) => core.compose(m, level, 1200, 750, direction, style)),
            where = `${name}, ${level}, ${style}, ${direction}`;
          if (style === 'sketch') {
            assert.deepEqual(c.edges, s.edges, where);
            continue;
          }
          const at = scene => scene.nodes.map(n => [n.id, n.x, n.y]);
          assert.deepEqual(at(c), at(s), where);
          c.edges.forEach((e, i) => {
            const q = s.edges[i],
              arrow = `${e.a} to ${e.b} of ${where}`;
            assert.ok(boxHit(c, e) <= boxHit(s, q), `a box in the way of ${arrow}`);
            if (e.bent) curves++;
            // with the ends in the same row or column, it stays as it was
            const [p, z] = [q.pts[0], q.pts.at(-1)];
            if (isStraight(q.pts) && (Math.abs(p[0] - z[0]) < 0.9 || Math.abs(p[1] - z[1]) < 0.9)) {
              if (!q.whole) assert.ok(isStraight(e.pts), arrow);
              aligned++;
            }
            // no corner: the direction never turns at once
            if (e.bent)
              for (let k = 2; k < e.pts.length; k++) {
                const [u, v, w] = e.pts.slice(k - 2, k + 1),
                  turn = Math.atan2(w[1] - v[1], w[0] - v[0]) - Math.atan2(v[1] - u[1], v[0] - u[0]);
                assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.5, `a corner in ${arrow}`);
              }
          });
        }
  }
  assert.ok(curves > 100 && aligned > 100, `${curves} curves, ${aligned} aligned`);
});

// ---------- Change cloud: the table of equivalences and the rewriting of the text
const CLOUDS = ['gcp', 'aws', 'azure'],
  CLOUD_OF = { gcp: kindsOf('gcp'), aws: kindsOf('aws'), azure: kindsOf('azure') },
  NEVER_CHANGE = 'person system external web mobile component api rules repository publisher integration'.split(' ');
const convert = (kind, cloud, core = Arc23) => core.convertCloud(`a = ${kind} "A"`, cloud);
const kindAfter = (kind, ...clouds) => clouds.reduce((k, cloud) => convert(k, cloud).changed[0]?.to ?? k, kind);

test('every type has a concept or a generic line, and every concept a target in each cloud or a generic', () => {
  const generic = [
    ...read('src/editor/page.js')
      .match(/KIND_NAMES = \{([^}]+)\}/)[1]
      .matchAll(/^\s*(\w+):/gm),
  ].map(m => m[1]);
  assert.deepEqual([...Object.keys(Arc23.GENERIC_TARGETS), ...NEVER_CHANGE].sort(), generic.sort());
  for (const cloud of CLOUDS) {
    for (const [name, row] of Object.entries(Arc23.CONCEPTS)) {
      const kind = row[cloud].replace('≈', '');
      assert.ok(Object.hasOwn(CLOUD_OF[cloud], kind), `${name}: ${kind} is not of ${cloud}`);
      assert.ok(Object.hasOwn(Arc23.GENERIC_TARGETS, row.generic), `${name}: ${row.generic}`);
    }
    for (const [name, row] of Object.entries(Arc23.GENERIC_TARGETS))
      assert.ok(Object.hasOwn(CLOUD_OF[cloud], row[cloud].replace('≈', '')), `${name} in ${cloud}`);
  }
  // every type of a cloud goes to the other two
  for (const from of CLOUDS)
    for (const kind of Object.keys(CLOUD_OF[from]))
      for (const to of CLOUDS) {
        const [change] = convert(kind, to).changed;
        if (from === to) assert.equal(change, undefined, `${kind} stays in ${to}`);
        else assert.ok(Object.hasOwn(CLOUD_OF[to], change.to), `${kind} to ${to}`);
      }
});

test('a pair without ≈ goes and comes back as the same type', () => {
  let pairs = 0;
  for (const from of CLOUDS)
    for (const kind of Object.keys(CLOUD_OF[from]))
      for (const to of CLOUDS.filter(c => c !== from)) {
        const [there] = convert(kind, to).changed;
        if (there.reason) continue;
        const [back] = convert(there.to, from).changed;
        assert.deepEqual([back.to, back.reason], [kind, undefined], `${kind} to ${to} and back`);
        pairs++;
      }
  assert.equal(pairs, 140);
});

test('queues, topics and tasks follow the line of the toolbar', () => {
  assert.equal(kindAfter('queue', 'gcp'), 'pubsub');
  assert.equal(kindAfter('queue', 'gcp', 'aws'), 'sqs');
  for (const [kind, gcp, aws, azure] of [
    ['pubsub', 'pubsub', 'sqs', 'servicebus'],
    ['sqs', 'pubsub', 'sqs', 'servicebus'],
    ['servicebus', 'pubsub', 'sqs', 'servicebus'],
    ['sns', '≈pubsub', 'sns', '≈servicebus'],
    ['tasks', 'tasks', '≈sqs', 'queuestorage'],
    ['queuestorage', 'tasks', '≈sqs', 'queuestorage'],
    ['bigtable', 'bigtable', '≈dynamodb', '≈cosmosdb'],
    ['dynamodb', 'firestore', 'dynamodb', 'cosmosdb'],
  ])
    for (const [cloud, expected] of [
      ['gcp', gcp],
      ['aws', aws],
      ['azure', azure],
    ]) {
      const [change] = convert(kind, cloud).changed;
      assert.equal(change ? (change.reason ? '≈' : '') + change.to : kind, expected, `${kind} to ${cloud}`);
    }
  assert.equal(kindAfter('bigtable', 'aws', 'gcp'), 'firestore');
});

test('the types that only show with ≈ are changed and listed as approximate', () => {
  for (const [kind, targets] of [
    ['flink', { gcp: 'dataflow', azure: 'streamanalytics' }],
    ['streamanalytics', { gcp: 'dataflow', aws: 'flink' }],
    ['sagemaker', { gcp: 'agentplatform', azure: 'foundry' }],
    ['foundry', { gcp: 'agentplatform', aws: 'sagemaker' }],
  ])
    for (const [cloud, to] of Object.entries(targets)) {
      const { changed, approximate } = convert(kind, cloud);
      assert.deepEqual(approximate, [{ id: 'a', from: kind, to, reason: 'approximate' }]);
      assert.deepEqual(changed, approximate);
    }
  // and the way to them too
  assert.equal(convert('ai', 'aws').approximate[0].to, 'sagemaker');
  assert.equal(convert('dataflow', 'azure').approximate[0].to, 'streamanalytics');
});

test('generic types: with technology only service, worker and function change, and some types never do', () => {
  for (const kind of Object.keys(Arc23.GENERIC_TARGETS))
    for (const cloud of CLOUDS) {
      const to = Arc23.GENERIC_TARGETS[kind][cloud].replace('≈', '');
      assert.equal(convert(kind, cloud).changed[0].to, to, `${kind} to ${cloud}`);
      const text = `a = ${kind} "A" "" "Kafka"`,
        r = Arc23.convertCloud(text, cloud);
      if (['service', 'worker', 'function'].includes(kind)) {
        assert.equal(r.src, `a = ${to} "A" "" "Kafka"`);
        assert.deepEqual(r.held, []);
      } else {
        assert.equal(r.src, text);
        assert.deepEqual([r.changed, r.held], [[], [{ id: 'a', from: kind, to, reason: 'technology' }]]);
      }
    }
  // an empty technology is none
  assert.equal(Arc23.convertCloud('a = queue "A" "" ""', 'aws').src, 'a = sqs "A" "" ""');
  for (const kind of NEVER_CHANGE)
    for (const cloud of CLOUDS)
      for (const tech of ['', ' "" "Java"']) {
        const r = Arc23.convertCloud(`a = ${kind} "A"${tech}`, cloud);
        assert.deepEqual([r.src, r.changed, r.held], [`a = ${kind} "A"${tech}`, [], []]);
      }
});

test('a change of cloud rewrites only the types: all levels, all clouds, aliases and line endings', () => {
  const lines = [
    '// queue = sqs "in a comment"',
    'title "Shop: service = lambda"',
    'direction horizontal',
    '',
    'banco = person "Banco" // banco = database "x"',
    'shop = system "Shop" "a = queue \\ b" {',
    '  api=Service "API" "service = lambda // no" "Java"   // worker',
    '\tfila   =   QUEUE "fila" {  // open',
    '    s3 = s3 "s3" "s3"',
    '  }',
    '  dados = db "Data" "" "Postgres"',
    '  fn = Cloud-Functions "Fn"',
    '  lake = blobstorage "Lake"',
    '  shop.fila right-of api',
    '  api -> fila "queue" "sqs"',
    '}',
    'banco --> shop "uses the database"',
  ];
  const expected = [...lines];
  expected[6] = '  api=fargate "API" "service = lambda // no" "Java"   // worker';
  expected[7] = '\tfila   =   sqs "fila" {  // open';
  expected[11] = '  fn = lambda "Fn"';
  expected[12] = '  lake = s3 "Lake"';
  for (const end of ['\n', '\r\n']) {
    const r = Arc23.convertCloud(lines.join(end) + end, 'aws');
    assert.equal(r.src, expected.join(end) + end);
    assert.deepEqual(
      r.changed.map(c => [c.id, c.from, c.to]),
      [
        ['shop.api', 'service', 'fargate'],
        ['shop.fila', 'queue', 'sqs'],
        ['shop.fn', 'functions', 'lambda'],
        ['shop.lake', 'blobstorage', 's3'],
      ],
    );
    assert.deepEqual(r.held, [{ id: 'shop.dados', from: 'database', to: 'rds', reason: 'technology' }]);
    // one way: a converted box does not become generic again
    assert.ok(!Arc23.convertCloud(r.src, 'gcp').src.includes('= service'));
  }
});

test('change anyway writes the new type and takes the whole technology out', () => {
  for (const [line, expected] of [
    ['  q = queue "Q" "" "Kafka"', '  q = sqs "Q" ""'],
    ['  q = queue "Q" "Sends \\"  "Kafka, 3" { // "x"', '  q = sqs "Q" "Sends \\" { // "x"'],
  ])
    for (const end of ['\n', '\r\n']) {
      const wrap = l => ['s = system "S" {', l, ...(l.includes('{ //') ? ['  }'] : []), '}'].join(end);
      assert.equal(Arc23.changeAnyway(wrap(line), 's.q', 'sqs'), wrap(expected));
    }
  assert.equal(Arc23.changeAnyway('a = web "A"', 'nothing', 'sqs'), 'a = web "A"');
});

// the core of a copy of the tool with this clouds.js, or without it
const coreWithClouds = content => {
  const d = newFolder();
  fs.cpSync(path.join(__dirname, 'src'), path.join(d, 'src'), { recursive: true });
  if (content !== null) fs.writeFileSync(path.join(d, 'clouds.js'), content);
  return require(path.join(d, 'src/index.js'));
};

test('clouds.js: missing and as shipped change nothing and give no warning', () => {
  for (const content of [null, read('clouds.js'), 'module.exports = {}']) {
    const core = coreWithClouds(content);
    assert.deepEqual(core.warnings, []);
    assert.deepEqual(core.CONCEPTS, Arc23.CONCEPTS);
    assert.deepEqual(core.GENERIC_TARGETS, Arc23.GENERIC_TARGETS);
  }
});

test('clouds.js of the team changes lines of the two tables', () => {
  const core = coreWithClouds(
    "module.exports = { concepts: { 'wide-column': { aws: 'dynamodb' }, 'document-database': { aws: null, azure: null } }," +
      " generic: { service: { gcp: 'gke' } } }",
  );
  assert.deepEqual(core.warnings, []);
  assert.deepEqual(convert('bigtable', 'aws', core).changed, [
    { id: 'a', from: 'bigtable', to: 'dynamodb', reason: 'approximate' },
  ]);
  assert.equal(convert('service', 'gcp', core).changed[0].to, 'gke');
  assert.equal(convert('worker', 'gcp', core).changed[0].to, 'cloudrun');
  // no type in the cloud: the generic one, with the old product in the technology
  for (const [before, after] of [
    ['a = firestore "A"', 'a = nosql "A" "" "Firestore"'],
    ['a = firestore "A" "B" // c', 'a = nosql "A" "B" "Firestore" // c'],
    ['a = firestore "A" "" "" {\r\n}', 'a = nosql "A" "" "Firestore" {\r\n}'],
    ['a = firestore "A" "B"  "Native"', 'a = nosql "A" "B"  "Firestore, Native"'],
    ['a = firestore "A" "" "Firestore"', 'a = nosql "A" "" "Firestore"'],
  ]) {
    const r = core.convertCloud(before, 'aws');
    assert.equal(r.src, after);
    assert.deepEqual(r.approximate, [{ id: 'a', from: 'firestore', to: 'nosql', reason: 'generic' }]);
    assert.equal(
      core.parse(r.src.replace(/\r/g, '')).nodes.get('a').tech,
      after.includes('Native') ? 'Firestore, Native' : 'Firestore',
    );
  }
});

test('a wrong line of clouds.js warns, is ignored and does not take the right ones with it', () => {
  const core = coreWithClouds(
    "module.exports = { concept: {}, concepts: { 'wide-colum': { aws: 'rds' }, cache: { aws: 'redis', oracle: 'rds' }," +
      " cdn: 'frontdoor', 'wide-column': { aws: 'rds' } }, generic: { web: { aws: 's3' }, service: { gcp: 'fargate', aws: null } } }",
  );
  assert.deepEqual(core.warnings, [
    'clouds.js: unknown "concept" in CLOUDS. Use concepts, generic',
    'clouds.js: unknown concept "wide-colum". Use a name from src/clouds/equivalences.js',
    'clouds.js: "redis" in concepts.cache is not a type of AWS',
    'clouds.js: unknown "oracle" in concepts.cache. Use gcp, aws, azure',
    'clouds.js: concepts.cdn must be between { }',
    `clouds.js: "web" in generic does not change. Use ${Object.keys(Arc23.GENERIC_TARGETS).join(', ')}`,
    'clouds.js: "fargate" in generic.service is not a type of GCP',
    'clouds.js: "null" in generic.service is not a type of AWS',
  ]);
  assert.deepEqual(core.CONCEPTS.cache, Arc23.CONCEPTS.cache);
  assert.deepEqual(core.GENERIC_TARGETS, Arc23.GENERIC_TARGETS);
  assert.equal(core.CONCEPTS['wide-column'].aws, 'rds');
});

test('a change of cloud takes out a technology that only repeats the old product, and nothing else', () => {
  for (const [kind, written, cloud, to] of [
    ['cloudrun', 'Cloud Run', 'aws', 'fargate'],
    ['s3', 'S3', 'gcp', 'storage'],
    ['s3', 'Amazon S3', 'azure', 'blobstorage'],
    ['managedkafka', 'Managed Service for Apache Kafka', 'aws', 'msk'],
  ])
    for (const end of ['\n', '\r\n'])
      assert.equal(
        Arc23.convertCloud(`a = ${kind} "A" "B" "${written}" { // ${written}${end}}`, cloud).src,
        `a = ${to} "A" "B" { // ${written}${end}}`,
      );
  // the name among other words, or written in another way, stays as it is
  for (const written of ['Cloud Run, Java', 'Java on Cloud Run', 'Cloud Run ', 'Fargate'])
    assert.equal(Arc23.convertCloud(`a = cloudrun "A" "" "${written}"`, 'aws').src, `a = fargate "A" "" "${written}"`);
  // a box that does not change keeps it
  assert.equal(Arc23.convertCloud('a = cloudrun "A" "" "Cloud Run"', 'gcp').src, 'a = cloudrun "A" "" "Cloud Run"');
});

test('change anyway keeps the description of a box without technology', () => {
  for (const [before, after] of [
    ['a = queue "A" "Keeps the orders"', 'a = sqs "A" "Keeps the orders"'],
    ['a = queue "A" "Keeps the orders" { // "x"\n}', 'a = sqs "A" "Keeps the orders" { // "x"\n}'],
    ['a = queue "A"  // "x" "y" "z"', 'a = sqs "A"  // "x" "y" "z"'],
  ])
    assert.equal(Arc23.changeAnyway(before, 'a', 'sqs'), after);
});

test('the repeated name of a cloud type is found in any case', () => {
  for (const written of ['cloud run', 'CLOUD RUN'])
    assert.equal(Arc23.convertCloud(`a = cloudrun "A" "" "${written}"`, 'aws').src, 'a = fargate "A" ""');
});

test('service, worker and function: a product of theirs is taken out, another product holds the box', () => {
  for (const [kind, written, cloud, to] of [
    ['service', 'Cloud Run', 'aws', 'fargate'],
    ['service', 'aws fargate', 'gcp', 'cloudrun'],
    ['worker', 'Azure Container Apps', 'azure', 'containerapps'],
    ['function', 'LAMBDA', 'gcp', 'functions'],
    ['function', 'Azure Functions', 'aws', 'lambda'],
  ]) {
    const r = Arc23.convertCloud(`a = ${kind} "A" "B" "${written}"`, cloud);
    assert.deepEqual([r.src, r.changed, r.held], [`a = ${to} "A" "B"`, [{ id: 'a', from: kind, to }], []]);
  }
  for (const [kind, written, to] of [
    ['service', 'GKE', 'fargate'],
    ['service', 'eks', 'fargate'],
    ['worker', 'Amazon SQS', 'fargate'],
    ['function', 'Cloud Run', 'lambda'],
    ['service', 'AWS Lambda', 'fargate'],
  ]) {
    const text = `a = ${kind} "A" "" "${written}"`,
      r = Arc23.convertCloud(text, 'aws');
    assert.deepEqual([r.src, r.changed, r.held], [text, [], [{ id: 'a', from: kind, to, reason: 'technology' }]]);
  }
  // a language, or a name among other words, stays
  for (const written of ['Java', 'Java on GKE', 'Cloud Run, Java'])
    assert.equal(Arc23.convertCloud(`a = service "A" "" "${written}"`, 'aws').src, `a = fargate "A" "" "${written}"`);
});

test('a target of the team that does not come back as the same type is listed as approximate', () => {
  const core = coreWithClouds(
    "module.exports = { concepts: { 'wide-column': { aws: 'dynamodb' }, topic: { azure: 'eventgrid' }," +
      " 'relational-database': { aws: 'aurora' } } }",
  );
  assert.deepEqual(core.warnings, []);
  for (const [kind, cloud, to] of [
    ['bigtable', 'aws', 'dynamodb'],
    ['sns', 'azure', 'eventgrid'],
    ['cloudsql', 'aws', 'aurora'],
    ['rds', 'gcp', 'cloudsql'], // it would come back as aurora
  ])
    assert.deepEqual(convert(kind, cloud, core).approximate, [{ id: 'a', from: kind, to, reason: 'approximate' }]);
  // the lines of the team did not touch these, and they come back
  for (const [kind, cloud] of [
    ['firestore', 'aws'],
    ['dynamodb', 'gcp'],
    ['aurora', 'gcp'],
    ['redshift', 'gcp'],
  ])
    assert.deepEqual(convert(kind, cloud, core).approximate, [], kind);
});

test('every example in the comments of clouds.js changes something when it is written', () => {
  const text = read('clouds.js'),
    examples = text.match(/^ *\/\/ '?[\w-]+'?: \{.*\},$/gm);
  assert.equal(examples.length, 4);
  const results = core =>
    ['gcp', 'aws', 'azure'].flatMap(cloud =>
      [...Object.keys(Arc23.PRODUCTS), ...Object.keys(Arc23.GENERIC_TARGETS)].map(k => convert(k, cloud, core).src),
    );
  const shipped = results(Arc23);
  for (const line of examples) {
    const core = coreWithClouds(text.replace(line, line.replace('//', '')));
    assert.deepEqual(core.warnings, [], line);
    assert.notDeepEqual(results(core), shipped, line);
  }
});

test('a wrong line of clouds.js warns on the command line and does not stop it, unlike one of colors.js', () => {
  const d = newFolder();
  for (const f of ['cli.js', 'src']) fs.cpSync(path.join(__dirname, f), path.join(d, f), { recursive: true });
  fs.writeFileSync(path.join(d, 'clouds.js'), 'module.exports = { concepts: { nothing: {} } }');
  fs.writeFileSync(path.join(d, 'm'), 'a = queue "A"');
  const run = () =>
    spawnSync('node', [path.join(d, 'cli.js'), path.join(d, 'm'), path.join(d, 's')], { encoding: 'utf8' });
  let r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Warning: clouds\.js: unknown concept "nothing"/);
  assert.ok(fs.existsSync(path.join(d, 's/overview.svg')));
  fs.writeFileSync(path.join(d, 'colors.js'), "module.exports = { sketch: { data: 'greenish' } }");
  r = run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /"greenish" in sketch\.data/);
});

test('a type of clouds.js that is not a text warns and is ignored, in both tables', () => {
  const core = coreWithClouds(
    "module.exports = { concepts: { messaging: { aws: ['sqs'] } }, generic: { queue: { aws: ['sqs'] } } }",
  );
  assert.deepEqual(core.warnings, [
    'clouds.js: "["sqs"]" in concepts.messaging is not a type of AWS',
    'clouds.js: "["sqs"]" in generic.queue is not a type of AWS',
  ]);
  assert.deepEqual(core.CONCEPTS, Arc23.CONCEPTS);
  assert.deepEqual(core.GENERIC_TARGETS, Arc23.GENERIC_TARGETS);
  for (const kind of ['queue', 'pubsub']) assert.equal(convert(kind, 'aws', core).changed[0].to, 'sqs');
});

test('GKE is known also by its full name: the technology says it once, and a generic type that names it is not converted', () => {
  assert.equal(boxOf('gke', 'Google Kubernetes Engine').tech, 'GKE');
  const src = 'a = service "A" "B" "Google Kubernetes Engine"\n',
    r = Arc23.convertCloud(src, 'aws');
  assert.equal(r.src, src);
  assert.deepEqual(
    r.held.map(h => h.reason),
    ['technology'],
  );
});

// ---------- metadata of a box
const WITH_METADATA = `title "Payments"
pay = system "Payments" {
  api = cloudrun "Payments API" {
    metadata {
      squad: "Pagamentos"  // who answers for it
      cost: "R$ 1.000.000"
      tags: "pci", "critical"
      constructor: "a // b"
    }
  }
  db = database "Orders" {
    metadata {
      toString: ""
    }
  }
  api -> db "Reads and writes the" "JDBC"
  db below api
}
user = person "User"
user -> pay.api "Uses the"
`;
// the same model without the blocks, and without the braces that only held them
const NO_METADATA = WITH_METADATA.replace(/\n +metadata \{[^}]*\}/g, '').replace(/ \{\n +\}/g, '');
const shown = model => [...model.nodes.values()].map(n => [n.id, n.kind, n.title, n.kids, n.tech]);

test('metadata are read in the order of the text, a text for one value and a list for more', () => {
  const { nodes, rels, hints } = Arc23.parse(WITH_METADATA),
    { metadata } = nodes.get('pay.api');
  assert.deepEqual(Object.keys(metadata), ['squad', 'cost', 'tags', 'constructor']);
  assert.equal(metadata.squad, 'Pagamentos');
  assert.equal(metadata.cost, 'R$ 1.000.000');
  assert.deepEqual(metadata.tags, ['pci', 'critical']);
  assert.equal(metadata.constructor, 'a // b');
  assert.equal(nodes.get('pay.db').metadata.toString, '');
  assert.equal(nodes.get('user').metadata, undefined);
  assert.deepEqual([rels.length, hints.length], [2, 1]);
  assert.deepEqual(shown(Arc23.parse(WITH_METADATA)), shown(Arc23.parse(NO_METADATA)));
  assert.equal(Arc23.parse('metadata = web "P"\nq = web "Q"\nmetadata -> q').rels.length, 1);
  assert.throws(() => Arc23.parse('a = web "A" {\n  props {\n    key: "value"\n  }\n}'), e => e.line === 2);
  assert.equal(Arc23.parse('props = web "P"').nodes.has('props'), true);
});

test('a wrong metadata block says the line and what was expected', () => {
  const at = (inside, line, key, values) =>
    assert.throws(() => Arc23.parse(`a = web "A" {\n  metadata {\n${inside}\n  }\n}`), e => {
      assert.deepEqual([e.line, e.key], [line, key]);
      if (values) assert.deepEqual(e.values, values);
      return true;
    });
  at('squad: Pagamentos', 3, 'error.metadataValue', { name: 'squad' });
  at('squad: "A" "B"', 3, 'error.metadataValue');
  at('squad: "A",', 3, 'error.metadataValue');
  at('equipe técnica: "A"', 3, 'error.metadataKey', { name: 'equipe técnica' });
  at('a: "1"\na: "2"', 4, 'error.metadataKeyTwice', { name: 'a', line: 3 });
  at('x = web "X"', 3, 'error.metadataLine');
  at('a -> b', 3, 'error.metadataLine');
  at('b below a', 3, 'error.metadataLine');
  assert.throws(() => Arc23.parse('a = web "A" {\n metadata {\n }\n metadata {\n }\n}'), { line: 4, key: 'error.metadataTwice' });
  assert.throws(() => Arc23.parse('metadata {\n}'), { line: 1, key: 'error.metadataOutside' });
  for (const open of ['metadata { k: "x" }', 'Metadata {', 'metadata {}'])
    assert.throws(() => Arc23.parse(`a = web "A" {\n ${open}\n}`), { line: 2, key: 'error.metadataOpen' });
  assert.throws(() => Arc23.parse('a = web "A" {\n metadata {'), { line: 2, key: 'error.missingBrace' });
});

test('a box with only metadata gives the same images, in every style, and no level of its own', () => {
  const [a, b] = [WITH_METADATA, NO_METADATA].map(Arc23.parse);
  assert.deepEqual(Arc23.levelsOf(a), Arc23.levelsOf(b));
  for (const style of Object.keys(Arc23.STYLES))
    for (const level of Arc23.levelsOf(a))
      assert.equal(Arc23.renderSvg(a, level, 'auto', style), Arc23.renderSvg(b, level, 'auto', style), `${style} ${level}`);
});

const metadataOf = (src, id) => JSON.stringify(Arc23.parse(src).nodes.get(id).metadata);

test('metadata go along on copy, paste, move and change of cloud, and the braces stay right', () => {
  const api = metadataOf(WITH_METADATA, 'pay.api');
  const clip = Arc23.copyBoxes(WITH_METADATA, ['pay.api']),
    pasted = Arc23.pasteBoxes(WITH_METADATA, clip, 'pay');
  assert.equal(metadataOf(pasted.src, pasted.ids[0]), api);
  assert.equal(metadataOf(pasted.src, 'pay.api'), api);
  // into a box that only has metadata, and out to the top
  const into = Arc23.moveBox(WITH_METADATA, 'pay.api', 'pay.db');
  assert.equal(metadataOf(into.src, 'pay.db.api'), api);
  assert.equal(metadataOf(into.src, 'pay.db'), metadataOf(WITH_METADATA, 'pay.db'));
  assert.ok(into.src.indexOf('toString') < into.src.indexOf('api = '), 'metadata stay first');
  const out = Arc23.moveBox(into.src, 'pay.db.api', '');
  assert.equal(metadataOf(out.src, out.id), api);
  assert.equal(metadataOf(out.src, 'pay.db'), metadataOf(WITH_METADATA, 'pay.db'));
  const inner = Arc23.pasteBoxes(WITH_METADATA, 'x = web "X"\n', 'pay.db');
  assert.ok(inner.src.indexOf('toString') < inner.src.indexOf('x = web'), 'metadata stay first');
  const cloud = Arc23.convertCloud(WITH_METADATA, 'aws').src;
  assert.notEqual(cloud, WITH_METADATA);
  assert.equal(metadataOf(cloud, 'pay.api'), api);
});

test('adding, changing and deleting metadata writes only its lines', () => {
  const start = 'a = web "A"  // note\nb = web "B"\n';
  const added = Arc23.addMetadata(start, 'a', 'squad', ['X']);
  assert.equal(added, 'a = web "A" { // note\n  metadata {\n    squad: "X"\n  }\n}\nb = web "B"\n');
  const two = Arc23.addMetadata(added, 'a', 'tags', ['p', 'q']);
  assert.match(two, /squad: "X"\n    tags: "p", "q"\n  \}/);
  assert.match(Arc23.setMetadata(two, 'a', 'tags', ['q']), /\n    tags: "q"\n/);
  assert.match(Arc23.renameMetadata(two, 'a', 'tags', 'labels'), /\n    labels: "p", "q"\n/);
  const one = Arc23.setMetadata(two, 'a', 'squad', []);
  assert.equal(metadataOf(one, 'a'), '{"tags":["p","q"]}');
  assert.equal(Arc23.setMetadata(one, 'a', 'tags', []), 'a = web "A" { // note\n}\nb = web "B"\n');
  // the comments of the block stay, and the one of a line stays with it
  const commented = 'a = web "A" {\n  metadata {\n    // why\n    k: "1" // one\n  }\n  c = web "C"\n}';
  assert.match(Arc23.setMetadata(commented, 'a', 'k', ['2']), /k: "2"  \/\/ one/);
  assert.equal(Arc23.setMetadata(commented, 'a', 'k', []), 'a = web "A" {\n    // why\n  c = web "C"\n}');
  const framed = 'a = web "A" {\n  metadata { // of the team\n    k: "1"\n  } // end\n}';
  assert.equal(Arc23.setMetadata(framed, 'a', 'k', []), 'a = web "A" {\n  // of the team\n  // end\n}');
  // a box that was already open gets the block before what it holds
  assert.equal(
    Arc23.addMetadata('a = web "A" {\n  c = web "C"\n}', 'a', 'k', ['1']),
    'a = web "A" {\n  metadata {\n    k: "1"\n  }\n  c = web "C"\n}',
  );
});

// The language manual: LANGUAGE.md, LANGUAGE-AI.md and the source of both

const manual = require('./manual.js'),
  manualText = file => read(file).replace(/\r\n/g, '\n'),
  examplesOf = file => [...manualText(file).matchAll(/^```arc\n([\s\S]*?)^```$/gm)].map(m => m[1]),
  valid = text => {
    const model = Arc23.parse(text);
    Arc23.renderSvg(model, '');
    return model;
  };

test('the lists of the manuals are up to date with the code: node manual.js writes them', () => {
  assert.deepEqual(manual.FILES, ['LANGUAGE.md', 'LANGUAGE-AI.md']);
  for (const file of manual.FILES) {
    const text = manualText(file);
    assert.equal(manual.build(text), text, file);
    // as git may check it out on Windows
    const crlf = text.replace(/\n/g, '\r\n');
    assert.equal(manual.build(crlf), crlf, file + ' with CRLF');
  }
  const old = manualText('LANGUAGE.md').replace('| `cloudrun` |', '| `cloudrunn` |');
  assert.notEqual(manual.build(old), old);
});

test('no list block is missing from a manual', () => {
  assert.deepEqual(Object.keys(manual.EXPECTED_LISTS), manual.FILES);
  for (const file of manual.FILES) {
    const text = manualText(file),
      expected = manual.EXPECTED_LISTS[file];
    assert.deepEqual(manual.listsOf(text), expected, file);
    // the check sees a block taken out whole, or left without its end
    for (const name of expected) {
      const block = new RegExp(`<!-- list:${name} -->[\\s\\S]*?<!-- /list -->`),
        end = new RegExp(`(<!-- list:${name} -->[\\s\\S]*?)<!-- /list -->`);
      for (const broken of [text.replace(block, ''), text.replace(end, '$1')])
        assert.notDeepEqual(manual.listsOf(broken), expected, `${file}: ${name}`);
    }
  }
});

test('LANGUAGE.html is up to date with LANGUAGE.md: node manual.js writes it', () => {
  const source = manualText('LANGUAGE.md');
  assert.equal(manualText('LANGUAGE.html'), manual.page(source));
  // as git may check it out on Windows
  assert.equal(manual.page(source.replace(/\n/g, '\r\n')), manual.page(source));
  assert.notEqual(manual.page(source.replace('## Comments', '## Notes')), manual.page(source));
});

test('the page of the manual has what the Markdown has, escaped', () => {
  const html = manual.page(
    [
      '# A <title> & more',
      '',
      'Some **bold** text, `a < b && "c"`, a [link](#part-two) and 1 < 2 & 3,',
      'on two lines.',
      '',
      '<!-- list:words -->',
      '',
      '## Part two',
      '',
      '- one `-->` item',
      '- **two**',
      '',
      '### Part two',
      '',
      '| Head | `<x>` |',
      '| --- | --- |',
      '| a & b | **c** |',
      '',
      '```arc',
      'a = web "<script>" // & **not bold** [no](link)',
      '',
      '## not a heading',
      '```',
    ].join('\n'),
  );
  for (const part of [
    '<title>A &lt;title&gt; &amp; more</title>',
    '<h1 id="a-title--more">A &lt;title&gt; &amp; more</h1>',
    '<p>Some <strong>bold</strong> text, <code>a &lt; b &amp;&amp; &quot;c&quot;</code>, a <a href="#part-two">link</a> and 1 &lt; 2 &amp; 3, on two lines.</p>',
    '<li><a href="#part-two">Part two</a></li>',
    '<li class="sub"><a href="#part-two-1">Part two</a></li>',
    '<h2 id="part-two">Part two</h2>',
    '<li>one <code>--&gt;</code> item</li>\n<li><strong>two</strong></li>',
    '<thead><tr><th>Head</th><th><code>&lt;x&gt;</code></th></tr></thead>',
    '<tr><td>a &amp; b</td><td><strong>c</strong></td></tr>',
    '<pre><code>a = web &quot;&lt;script&gt;&quot; // &amp; **not bold** [no](link)\n\n## not a heading</code></pre>',
    'prefers-color-scheme: dark',
  ])
    assert.ok(html.includes(part), part);
  assert.ok(!html.includes('<script>') && !html.includes('list:words'));
});

test('the page of the manual has every example, section and link of LANGUAGE.md, and nothing from outside', () => {
  const source = manualText('LANGUAGE.md'),
    html = manualText('LANGUAGE.html'),
    escaped = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  for (const example of examplesOf('LANGUAGE.md')) assert.ok(html.includes(`<pre><code>${escaped(example.trimEnd())}</code></pre>`), example);
  const ids = [...html.matchAll(/ id="([^"]*)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal([...html.matchAll(/<h[23] /g)].length, source.replace(/^```[\s\S]*?^```$/gm, '').match(/^##+ /gm).length);
  for (const [, id] of html.matchAll(/href="#([^"]*)"/g)) assert.ok(ids.includes(id), id);
  for (const [, id] of source.matchAll(/\]\(#([^)]*)\)/g)) assert.ok(ids.includes(id), id);
  // no Markdown left in the text
  assert.doesNotMatch(html.replace(/<pre>[\s\S]*?<\/pre>|<code>[^<]*<\/code>/g, ''), /\*\*|`|\]\(|^\||^#/m);
  assert.doesNotMatch(html, /<(script|link|img)\b|url\(|@import/);
});

test('every example of the manuals is a valid model', () => {
  for (const file of manual.FILES) {
    const examples = examplesOf(file);
    assert.ok(examples.length, file);
    for (const example of examples) assert.doesNotThrow(() => valid(example), example);
    // no other kind of block, which nothing would check
    assert.equal(manualText(file).match(/^```/gm).length, examples.length * 2, file);
  }
  const lines = [...manualText('LANGUAGE.md').matchAll(/\| `([a-z0-9]+ = [^`]+)` \|$/gm)].map(m => m[1]);
  assert.equal(lines.length, Object.keys(Arc23.ICONS).length);
  for (const line of lines) assert.doesNotThrow(() => valid(line), line);
});

test('the short manual for an AI fits in one message and names every type', () => {
  const text = manualText('LANGUAGE-AI.md');
  assert.ok(text.split(/\s+/).filter(Boolean).length <= 1500);
  const listed = new Set([...text.matchAll(/^- ([a-z0-9][a-z0-9, ]*):/gm)].flatMap(m => m[1].split(', ')));
  assert.deepEqual([...listed].sort(), Object.keys(Arc23.ICONS).sort());
});

test('the source of the manuals describes every word, type and template, in both languages', () => {
  const { words, kinds, templates, describedAs, kindInfo } = Arc23.REFERENCE;
  for (const kind of Object.keys(Arc23.ICONS)) assert.ok(kindInfo(kind), kind);
  for (const kind in kinds) assert.ok(kind in Arc23.ICONS && !Arc23.PRODUCTS[kind]?.like, kind);
  for (const side of Object.values(Arc23.SIDE_KEYWORDS)) assert.ok(words.some(w => w.word === side), side);
  for (const language of ['en', 'pt'])
    for (const key of [
      ...words.map(w => 'word.' + w.word),
      ...Object.keys(Arc23.ICONS).map(k => 'about.' + describedAs(k)),
      ...templates.map(t => 'template.' + t.name),
    ])
      assert.ok(TEXTS[language][key], `${language} ${key}`);
  assert.deepEqual(templates.map(t => t.name), ['sys', 'svc', 'link', 'metadata']);
  const inside = { link: t => `from = service "A"\nto = service "B"\n${t}`, metadata: t => `a = service "A" {\n${t}\n}` };
  for (const t of templates) assert.doesNotThrow(() => valid((inside[t.name] || (x => x))(t.text)), t.name);
});

test('the error of a name that is not defined says what was expected', () => {
  for (const text of ['a = web "Shop"\na -> Shop', 'a = web "A"\na -> c']) {
    const e = errorOf(text);
    assert.match(e.m, /is not defined\. Declare .*title.*capitals.*path/);
    assert.equal(translate('en', e.key, e.values), e.m);
    assert.match(translate('pt', e.key, e.values), /não foi definido\. Declare .*título.*maiúsculas.*caminho/);
  }
  // the editor gives the same message when the box it moves is gone
  assert.throws(
    () => Arc23.moveBox('a = web "A"', 'zz', ''),
    e => e.key === 'error.undefined' && translate('en', e.key, e.values) === e.m,
  );
});

test('the manual lists every error of the core, and no other', () => {
  for (const [file, errors] of Object.entries(manual.ERRORS)) {
    const used = new Set([...read('src/' + file).matchAll(/'(error\.\w+)'/g)].map(m => m[1]));
    assert.deepEqual(Object.keys(errors).sort(), [...used].sort(), file);
  }
});

const errorOf = text => {
  try {
    Arc23.parse(text);
  } catch (e) {
    return e;
  }
  assert.fail('no error: ' + text);
};

test('each error says its line, what is wrong and what was expected, in both languages', () => {
  const box = 'a = service "A"\n';
  for (const [text, key, line] of [
    ['a = service "A" {\n  metadata {\n    squad: "X" }\n}', 'error.metadataClose', 3],
    ['a = service "A" {\n  metadata {\n    : "1"\n  }\n}', 'error.metadataNoKey', 3],
    ['title “Store”', 'error.curlyQuotes', 1],
    [box + '{', 'error.braceAlone', 2],
    ['a = service "A" { }', 'error.braceClose', 1],
    [box + 'a -> a calls', 'error.linkLine', 2],
    [box + 'a => b', 'error.linkLine', 2],
    [box + 'a → b', 'error.linkLine', 2],
    ['a = service "A" {\n  metadata = {\n  }\n}', 'error.metadataOpen', 2],
    ['a = service "A" {\n  metadata: {\n  }\n}', 'error.metadataOpen', 2],
    ['a = service "A" {\n  metadata\n  {\n  }\n}', 'error.metadataOpen', 2],
    ['a = service "A"\n{\n}', 'error.braceAlone', 2],
    ['a = service "A" {\n  metadata {\n    squad: “X”\n  }\n}', 'error.curlyQuotes', 3],
    ['a = service "A" {\n  metadata {\n    “squad”: "X"\n  }\n}', 'error.curlyQuotes', 3],
    ['a = web "A"\nb = web "B"\nc = web "C"\nc below a\nc below b', 'error.hintTwice', 5],
    ['a = web "A"\nb = web "B"\nc = web "C"\nc below a\nc right-of b', 'error.hintSides', 5],
    ['api gateway = apigee "G"', 'error.boxName', 1],
    ['a = service A', 'error.boxLine', 1],
    ['title Store', 'error.titleLine', 1],
    ['direction up', 'error.directionLine', 1],
    [box + 'a under a below', 'error.hintLine', 2],
    ['hello', 'error.unreadable', 1],
    [box + '}', 'error.extraBrace', 2],
    ['a = service "A" {\n', 'error.missingBrace', 2],
    [box + 'a = service "B"', 'error.duplicateName', 2],
    [box + 'a -> b', 'error.undefined', 2],
    [box + 'a below a', 'error.relativeSelf', 2],
    ['o = service "O"\ns = system "S" {\n  a = service "A"\n  a below o\n}', 'error.innerOuter', 4],
  ]) {
    const e = errorOf(text);
    assert.deepEqual([e.key, e.line], [key, line], text);
    // boxes separated by commas are advised only when the side is the same
    if (key === 'error.hintSides') assert.doesNotMatch(e.m, /comma/);
    // the message of the core is the English one, with its values in place
    for (const language of ['en', 'pt']) assert.ok(!/\{\w+\}/.test(translate(language, e.key, e.values)), key);
    assert.equal(translate('en', e.key, e.values), e.m, key);
  }
});

test('every decision that is cited exists in ADRs.md, and they are numbered in sequence', () => {
  const numbers = [...read('ADRs.md').matchAll(/^## (\d+)\. /gm)].map(m => Number(m[1]));
  assert.deepEqual(
    numbers,
    numbers.map((_, i) => i + 1),
  );
  const filesIn = p => {
    if (!fs.existsSync(p)) return [];
    if (!fs.statSync(p).isDirectory()) return /\.(md|js|html|css|yml)$/.test(p) ? [p] : [];
    return fs
      .readdirSync(p)
      .filter(f => !['node_modules', 'test-results', 'playwright-report', 'reference', 'worktrees'].includes(f))
      .flatMap(f => filesIn(path.join(p, f)));
  };
  // what is outside this folder is not in the zip
  const outside = ['README.md', 'AGENTS.md', '.claude', '.github', 'tests'].map(f => path.join(__dirname, '..', f));
  let cited = 0;
  for (const file of [__dirname, ...outside].flatMap(filesIn))
    for (const [citation, list] of fs
      .readFileSync(file, 'utf8')
      .matchAll(/\b(?:decisions?\s+|ADRs?[\s-]+#?)(\d+(?:(?:\s*,\s*|\s+and\s+|\s+to\s+)\d+)*)/gi))
      for (const n of list.match(/\d+/g).map(Number)) {
        assert.ok(numbers.includes(n), `${path.relative(__dirname, file)}: "${citation}" cites no decision`);
        cited++;
      }
  assert.ok(cited > 0, 'no decision is cited anywhere: the search is wrong');
});

// ---------- names and their blocks

test('lookup stops at the nearest first path segment, even if the rest is missing', () => {
  const source = `outer = system "Outer" {
  api = service "API" {
    leaf = component "Leaf"
  }
  local = system "Local" {
    api = service "Local API"
    worker = service "Worker"
    worker -> api.leaf
  }
}`;
  const error = errorOf(source);
  assert.strictEqual(error.key, 'error.nameElsewhere');
  assert.deepStrictEqual(error.values.paths, ['outer.api.leaf']);
});

test('names in other blocks need paths and suggestions are the three shortest reachable paths', () => {
  const source = ['longblock', 'x', 'mid', 'anotherlonger'].map(name => `${name} = system "S" {\n  api = service "API"\n}`).join('\n') + '\nstart = service "Start"\nstart -> api';
  const error = errorOf(source);
  assert.deepStrictEqual(error.values, { name: 'api', block: 'Overview', paths: ['x.api', 'mid.api', 'longblock.api'] });
  assert.strictEqual(error.key, 'error.nameElsewhere');
});

test('the suggestions of a name are joined with "or", in both languages', () => {
  const e = errorOf('x = system "X" {\n  api = service "A"\n}\nmid = system "M" {\n  api = service "B"\n}\nx -> api');
  assert.strictEqual(e.m, '"api" is not in "Overview". Did you mean x.api or mid.api?');
  assert.strictEqual(translate('en', e.key, e.values), e.m);
  assert.strictEqual(translate('pt', e.key, e.values), '"api" não está em "Overview". Você quis dizer x.api ou mid.api?');
});

test('shortest names resolve with the same shadowing rules and return null if hidden', () => {
  const model = Arc23.parse(`root = system "Root" {
  api = service "Outer" {
    leaf = component "Leaf"
  }
  inner = system "Inner" {
    api = service "Inner API"
  }
}
api = service "Top"`);
  assert.strictEqual(model.shortName('root.api.leaf', 'root'), 'api.leaf');
  assert.strictEqual(model.shortName('root.api.leaf', 'root.inner'), 'root.api.leaf');
  assert.strictEqual(model.shortName('api', 'root.inner'), null);
  assert.strictEqual(Arc23.findName(model.nodes, 'api.leaf', 'root.inner'), null);
  assert.strictEqual(Arc23.shortestName(model.nodes, 'root.api.leaf', 'root.inner'), 'root.api.leaf');
});

test('unreachable boxes are not suggested and unknown names identify the scope', () => {
  const source = `api = service "Top"
root = system "Root" {
  api = service "Local"
  worker = service "Worker"
  worker -> missing
}`;
  const error = errorOf(source);
  assert.deepStrictEqual(error.values, { name: 'missing', block: 'root' });
  assert.strictEqual(error.key, 'error.undefined');
  const hidden = errorOf(`api = service "Top" {
  leaf = component "Leaf"
}
root = system "Root" {
  api = service "Local"
  worker = service "Worker"
  worker -> leaf
}`);
  assert.strictEqual(hidden.key, 'error.undefined');
  assert.deepStrictEqual(hidden.values, { name: 'leaf', block: 'root' });
});

test('moving reports the block of an undefined source or destination', () => {
  const source = 'title "Diagram"\nroot = system "Root"\nworker = service "Worker"';
  for (const [id, to, name, block] of [
    ['missing', '', 'missing', 'Diagram'],
    ['root.missing', '', 'root.missing', 'root'],
    ['worker', 'root.missing', 'root.missing', 'root'],
    ['worker', 'missing', 'missing', 'Diagram'],
  ]) {
    assert.throws(() => Arc23.moveBox(source, id, to), error => {
      assert.strictEqual(error.key, 'error.undefined');
      assert.deepStrictEqual(error.values, { name, block });
      assert.strictEqual(error.m, `"${name}" is not defined. Declare the box as name = type "Title", or use the name of the box, not its title, with the same capitals and, if needed, its path, like store.api. Block: "${block}"`);
      return true;
    });
  }
});

test('moving rewrites a path when a nearer first segment hides it', () => {
  const source = `root = system "Root" {
  api = system "Outer API" {
    leaf = service "Leaf"
  }
  group = system "Group" {
    api = service "Local API"
  }
  worker = service "Worker" {
    child = service "Child"
    child -> api.leaf
  }
}`;
  const moved = Arc23.moveBox(source, 'root.worker', 'root.group');
  const result = Arc23.parse(moved.src);
  assert.deepStrictEqual([result.rels[0].a, result.rels[0].b], ['root.group.worker.child', 'root.api.leaf']);
  assert.match(moved.src, /child -> root\.api\.leaf/);
});

test('moving finds a free name beyond 49 occupied candidates', () => {
  const children = Array.from({ length: 49 }, (_, i) => `  item${i ? i + 1 : ''} = service "Existing ${i}"`).join('\n');
  const source = `item = service "Moved"\ntarget = system "Target" {\n${children}\n}`;
  const moved = Arc23.moveBox(source, 'item', 'target');
  assert.strictEqual(moved.id, 'target.item50');
  assert.strictEqual(Arc23.parse(moved.src).nodes.get(moved.id).title, 'Moved');
});

test('moving preserves an old-block connection by putting it at a scope that reaches both endpoints', () => {
  const source = `a = system "A" {
  b = service "Local B"
  item = service "Item"
  b -> item "Uses"
}
b = system "Other B" {
  dest = system "Destination"
}`;
  const moved = Arc23.moveBox(source, 'a.item', 'b.dest');
  const relation = Arc23.parse(moved.src).rels[0];
  assert.deepStrictEqual([relation.a, relation.b, relation.scope, relation.label], ['a.b', 'b.dest.item', '', 'Uses']);
});

test('moving refuses an unreachable homonym and leaves the input unchanged', () => {
  const source = `api = service "Top API"
worker = service "Worker" {
  child = service "Child"
  child -> api
}
root = system "Root" {
  api = service "Local API"
}`;
  let error;
  try { Arc23.moveBox(source, 'worker', 'root'); } catch (e) { error = e; }
  assert.ok(error);
  assert.strictEqual(error.key, 'error.moveNameConflict');
  assert.deepStrictEqual(error.values, { target: 'api', shadow: 'root.api' });
  assert.strictEqual(error.m, 'could not move this box: "api" is hidden by "root.api". Rename one of these boxes and try again');
  assert.strictEqual(Arc23.parse(source).rels[0].b, 'api');
  assert.match(source, /child -> api/);
});

test('moving reports the shadowed first segment rather than its nested target', () => {
  const source = `s = system "Root" {
  b = service "Target"
}
worker = service "Worker" {
  child = service "Child"
  child -> s.b
}
root = system "Destination" {
  s = service "Shadow"
}`;
  assert.throws(() => Arc23.moveBox(source, 'worker', 'root'), error => {
    assert.strictEqual(error.key, 'error.moveNameConflict');
    assert.deepStrictEqual(error.values, { target: 's', shadow: 'root.s' });
    assert.strictEqual(error.m, 'could not move this box: "s" is hidden by "root.s". Rename one of these boxes and try again');
    return true;
  });
});

test('copying chooses a free name when a renamed box would be hidden inside another copy', () => {
  const source = `s = system "S" {
  a = system "First" {
    a2 = service "Shadow"
    child = service "Child"
    child -> t.a
  }
}
t = system "T" {
  a = service "Second"
}`;
  const copied = Arc23.copyBoxes(source, ['s.a', 't.a']);
  const result = Arc23.parse(copied);
  assert.strictEqual(result.rels[0].a, 'a.child');
  assert.strictEqual(result.nodes.get(result.rels[0].b).title, 'Second');
  assert.strictEqual(result.rels[0].b, 'a3');
});

test('copying resolves multiple shadowed names and drops references outside the selection', () => {
  const source = `s = system "S" {
  a = system "First" {
    a2 = service "Shadow 2"
    a3 = service "Shadow 3"
    child = service "Child"
    child -> t.a
    child -> u.a
    child -> outside
  }
}
t = system "T" {
  a = service "Second"
}
u = system "U" {
  a = service "Third"
}
outside = service "Outside"`;
  const result = Arc23.parse(Arc23.copyBoxes(source, ['s.a', 't.a', 'u.a']));
  assert.deepStrictEqual(result.rels.map(r => [r.a, r.b]), [['a.child', 'a4'], ['a.child', 'a5']]);
  assert.deepStrictEqual(result.rels.map(r => result.nodes.get(r.b).title), ['Second', 'Third']);
});

test('pasting picks a free name when a new box would hide an existing top-level reference', () => {
  const source = `api = service "Top API"
root = system "Root" {
  worker = service "Worker"
  worker -> api
}`;
  const pasted = Arc23.pasteBoxes(source, 'api = service "New API"\n', 'root');
  assert.deepStrictEqual(pasted.ids, ['root.api2']);
  assert.strictEqual(Arc23.parse(pasted.src).rels[0].b, 'api');
});

test('pasting an external box avoids a name hidden at the destination', () => {
  const source = `s = system "S" {
  m = web "Local"
  k = web "Target"
}`;
  const clip = 'j = web "J"\nm = external "Outside"\nj -> m\n';
  const pasted = Arc23.pasteBoxes(source, clip, 's.k');
  assert.deepStrictEqual(pasted.ids, ['s.k.j', 'm2']);
  const result = Arc23.parse(pasted.src);
  assert.deepStrictEqual([result.rels[0].a, result.rels[0].b], ['s.k.j', 'm2']);
});

test('pasting retries a free top-level name hidden inside another pasted box', () => {
  const source = 'api = external "Existing"\ns = system "S"';
  const clip = `api = external "Pasted"
worker = service "Worker" {
  api2 = service "Local"
  child = service "Child"
  child -> api
}`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  assert.deepStrictEqual(pasted.ids, ['api3', 's.worker']);
  const relation = Arc23.parse(pasted.src).rels[0];
  assert.deepStrictEqual([relation.a, relation.b], ['s.worker.child', 'api3']);
});

test('pasting renames a shadow inside an external box to reach the destination', () => {
  const source = 's = system "Destination"';
  const clip = `ex = external "External" {
  s = service "Shadow"
  child = service "Child"
  child -> b
}
b = service "Target"`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  const result = Arc23.parse(pasted.src);
  assert.strictEqual(result.nodes.get('ex.s2').title, 'Shadow');
  assert.deepStrictEqual([result.rels[0].a, result.rels[0].b], ['ex.child', 's.b']);
});

test('pasting preserves nested references, hints, comments and existing links when renaming shadows', () => {
  const source = `global = service "Global"
s = system "Destination" {
  old = service "Old"
  other = service "Other"
  old -> other "Existing" // existing link
  old -> global "External existing" // external existing link
  old right-of other // existing hint
}`;
  const clip = `ex = external "External" { // external comment
  s = system "Shadow" { // shadow comment
    leaf = service "Leaf"
  }
  s2 = service "Reserved"
  group = system "Group" {
    s = service "Inner shadow"
    child = service "Child"
    child -> b "Nested link" // link comment
    s right-of child // hint comment
  }
  s -> group.child "Shadow link"
  group.child -> s.leaf "Leaf link" // leaf comment
  s right-of group, s2 own-row // outer hint
}
b = service "Target"`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  const result = Arc23.parse(pasted.src);
  assert.deepStrictEqual(pasted.ids, ['ex', 's.b']);
  assert.strictEqual(result.nodes.get('ex.s4.leaf').title, 'Leaf');
  assert.strictEqual(result.nodes.get('ex.group.s3').title, 'Inner shadow');
  assert.deepStrictEqual(result.rels.map(r => [r.a, r.b, r.label]), [
    ['s.old', 's.other', 'Existing'],
    ['s.old', 'global', 'External existing'],
    ['ex.group.child', 's.b', 'Nested link'],
    ['ex.s4', 'ex.group.child', 'Shadow link'],
    ['ex.group.child', 'ex.s4.leaf', 'Leaf link'],
  ]);
  assert.deepStrictEqual(result.hints.map(h => [h.x, h.y, h.ys, h.side, h.own, h.scope]), [
    ['s.old', 's.other', [], 'right', false, 's'],
    ['ex.group.s3', 'ex.group.child', [], 'right', false, 'ex.group'],
    ['ex.s4', 'ex.group', ['ex.s2'], 'right', true, 'ex'],
  ]);
  for (const comment of ['external comment', 'shadow comment', 'link comment', 'hint comment', 'outer hint', 'existing link', 'existing hint'])
    assert.ok(pasted.src.includes('// ' + comment));
});

test('pasting rewrites references rather than relying on a globally unique suffix', () => {
  const source = `root = system "Root" {
  worker = service "Worker"
}`;
  const clip = `service = system "Service" {
  api = service "API"
}
web = service "Web"
web -> service.api`;
  const pasted = Arc23.pasteBoxes(source, clip, 'root');
  const result = Arc23.parse(pasted.src);
  assert.deepStrictEqual([result.rels[0].a, result.rels[0].b], ['root.web', 'root.service.api']);
  assert.match(pasted.src, /web -> service\.api/);
});

function scopeEditor(text, model, level = 's') {
  const source = { value: text }, notices = [], state = { model, level, scene: { nodes: [], horizontal: true }, selection: null };
  const editor = {
    state, source, toast: f => notices.push(f()), smoothly: f => f(),
    selectedArrow: () => state.model.rels.find(r => r.line === state.selection?.line),
    sceneBox: id => ({ id, title: id, ext: false }), drawOverlay() {}, update() {}, canEdit: () => true,
    sourceLines: () => source.value.split('\n'), writeLines: lines => { source.value = lines.join('\n'); },
    trailingComment: l => l.includes('//') ? l.slice(l.indexOf('//')) : '',
    quoted: (label, tech) => (label ? ` "${label}"` : '') + (tech ? ` "${tech}"` : ''),
    clearSelection: () => { state.selection = null; }, select: selection => { state.selection = selection; },
    t: (key, values) => ({ key, values }), setMode() {}, renderPanel() {},
    $: () => ({}), DIRECTIONS: [], ask() {},
  };
  const Arc23 = { editor, SIDE_KEYWORDS: { right: 'right-of' }, slotBeside() {} };
  for (const file of ['canvas/connections.js', 'canvas/positions.js'])
    vm.runInNewContext(read('src/editor/' + file), { Arc23 });
  return { editor, state, source, notices };
}

function scopeModel() {
  const nodes = new Map([
    ['s', { title: 'S', lineIndex: 0, endIndex: 3 }],
    ['s.a', { title: 'A' }], ['s.b', { title: 'B' }],
    ['outside', { title: 'Outside' }], ['s.outside', { title: 'Outside' }],
  ]);
  return { nodes, hints: [], directions: new Map(), rels: [], shortName: (id, scope) => scope === 's' && id === 'outside' ? null : scope === 's' && id.startsWith('s.') ? id.slice(2) : id };
}

test('moving an endpoint relocates an unreachable relation and keeps its data', () => {
  const model = scopeModel();
  model.rels.push({ line: 3, scope: 's', a: 's.a', b: 's.b', ra: 'a', rb: 'b', dash: true, label: 'sends', tech: 'HTTPS' });
  const { editor, state, source } = scopeEditor('s = system "S" {\n  a = system "A"\n  a --> b "sends" "HTTPS"  // keep\n}', model);
  state.selection = { type: 'arrow', line: 3 };
  editor.moveEnd('b', 'outside');
  assert.match(source.value, /^s = system "S" \{\n  a = system "A"\n\}\n\ns\.a --> outside "sends" "HTTPS"  \/\/ keep\n$/);
  assert.strictEqual(state.selection.line, 5);
});

test('refining a group keeps the selected line correct when only one relation moves to the Overview', () => {
  const model = scopeModel();
  const first = { line: 3, scope: 's', a: 's', b: 's.a', ra: 's', rb: 'a', dash: false, label: 'one', tech: '' };
  const second = { line: 5, scope: '', a: 's', b: 's.b', ra: 's', rb: 's.b', dash: true, label: 'two', tech: '' };
  model.rels.push(first, second);
  const text = '// heading\ns = system "S" {\n  s -> a "one" // first\n}\ns --> s.b "two" // second\n';
  const { editor, state, source } = scopeEditor(text, model);
  editor.refineLink('s', 'outside', [second, first]);
  assert.strictEqual(source.value, '// heading\ns = system "S" {\n}\noutside --> s.b "two"  // second\noutside -> s.a "one"  // first\n');
  assert.strictEqual(state.selection.line, 4);
});

test('unreachable position leaves source unchanged and identifies the colliding paths', () => {
  const text = 's = system "S" {\n}', model = scopeModel();
  const { editor, source, notices } = scopeEditor(text, model);
  editor.placeBeside('s.a', 'right', 'outside', [], false);
  assert.strictEqual(source.value, text);
  assert.strictEqual(notices[0].key, 'msg.positionNameConflict');
  assert.match(notices[0].values.boxes, /outside/);
  assert.match(notices[0].values.boxes, /s\.outside/);
});

test('an unreachable descendant identifies both same-named boxes', () => {
  const text = 's = system "S" {\n}', model = scopeModel();
  model.nodes.set('a', { title: 'A' });
  model.nodes.set('a.x', { title: 'X' });
  model.nodes.set('s.a', { title: 'A' });
  model.shortName = (id, scope) => id === 'a.x' && scope === 's' ? null : id;
  const { editor, source, notices } = scopeEditor(text, model);
  editor.placeBeside('s.a', 'right', 'a.x', [], false);
  assert.strictEqual(source.value, text);
  assert.deepStrictEqual(notices[0].values.boxes.split(', ').sort(), ['a', 's.a']);
});

test('a reachable position is written', () => {
  const { editor, source } = scopeEditor('s = system "S" {\n}', scopeModel());
  editor.placeBeside('s.a', 'right', 's.b', [], false);
  assert.match(source.value, /a right-of b/);
});

test('a root relation before the title and definitions remains valid', () => {
  const model = Arc23.parse('s.a -> s.b\n\n// heading\ntitle "Example"\ns = system "S" {\n  a = system "A"\n  b = system "B"\n}\n');
  assert.strictEqual(model.title, 'Example');
  assert.strictEqual(model.rels[0].a, 's.a');
  assert.strictEqual(model.rels[0].b, 's.b');
});

test('detailing moves the old relation while retaining its text and kind', () => {
  const model = scopeModel();
  model.nodes.set('s.b.inner', { title: 'Inner' });
  model.shortName = (id, scope) => scope === 's' && id === 's.b.inner' ? null : id;
  model.rels.push({ line: 2, scope: 's', a: 's.a', b: 's.b', ra: 'a', rb: 'b', label: 'works', tech: 'HTTP', dash: true });
  const { editor, source, state } = scopeEditor('s = system "S" {\n  a --> b "works" "HTTP"\n}\n', model);
  editor.connect('s.a', 's.b.inner');
  assert.strictEqual(source.value, 's = system "S" {\n}\n\ns.a --> s.b.inner "works" "HTTP"\n');
  assert.strictEqual(state.selection.line, 4);
});

// the parts of the editor that write names, over the real core and a page that does nothing
function textEditor(text, id = null, level = '') {
  const events = {}, notices = [], source = { value: text }, meta = { dataset: {} };
  const panel = { addEventListener: (name, fn) => { events[name] = fn; }, querySelector: () => meta };
  const state = { model: Arc23.parse(text), level, scene: { nodes: [] }, newBox: id, selection: id && { type: 'box', id } };
  const editor = {
    state, source, $: () => panel, onLanguage() {}, parentId: id => id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '',
    t: (key, values) => ({ key, values }), toast: fn => notices.push(fn()), kindName: () => 'Service', select: s => { state.selection = s; },
    smoothly: f => f(), drawOverlay() {}, sceneBox: id => ({ id }), selectedArrow: () => state.model.rels.find(r => r.line === state.selection?.line),
    canEdit: () => true, setMode() {}, replaceSource: text => { source.value = text; },
    update: () => { state.model = Arc23.parse(source.value); }, settleDrawing: () => { editor.update(); return true; },
  };
  const context = { Arc23: { ...Arc23, editor }, clearTimeout, setTimeout };
  for (const file of ['code/edit.js', 'canvas/connections.js', 'panels/panel.js']) vm.runInNewContext(read('src/editor/' + file), context);
  return { editor, state, source, notices, change: () => events.change({ target: { id: 'box-title', matches: () => false } }) };
}

test('new connection falls back to full paths at overview', () => {
  const text = '// heading\ns = system "S" {\n  a = system "A"\n}\no = system "O" {\n  a = system "A"\n}\n';
  const { editor, source, state } = textEditor(text, null, 's');
  editor.connect('s.a', 'o.a');
  assert.strictEqual(source.value, text + '\ns.a -> o.a\n');
  assert.deepStrictEqual(state.model.rels.map(r => [r.a, r.b]), [['s.a', 'o.a']]);
  assert.strictEqual(state.selection.line, state.model.rels[0].line);
});

test('renaming qualifies a shadowed reference instead of changing its target', () => {
  const text = 's = system "S" {\n  a = system "A"\n  inner = system "Inner" {\n    temp = system "A"\n    x = system "X"\n    a --> x "sends" "HTTPS" // keep\n  }\n}\n';
  const { source, state, change } = textEditor(text, 's.inner.temp');
  change();
  assert.match(source.value, /s\.a --> x "sends" "HTTPS" \/\/ keep/);
  assert.strictEqual(state.model.rels[0].a, 's.a');
  assert.strictEqual(state.newBox, 's.inner.a');
});

test('renaming takes the next free name when the first would hide a reference, and keeps the title', () => {
  const text = 'a = system "A"\ns = system "S" {\n  temp = system "A"\n  x = system "X"\n  a -> x "sends"\n}\n';
  const { source, state, notices, change } = textEditor(text, 's.temp');
  change();
  assert.strictEqual(source.value, text.replace('temp =', 'a2 ='));
  assert.strictEqual(state.newBox, 's.a2');
  assert.deepStrictEqual(state.model.rels.map(r => [r.a, r.b]), [['a', 's.x']]);
  assert.deepStrictEqual(notices, []);
});

test('renaming also keeps a reference to what is inside the box that would be hidden', () => {
  const text = 'outside = system "Outside" {\n  child = system "Child"\n}\ns = system "S" {\n  temp = system "Outside"\n  x = system "X"\n  outside.child -> x\n}\n';
  const { source, change } = textEditor(text, 's.temp');
  change();
  assert.strictEqual(source.value, text.replace('temp =', 'outside2 ='));
});

test('renaming a box with descendants and references updates their paths', () => {
  const text = 'temp = system "New" {\n  child = system "Child"\n}\nx = system "X"\ntemp.child -> x "uses"\n';
  const { source, state, change } = textEditor(text, 'temp');
  change();
  assert.match(source.value, /new\.child -> x "uses"/);
  assert.strictEqual(state.model.rels[0].a, 'new.child');
  assert.strictEqual(state.newBox, 'new');
});

test('position references, including duplicates, retain their targets and formatting', () => {
  const text = 's = system "S" {\n  a = system "A"\n  inner = system "Inner" {\n    temp = system "A"\n    x = system "X"\n    y = system "Y"\n    a right-of x, x, y own-row // keep\n  }\n}\n';
  const { source, state, editor } = textEditor(text, 's.inner.temp'),
    renamed = editor.renamedBoxLines(state.model.nodes.get('s.inner.temp'), 'a').join('\n');
  assert.strictEqual(source.value, text);
  assert.match(renamed, /s\.a right-of x, x, y own-row \/\/ keep/);
  const hint = Arc23.parse(renamed).hints[0];
  assert.strictEqual(hint.x, 's.a');
  assert.strictEqual(hint.y, 's.inner.x');
  assert.strictEqual(hint.ys[0], 's.inner.y');
});

test('a new box takes a name that no connection or position already uses for another box', () => {
  for (const line of ['w -> service', 'service -> w', 'w -> service.api', 'service right-of web', 'service right-of web, bank']) {
    const text = `service = system "Service" {\n  api = service "API"\n}\nweb = web "Web"\nbank = system "Bank"\ns = system "S" {\n  w = web "W"\n  ${line}\n}\n`,
      { editor, state, source } = textEditor(text, null, 's'),
      reached = m => [...m.rels.flatMap(r => [r.a, r.b]), ...m.hints.flatMap(h => [h.x, h.y, ...h.ys])],
      before = reached(state.model);
    editor.addBox('service');
    assert.ok(state.model.nodes.has('s.service2'), line);
    assert.ok(!state.model.nodes.has('s.service'), line);
    assert.deepStrictEqual(reached(state.model), before, line);
    assert.ok(source.value.includes('  ' + line + '\n'), line);
  }
  // a path that only passes by the name does not take it
  const { editor, state } = textEditor('s = system "S" {\n  w = web "W"\n}\nt = system "T" {\n  service = service "X"\n}\ns.w -> t.service\n', null, 's');
  editor.addBox('service');
  assert.ok(state.model.nodes.has('s.service'));
});

test('the title given to a new box stays when its name would hide a reference', () => {
  const { editor, state, source, notices, change } = textEditor('api = service "API"\ns = system "S" {\n  x = service "X"\n  x -> api\n}\n', null, 's');
  editor.addBox('service');
  state.selection = { type: 'box', id: state.newBox };
  source.value = source.value.replace('"Service"', '"Api"');
  notices.length = 0;
  change();
  assert.strictEqual(state.newBox, 's.api2');
  assert.strictEqual(state.model.nodes.get('s.api2').title, 'Api');
  assert.strictEqual(state.model.rels[0].b, 'api');
  assert.deepStrictEqual(notices, []);
  // the title written again leaves the name as it is
  const text = source.value;
  change();
  assert.strictEqual(source.value, text);
});

test('a connection that leaves its block goes after the last one of the Overview, and what opens the text stays there', () => {
  const text = '// heading\ntitle "T"\nout = system "Out"\ns = system "S" {\n  out = service "Local"\n  a = service "A"\n  b = service "B"\n  a -> b "Uses"\n}\n';
  for (const [end, line] of [['', 10], ['\ns -> out "First"\n\nz = system "Z"\n', 11]]) {
    const { editor, state, source } = textEditor(text + end, null, 's');
    editor.renderPanel = () => {};
    const link = state.model.rels.find(r => r.label === 'Uses');
    state.selection = { type: 'arrow', line: link.line };
    editor.moveEnd('b', 'out');
    assert.ok(source.value.startsWith('// heading\ntitle "T"\n'));
    assert.strictEqual(source.value.split('\n')[line - 1], 's.a -> out "Uses"');
    assert.strictEqual(state.selection.line, line);
    const moved = state.model.rels.find(r => r.label === 'Uses');
    assert.deepStrictEqual([moved.a, moved.b], ['s.a', 'out']);
  }
});

test('formatting indents by block and tidies the spaces and blank lines, never what is written', () => {
  const messy = [
    '',
    '',
    '  title    "Two   spaces  = kept -> {"  ',
    'direction\t horizontal',
    '//   a comment:  a->b={   ',
    'store=system "Store"{',
    'metadata{',
    '      // inside   metadata',
    'squad:   "A  B" , "C->D"   ',
    '   }',
    '',
    '   ',
    '',
    'api =service   "API"  "a // b"   "Go"{   // note  {',
    '}',
    '          // before the end',
    '  }',
    'user = person "User"',
    'user->store   "Uses"   "HTTPS"',
    'user-->store.api   // later  -> on',
    'user   right-of   store   own-row',
    '',
    '',
    '',
  ].join('\n');
  const tidy = [
    '',
    'title "Two   spaces  = kept -> {"',
    'direction horizontal',
    '//   a comment:  a->b={',
    'store = system "Store" {',
    '  metadata {',
    '    // inside   metadata',
    '    squad: "A  B" , "C->D"',
    '  }',
    '',
    '  api = service "API" "a // b" "Go" { // note  {',
    '  }',
    '  // before the end',
    '}',
    'user = person "User"',
    'user -> store "Uses" "HTTPS"',
    'user --> store.api // later  -> on',
    'user right-of store own-row',
    '',
  ].join('\n');
  Arc23.parse(messy);
  assert.equal(Arc23.formatCode(messy), tidy);
  assert.equal(Arc23.formatCode(tidy), tidy);
  assert.equal(Arc23.formatCode(''), '');
  assert.equal(Arc23.formatCode('a = system "A"\r\n'), 'a = system "A"\n');
});

// every example and test model, also with its spaces undone
const untidy = text =>
  text
    .split('\n')
    .flatMap(line => {
      if (!line.trim()) return ['', '  ', ''];
      const parts = line.trim().split(/("[^"]*"|\/\/.*$)/);
      const code = parts.map((p, i) =>
        i % 2 ? p : p.replace(/ ?(->|-->|=) ?/g, '$1').replace(/ \{/g, '{').replace(/ /g, ' \t '),
      );
      return ['\t   ' + code.join('') + '   '];
    })
    .join('\n');

test('formatting every example and test model keeps the drawing and the JSON, and doing it twice changes nothing', () => {
  const folders = ['example', '../tests/models'].map(f => path.join(__dirname, f)).filter(f => fs.existsSync(f)),
    models = folders.flatMap(f => fs.readdirSync(f).filter(n => n.endsWith('.arc')).map(n => path.join(f, n)));
  assert.ok(models.length >= 3);
  const before = newFolder(),
    after = newFolder(),
    json = [newFolder(), newFolder()];
  const drawings = text => {
    const M = Arc23.parse(text);
    return Arc23.levelsOf(M).flatMap(level => Arc23.STYLES.map(style => Arc23.renderSvg(M, level, 'auto', style)));
  };
  // and what the editor writes by itself: the templates, where the manual puts them, and the blank model
  const inside = { link: t => `from = service "A"\nto = service "B"\n${t}`, metadata: t => `a = service "A" {\n${t}\n}` },
    blank = read('src/examples/examples.js').match(/const BLANK = (`[\s\S]*?`);/)[1],
    texts = [
      ...models.map(file => [file, fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')]),
      ...Arc23.REFERENCE.templates.map(t => [`template ${t.name}`, (inside[t.name] || (x => x))(t.text)]),
      ['BLANK', new Function('return ' + blank)()],
    ];
  texts.forEach(([file, text], i) => {
    const formatted = Arc23.formatCode(text),
      messy = untidy(text);
    assert.equal(Arc23.formatCode(formatted), formatted, file);
    assert.notEqual(messy, text, file);
    assert.equal(Arc23.formatCode(Arc23.formatCode(messy)), Arc23.formatCode(messy), file);
    // the blank lines that the mess added are as many as one
    assert.equal(Arc23.formatCode(messy), formatted, file);
    const drawn = drawings(text);
    assert.deepEqual(drawings(formatted), drawn, file);
    fs.writeFileSync(path.join(before, `${i}.arc`), messy);
    fs.writeFileSync(path.join(after, `${i}.arc`), formatted);
  });
  for (const [from, to] of [
    [before, json[0]],
    [after, json[1]],
  ])
    assert.equal(cli(from, to, '--json').status, 0);
  texts.forEach(([file], i) => assert.equal(fs.readFileSync(path.join(json[1], `${i}.json`), 'utf8'), fs.readFileSync(path.join(json[0], `${i}.json`), 'utf8'), file));
});

test('after formatting, the cursor stays on its line, after the same characters', () => {
  const from = 'a=system "A  A"{\n\n\n\n      b = service "B"   // x\n  }\n',
    to = Arc23.formatCode(from);
  const at = (text, marked) => text.indexOf(marked.replace('|', '')) + marked.indexOf('|');
  for (const [was, is] of [
    ['a|=system', 'a| = system'],
    ['a=|system', 'a =| system'],
    ['"A | A"', '"A | A"'],
    ['      |b = service', '  |b = service'],
    ['service| "B"', 'service| "B"'],
    ['"B"   |//', '"B" |//'],
  ])
    assert.equal(Arc23.samePlace(from, to, at(from, was)), at(to, is), was);
  // on a blank line that goes, to the one that stays; and back to where it was
  assert.equal(Arc23.samePlace(from, to, from.indexOf('\n\n\n\n') + 3), to.indexOf('\n\n') + 1);
  assert.equal(Arc23.samePlace(to, from, to.indexOf('b = ')), from.indexOf('b = '));
  assert.equal(Arc23.samePlace(from, to, from.length), to.length);
  // the start of a line that gains indentation stays the start
  const flat = 'a = system "A" {\nb = service "B"\n}';
  assert.equal(Arc23.samePlace(flat, Arc23.formatCode(flat), flat.indexOf('b =')), flat.indexOf('b ='));
});
