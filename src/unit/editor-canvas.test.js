const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  { Arc23, TOOL, read, crowd, denseDrawing } = require('./helpers.js');

// The part of the editor that drops a box or changes its owner, with the screen left out. complete counts the drawings
// made with arrows for the attempts, and texts keeps the text of each composition
function editorInNode() {
  const made = { complete: 0, texts: [] },
    textOf = new WeakMap(),
    parse = t => {
      const model = Arc23.parse(t);
      textOf.set(model, t);
      return model;
    },
    compose = (...a) => {
      made.texts.push(textOf.get(a[0]));
      const scene = Arc23.compose(...a);
      if (scene.edges) made.complete++;
      return scene;
    },
    saved = globalThis.Arc23;
  globalThis.Arc23 = { ...Arc23, compose, parse };
  const load = f => {
    delete require.cache[require.resolve(`../src/editor/${f}.js`)];
    require(`../src/editor/${f}.js`);
  };
  load('state');
  const { editor } = globalThis.Arc23,
    { state } = editor,
    source = { value: '' },
    buttons = {},
    // what the screen does: reads the text and draws the level
    update = () => {
      state.model = Arc23.parse(source.value);
      state.scene = Arc23.compose(state.model, state.level, 1200, 750, 'vertical');
    };
  Object.assign(editor, {
    source,
    update,
    undoStack: [],
    $: id => (buttons[id] ??= {}),
    t: key => key,
    DIRECTIONS: ['vertical', 'horizontal'],
    canOpen: () => false,
    toast: () => {},
    smoothly: change => change(),
    settleDrawing: () => true,
    parentId: id => id.split('.').slice(0, -1).join('.'),
    levelName: id => id,
    plural: (n, one, more) => `${n} ${n === 1 ? one : more}`,
    clearSelection: () => {},
  });
  load('code/edit');
  load('canvas/positions');
  load('canvas/drop');
  globalThis.Arc23 = saved;
  const act = (text, level, change) => {
    source.value = text;
    state.level = level;
    update();
    made.complete = 0;
    made.texts = [];
    return change() === false ? null : { ...made, text: source.value };
  };
  return {
    // drops the box on a point of a level of the text, and gives the text after it
    drop: (text, level, id, x, y) =>
      act(text, level, () => {
        const box = state.scene.nodes.find(n => n.id === id),
          slot = editor.findSlot(box, x, y);
        if (!slot) return false;
        editor.dropInto(box, slot);
      }),
    // the same with the key held: gives also the place, in the frame of before, and the scene of after
    leave: (text, id, x, y) => {
      let owner, slot;
      const after = act(text, '', () => {
        const box = state.scene.nodes.find(n => n.id === id);
        owner = editor.findOwner(box, x, y, x, y, true);
        if (!owner?.external) return false;
        slot = editor.findSlot({ ...box, ext: 1 }, x, y, true);
        editor.leaveCompany(box, slot);
      });
      return after && { ...after, slot, scene: state.scene, model: state.model };
    },
    changeOwner: (text, level, id, to) => act(text, level, () => editor.changeOwner(id, to)),
    place: (text, level, ...position) => act(text, level, () => editor.placeBeside(...position)).text,
    flip: (text, level) => act(text, level, buttons.direction.onclick).text,
    organize: (text, level) => act(text, level, buttons.organize.onclick).text,
    arrange: async (text, level) => {
      source.value = text;
      state.level = level;
      update();
      await editor.autoArrange();
      return source.value;
    },
  };
}

