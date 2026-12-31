const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process'),
  { Arc23, read, TEXTS, manual, copyOfTool } = require('./helpers.js');

const { PORTUGUESE, translationProblems, markTranslated } = manual,
  text = file => read(file).replace(/\r\n/g, '\n'),
  SOURCE = text('LANGUAGE.md'),
  TRANSLATION = fs.existsSync(path.join(__dirname, '../LANGUAGE-pt.md')) ? text('LANGUAGE-pt.md') : '',
  examplesOf = t => [...t.matchAll(/^```arc\n([\s\S]*?)^```$/gm)].map(m => m[1]),
  // the cells of each row of a list, without its heads
  rowsOf = (t, name) =>
    t
      .match(new RegExp(`<!-- list:${name} -->([\\s\\S]*?)<!-- /list -->`))[1]
      .split('\n')
      .filter((l, i, all) => l.startsWith('|') && !/^\| ---/.test(l) && !/^\| ---/.test(all[i + 1]))
      .map(l => l.slice(2, -2).split(' | '));

test('the manual in Portuguese is a translation of the English of now, section by section', () => {
  assert.deepEqual(
    translationProblems(SOURCE, TRANSLATION),
    [],
    'translate these sections in LANGUAGE-pt.md and run node manual.js --translated and the names of the sections',
  );
  // as git may check them out on Windows
  assert.deepEqual(translationProblems(SOURCE.replace(/\n/g, '\r\n'), TRANSLATION.replace(/\n/g, '\r\n')), []);
});

test('the lists and the page in Portuguese are up to date with the code: node manual.js writes them', () => {
  assert.equal(manual.build(TRANSLATION, PORTUGUESE), TRANSLATION);
  assert.deepEqual(manual.listsOf(TRANSLATION), manual.EXPECTED_LISTS['LANGUAGE.md']);
  assert.equal(text('LANGUAGE-pt.html'), manual.page(TRANSLATION, PORTUGUESE));
  const old = TRANSLATION.replace('| `cloudrun` |', '| `cloudrunn` |');
  assert.notEqual(manual.build(old, PORTUGUESE), old);
});

