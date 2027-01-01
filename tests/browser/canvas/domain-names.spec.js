// Creating, naming, renaming, selecting and deleting a domain on the screen, each with one undo
import { test, expect, model, STYLES } from '../../helpers.js';

const BANK = model('domains'),
  // the same drawing, with no domain
  PLAIN = BANK.replace(/^domain .*\n/gm, '');

const B = { tag: '@browsers' };
const field = editor => editor.page.getByRole('textbox', { name: /^(Name of the domain|Nome do domínio)$/ });
const problem = editor => editor.page.locator('#domain-problem');
const domain = (editor, name) => editor.drawing.locator(`.domain[data-domain="${name}"]`);
const marks = editor => editor.drawing.locator('.mark-selected');
const domains = editor => editor.lines(/^domain /);
const option = (editor, name = 'Create domain') => editor.page.locator('#context').getByRole('menuitem', { name });
const start = async (editor, text = PLAIN, options) => {
  await editor.open(text, options);
  await editor.hideCode();
};
const choose = async (editor, ...titles) => {
  await editor.useSelect();
  for (const [i, title] of titles.entries()) await editor.box(title).click({ ...(await editor.point(title)), modifiers: i ? ['Shift'] : [] });
};
// opens the menu on the last box of the selection
const ask = async (editor, ...titles) => {
  await choose(editor, ...titles);
  await editor.painted();
  await editor.box(titles.at(-1)).click({ ...(await editor.point(titles.at(-1))), button: 'right' });
};
const create = async (editor, ...titles) => {
  await ask(editor, ...titles);
  await option(editor).click();
  await expect(field(editor)).toBeFocused();
};
const type = (editor, text) => editor.page.keyboard.type(text);
const press = (editor, key) => editor.page.keyboard.press(key);
// middle of the name on the screen, measured by the page (in WebKit, boundingBox is wrong for a text of SVG), and a point of the line at the left of the outline
const nameAt = async (editor, name) => {
  return domain(editor, name)
    .locator('text')
    .first()
    .evaluate(text => {
      const b = text.getBoundingClientRect();
      return [b.x + b.width / 2, b.y + b.height / 2];
    });
};
const lineAt = async (editor, name) => {
  const b = await domain(editor, name).locator('rect').boundingBox();
  return [b.x + 1, b.y + b.height * 0.3];
};
const undone = async (editor, text) => {
  await editor.undo();
  await editor.waitDrawing();
  expect(await editor.text()).toBe(text);
};
const long = Array.from({ length: 60 }, (_, i) => `// line ${i}\n`).join('');
const canUndo = editor => editor.button('Undo').isEnabled();

test('one system makes a domain, named in its place, in one undo', B, async ({ editor }) => {
  await start(editor);
  await create(editor, 'Core Bank');
  await expect(field(editor)).toHaveValue('New domain');
  // the line is in the code already, and all the name is selected to write over
  expect(await domains(editor)).toEqual(['domain "New domain": bank']);
  const f = await field(editor).boundingBox(),
    [x, y] = await nameAt(editor, 'New domain');
  expect(x > f.x && x < f.x + f.width && y > f.y && y < f.y + f.height).toBe(true);
  await type(editor, 'Money');
  await press(editor, 'Enter');
  await expect(field(editor)).toBeHidden();
  expect(await domains(editor)).toEqual(['domain "Money": bank']);
  await expect(editor.toast).toHaveText('Domain “Money” created. Ctrl+Z undoes it.');
  await expect(domain(editor, 'Money')).toBeFocused();
  await undone(editor, PLAIN);
  expect(await editor.button('Redo').isEnabled()).toBe(true);
  await editor.button('Redo').click();
  expect(await domains(editor)).toEqual(['domain "Money": bank']);
});

test('several distant systems, with a person and an external one that stay out and are named', B, async ({ editor }) => {
  await start(editor);
  await create(editor, 'Client', 'Mail', 'Card Issuer', 'Cards');
  await press(editor, 'Enter');
  expect(await domains(editor)).toEqual(['domain "New domain": mail, cards']);
  await expect(editor.toast).toContainText('“Client” and “Card Issuer” stayed out: a domain takes no people or external systems.');
  // the whole outline shows on the screen
  const c = await editor.drawing.boundingBox(),
    b = await domain(editor, 'New domain').locator('rect').boundingBox();
  expect(b.x >= c.x && b.y >= c.y && b.x + b.width <= c.x + c.width && b.y + b.height <= c.y + c.height).toBe(true);
  await undone(editor, PLAIN);
});

