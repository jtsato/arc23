const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('./src/index.js');

function prepare(text, id, name) {
  const source = { value: text }, state = { model: core.parse(text) };
  const editor = { state, source, parentId: id => id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '' };
  const dir = process.env.RENAME_EDITOR_DIR || path.join(__dirname, 'src/editor');
  vm.runInNewContext(fs.readFileSync(path.join(dir, 'edit.js'), 'utf8'), { Arc23: { ...core, editor } });
  const n = state.model.nodes.get(id);
  return { source, result: editor.renamedBoxLines(n, name) };
}

test('position references, including duplicates, retain their targets and formatting', () => {
  const text = 's = system "S" {\n  a = system "A"\n  inner = system "Inner" {\n    temp = system "A"\n    x = system "X"\n    y = system "Y"\n    a right-of x, x, y own-row // keep\n  }\n}\n';
  const { source, result } = prepare(text, 's.inner.temp', 'a');
  assert.equal(source.value, text);
  assert.equal(result.conflicts.length, 0);
  const renamed = result.lines.join('\n');
  assert.match(renamed, /s\.a right-of x, x, y own-row \/\/ keep/);
  const hint = core.parse(renamed).hints[0];
  assert.equal(hint.x, 's.a');
  assert.equal(hint.y, 's.inner.x');
  assert.equal(hint.ys[0], 's.inner.y');
});