test('Direction turns just the open level twice, keeping references, spacing and comments', () => {
  const { flip } = editorInNode(),
    text = `app = system "Application" {
  metadata {
    direction : "north"
  }
  a = service "A"
  b = service "B"
  c = service "C"
  d = service "D"
  e = service "E"
  f = service "F"
  direction   vertical // vertical
  c   below  a , b   own-column    // below own-column
  d above b
  e right-of c own-row
  f left-of d
}
other = system "Other"
direction horizontal
other below app
`,
    turned = text.replace('   vertical', '   horizontal')
      .replace('below  a , b   own-column', 'right-of  a , b   own-row')
      .replace('d above', 'd left-of').replace('e right-of c own-row', 'e below c own-column').replace('f left-of', 'f above');
  assert.equal(flip(text, 'app'), turned);
  assert.equal(flip(turned, 'app'), text);
  for (const capitalize of [word => word.toUpperCase(), word => word[0].toUpperCase() + word.slice(1)]) {
    const styled = text.replace(/direction|vertical|below|above|right-of|left-of|own-column|own-row/g, capitalize);
    assert.equal(flip(flip(styled, 'app'), 'app'), styled);
  }
  const landscape = text.replace('direction horizontal', 'direction vertical').replace('other below', 'other right-of');
  assert.equal(flip(text, ''), landscape);
  assert.equal(flip(landscape, ''), text);
  const implicit = text.replace('  direction   vertical // vertical\n', '');
  assert.equal(flip(flip(implicit, 'app'), 'app'), implicit.replace('{\n', '{\n  direction vertical\n'));
});

for (const direction of ['horizontal', 'vertical'])
  test(`Auto-arrange connects all 30 boxes of the dense benchmark in the ${direction} direction`, () => {
    const { organize } = editorInNode(),
      text = denseDrawing(30).replace('{', `{\n  direction ${direction}`),
      arranged = organize(text, 'app'),
      model = Arc23.parse(arranged);
    assert.equal(model.directions.get('app'), direction);
    assert.ok(arranged.split('\n').includes('  s1 right-of s0 // manual'));
    assert.equal(model.hints.length, 29);
    assert.equal(model.rels.length, 122);
  });

test('Auto-arrange keeps metadata, comments and manual positions inside the open level', () => {
  const { organize, flip } = editorInNode(),
    text = `app = system "Application" {
  metadata {
    direction : "north"
  }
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
`,
    arranged = organize(text, 'app');
  assert.ok(arranged.startsWith(text.slice(0, text.indexOf('  direction vertical'))));
  assert.ok(arranged.includes('  direction vertical // keep this note\n  jobs below api // manual\n'));
  assert.ok(arranged.endsWith(text.slice(text.indexOf('\n}\n'))));
  assert.equal(Arc23.parse(arranged).hints.length, 4);
  assert.equal(organize(arranged, 'app'), arranged);
  assert.equal(organize(flip(text, 'app'), 'app'), flip(arranged, 'app'));
  const mixed = source => source.replace('direction vertical', 'Direction vErTical').replace('jobs below', 'jobs bELow');
  assert.equal(organize(mixed(text), 'app'), mixed(arranged));
  const free = text.replace(/  direction vertical[^}]+/, '');
  assert.equal(Arc23.parse(organize(free, 'app')).directions.get('app'), 'vertical');
  assert.equal(Arc23.parse(organize(free, 'app')).hints.length, 4);
});

test('dropping a box composes no arrows for the attempts, and each text only once', () => {
  const { drop } = editorInNode(),
    text = crowd({ outer: true, hints: true }),
    scene = Arc23.compose(Arc23.parse(text), 's', 1200, 750, 'vertical'),
    boxes = scene.nodes.filter(n => !n.ext);
  let attempts = 0;
  for (const box of boxes)
    for (const to of boxes) {
      if (box === to) continue;
      const after = drop(text, 's', box.id, to.x + 30, to.y + 90);
      if (!after) continue;
      assert.equal(after.complete, 0);
      assert.equal(new Set(after.texts).size, after.texts.length);
      attempts += after.texts.length;
    }
  assert.ok(attempts > boxes.length ** 2);
});

// a system with one box for each letter, and the lines given
const small = (letters, ...lines) =>
  's = system "S" {\n' +
  [...letters].map(i => `  ${i} = service "${i.toUpperCase()}"\n`).join('') +
  lines.map(l => `  ${l}\n`).join('') +
  '}\n';

// the same text once every position had to be written
const written = (text, ...hints) =>
  text.replace('}\n', ['', 'direction vertical', ...hints].map(l => (l ? `  ${l}\n` : '\n')).join('') + '}\n');