test('a system leaves its old domain, and one that gets empty goes away, and both are said', async ({ editor }) => {
  await start(editor, BANK);
  await create(editor, 'Cards', 'Stock', 'Shipping');
  await type(editor, 'Goods');
  await press(editor, 'Enter');
  expect(await domains(editor)).toEqual(['domain "Payments": bank, ledger   // who moves the money', 'domain "Goods": cards, stock, ship']);
  await expect(editor.toast).toContainText('“Cards” left the domain “Payments”. “Stock” and “Shipping” left the domain “Logistics”. The domain “Logistics” had no other element, and is gone.');
  await undone(editor, BANK);
});

test('an empty name, a repeated one and one with quotes keep the field open and say why', B, async ({ editor }) => {
  await start(editor, BANK);
  await create(editor, 'Mail');
  for (const [name, why] of [
    ['   ', 'Write a name.'],
    ['Payments', 'Another domain already has this name.'],
    [' Payments ', 'Another domain already has this name.'],
    ['The "good" one', 'The name cannot have quotation marks (").'],
  ]) {
    await field(editor).fill(name);
    await expect(problem(editor)).toBeHidden();
    await press(editor, 'Enter');
    await expect(problem(editor)).toHaveText(why);
    await expect(field(editor)).toBeFocused();
    // a press on a box or on a button does not leave it half done
    await editor.box('Mobile App').click(await editor.point('Mobile App'));
    await editor.button('Connect').click();
    await expect(problem(editor)).toHaveText(why);
    await expect(field(editor)).toBeFocused();
    await expect(editor.button('Connect')).toHaveAttribute('aria-pressed', 'false');
  }
  await field(editor).fill('The good one');
  await press(editor, 'Enter');
  expect((await domains(editor)).at(-1)).toBe('domain "The good one": mail');
  await undone(editor, BANK);
});

test('the name to start with is a free one, in the language of the screen', async ({ editor }) => {
  await start(editor);
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await press(editor, 'Escape');
  await press(editor, 'Escape');
  for (const [title, name] of [['Mail', 'Novo domínio'], ['Cards', 'Novo domínio 2']]) {
    await editor.box(title).click({ ...(await editor.point(title)), button: 'right' });
    await option(editor, 'Criar domínio').click();
    await expect(field(editor)).toHaveValue(name);
    await press(editor, 'Enter');
    await expect(editor.toast).toContainText(`Domínio “${name}” criado.`);
  }
  await press(editor, 'Delete');
  await expect(editor.toast).toContainText('Domínio excluído. Os elementos continuam no desenho.');
});

test('Esc gives up and leaves nothing in the code nor in the history, and what was selected and the redo stay', B, async ({ editor }) => {
  await start(editor);
  await editor.select('Mail');
  await press(editor, 'Delete');
  await editor.undo();
  await editor.waitDrawing();
  const before = [await editor.text(), await canUndo(editor), await editor.button('Redo').isEnabled()],
    view = await editor.drawing.getAttribute('viewBox');
  await create(editor, 'Cards', 'Ledger');
  await type(editor, 'Nothing');
  await press(editor, 'Escape');
  await expect(field(editor)).toBeHidden();
  await editor.waitDrawing();
  expect([await editor.text(), await canUndo(editor), await editor.button('Redo').isEnabled()]).toEqual(before);
  await expect(editor.drawing.locator('.domain')).toHaveCount(0);
  await expect(marks(editor)).toHaveCount(2);
  await expect(editor.box('Ledger')).toBeFocused();
  await press(editor, 'Escape');
  await expect(marks(editor)).toHaveCount(0);
  expect(await editor.drawing.getAttribute('viewBox')).toBe(view);
});

