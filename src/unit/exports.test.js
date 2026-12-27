const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, filesIn, loadExports } = require('./helpers.js');

test('each export says its name, its icon and what it does, and loads with no editor', () => {
  const list = loadExports();
  assert.deepEqual(list.map(x => `exports/${x.id}.js`).sort(), filesIn('exports').filter(f => f.split('/').length === 2));
  for (const key of ['id', 'place']) assert.equal(new Set(list.map(x => x[key])).size, list.length, key);
  for (const { id, place, name, icon, copy, file, extension, done, failed } of list) {
    assert.ok(Number.isFinite(place) && icon, id);
    // a text for the clipboard, or a file to save, which may fail
    assert.deepEqual([typeof copy, typeof file].sort(), ['function', 'undefined'], id);
    if (file) assert.match(extension, /^\.\w+$/, id);
    for (const key of [name, done, ...(file ? [failed] : [])]) for (const l of Arc23.LANGUAGE_LIST) assert.ok(l.texts[key], `${id}: ${key} in ${l.id}`);
  }
});
