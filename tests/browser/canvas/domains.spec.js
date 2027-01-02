// The domains in the editor: an element of the Overview that opens, its arrows, moving systems in and out, and what is done in it
import { test, expect, model, STYLES } from '../../helpers.js';

const OLD = model('domains'),
  // the same one in the form of now
  NEW = OLD.replace(/^domain [^]*$/m, '') + 'payments = domain "Payments" "Who moves the money" {\n  systems: bank, cards, ledger\n}\nlogistics = domain "Logistics" {\n  systems: stock, ship\n}\n',
  PLAIN = OLD.replace(/^domain .*\n?/gm, '');

const B = { tag: '@browsers' };
const start = async (editor, text = NEW, options) => {
  await editor.open(text, options);
  await editor.hideCode();
};
// the systems of each domain, by the name of the domain in the code
const systems = async editor =>
  editor.page.evaluate(() => Object.fromEntries(Arc23.parse(document.querySelector('#source').value).domains.map(d => [d.id, d.ids.join()])));
const back = async (editor, text) => {
  await editor.undo();
  await editor.waitDrawing();
  expect(await editor.text()).toBe(text);
};
const option = (editor, name) => editor.page.locator('#context').getByRole('menuitem', { name });
const middleOf = async (editor, title) => {
  const b = await editor.box(title).boundingBox();
  return [b.x + b.width / 2, b.y + b.height * 0.3];
};
const OVERVIEW = ['Card Issuer', 'Client', 'Logistics', 'Mail', 'Mobile App', 'Operator', 'Payments'];

for (const style of STYLES)
  test(`on the Overview a domain is one element, and it opens with its systems and the ones around them, in ${style}`, B, async ({ editor }) => {
    await start(editor, NEW, { style });
    expect(await editor.titles()).toEqual(OVERVIEW);
    await expect(editor.arrow('app', 'payments')).toHaveCount(1);
    await editor.enter('Payments');
    expect(await editor.level()).toBe('Overview > Payments');
    expect(await editor.titles()).toEqual(['Card Issuer', 'Cards', 'Core Bank', 'Ledger', 'Mobile App']);
    await editor.enter('Core Bank');
    expect(await editor.level()).toBe('Overview > Payments > Core Bank');
    await editor.page.locator('#up-level').click();
    expect(await editor.level()).toBe('Overview > Payments');
    await editor.page.locator('#up-level').click();
    expect(await editor.level()).toBe('Overview');
    // in the dark it has the same elements
    await editor.page.locator('#theme').click();
    expect(await editor.titles()).toEqual(OVERVIEW);
  });

test('an old file opens with the domains as elements and its text as it was, and the address of a system still opens it', B, async ({ editor }) => {
  await start(editor, OLD);
  expect(await editor.text()).toBe(OLD);
  expect(await editor.titles()).toEqual(OVERVIEW);
  await editor.page.evaluate(() => (location.hash = '#n-bank'));
  await expect.poll(() => editor.level()).toBe('Overview > Payments > Core Bank');
  await editor.page.reload();
  await expect.poll(() => editor.level()).toBe('Overview > Payments > Core Bank');
  expect(await editor.text()).toBe(OLD);
  await editor.page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview');
});

test('inside a system nothing changes with the domains', async ({ editor }) => {
  const inside = async text => {
    await start(editor, text);
    await editor.page.evaluate(() => Arc23.editor.goTo('bank'));
    await editor.waitDrawing();
    return editor.drawing.evaluate(d => d.innerHTML.replace(/<g id="overlay"[^]*$/, ''));
  };
  expect(await inside(NEW)).toBe(await inside(PLAIN));
});

test('what an old domain had and is not a system stays on the Overview, and a message says its name', async ({ editor }) => {
  await editor.open(PLAIN);
  await editor.code.fill(PLAIN.replace('mail = system', 'mail = queue') + 'domain "Front": app, mail\nstock below app\n');
  await expect(editor.toast).toContainText('“Mail” is not a system: it stays on the Overview, out of the domain “Front”.');
  await expect(editor.toast).toContainText('The position of “Stock” does not count');
  expect(await editor.titles()).toContain('Mail');
  expect(await systems(editor)).toEqual({ front: 'app' });
});