test('writing the position of every box chooses the same text among positions equally close', () => {
  const { drop } = editorInNode();
  // these drops have equally close positions to choose from
  for (const [text, id, x, y, hints] of [
    [small('abcde', 'a -> b', 'b -> e'), 's.b', 148, 670, ['d below c', 'b below c, e']],
    [small('abcd', 'c -> d'), 's.b', 216, 490, ['d below c']],
    [small('abcd', 'a -> c', 'c -> d'), 's.c', -252, 250, []],
  ])
    assert.equal(drop(text, 's', id, x, y).text, written(text, ...hints));
});

test('with a loose box, only the attempts that may win or be accepted are drawn in full', () => {
  const { drop } = editorInNode(),
    text = small('abcdefg', 'a -> b', 'a -> c', 'b -> d', 'c -> d', 'f below d'),
    after = drop(text, 's', 's.e', 20, 380);
  assert.equal(after.complete, 2);
  assert.equal(new Set(after.texts).size, after.texts.length);
});

test('changing the owner of a box composes no arrows for the attempts', () => {
  const { changeOwner } = editorInNode(),
    text =
      's = system "S" {\n  a = service "A" {\n    z = service "Z"\n  }\n' +
      [...'bcde'].map(i => `  ${i} = service "${i.toUpperCase()}"\n`).join('') +
      '  a -> b\n  b -> c\n  c -> d\n  c -> e\n}\n',
    after = changeOwner(text, 's', 's.e', 's.a');
  assert.equal(after.complete, 0);
  assert.equal(
    after.text,
    's = system "S" {\n  a = service "A" {\n    z = service "Z"\n    e = service "E"\n  }\n  b = service "B"\n  c = service "C"\n  d = service "D"\n  a -> b\n  b -> c\n  c -> d\n  c -> a.e\n\n  direction vertical\n  b below a\n}\n',
  );
});

// Systems of a company, one of them with something inside, connections to the inside and positions beside it
const COMPANY = `title "Company"
shop = system "Shop" "Sells" { // the first one
  web = web "Site"
  api = service "API"
  web -> api "Calls"
  api right-of web
}
stock = system "Stock"
bill = system "Billing"
buyer = person "Buyer"
bank = external "Bank"
buyer -> shop.web "Buys in"
shop.api -> stock "Reserves in"
stock -> bill "Tells"
bill -> bank "Charges"
`,
  POSITIONS = 'direction horizontal\nstock right-of shop // after the shop\nbill below stock\nbuyer left-of shop\n';

test('a system that leaves the company only changes its type, and goes to the side where it was dropped', () => {
  const { leave } = editorInNode();
  for (const hints of ['', POSITIONS])
    for (const id of ['shop', 'stock', 'bill']) {
      const text = COMPANY + hints,
        { frame: f, nodes } = Arc23.compose(Arc23.parse(text), '', 1200, 750, 'vertical'),
        [x, y] = [(f[0] + f[2]) / 2 - 100, (f[1] + f[3]) / 2 - 50],
        places = { right: [f[2] + 60, y], left: [f[0] - 300, y], below: [x, f[3] + 60], above: [x, f[1] - 200] };
      for (const [side, at] of Object.entries(places)) {
        const after = leave(text, id, ...at),
          where = `${id} ${side}`,
          // without the positions, which may change
          lines = t => t.split('\n').filter(l => l && !/^(direction|\w+ (above|below|left-of|right-of)) /.test(l));
        assert.deepEqual(lines(after.text), lines(text.replace(id + ' = system', id + ' = external')), where);
        const g = after.scene.frame,
          n = after.scene.nodes.find(n => n.id === id);
        assert.ok({ right: n.x >= g[2], left: n.x + 200 <= g[0], below: n.y >= g[3], above: n.y + 100 <= g[1] }[side], where);
        // the ones that stay keep their order
        const inner = scene => scene.filter(n => !n.ext && n.id !== id),
          [a, b] = inner(nodes),
          [c, d] = [a, b].map(q => inner(after.scene.nodes).find(n => n.id === q.id));
        for (const axis of ['x', 'y'])
          if (Math.abs(a[axis] - b[axis]) > 40 && Math.abs(c[axis] - d[axis]) > 40)
            assert.equal(Math.sign(a[axis] - b[axis]), Math.sign(c[axis] - d[axis]), where);
        // the positions beside it have another box
        for (const h of after.model.hints) if (!h.scope) assert.ok(![h.y, ...h.ys].includes(id), after.text);
      }
    }
});

