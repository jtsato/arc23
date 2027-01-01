// The System Landscape: with two or more systems of ours, the Overview has a frame around what belongs to the company
const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, MODELS, read } = require('./helpers.js');

const { BOX_WIDTH, BOX_HEIGHT } = Arc23,
  COMPANY = `title "Aurora Books"
reader = person "Reader"
agent = staff "Support agent"
shop = system "Online Store"
stock = system "Stock"
events = queue "Order events"
bank = external "Card Payments"
reader -> shop
agent -> shop
shop --> events
events --> stock
shop -> bank
`,
  one = text => text.replace(/^stock.*\n|^events -.*\n/gm, ''),
  overview = (text, style = 'sketch', direction = 'horizontal') =>
    Arc23.compose(Arc23.parse(text), '', 1200, 750, direction, style),
  image = (text, style, level = '') => Arc23.renderSvg(Arc23.parse(text), level, 'horizontal', style);

const isIn = ([x0, y0, x1, y1], n) => n.x > x0 && n.y > y0 && n.x + BOX_WIDTH < x1 && n.y + BOX_HEIGHT < y1,
  isOut = ([x0, y0, x1, y1], n) => n.x >= x1 || n.y >= y1 || n.x + BOX_WIDTH <= x0 || n.y + BOX_HEIGHT <= y0;
// every box is where its type says
function sides(S, outside, where) {
  assert.ok(S.frame, `${where}: no frame`);
  for (const n of S.nodes)
    assert.ok((outside.includes(n.id) ? isOut : isIn)(S.frame, n), `${where}: ${n.id} on the wrong side of the frame`);
  S.nodes.forEach((a, i) =>
    S.nodes.slice(0, i).forEach(b =>
      assert.ok(Math.abs(a.x - b.x) >= BOX_WIDTH || Math.abs(a.y - b.y) >= BOX_HEIGHT, `${where}: ${a.id} over ${b.id}`),
    ),
  );
}
const everyWay = f => {
  for (const style of Arc23.STYLES) for (const direction of ['horizontal', 'vertical']) f(style, direction, `${style} ${direction}`);
};

test('with two systems, a frame has the systems, the staff and the loose boxes, and people and externals stay outside', () => {
  everyWay((style, direction, where) => {
    const S = overview(COMPANY, style, direction);
    sides(S, ['reader', 'bank'], where);
    // no arrow over the name, which is inside
    const [x0, y0, x1, y1] = S.titleBox;
    for (const e of S.edges) assert.ok(!Arc23.crossesRect(e.pts, S.titleBox), `${where}: ${e.a} > ${e.b} over the name`);
    assert.ok(x0 > S.frame[0] && x1 < S.frame[2] && y0 > S.frame[1] && y1 < S.frame[3], `${where}: name`);
    // with nobody outside, the frame is there too
    sides(overview('a = system "A"\nb = system "B"\n', style, direction), [], where);
  });
});

test('a system is ours by its type, empty or not, and a loose box does not count', () => {
  for (const [text, framed] of [
    [COMPANY, true],
    ['a = system "A" {\n b = web "B"\n}\nc = system "C"\n', true],
    [one(COMPANY), false],
    ['a = system "A"\nq = queue "Q"\nd = database "D"\na -> q\na -> d\n', false],
    ['a = system "A"\nb = external "B"\na -> b\n', false],
    ['a = system "A" {\n b = system "B"\n}\n', false],
  ])
    assert.equal(!!overview(text).frame, framed, text);
});

test('with one system, staff looks like a person, and nothing else changes', () => {
  for (const style of Arc23.STYLES) {
    const text = one(COMPANY);
    // the icon of the legend says its type, and the type is not seen
    assert.equal(image(text, style), image(text.replace('staff', 'person'), style), style);
    assert.equal(image(text, style, 'shop'), image(text.replace('staff', 'person'), style, 'shop'), `${style}, shop`);
  }
  assert.match(image(one(COMPANY), 'c4'), /<title>System Context: Aurora Books</);
});