test('a system dragged to the middle of a domain goes into it, and out of its frame it leaves, with one undo each', B, async ({ editor }) => {
  await start(editor);
  await editor.drag(editor.box('Mail'), ...(await middleOf(editor, 'Logistics')), () => expect(editor.toast).toHaveText(/^Drop: “Mail” enters “Logistics”/));
  await editor.waitDrawing();
  expect(await systems(editor)).toEqual({ payments: 'bank,cards,ledger', logistics: 'stock,ship,mail' });
  await expect(editor.box('Mail')).toHaveCount(0);
  await back(editor, NEW);
  // a person is only placed beside it, and a domain goes into no other
  await editor.drag(editor.box('Payments'), ...(await middleOf(editor, 'Logistics')));
  await editor.waitDrawing();
  expect(await systems(editor)).toEqual({ payments: 'bank,cards,ledger', logistics: 'stock,ship' });
  await editor.write(NEW);
  await editor.hideCode();
  await editor.enter('Logistics');
  const f = await editor.frame(),
    { height, width } = await editor.box('Shipping').boundingBox();
  await editor.drag(editor.box('Shipping'), f.x + f.width / 2, f.y - height * 0.9 - 30);
  await expect.poll(() => systems(editor)).toEqual({ payments: 'bank,cards,ledger', logistics: 'stock' });
  expect(width).toBeGreaterThan(0);
  await back(editor, NEW);
  expect(await editor.level()).toBe('Overview > Logistics');
});

test('Move to lists the domains, and puts the system in the chosen one, with the keyboard alone', B, async ({ editor }) => {
  await start(editor);
  await editor.box('Mail').focus();
  await editor.box('Mail').press('Shift+F10');
  await option(editor, 'Move to…').press('Enter');
  const list = editor.page.locator('#search-list');
  await expect(list.getByRole('option', { name: /^Payments/ })).toBeVisible();
  await editor.page.keyboard.type('logis');
  await editor.page.keyboard.press('Enter');
  await editor.waitDrawing();
  expect((await systems(editor)).logistics).toBe('stock,ship,mail');
  await back(editor, NEW);
  // a domain moves to nowhere, is not copied beside itself and takes no connection
  await editor.box('Payments').press('Shift+F10');
  for (const name of ['Move to…', 'Duplicate', 'Connect']) await expect(option(editor, name)).toBeDisabled();
  for (const name of ['Open', 'Delete', 'Properties']) await expect(option(editor, name)).toBeEnabled();
});

test('a connection is between systems: the tool, the panel and the code say so for a domain', async ({ editor }) => {
  await start(editor);
  await editor.button('Connect').click();
  await editor.box('Payments').click(await editor.point('Payments'));
  await expect(editor.toast).toHaveText(/^A connection goes from one system to another/);
  await editor.box('Mail').click(await editor.point('Mail'));
  await editor.box('Payments').click(await editor.point('Payments'));
  await expect(editor.toast).toHaveText(/^A connection goes from one system to another/);
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  await editor.select('Payments');
  await expect(editor.panel.locator('[data-action=connect]')).toHaveAttribute('aria-disabled', 'true');
  await expect(editor.panel.locator('#box-kind, #box-technology')).toHaveCount(0);
  expect(await editor.text()).toBe(NEW);
  await editor.showCode();
  await editor.code.fill(NEW + 'mail -> payments "Asks"\n');
  await expect(editor.status).toContainText('"payments" is a domain, and a connection goes from one system to another. Write the name of a system, such as bank');
});

test('in an open domain a system is added to it, and the other types are off and say why', B, async ({ editor }) => {
  await start(editor);
  await editor.generic();
  const type = name => editor.page.locator(`#toolbar [data-kind="${name}"]`);
  await expect(type('database')).not.toHaveAttribute('aria-disabled', 'true');
  await editor.enter('Logistics');
  await expect(type('database')).toHaveAttribute('aria-disabled', 'true');
  await expect(type('system')).not.toHaveAttribute('aria-disabled', 'true');
  await type('database').hover();
  await expect(editor.page.locator('#tip')).toContainText('Only systems go in a domain');
  for (const press of [() => type('database').click({ force: true }), () => type('person').press('Enter'), () => editor.page.locator('#client').click({ force: true })]) {
    await press();
    await expect(editor.toast).toHaveText(/^Only systems go in a domain/);
    expect(await editor.text()).toBe(NEW);
  }
  await type('system').click();
  await editor.panel.getByLabel('Title').fill('Returns');
  await editor.panel.getByLabel('Title').press('Enter');
  await expect(editor.box('Returns')).toBeVisible();
  expect(await editor.level()).toBe('Overview > Logistics');
  expect((await systems(editor)).logistics).toBe('stock,ship,returns');
  expect(await editor.lines(/^returns = /)).toEqual(['returns = system "Returns"']);
  await editor.page.locator('#up-level').click();
  await expect(type('database')).not.toHaveAttribute('aria-disabled', 'true');
});

