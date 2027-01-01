// The domains: the line in the text, the outlines around the boxes, the exports and the drags.
const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, cli, loadExports, editorInNode, newFolder, read, MODELS, NO_TESTS, TEST_MODELS } = require('./helpers.js'),
  fs = require('node:fs'),
  path = require('node:path');

const BANK = `title "Bank"
client = person "Client"
ops = staff "Operator"
app = system "Mobile App"
bank = system "Core Bank" {
  api = service "API"
}
cards = system "Cards"
ledger = system "Ledger"
stock = system "Stock"
ship = system "Shipping"
mail = system "Mail"
visa = external "Visa"
client -> app "Uses"
app -> bank "Pays with" "REST"
app -> stock "Checks"
bank -> cards "Charges"
cards -> visa "Authorizes"
bank --> ledger "Posts"
stock -> ship "Sends"
ship -> mail "Notifies"
ops -> ledger "Audits"
`,
  LINES = 'domain "Payments": bank, cards, ledger // money\ndomain "Logistics": stock, ship\n',
  TEXT = BANK + LINES,
  domainLines = text => text.split('\n').filter(l => /^\s*domain\s*"/.test(l)),
  compose = (text, { direction = 'horizontal', style = 'c4', ...rest } = {}) =>
    Arc23.compose(Arc23.parse(text), '', 1200, 750, direction, style, rest.theme);

const rectOf = n => [n.x, n.y, n.x + 204, n.y + 158],
  meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3],
  within = (a, b) => a[0] > b[0] && a[1] > b[1] && a[2] < b[2] && a[3] < b[3];

// what is mixed in a drawing: outlines that meet, and boxes on the wrong side of one
function mixed(scene) {
  const wrong = [];
  scene.domains.forEach((d, i) => {
    for (const q of scene.domains.slice(0, i)) if (meet(d.rect, q.rect)) wrong.push(`${d.name} over ${q.name}`);
    for (const n of scene.nodes)
      if (d.ids.includes(n.id) ? !within(rectOf(n), d.rect) : meet(rectOf(n), d.rect)) wrong.push(`${n.id} and ${d.name}`);
    if (scene.frame && !within(d.rect, scene.frame)) wrong.push(`${d.name} and the frame`);
    if (scene.edges && !within(d.box, d.rect)) wrong.push(`the name of ${d.name}`);
  });
  scene.nodes.forEach((n, i) => scene.nodes.slice(0, i).forEach(q => meet(rectOf(n), rectOf(q)) && wrong.push(`${n.id} over ${q.id}`)));
  return wrong;
}

// a company of n systems in so many domains, with connections mostly inside each one
function company({ domains, each, links, loose = 0, outer = true, seed = 1, hints = '' }) {
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    count = domains * each,
    lines = Array.from({ length: count + loose }, (_, i) => `s${i} = system "System ${i}"`),
    made = new Set();
  for (let t = 0; made.size < links && t < 9999; t++) {
    const a = Math.floor(random() * (count + loose)),
      b = random() < 0.7 ? Math.floor(a / each) * each + Math.floor(random() * each) : Math.floor(random() * (count + loose));
    if (a === b || b >= count + loose || made.has(`s${b} -> s${a}`)) continue;
    made.add(`s${a} -> s${b}`);
  }
  if (outer) lines.push('u = person "User"', 'x = external "Partner"', 'u -> s0 "Uses"', `s${count - 1} -> x "Sends"`);
  lines.push(...[...made].map(l => l + ' "Calls"'));
  for (let d = 0; d < domains; d++) lines.push(`domain "Domain ${d}": ${Array.from({ length: each }, (_, i) => `s${d * each + i}`).join(', ')}`);
  return lines.join('\n') + '\n' + hints;
}

test('a domain is a line of the top level, and a model without one has none', () => {
  const { domains } = Arc23.parse(TEXT);
  assert.deepEqual(
    domains.map(({ name, ids }) => [name, ids]),
    [
      ['Payments', ['bank', 'cards', 'ledger']],
      ['Logistics', ['stock', 'ship']],
    ],
  );
  assert.deepEqual(Arc23.parse(BANK).domains, []);
  // the spaces are free, the line may come before the boxes, and the same name twice counts once
  assert.deepEqual(Arc23.parse('Domain  "One, two" :b ,a,  b\na = system "A"\nb = queue "B"').domains[0].ids, ['b', 'a']);
  for (const f of MODELS) {
    const model = Arc23.parse(read(f));
    if (model.domains.length) continue;
    for (const level of Arc23.levelsOf(model)) assert.equal(Arc23.compose(model, level, 1200, 750).domains, undefined, f);
  }
});

