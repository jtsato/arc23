// The domains: the lines in the text, the element on the Overview, the level with its systems, the exports and the changes.
const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, cli, loadExports, editorInNode, newFolder, read, MODELS } = require('./helpers.js'),
  fs = require('node:fs'),
  path = require('node:path');

const BANK = `title "Bank"
client = person "Client"
ops = staff "Operator"
app = system "Mobile App"
bank = system "Core Bank" {
  api = service "API"
  db = database "Accounts"
  api -> db "Reads"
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
app -> cards "Lists"
bank -> cards "Charges"
cards -> visa "Authorizes"
bank --> ledger "Posts"
stock -> ship "Sends"
ship -> mail "Notifies"
ops -> ledger "Audits"
`,
  OLD = 'domain "Payments": bank, cards, ledger // money\ndomain "Logistics": stock, ship\n',
  NEW = `payments = domain "Payments" "Money in and out" {
  systems: bank, cards, ledger // money
}
logistics = domain "Logistics" {
  systems: stock, ship
}
`,
  TEXT = BANK + NEW,
  compose = (text, level = '', { direction = 'horizontal', style = 'c4', ...rest } = {}) =>
    Arc23.compose(Arc23.parse(text), level, 1200, 750, direction, style, rest.theme),
  // the domains of a text, as [name in the code, title, systems]
  domainsOf = text => Arc23.parse(text).domains.map(d => [d.id, d.title, d.ids.join()]),
  idsOf = ({ nodes }, which = () => true) => nodes.filter(which).map(n => n.id).sort(),
  arrowsOf = ({ edges }) => edges.map(e => [e.a, e.b, e.text, e.rels.length]).sort();

