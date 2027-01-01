const test = require('node:test'),
  assert = require('node:assert/strict'),
  { Arc23, denseDrawing, editorInNode, read, TEXTS, NO_EXAMPLES } = require('./helpers.js');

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

// The levels with fewer than two elements inside, as the button does it
const around = editorInNode(),
  // an empty system with four callers
  MAINFRAME = `web = system "Internet Banking" {
  api = service "API"
}
staff = staff "Customer Service"
mainframe = system "Mainframe" // no block yet
atm = system "ATM"
office = staff "Back Office"
web -> mainframe "Gets account information from"
staff -> mainframe "Uses"
atm -> mainframe "Uses"
office -> mainframe "Uses"
`,
  ONE_INSIDE = `user = person "Customer"
bank = external "Bank"
mail = external "Mail"
tax = external "Tax"
sms = external "SMS"
shop = system "Shop" {
  api = service "API"
}
user -> shop.api "Uses"
shop.api -> bank "Charges"
shop.api -> mail "Sends"
shop.api -> tax "Reports"
shop.api -> sms "Sends"
`,
  AROUND = [
    ['an empty system', MAINFRAME, 'mainframe'],
    ['an open component', NO_EXAMPLES ? '' : read('../examples/always-on-agent.arc').replaceAll('\r\n', '\n'), 'agent.run.loop', NO_EXAMPLES],
    ['a system with one element', ONE_INSIDE, 'shop'],
  ];

// on how many sides of the middle there are neighbors, where one in a corner is before or after it in the direction, and how far it is from the center of them, in parts of the whole
function sidesOf(scene, level, direction) {
  const [w, h] = [Arc23.BOX_WIDTH, Arc23.BOX_HEIGHT],
    box = n => [n.x, n.y, n.x + w, n.y + h],
    middle = scene.frame ?? box(scene.nodes.find(n => n.id === level)),
    sides = [0, 0, 0, 0],
    all = [middle];
  for (const n of scene.nodes.filter(n => n.ext)) {
    const [l, t, r, b] = box(n),
      across = [middle[0] - r, l - middle[2]],
      down = [middle[1] - b, t - middle[3]],
      gaps = direction === 'horizontal' ? [...across, ...down] : [...down, ...across];
    assert.ok(Math.max(...gaps) > 0, `${n.id} is over the middle`);
    sides[gaps.findIndex(gap => gap > 0)]++;
    all.push([l, t, r, b]);
  }
  const off = [0, 1].map(k => {
    const [from, to] = [Math.min(...all.map(q => q[k])), Math.max(...all.map(q => q[k + 2]))];
    return Math.abs(from + to - middle[k] - middle[k + 2]) / (to - from);
  });
  return { used: sides.filter(Boolean).length, off: off[0] + off[1] };
}

for (const [name, text, level, skip = false] of AROUND)
  test(`Auto-arrange distributes the neighbors around ${name}`, { skip }, () => {
    for (const style of Arc23.STYLES)
      for (const direction of ['horizontal', 'vertical']) {
        const look = { direction, style, messages: [] },
          where = `${style}, ${direction}`,
          after = around.organize(text, level, look),
          draw = t => Arc23.compose(Arc23.parse(t), level, 1200, 750, direction, style),
          [before, scene] = [text, after].map(draw),
          [was, now] = [before, scene].map(s => sidesOf(s, level, direction));
        assert.notEqual(after, text, where);
        assert.deepEqual(look.messages, ['msg.organized'], where);
        assert.ok(now.used > was.used && now.used >= 3, `${where}: on ${now.used} sides, and it was ${was.used}`);
        // the number of the product: never farther than this, unless it already was
        assert.ok(now.off <= Math.max(was.off, 0.3) + 0.001, `${where}: ${now.off.toFixed(2)} away from the center`);
        const crossings = ({ edges }) => edges.reduce((sum, e, i) => sum + edges.slice(0, i).reduce((s, q) => s + Arc23.countCrossings(e.pts, q.pts), 0), 0);
        assert.equal(crossings(scene), 0, where);
        // only positions and the direction were added, in the level, and everything else is as it was
        const model = Arc23.parse(after);
        assert.equal(model.directions.get(level), direction, where);
        assert.ok(model.hints.length && model.hints.every(h => h.scope === level), where);
        assert.deepEqual(model.rels.map(r => [r.a, r.b, r.label]), Arc23.parse(text).rels.map(r => [r.a, r.b, r.label]), where);
        // and again: nothing to do, and the message offers the button that is now enabled
        const again = { ...look, messages: [] };
        assert.equal(around.organize(after, level, again), after, where);
        assert.deepEqual(again.messages, ['msg.noArrangementClear'], where);
      }
  });