test('the level is a System Landscape, and the frame says [Enterprise] in both C4 styles', () => {
  for (const style of ['c4', 'c4-classic']) {
    const svg = image(COMPANY, style);
    assert.match(svg, /<title>System Landscape: Aurora Books</);
    assert.equal(svg.match(/\[Enterprise\]/g).length, 1);
    // staff is a [Person]
    assert.equal(svg.match(/\[Person\]/g).length, 2);
  }
  assert.doesNotMatch(image(COMPANY, 'sketch'), /Enterprise|Landscape/);
  // the frame is neutral, and the legend of C4 Classic is the same as with one system
  const names = text => {
    const model = Arc23.parse(text);
    return Arc23.legendItems(Arc23.compose(model, '', 1200, 750, 'auto', 'c4-classic'), model).map(i => i.name);
  };
  assert.deepEqual(names(COMPANY), names(one(COMPANY)));
  for (const style of ['c4', 'c4-classic'])
    for (const theme of ['light', 'dark']) {
      const model = Arc23.parse(COMPANY),
        S = Arc23.compose(model, '', 1200, 750, 'auto', style, theme);
      assert.equal(S.style.paints(model, S)('').frame, Arc23.themeColors(S).line);
    }
});

test('with no title, the frame has no name and the level is still a System Landscape', () => {
  const text = COMPANY.replace(/^title.*\n/, '');
  everyWay((style, direction, where) => {
    const S = overview(text, style, direction);
    sides(S, ['reader', 'bank'], where);
    assert.equal(S.titleAt, null);
    assert.doesNotMatch(image(text, style), /Enterprise|null|undefined/);
  });
  assert.match(image(text, 'c4'), /<title>System Landscape</);
});

test('inside a system there is only the frame of the level, and staff is outside it', () => {
  const text = COMPANY.replace('"Online Store"', '"Online Store" {\n  site = web "Website"\n}'),
    S = Arc23.compose(Arc23.parse(text), 'shop', 1200, 750, 'horizontal', 'c4');
  sides(S, ['reader', 'agent', 'events', 'stock', 'bank'], 'shop');
  // written inside a system, it is one of its boxes, as a person is
  const inside = kind => image(COMPANY.replace('"Online Store"', `"Online Store" {\n  clerk = ${kind} "Clerk"\n}`), 'c4', 'shop');
  assert.equal(inside('staff'), inside('person'));
});

test('an outer box linked only to another one goes farther from the frame', () => {
  const S = overview(COMPANY + 'issuer = external "Issuer"\nalone = external "Alone"\nbank -> issuer\n'),
    x = id => S.nodes.find(n => n.id === id).x;
  sides(S, ['reader', 'bank', 'issuer', 'alone'], 'chain');
  assert.ok(x('issuer') > x('bank'));
});

const spot = (S, id) => S.nodes.find(n => n.id === id),
  below = (a, b) => a.y >= b.y + BOX_HEIGHT,
  rightOf = (a, b) => a.x >= b.x + BOX_WIDTH;

test('an outer box placed by an inner one takes its row or its column, out of the frame', () => {
  everyWay((style, direction, where) => {
    let S = overview(COMPANY + 'bank right-of shop\n', style, direction);
    sides(S, ['reader', 'bank'], where);
    assert.ok(rightOf(spot(S, 'bank'), spot(S, 'shop')) && Math.abs(spot(S, 'bank').y - spot(S, 'shop').y) < 1, where);
    S = overview(COMPANY + 'reader above stock\n', style, direction);
    sides(S, ['reader', 'bank'], where);
    assert.ok(below(spot(S, 'stock'), spot(S, 'reader')) && Math.abs(spot(S, 'reader').x - spot(S, 'stock').x) < 1, where);
  });
});

test('an inner box placed by an outer one is read the other way around', () => {
  everyWay((style, direction, where) => {
    const S = overview(COMPANY + 'shop below reader\n', style, direction),
      said = overview(COMPANY + 'reader above shop\n', style, direction);
    sides(S, ['reader', 'bank'], where);
    assert.ok(below(spot(S, 'shop'), spot(S, 'reader')), where);
    assert.deepEqual(S.nodes, said.nodes, where);
  });
  // with one system, as ever: it is the box of the line that moves
  const S = overview(one(COMPANY) + 'shop below reader own-column\n');
  assert.ok(!S.frame && below(spot(S, 'shop'), spot(S, 'reader')));
});

