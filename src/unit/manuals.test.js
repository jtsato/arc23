const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, read, TEXTS, manual } = require('./helpers.js');

const manualText = file => read(file).replace(/\r\n/g, '\n'),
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

test('the manual lists every error of the core, and no other', () => {
  for (const [file, errors] of Object.entries(manual.ERRORS)) {
    const used = new Set([...read('src/' + file).matchAll(/'(error\.\w+)'/g)].map(m => m[1]));
    assert.deepEqual(Object.keys(errors).sort(), [...used].sort(), file);
  }
});