test('a box may still be called domain', () => {
  const text = 'domain = system "Domain"\nb = system "B"\ndomain -> b "Calls"\nb below domain\n',
    model = Arc23.parse(text + 'domain "Real": domain, b');
  assert.deepEqual([...model.nodes.keys()], ['domain', 'b']);
  assert.deepEqual(model.rels.map(r => [r.a, r.b]), [['domain', 'b']]);
  assert.equal(model.hints.length, 1);
  assert.deepEqual(model.domains[0].ids, ['domain', 'b']);
  assert.deepEqual(Arc23.parse('s = system "S" {\n metadata {\n domain: "x"\n }\n}').domains, []);
});

test('each mistake in a domain has its own message, on its line', () => {
  for (const [line, key, values] of [
    ['domain "X"', 'error.domainLine'],
    ['domain "X":', 'error.domainLine'],
    ['domain "X": app,', 'error.domainLine'],
    ['domain "X": app {', 'error.domainLine'],
    ['domain "": app', 'error.domainLine'],
    ['domain " ": app', 'error.domainLine'],
    ['domain: app', 'error.domainLine'],
    ['domain app, mail', 'error.domainLine'],
    ['domain Sales Team: app', 'error.domainLine'],
    ['domain', 'error.domainLine'],
    ['domain "X": nobody', 'error.undefined', { name: 'nobody', block: 'Bank' }],
    ['domain "X": client', 'error.domainOutside', { name: 'client' }],
    ['domain "X": ops', 'error.domainOutside', { name: 'ops' }],
    ['domain "X": visa', 'error.domainOutside', { name: 'visa' }],
    ['domain "X": api', 'error.domainLevel', { name: 'api' }],
    ['domain "X": bank.api', 'error.domainLevel', { name: 'bank.api' }],
    ['domain "X": mail, cards', 'error.domainTwice', { name: 'cards', domain: 'Payments', line: 23 }],
    ['domain "Payments": mail', 'error.domainName', { name: 'Payments', line: 23 }],
  ])
    assert.throws(() => Arc23.parse(TEXT + line), e => {
      assert.equal(e.key, key, line);
      assert.equal(e.line, 25, line);
      if (values) assert.deepEqual(e.values, values, line);
      return true;
    });
  assert.throws(() => Arc23.parse('s = system "S" {\n  domain "X": s\n}'), { key: 'error.domainInside', line: 2 });
});

test('the format tidies the line of a domain and nothing else in it', () => {
  assert.equal(Arc23.formatCode('a = system "A"\n  domain   "A :  b"  :a ,b,  c   //  x , y'), 'a = system "A"\ndomain "A :  b": a, b, c //  x , y');
});

test('the line follows a box that changes kind, goes inside another one, is copied or is pasted', () => {
  const changed = text => domainLines(text);
  for (const kind of ['external', 'person', 'staff'])
    assert.deepEqual(changed(Arc23.setKind(TEXT, 'cards', kind)), ['domain "Payments": bank, ledger // money', 'domain "Logistics": stock, ship']);
  assert.equal(Arc23.setKind(TEXT, 'cards', 'queue'), TEXT.replace('cards = system', 'cards = queue'));
  assert.deepEqual(changed(Arc23.moveBox(TEXT, 'ship', 'stock').src), [LINES.split('\n')[0], 'domain "Logistics": stock']);
  // what comes out of a system is in no domain
  assert.deepEqual(changed(Arc23.moveBox(TEXT, 'bank.api', '').src), LINES.trim().split('\n'));
  // a copy stays with the box that it copies, and comes alone to another drawing
  const copy = Arc23.duplicateBoxes(TEXT, ['cards', 'ship', 'mail']);
  assert.deepEqual(copy.ids, ['cards2', 'ship2', 'mail2']);
  assert.deepEqual(changed(copy.src), ['domain "Payments": bank, cards, ledger, cards2 // money', 'domain "Logistics": stock, ship, ship2']);
  const clip = Arc23.copyBoxes(TEXT, ['cards', 'ship']);
  assert.deepEqual(changed(clip), []);
  assert.deepEqual(changed(Arc23.pasteBoxes(TEXT, clip, '').src), LINES.trim().split('\n'));
  // the text of a model, with its domains: the boxes take their new names
  const pasted = Arc23.pasteBoxes(TEXT, 'cards = system "Other"\nshop = system "Shop"\ndomain "Payments": cards\ndomain "Sales": shop', '');
  assert.deepEqual(changed(pasted.src), ['domain "Payments": bank, cards, ledger, cards2 // money', 'domain "Logistics": stock, ship', 'domain "Sales": shop']);
});

