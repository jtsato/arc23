// The arrow to the whole of the open level, which is not drawn when it would only repeat one to something inside it
const test = require('node:test'),
  assert = require('node:assert/strict'),
  { Arc23, loadExports } = require('./helpers.js');

const LINKS = `customer -> banking "Views account balances"
banking -> mainframe "Gets account information from"
banking -> email "Sends e-mail using"
email -> customer "Sends e-mails to"
customer -> banking.web "Visits" "HTTPS"
customer -> banking.spa "Views"
customer -> banking.mobile "Views"
banking.api -> mainframe "Makes API calls" "XML/HTTPS"
banking.api -> email "Sends e-mail using" "SMTP"
banking.api.mail -> email "Sends e-mail using" "SMTP"
banking.api.facade -> mainframe "Makes API calls" "XML/HTTPS"
banking.spa -> banking.api "Makes API calls" "JSON/HTTPS"
banking.mobile -> banking.api "Makes API calls" "JSON/HTTPS"
banking.api -> banking.db "Reads from and writes to" "JDBC"
banking.spa -> banking.api.signin "Makes API calls" "JSON/HTTPS"
banking.api.security -> banking.db "Reads from and writes to" "JDBC"
`,
  // drawn first as a whole and then in detail, as the example of the C4 model
  BANK = `customer = person "Customer"
banking = system "Internet Banking" {
  spa = web "Single-Page Application"
  mobile = mobile "Mobile App"
  web = service "Web Application"
  api = service "API Application" {
    signin = api "Sign In"
    security = component "Security"
    mail = component "E-mail"
    facade = component "Mainframe Facade"
  }
  db = database "Database"
}
mainframe = system "Mainframe"
email = system "E-mail System"
${LINKS}`,
  // the arrows that stop at the frame of a level
  toFrame = (scene, level) => scene.edges.filter(e => [e.a, e.b].includes(level)).map(e => `${e.a}>${e.b}`),
  each = check => {
    for (const style of Arc23.STYLES) for (const direction of ['horizontal', 'vertical', 'auto']) check(style, direction);
  };

test('inside a level, an arrow to the whole of it does not repeat one to something inside', () => {
  const model = Arc23.parse(BANK);
  each((style, direction) => {
    const draw = level => Arc23.compose(model, level, 1200, 750, direction, style),
      [system, container] = ['banking', 'banking.api'].map(draw);
    assert.deepEqual(toFrame(system, 'banking'), []);
    assert.deepEqual(toFrame(container, 'banking.api'), ['banking.mobile>banking.api']);
    for (const scene of [system, container]) {
      // nobody is told that it was left out, and no neighbor leaves with it
      assert.deepEqual(model.notices, []);
      assert.ok(scene.repeated.length);
      assert.equal(scene.labelBoxes.length, scene.edges.filter(e => e.text.length).length);
    }
    assert.deepEqual(system.nodes.filter(n => n.ext).map(n => n.id).sort(), ['customer', 'email', 'mainframe']);
    // the level above still has them, with their own text
    const above = draw('').edges.map(e => `${e.a}>${e.b} ${e.text.join(' ')}`);
    for (const arrow of ['customer>banking Views account balances', 'banking>mainframe Gets account information from', 'banking>email Sends e-mail using'])
      assert.ok(above.some(a => a.startsWith(arrow)), arrow);
  });
});

test('an arrow that leaves hides none that arrives, and the one to the whole comes back with the last in detail gone', () => {
  const boxes = 'p = person "P"\ns = system "S" {\n  a = service "A" {\n    k = component "K"\n  }\n  b = service "B"\n}\nt = system "T" {\n  x = service "X"\n}\n',
    shown = (links, level = 's') => toFrame(Arc23.compose(Arc23.parse(boxes + links.join('\n')), level), level).sort();
  assert.deepEqual(shown(['p -> s "Uses"', 's.a -> p "Warns"']), ['p>s']);
  assert.deepEqual(shown(['s -> p "Tells"', 'p -> s.a "Uses"']), ['s>p']);
  assert.deepEqual(shown(['p -> s "Uses"', 's -> p "Tells"', 'p -> s.a "Uses"']), ['s>p']);
  assert.deepEqual(shown(['p -> s "Uses"', 's -> p "Tells"', 'p -> s.a "Uses"', 's.b -> p "Warns"']), []);
  // another neighbor does not count
  assert.deepEqual(shown(['p -> s "Uses"', 't -> s.a "Uses"']), ['p>s']);
  // asynchronous or not, several of them, and to a part of a part or from one
  assert.deepEqual(shown(['p --> s "Uses"', 'p -> s "Asks"', 'p -> s.a.k "Uses"']), []);
  assert.deepEqual(shown(['t -> s "Uses"', 't.x -> s "Asks"', 't.x -> s.a "Uses"']), []);
  // the last one in detail
  assert.deepEqual(shown(['p -> s "Uses"', 'p -> s.a "Uses"', 'p -> s.b "Uses"']), []);
  assert.deepEqual(shown(['p -> s "Uses"', 'p -> s.b "Uses"']), []);
  assert.deepEqual(shown(['p -> s "Uses"']), ['p>s']);
  // inside the container, an arrow to the system around it is not there, and hides nothing
  assert.deepEqual(shown(['p -> s "Uses"', 'p -> s.a "Uses"'], 's.a'), ['p>s.a']);
  // inside a component there is nothing to repeat
  assert.deepEqual(shown(['p -> s.a.k "Uses"', 'p -> s.a "Uses"'], 's.a.k'), ['p>s.a.k']);
});