test('a click outside accepts the name and does nothing else on the drawing, and a button does its part', B, async ({ editor }) => {
  await start(editor);
  await create(editor, 'Mail');
  await type(editor, 'Post');
  // one press and no more: Playwright would press again when the drawing is made again under the pointer
  const app = await editor.box('Mobile App').boundingBox();
  await editor.page.mouse.click(app.x + app.width * 0.2, app.y + app.height * 0.55);
  await expect(field(editor)).toBeHidden();
  expect(await domains(editor)).toEqual(['domain "Post": mail']);
  await expect(editor.panel).toBeHidden();
  await undone(editor, PLAIN);
  // Undo with the name half written: the domain is accepted and then undone
  await editor.select('Mail');
  await press(editor, 'Delete');
  const text = await editor.text();
  await create(editor, 'Cards');
  await type(editor, 'Plastic');
  await editor.undo();
  await expect(field(editor)).toBeHidden();
  expect(await editor.text()).toBe(text);
  await editor.button('Redo').click();
  expect(await domains(editor)).toEqual(['domain "Plastic": cards']);
});

test('with the name half written, Ctrl+S saves the domain with that name', async ({ editor }) => {
  await start(editor);
  await create(editor, 'Mail');
  await type(editor, 'Post');
  const download = editor.page.waitForEvent('download');
  await press(editor, 'Control+s');
  await download;
  expect(await domains(editor)).toEqual(['domain "Post": mail']);
});

test('a click on the name or on the line selects the domain, and Delete takes only it, in one undo', B, async ({ editor }) => {
  await start(editor, BANK);
  const connections = await editor.lines(/->/),
    boxes = await editor.lines(/=/);
  for (const at of [nameAt, lineAt]) {
    await editor.select('Mail');
    await editor.painted();
    await editor.page.mouse.click(...(await at(editor, 'Logistics')));
    await expect(marks(editor)).toHaveCount(1);
    // no properties, and its line is lit in the code
    await expect(editor.panel).toBeHidden();
    await expect(editor.page.locator('#highlight .current')).toHaveText('domain "Logistics": stock, ship');
    const o = await domain(editor, 'Logistics').locator('rect').boundingBox(),
      m = await marks(editor).boundingBox();
    expect(m.x < o.x && m.y < o.y && m.x + m.width > o.x + o.width && m.y + m.height > o.y + o.height).toBe(true);
    await press(editor, 'Escape');
    await expect(marks(editor)).toHaveCount(0);
    // long enough not to be a double click
    await editor.waitDrawing();
    await editor.page.mouse.click(...(await at(editor, 'Logistics')));
    await press(editor, 'Delete');
    await expect(editor.toast).toContainText('Domain deleted. Its elements stay in the drawing.');
    await editor.waitDrawing();
    expect(await domains(editor)).toEqual(['domain "Payments": bank, cards, ledger   // who moves the money']);
    expect(await editor.lines(/->/)).toEqual(connections);
    expect(await editor.lines(/=/)).toEqual(boxes);
    await expect(editor.box('Stock')).toBeVisible();
    await undone(editor, BANK);
    await expect(domain(editor, 'Logistics')).toHaveCount(1);
  }
});

test('the empty room of an outline selects nothing of the domain, and a drag from there, from the line or from the name selects boxes', B, async ({
  editor,
}) => {
  await start(editor, BANK);
  const o = await domain(editor, 'Payments').locator('rect').boundingBox(),
    first = await editor.box('Core Bank').boundingBox(),
    // between the outline and its box, and out of the arrow that comes there
    inside = [(o.x + 8 + first.x) / 2, first.y + first.height * 0.2];
  await editor.page.mouse.click(...inside);
  await expect(editor.panel).toBeHidden();
  await expect(marks(editor)).toHaveCount(0);
  const [x, y] = await nameAt(editor, 'Payments');
  for (const from of [inside, await lineAt(editor, 'Payments'), [x - 15, y]]) {
    await editor.page.mouse.move(...from);
    await editor.page.mouse.down();
    await editor.page.mouse.move(o.x + o.width + 3, o.y + o.height + 3, { steps: 6 });
    await editor.page.mouse.up();
    await expect(editor.panel).toBeVisible();
    await expect(editor.panel).toContainText('Ledger');
    expect(await editor.text()).toBe(BANK);
    await press(editor, 'Escape');
  }
  // after a drag from the line, Delete is for the boxes
  await editor.page.mouse.move(...(await lineAt(editor, 'Payments')));
  await editor.page.mouse.down();
  await editor.page.mouse.move(o.x + o.width + 3, o.y + o.height + 3, { steps: 6 });
  await editor.page.mouse.up();
  await press(editor, 'Delete');
  await expect(editor.toast).toContainText('elements deleted');
});