test('a domain that loses its last box loses its line, and keeps its comment', () => {
  const text = 'a = system "A"\nb = system "B"\n  domain "One": a   // why\ndomain "http://two": b\na -> b\n';
  assert.equal(Arc23.leaveDomains(text, ['a', 'b']), 'a = system "A"\nb = system "B"\n  // why\na -> b\n');
  assert.equal(Arc23.joinDomain(text, ['b'], 'One'), 'a = system "A"\nb = system "B"\n  domain "One": a, b   // why\na -> b\n');
  assert.equal(Arc23.leaveDomains(BANK, ['app']), BANK);
});

test('in the editor, a box renamed, or of another kind in the panel, takes the line along', () => {
  const { act } = editorInNode();
  // in the same change of the text as the box, so that one undo brings both back
  const write = change => domainLines(act(TEXT, '', change));
  assert.deepEqual(
    write((editor, state) => editor.writeLines(editor.renamedBoxLines(state.model.nodes.get('bank'), 'core'))),
    ['domain "Payments": core, cards, ledger // money', 'domain "Logistics": stock, ship'],
  );
  assert.deepEqual(write((editor, state) => editor.writeBox(state.model.nodes.get('bank'), 'external', 'Core Bank')), [
    'domain "Payments": cards, ledger // money',
    'domain "Logistics": stock, ship',
  ]);
  // with the arrow keys, the list of types goes through External on the way to another type
  const passed = act(TEXT, '', (editor, state) => {
    for (const kind of ['external', 'person', 'queue']) editor.writeBox(state.model.nodes.get('stock'), kind, 'Stock');
  });
  assert.equal(passed, TEXT.replace('stock = system', 'stock = queue'));
});

test('a domain gets another name, and a new one a name that is free, and nothing else in the text changes', () => {
  const { renameDomain, freeDomainName, joinDomain, parse } = Arc23,
    text = 'a = system "A"\nb = system "B"\n  domain  "Old" : a  // note "x"\ndomain "Other": b\n';
  assert.equal(renameDomain(text, 'Old', 'New $& // one'), 'a = system "A"\nb = system "B"\n  domain  "New $& // one" : a  // note "x"\ndomain "Other": b\n');
  assert.deepEqual(parse(renameDomain(text, 'Old', 'New $& // one')).domains.map(d => d.name), ['New $& // one', 'Other']);
  let src = 'a = system "A"\nb = system "B"\nc = system "C"\n';
  const names = ['a', 'b', 'c'].map(id => {
    const name = freeDomainName(parse(src), 'New domain');
    src = joinDomain(src, [id], name);
    return name;
  });
  assert.deepEqual(names, ['New domain', 'New domain 2', 'New domain 3']);
  assert.deepEqual(parse(src).domains.map(d => d.name), names);
});

test('no outline goes over another one or around a box that is not its own, in every direction and style', () => {
  const texts = {
    bank: TEXT,
    'without people and externals': TEXT.replace(/^(client|ops|visa).*\n|^.*-> visa.*\n/gm, ''),
    'one system': 'a = system "A"\np = person "P"\ne = external "E"\np -> a\na -> e\ndomain "Only": a',
    'nothing connected': Array.from({ length: 9 }, (_, i) => `s${i} = system "S${i}"`).join('\n') + '\ndomain "A": s0, s5, s8\ndomain "B": s1, s2, s7',
    'a long name': TEXT.replace('"Logistics"', '"Everything about the delivery of an order, from the stock to the door"'),
    // positions that ask for a box of others in the middle of a domain
    'positions against it': TEXT + 'mail right-of bank\nstock below bank\ncards right-of mail\nledger below stock\n',
    'own column': TEXT + 'ship below mail own-column\nledger right-of ops own-row\n',
    small: company({ domains: 2, each: 4, links: 9, loose: 3 }),
    dense: company({ domains: 3, each: 4, links: 20, seed: 5 }),
    large: company({ domains: 6, each: 10, links: 80, loose: 6, seed: 3 }),
  };
  for (const [name, text] of Object.entries(texts))
    for (const direction of ['horizontal', 'vertical'])
      for (const style of Arc23.STYLES) assert.deepEqual(mixed(compose(text, { direction, style })), [], [name, direction, style].join());
  // the boxes of the attempts of the editor are in the same places
  const whole = compose(TEXT),
    boxes = Arc23.compose(Arc23.parse(TEXT), '', 1200, 750, 'horizontal', 'c4', undefined, true);
  assert.deepEqual(boxes.nodes.map(n => [n.id, n.x, n.y]), whole.nodes.map(n => [n.id, n.x, n.y]));
});