test('a change in only one of the two manuals is noticed, with the name of its section', () => {
  const changes = [
    // in the English text
    ['source', 'A key follows the rule of names.', 'A key follows no rule.', 'metadata: the English text changed after the translation'],
    ['source', '## Direction', '## Directions', 'directions: "Direção" is in its place, translated from direction'],
    ['source', '- The **type** is', '- Another item.\n- The **type** is', 'elements: the English text changed after the translation'],
    ['source', '  db below api\n', '  db above api\n', 'positions: block 7: another example'],
    ['source', '\n## Words\n', '\nOne more paragraph.\n\n## Words\n', 'comments: the English text changed after the translation'],
    // in the English of a list, which comes from the code: what a word does, a message, a head and the title of a group
    ['source', 'Closes an element or a metadata block, alone on its line', 'Closes a line', 'words: the English text changed after the translation'],
    ['source', '| `could not read this line.', '| `this line is wrong.', 'error-messages: the English text changed after the translation'],
    ['source', '| What it does |', '| What it is for |', 'words: the English text changed after the translation'],
    ['source', '### Inside a service', '### Inside', 'types: the English text changed after the translation'],
    ['source', '# The Arc23 language', 'One more line.\n\n# The Arc23 language', 'there is text before the first heading of the English manual'],
    // in the translation
    ['translation', 'site -> api "Calls"', 'site -> api "Chama"', 'direction: block 2: another example'],
    ['translation', '`direction vertical` define', '`direção vertical` define', 'direction: block 1: other code in the text'],
    ['translation', 'O **título** é', 'O título é', 'elements: block 4: other words in bold'],
    ['translation', '(#tipos)', '(#palavras)', 'elements: block 3: other links'],
    ['translation', '(LANGUAGE-AI.md)', '(LANGUAGE.md)', 'the-arc23-language: block 1: other links'],
    ['translation', '## Direção', '## Direction', 'direction: the heading is not translated'],
    ['translation', '### Outros nomes', '## Outros nomes', 'other-names-of-types: another level of heading'],
    ['translation', '<!-- list:aliases -->', '<!-- list:words -->', 'other-names-of-types: block 1: another list'],
    [
      'translation',
      '`//` começa um comentário, que vai até o fim da linha. Entre aspas, `//` é texto.',
      '`//` starts a comment, which goes to the end of the line. Inside quotes, `//` is text.',
      'comments: block 1: not translated',
    ],
    ['translation', /\n## Comentários[\s\S]*?(?=\n## Palavras)/, '', '14 sections, and not 15'],
    ['translation', /<!-- translated-from: words .*-->\n/, '', 'words: "Palavras" is in its place, translated from nothing'],
  ];
  for (const [side, from, to, problem] of changes) {
    const change = t => {
      const changed = t.replace(from, () => to);
      assert.notEqual(changed, t, String(from));
      return changed;
    };
    const problems = side === 'source' ? translationProblems(change(SOURCE), TRANSLATION) : translationProblems(SOURCE, change(TRANSLATION));
    assert.ok(problems.includes(problem), `${problem}\n${problems.join('\n')}`);
  }
  // breaking a line in another place changes no word
  assert.deepEqual(translationProblems(SOURCE.replace('one statement on each line. The', 'one statement on each line.\nThe'), TRANSLATION), []);
});

// the reasons are in manual.js, and the lists are written from there
test('a new reason for an error asks for its translation', () => {
  const errors = manual.ERRORS['dsl/edit-model.js'],
    old = errors['error.nothingToPaste'];
  try {
    errors['error.nothingToPaste'] = 'Copy one element.';
    assert.deepEqual(translationProblems(SOURCE, TRANSLATION), [
      'messages-when-moving-and-pasting: the English text changed after the translation',
    ]);
  } finally {
    errors['error.nothingToPaste'] = old;
  }
});

test('only the sections said to be translated are marked, and only with a section that exists', () => {
  const changed = SOURCE.replace('A key follows the rule of names.', 'A key follows no rule.').replace('Inside quotes,', 'Between quotes,'),
    problem = id => `${id}: the English text changed after the translation`;
  assert.deepEqual(translationProblems(changed, TRANSLATION), [problem('metadata'), problem('comments')]);
  const marked = markTranslated(changed, TRANSLATION, ['metadata']);
  assert.deepEqual(translationProblems(changed, marked), [problem('comments')]);
  assert.throws(() => markTranslated(SOURCE, TRANSLATION, ['nothing']), /no section "nothing"/);
});

test('the manual in Portuguese says elemento, as the screen does, and never caixa', () => {
  assert.doesNotMatch(TRANSLATION, /\bcaix/i);
  assert.match(TRANSLATION, /^## Elementos$/m);
});

test('the examples in Portuguese are the ones in English, and valid models', () => {
  const examples = examplesOf(TRANSLATION);
  assert.ok(examples.length);
  assert.deepEqual(examples, examplesOf(SOURCE));
  assert.equal(TRANSLATION.match(/^```/gm).length, examples.length * 2);
  const lines = rowsOf(TRANSLATION, 'types').map(r => r[3].slice(1, -1));
  assert.equal(lines.length, Object.keys(Arc23.ICONS).length);
  for (const example of [...examples, ...lines]) assert.doesNotThrow(() => Arc23.renderSvg(Arc23.parse(example), ''), example);
});

test('the lists in Portuguese keep the words of the language and translate the rest', () => {
  // the columns with what is written in a model, the same in both languages
  for (const [name, columns] of Object.entries({ words: [0, 1], types: [0, 3], aliases: [0, 1] })) {
    const only = t => rowsOf(t, name).map(r => columns.map(c => r[c]));
    assert.ok(only(SOURCE).length);
    assert.deepEqual(only(TRANSLATION), only(SOURCE), name);
  }
  assert.deepEqual(rowsOf(TRANSLATION, 'words').map(r => r[2]), Arc23.REFERENCE.words.map(w => TEXTS.pt['word.' + w.word]));
  const types = rowsOf(TRANSLATION, 'types');
  for (const [type, name, role] of types) {
    const kind = type.slice(1, -1);
    assert.equal(name, Arc23.PRODUCTS[kind]?.name || TEXTS.pt['kind.' + kind], kind);
    assert.equal(role, TEXTS.pt['role.' + Arc23.KIND_ROLES[kind]], kind);
  }
  // the text names the style of the roles as the screen does
  assert.ok(TRANSLATION.includes(`no estilo ${Arc23.STYLE_LIST.find(s => s.byRole).name.pt}.`));
  // no title of a table or of a group is left in English
  const titles = t => new Set(t.match(/^(### .*|\| .* \|(?=\n\| ---))/gm)),
    products = Arc23.CLOUD_LIST.map(c => '### ' + c.manualName);
  assert.deepEqual([...titles(TRANSLATION)].filter(x => titles(SOURCE).has(x)), products);
});

test('every error has its reason in Portuguese, and its message is the one of the screen', () => {
  for (const [file, name] of [['dsl/parse.js', 'errors'], ['dsl/edit-model.js', 'editor-errors']]) {
    const english = manual.ERRORS[file],
      portuguese = manual.ERRORS_PT[file],
      keys = Object.keys(english),
      rows = rowsOf(TRANSLATION, name);
    // in the same order, because the sections are compared block by block
    assert.deepEqual(Object.keys(portuguese), keys);
    assert.equal(rows.length, keys.length);
    keys.forEach((key, i) => {
      assert.notEqual(portuguese[key], english[key], key);
      assert.equal(rows[i][1], portuguese[key]);
      const values = [...TEXTS.pt[key].matchAll(/\{(\w+)\}/g)].map(m => m[1]);
      for (const v of values) assert.ok(PORTUGUESE.values[v], `${key}: ${v}`);
      const message = TEXTS.pt[key].replace(/\{(\w+)\}/g, (_, v) => `<${PORTUGUESE.values[v]}>`);
      assert.equal(rows[i][0], '`' + message + '`');
    });
  }
});

test('the page in Portuguese says its language, and its links lead somewhere', () => {
  const html = text('LANGUAGE-pt.html'),
    ids = [...html.matchAll(/ id="([^"]*)"/g)].map(m => m[1]);
  for (const part of ['<html lang="pt-BR">', '<title>A linguagem do Arc23</title>', '<nav aria-label="Conteúdo">', 'Written from LANGUAGE-pt.md', 'prefers-color-scheme: dark'])
    assert.ok(html.includes(part), part);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('direcao') && ids.includes('conexoes'));
  for (const [, id] of html.matchAll(/href="#([^"]*)"/g)) assert.ok(ids.includes(id), id);
  for (const [, file] of html.matchAll(/href="([^"#]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, '..', file)), file);
  assert.doesNotMatch(html, /translated-from|<(script|link|img)\b|url\(|@import/);
  assert.doesNotMatch(html.replace(/<pre>[\s\S]*?<\/pre>|<code>[^<]*<\/code>/g, ''), /\*\*|`|\]\(|^\||^#/m);
});

test('node manual.js works in a copy with only the manuals in English, and writes the others where they are', () => {
  const run = (d, ...options) => spawnSync('node', ['manual.js', ...options], { cwd: d, encoding: 'utf8' });
  const d = copyOfTool(() => {}),
    at = f => path.join(d, f);
  let r = run(d);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.equal(fs.existsSync(at('LANGUAGE-pt.md')) || fs.existsSync(at('LANGUAGE-pt.html')), false);
  assert.equal(fs.readFileSync(at('LANGUAGE.html'), 'utf8').replace(/\r\n/g, '\n'), text('LANGUAGE.html'));

  fs.writeFileSync(at('LANGUAGE-pt.md'), TRANSLATION);
  r = run(d);
  assert.equal(r.stderr, '');
  assert.equal(fs.readFileSync(at('LANGUAGE-pt.html'), 'utf8'), text('LANGUAGE-pt.html'));

  // a change in English is told until someone says that it is translated: running it again is not enough
  fs.writeFileSync(at('LANGUAGE.md'), SOURCE.replace('A key follows the rule of names.', 'A key follows no rule.'));
  for (let i = 0; i < 2; i++) {
    r = run(d);
    assert.equal(r.status, 0);
    assert.equal(r.stderr.trim(), 'LANGUAGE-pt.md: metadata: the English text changed after the translation');
  }
  for (const wrong of [['--translated'], ['--translate', 'metadata']]) {
    r = run(d, ...wrong);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^usage: node manual\.js/);
  }
  assert.equal(run(d, '--translated', 'metadata').stderr, '');
  assert.equal(run(d).stderr, '');
});