test('two clicks on the name rename the domain, in one undo, and Esc leaves it as it was', B, async ({ editor }) => {
  await start(editor, BANK);
  const twice = async () => {
    await editor.painted();
    await editor.page.mouse.dblclick(...(await nameAt(editor, 'Payments')));
    await expect(field(editor)).toBeFocused();
    await expect(field(editor)).toHaveValue('Payments');
  };
  await twice();
  await type(editor, 'Money');
  await press(editor, 'Escape');
  expect(await editor.text()).toBe(BANK);
  expect(await canUndo(editor)).toBe(true);
  await twice();
  await field(editor).fill('Logistics');
  await press(editor, 'Enter');
  await expect(problem(editor)).toHaveText('Another domain already has this name.');
  await field(editor).fill('Money');
  await press(editor, 'Enter');
  expect(await editor.text()).toBe(BANK.replace('"Payments"', '"Money"'));
  await undone(editor, BANK);
  // the same name is no change, and no step
  await twice();
  await press(editor, 'Enter');
  expect(await editor.button('Redo').isEnabled()).toBe(true);
  const spaced = BANK.replace('"Payments"', '"All  Payments"');
  await editor.write(spaced);
  await editor.hideCode();
  await domain(editor, 'All  Payments').press('Enter');
  await press(editor, 'Enter');
  await expect(field(editor)).toBeHidden();
  expect(await editor.text()).toBe(spaced);
});

test('only with the keyboard: create, rename and delete, with the ring and the focus where the person goes on', B, async ({ editor, browserName }) => {
  await start(editor);
  await editor.box('Mail').focus();
  for (const key of browserName === 'chromium' ? ['ContextMenu', 'Shift+F10'] : ['Shift+F10']) {
    await editor.box('Mail').press(key);
    await expect(option(editor)).toBeVisible();
    await press(editor, 'Escape');
  }
  await editor.box('Mail').press('Shift+F10');
  await press(editor, 'End');
  await press(editor, 'ArrowUp');
  await expect(option(editor)).toBeFocused();
  await press(editor, 'Enter');
  await type(editor, 'Post');
  await press(editor, 'Tab');
  await expect(domain(editor, 'Post')).toBeFocused();
  await expect(domain(editor, 'Post')).toHaveAccessibleName('Domain Post');
  await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);
  // away and back, with Tab
  await press(editor, 'Tab');
  await expect(domain(editor, 'Post')).not.toBeFocused();
  await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);
  await press(editor, 'Shift+Tab');
  await expect(domain(editor, 'Post')).toBeFocused();
  await press(editor, 'Enter');
  await expect(field(editor)).toHaveValue('Post');
  await type(editor, 'Letters');
  await press(editor, 'Enter');
  expect(await domains(editor)).toEqual(['domain "Letters": mail']);
  await expect(domain(editor, 'Letters')).toBeFocused();
  await press(editor, 'Delete');
  expect(await domains(editor)).toEqual([]);
  await expect(editor.box('Mail')).toBeFocused();
  await press(editor, 'Control+z');
  expect(await domains(editor)).toEqual(['domain "Letters": mail']);
  await press(editor, 'Control+z');
  expect(await domains(editor)).toEqual(['domain "Post": mail']);
  await press(editor, 'Control+z');
  expect(await editor.text()).toBe(PLAIN);
});

