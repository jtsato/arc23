// The domains when what they have changes: a position that names one, the form of before, the names and how deep a system is
const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, cli, editorInNode, newFolder } = require('./helpers.js'),
  fs = require('node:fs'),
  path = require('node:path');

const domainsOf = text => Arc23.parse(text).domains.map(d => [d.id, d.title, d.ids.join()]),
  isOld = text => Arc23.parse(text).domains.map(d => !!d.isOld),
  compose = (text, level, direction) => Arc23.compose(Arc23.parse(text), level, 1200, 750, direction),
  SYSTEMS = `title "Shop"
core = system "Core"
card = system "Card"
main = system "Mainframe"
core -> card "Charges"
card -> main "Asks"
`,
  // two positions name the domain that gets empty
  PLACED = `${SYSTEMS}pay = domain "Pay" {
  systems: card
}
side = domain "Side" {
  systems: main
}
core right-of pay
side below pay
`;

for (const text of [PLACED, PLACED.replace(/pay = domain "Pay" \{\n.*\n\}/, 'domain "Pay": card')])
  test(`a domain that loses its last system goes away with the positions that name it, in the form of ${text === PLACED ? 'now' : 'before'}`, () => {
    const { act } = editorInNode(),
      left = (after, domains) => {
        assert.deepEqual(domainsOf(after), domains);
        assert.doesNotMatch(after, /\bpay\b/);
        assert.match(after, /^core -> card/m.test(after) ? /^core -> card/m : /^core = /m);
      },
      side = ['side', 'Side', 'main'];
    left(act(text, '', (editor, state) => { state.selection = { type: 'box', id: 'card' }; editor.deleteSelection(); }), [side]);
    left(act(text, '', (editor, state) => { state.selection = { type: 'boxes', ids: ['pay', 'card'] }; editor.deleteSelection(); }), [side]);
    left(act(text, '', (editor, state) => editor.writeBox(state.model.nodes.get('card'), 'queue', 'Card')), [side]);
    left(act(text, 'pay', editor => void editor.changeOwner('card', 'side')), [['side', 'Side', 'main,card']]);
    left(act(text, 'pay', editor => void editor.changeOwner('card', '')), [side]);
    left(act(text, '', editor => void editor.changeOwner('card', 'core')), [side]);
    left(Arc23.createDomain(text, ['card'], 'fresh', 'Fresh'), [side, ['fresh', 'Fresh', 'card']]);
    // with something of its own, it stays, with its positions
    const kept = act(PLACED.replace('domain "Pay"', 'domain "Pay" "Money"'), '', (editor, state) => { state.selection = { type: 'box', id: 'card' }; editor.deleteSelection(); });
    assert.match(kept, /^core right-of pay$/m);
  });