test('a system placed beside a box outside the frame stays on the side where it was dropped', () => {
  // without the connection of c, p0 and the box beside it go to the other side of the frame
  const text = `a = system "A"
b = system "B"
c = system "C"
p0 = person "P0"
p1 = external "P1"
p2 = person "P2"
c -> p1
a -> p1
a -> p2
a -> b
p0 -> c
b right-of a
c below a
p1 above a
p2 right-of p0
`,
    { frame: f } = Arc23.compose(Arc23.parse(text), '', 1200, 750, 'vertical'),
    { slot, scene } = editorInNode().leave(text, 'c', (f[0] + f[2]) / 2 - 100, f[1] - 220);
  assert.equal(slot.reference.id, 'p2');
  assert.ok(scene.nodes.find(n => n.id === 'c').y + 100 <= scene.frame[1]);
});

test('only a system in the frame of a company leaves it, with its center outside', () => {
  const { leave } = editorInNode(),
    company = COMPANY + 'team = staff "Team"\nevents = queue "Events"\n',
    f = Arc23.compose(Arc23.parse(company), '', 1200, 750, 'vertical').frame,
    out = [f[2] + 60, f[1] + 50];
  assert.ok(leave(company, 'bill', ...out));
  // more than half of it still inside
  assert.equal(leave(company, 'bill', f[2] - 110, f[1] + 50), null);
  for (const id of ['team', 'events', 'bank', 'buyer']) assert.equal(leave(company, id, ...out), null, id);
  assert.equal(leave('a = system "A"\nb = service "B"\n', 'a', 5000, 0), null, 'with one system there is no frame');
});

// the rule of the arrow keys, with the little of the page that selection.js uses when it loads
function arrowsInNode() {
  const editor = { $: () => ({}), drawing: { addEventListener: () => {} }, readSaved: () => null },
    page = vm.createContext({
      Arc23: { editor, BOX_WIDTH: Arc23.BOX_WIDTH, BOX_HEIGHT: Arc23.BOX_HEIGHT },
      matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    });
  vm.runInContext(read('src/editor/canvas/selection.js'), page);
  return editor.nearestBox;
}

const RIGHT = [1, 0],
  LEFT = [-1, 0],
  DOWN = [0, 1],
  UP = [0, -1],
  at = places => Object.entries(places).map(([id, [x, y]]) => ({ id, x, y }));

test('an arrow key goes to the closest box on that side, one in line before a diagonal one', () => {
  const nearest = arrowsInNode(),
    // near is closer, but diagonal; far is in line with o, even if not exactly
    boxes = at({ o: [0, 0], far: [900, 100], near: [300, 200], below: [0, 500] });
  assert.equal(nearest(boxes, 'o', RIGHT), 'far');
  assert.equal(nearest(boxes, 'o', DOWN), 'below');
  // with no box in line, a diagonal one counts
  assert.equal(nearest(boxes, 'far', DOWN), 'near');
  assert.equal(nearest(boxes, 'o', LEFT), undefined);
  assert.equal(nearest(boxes, 'o', UP), undefined);
  // a box hardly ahead is not on that side
  assert.equal(nearest(at({ o: [0, 0], beside: [1, 400] }), 'o', RIGHT), undefined);
});

test('of two boxes as close to an arrow key, the higher one, and then the one more to the left', () => {
  const nearest = arrowsInNode();
  for (const [places, way, expected] of [
    [{ o: [0, 0], low: [400, 100], high: [400, -100] }, RIGHT, 'high'],
    [{ o: [0, 0], right: [100, 400], left: [-100, 400] }, DOWN, 'left'],
    // the same sum of ahead and twice across, 500: the higher one
    [{ o: [0, 0], low: [300, 100], high: [500, 0] }, RIGHT, 'high'],
  ]) {
    const boxes = at(places);
    assert.equal(nearest(boxes, 'o', way), expected);
    assert.equal(nearest(boxes.reverse(), 'o', way), expected);
  }
});

