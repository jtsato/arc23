const test = require('node:test'),
  assert = require('node:assert/strict'),
  { Arc23, denseDrawing } = require('./helpers.js');

const flow = `app = system "App" {
  ui = web "UI"
  api = service "API"
  db = database "Data"
  jobs = worker "Jobs"
  ui -> api "Calls"
  api -> db "Reads"
  api --> jobs "Schedules"
  direction vertical // keep this note
  jobs below api // manual
}
user = person "User"
user -> app.ui "Uses"
// after the level
`;

function organize(text, level = 'app') {
  const model = Arc23.parse(text), lines = text.split('\n');
  return Arc23.organizeLevel(model, level, 'sketch', additions => {
    const copy = lines.map(l => l.replace('direction vertical', 'direction horizontal'));
    copy.splice(model.nodes.get(level).endIndex, 0, ...additions.map(l => '  ' + l));
    return copy.join('\n');
  });
}

test('Auto-arrange keeps the manual relation and aligns the main flow, with the caller outside', () => {
  const text = organize(flow);
  assert.equal(organize(flow), text);
  assert.match(text, /direction horizontal \/\/ keep this note\n  jobs below api \/\/ manual/);
  assert.ok(text.endsWith(flow.slice(flow.indexOf('}\n'))));
  const model = Arc23.parse(text), scene = Arc23.compose(model, 'app', 1200, 750),
    [ui, api, db, jobs, user] = ['app.ui', 'app.api', 'app.db', 'app.jobs', 'user'].map(id => scene.nodes.find(n => n.id === id));
  assert.equal(model.hints.length, 4);
  assert.ok(user.x < ui.x && ui.x <= api.x && api.x < db.x);
  assert.equal(user.y, ui.y);
  assert.equal(api.y, db.y);
  assert.equal(jobs.x, api.x);
  assert.ok(jobs.y > api.y);
  assert.equal(organize(text), null);
});

test('Auto-arrange respects multiple references and never rewrites their comments', () => {
  const text = organize(flow.replace('jobs below api', 'jobs below api, db'));
  assert.match(text, /jobs below api, db \/\/ manual/);
  const model = Arc23.parse(text), scene = Arc23.compose(model, 'app', 1200, 750),
    [api, db, jobs] = ['app.api', 'app.db', 'app.jobs'].map(id => scene.nodes.find(n => n.id === id));
  assert.equal(jobs.x, api.x);
  assert.ok(jobs.y > Math.max(api.y, db.y));
});

test('Auto-arrange handles the reversed relation of a landscape without writing its subject twice', () => {
  const text = `user = person "User"
a = system "A"
b = system "B"
c = system "C"
user -> a "Uses"
a -> b "Calls"
b -> c "Calls"
a right-of user // manual
`, model = Arc23.parse(text),
    result = Arc23.organizeLevel(model, '', 'sketch', lines => text + 'direction horizontal\n' + lines.join('\n'));
  assert.ok(result.startsWith(text));
  const hints = Arc23.parse(result).hints;
  assert.equal(hints.length, 3);
  assert.equal(hints.filter(h => h.x === 'a').length, 1);
});

test('independent reversed landscape hints can both anchor free systems', () => {
  const text = `u = person "User"
v = person "Visitor"
a = system "A"
b = system "B"
c = system "C"
d = system "D"
u -> a "Uses"
v -> b "Uses"
a -> c "Calls"
b -> d "Calls"
a right-of u
b right-of v
`,
    result = Arc23.organizeLevel(Arc23.parse(text), '', 'sketch', lines => text + 'direction horizontal\n' + lines.join('\n'));
  assert.ok(result?.startsWith(text));
  const model = Arc23.parse(result), scene = Arc23.compose(model, '', 1200, 750),
    boxes = new Map(scene.nodes.map(n => [n.id, n]));
  assert.deepEqual(model.hints.map(h => h.x).sort(), ['a', 'b', 'c', 'd']);
  for (const [user, system] of [['u', 'a'], ['v', 'b']]) {
    assert.ok(boxes.get(user).x < boxes.get(system).x);
    assert.equal(boxes.get(user).y, boxes.get(system).y);
  }
});

test('roundoff in a dense drawing does not invalidate the manual row', t => {
  const compose = t.mock.method(Arc23, 'compose');
  const arranged = organize(denseDrawing(12));
  assert.ok(arranged?.includes('s1 right-of s0 // manual'));
  assert.equal(compose.mock.callCount(), 1);
  assert.equal(compose.mock.calls[0].arguments[7], true, 'validate the only candidate without routing all arrows twice');
  const model = Arc23.parse(arranged), scene = Arc23.compose(model, 'app', 1200, 750, 'horizontal'),
    [a, b] = ['app.s0', 'app.s1'].map(id => scene.nodes.find(n => n.id === id));
  assert.equal(model.hints.length, 11);
  assert.equal(model.rels.length, 35);
  assert.ok(b.x > a.x && Math.abs(a.y - b.y) < 1e-9);
});

test('failed compositions count towards the same finalist budget', t => {
  const compose = t.mock.method(Arc23, 'compose', () => { throw new Error('Rejected candidate'); });
  let attempt = 0;
  const result = Arc23.organizeLevel(Arc23.parse(flow), 'app', 'sketch', lines =>
    flow.replace('\n}', `\n${lines.join('\n')}\n} // attempt ${++attempt}`));
  assert.equal(result, null);
  assert.equal(compose.mock.callCount(), 3);
});

test('Auto-arrange leaves one internal box and fully positioned levels alone', () => {
  assert.equal(organize('app = system "App" {\n  a = service "A"\n}'), null);
  assert.equal(organize('app = system "App" {\n  a = service "A"\n  b = service "B"\n  b below a\n}'), null);
});

test('in C4 Classic, the arrangement is the one of C4 Model: the slanted sides of a service do not count', t => {
  const { arrowsToOutlines, compose } = Arc23,
    result = style => {
      const text = denseDrawing(6).replace('  s1 right-of s0 // manual\n', ''),
        lines = text.split('\n'),
        end = Arc23.parse(text).nodes.get('app').endIndex;
      return Arc23.organizeLevel(Arc23.parse(text), 'app', style, additions => [...lines.slice(0, end), ...additions, ...lines.slice(end)].join('\n'));
    };
  assert.equal(typeof arrowsToOutlines, 'function');
  let read = 0;
  t.mock.method(Arc23, 'compose', (...a) => {
    const scene = compose(...a);
    if (!scene.plain) return scene;
    // the arrows of the screen, which are made only when they are asked for
    return Object.defineProperty({ ...scene, plain: scene.plain }, 'edges', { get: () => (read++, scene.edges) });
  });
  const classic = result('c4-classic');
  assert.ok(classic);
  assert.equal(classic, result('c4'));
  assert.equal(read, 0, 'the arrows of the screen are not made to compare arrangements');
});