test('Auto-arrange gives a block to an empty element with none, and Clear positions takes it away', async () => {
  for (const direction of ['horizontal', 'vertical']) {
    const after = around.organize(MAINFRAME, 'mainframe', { direction });
    assert.match(after, new RegExp(`\nmainframe = system "Mainframe" \\{ // no block yet\n  direction ${direction}\n(  \\w+ (below|above|right-of|left-of) [\\w, ]+\n)+\\}\natm = `));
    assert.equal(await around.arrange(after, 'mainframe'), MAINFRAME);
  }
});

test('Auto-arrange keeps the positions of the person around an empty system', () => {
  for (const [direction, line] of [['horizontal', 'atm above web // mine'], ['vertical', 'atm RIGHT-OF web // mine'], ['horizontal', 'atm below office own-column']]) {
    const text = MAINFRAME.replace(' // no block yet', ` {\n  direction ${direction}\n  ${line}\n}`),
      after = around.organize(text, 'mainframe', { direction });
    assert.ok(after.includes(`  direction ${direction}\n  ${line}\n`), line);
    assert.equal(Arc23.parse(after).hints.filter(h => h.x === 'atm').length, 1, line);
    assert.equal(around.organize(after, 'mainframe', { direction }), after, line);
  }
});

test('with nothing to improve, the message offers Clear positions only when that button is enabled', () => {
  const alone = 'a = system "A"\nb = system "B"\na -> b "Calls"\n',
    say = (text, level) => {
      const messages = [];
      assert.equal(around.organize(text, level, { direction: 'horizontal', messages }), text);
      return messages;
    };
  assert.deepEqual(say(alone, 'b'), ['msg.noArrangement']);
  assert.deepEqual(say(alone.replace('"B"', '"B" {\n  direction horizontal\n}'), 'b'), ['msg.noArrangementClear']);
  // the same in a level with more elements
  const two = 'app = system "App" {\n  a = service "A"\n  b = service "B"\n  a -> b "Calls"\n}\n';
  assert.deepEqual(say(two, 'app'), ['msg.noArrangement']);
  for (const [id, sentence, button] of [['en', 'No better arrangement found.', 'Clear positions'], ['pt', 'Não encontrei uma disposição melhor.', 'Limpar posições']]) {
    const texts = TEXTS[id];
    assert.equal(texts['msg.noArrangement'], sentence);
    assert.ok(texts['msg.noArrangementClear'].startsWith(sentence + ' ') && texts['msg.noArrangementClear'].includes(button));
  }
});

