const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function setup(text, model, level = 's') {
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
  for (const file of ['connections.js', 'positions.js'])
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'src/editor', file), 'utf8'), { Arc23 });
  return { editor, state, source, notices };
}

function fixture() {
  const nodes = new Map([
    ['s', { title: 'S', lineIndex: 0, endIndex: 3 }],
    ['s.a', { title: 'A' }], ['s.b', { title: 'B' }],
    ['outside', { title: 'Outside' }], ['s.outside', { title: 'Outside' }],
  ]);
  return { nodes, hints: [], directions: new Map(), rels: [], shortName: (id, scope) => scope === 's' && id === 'outside' ? null : scope === 's' && id.startsWith('s.') ? id.slice(2) : id };
}

test('moving an endpoint relocates an unreachable relation and keeps its data', () => {
  const model = fixture();
  model.rels.push({ line: 3, scope: 's', a: 's.a', b: 's.b', ra: 'a', rb: 'b', dash: true, label: 'sends', tech: 'HTTPS' });
  const { editor, state, source } = setup('s = system "S" {\n  a = system "A"\n  a --> b "sends" "HTTPS"  // keep\n}', model);
  state.selection = { type: 'arrow', line: 3 };
  editor.moveEnd('b', 'outside');
  assert.match(source.value, /^s\.a --> outside "sends" "HTTPS"  \/\/ keep\n\ns = system/);
  assert.equal(state.selection.line, 1);
});

test('refining a group keeps the selected line correct when only one relation moves to the top', () => {
  const model = fixture();
  const first = { line: 3, scope: 's', a: 's', b: 's.a', ra: 's', rb: 'a', dash: false, label: 'one', tech: '' };
  const second = { line: 4, scope: '', a: 's', b: 's.b', ra: 's', rb: 's.b', dash: true, label: 'two', tech: '' };
  model.rels.push(first, second);
  const text = '// heading\ns = system "S" {\n  s -> a "one" // first\n  s --> s.b "two" // second\n}\n';
  const { editor, state, source } = setup(text, model);
  editor.refineLink('s', 'outside', [second, first]);
  assert.match(source.value, /^outside -> s\.a "one"  \/\/ first\n\n\/\/ heading\n/);
  assert.equal(state.selection.line, 5);
  assert.match(source.value.split('\n')[state.selection.line - 1], /outside --> s\.b "two"  \/\/ second/);
});

test('unreachable position leaves source unchanged and identifies the colliding paths', () => {
  const text = 's = system "S" {\n}', model = fixture();
  const { editor, source, notices } = setup(text, model);
  editor.placeBeside('s.a', 'right', 'outside', [], false);
  assert.equal(source.value, text);
  assert.equal(notices[0].key, 'msg.positionNameConflict');
  assert.match(notices[0].values.boxes, /outside/);
  assert.match(notices[0].values.boxes, /s\.outside/);
});

test('an unreachable descendant identifies both same-named boxes', () => {
  const text = 's = system "S" {\n}', model = fixture();
  model.nodes.set('a', { title: 'A' });
  model.nodes.set('a.x', { title: 'X' });
  model.nodes.set('s.a', { title: 'A' });
  model.shortName = (id, scope) => id === 'a.x' && scope === 's' ? null : id;
  const { editor, source, notices } = setup(text, model);
  editor.placeBeside('s.a', 'right', 'a.x', [], false);
  assert.equal(source.value, text);
  assert.deepEqual(notices[0].values.boxes.split(', ').sort(), ['a', 's.a']);
});

test('a reachable position is written', () => {
  const { editor, source } = setup('s = system "S" {\n}', fixture());
  editor.placeBeside('s.a', 'right', 's.b', [], false);
  assert.match(source.value, /a right-of b/);
});