test('the first change of any system of a domain of the form of before writes the domain in the one of now, and only that domain', () => {
  const text = SYSTEMS + 'extra = system "Extra"\ndomain "Pay": core, card // money\ndomain "Side": main, extra\n',
    { act } = editorInNode(),
    now = (after, systems) => {
      assert.match(after, /^pay = domain "Pay" \{ {2}\/\/ money$/m);
      assert.equal(domainsOf(after)[0][2], systems);
      assert.deepEqual(isOld(after), [false, true]);
    };
  now(act(text, '', (editor, state) => { state.selection = { type: 'box', id: 'card' }; editor.deleteSelection(); }), 'core');
  now(act(text, '', (editor, state) => editor.writeBox(state.model.nodes.get('card'), 'queue', 'Card')), 'core');
  now(act(text, '', (editor, state) => editor.writeLines(editor.renamedBoxLines(state.model.nodes.get('card'), 'visa'))), 'core,visa');
  now(act(text, '', editor => void editor.changeOwner('card', 'core')), 'core');
  now(act(text, 'pay', editor => void editor.changeOwner('card', '')), 'core');
  now(Arc23.duplicateBoxes(text, ['card']).src, 'core,card,card2');
  assert.deepEqual(isOld(act(text, 'pay', editor => void editor.changeOwner('card', 'side'))), [false, false]);
});

test('a domain of before with only what is not a system keeps its lines when that changes its name, and lets it move', () => {
  const text = SYSTEMS + 'jobs = queue "Jobs"\ndomain "Night": jobs\n',
    { act } = editorInNode(),
    named = act(text, '', (editor, state) => editor.writeLines(editor.renamedBoxLines(state.model.nodes.get('jobs'), 'tasks')));
  assert.deepEqual(domainsOf(named), [['night', 'Night', '']]);
  assert.match(named, /^tasks = queue/m);
  const moved = act(text.replace('Night": jobs', 'Night": jobs, main'), '', editor => void editor.changeOwner('jobs', 'core'));
  assert.deepEqual([domainsOf(moved), Arc23.parse(moved).nodes.has('core.jobs')], [[['night', 'Night', 'main']], true]);
});

test('two domains of before whose titles give the same name keep their names when one goes away', () => {
  const text = SYSTEMS + 'domain "Pay!": core\ndomain "Pay": card, main\n';
  assert.deepEqual(domainsOf(text).map(d => d[0]), ['pay', 'pay2']);
  assert.deepEqual(domainsOf(Arc23.moveBox(text, 'core', 'pay2').src), [['pay2', 'Pay', 'card,main,core']]);
  assert.deepEqual(domainsOf(Arc23.moveBox(text, 'card', 'pay').src), [['pay', 'Pay!', 'core,card'], ['pay2', 'Pay', 'main']]);
  assert.deepEqual(domainsOf(Arc23.removeDomain(text, 'pay')), [['pay2', 'Pay', 'card,main']]);
  // the whole drawing copied to another one
  assert.deepEqual(domainsOf(Arc23.pasteBoxes('z = system "Z"\n', text, '').src).map(d => d[1]), ['Pay!', 'Pay']);
  // the other name may be of an element, and a position names the domain
  const beside = SYSTEMS + 'pay = system "Payroll"\ndomain "Pay": card, main\ncore right-of pay2\n',
    { act } = editorInNode(),
    after = act(beside, '', (editor, state) => { state.selection = { type: 'box', id: 'pay' }; editor.deleteSelection(); });
  assert.deepEqual(domainsOf(after), [['pay2', 'Pay', 'card,main']]);
  assert.match(after, /^core right-of pay2$/m);
});

const ABC = 'a = system "A"\nb = system "B"\nc = system "C"\n';

test('a position taken out of an open domain does not bring back the one that was outside for the same systems', () => {
  const { act, organize, arrange } = editorInNode(),
    text = ABC + 'd = domain "D" {\n  systems: a, b, c\n  a above b\n}\na left-of b\nc below a\n',
    left = after => Arc23.parse(after).hints.filter(h => h.x === 'a');
  assert.equal(left(text).length, 2);
  assert.deepEqual(left(act(text, 'd', editor => editor.placeBeside('a', ''))), []);
  // another one in its place, as when the element is dragged or arranged
  for (const after of [act(text, 'd', editor => editor.placeBeside('a', 'right', 'b')), act(text, 'd', editor => editor.placeBeside('b', 'below', 'c'))])
    assert.ok(Arc23.parse(after).hints.every(h => h.scope === 'd'), after);
  const arranged = organize(text, 'd') ?? text;
  if (arranged !== text) assert.ok(Arc23.parse(arranged).hints.every(h => h.scope === 'd'), arranged);
  return arrange(text, 'd').then(after => {
    assert.deepEqual(Arc23.parse(after).hints, []);
    assert.match(after, /^d = domain "D" \{\n {2}systems: a, b, c\n\}$/m);
  });
});

test('dragging a system in an open domain leaves no older position of its systems outside the block', () => {
  const { drop } = editorInNode(),
    text = ABC + 'a -> b "x"\nb -> c "y"\nd = domain "D" {\n  systems: a, b, c\n  direction vertical\n  a above b\n}\na left-of b\n',
    c = compose(text, 'd', 'vertical').nodes.find(n => n.id === 'c'),
    b = compose(text, 'd', 'vertical').nodes.find(n => n.id === 'b'),
    after = drop(text, 'd', 'a', c.x + 260, c.y)?.text;
  assert.ok(b && after && after !== text);
  assert.ok(Arc23.parse(after).hints.every(h => h.scope === 'd'), after);
});

test('without its domain, of two positions that contradict each other stays the one that counted', () => {
  for (const d of ['d = domain "D" {\n  systems: a, c\n}\n', 'domain "D": a, c\n']) {
    const text = ABC + d + 'a above b\na left-of c\n',
      kept = after => Arc23.parse(after).hints.map(h => [h.x, h.side, h.y].join(' ')),
      { act } = editorInNode();
    assert.deepEqual(kept(Arc23.removeDomain(text, 'd')), ['a left c']);
    assert.deepEqual(kept(Arc23.leaveDomains(text, ['a', 'c'])), ['a left c']);
    assert.deepEqual(kept(act(text, '', (editor, state) => { state.selection = { type: 'box', id: 'd' }; editor.deleteSelection(); })), ['a left c']);
    // with no contradiction, both stay
    assert.deepEqual(kept(Arc23.removeDomain(text.replace('a above b', 'b above c'), 'd')), ['b above c', 'a left c']);
  }
});

test('Move to has the Overview for a system in a domain, also with no other place, and for nothing else', () => {
  const { act } = editorInNode(),
    places = (text, level, id) => {
      let list;
      act(text, level, (editor, state) => {
        editor.canOpen = n => !!n && !['person', 'external'].includes(n.kind);
        list = editor.destinationsOf(id).map(n => n.id);
      });
      return list;
    },
    one = 'a = system "A" {\n  x = service "X"\n}\nd = domain "D" {\n  systems: a\n}\n';
  assert.deepEqual(places(one, 'd', 'a'), ['']);
  assert.ok(!places(one + 'b = system "B"\n', '', 'b').includes(''));
  assert.ok(!places(one, 'a', 'a.x').includes(''));
  const out = act(one, 'd', editor => void editor.changeOwner('a', ''));
  assert.deepEqual(domainsOf(out), []);
});

test('a domain of before called Overview still exports, with a file of its own', () => {
  const folder = newFolder(),
    file = path.join(folder, 'm.arc');
  fs.writeFileSync(file, SYSTEMS + 'domain "Overview": core, card\n');
  const { status, stderr } = cli(file, folder);
  assert.equal(status, 0, stderr);
  assert.deepEqual(fs.readdirSync(folder).filter(f => f.endsWith('.svg')).sort(), ['overview.svg', 'overview2.svg']);
});

test('a title in the block of a domain is a mistake of what goes in it', () => {
  assert.throws(() => Arc23.parse(SYSTEMS + 'pay = domain "Pay" {\n  title "Other"\n  systems: core\n}'), { key: 'error.domainContents', line: 8 });
});

test('a system with a service and a component goes into a domain by pasting, duplicating and moving: a domain is not one more level', () => {
  const text = PLACED + 'deep = system "Deep" {\n  api = service "API" {\n    job = component "Job"\n  }\n}\n',
    model = Arc23.parse(text),
    clip = Arc23.copyBoxes(text, ['deep']);
  assert.equal(Arc23.pastesTooDeep(model, clip, 'pay'), false);
  assert.equal(Arc23.pastesTooDeep(model, clip, 'core'), true);
  assert.equal(Arc23.movesTooDeep(model, 'deep', 'pay'), false);
  const inside = Arc23.pasteBoxes(text, clip, 'pay').src,
    after = Arc23.parse(inside);
  assert.ok(after.nodes.has('deep2.api.job') && after.nodes.get('pay').ids.includes('deep2'));
  assert.equal(Arc23.duplicatesTooDeep(after, ['deep2']), false);
  assert.equal(Arc23.movesTooDeep(after, 'deep2', 'side'), false);
  assert.deepEqual(domainsOf(Arc23.moveBox(inside, 'deep2', 'side').src).at(-1)[2], 'main,deep2');
});