test('what differs only by rounding is a tie for an arrow key', () => {
  const nearest = arrowsInNode();
  for (const [places, way, expected] of [
    // as far as each other: the higher one, and these are as high, so the one more to the left
    [{ o: [0, 0], left: [-150.00000009, 138], right: [150, 137.99999991] }, DOWN, 'left'],
    [{ o: [0, 0], left: [-150, 138], right: [149.99999991, 137.99999991] }, DOWN, 'left'],
    // as far, at different heights: the higher one
    [{ o: [0, 0], low: [137.99999991, 100], high: [138.00000009, -100] }, RIGHT, 'high'],
  ]) {
    const boxes = at(places);
    assert.equal(nearest(boxes, 'o', way), expected);
    assert.equal(nearest(boxes.reverse(), 'o', way), expected);
  }
});

test('a diagonal box counts for an arrow key only when it is half the height of a box ahead', () => {
  const nearest = arrowsInNode(),
    half = Arc23.BOX_HEIGHT / 2;
  assert.equal(nearest(at({ o: [0, 0], aside: [1200, 14] }), 'o', DOWN), undefined);
  assert.equal(nearest(at({ o: [0, 0], aside: [1200, half - 1] }), 'o', DOWN), undefined);
  assert.equal(nearest(at({ o: [0, 0], aside: [1200, half] }), 'o', DOWN), 'aside');
  assert.equal(nearest(at({ o: [0, 0], aside: [half - 1, 1200] }), 'o', RIGHT), undefined);
  // one in line needs only to be ahead
  assert.equal(nearest(at({ o: [0, 0], below: [100, 14] }), 'o', DOWN), 'below');
});

test('in every level of the examples and of the test models, the arrow keys reach every box from any other', () => {
  const nearest = arrowsInNode(),
    // a copy of src alone has no tests folder
    folders = ['example', '../tests/models', '../tests/tests'].map(f => path.join(TOOL, f)).filter(f => fs.existsSync(f));
  let levels = 0;
  for (const folder of folders)
    for (const name of fs.readdirSync(folder).filter(f => f.endsWith('.arc'))) {
      const M = Arc23.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical'])
          for (const level of Arc23.levelsOf(M)) {
            const boxes = Arc23.compose(M, level, 1200, 750, direction, style).nodes,
              steps = new Map(boxes.map(n => [n.id, [RIGHT, LEFT, DOWN, UP].map(d => nearest(boxes, n.id, d))]));
            for (const { id } of boxes) {
              const reached = new Set([id]);
              for (const from of reached) for (const to of steps.get(from)) if (to) reached.add(to);
              assert.equal(reached.size, boxes.length, `${name} ${style} ${direction} ${level} from ${id}`);
            }
            levels++;
          }
    }
  console.log(`arrow keys checked in ${levels} levels`);
});

// the box "core" has nothing inside: its level shows only the boxes of others, "web" and "store"
const AROUND = 'title "Shop"\nweb = web "Web"\nstore = database "Store"\nweb -> core "Asks"\ncore -> store "Reads"\n',
  EMPTY_BOXES = {
    'with no block': 'core = service "Core"\n',
    'with a comment at the end of the line': 'core = service "Core" "What // it does"   // a note, "quoted" {\n',
    'with a comment right after it': 'core = service "Core"// note\n',
    'with spaces at the end of the line': 'core = service "Core"  \n',
    'on the last line, with no line break after it': 'core = service "Core"',
    'with only metadata': 'core = service "Core" { // note\n  metadata {\n    squad: "Payments"\n  } // end\n}\n',
    'with metadata and blank lines': 'core = service "Core" {\n\n  metadata {\n\n    squad: "Payments"\n  }\n\n}\n',
    'with only a comment inside': 'core = service "Core" {\n  // nothing yet\n}\n',
  };