test('a person between inner boxes leaves the frame on that side, and the next box hangs from the inner one', () => {
  everyWay((style, direction, where) => {
    const S = overview(COMPANY + 'reader right-of shop\nstock right-of reader\n', style, direction);
    sides(S, ['reader', 'bank'], where);
    assert.ok(rightOf(spot(S, 'reader'), spot(S, 'stock')) && rightOf(spot(S, 'stock'), spot(S, 'shop')), where);
  });
});

test('the positions read in a landscape are always ones that the language accepts', () => {
  const read = text => {
    const model = Arc23.parse(COMPANY + 'extra = service "Extra"\nother = external "Other"\n' + text);
    return Arc23.landscapeHints(model).map(d => [d.x, d.side, d.y, ...d.ys].join(' '));
  };
  assert.deepEqual(read('shop below reader, bank\n'), ['reader above shop', 'bank above shop']);
  assert.deepEqual(read('shop below reader, stock\n'), ['shop below stock', 'reader above shop']);
  // two boxes by the same person: the second one hangs from the first
  assert.deepEqual(read('shop below reader\nstock below reader\n'), ['reader above shop', 'stock below shop']);
  assert.deepEqual(read('bank right-of reader\nshop below bank\n'), ['bank right reader', 'reader above shop']);
  // what would go around in a circle is left out
  assert.deepEqual(read('shop below reader, stock\nstock right-of reader\n'), ['shop below stock', 'reader above shop']);
  // any set of lines that the language takes gives another one that it takes too, with no inner box placed by an outer one
  const ids = ['reader', 'agent', 'shop', 'stock', 'events', 'bank', 'extra', 'other'],
    words = Arc23.SIDE_KEYWORDS;
  let seed = 7,
    tried = 0;
  const R = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let t = 0; t < 1500; t++) {
    const lines = ids
      .filter(() => R(3))
      .map(x => {
        const others = ids.filter(i => i !== x),
          refs = [others[R(7)], ...(R(3) ? [] : [others[R(7)]])];
        return `${x} ${Object.values(words)[R(4)]} ${[...new Set(refs)].join(', ')}\n`;
      })
      .join('');
    let model;
    try {
      model = Arc23.parse(COMPANY + 'extra = service "Extra"\nother = external "Other"\n' + lines);
    } catch {
      continue;
    }
    tried++;
    const hints = Arc23.landscapeHints(model),
      isOuter = id => ['person', 'external'].includes(model.nodes.get(id).kind),
      text = hints.map(d => `${d.x} ${words[d.side]} ${[d.y, ...d.ys].join(', ')}\n`).join('');
    for (const d of hints) assert.ok(isOuter(d.x) || ![d.y, ...d.ys].some(isOuter), lines);
    const again = Arc23.parse(COMPANY + 'extra = service "Extra"\nother = external "Other"\n' + text);
    assert.deepEqual(
      Arc23.landscapeHints(again).map(d => [d.x, d.side, d.y, d.ys]),
      hints.map(d => [d.x, d.side, d.y, d.ys]),
      lines,
    );
    if (tried % 10 === 0) sides(Arc23.compose(model, '', 1200, 750, 'horizontal'), ['reader', 'bank', 'other'], lines);
  }
  assert.ok(tried > 150, String(tried));
});

test('only the Overview with two or more systems has the frame of the company', () => {
  let framed = 0;
  for (const file of MODELS) {
    const model = Arc23.parse(read(file)),
      systems = [...model.nodes.values()].filter(n => !n.id.includes('.') && n.kind === 'system').length,
      S = Arc23.compose(model, '', 1200, 750);
    assert.equal(!!S.frame, systems > 1, file);
    framed += !!S.frame;
  }
  assert.ok(!MODELS.some(f => f.includes('landscape')) || framed);
});

test('an image of a landscape says every box, also the ones outside the frame', () => {
  assert.match(image(COMPANY, 'sketch'), /<desc>Shows: Reader, Support agent, Online Store, Stock, Order events, Card Payments\./);
});