test('the option is off inside a system, with an error in the code and with no system', async ({ editor }) => {
  await start(editor);
  await ask(editor, 'Card Issuer', 'Client');
  await expect(option(editor)).toBeDisabled();
  await press(editor, 'Escape');
  await editor.enter('Core Bank');
  await editor.box('Accounts API').click({ ...(await editor.point('Accounts API')), button: 'right' });
  await expect(option(editor)).toBeDisabled();
  await press(editor, 'Escape');
  await editor.write(PLAIN);
  await editor.page.getByRole('navigation', { name: 'Levels' }).locator('.level-step').first().click();
  await editor.code.fill(PLAIN + 'domain "Broken"\n');
  await editor.waitDrawing();
  await editor.box('Mail').click({ ...(await editor.point('Mail')), button: 'right' });
  await expect(option(editor)).toBeDisabled();
});

test('with an error in the code, Delete and a rename change nothing and say why', async ({ editor }) => {
  await editor.open(BANK);
  const wrong = BANK + 'domain "Broken"\n';
  await editor.code.fill(wrong);
  await editor.waitDrawing();
  for (const key of ['Delete', 'Enter']) {
    await domain(editor, 'Payments').focus();
    await press(editor, 'Tab');
    await press(editor, 'Shift+Tab');
    await press(editor, key);
    await expect(editor.toast).toContainText('Fix line');
    await expect(field(editor)).toBeHidden();
    expect(await editor.text()).toBe(wrong);
  }
});

for (const style of [...STYLES, 'c4-classic'])
  for (const theme of ['light', 'dark'])
    test(`in ${style}, ${theme}: the field is over the name, and select, zoom to it, rename and delete work`, async ({ editor }) => {
      await start(editor, BANK, { style });
      if (theme === 'dark') await editor.page.locator('#theme').click();
      await create(editor, 'Mail', 'Mobile App');
      const f = await field(editor).boundingBox(),
        [x, y] = await nameAt(editor, 'New domain');
      expect(x > f.x && x < f.x + f.width && y > f.y && y < f.y + f.height).toBe(true);
      await type(editor, 'Edge');
      await press(editor, 'Enter');
      await editor.page.mouse.dblclick(...(await nameAt(editor, 'Edge')));
      await type(editor, 'Front');
      await press(editor, 'Enter');
      await press(editor, 'Shift+2');
      await expect(editor.toast).not.toContainText('Select');
      await editor.painted();
      await editor.page.mouse.click(...(await lineAt(editor, 'Front')));
      await expect(marks(editor)).toHaveCount(1);
      await press(editor, 'Delete');
      expect(await domains(editor)).toEqual((await editor.lines(/^domain /)).filter(l => !l.includes('Front')));
      for (let i = 0; i < 3; i++) await editor.undo();
      await editor.waitDrawing();
      expect(await editor.text()).toBe(BANK);
    });

test('with the code beside the drawing, it goes to the line of the new domain, and the field is over the name', async ({ editor }) => {
  await editor.open(long + PLAIN + long);
  await create(editor, 'Mail');
  const line = editor.page.locator('#highlight > div', { hasText: 'domain "New domain"' });
  const shows = async () => {
    const [l, c] = [await line.boundingBox(), await editor.code.boundingBox()];
    return l.y >= c.y && l.y + l.height <= c.y + c.height;
  };
  expect(await shows()).toBe(true);
  await press(editor, 'Enter');
  expect(await shows()).toBe(true);
});

test('a change of language with a domain selected opens no properties, and its name for who listens changes', async ({ editor }) => {
  await start(editor, BANK);
  await editor.page.mouse.click(...(await nameAt(editor, 'Payments')));
  await editor.page.evaluate(() => document.querySelector('[data-language=pt]').click());
  await expect(editor.page.locator('#panel')).toBeHidden();
  await expect(marks(editor)).toHaveCount(1);
  await expect(domain(editor, 'Payments')).toHaveAccessibleName('Domínio Payments');
});