test('a domain is an element of the top level with its systems, and a model without one has none', () => {
  const model = Arc23.parse(TEXT),
    d = model.nodes.get('payments');
  assert.deepEqual(domainsOf(TEXT), [['payments', 'Payments', 'bank,cards,ledger'], ['logistics', 'Logistics', 'stock,ship']]);
  assert.deepEqual([d.kind, d.description, d.kids], ['domain', 'Money in and out', 3]);
  // the systems keep their paths
  assert.ok(model.nodes.has('bank.api') && !model.nodes.has('payments.bank'));
  assert.deepEqual(['bank', 'bank.api', 'mail', 'payments'].map(id => Arc23.levelOf(model, id)), ['payments', 'bank', '', '']);
  assert.deepEqual(Arc23.wayTo(model, 'bank'), ['payments', 'bank']);
  assert.ok(Arc23.holds(model, 'payments', 'bank.api') && !Arc23.holds(model, 'logistics', 'bank.api'));
  assert.deepEqual(Arc23.parse(BANK).domains, []);
  for (const f of MODELS) {
    const text = read(f);
    if (/^\s*(\w+\s*=\s*)?domain\s*"/m.test(text)) continue;
    const { domains, notices } = Arc23.parse(text);
    // one of them has an element connected to itself, which has a notice of its own
    assert.deepEqual([domains, notices.map(n => n.key)], [[], f.endsWith('cycle.arc') ? ['notice.selfLink'] : []], f);
  }
});

test('the block of a domain takes a description, a direction, positions and metadata, and nothing else', () => {
  const text = `${BANK}payments = domain "Payments" {
  direction vertical
  ledger below bank
  visa right-of cards
  metadata {
    owner: "Money team"
  }
  systems: bank, cards, ledger
}
mail right-of payments
`,
    model = Arc23.parse(text);
  assert.equal(model.directions.get('payments'), 'vertical');
  assert.deepEqual(model.hints.map(h => [h.scope, h.x, h.side, h.y]), [['payments', 'ledger', 'below', 'bank'], ['payments', 'visa', 'right', 'cards'], ['', 'mail', 'right', 'payments']]);
  assert.deepEqual(model.notices, []);
  assert.deepEqual(model.nodes.get('payments').metadata, { owner: 'Money team' });
  const inside = compose(text, 'payments', { direction: undefined }),
    at = id => inside.nodes.find(n => n.id === id);
  assert.ok(at('ledger').y > at('bank').y && at('ledger').x === at('bank').x);
  // an empty one, and one with only its title
  assert.deepEqual(domainsOf('a = system "A"\nx = domain "X"\ny = domain "Y" {\n}'), [['x', 'X', ''], ['y', 'Y', '']]);
});

test('each mistake in a domain has its own message, on its line', () => {
  for (const [line, key, values, at = 0] of [
    ['domain "X"', 'error.domainLine'],
    ['domain "X":', 'error.domainLine'],
    ['domain "X": app,', 'error.domainLine'],
    ['domain "": app', 'error.domainLine'],
    ['domain: app', 'error.domainLine'],
    ['domain Sales Team: app', 'error.domainLine'],
    ['domain "X": nobody', 'error.undefined'],
    ['domain "X": bank.api', 'error.domainLevel', { name: 'bank.api' }],
    ['domain "X": mail, cards', 'error.domainTwice', { name: 'cards', domain: 'Payments', line: 27 }],
    ['x = domain "X" {\n systems: client\n}', 'error.domainOutside', { name: 'client' }, 1],
    ['x = domain "X" {\n systems: visa\n}', 'error.domainOutside', { name: 'visa' }, 1],
    ['x = domain "X" {\n systems: bank.api\n}', 'error.domainLevel', { name: 'bank.api' }, 1],
    ['x = domain "X" {\n systems: mail\n systems: app\n}', 'error.domainSystemsTwice', undefined, 2],
    ['x = domain "X" {\n y = system "Y"\n}', 'error.domainContents', undefined, 1],
    ['x = domain "X" {\n app -> mail\n}', 'error.domainContents', undefined, 1],
    ['x = domain "X" "Y" "Z"', 'error.domainTech'],
    ['app -> payments "Uses"', 'error.domainLink', { name: 'payments', system: 'bank' }],
    ['payments -> app "Uses"', 'error.domainLink', { name: 'payments', system: 'bank' }],
  ])
    assert.throws(() => Arc23.parse(TEXT + line), e => {
      assert.equal(e.key, key, line);
      assert.equal(e.line, 32 + at, line);
      if (values) assert.deepEqual(e.values, values, line);
      return true;
    });
  assert.throws(() => Arc23.parse('s = system "S" {\n  x = domain "X"\n}'), { key: 'error.domainInside', line: 2 });
  assert.throws(() => Arc23.parse('s = system "S" {\n  domain "X": s\n}'), { key: 'error.domainInside', line: 2 });
  // an element of another type may still have that name
  const model = Arc23.parse('domain = system "Domain"\nb = system "B"\ndomain -> b "Calls"\nb below domain\n');
  assert.deepEqual([model.rels[0].a, model.hints.length, model.domains.length], ['domain', 1, 0]);
});

test('the form of before gives the same drawing as the one of now, at every level, style and theme', () => {
  const now = BANK + 'payments = domain "Payments" {\n  systems: bank, cards, ledger\n}\nlogistics = domain "Logistics" {\n  systems: stock, ship\n}\n',
    [a, b] = [BANK + OLD, now].map(Arc23.parse);
  assert.deepEqual(Arc23.levelsOf(a), Arc23.levelsOf(b));
  assert.ok(Arc23.levelsOf(a).includes('payments'));
  for (const level of Arc23.levelsOf(a))
    for (const style of Arc23.STYLES)
      for (const theme of Arc23.themesOf(style)) assert.equal(Arc23.renderSvg(a, level, 'auto', style, theme), Arc23.renderSvg(b, level, 'auto', style, theme), level + style + theme);
});

test('what the form of before had and a domain does not take stays out, and a notice says its name', () => {
  const text = BANK.replace('mail = system', 'mail = queue') + 'domain "Payments": bank, mail\nbank below stock\n',
    model = Arc23.parse(text);
  assert.deepEqual(domainsOf(text), [['payments', 'Payments', 'bank']]);
  assert.deepEqual(model.notices.map(n => [n.key, n.values.title]), [['notice.domainLeftOut', 'Mail'], ['notice.domainHint', 'Core Bank']]);
  assert.ok(idsOf(compose(text)).includes('mail'));
  const folder = newFolder(),
    file = path.join(folder, 'm.arc');
  fs.writeFileSync(file, text);
  const { stderr, status } = cli(file, '--json');
  assert.equal(status, 0);
  assert.match(stderr, /Warning: .*"Mail"/);
});

test('positions between the systems of one domain count inside it, wherever they are, and not on the Overview', () => {
  const text = BANK + 'ledger below cards\nledger_ = system "Other"\nstock below bank\n' + OLD,
    model = Arc23.parse(text),
    at = id => compose(text, 'payments').nodes.find(n => n.id === id);
  assert.deepEqual(model.hints.map(h => [h.scope, h.x]), [['payments', 'ledger'], ['-', 'stock']]);
  assert.ok(at('ledger').y > at('cards').y);
  // the same drawing of the Overview as with no position
  assert.equal(Arc23.renderSvg(model, '', 'auto'), Arc23.renderSvg(Arc23.parse(text.replace('stock below bank\n', '').replace('ledger below cards\n', '')), '', 'auto'));
  // the ones of its block win, and the others are said
  const both = Arc23.parse(BANK + 'ledger below cards\npayments = domain "Payments" {\n  systems: bank, cards, ledger\n  ledger above cards\n}\n');
  assert.deepEqual(both.notices.map(n => n.key), ['notice.domainOwnHint']);
  assert.deepEqual(both.hints.filter(h => h.scope === 'payments').map(h => h.side), ['above']);
});

test('on the Overview each domain is one element, with its arrows joined, and the count is of the ones between systems', () => {
  const scene = compose(TEXT),
    textOf = ({ edges }) => [edges.find(e => e.a === 'app' && e.b === 'payments').text].flat(2).join(' ').trim();
  assert.deepEqual(idsOf(scene), ['app', 'client', 'logistics', 'mail', 'ops', 'payments', 'visa']);
  assert.deepEqual(arrowsOf(scene).map(([a, b, , n]) => [a, b, n]), [
    ['app', 'logistics', 1],
    ['app', 'payments', 2],
    ['client', 'app', 1],
    ['logistics', 'mail', 1],
    ['ops', 'payments', 1],
    ['payments', 'visa', 1],
  ]);
  assert.match(textOf(scene), /\+1 \[REST\]$/);
  // what an arrow has inside the systems does not count
  const inner = TEXT.replace('app -> cards', 'app -> bank.api "Logs in"\napp -> cards'),
    joined = compose(inner);
  assert.match(textOf(joined), /\+1 \[REST\]$/);
});

test('an open domain shows its systems in its frame, and around them the systems of the others, and not their domains', () => {
  const scene = compose(TEXT, 'payments');
  assert.deepEqual(idsOf(scene, n => !n.ext), ['bank', 'cards', 'ledger']);
  assert.deepEqual(idsOf(scene, n => n.ext), ['app', 'ops', 'visa']);
  assert.deepEqual(idsOf(compose(TEXT, 'logistics'), n => n.ext), ['app', 'mail']);
  const svg = Arc23.renderSvg(Arc23.parse(TEXT), 'payments', 'auto', 'c4');
  assert.match(svg, />\[Domain\]</);
});

test('inside a system nothing changes with the domains, in any style and theme', () => {
  const [a, b] = [BANK, TEXT].map(Arc23.parse);
  for (const style of Arc23.STYLES)
    for (const theme of Arc23.themesOf(style)) assert.equal(Arc23.renderSvg(a, 'bank', 'auto', style, theme), Arc23.renderSvg(b, 'bank', 'auto', style, theme), style);
});

test('a domain is gray in C4 Model and in Sketch, and has the blue of a system in C4 Model Classic', () => {
  const model = Arc23.parse(TEXT);
  for (const style of Arc23.STYLES)
    for (const theme of Arc23.themesOf(style)) {
      const svg = Arc23.renderSvg(model, '', 'auto', style, theme),
        card = id => svg.match(new RegExp(`<g class="n[^>]*data-id="${id}"[^]*?</g>`))[0],
        fills = id => [...card(id).matchAll(/fill="(#\w+)"/g)].map(m => m[1]);
      if (style === 'c4-classic') assert.deepEqual([fills('payments')[0], fills('app')[0]], ['#1168bd', '#1168bd'], theme);
      else assert.notDeepEqual(fills('payments'), fills('app'), style + theme);
      assert.deepEqual(fills('payments'), fills('logistics').length ? fills('payments') : [], style + theme);
      // the systems of an open domain keep the color of every system
      const open = Arc23.renderSvg(model, 'payments', 'auto', style, theme);
      assert.ok(fills('app').every(color => open.includes(color)), style + theme);
      assert.doesNotMatch(Arc23.renderSvg(Arc23.parse(BANK), '', 'auto', style, theme), /[Dd]omain/);
    }
});

test('the format tidies the lines of a domain and nothing else in them', () => {
  assert.equal(
    Arc23.formatCode('a = system "A"\n  domain   "A :  b"  :a ,b,  c   //  x , y'),
    'a = system "A"\ndomain "A :  b": a, b, c //  x , y',
  );
  assert.equal(Arc23.formatCode('d = domain "D" {\nsystems :a ,b,  c   // x\n}'), 'd = domain "D" {\n  systems: a, b, c // x\n}');
});

test('the domain follows a system that changes kind, goes inside another one, is copied or is pasted', () => {
  for (const text of [TEXT, BANK + OLD]) {
    const payments = src => domainsOf(src)[0][2],
      logistics = src => domainsOf(src)[1][2];
    for (const kind of ['external', 'person', 'staff', 'queue']) assert.equal(payments(Arc23.setKind(text, 'cards', kind)), 'bank,ledger', kind);
    assert.equal(logistics(Arc23.moveBox(text, 'ship', 'stock').src), 'stock');
    // what comes out of a system is in no domain
    assert.deepEqual(domainsOf(Arc23.moveBox(text, 'bank.api', '').src), domainsOf(text));
    // a copy stays with the system that it copies, and comes alone to another drawing
    const copy = Arc23.duplicateBoxes(text, ['cards', 'ship', 'mail']);
    assert.deepEqual(copy.ids, ['cards2', 'ship2', 'mail2']);
    assert.deepEqual([payments(copy.src), logistics(copy.src)], ['bank,cards,ledger,cards2', 'stock,ship,ship2']);
    const clip = Arc23.copyBoxes(text, ['cards', 'ship']);
    assert.deepEqual(domainsOf(clip), []);
    assert.deepEqual(domainsOf(Arc23.pasteBoxes(text, clip, '').src), domainsOf(text));
    // pasted in an open domain, it is one of its systems
    assert.equal(logistics(Arc23.pasteBoxes(text, clip, 'logistics').src), 'stock,ship,cards2,ship2');
    // the copy of a domain takes its systems along
    const whole = Arc23.pasteBoxes(BANK, Arc23.copyBoxes(text, ['logistics']), '');
    assert.deepEqual(domainsOf(whole.src), [['logistics', 'Logistics', 'stock2,ship2']]);
  }
});

test('a domain without its last system loses its lines, and keeps its comment, unless it has something of its own', () => {
  const text = 'a = system "A"\nb = system "B"\n  domain "One": a   // why\ndomain "http://two": b\na -> b\n';
  assert.deepEqual(domainsOf(Arc23.leaveDomains(text, ['a', 'b'])), []);
  assert.match(Arc23.leaveDomains(text, ['a', 'b']), /\/\/ why/);
  assert.deepEqual(domainsOf(Arc23.joinDomain(text, ['b'], 'one')), [['one', 'One', 'a,b']]);
  assert.equal(Arc23.leaveDomains(BANK, ['app']), BANK);
  for (const more of ['"About it" {', '{\n  metadata {\n    owner: "Me"\n  }'])
    assert.deepEqual(domainsOf(Arc23.leaveDomains(`a = system "A"\nd = domain "D" ${more}\n  systems: a\n}`, ['a'])), [['d', 'D', '']]);
});

test('the first change of a domain of the form of before writes it in the one of now, and only it', () => {
  const text = BANK + OLD,
    [, logistics] = OLD.split('\n');
  for (const after of [Arc23.joinDomain(text, ['mail'], 'payments'), Arc23.describeDomain(text, 'payments', 'Money', 'In and out'), Arc23.addMetadata(text, 'payments', 'owner', ['Me'])]) {
    assert.match(after, /^payments = domain "(Payments|Money)"( "In and out")? \{ {2}\/\/ money$/m);
    assert.ok(after.includes(logistics) && after.startsWith(BANK), after);
  }
  // a position that names one on the Overview: the name has to be somewhere
  assert.match(Arc23.withNamedDomains(text + 'mail below logistics\n'), /^logistics = domain "Logistics" \{$/m);
  assert.equal(Arc23.withNamedDomains(text), text);
});

test('creating and deleting a domain loses no element, content or connection', () => {
  const made = Arc23.createDomain(BANK, ['app', 'mail'], 'front', 'Front'),
    content = text => {
      const { nodes, rels } = Arc23.parse(text);
      return [[...nodes.values()].filter(n => n.kind !== 'domain').map(n => [n.id, n.title, n.kind]), rels.map(r => [r.a, r.b, r.label, r.tech, r.dash])];
    };
  assert.deepEqual(domainsOf(made), [['front', 'Front', 'app,mail']]);
  assert.deepEqual(content(made), content(BANK));
  assert.equal(Arc23.removeDomain(made, 'front').replace(/\n\n/g, '\n').trim(), BANK.trim());
  for (const text of [TEXT, BANK + OLD])
    for (const id of ['payments', 'logistics']) {
      const after = Arc23.removeDomain(text, id);
      assert.deepEqual(content(after), content(BANK));
      assert.equal(domainsOf(after).length, 1);
    }
});

test('on the screen: adding in an open domain, naming, renaming a system, another type, and deleting', () => {
  const { act } = editorInNode(),
    write = (level, change, text = TEXT) => act(text, level, change),
    at = (state, id) => state.model.nodes.get(id);
  // the block of the system is outside, and its name in the list
  const added = write('payments', editor => {
    editor.select = () => {};
    editor.addBox('system');
  });
  assert.equal(domainsOf(added)[0][2], 'bank,cards,ledger,system');
  assert.match(added, /^system = system "System"$/m);
  // the other types are refused, and nothing changes
  for (const kind of ['queue', 'person', 'external', 'service']) assert.equal(write('payments', editor => void editor.addBox(kind)), TEXT, kind);
  const renamed = write('', (editor, state) => editor.writeLines(editor.renamedBoxLines(at(state, 'bank'), 'core')));
  assert.equal(domainsOf(renamed)[0][2], 'core,cards,ledger');
  // the domain too, with the positions that name it
  const named = write('', (editor, state) => editor.writeLines(editor.renamedBoxLines(at(state, 'payments'), 'money')), TEXT + 'mail below payments\n');
  assert.deepEqual([domainsOf(named)[0][0], /^mail below money$/m.test(named)], ['money', true]);
  const typed = write('', (editor, state) => editor.writeBox(at(state, 'payments'), 'domain', 'Money', 'All of it', ''));
  assert.match(typed, /^payments = domain "Money" "All of it" \{$/m);
  // with the arrow keys, the list of types goes through External on the way back to System
  const passed = write('', (editor, state) => {
    for (const kind of ['external', 'person', 'system']) editor.writeBox(at(state, 'stock'), kind, 'Stock');
  });
  assert.equal(passed, TEXT);
  assert.equal(domainsOf(write('', (editor, state) => editor.writeBox(at(state, 'stock'), 'queue', 'Stock')))[1][2], 'ship');
});

test('on the screen: a position inside an open domain of the form of before is written in its block, with the ones that it had', () => {
  const { act } = editorInNode(),
    text = BANK + 'ledger below cards\n' + OLD,
    after = act(text, 'payments', editor => editor.placeBeside('bank', 'right', 'cards')),
    { hints, notices } = Arc23.parse(after);
  assert.match(after, /^payments = domain "Payments" \{/m);
  assert.deepEqual(hints.map(h => [h.scope, h.x]).sort(), [['payments', 'bank'], ['payments', 'ledger']]);
  const end = after.split('\n').indexOf('}', after.split('\n').findIndex(l => /^payments/.test(l)));
  assert.ok(hints.every(h => h.line <= end), after);
  assert.deepEqual(notices, []);
  // what changes nothing leaves the text as it was
  assert.equal(act(text, 'payments', editor => editor.placeBeside('bank', '', '')), text);
});

test('on the screen: a system goes into a domain and out of it by moving, and no other type does', () => {
  const { act } = editorInNode(),
    move = (text, level, id, to) => act(text, level, editor => void editor.changeOwner(id, to));
  assert.equal(domainsOf(move(TEXT, '', 'mail', 'logistics'))[1][2], 'stock,ship,mail');
  const out = move(TEXT, 'logistics', 'ship', '');
  assert.equal(domainsOf(out)[1][2], 'stock');
  // from a domain to another
  assert.deepEqual(domainsOf(move(TEXT, 'logistics', 'ship', 'payments')).map(d => d[2]), ['bank,cards,ledger,ship', 'stock']);
  act(TEXT, '', (editor, state) => {
    editor.canOpen = n => !!n && n.kind !== 'person' && n.kind !== 'external';
    const at = id => state.scene.nodes.find(n => n.id === id),
      { x, y } = at('logistics'),
      over = id => editor.findOwner(at(id), x, y, x + 102, y + 79);
    assert.deepEqual([over('mail').to, over('mail').refused], ['logistics', null]);
    // a domain goes in none, and a person stays beside it
    assert.deepEqual([over('payments'), over('ops')], [null, null]);
  });
});

test('auto-arrange works on the Overview with domains and inside one, and keeps the domains', () => {
  for (const [level, text] of [['', TEXT], ['payments', TEXT.replace('bank --> ledger', 'bank -> ledger "Asks"\nledger -> cards "Asks"\nbank --> ledger')]]) {
    const { organize } = editorInNode(),
      after = organize(text, level);
    assert.deepEqual(domainsOf(after ?? text), domainsOf(text));
    if (!after || after === text) continue;
    const { hints, notices } = Arc23.parse(after);
    assert.ok(hints.length && hints.every(h => h.scope === level), after);
    assert.deepEqual(notices, []);
  }
});

test('--json has the domains apart from the boxes, and without them it is as it was', () => {
  const folder = newFolder(),
    json = text => {
      fs.writeFileSync(path.join(folder, 'm.arc'), text);
      return JSON.parse(cli(path.join(folder, 'm.arc'), '--json').stdout);
    };
  const { domains, boxes } = json(TEXT);
  assert.deepEqual(domains.map(({ id, name, description, boxes }) => [id, name, description, boxes.join()]), [
    ['payments', 'Payments', 'Money in and out', 'bank,cards,ledger'],
    ['logistics', 'Logistics', undefined, 'stock,ship'],
  ]);
  assert.deepEqual(boxes, json(BANK).boxes);
  assert.equal('domains' in json(BANK), false);
});

test('the copies have the domain as an element on the Overview, and as the frame of its level', () => {
  const list = loadExports(),
    copy = (id, style, level, text = TEXT) => {
      const model = Arc23.parse(text),
        scene = Arc23.compose(model, level, 1200, 750, 'auto', style);
      scene.content = scene.bounds;
      return list.find(x => x.id === id).copy({ scene, model, level });
    };
  for (const style of Arc23.STYLES) {
    const over = copy('drawio', style, ''),
      inside = copy('drawio', style, 'payments'),
      has = (xml, id) => xml.includes(`id="box-${id}"`);
    assert.deepEqual(['payments', 'logistics', 'mail', 'bank', 'stock'].map(id => has(over, id)), [true, true, true, false, false], style);
    assert.deepEqual(['bank', 'cards', 'ledger', 'app', 'stock'].map(id => has(inside, id)), [true, true, true, true, false], style);
    assert.doesNotMatch(copy('drawio', style, '', BANK), /[Dd]omain/);
    for (const [level, words] of [['', ['Payments', 'Logistics']], ['payments', ['Payments', 'Core Bank']]]) {
      const texts = JSON.parse(copy('excalidraw', style, level)).elements.filter(e => e.type === 'text').map(e => e.text).join('\n');
      assert.ok(words.every(w => texts.includes(w)), style + level);
    }
  }
});

test('with Ctrl, a system of a domain that leaves the company leaves the domain too', () => {
  const loose = BANK + 'logistics = domain "Logistics" {\n  systems: stock, ship\n}\n',
    after = Arc23.setKind(loose, 'ship', 'external');
  assert.match(after, /^ship = external "Shipping"$/m);
  assert.equal(domainsOf(after)[0][2], 'stock');
});

// the bank of the request that made the domains a level, whole
const BIG_BANK = `title "Big Bank plc"
direction vertical

customer = person "Personal Banking Customer" "A customer of the bank, with personal bank accounts."
supportStaff = staff "Customer Service Staff" "Customer service staff within the bank."
backoffice = staff "Back Office Staff" "Administration and support staff within the bank."

internetBanking = system "Internet Banking System" "Allows customers to view information about their bank accounts, and make payments." {
  singlePageApp = web "Single-Page Application" "Provides all of the Internet banking functionality to customers via their web browser." "JavaScript, Angular"
  mobileApp = mobile "Mobile App" "Provides a limited subset of the Internet banking functionality to customers via their mobile device." "Xamarin"
  webApp = service "Web Application" "Delivers the single page application." "Java, Spring MVC"
  apiApp = service "API Application" "Provides Internet banking functionality via a JSON/HTTPS API." "Java, Spring MVC" {
    signinController = api "Sign In Controller" "Allows users to sign in to the Internet Banking System." "Spring MVC Controller"
    resetPassController = api "Reset Password Controller" "Allows users to reset their passwords." "Spring MVC Controller"
    accountsSummary = api "Accounts Summary Controller" "Provides customers with a summary of their bank accounts." "Spring MVC Controller"
    securityComponent = component "Security Component" "Provides functionality related to signing in, changing passwords, etc." "Spring Bean"
    emailComponent = integration "E-mail Component" "Sends e-mails to users." "Spring Bean"
    mainframeFacade = integration "Mainframe Banking System Facade" "A facade onto the mainframe banking system." "Spring Bean"

    signinController -> securityComponent "Uses"
    resetPassController -> securityComponent "Uses"
    resetPassController -> emailComponent "Uses"
    accountsSummary -> mainframeFacade "Uses"
    direction horizontal
    emailComponent right-of resetPassController
    signinController above resetPassController
    securityComponent right-of signinController
    accountsSummary below resetPassController
    mainframeFacade right-of accountsSummary
    singlePageApp left-of resetPassController
    db right-of securityComponent
    email right-of emailComponent
    mainframe right-of mainframeFacade
    mobileApp above securityComponent
  }
  db = database "Database" "Stores user registration information, hashed authentication credentials, access logs, etc." "Oracle 12c"

  webApp -> singlePageApp "Delivers"
  singlePageApp -> apiApp "Makes API calls" "JSON/HTTPS"
  mobileApp -> apiApp "Makes API calls" "JSON/HTTPS"
  apiApp -> db "Reads from and writes to" "JDBC"
  singlePageApp -> apiApp.signinController "Makes API calls" "JSON/HTTPS"
  singlePageApp -> apiApp.resetPassController "Makes API calls" "JSON/HTTPS"
  singlePageApp -> apiApp.accountsSummary "Makes API calls" "JSON/HTTPS"
  apiApp.securityComponent -> db "Reads from and writes to" "JDBC"
  direction horizontal
  mobileApp above singlePageApp
  webApp below singlePageApp
  apiApp below db
  db right-of mobileApp
  email below apiApp
}

mainframe = system "Mainframe Banking System" "Stores all of the core banking information about customers, accounts, transactions, etc." {
  metadata {
    C: "3"
    A: "Um"
    B: "2"
  }
}
email = system "E-mail System" "The internal Microsoft Exchange e-mail system."
atm = system "ATM" "Allows customers to withdraw cash."

customer -> internetBanking "Views account balances and makes payments"
internetBanking -> mainframe "Gets account information from"
internetBanking -> email "Sends e-mail using"
email -> customer "Sends e-mails to"
customer -> supportStaff "Asks questions to" "Telephone"
supportStaff -> mainframe "Uses"
customer -> atm "Withdraws cash"
atm -> mainframe "Uses"
backoffice -> mainframe "Uses"
customer -> internetBanking.webApp "Visits" "HTTPS"
customer -> internetBanking.singlePageApp "Views and interacts"
customer -> internetBanking.mobileApp "Views and interacts"
internetBanking.apiApp -> mainframe "Makes API calls" "XML/HTTPS"
internetBanking.apiApp -> email "Sends e-mail using" "SMTP"
internetBanking.apiApp.emailComponent -> email "Sends e-mail using" "SMTP"
internetBanking.apiApp.mainframeFacade -> mainframe "Makes API calls" "XML/HTTPS"


mainframe below atm
email right-of internetBanking
atm left-of internetBanking
supportStaff left-of atm
backoffice below internetBanking

channel = domain "Channel Management" "Customer channels" {
  systems: internetBanking, atm

  direction horizontal
  atm left-of internetBanking
  mainframe below atm

  metadata {
    owner: "Digital Channels"
  }
}

core = domain "Core Banking" "Core bank services" {
  systems: email
}

core right-of channel
mainframe below channel
`;

test('the Big Bank with two domains: arrows with +1 on the Overview, and the E-mail System as a system around Channel Management', () => {
  const textOf = (scene, a, b) => [scene.edges.find(e => e.a === a && e.b === b).text].flat(2).join(' ').trim();
  for (const style of Arc23.STYLES) {
    const over = compose(BIG_BANK, '', { direction: undefined, style }),
      at = id => over.nodes.find(n => n.id === id);
    assert.deepEqual(idsOf(over), ['backoffice', 'channel', 'core', 'customer', 'mainframe', 'supportStaff']);
    assert.match(textOf(over, 'customer', 'channel'), /^Views account balances and makes payments \+1$/);
    assert.match(textOf(over, 'channel', 'mainframe'), /^Gets account information from \+1$/);
    for (const [a, b] of [['channel', 'core'], ['core', 'customer'], ['customer', 'supportStaff'], ['supportStaff', 'mainframe'], ['backoffice', 'mainframe']])
      assert.doesNotMatch(textOf(over, a, b), /\+\d/, a + b);
    assert.equal(over.edges.length, 7);
    assert.ok(at('core').x > at('channel').x && at('mainframe').y > at('channel').y);
    const inside = compose(BIG_BANK, 'channel', { direction: undefined, style }),
      email = inside.nodes.find(n => n.id === 'email');
    assert.deepEqual(idsOf(inside, n => !n.ext), ['atm', 'internetBanking']);
    assert.deepEqual(idsOf(inside, n => n.ext), ['customer', 'email', 'mainframe']);
    assert.deepEqual([email.kind, email.title], ['system', 'E-mail System']);
  }
});
