// The domains in the editor: dragging into an outline, out of it and to another one, with one undo each, and what the other
// actions leave in the line of a domain
import { test, expect, model } from '../../helpers.js';

const BANK = model('domains');

// the outline of a domain on the screen
const outline = (editor, name) => editor.drawing.locator(`.domain[data-domain="${name}"] rect`).boundingBox();
// the lines of the domains, by name
const domains = async editor =>
  Object.fromEntries((await editor.lines(/^domain "/)).map(l => l.match(/^domain "([^"]*)": ([^/]*)/).slice(1).map(s => s.trim())));
const start = async (editor, text = BANK, options) => {
  await editor.open(text, options);
  await editor.hideCode();
};
// what is mixed on the screen: a box on the wrong side of an outline, or two outlines that meet
async function mixed(editor) {
  await editor.waitDrawing();
  return editor.drawing.evaluate(drawing => {
    const rect = e => e.getBoundingClientRect(),
      meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom,
      within = (a, b) => a.left > b.left && a.top > b.top && a.right < b.right && a.bottom < b.bottom,
      wrong = [],
      lines = document.querySelector('#source').value.matchAll(/^domain "([^"]*)": ([\w, ]*)/gm),
      all = [...lines].map(([, name, ids]) => ({ name, ids: ids.trim().split(/,\s*/), area: rect(drawing.querySelector(`.domain[data-domain="${name}"] rect`)) }));
    if (all.length !== drawing.querySelectorAll('.domain').length) wrong.push('another number of outlines');
    all.forEach((d, i) => {
      for (const q of all.slice(0, i)) if (meet(d.area, q.area)) wrong.push(`${d.name} over ${q.name}`);
      for (const n of drawing.querySelectorAll('.n')) {
        const box = rect(n.querySelector('.hit') ?? n);
        if (d.ids.includes(n.dataset.id) ? !within(box, d.area) : meet(box, d.area)) wrong.push(`${n.dataset.id} and ${d.name}`);
      }
    });
    return wrong;
  });
}
// drops the box with its middle on the middle of a rectangle, or beside it
async function dropOn(editor, title, area, before, [dx, dy] = [0, 0]) {
  const b = await editor.box(title).boundingBox();
  // the mouse takes the box by a point above its middle
  return editor.drag(editor.box(title), area.x + area.width / 2 + dx, area.y + area.height / 2 - b.height * 0.2 + dy, before);
}
const orange = editor => editor.drawing.locator('#overlay rect[stroke="#e8590c"]');

test('a drawing with two domains opens, arranges, exports and undoes without mixing the boxes', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  expect(await mixed(editor)).toEqual([]);
  // nobody enters an outline: it is not a level
  const area = await outline(editor, 'Payments');
  await editor.page.mouse.dblclick(area.x + 8, area.y + area.height / 2);
  expect(await editor.level()).toBe('Overview');
  await editor.button('Auto-arrange').click();
  await expect(editor.toast).toContainText('Elements arranged');
  expect(await mixed(editor)).toEqual([]);
  expect(await domains(editor)).toEqual({ Payments: 'bank, cards, ledger', Logistics: 'stock, ship' });
  expect(await editor.text()).toContain('domain "Payments": bank, cards, ledger   // who moves the money');
  await editor.menu('Export', /draw\.io/);
  await expect.poll(async () => (await editor.copied()).match(/id="domain-\d"/g)?.length).toBe(2);
  await editor.undo();
  await editor.waitDrawing();
  expect(await editor.text()).toBe(BANK);
  expect(await mixed(editor)).toEqual([]);
});

