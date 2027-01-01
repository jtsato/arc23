const test = require('node:test'),
  assert = require('node:assert'),
  vm = require('node:vm'),
  { Arc23, read, filesIn, loadExports, TEXTS } = require('./helpers.js');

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
      target: { tagName: 'g', closest: at => (place === 'box' && at !== '[role="menu"]' ? box : place === 'domain' && at === '.domain' ? { dataset: { domain: 'D' } } : null) },
      preventDefault: () => (told.prevented = true),
      stopPropagation: () => (told.stopped = true),
    };
    for (const on of ['capture', 'drawing', 'page'])
      for (const { target, type, run, capture } of listeners)
        if (type === 'keydown' && !told.stopped && (capture ? 'capture' : target) === on && (on !== 'drawing' || ['box', 'domain'].includes(place))) run(event);
    return { ran: [...ran], ...told };
  };
  return { state: known.state, groups: known.SHORTCUTS, lines, help: $('shortcuts-list').innerHTML, press };
}

test('the help shows every shortcut of the table, in its order, but the ones that say why not', () => {
  const { groups, lines, help } = keyboardInNode();
  assert.deepEqual(
    [...help.matchAll(/<h3>([^<]*)<\/h3>|<p>([^<]*)<span>(.*?)<\/span><\/p>/g)].map(m => m[1] ?? [m[2], m[3].replace(/<\/kbd><kbd>/g, '+').replace(/<\/?kbd>/g, '')]),
    groups.flatMap(([group, list]) => [group, ...list.filter(l => !l.hidden).map(l => [l.does, l.keys])]),
  );
  assert.equal(lines.filter(l => !l.hidden).length, 43);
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
  for (const key of ['Ctrl+V', 'Ctrl+H', 'Alt+H', 'Ctrl+L', 'Ctrl+A', 'Alt+A', 'Alt+V', 'Ctrl+C', 'Ctrl+Shift+1', 'Alt+Shift+1', 'Ctrl+Alt+0', 'F', 'Enter', 'G']) assert.deepEqual(press(key).ran, [], key);
  for (const key of ['V', 'H', 'L', 'A', 'Esc', 'Delete', 'Ctrl+Z', 'Ctrl+S', 'Shift+1', 'Space', 'Shift+Alt+F']) assert.deepEqual(press(key, 'dialog').ran, [], key);
  for (const key of ['Shift+G', 'Ctrl+G', 'Shift+ArrowUp', 'Alt+ArrowUp']) assert.deepEqual(press(key, 'box').ran, [], key);
});

test('with only the code on the screen, the zoom keys are of the browser, and the others still work', () => {
  const { state, press } = keyboardInNode(),
    zoomKeys = ['Ctrl++', 'Ctrl+=', 'Ctrl+-', 'Ctrl+_', 'Ctrl+0'].flatMap(key => [key, key.replace('Ctrl', 'Meta')]);
  for (const mode of ['code', 'both', 'diagram']) {
    state.screenMode = mode;
    for (const key of zoomKeys) {
      const { ran, prevented } = press(key);
      assert.deepEqual([ran.length, prevented], mode === 'code' ? [0, false] : [1, true], `${key} in ${mode}`);
    }
    for (const key of ['Shift+1', 'Shift+2', 'Ctrl+K', 'Ctrl+B', 'Ctrl+Z', 'Ctrl+S']) assert.equal(press(key).ran.length, 1, `${key} in ${mode}`);
  }
});

// How many times each file of the editor listens to the keyboard. The table of shortcuts names most of these files; for the
// others, why it does not. A new listener makes the test below fail: its key goes in the table, and the number changes here
const KEY_LISTENERS = {
  keyboard: [4, 'the table itself'],
  'canvas/domains': [1],
  'canvas/label': [1],
  'canvas/levels': [1, 'any key ends the way to another level, and then does what the table says'],
  'canvas/pointer': [3],
  'code/code': [3],
  'code/complete': [1],
  'panels/change-cloud': [1, 'Esc closes the panel with the focus in it'],
  'panels/context': [1, 'the keys of the drawing do nothing in the menu of the right button; it goes with the arrows of panels/toolbar'],
  'panels/linked': [2],
  'panels/list': [1, 'the arrows and Enter in a list, as in panels/menu'],
  'panels/menu': [4],
  'panels/panel': [1],
  'panels/recent': [1, 'Delete on a recent drawing, as the table says beside its own Delete'],
  'panels/toolbar': [3, 'the arrows in a list and in the toolbar, as in panels/menu; and the tip hides with the keys of the tools'],
  'panels/tour': [1, 'Tab and the arrows in the card of the tour, which is a window: the keys of the page do nothing with it open'],
};