test('after a new drawing the focus stays on the name, and the field on it follows the zoom', async ({ editor }) => {
  await start(editor, BANK);
  await domain(editor, 'Payments').press('Enter');
  const over = async () => {
    await editor.painted();
    const f = await field(editor).boundingBox(),
      [x, y] = await nameAt(editor, 'Payments');
    return x > f.x && x < f.x + f.width && y > f.y && y < f.y + f.height;
  };
  expect(await over()).toBe(true);
  const c = await editor.box('Core Bank').boundingBox();
  await editor.page.mouse.move(c.x, c.y);
  await editor.page.mouse.wheel(0, -60);
  expect(await over()).toBe(true);
  await editor.page.setViewportSize({ width: 1000, height: 700 });
  expect(await over()).toBe(true);
  await expect(field(editor)).toBeFocused();
  await press(editor, 'Escape');
  await editor.page.setViewportSize({ width: 1200, height: 700 });
  await editor.waitDrawing();
  await expect(domain(editor, 'Payments')).toBeFocused();
});

// ---------- what takes the outline away with the field open

const REPEATED = 'Another domain already has this name.';
// the mouse goes on: a press selects a box, and a button does its part
const mouseWorks = async editor => {
  await editor.useSelect();
  const title = (await editor.titles())[0];
  await editor.box(title).click(await editor.point(title));
  await expect(marks(editor)).toHaveCount(1);
  // the panel of the box has another button with this name
  const connect = editor.page.locator('[data-tool=connect]');
  await connect.click();
  await expect(connect).toHaveAttribute('aria-pressed', 'true');
  await editor.button('Select').click();
};
const WAYS = {
  // Esc inside the box is one more step, so Back is inside again
  Back: { up: editor => press(editor, 'Escape'), go: page => page.goBack() },
  Forward: { up: editor => editor.page.goBack(), go: page => page.goForward() },
  'another address': { up: editor => press(editor, 'Escape'), go: page => page.evaluate(() => void (location.hash = '#n-bank')) },
};
for (const [way, { up, go }] of Object.entries(WAYS))
  for (const [what, name, why] of [
    ['an empty', '', 'Its name was empty.'],
    ['a repeated', 'Payments', REPEATED],
  ])
    for (const creating of [true, false])
      test(`${way} with ${what} name ends ${creating ? 'creating' : 'renaming'}, says so and goes to the level asked for`, way === 'Back' ? B : {}, async ({ editor }) => {
        await start(editor, BANK);
        await editor.enter('Core Bank');
        await up(editor);
        await expect.poll(() => editor.level()).toBe('Overview');
        await editor.waitDrawing();
        const steps = () => editor.page.evaluate(() => [Arc23.editor.undoStack.length, Arc23.editor.state.undoIndex]),
          before = await steps();
        if (creating) await create(editor, 'Mail');
        else await editor.page.mouse.dblclick(...(await nameAt(editor, 'Logistics')));
        await expect(field(editor)).toBeFocused();
        await field(editor).fill(name);
        await go(editor.page);
        await expect.poll(() => editor.level()).toBe('Overview > Core Bank');
        await editor.waitDrawing();
        await expect(field(editor)).toBeHidden();
        await expect(editor.toast).toHaveText(`${creating ? 'The domain was not created.' : 'The domain “Logistics” was not renamed.'} ${why}`);
        expect(await editor.text()).toBe(BANK);
        expect(await steps()).toEqual(before);
        await expect(editor.box('Accounts API')).toBeVisible();
        await mouseWorks(editor);
      });

test('Back with a valid name accepts it, and goes to the level asked for', async ({ editor }) => {
  await start(editor);
  await editor.enter('Core Bank');
  await press(editor, 'Escape');
  await expect.poll(() => editor.level()).toBe('Overview');
  await editor.waitDrawing();
  await create(editor, 'Mail');
  await type(editor, 'Post');
  await editor.page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview > Core Bank');
  expect(await domains(editor)).toEqual(['domain "Post": mail']);
  await expect(editor.toast).toContainText('Domain “Post” created.');
  await mouseWorks(editor);
});

test('a click with no press, as of a screen reader, finds no field half done', async ({ editor }) => {
  await start(editor, BANK);
  await create(editor, 'Mail');
  await field(editor).fill('');
  const connect = editor.button('Connect');
  await connect.evaluate(b => b.click());
  await expect(problem(editor)).toHaveText('Write a name.');
  await expect(connect).toHaveAttribute('aria-pressed', 'false');
  await field(editor).fill('Post');
  await connect.evaluate(b => b.click());
  await expect(connect).toHaveAttribute('aria-pressed', 'true');
  await expect(field(editor)).toBeHidden();
  expect((await domains(editor)).at(-1)).toBe('domain "Post": mail');
});