test('a box dragged into an outline joins it, to another one changes, and out of it leaves, with one undo each', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  const steps = [BANK];
  const step = async (wanted, drop) => {
    await drop();
    expect(await mixed(editor)).toEqual([]);
    expect(await domains(editor)).toEqual(wanted);
    steps.push(await editor.text());
  };
  await step({ Payments: 'bank, cards, ledger', Logistics: 'stock, ship, mail' }, async () => {
    await dropOn(editor, 'Mail', await outline(editor, 'Logistics'), async () => {
      await expect(editor.toast).toHaveText(/^Drop: .*, in the domain “Logistics”$/);
      await expect(orange(editor)).toHaveCount(1);
    });
    await expect(editor.toast).toContainText('in the domain “Logistics”');
  });
  await step({ Payments: 'bank, cards, ledger, mail', Logistics: 'stock, ship' }, async () =>
    dropOn(editor, 'Mail', await outline(editor, 'Payments'), () => expect(editor.toast).toHaveText(/in the domain “Payments”$/)),
  );
  await step({ Payments: 'bank, cards, ledger', Logistics: 'stock, ship' }, async () => {
    // above the outline, in the empty corner of the frame
    const f = await editor.frame(),
      { height } = await editor.box('Mail').boundingBox();
    await editor.drag(editor.box('Mail'), f.x + f.width / 2, f.y - height * 0.7, () => expect(editor.toast).toHaveText(/^Drop: .*, out of the domain “Payments”$/));
  });
  // nothing but the positions, the direction and the lines of the domains changes
  const content = t => t.split('\n').filter(l => l.trim() && !/^(direction|domain|\w+ (below|above|right-of|left-of)) /.test(l));
  expect(content(steps.at(-1))).toEqual(content(BANK));
  for (const text of steps.slice(0, -1).reverse()) {
    await editor.undo();
    await editor.waitDrawing();
    expect(await editor.text()).toBe(text);
    expect(await mixed(editor)).toEqual([]);
  }
  for (const text of steps.slice(1)) {
    await editor.button('Redo').click();
    await editor.waitDrawing();
    expect(await editor.text()).toBe(text);
  }
});

test('a box moved inside its own outline stays in the domain, and one dropped back changes nothing', async ({ editor }) => {
  await start(editor);
  const before = await outline(editor, 'Payments'),
    b = await editor.box('Core Bank').boundingBox();
  await editor.drag(editor.box('Core Bank'), b.x + b.width / 2 + 6, b.y + b.height * 0.3 + 6);
  await editor.waitDrawing();
  expect(await editor.text()).toBe(BANK);
  // to the other side of the outline, with half of the box out of it
  await editor.drag(editor.box('Core Bank'), before.x + before.width + 4, before.y + before.height / 2);
  expect(await mixed(editor)).toEqual([]);
  expect(await domains(editor)).toEqual({ Payments: 'bank, cards, ledger', Logistics: 'stock, ship' });
  expect(await editor.text()).not.toBe(BANK);
  await editor.undo();
  await editor.waitDrawing();
  expect(await editor.text()).toBe(BANK);
});

test('the last box out takes the line of the domain with it, and a person never joins one', async ({ editor }) => {
  await start(editor, BANK.replace('stock, ship', 'ship'));
  const f = await editor.frame();
  await editor.drag(editor.box('Shipping'), f.x + f.width - 30, f.y + 60);
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual({ Payments: 'bank, cards, ledger' });
  await editor.undo();
  await editor.waitDrawing();
  await dropOn(editor, 'Operator', await outline(editor, 'Payments'));
  expect(await mixed(editor)).toEqual([]);
  expect(await domains(editor)).toEqual({ Payments: 'bank, cards, ledger', Logistics: 'ship' });
});

test('with Ctrl out of the frame, a system leaves the company and the domain in one undo', async ({ editor }) => {
  await start(editor);
  const f = await editor.frame();
  await editor.page.keyboard.down('Control');
  await editor.drag(editor.box('Ledger'), f.x + f.width + 90, f.y + f.height / 2);
  await editor.page.keyboard.up('Control');
  await editor.waitDrawing();
  expect(await editor.lines(/^ledger =/)).toEqual(['ledger = external "Ledger"']);
  expect(await domains(editor)).toEqual({ Payments: 'bank, cards', Logistics: 'stock, ship' });
  await editor.undo();
  await editor.waitDrawing();
  expect(await editor.text()).toBe(BANK);
});

