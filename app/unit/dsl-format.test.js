const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { Arc23, TOOL, newFolder, read, cli, MODEL_FOLDERS, NO_MODELS } = require('./helpers.js');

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

test('formatting every example and test model keeps the drawing and the JSON, and doing it twice changes nothing', { skip: NO_MODELS, MODEL_FOLDERS }, () => {
  const folders = MODEL_FOLDERS.map(f => path.join(TOOL, f)),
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
