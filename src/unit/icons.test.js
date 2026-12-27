const test = require('node:test'),
  assert = require('node:assert'),
  path = require('node:path'),
  { Arc23, read, filesIn } = require('./helpers.js');

test('every type has a role, an icon and a shape that exist, and every drawing is of some type', () => {
  for (const [kind, { role, icon, shape }] of Object.entries(Arc23.KINDS)) {
    assert.ok(Object.hasOwn(Arc23.ROLE_NAMES, role), `${kind}: ${role}`);
    assert.ok(Object.hasOwn(Arc23.DRAWINGS, icon), `${kind}: ${icon}`);
    assert.ok(Object.hasOwn(Arc23.SHAPE_NAMES, shape), `${kind}: ${shape}`);
  }
  const used = new Set(Object.values(Arc23.KINDS).map(k => k.icon));
  assert.deepEqual(Object.keys(Arc23.DRAWINGS).filter(d => !used.has(d)), []);
  // one drawing each, never a copy with another name
  assert.equal(new Set(Object.values(Arc23.DRAWINGS).map(d => JSON.stringify(d))).size, Object.keys(Arc23.DRAWINGS).length);
});

test('each drawing is in the file of the role of a type that uses it, and has no name of a product', () => {
  // who has no file of its own is with the components
  const fileOf = { component: 'components', external: 'components' },
    names = Object.values(Arc23.PRODUCTS).flatMap(p => [p.name, p.fullName || '']).map(n => n.toLowerCase());
  let count = 0;
  for (const file of filesIn('icons').filter(f => f !== 'icons/pen.js')) {
    const drawings = [...read('src/' + file).matchAll(/^    '?([\w-]+)'?: \[/gm)].map(m => m[1]);
    count += drawings.length;
    for (const name of drawings) {
      const roles = Object.values(Arc23.KINDS).filter(k => k.icon === name).map(k => fileOf[k.role] || k.role);
      assert.ok(roles.includes(path.basename(file, '.js')), `${name} in ${file}`);
      assert.ok(!names.includes(name), name);
    }
  }
  assert.equal(count, Object.keys(Arc23.DRAWINGS).length);
});