test('with the keyboard and the panel, the line follows a box deleted, duplicated or of another type, in one undo', { tag: '@browsers' }, async ({
  editor,
}) => {
  await start(editor);
  const back = async () => {
    await editor.undo();
    await editor.waitDrawing();
    expect(await editor.text()).toBe(BANK);
  };
  await editor.box('Cards').press('Control+Enter');
  await editor.box('Cards').press('Delete');
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual({ Payments: 'bank, ledger', Logistics: 'stock, ship' });
  await back();
  await editor.box('Shipping').press('Control+Enter');
  await editor.box('Shipping').press('Shift+F10');
  await editor.page.getByRole('menuitem', { name: 'Duplicate' }).press('Enter');
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual({ Payments: 'bank, cards, ledger', Logistics: 'stock, ship, ship2' });
  expect(await mixed(editor)).toEqual([]);
  await back();
  await editor.select('Stock');
  await editor.panel.locator('#box-kind').selectOption('external');
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual({ Payments: 'bank, cards, ledger', Logistics: 'ship' });
  await back();
});

test('the list of the code offers the word and the boxes that fit in a domain', async ({ editor }) => {
  await editor.open(BANK);
  const inserts = () => editor.page.getByRole('listbox', { name: 'Suggestions' }).locator('b').allTextContents();
  const ask = async text => {
    await editor.write(BANK + text);
    await editor.code.evaluate(s => s.setSelectionRange(s.value.length, s.value.length));
    await editor.page.keyboard.press('Control+Space');
  };
  await ask('dom');
  expect((await inserts())[0]).toBe('domain');
  await ask('domain "Other": ');
  expect(await inserts()).toEqual(['app', 'mail']);
  await ask('domain "Other": app, ');
  expect(await inserts()).toEqual(['mail']);
});

test('on a narrow screen and in Portuguese, a mistake in the line is said, and the drawing keeps its domains', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.open(BANK);
  await editor.page.evaluate(() => document.querySelector('[data-language=pt]').click());
  await editor.code.fill(BANK + 'domain "Pessoas": client\n');
  await expect(editor.status).toContainText('"client" é uma pessoa ou um sistema externo, e eles ficam fora dos domínios');
  await editor.code.fill(BANK);
  await expect(editor.status).not.toContainText('client');
  expect(await mixed(editor)).toEqual([]);
});

test('after auto-arrange, each drop goes where the help says and has its own undo', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await editor.button('Auto-arrange').click();
  await editor.waitDrawing();
  const arranged = await editor.text(),
    help = editor.toast.locator('visible=true');
  for (const [title, dx, dy] of [['Mobile App', 300, 0], ['Mobile App', -200, -200], ['Core Bank', 200, 200], ['Cards', 0, 240], ['Cards', -150, 150]]) {
    const at = `${title} by ${dx}, ${dy}`,
      b = await editor.box(title).boundingBox();
    let said = '';
    const scale = await editor.drawing.evaluate(d => d.getScreenCTM().a);
    await editor.drag(editor.box(title), b.x + b.width / 2 + dx * scale, b.y + b.height * 0.3 + dy * scale, async () => (said = await help.innerText()));
    await editor.waitDrawing();
    const text = await editor.text();
    if (/leaves the element where it was/.test(said)) {
      expect(text, at).toBe(arranged);
      continue;
    }
    expect(said, at).toContain('Drop: ');
    expect(text, at).not.toBe(arranged);
    expect(await mixed(editor), at).toEqual([]);
    await editor.undo();
    await editor.waitDrawing();
    expect(await editor.text(), at).toBe(arranged);
  }
});

test('the help says that people stay out of the domains, and the panel keeps the position that the outlines do not allow', async ({ editor }) => {
  await start(editor);
  await dropOn(editor, 'Operator', await outline(editor, 'Payments'), async () => {
    await expect(editor.toast).toContainText('People stay outside the domains');
  });
  await editor.write(BANK);
  await editor.hideCode();
  await editor.select('Stock');
  await editor.panel.locator('#box-side').selectOption('right');
  await editor.panel.locator('#box-reference').selectOption('bank');
  await expect(editor.toast).toContainText('“Stock” cannot be right of “Core Bank”');
  expect(await editor.text()).toBe(BANK);
  // the message goes away with a position that is accepted
  await editor.panel.locator('#box-side').selectOption('below');
  await editor.panel.locator('#box-reference').selectOption('ship');
  await expect(editor.toast).toBeHidden();
  expect(await editor.text()).not.toBe(BANK);
});