test('a type that is not a system leaves the open domain, with a message, and one undo brings it back', async ({ editor }) => {
  await start(editor);
  await editor.enter('Logistics');
  await editor.select('Stock');
  // not in the step of the text that was just written
  await editor.page.evaluate(() => (Arc23.editor.state.undoTime = -1e9));
  await editor.panel.locator('#box-kind').selectOption('queue');
  await expect(editor.toast).toHaveText(/“Stock” left “Logistics” and is on the Overview/);
  expect(await editor.level()).toBe('Overview');
  await expect(editor.box('Stock')).toBeVisible();
  expect((await systems(editor)).logistics).toBe('ship');
  await back(editor, NEW);
});

for (const text of [NEW, OLD])
  test(`Auto-arrange on the Overview and in a domain, and positions in it, in the form of ${text === NEW ? 'now' : 'before'}`, B, async ({ editor }) => {
    await start(editor, text);
    for (const domain of ['', 'Payments']) {
      if (domain) await editor.enter(domain);
      const before = await editor.text(),
        titles = await editor.titles();
      await editor.button('Auto-arrange').click();
      await expect(editor.toast).toContainText(/arranged|arrangement/i);
      await editor.waitDrawing();
      expect(await editor.titles()).toEqual(titles);
      expect(await systems(editor)).toEqual({ payments: 'bank,cards,ledger', logistics: 'stock,ship' });
      if ((await editor.text()) !== before) await back(editor, before);
    }
    const before = await editor.text();
    await editor.select('Ledger');
    await editor.panel.locator('#box-side').selectOption('below');
    await editor.panel.locator('#box-reference').selectOption('cards');
    await editor.waitDrawing();
    const at = async title => editor.box(title).boundingBox();
    expect((await at('Ledger')).y).toBeGreaterThan((await at('Cards')).y);
    // in the block of the domain, which the form of before gets now
    expect(await editor.text()).toMatch(/^payments = domain "Payments"[^{]*\{[^}]*ledger below cards\n\}/m);
    await editor.page.locator('#direction').click();
    await editor.waitDrawing();
    expect(await editor.text()).toMatch(/^payments = [^}]*direction (horizontal|vertical)\n/m);
    await editor.undo();
    await back(editor, before);
  });

test('the list of the code offers the word, the lines of a domain and its systems', async ({ editor }) => {
  await editor.open(PLAIN);
  const inserts = () => editor.page.getByRole('listbox', { name: 'Suggestions' }).locator('b').allTextContents();
  const ask = async text => {
    await editor.write(PLAIN + text);
    await editor.code.evaluate(s => s.setSelectionRange(s.value.length, s.value.length));
    await editor.page.keyboard.press('Control+Space');
  };
  await ask('front = dom');
  expect((await inserts())[0]).toBe('domain');
  await ask('front = domain "Front" {\n  ');
  expect((await inserts()).slice(0, 4)).toEqual(['systems:', 'direction', 'metadata', '}']);
  await ask('front = domain "Front" {\n  systems: app, ');
  expect(await inserts()).toEqual(['bank', 'cards', 'ledger', 'stock', 'ship', 'mail']);
  await ask('domain "Other": app, bank, cards, ledger, ');
  expect(await inserts()).toEqual(['stock', 'ship', 'mail']);
  // no connection to a domain
  await ask('front = domain "Front" {\n  systems: app\n}\nmail -> fro');
  await expect(editor.page.getByRole('listbox', { name: 'Suggestions' })).toBeHidden();
});

