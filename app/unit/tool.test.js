const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { TOOL, read, PAGE_FILES, filesIn, cssFiles, NO_DOCS } = require('./helpers.js');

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

test('the page links every .css file, in the order written in CONTRIBUTING.md', { skip: NO_DOCS }, () => {
  const linked = [...read('editor.html').matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m => m[0].match(/href="([^"]+)"/)[1]),
    [, section] = read('../docs/CONTRIBUTING.md').match(/^### The look of the screen$([\s\S]*?)^### /m),
    written = [...section.matchAll(/^\| (\d+) \| `([^`]+\.css)` \|/gm)];
  assert.deepEqual(written.map(m => +m[1]), written.map((m, i) => i + 1));
  assert.deepEqual(linked, written.map(m => `src/editor/${m[2]}`));
  assert.deepEqual([...linked].sort(), cssFiles().map(f => `src/${f}`));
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

test('every decision that is cited exists in ADRs.md, and they are numbered in sequence', { skip: NO_DOCS }, () => {
  const numbers = [...read('../docs/ADRs.md').matchAll(/^## (\d+)\. /gm)].map(m => Number(m[1]));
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
  const outside = ['README.md', 'AGENTS.md', '.claude', '.github', 'docs', 'tests'].map(f => path.join(TOOL, '..', f));
  let cited = 0;
  for (const file of [TOOL, ...outside].flatMap(filesIn))
    for (const [citation, list] of fs
      .readFileSync(file, 'utf8')
      .matchAll(/\b(?:decisions?\s+|ADRs?[\s-]+#?)(\d+(?:(?:\s*,\s*|\s+and\s+|\s+to\s+)\d+)*)/gi))
      for (const n of list.match(/\d+/g).map(Number)) {
        assert.ok(numbers.includes(n), `${path.relative(TOOL, file)}: "${citation}" cites no decision`);
        cited++;
      }
  assert.ok(cited > 0, 'no decision is cited anywhere: the search is wrong');
});

test('the code that the tool runs in Node has no method that Node 18 does not have', () => {
  // of arrays and of Set, from Node 20 on
  const NEWER =
      /\.(with|toSorted|toReversed|toSpliced|union|intersection|difference|symmetricDifference|isSubsetOf|isSupersetOf|isDisjointFrom)\(|\b(?:Object|Map)\.(groupBy)\(|\bArray\.(fromAsync)\(/g,
    newerIn = code => [...code.replace(/(^|\s)\/\/.*$/gm, '').matchAll(NEWER)].map(m => m[1] ?? m[2] ?? m[3]);
  // the editor only runs in the browser
  const files = ['cli.js', ...filesIn().filter(f => !f.startsWith('editor/')).map(f => 'src/' + f)],
    found = files.flatMap(f => newerIn(read(f)).map(name => `${f}: ${name}`));
  assert.ok(files.length > 30);
  assert.deepEqual(found, []);
  // and a file with one is found
  assert.deepEqual(newerIn('const a = list.with(1, 2);\n// b.toSorted()\nreturn a.toSorted();'), ['with', 'toSorted']);
});