test('inside a system there is no domain', () => {
  const scene = Arc23.compose(Arc23.parse(TEXT), 'bank', 1200, 750);
  assert.equal(scene.domains, undefined);
});

// the text that auto-arrange leaves, as the button writes it
const organized = (text, style = 'c4') => {
  const out = Arc23.organizeLevel(Arc23.parse(text), '', style, hints => `${text}direction horizontal\n${hints.join('\n')}\n`);
  return out ?? text;
};

test('auto-arrange keeps the boxes of each domain together, and the lines as they are', () => {
  for (const [name, text] of Object.entries({
    bank: TEXT,
    small: company({ domains: 2, each: 4, links: 9, loose: 2 }),
    medium: company({ domains: 4, each: 5, links: 26, seed: 3 }),
    large: company({ domains: 6, each: 10, links: 80 }),
    huge: company({ domains: 6, each: 16, links: 140 }),
  })) {
    const after = organized(text);
    assert.notEqual(after, text, name);
    assert.ok(after.startsWith(text), name);
    const scene = Arc23.compose(Arc23.parse(after), '', 1200, 750);
    assert.deepEqual(mixed(scene), [], name);
    // smaller than without it: the outlines are not long bands
    const before = Arc23.compose(Arc23.parse(text), '', 1200, 750);
    assert.ok(scene.bounds[2] * scene.bounds[3] < before.bounds[2] * before.bounds[3] * 1.6, name);
  }
});

test('the button turns a vertical drawing and keeps the domains apart', () => {
  const { organize } = editorInNode(),
    after = organize(TEXT, '');
  assert.deepEqual(domainLines(after), LINES.trim().split('\n'));
  assert.match(after, /^direction vertical$/m);
  assert.deepEqual(mixed(compose(after, { direction: 'vertical' })), []);
});