for (const [name, box] of Object.entries(EMPTY_BOXES))
  test(`position and direction in a box ${name} go inside it, and the text goes back to the start`, async () => {
    const { place, drop, flip, arrange } = editorInNode(),
      text = AROUND + box,
      written = t => {
        const { hints, directions, nodes } = Arc23.parse(t);
        assert.ok(hints.every(h => h.scope === 'core'), t);
        assert.deepEqual([...directions.keys()], ['core'], t);
        assert.equal(t.match(/^\s*direction /gm).length, 1, t);
        assert.deepEqual([...nodes.keys()], [...Arc23.parse(text).nodes.keys()], t);
        assert.ok(t.startsWith(AROUND), t);
        return hints.length;
      };
    const placed = place(text, 'core', 'store', 'above', 'web');
    assert.equal(written(placed), 1);
    assert.equal(await arrange(placed, 'core'), text);
    assert.equal(place(placed, 'core', 'store', ''), text);

    const web = Arc23.compose(Arc23.parse(text), 'core', 1200, 750, 'vertical').nodes.find(n => n.id === 'web'),
      dropped = drop(text, 'core', 'store', web.x, web.y - 260).text;
    assert.ok(written(dropped) > 0);
    assert.equal(await arrange(dropped, 'core'), text);

    let turned = text;
    for (let i = 1; i <= 5; i++) {
      turned = flip(turned, 'core');
      assert.equal(written(turned), 0);
      assert.equal(Arc23.parse(turned).directions.get('core'), i % 2 ? 'horizontal' : 'vertical');
    }
    assert.equal(await arrange(turned, 'core'), text);
    // a position after the direction
    const both = place(turned, 'core', 'store', 'above', 'web');
    assert.equal(written(both), 1);
    assert.equal(await arrange(both, 'core'), text);
    assert.equal(place(both, 'core', 'store', ''), text);
  });

test('a position in a box with no block keeps the indentation and is all that is written', () => {
  const { place } = editorInNode(),
    text = 'web = web "Web"\ns = system "S" {\n  core = service "Core"   // note\n  store = database "Store"\n}\n';
  assert.equal(
    place(text + 'web -> s.core "Asks"\ns.core -> s.store "Reads"\n', 's.core', 's.store', 'above', 'web').split('web ->')[0],
    text.replace('"Core"   // note', '"Core" {   // note\n    direction vertical\n    store above web\n  }'),
  );
});

test('an empty { } goes away when the last position does, and a block with something inside stays', async () => {
  const { place, arrange } = editorInNode(),
    empty = AROUND + 'core = service "Core" { // note\n}\n',
    placed = place(empty, 'core', 'store', 'above', 'web');
  // where there is a block, the text is the one of always
  assert.equal(placed, AROUND + 'core = service "Core" { // note\n\n  direction vertical\n  store above web\n}\n');
  for (const back of [await arrange(placed, 'core'), place(placed, 'core', 'store', '')])
    assert.equal(back, AROUND + 'core = service "Core" // note\n');
  const noted = AROUND + 'core = service "Core" {\n} // end\n';
  assert.equal(await arrange(place(noted, 'core', 'store', 'above', 'web'), 'core'), noted);
});