test('another drawing, only the code on the screen, and a text changed by other means end the field, and say so', async ({ editor }) => {
  const { page } = editor,
    other = 'title "Other"\na = system "A"\n';
  await start(editor, BANK);
  // another drawing: the one left behind is kept with no half-made domain
  await create(editor, 'Mail');
  await field(editor).fill('');
  await page.evaluate(text => Arc23.editor.newDrawing(text, 'other.arc', () => 'Opened.'), other);
  await expect(editor.box('A')).toBeVisible();
  await expect(field(editor)).toBeHidden();
  expect(await editor.text()).toBe(other);
  expect(await page.evaluate(() => Arc23.editor.readRecent().map(d => d.t))).toEqual([other, BANK]);
  await mouseWorks(editor);

  await editor.load(BANK);
  await create(editor, 'Mail');
  await field(editor).fill('Payments');
  await page.evaluate(() => Arc23.editor.setScreen('code', true));
  await expect(editor.toast).toHaveText(`The domain was not created. ${REPEATED}`);
  expect(await editor.text()).toBe(BANK);
  await page.evaluate(() => Arc23.editor.setScreen('diagram', true));
  await expect(field(editor)).toBeHidden();
  await mouseWorks(editor);

  // the text changes and takes the outline
  await editor.load(BANK);
  await create(editor, 'Mail');
  await field(editor).fill('');
  await page.evaluate(text => {
    Arc23.editor.replaceSource(text);
    Arc23.editor.update();
  }, PLAIN);
  await expect(field(editor)).toBeHidden();
  await expect(editor.toast).toHaveText('The domain was not created. The code changed before its name was accepted.');
  expect(await editor.text()).toBe(PLAIN);
  await mouseWorks(editor);
});

test('Esc after the text changed by other means does not bring the old text back', async ({ editor }) => {
  await start(editor);
  await create(editor, 'Mail');
  const changed = await editor.page.evaluate(() => {
    Arc23.editor.replaceSource(Arc23.editor.source.value + '// more\n');
    Arc23.editor.update();
    return Arc23.editor.source.value;
  });
  await press(editor, 'Escape');
  await expect(field(editor)).toBeHidden();
  await expect(editor.toast).toHaveText('The code changed, so the domain “New domain” stays in it.');
  expect(await editor.text()).toBe(changed);
});

for (const [end, name] of [
  ['Enter', 'Post'],
  ['Escape', ''],
])
  test(`after a refused press, a field ended by ${end} leaves the buttons to the keyboard`, B, async ({ editor }) => {
    await start(editor, BANK);
    await create(editor, 'Mail');
    await field(editor).fill('');
    await editor.button('Connect').click();
    await expect(problem(editor)).toHaveText('Write a name.');
    await field(editor).fill(name);
    await press(editor, end);
    await expect(field(editor)).toBeHidden();
    const theme = editor.page.locator('#theme'),
      now = () => editor.page.evaluate(() => document.documentElement.dataset.theme),
      before = await now();
    await theme.focus();
    await press(editor, 'Enter');
    await expect.poll(now).not.toBe(before);
  });

test('a change of language with the field open accepts the name, and a refused one keeps the language', async ({ editor }) => {
  await start(editor, BANK);
  await create(editor, 'Mail');
  await field(editor).fill('');
  const change = () => editor.page.evaluate(() => document.querySelector('#languages [data-language="pt"]').click());
  await change();
  await expect(field(editor)).toBeVisible();
  await expect(problem(editor)).toHaveText('Write a name.');
  await field(editor).fill('Post');
  await change();
  await expect(field(editor)).toBeHidden();
  await expect(editor.toast).toHaveText(/^Domínio “Post” criado\./);
  expect(await domains(editor)).toContain('domain "Post": mail');
});