test('on a narrow screen and in Portuguese, a domain opens, and a mistake in it is said', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.open(NEW);
  await editor.page.evaluate(() => document.querySelector('[data-language=pt]').click());
  await editor.code.fill(NEW + 'pessoas = domain "Pessoas" {\n  systems: client\n}\n');
  await expect(editor.status).toContainText('"client" não é um sistema, e um domínio só tem sistemas');
  await editor.code.fill(NEW);
  await editor.waitDrawing();
  await editor.page.evaluate(() => Arc23.editor.goTo('payments'));
  await expect.poll(() => editor.page.evaluate(() => Arc23.editor.state.level)).toBe('payments');
});

// one domain with a single system, and positions that name the domain
const LAST = NEW + 'front = domain "Front" {\n  systems: mail\n}\napp right-of front\nlogistics below front\n';
for (const [name, level, change, where] of [
  ['deleted', 'Front', async editor => {
    await editor.box('Mail').press('Control+Enter');
    await editor.box('Mail').press('Delete');
  }],
  ['changed to another type', 'Front', async editor => {
    await editor.select('Mail');
    // not in the step of the text that was just written
    await editor.page.waitForTimeout(1000);
    await editor.panel.locator('#box-kind').selectOption('queue');
  }],
  ['put in a new domain', '', async editor => {
    await editor.page.evaluate(() => Arc23.editor.createDomain(['mail']));
  }, 'newDomain'],
  ['moved to another domain', 'Front', async editor => {
    await editor.box('Mail').focus();
    await editor.box('Mail').press('Shift+F10');
    await option(editor, 'Move to…').press('Enter');
    await editor.page.keyboard.type('logis');
    await editor.page.keyboard.press('Enter');
  }, 'logistics'],
  ['dragged out', 'Front', async editor => {
    // with room above the frame, inside the window
    for (let i = 0; i < 3; i++) await editor.button('Zoom out').click();
    const f = await editor.frame(),
      { height } = await editor.box('Mail').boundingBox();
    expect(f.y - height * 0.9 - 30).toBeGreaterThan(60);
    await editor.drag(editor.box('Mail'), f.x + f.width / 2, f.y - height * 0.9 - 30);
  }],
])
  test(`the last system of a domain that a position names, ${name}: the domain and the positions go, and one undo brings them back`, B, async ({ editor }) => {
    await start(editor, LAST);
    if (level) await editor.enter(level);
    await change(editor);
    await expect.poll(async () => 'front' in (await systems(editor))).toBe(false);
    await editor.waitDrawing();
    expect(await editor.text()).not.toMatch(/\bfront\b/);
    const now = await systems(editor);
    if (where) expect(now[where].split(',')).toContain('mail');
    else expect(Object.values(now).join()).not.toContain('mail');
    await back(editor, LAST);
  });

test('no end of a connection goes to a domain, by the panel or by dragging, on the Overview and in an open domain', B, async ({ editor }) => {
  const text = NEW.replace('mail = system', 'app -> mail "Writes to"\nmail = system');
  await start(editor, text);
  await editor.selectArrow('app', 'mail');
  const ends = k => editor.panel.locator(`#link-${k} option`).evaluateAll(l => l.map(o => o.value));
  for (const k of ['a', 'b']) {
    expect(await ends(k)).toContain('client');
    for (const id of ['payments', 'logistics']) expect(await ends(k)).not.toContain(id);
  }
  await editor.drag(editor.drawing.locator('.handle[data-end=b]'), ...(await middleOf(editor, 'Payments')));
  await expect(editor.toast).toHaveText(/^A connection goes from one system to another/);
  expect(await editor.text()).toBe(text);
  await editor.enter('Payments');
  // from and to an element outside the frame, where a system offers the whole of it
  await editor.selectArrow('cards', 'visa');
  expect(await ends('a')).toContain('bank');
  for (const k of ['a', 'b']) expect(await ends(k)).not.toContain('payments');
});