function scopeEditor(text, model, level = 's') {
  const source = { value: text }, notices = [], state = { model, level, scene: { nodes: [], edges: [], horizontal: true }, selection: null };
  const editor = {
    state, source, toast: (type, f) => notices.push(f()), smoothly: f => f(),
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
  for (const file of ['canvas/connections.js', 'canvas/positions.js'])
    vm.runInNewContext(read('src/editor/' + file), { Arc23 });
  return { editor, state, source, notices };
}

function scopeModel() {
  const nodes = new Map([
    ['s', { title: 'S', lineIndex: 0, endIndex: 3 }],
    ['s.a', { title: 'A' }], ['s.b', { title: 'B' }],
    ['outside', { title: 'Outside' }], ['s.outside', { title: 'Outside' }],
  ]);
  return { nodes, hints: [], directions: new Map(), rels: [], shortName: (id, scope) => scope === 's' && id === 'outside' ? null : scope === 's' && id.startsWith('s.') ? id.slice(2) : id };
}

test('moving an endpoint relocates an unreachable relation and keeps its data', () => {
  const model = scopeModel();
  model.rels.push({ line: 3, scope: 's', a: 's.a', b: 's.b', ra: 'a', rb: 'b', dash: true, label: 'sends', tech: 'HTTPS' });
  const { editor, state, source } = scopeEditor('s = system "S" {\n  a = system "A"\n  a --> b "sends" "HTTPS"  // keep\n}', model);
  state.selection = { type: 'arrow', line: 3 };
  editor.moveEnd('b', 'outside');
  assert.match(source.value, /^s = system "S" \{\n  a = system "A"\n\}\n\ns\.a --> outside "sends" "HTTPS"  \/\/ keep\n$/);
  assert.strictEqual(state.selection.line, 5);
});

test('refining a group keeps the selected line correct when only one relation moves to the Overview', () => {
  const model = scopeModel();
  const first = { line: 3, scope: 's', a: 's', b: 's.a', ra: 's', rb: 'a', dash: false, label: 'one', tech: '' };
  const second = { line: 5, scope: '', a: 's', b: 's.b', ra: 's', rb: 's.b', dash: true, label: 'two', tech: '' };
  model.rels.push(first, second);
  const text = '// heading\ns = system "S" {\n  s -> a "one" // first\n}\ns --> s.b "two" // second\n';
  const { editor, state, source } = scopeEditor(text, model);
  editor.refineLink('s', 'outside', [second, first]);
  assert.strictEqual(source.value, '// heading\ns = system "S" {\n}\noutside --> s.b "two"  // second\noutside -> s.a "one"  // first\n');
  assert.strictEqual(state.selection.line, 4);
});

test('unreachable position leaves source unchanged and identifies the colliding paths', () => {
  const text = 's = system "S" {\n}', model = scopeModel();
  const { editor, source, notices } = scopeEditor(text, model);
  editor.placeBeside('s.a', 'right', 'outside', [], false);
  assert.strictEqual(source.value, text);
  assert.strictEqual(notices[0].key, 'msg.positionNameConflict');
  assert.match(notices[0].values.boxes, /outside/);
  assert.match(notices[0].values.boxes, /s\.outside/);
});

test('an unreachable descendant identifies both same-named boxes', () => {
  const text = 's = system "S" {\n}', model = scopeModel();
  model.nodes.set('a', { title: 'A' });
  model.nodes.set('a.x', { title: 'X' });
  model.nodes.set('s.a', { title: 'A' });
  model.shortName = (id, scope) => id === 'a.x' && scope === 's' ? null : id;
  const { editor, source, notices } = scopeEditor(text, model);
  editor.placeBeside('s.a', 'right', 'a.x', [], false);
  assert.strictEqual(source.value, text);
  assert.deepStrictEqual(notices[0].values.boxes.split(', ').sort(), ['a', 's.a']);
});

test('a reachable position is written', () => {
  const { editor, source } = scopeEditor('s = system "S" {\n}', scopeModel());
  editor.placeBeside('s.a', 'right', 's.b', [], false);
  assert.match(source.value, /a right-of b/);
});

test('a root relation before the title and definitions remains valid', () => {
  const model = Arc23.parse('s.a -> s.b\n\n// heading\ntitle "Example"\ns = system "S" {\n  a = system "A"\n  b = system "B"\n}\n');
  assert.strictEqual(model.title, 'Example');
  assert.strictEqual(model.rels[0].a, 's.a');
  assert.strictEqual(model.rels[0].b, 's.b');
});

test('detailing moves the old relation while retaining its text and kind', () => {
  const model = scopeModel();
  model.nodes.set('s.b.inner', { title: 'Inner' });
  model.shortName = (id, scope) => scope === 's' && id === 's.b.inner' ? null : id;
  model.rels.push({ line: 2, scope: 's', a: 's.a', b: 's.b', ra: 'a', rb: 'b', label: 'works', tech: 'HTTP', dash: true });
  const { editor, source, state } = scopeEditor('s = system "S" {\n  a --> b "works" "HTTP"\n}\n', model);
  editor.connect('s.a', 's.b.inner');
  assert.strictEqual(source.value, 's = system "S" {\n}\n\ns.a --> s.b.inner "works" "HTTP"\n');
  assert.strictEqual(state.selection.line, 4);
});