// The same level drawn with every arrow: only the ones to the whole are not there any more
test('without the repeated arrow, all the others, their texts, the title and the elements stay where they were', () => {
  const places = ['', '  email below spa\n  mainframe right-of api\n', '  customer above web\n  db below api\n'];
  let hidden = 0;
  for (const [i, place] of places.entries()) {
    // with a loose element too, which takes a free spot
    const model = Arc23.parse(BANK.replace('  db = database "Database"\n', `  db = database "Database"\n  logs = files "Logs"\n${place}`).replace(i ? '' : 'email -> customer "Sends e-mails to"\n', ''));
    for (const level of ['banking', 'banking.api'])
      each((style, direction) => {
        if (direction === 'auto') return;
        const scene = Arc23.compose(model, level, 1200, 750, direction, style),
          view = Arc23.buildView(model, level),
          { title } = model.nodes.get(level),
          { width } = Arc23.styleOf(style).frame.title,
          owner = model.nodes.get(level),
          full = Arc23.layout(
            {
              ...view, level, title, style: Arc23.styleOf(style), w: 1200, h: 750, wholeEdges: view.allWhole, repeated: null,
              titleWidth: width(model, owner), underTitle: width(model, { ...owner, title: '' }),
              hints: model.hints.filter(d => d.scope === level),
            },
            direction === 'horizontal',
          ),
          at = ({ nodes, frame, titleAt }) => [nodes.map(n => [n.id, n.x, n.y]), frame, titleAt],
          // the drawing with no outline of its own, which a style may add
          plain = scene.plain ?? scene,
          lines = list => list.filter(e => !e.outer && !view.repeated.has(`${e.a}>${e.b}`)).map(e => [e.a, e.b, e.pts, e.labelAt]),
          where = `${level}, ${style}, ${direction}, ${place}`;
        assert.deepEqual(at(scene), at(full), where);
        assert.deepEqual(lines(plain.edges), lines(full.edges), where);
        // the arrow between two neighbors, which goes around everything, may take the room that is left
        hidden += full.edges.length - scene.edges.length;
        if (view.outerEdges.length) return;
        const [x, y, w, h] = scene.bounds,
          [u, v, r, b] = full.bounds;
        assert.ok(x >= u && y >= v && x + w <= u + r + 0.001 && y + h <= v + b + 0.001, `${where}: no room for what is not there`);
      });
  }
  assert.ok(hidden > 50, `${hidden} arrows`);
});

test('the image, what it says to a screen reader and the copy to Excalidraw do not have it either', () => {
  const model = Arc23.parse(BANK),
    { copy } = loadExports().find(x => x.id === 'excalidraw');
  for (const style of Arc23.STYLES) {
    const svg = Arc23.renderSvg(model, 'banking', 'horizontal', style);
    assert.doesNotMatch(svg, /account balances/i);
    assert.doesNotMatch(svg, /Gets account/i);
    assert.match(Arc23.renderSvg(model, '', 'horizontal', style), /account balances/i);
    const scene = Arc23.compose(model, 'banking', 1200, 750, 'horizontal', style);
    scene.content = scene.bounds;
    const { elements } = JSON.parse(copy({ scene, model, level: 'banking' }));
    assert.ok(!elements.some(e => /account balances|Gets account/.test(e.text ?? '')), style);
    assert.equal(elements.filter(e => e.type === 'arrow').length, scene.edges.length, style);
  }
});

test('undo shows a change of an arrow that the open level does not repeat in the level above, and its return in the open one', () => {
  const where = (from, to, open) => {
    const [before, after] = [from, to].map(Arc23.parse);
    return Arc23.whereChanged(before, after, open)?.level;
  };
  assert.equal(where(BANK, BANK.replace('Views account balances', 'Pays'), 'banking'), '');
  assert.equal(where(BANK, BANK.replace('customer -> banking "Views account balances"\n', ''), 'banking'), '');
  // inside, it is the container that is not repeated: the level above is the one of the system
  assert.equal(where(BANK, BANK.replace('banking.spa -> banking.api "Makes', 'banking.spa -> banking.api "Now makes'), 'banking.api'), 'banking');
  // the last one in detail goes, and the one to the whole comes
  assert.equal(where(BANK, BANK.replace(/banking\.api(\.facade)? -> mainframe.*\n/g, ''), 'banking'), 'banking');
});