test('a style and a theme leave the field open, over the outline', async ({ editor }) => {
  await start(editor, BANK);
  await create(editor, 'Mail');
  await field(editor).fill('Payments');
  for (const change of [
    ...STYLES.map(style => `state.style = '${style}'; Arc23.editor.build()`),
    `state.theme = 'dark'; Arc23.editor.build()`,
  ]) {
    await editor.page.evaluate(code => new Function('state', code)(Arc23.editor.state), change);
    await expect(field(editor)).toBeVisible();
    await expect(field(editor)).toHaveValue('Payments');
  }
  await press(editor, 'Escape');
  expect(await editor.text()).toBe(BANK);
});

test('a new domain does not take the name of the one it empties, neither to start with', B, async ({ editor }) => {
  const named = BANK.replace('"Logistics"', '"New domain"');
  for (const [text, name, ...titles] of [
    [BANK, 'Logistics', 'Stock', 'Shipping'],
    [BANK, 'Logistics', 'Cards', 'Stock', 'Shipping'],
    [named, 'New domain', 'Stock', 'Shipping'],
  ]) {
    await editor.open(text);
    await editor.hideCode();
    await create(editor, ...titles);
    await expect(field(editor)).toHaveValue(text === named ? 'New domain 2' : 'New domain');
    await field(editor).fill(name);
    await press(editor, 'Enter');
    await expect(problem(editor)).toHaveText(REPEATED);
    await press(editor, 'Escape');
    expect(await editor.text()).toBe(text);
  }
});

for (const [name, kept] of [
  ['Post', 'domain "Post": mail'],
  ['', null],
  ['Payments', null],
])
  test(`a reload with the field open and ${name ? `“${name}”` : 'nothing'} in it ${kept ? 'keeps the domain' : 'leaves no domain half made'}`, B, async ({ editor }) => {
    await start(editor, BANK);
    await create(editor, 'Mail');
    await field(editor).fill(name);
    await editor.page.reload();
    await expect(editor.box('Mail')).toBeVisible();
    await expect(field(editor)).toBeHidden();
    const before = BANK.match(/^domain .*$/gm);
    expect(await domains(editor)).toEqual(kept ? [...before, kept] : before);
    if (!kept) expect(await editor.text()).toBe(BANK);
  });

test('a reload in the middle of a rename keeps the new name', async ({ editor }) => {
  await start(editor, BANK);
  await editor.page.mouse.dblclick(...(await nameAt(editor, 'Logistics')));
  await field(editor).fill('Goods');
  await editor.page.reload();
  await expect(editor.box('Mail')).toBeVisible();
  expect((await domains(editor)).at(-1)).toBe('domain "Goods": stock, ship');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  for (const language of ['en', 'pt'])
    test(`the menu and the field fit and answer to the finger, in ${language}`, async ({ editor }) => {
      const { touchscreen } = editor.page;
      await start(editor);
      if (language === 'pt') await editor.page.evaluate(() => document.querySelector('[data-language=pt]').click());
      const fits = async locator => {
        const b = await locator.boundingBox();
        expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= 390 && b.y + b.height <= 844).toBe(true);
      };
      await editor.box('Mail').focus();
      await editor.box('Mail').press('Shift+F10');
      await fits(editor.page.locator('#context'));
      await option(editor, /^(Create domain|Criar domínio)$/).tap();
      await expect(field(editor)).toBeFocused();
      await fits(field(editor));
      await field(editor).fill('');
      const canvas = await editor.drawing.boundingBox(),
        blank = [canvas.x + 20, canvas.y + canvas.height * 0.45];
      await touchscreen.tap(...blank);
      await expect(problem(editor)).toBeVisible();
      await fits(problem(editor));
      await expect(field(editor)).toBeFocused();
      await field(editor).fill('Post');
      await touchscreen.tap(...blank);
      await expect(field(editor)).toBeHidden();
      expect(await domains(editor)).toEqual(['domain "Post": mail']);
      await editor.page.locator('[data-tool=select]').tap();
      const at = await nameAt(editor, 'Post');
      await touchscreen.tap(...at);
      await expect(marks(editor)).toHaveCount(1);
      await editor.waitDrawing();
      await touchscreen.tap(...at);
      await touchscreen.tap(...at);
      await expect(field(editor)).toBeFocused();
      await expect(field(editor)).toHaveValue('Post');
    });
});
