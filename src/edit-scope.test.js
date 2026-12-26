const test = require('node:test');
const assert = require('node:assert/strict');
const Arc23 = require('./src/index.js');

test('moving reports the block of an undefined source or destination', () => {
  const source = 'title "Diagram"\nroot = system "Root"\nworker = service "Worker"';
  for (const [id, to, name, block] of [
    ['missing', '', 'missing', 'Diagram'],
    ['root.missing', '', 'root.missing', 'root'],
    ['worker', 'root.missing', 'root.missing', 'root'],
    ['worker', 'missing', 'missing', 'Diagram'],
  ]) {
    assert.throws(() => Arc23.moveBox(source, id, to), error => {
      assert.equal(error.key, 'error.undefined');
      assert.deepEqual(error.values, { name, block });
      assert.equal(error.m, `"${name}" is not defined. Declare the box as name = type "Title", or use the name of the box, not its title, with the same capitals and, if needed, its path, like store.api. Block: "${block}"`);
      return true;
    });
  }
});

test('moving rewrites a path when a nearer first segment hides it', () => {
  const source = `root = system "Root" {
  api = system "Outer API" {
    leaf = service "Leaf"
  }
  group = system "Group" {
    api = service "Local API"
  }
  worker = service "Worker" {
    child = service "Child"
    child -> api.leaf
  }
}`;
  const moved = Arc23.moveBox(source, 'root.worker', 'root.group');
  const result = Arc23.parse(moved.src);
  assert.deepEqual([result.rels[0].a, result.rels[0].b], ['root.group.worker.child', 'root.api.leaf']);
  assert.match(moved.src, /child -> root\.api\.leaf/);
});

test('moving finds a free name beyond 49 occupied candidates', () => {
  const children = Array.from({ length: 49 }, (_, i) => `  item${i ? i + 1 : ''} = service "Existing ${i}"`).join('\n');
  const source = `item = service "Moved"\ntarget = system "Target" {\n${children}\n}`;
  const moved = Arc23.moveBox(source, 'item', 'target');
  assert.equal(moved.id, 'target.item50');
  assert.equal(Arc23.parse(moved.src).nodes.get(moved.id).title, 'Moved');
});

test('moving preserves an old-block connection by putting it at a scope that reaches both endpoints', () => {
  const source = `a = system "A" {
  b = service "Local B"
  item = service "Item"
  b -> item "Uses"
}
b = system "Other B" {
  dest = system "Destination"
}`;
  const moved = Arc23.moveBox(source, 'a.item', 'b.dest');
  const relation = Arc23.parse(moved.src).rels[0];
  assert.deepEqual([relation.a, relation.b, relation.scope, relation.label], ['a.b', 'b.dest.item', '', 'Uses']);
});

test('moving refuses an unreachable homonym and leaves the input unchanged', () => {
  const source = `api = service "Top API"
worker = service "Worker" {
  child = service "Child"
  child -> api
}
root = system "Root" {
  api = service "Local API"
}`;
  let error;
  try { Arc23.moveBox(source, 'worker', 'root'); } catch (e) { error = e; }
  assert.ok(error);
  assert.equal(error.key, 'error.moveNameConflict');
  assert.deepEqual(error.values, { target: 'api', shadow: 'root.api' });
  assert.equal(error.m, 'could not move this box: "api" is hidden by "root.api". Rename one of these boxes and try again');
  assert.equal(Arc23.parse(source).rels[0].b, 'api');
  assert.match(source, /child -> api/);
});

test('moving reports the shadowed first segment rather than its nested target', () => {
  const source = `s = system "Root" {
  b = service "Target"
}
worker = service "Worker" {
  child = service "Child"
  child -> s.b
}
root = system "Destination" {
  s = service "Shadow"
}`;
  assert.throws(() => Arc23.moveBox(source, 'worker', 'root'), error => {
    assert.equal(error.key, 'error.moveNameConflict');
    assert.deepEqual(error.values, { target: 's', shadow: 'root.s' });
    assert.equal(error.m, 'could not move this box: "s" is hidden by "root.s". Rename one of these boxes and try again');
    return true;
  });
});

test('copying chooses a free name when a renamed box would be hidden inside another copy', () => {
  const source = `s = system "S" {
  a = system "First" {
    a2 = service "Shadow"
    child = service "Child"
    child -> t.a
  }
}
t = system "T" {
  a = service "Second"
}`;
  const copied = Arc23.copyBoxes(source, ['s.a', 't.a']);
  const result = Arc23.parse(copied);
  assert.equal(result.rels[0].a, 'a.child');
  assert.equal(result.nodes.get(result.rels[0].b).title, 'Second');
  assert.equal(result.rels[0].b, 'a3');
});