test('no file listens to the keyboard without the table of shortcuts knowing it', () => {
  const listeners = text => (text.match(/(['"`])key(?:down|up|press)\1|\bonkey(?:down|up|press)\b/g) || []).length,
    code = f => read(f).replace(/(^|\s)\/\/.*$/gm, ''),
    found = Object.fromEntries(filesIn().map(f => [f, listeners(code('src/' + f))]).filter(([, n]) => n)),
    named = new Set(keyboardInNode().lines.map(l => l.by));
  assert.deepEqual(found, Object.fromEntries(Object.entries(KEY_LISTENERS).map(([f, [n]]) => [`editor/${f}.js`, n])));
  // the page has none of its own
  assert.equal(listeners(read('editor.html')), 0);
  // a file is in the table, or it says here why not
  for (const [f, [, why]] of Object.entries(KEY_LISTENERS)) assert.equal(!why, named.has(f), f);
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
    'desenhos-backup-v1': 'drawingsBackup',
    'clouds-v1': 'clouds',
    'estilo-v1': 'style',
    'tema-v1': 'theme',
    'language-v1': 'language',
    'animate-arrows-v1': 'animateArrows',
    'animate-transitions-v1': 'animateTransitions',
    'largura-v1': 'codeWidth',
    'screen-mode-v1': 'screenMode',
    'tour-v1': 'tour',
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

test('a first visit is one with nothing of the editor in the storage, whatever else is there', () => {
  const over = (local, session = {}) => storageOver({ localStorage: fakeStorage(local), sessionStorage: fakeStorage(session) }),
    others = ['c4-arrows-v1'];
  assert.equal(over({}).hasSaved(others), false);
  // of another page of the same address
  assert.equal(over({ theme: 'dark' }).hasSaved(others), false);
  for (const key of ['desenhos-v1', 'clouds-v1', 'estilo-v1', 'tema-v1', 'language-v1', 'largura-v1', 'screen-mode-v1', 'tour-v1', 'c4-arrows-v1'])
    assert.equal(over({ [key]: '' }).hasSaved(others), true, key);
  assert.equal(over({}, { 'desenho-v1': 'start' }).hasSaved(others), true);
  // blocked: nothing is known, and nothing fails
  assert.equal(storageOver({}).hasSaved(others), false);
});

// a search shows it below the name of the page, and cuts it after about 160 characters
test('the page has a title and a description for the search engines', () => {
  assert.match(read('editor.html'), /<title>Arc23: [^<]{10,50}<\/title>/);
  const found = [...read('editor.html').matchAll(/<meta\s+name="description"\s+content="([^"]*)"/g)].map(m => m[1]);
  assert.equal(found.length, 1);
  assert.ok(found[0].length >= 50 && found[0].length <= 160, String(found[0].length));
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

test('the tab icon and the logo of the bar are src/assets/logo.svg, inside the page', () => {
  const logo = read('src/assets/logo.svg').trim(),
    icons = [...read('editor.html').matchAll(/(?:href|src)="data:image\/svg\+xml,([^"]+)"/g)].map(m => m[1]);
  assert.equal(icons.length, 2);
  for (const data of icons) {
    assert.doesNotMatch(data, /[<>#]/, 'encoded, so that a browser does not read it as its own');
    assert.equal(decodeURIComponent(data), logo);
  }
});

// Each message by its type, which gives its icon. A new text of msg. or drop. goes here too, and its toast says the same
const MESSAGE_TYPES = {
  error: `msg.notSaved msg.blocked msg.noDownloads msg.downloadFailed msg.unreadableFile msg.imageFailed msg.cannotPaste
    msg.cannotPlace msg.cannotMove`,
  warning: `msg.errorNote msg.fixLine msg.otherTab msg.twoBoxes msg.stayInside msg.notShown msg.componentInside msg.noBoxesInClipboard
    msg.positionNameConflict msg.domainsApart msg.declined msg.notFormatted drop.peopleOutside drop.outsideFrame drop.componentInside
    msg.keyMissing msg.keyWaits msg.domainNotCreated msg.domainNotRenamed msg.domainStays`,
  tip: `msg.selectFirst msg.clickUsed msg.nowClickUsed msg.clickSource msg.nameBox msg.completeSentence msg.inOverview
    drop.arrowStarts drop.arrowPoints drop.dragEnd drop.leaves drop.leavesInto drop.leavesCompany drop.enters drop.withLinks drop.peopleApart drop.place drop.stays`,
  info: 'msg.noArrangement msg.noArrangementClear msg.tooManyToArrange msg.alreadyArranged msg.alreadyInside msg.nothingInside msg.nothingToSave change.nothing linked.none',
  done: `msg.domainDeleted msg.organized msg.levelCopiedExcalidraw msg.levelCopiedDrawio msg.codeCopied msg.newModel msg.opened msg.previousKept
    msg.downloadedTxt msg.downloaded msg.imageDownloaded msg.connectionDeleted msg.connectionDeletedOthers msg.boxesDeleted msg.boxDeleted msg.nowConnected
    msg.nowConnectedIncomplete msg.nowStarts msg.nowPoints msg.nowDetailed msg.copied msg.undoIt msg.arranged
    msg.arrangedOverview msg.nowVertical msg.nowHorizontal msg.overviewVertical msg.overviewHorizontal msg.placed change.notice`,
  // a part of another message, or the name of something
  none: `msg.domainCreated msg.domainLeftOut msg.domainMoved msg.domainEmptied msg.close msg.undo msg.restore msg.pasted msg.duplicated msg.pastedToOverview msg.removedPositions msg.removedDirection msg.removedBoth
    msg.nowIn msg.nowInOverview msg.movedLinks msg.gone msg.stayedExternal msg.renamed msg.hintsRemoved msg.nowExternal msg.hintsChanged drop.handle
    drop.automatic drop.gapColumn drop.gapRow drop.newRow drop.newColumn drop.newRowInColumn drop.newColumnInRow drop.entersDomain drop.leavesDomain drop.below
    drop.above drop.right drop.left`,
};

test('every message has a type, and every call that shows one says it', () => {
  const typeOf = {};
  for (const [type, keys] of Object.entries(MESSAGE_TYPES))
    for (const key of keys.split(/\s+/)) {
      assert.ok(!(key in typeOf), `${key} is twice in the list`);
      assert.ok(key in TEXTS.en, `${key} is not a text`);
      typeOf[key] = type;
    }
  assert.deepEqual(
    Object.keys(TEXTS.en).filter(k => /^(msg|drop)\./.test(k) && !(k in typeOf) && !(k.replace(/Finger$/, '') in typeOf)),
    [],
    'messages without a type',
  );

  const types = Object.keys(MESSAGE_TYPES).filter(t => t !== 'none');
  // the arguments of the call that opens at a parenthesis
  const argumentsAt = (code, at) => {
    const all = [''];
    for (let i = at + 1, depth = 0; i < code.length; i++) {
      const c = code[i];
      if ('([{'.includes(c)) depth++;
      if (')]}'.includes(c) && --depth < 0) break;
      if (c === ',' && !depth) all.push('');
      else all[all.length - 1] += c;
    }
    return all.map(a => a.trim());
  };
  // what shows a message, and the argument with its type
  const calls = { toast: 0, tell: 0, showDrawing: 1 };
  let found = 0;
  for (const file of filesIn('editor').filter(f => f.endsWith('.js'))) {
    const code = read('src/' + file);
    for (const m of code.matchAll(/(?<!function )\b(toast|tell|showDrawing)\(/g)) {
      const all = argumentsAt(code, m.index + m[0].length - 1),
        type = all[calls[m[1]]] ?? '',
        said = [...type.matchAll(/'(\w*)'/g)].map(x => x[1]).filter(x => x !== 'declined'),
        // it came from who asked for the message
        passed = /^(\w+\.)?type$/.test(type),
        where = `${file}: ${m[1]}(${all.join(', ').slice(0, 90)}`;
      found++;
      assert.ok(passed || (said.length && said.every(t => types.includes(t))), `without a type: ${where}`);
      if (!passed)
        for (const [, key] of all.join(' ').matchAll(/'((?:msg|drop|change|linked)\.\w+)'/g))
          if (typeOf[key] !== 'none') assert.ok(said.includes(typeOf[key]), `${key} is of another type: ${where}`);
    }
    for (const [, type, key] of code.matchAll(/type: '(\w+)', text: \(\) => t\('([\w.]+)'/g)) assert.equal(type, typeOf[key], key);
  }
  assert.ok(found > 40, `only ${found} calls were read`);
});