test('the image says the domains, in every style and theme, and only when there are some', () => {
  for (const style of Arc23.STYLES)
    for (const theme of Arc23.themesOf(style)) {
      const svg = Arc23.renderSvg(Arc23.parse(TEXT.replace('"Logistics"', '"R&D"')), '', 'auto', style, theme);
      assert.deepEqual([...svg.matchAll(/<g class="domain" data-domain="([^"]*)"/g)].map(m => m[1]), ['Payments', 'R&#38;D'], style);
      assert.equal(svg.split('>[Domain]<').length - 1, style === 'sketch' ? 0 : 2, style);
      assert.match(svg, /Domain Payments: Core Bank, Cards, Ledger\. Domain R&#38;D: Stock, Shipping\./);
      assert.doesNotMatch(Arc23.renderSvg(Arc23.parse(BANK), '', 'auto', style, theme), /omain/);
    }
});

test('--json has the domains, and without them it is as it was', () => {
  const folder = newFolder(),
    json = text => {
      fs.writeFileSync(path.join(folder, 'm.arc'), text);
      return JSON.parse(cli(path.join(folder, 'm.arc'), '--json').stdout);
    };
  assert.deepEqual(json(TEXT).domains, [
    { name: 'Payments', boxes: ['bank', 'cards', 'ledger'] },
    { name: 'Logistics', boxes: ['stock', 'ship'] },
  ]);
  assert.equal('domains' in json(BANK), false);
});

test('in the copies, each domain is an outline with its name, and the one of draw.io holds its boxes', () => {
  const list = loadExports(),
    copy = (id, style, text = TEXT) => {
      const model = Arc23.parse(text),
        scene = Arc23.compose(model, '', 1200, 750, 'auto', style);
      scene.content = scene.bounds;
      return list.find(x => x.id === id).copy({ scene, model, level: '' });
    };
  for (const style of Arc23.STYLES) {
    const xml = copy('drawio', style),
      parents = id => xml.match(new RegExp(`id="${id}"[^]*?parent="([^"]*)"`))[1];
    assert.deepEqual(['bank', 'cards', 'ledger', 'stock', 'ship', 'mail', 'visa'].map(id => parents('box-' + id)), [
      ...Array(3).fill('domain-1'), ...Array(2).fill('domain-2'), 'box-level', '1',
    ], style);
    assert.equal(parents('domain-1'), 'box-level', style);
    assert.doesNotMatch(copy('drawio', style, BANK), /omain/);
    const { elements } = JSON.parse(copy('excalidraw', style)),
      texts = elements.filter(e => e.type === 'text').map(e => e.text);
    assert.ok(texts.includes('Payments') && texts.includes('Logistics'), style);
    assert.equal(texts.filter(t => t === '[Domain]').length, style === 'sketch' ? 0 : 2, style);
  }
  // the boundary of a system of the library, as the frame of the company, with another word
  const xml = copy('drawio', 'c4-classic');
  assert.match(xml, /c4Name="Payments" c4Type="SystemScopeBoundary" c4Application="Domain"/);
  const styleOf = id => xml.match(new RegExp(`id="${id}"[^]*?style="([^"]*)"`))[1].split(';').filter(v => !/^(allowArrows|connectable|spacing(Left|Right|Bottom))=/.test(v)).sort();
  assert.deepEqual(styleOf('domain-1'), styleOf('box-level'));
});

test('a box dropped in an outline joins the domain, and out of it leaves, in one change of the text', () => {
  const { drop } = editorInNode(),
    place = (text, id, where) => {
      const scene = compose(text, { direction: 'vertical', style: 'sketch' }),
        [x, y] = where(scene, i => scene.nodes.find(n => n.id === i)),
        { text: after } = drop(text, '', id, x, y);
      assert.deepEqual(mixed(compose(after, { direction: 'vertical', style: 'sketch' })), [], after);
      // the boxes and the connections are the same
      const content = t => t.split('\n').filter(l => /=|->/.test(l));
      assert.deepEqual(content(after), content(text));
      return after;
    },
    // in the middle of an outline
    into = k => ({ domains }) => {
      const [l, t, r, b] = domains[k].rect;
      return [(l + r) / 2 - 102, (t + b) / 2 - 79];
    },
    // far from every outline, to the right
    out = ({ frame }, at) => [frame[2] - 100, at('app').y];
  const joined = place(TEXT, 'mail', into(1));
  assert.deepEqual(domainLines(joined), [LINES.split('\n')[0], 'domain "Logistics": stock, ship, mail']);
  const changed = place(joined, 'mail', into(0));
  assert.deepEqual(domainLines(changed), ['domain "Payments": bank, cards, ledger, mail // money', 'domain "Logistics": stock, ship']);
  const left = place(changed, 'mail', out);
  assert.deepEqual(domainLines(left), LINES.trim().split('\n'));
  // the last one out takes the line with it
  const one = place(TEXT, 'stock', out);
  assert.deepEqual(domainLines(place(one, 'ship', out)), [LINES.split('\n')[0]]);
});

test('inside its own outline, or a little out of it, a box only changes place', () => {
  const { drop } = editorInNode(),
    scene = compose(TEXT, { direction: 'vertical', style: 'sketch' }),
    at = id => scene.nodes.find(n => n.id === id),
    [left] = scene.domains[0].rect,
    { text } = drop(TEXT, '', 'bank', left - 120, at('cards').y);
  assert.deepEqual(domainLines(text), LINES.trim().split('\n'));
  const after = compose(text, { direction: 'vertical', style: 'sketch' }),
    now = id => after.nodes.find(n => n.id === id);
  assert.deepEqual(mixed(after), []);
  assert.ok(now('bank').x < now('cards').x && now('bank').y === now('cards').y, text);
});

// whether a box is on that side of another one, in its row or column
const isBeside = ({ nodes }, id, side, reference) => {
  const [a, b] = [id, reference].map(i => nodes.find(n => n.id === i)),
    [u, v] = [a.x - b.x, a.y - b.y];
  return { left: u < -100 && Math.abs(v) < 21, right: u > 100 && Math.abs(v) < 21, above: v < -80 && Math.abs(u) < 21, below: v > 80 && Math.abs(u) < 21 }[side];
};
// without the test models, the two tests that use these are skipped
const DROPPED = { model: NO_TESTS ? '' : read(TEST_MODELS + '/domains.arc').replace(/\r/g, '') };
for (const [k, each, links, loose] of [[1, 4, 8, 1], [2, 3, 9, 2], [3, 4, 10, 3], [4, 3, 11, 0]]) DROPPED['company ' + k] = company({ domains: 2, each, links, loose, seed: k * 17 });
if (!NO_TESTS) for (const name of ['model', 'company 1', 'company 3']) DROPPED[name + ', arranged'] = organized(DROPPED[name], 'sketch');

test('wherever a box is dropped, it goes where the help says, or the help says that it stays', { skip: NO_TESTS }, () => {
  const { dropSaying } = editorInNode();
  let moved = 0,
    stayed = 0;
  for (const [name, text] of Object.entries(DROPPED)) {
    const inner = [...Arc23.parse(text).nodes.values()].filter(n => Arc23.takesDomain(n.kind) && !n.id.includes('.'));
    for (const { id } of inner)
      for (const dx of [-600, -300, -150, 0, 150, 300, 600])
        for (const dy of [-400, -200, -100, 0, 100, 200, 400]) {
          const at = `${name}: ${id} by ${dx}, ${dy}`,
            after = dropSaying(text, '', id, dx, dy);
          if (!after) {
            stayed++;
            continue;
          }
          moved++;
          const { slot, scene, model } = after;
          // the same text would leave the action before as the one to undo
          assert.notEqual(after.text, text, at);
          assert.ok(isBeside(scene, id, slot.side, slot.reference.id), `${at}: not ${slot.side} ${slot.reference.id}`);
          assert.equal(model.domains.find(d => d.ids.includes(id))?.name, slot.to?.name, at);
          assert.deepEqual(mixed(scene), [], at);
        }
  }
  // the 49 points of each box have the one where it is
  assert.ok(stayed < moved / 10, `${stayed} stayed and ${moved} moved`);
});

test('the position of the panel is the one of the drawing, or nothing changes and a message says why', { skip: NO_TESTS }, () => {
  const ids = ['ops', 'app', 'bank', 'cards', 'ledger', 'stock', 'ship', 'mail'];
  for (const text of [DROPPED.model, DROPPED['model, arranged']]) {
    let reached = 0;
    for (const id of ids)
      for (const to of ids.filter(i => i !== id))
        for (const side of ['left', 'right', 'above', 'below']) {
          const { act } = editorInNode(),
            at = `${id} ${side} ${to}`;
          let scene, hint;
          const after = act(text, '', (editor, state) => {
            editor.placeBeside(id, side, to);
            ({ scene } = state);
            hint = editor.hintOf(id);
          });
          if (after === text) continue;
          reached++;
          assert.ok(isBeside(scene, id, side, to), at);
          assert.deepEqual([hint.side, hint.y], [side, to], at);
          assert.deepEqual(domainLines(after), domainLines(text), at);
          assert.deepEqual(mixed(scene), [], at);
        }
    // the others would put a box in the outline of a domain that is not its own
    assert.ok(reached > 120, `${reached} reached`);
  }
});

test('a person over an outline is told apart, and a system is not', () => {
  const { act } = editorInNode();
  act(TEXT, '', (editor, state) => {
    const [l, t, r, b] = state.scene.domains[0].rect,
      over = [(l + r) / 2 - 102, (t + b) / 2 - 79],
      at = id => state.scene.nodes.find(n => n.id === id);
    assert.equal(editor.domainRefusing(at('ops'), ...over).name, 'Payments');
    assert.equal(editor.domainRefusing(at('ops'), l - 900, t), null);
    assert.equal(editor.domainRefusing(at('mail'), ...over), null);
  });
});

test('with Ctrl, a system of a domain that leaves the company leaves the domain too', () => {
  const { leave } = editorInNode(),
    { frame } = compose(TEXT, { direction: 'vertical', style: 'sketch' }),
    after = leave(TEXT, 'ship', frame[2] + 200, frame[1] + 100);
  assert.match(after.text, /^ship = external "Shipping"$/m);
  assert.deepEqual(domainLines(after.text), [LINES.split('\n')[0], 'domain "Logistics": stock']);
  assert.deepEqual(mixed(after.scene), []);
});