test('copying resolves multiple shadowed names and drops references outside the selection', () => {
  const source = `s = system "S" {
  a = system "First" {
    a2 = service "Shadow 2"
    a3 = service "Shadow 3"
    child = service "Child"
    child -> t.a
    child -> u.a
    child -> outside
  }
}
t = system "T" {
  a = service "Second"
}
u = system "U" {
  a = service "Third"
}
outside = service "Outside"`;
  const result = Arc23.parse(Arc23.copyBoxes(source, ['s.a', 't.a', 'u.a']));
  assert.deepEqual(result.rels.map(r => [r.a, r.b]), [['a.child', 'a4'], ['a.child', 'a5']]);
  assert.deepEqual(result.rels.map(r => result.nodes.get(r.b).title), ['Second', 'Third']);
});

test('pasting picks a free name when a new box would hide an existing top-level reference', () => {
  const source = `api = service "Top API"
root = system "Root" {
  worker = service "Worker"
  worker -> api
}`;
  const pasted = Arc23.pasteBoxes(source, 'api = service "New API"\n', 'root');
  assert.deepEqual(pasted.ids, ['root.api2']);
  assert.equal(Arc23.parse(pasted.src).rels[0].b, 'api');
});

test('pasting an external box avoids a name hidden at the destination', () => {
  const source = `s = system "S" {
  m = web "Local"
  k = web "Target"
}`;
  const clip = 'j = web "J"\nm = external "Outside"\nj -> m\n';
  const pasted = Arc23.pasteBoxes(source, clip, 's.k');
  assert.deepEqual(pasted.ids, ['s.k.j', 'm2']);
  const result = Arc23.parse(pasted.src);
  assert.deepEqual([result.rels[0].a, result.rels[0].b], ['s.k.j', 'm2']);
});

test('pasting retries a free top-level name hidden inside another pasted box', () => {
  const source = 'api = external "Existing"\ns = system "S"';
  const clip = `api = external "Pasted"
worker = service "Worker" {
  api2 = service "Local"
  child = service "Child"
  child -> api
}`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  assert.deepEqual(pasted.ids, ['api3', 's.worker']);
  const relation = Arc23.parse(pasted.src).rels[0];
  assert.deepEqual([relation.a, relation.b], ['s.worker.child', 'api3']);
});

test('pasting renames a shadow inside an external box to reach the destination', () => {
  const source = 's = system "Destination"';
  const clip = `ex = external "External" {
  s = service "Shadow"
  child = service "Child"
  child -> b
}
b = service "Target"`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  const result = Arc23.parse(pasted.src);
  assert.equal(result.nodes.get('ex.s2').title, 'Shadow');
  assert.deepEqual([result.rels[0].a, result.rels[0].b], ['ex.child', 's.b']);
});

test('pasting preserves nested references, hints, comments and existing links when renaming shadows', () => {
  const source = `global = service "Global"
s = system "Destination" {
  old = service "Old"
  other = service "Other"
  old -> other "Existing" // existing link
  old -> global "External existing" // external existing link
  old right-of other // existing hint
}`;
  const clip = `ex = external "External" { // external comment
  s = system "Shadow" { // shadow comment
    leaf = service "Leaf"
  }
  s2 = service "Reserved"
  group = system "Group" {
    s = service "Inner shadow"
    child = service "Child"
    child -> b "Nested link" // link comment
    s right-of child // hint comment
  }
  s -> group.child "Shadow link"
  group.child -> s.leaf "Leaf link" // leaf comment
  s right-of group, s2 own-row // outer hint
}
b = service "Target"`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  const result = Arc23.parse(pasted.src);
  assert.deepEqual(pasted.ids, ['ex', 's.b']);
  assert.equal(result.nodes.get('ex.s4.leaf').title, 'Leaf');
  assert.equal(result.nodes.get('ex.group.s3').title, 'Inner shadow');
  assert.deepEqual(result.rels.map(r => [r.a, r.b, r.label]), [
    ['s.old', 's.other', 'Existing'],
    ['s.old', 'global', 'External existing'],
    ['ex.group.child', 's.b', 'Nested link'],
    ['ex.s4', 'ex.group.child', 'Shadow link'],
    ['ex.group.child', 'ex.s4.leaf', 'Leaf link'],
  ]);
  assert.deepEqual(result.hints.map(h => [h.x, h.y, h.ys, h.side, h.own, h.scope]), [
    ['s.old', 's.other', [], 'right', false, 's'],
    ['ex.group.s3', 'ex.group.child', [], 'right', false, 'ex.group'],
    ['ex.s4', 'ex.group', ['ex.s2'], 'right', true, 'ex'],
  ]);
  for (const comment of ['external comment', 'shadow comment', 'link comment', 'hint comment', 'outer hint', 'existing link', 'existing hint'])
    assert.ok(pasted.src.includes('// ' + comment));
});

test('pasting rewrites references rather than relying on a globally unique suffix', () => {
  const source = `root = system "Root" {
  worker = service "Worker"
}`;
  const clip = `service = system "Service" {
  api = service "API"
}
web = service "Web"
web -> service.api`;
  const pasted = Arc23.pasteBoxes(source, clip, 'root');
  const result = Arc23.parse(pasted.src);
  assert.deepEqual([result.rels[0].a, result.rels[0].b], ['root.web', 'root.service.api']);
  assert.match(pasted.src, /web -> service\.api/);
});
