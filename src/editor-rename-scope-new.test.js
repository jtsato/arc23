const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('./src/index.js');

function setup(text, id) {
  const events = {}, notices = [], source = { value: text }, meta = { dataset: {} };
  const panel = { addEventListener: (name, fn) => { events[name] = fn; }, querySelector: () => meta };
  const state = { model: core.parse(text), newBox: id, selection: { type: 'box', id } };
  const editor = {
    state, source, $: () => panel, onLanguage() {}, parentId: id => id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '',
    t: (key, values) => ({ key, values }), toast: fn => notices.push(fn()),
    update: () => { state.model = core.parse(source.value); },
  };
  const Arc23 = { ...core, editor }, context = { Arc23, clearTimeout, setTimeout };
  const dir = process.env.RENAME_EDITOR_DIR || path.join(__dirname, 'src/editor');
  for (const file of ['edit.js', 'panel.js']) vm.runInNewContext(fs.readFileSync(path.join(dir, file), 'utf8'), context);
  return { state, source, notices, change: () => events.change({ target: { id: 'box-title', matches: () => false } }) };
}

test('renaming qualifies a shadowed reference instead of changing its target', () => {
  const text = 's = system "S" {\n  a = system "A"\n  inner = system "Inner" {\n    temp = system "A"\n    x = system "X"\n    a --> x "sends" "HTTPS" // keep\n  }\n}\n';
  const { source, state, change } = setup(text, 's.inner.temp');
  change();
  assert.match(source.value, /s\.a --> x "sends" "HTTPS" \/\/ keep/);
  assert.equal(state.model.rels[0].a, 's.a');
  assert.equal(state.newBox, 's.inner.a');
});

test('renaming rejects an unreachable reference without changing the source', () => {
  const text = 'a = system "A"\ns = system "S" {\n  temp = system "A"\n  x = system "X"\n  a -> x "sends"\n}\n';
  const { source, state, notices, change } = setup(text, 's.temp');
  change();
  assert.equal(source.value, text);
  assert.equal(state.newBox, 's.temp');
  assert.equal(notices[0].key, 'msg.positionNameConflict');
  assert.match(notices[0].values.boxes, /(?:^|, )a(?:, |$)/);
  assert.match(notices[0].values.boxes, /s\.a/);
});

test('a shadowed first segment identifies both boxes even when its descendant is absent', () => {
  const text = 'outside = system "Outside" {\n  child = system "Child"\n}\ns = system "S" {\n  temp = system "Outside"\n  x = system "X"\n  outside.child -> x\n}\n';
  const { source, notices, change } = setup(text, 's.temp');
  change();
  assert.equal(source.value, text);
  assert.deepEqual(notices[0].values.boxes.split(', ').sort(), ['outside', 's.outside']);
});

test('renaming a box with descendants and references updates their paths', () => {
  const text = 'temp = system "New" {\n  child = system "Child"\n}\nx = system "X"\ntemp.child -> x "uses"\n';
  const { source, state, change } = setup(text, 'temp');
  change();
  assert.match(source.value, /new\.child -> x "uses"/);
  assert.equal(state.model.rels[0].a, 'new.child');
  assert.equal(state.newBox, 'new');
});