test('around a level with more than 30 arrows, Auto-arrange does not try, and says so', t => {
  // each neighbor has `parts` connections, which are joined in one arrow
  const hub = (n, parts) =>
      `s = system "Hub"\n${Array.from({ length: n }, (_, i) =>
        [`x${i} = system "Neighbor ${i}" {`, ...Array.from({ length: parts }, (_, j) => `  c${j} = service "Part ${j}"`), '}', ...Array.from({ length: parts }, (_, j) => `s -> x${i}.c${j} "Reads"`)].join('\n'),
      ).join('\n')}\n`,
    compose = t.mock.method(Arc23, 'compose'),
    arrange = n => Arc23.organizeLevel(Arc23.parse(hub(n, 1)), 's', 'sketch', lines => lines.join('\n'), { vertical: true });
  assert.equal(arrange(31), false);
  assert.equal(compose.mock.callCount(), 0);
  assert.ok(arrange(30), 'with 30, it still arranges');
  const click = (n, parts) => {
    const messages = [], text = hub(n, parts), after = around.organize(text, 's', { direction: 'vertical', messages });
    return [messages, after === text];
  };
  assert.deepEqual(click(31, 1), [['msg.tooManyToArrange'], true]);
  assert.deepEqual(click(30, 1), [['msg.organized'], false]);
  // it counts the arrows that the person sees: 60 connections in 30 arrows are not too many
  assert.deepEqual(click(30, 2), [['msg.organized'], false]);
  // and also the ones to the whole level that it does not repeat, which take as long: two connections of each neighbor, one arrow
  const detailed = n => `s = system "S" {\n  a = service "A"\n}\n${Array.from({ length: n }, (_, i) => `x${i} = system "Neighbor ${i}"\ns -> x${i} "Reads"\ns.a -> x${i} "Writes"`).join('\n')}\n`,
    said = n => {
      const messages = [];
      around.organize(detailed(n), 's', { direction: 'vertical', messages });
      return messages;
    };
  assert.equal(Arc23.compose(Arc23.parse(detailed(16)), 's').edges.length, 16);
  assert.notDeepEqual(said(15), ['msg.tooManyToArrange']);
  assert.deepEqual(said(16), ['msg.tooManyToArrange']);
  assert.equal(TEXTS.en['msg.tooManyToArrange'], 'This level has too many connections to arrange.');
  assert.equal(TEXTS.pt['msg.tooManyToArrange'], 'Este nível tem conexões demais para organizar.');
});

test('in the vertical Overview, Auto-arrange keeps the direction and the positions of the person as they were typed', () => {
  const boxes = ['a', 'b', 'c', 'd', 'e', 'f'],
    text = `title "Shop"
direction vertical // as the team likes it
${boxes.map(id => `${id} = system "${id.toUpperCase()}"`).join('\n')}
a -> b "1"
a -> c "2"
a -> d "3"
b -> e "4"
c -> e "5"
d -> f "6"
e -> f "7"
f -> a "8"
d Right-Of a // mine
`,
    messages = [],
    after = around.organize(text, '', { direction: 'vertical', messages });
  assert.deepEqual(messages, ['msg.organized']);
  assert.ok(after.startsWith(text), after);
  assert.ok(after.length > text.length);
  assert.equal(Arc23.parse(after).directions.get(''), 'vertical');
  // and with no direction line, the one added is vertical too
  const free = text.replace(/^direction.*\n/m, ''),
    written = around.organize(free, '', { direction: 'vertical' });
  assert.ok(written.startsWith(free + 'direction vertical\n'), written);
});

test('with nothing to arrange in the drawing, Auto-arrange makes no drawing and says that nothing is better', t => {
  const compose = t.mock.method(Arc23, 'compose');
  for (const text of ['', 'title "Empty"\n', 'a = system "A"\n', 'a = system "A" {\n  b = service "B"\n}\n'])
    for (const level of text.includes('{') ? ['a', 'a.b'] : text.includes('system') ? ['', 'a'] : ['']) {
      assert.equal(Arc23.organizeLevel(Arc23.parse(text), level, 'sketch', () => assert.fail()), null, text);
      assert.equal(compose.mock.callCount(), 0, text);
      const messages = [];
      for (const direction of ['horizontal', 'vertical']) assert.equal(around.organize(text, level, { direction, messages }), text);
      assert.deepEqual(messages, ['msg.noArrangement', 'msg.noArrangement'], text);
      compose.mock.resetCalls();
    }
});
