const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function setup() {
  const source = { value: 's = system "S" {\n  a = system "A"\n  b = system "B"\n}\n' };
  const model = {
    nodes: new Map([['s', { title: 'S', lineIndex: 0, endIndex: 3 }], ['s.a', { title: 'A' }], ['s.b', { title: 'B' }]]),
    rels: [], shortName: (id, scope) => scope === 's' && id === 's.b' ? null : id,
  };
  const state = { model, level: 's', selection: null };
  const editor = { state, source, setMode() {}, canEdit: () => true, sourceLines: () => source.value.split('\n'),
    update() {}, select: s => { state.selection = s; }, toast() {}, t() {},
    smoothly: f => f(), writeLines: lines => { source.value = lines.join('\n'); },
    trailingComment: () => '', quoted: (label, tech) => (label ? ` "${label}"` : '') + (tech ? ` "${tech}"` : ''),
    clearSelection: () => { state.selection = null; },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'src/editor/connections.js'), 'utf8'), { Arc23: { editor } });
  return { editor, state, source, model };
}

test('new connection falls back to full paths at overview', () => {
  const { editor, source, state, model } = setup();
  source.value = '// heading\n' + source.value + 'x -> y\n';
  model.rels.push({ line: 6, scope: '', a: 'x', b: 'y' });
  editor.connect('s.a', 's.b');
  assert.match(source.value, /^s\.a -> s\.b\n\n\/\/ heading\n/);
  assert.match(source.value, /x -> y/);
  assert.equal(state.selection.line, 1);
});

test('a root relation before the title and definitions remains valid', () => {
  const core = require('./src/index.js');
  const model = core.parse('s.a -> s.b\n\n// heading\ntitle "Example"\ns = system "S" {\n  a = system "A"\n  b = system "B"\n}\n');
  assert.equal(model.title, 'Example');
  assert.equal(model.rels[0].a, 's.a');
  assert.equal(model.rels[0].b, 's.b');
});

test('detailing moves the old relation while retaining its text and kind', () => {
  const { editor, source, model, state } = setup();
  source.value = 's = system "S" {\n  a --> b "works" "HTTP"\n}\n';
  model.nodes.set('s.b.inner', { title: 'Inner' });
  model.shortName = (id, scope) => scope === 's' && id === 's.b.inner' ? null : id;
  model.rels.push({ line: 2, scope: 's', a: 's.a', b: 's.b', ra: 'a', rb: 'b', label: 'works', tech: 'HTTP', dash: true });
  editor.connect('s.a', 's.b.inner');
  assert.match(source.value, /^s\.a --> s\.b\.inner "works" "HTTP"\n\ns = system/);
  assert.equal(state.selection.line, 1);
});
