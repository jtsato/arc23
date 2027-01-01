const test = require('node:test'),
  assert = require('node:assert'),
  vm = require('node:vm'),
  { Arc23, read } = require('./helpers.js');

// the parts of the editor that write names, over the real core and a page that does nothing
function textEditor(text, id = null, level = '') {
  const events = {}, notices = [], source = { value: text }, meta = { dataset: {} };
  const panel = { addEventListener: (name, fn) => { events[name] = fn; }, querySelector: () => meta };
  const state = { model: Arc23.parse(text), level, scene: { nodes: [], edges: [] }, newBox: id, selection: id && { type: 'box', id } };
  const editor = {
    state, source, $: () => panel, onLanguage() {}, parentId: id => id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '',
    t: (key, values) => ({ key, values }), toast: (type, fn) => notices.push(fn()), kindName: () => 'Service', select: s => { state.selection = s; },
    smoothly: f => f(), drawOverlay() {}, sceneBox: id => ({ id }), selectedArrow: () => state.model.rels.find(r => r.line === state.selection?.line),
    canEdit: () => true, setMode() {}, replaceSource: text => { source.value = text; },
    update: () => { state.model = Arc23.parse(source.value); }, settleDrawing: () => { editor.update(); return true; },
  };
  const context = { Arc23: { ...Arc23, editor }, clearTimeout, setTimeout };
  for (const file of ['code/edit.js', 'canvas/connections.js', 'panels/metadata-rows.js', 'panels/metadata-drafts.js', 'panels/metadata.js', 'panels/box-fields.js', 'panels/connection-fields.js', 'panels/panel.js']) vm.runInNewContext(read('src/editor/' + file), context);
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