test('a system of a domain is duplicated and deleted in it, with one undo each, and the line of before passes to the form of now', B, async ({ editor }) => {
  for (const text of [NEW, OLD]) {
    await start(editor, text);
    await editor.enter('Payments');
    await editor.box('Cards').press('Shift+F10');
    await option(editor, 'Duplicate').press('Enter');
    await editor.waitDrawing();
    expect((await systems(editor)).payments).toBe('bank,cards,ledger,cards2');
    expect(await editor.level()).toBe('Overview > Payments');
    await back(editor, text);
    await editor.box('Cards').press('Control+Enter');
    await editor.box('Cards').press('Delete');
    await editor.waitDrawing();
    expect(await systems(editor)).toEqual({ payments: 'bank,ledger', logistics: 'stock,ship' });
    const after = await editor.text();
    expect(after).toMatch(/^payments = domain "Payments"[^{]*\{.*\n {2}systems: bank, ledger\n\}$/m);
    if (text === OLD) expect(after).toMatch(/^domain "Logistics": stock, ship$/m);
    await back(editor, text);
  }
});

test('a system with a service and a component is pasted in an open domain', async ({ editor }) => {
  const text = NEW.replace(/^mail = system "Mail"$/m, 'mail = system "Mail" {\n  box = service "Mailbox" {\n    rule = component "Rules"\n  }\n}');
  await start(editor, text);
  await editor.select('Mail');
  await editor.page.keyboard.press('Control+c');
  await expect(editor.toast).toContainText(/copied/i);
  await editor.enter('Logistics');
  await editor.page.keyboard.press('Control+v');
  await expect.poll(async () => (await systems(editor)).logistics).toBe('stock,ship,mail2');
  expect(await editor.text()).toMatch(/^mail2 = system "Mail" \{\n {2}box = service "Mailbox" \{\n {4}rule = component/m);
});

for (const [language, move, overview] of [['en', 'Move to…', 'Overview'], ['pt', 'Mover para…', 'Visão geral']])
  test(`with the keyboard alone, a system leaves its domain by ${move}, which has ${overview} first, and one undo brings it back`, B, async ({ editor }) => {
    await start(editor, LAST);
    await editor.page.evaluate(l => document.querySelector(`[data-language=${l}]`).click(), language);
    const list = editor.page.locator('#search-list');
    const undone = async () => {
      await editor.page.keyboard.press('Control+z');
      await editor.waitDrawing();
      expect(await editor.text()).toBe(LAST);
    };
    const open = async title => {
      await editor.box(title).focus();
      await editor.box(title).press('Shift+F10');
      await option(editor, move).press('Enter');
      await expect(list.getByRole('option').first()).toBeVisible();
    };
    await open('Mobile App');
    await expect(list.getByRole('option', { name: new RegExp('^' + overview) })).toHaveCount(0);
    await editor.page.keyboard.press('Escape');
    await editor.page.evaluate(() => Arc23.editor.goTo('payments'));
    await editor.waitDrawing();
    await open('Cards');
    await expect(list.getByRole('option').first()).toHaveText(overview + 'Aurora Bank');
    await editor.page.keyboard.press('Enter');
    await expect.poll(async () => (await systems(editor)).payments).toBe('bank,ledger');
    await undone();
    // the last one: its domain goes
    await editor.page.evaluate(() => Arc23.editor.goTo('front'));
    await editor.waitDrawing();
    await open('Mail');
    await editor.page.keyboard.press('Enter');
    await expect.poll(async () => 'front' in (await systems(editor))).toBe(false);
    await editor.waitDrawing();
    await expect(editor.box('Mail')).toBeFocused();
    await expect.poll(() => editor.page.evaluate(() => Arc23.editor.state.level)).toBe('');
    await undone();
  });

test('a system that is alone in the drawing, in a domain, has Move to for leaving it', async ({ editor }) => {
  const text = 'mail = system "Mail"\nfront = domain "Front" {\n  systems: mail\n}\n';
  await start(editor, text);
  await editor.enter('Front');
  await editor.box('Mail').focus();
  await editor.box('Mail').press('Shift+F10');
  await option(editor, 'Move to…').press('Enter');
  await editor.page.keyboard.press('Enter');
  await expect.poll(() => systems(editor)).toEqual({});
  await back(editor, text);
});

test('Automatic and Clear positions in an open domain leave no position of its systems, in its block or outside', async ({ editor }) => {
  const text = NEW.replace('  systems: bank, cards, ledger\n', '  systems: bank, cards, ledger\n  ledger below cards\n') + 'ledger left-of cards\n';
  const none = async () => {
    await editor.waitDrawing();
    expect(await editor.text()).not.toMatch(/ledger (below|left-of)/);
    await back(editor, text);
  };
  await start(editor, text);
  await editor.enter('Payments');
  await editor.select('Ledger');
  await editor.panel.locator('#box-side').selectOption('');
  await none();
  await editor.button('Clear positions').click();
  await none();
});
