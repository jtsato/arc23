// Enter confirms and closes the properties, and Esc cancels what was being typed and closes them, in every field
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TOOL } from '../../helpers.js';

const TEXT = `title "Test"

shop = system "Shop" {
  api = service "API" "Old text" "Node" {
    metadata {
      squad: "Payments"
    }
  }
  db = database "Database"

  api -> db "Reads" "SQL"
}
`;

const open = async (editor, box = 'API') => {
  await editor.open(TEXT);
  await editor.enter('Shop');
  if (box) await editor.select(box);
};
const field = (editor, name) => editor.panel.getByRole('textbox', { name, exact: true });
const press = (editor, name) => editor.panel.getByRole('button', { name, exact: true }).click();
const closed = async (editor, box = 'API') => {
  await expect(editor.page.locator('#panel')).toBeHidden();
  await expect(editor.box(box)).toBeFocused();
};
// the pause after which what is typed is another step of undo
const pause = editor => editor.page.waitForTimeout(950);

for (const [name, was] of [['Title', 'API'], ['Description', 'Old text'], ['Technology', 'Node']]) {
  for (const key of ['Enter', 'Shift+Enter'])
    test(`${name}: ${key} confirms, closes and is undone at once`, { tag: '@browsers' }, async ({ editor }) => {
      await open(editor);
      await pause(editor);
      await field(editor, name).fill('New one');
      await field(editor, name).press(key);
      await closed(editor, name === 'Title' ? 'New one' : 'API');
      // the same Enter did not open the box
      expect(await editor.level()).toBe('Overview > Shop');
      expect(await editor.text()).toBe(TEXT.replace(`"${was}"`, '"New one"'));
      await editor.page.keyboard.press('Control+z');
      expect(await editor.text()).toBe(TEXT);
    });

  test(`${name}: Esc brings back what it had, in the code, in the drawing and in the steps`, { tag: '@browsers' }, async ({ editor }) => {
    await open(editor);
    const drawn = () => editor.drawing.evaluate(d => [...d.querySelectorAll('.n')].map(n => n.textContent)),
      before = await drawn();
    await pause(editor);
    // more than one step of undo
    await field(editor, name).fill('New');
    await pause(editor);
    await field(editor, name).fill('New one');
    expect(await drawn()).not.toEqual(before);
    await field(editor, name).press('Escape');
    await closed(editor);
    expect(await editor.level()).toBe('Overview > Shop');
    expect(await editor.text()).toBe(TEXT);
    expect(await drawn()).toEqual(before);
    await editor.page.keyboard.press('Control+Shift+z');
    expect(await editor.text()).toBe(TEXT);
    // the step before is the one before the panel opened
    await editor.page.keyboard.press('Control+z');
    expect(await editor.text()).not.toContain('api');
  });
}

test('Esc keeps the fields already finished, also when all was typed at once, and what there was to redo', async ({ editor }) => {
  await open(editor);
  await pause(editor);
  await field(editor, 'Title').fill('Orders');
  await field(editor, 'Title').press('Tab');
  await editor.page.keyboard.type('Half');
  await editor.page.keyboard.press('Escape');
  await closed(editor, 'Orders');
  expect(await editor.text()).toBe(TEXT.replace('"API"', '"Orders"'));
  await editor.page.keyboard.press('Control+z');

  // a step to redo is still there
  await editor.select('Database');
  await field(editor, 'Title').fill('Data');
  await field(editor, 'Title').press('Enter');
  await editor.page.keyboard.press('Control+z');
  // not the second click of a double click
  await pause(editor);
  await editor.select('Database');
  await field(editor, 'Technology').fill('x');
  await field(editor, 'Technology').press('Escape');
  await editor.page.keyboard.press('Control+Shift+z');
  expect(await editor.lines(/^db/)).toEqual(['db = database "Data"']);
});

test('the description looks as the other fields and grows with its lines, and a text pasted with several lines has spaces', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  const description = field(editor, 'Description'),
    title = field(editor, 'Title');
  // the same look as the other fields, until it has more lines
  const look = f => f.evaluate(e => [e.offsetHeight, e.offsetWidth, ...['fontFamily', 'fontSize', 'color', 'backgroundColor', 'borderColor', 'borderRadius'].map(k => getComputedStyle(e)[k])]);
  expect(await look(description)).toEqual(await look(title));
  // Tab selects all of it, as in the other fields
  await title.press('Tab');
  await editor.page.keyboard.type('One');
  const { height } = await description.boundingBox();
  await description.fill('One\ntwo');
  await expect(description).toBeFocused();
  await expect(description).toHaveValue('One\ntwo');
  expect((await description.boundingBox()).height).toBeGreaterThan(height + 10);
  expect(await description.evaluate(e => e.scrollHeight - e.clientHeight)).toBe(0);
  expect(await editor.lines(/^api =/)).toEqual(['api = service "API" "One two" "Node" {']);
  await description.press('Enter');
  await closed(editor);
  await expect(editor.status).not.toHaveClass('error');
});

test('a new box: Enter names it from its title, and Esc leaves the box as it was added', async ({ editor }) => {
  await editor.open('');
  await editor.generic();
  await editor.button('Service').click();
  await editor.page.keyboard.type('Shipping');
  await editor.page.keyboard.press('Enter');
  await closed(editor, 'Shipping');
  expect(await editor.lines()).toEqual(['shipping = service "Shipping"']);
  await editor.button('Database').click();
  await editor.page.keyboard.type('Half');
  await editor.page.keyboard.press('Escape');
  await closed(editor, 'Database');
  expect(await editor.lines()).toEqual(['shipping = service "Shipping"', 'database = database "Database"']);
  // an empty title gives the name of the type, as before
  await editor.select('Shipping');
  await field(editor, 'Title').fill('');
  await field(editor, 'Title').press('Enter');
  expect(await editor.lines(/^shipping/)).toEqual(['shipping = service "Service"']);
});

test('an arrow: Enter and Esc in its fields, its lists and its box to mark', async ({ editor }) => {
  await open(editor, null);
  const link = () => editor.lines(/->/);
  for (const [name, text] of [['Sentence', '"New" "SQL"'], ['Protocol', '"Reads" "New"']]) {
    const f = editor.panel.getByLabel(name);
    await editor.selectArrow('shop.api', 'shop.db');
    await pause(editor);
    await f.fill('Half');
    await f.press('Escape');
    await closed(editor);
    expect(await editor.text()).toBe(TEXT);
    await editor.selectArrow('shop.api', 'shop.db');
    await f.fill('New');
    await f.press('Enter');
    await closed(editor);
    expect(await link()).toEqual([`api -> db ${text}`]);
    await editor.page.keyboard.press('Control+z');
    expect(await editor.text()).toBe(TEXT);
  }
  await editor.selectArrow('shop.api', 'shop.db');
  await editor.panel.getByRole('checkbox').check();
  await editor.panel.getByRole('checkbox').press('Enter');
  await closed(editor);
  expect(await link()).toEqual(['api --> db "Reads" "SQL"']);
});

test('an open list takes the key first, and a closed one closes the panel', async ({ editor }) => {
  await open(editor);
  const kind = editor.panel.getByLabel('Type');
  for (const key of ['Escape', 'Enter']) {
    await kind.focus();
    await editor.page.keyboard.press('Alt+ArrowDown');
    await expect.poll(() => kind.evaluate(s => s.matches(':open'))).toBe(true);
    await editor.page.keyboard.press(key);
    await expect.poll(() => kind.evaluate(s => s.matches(':open'))).toBe(false);
    await expect(editor.panel).toBeVisible();
    await expect(kind).toBeFocused();
  }
  await kind.press('Enter');
  await closed(editor);
  expect(await editor.text()).toBe(TEXT);
});

test('several boxes: Enter presses the button, and Esc closes', async ({ editor }) => {
  await open(editor);
  await editor.box('Database').click({ ...(await editor.point('Database')), modifiers: ['Shift'] });
  await expect(editor.panel.getByRole('textbox')).toHaveCount(0);
  await editor.panel.getByRole('button', { name: 'Copy' }).press('Enter');
  await expect(editor.panel).toBeVisible();
  expect(await editor.copied()).toContain('Database');
  await editor.page.keyboard.press('Escape');
  await closed(editor, 'Database');
});

test('metadata: Enter confirms a key and a value and closes, and Esc cancels only its own field', async ({ editor }) => {
  await open(editor);
  const squad = () => editor.lines(/^(squad|team|owner)/);
  await press(editor, 'squad: Payments');
  await field(editor, 'Value 1 of squad').fill('Core');
  await field(editor, 'Value 1 of squad').press('Enter');
  await closed(editor);
  expect(await squad()).toEqual(['squad: "Core"']);

  await editor.select('API');
  // the row is closed again
  await press(editor, 'squad: Core');
  await field(editor, 'Key').fill('team');
  await field(editor, 'Key').press('Enter');
  await closed(editor);
  expect(await squad()).toEqual(['team: "Core"']);

  await editor.select('API');
  await press(editor, 'team: Core');
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await field(editor, 'Value 1 of owner').fill('Half');
  await field(editor, 'Value 1 of owner').press('Escape');
  await closed(editor);
  expect(await squad()).toEqual(['owner: "Core"']);

  await editor.select('API');
  await press(editor, 'owner: Core');
  await field(editor, 'Key').fill('half');
  await field(editor, 'Key').press('Escape');
  await closed(editor);
  expect(await squad()).toEqual(['owner: "Core"']);
});

test('metadata: Enter does not close over an error, a corrected key or a value with no key', async ({ editor }) => {
  await open(editor);
  const note = editor.panel.locator('.metadata-note'),
    value = editor.panel.locator('.metadata-value');
  await press(editor, 'Add');
  await value.fill('kept');
  await value.press('Enter');
  await expect(field(editor, 'Key')).toBeFocused();
  await expect(value).toHaveValue('kept');
  await field(editor, 'Key').fill('123');
  await field(editor, 'Key').press('Enter');
  await expect(note).toContainText('cannot be a key');
  await expect(field(editor, 'Key')).toBeFocused();

  // Esc in the value cancels the value, and the key goes on waiting
  await value.fill('half');
  await value.press('Escape');
  await closed(editor);
  await editor.select('Database');
  await editor.select('API');
  await expect(field(editor, 'Key')).toHaveValue('123');
  await expect(value).toHaveValue('kept');

  await field(editor, 'Key').fill('Área');
  await field(editor, 'Key').press('Enter');
  await expect(note).toContainText('Changed to Area');
  await expect(editor.panel.getByRole('button', { name: 'Area: kept' })).toBeFocused();
  await editor.page.keyboard.press('Escape');
  await closed(editor);
});

for (const typing of [false, true])
  test(`metadata: Esc in a key that already waited keeps it waiting, ${typing ? 'after typing' : 'with nothing typed'}`, { tag: '@browsers' }, async ({ editor }) => {
    await open(editor);
    const key = field(editor, 'Key'),
      value = editor.panel.locator('.metadata-value'),
      note = editor.panel.locator('.metadata-edit .metadata-note'),
      back = async () => {
        await editor.select('Database');
        await editor.select('API');
      },
      cancel = async () => {
        await key.focus();
        if (typing) await key.fill('other');
        await key.press('Escape');
        await closed(editor);
      };
    // a new key
    await press(editor, 'Add');
    await key.fill('123');
    await key.press('Tab');
    await value.fill('kept');
    await back();
    await cancel();
    expect(await editor.text()).toBe(TEXT);
    await back();
    await expect(key).toHaveValue('123');
    await expect(value).toHaveValue('kept');
    await expect(note).toContainText('cannot be a key');
    await press(editor, 'Delete key');

    // one that is in the text, with its value changed meanwhile
    await press(editor, 'squad: Payments');
    await key.fill('1 squad');
    await key.press('Tab');
    await back();
    await value.fill('Core');
    await cancel();
    await back();
    await expect(key).toHaveValue('1 squad');
    await expect(value).toHaveValue('Core');
    await expect(note).toContainText('cannot be a key');
    expect(await editor.text()).toBe(TEXT.replace('Payments', 'Core'));
  });

test('the description fits its lines again when the panel changes width', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  const description = field(editor, 'Description'),
    // what is hidden, and what the field has more than it needs
    wrong = () =>
      description.evaluate(e => {
        const hidden = e.scrollHeight - e.clientHeight,
          { height } = e.style;
        e.style.height = '0';
        e.style.minHeight = '0';
        const extra = parseFloat(height) - (e.scrollHeight + 2);
        e.style.height = height;
        e.style.minHeight = '';
        return [hidden, extra];
      });
  await description.fill('Receives the orders of the shop and sends each one of them to the payments, to the stock and to the delivery, all at the same time');
  const heights = [];
  for (const width of [390, 1440, 800, 390]) {
    await (width <= 860 ? editor.hideCode() : editor.showCode());
    await editor.page.setViewportSize({ width, height: 844 });
    await expect.poll(wrong).toEqual([0, 0]);
    heights.push(await description.evaluate(e => e.offsetHeight));
  }
  expect(new Set(heights).size).toBeGreaterThan(1);
});

test('a key of a letter being composed, or held down, does not confirm or cancel', async ({ editor }) => {
  await open(editor);
  await field(editor, 'Title').fill('Orders');
  for (const key of ['Enter', 'Escape'])
    for (const more of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }]) {
      await field(editor, 'Title').dispatchEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
      await expect(editor.panel).toBeVisible();
      await expect(field(editor, 'Title')).toHaveValue('Orders');
    }
  expect(await editor.lines(/^api/)).toEqual([expect.stringContaining('"Orders"'), expect.stringContaining('->')]);
});

test('leaving the window and coming back does not finish the field', async ({ editor }) => {
  await open(editor);
  const title = field(editor, 'Title');
  await title.fill('Half');
  // what the browser tells when the window loses the focus and has it again: the field is still the active one
  for (const type of ['focusout', 'focusin']) await title.dispatchEvent(type, { bubbles: true });
  await title.press('Escape');
  await closed(editor);
  expect(await editor.text()).toBe(TEXT);
});

for (const [locale, title, description] of [['en-US', 'Title', 'Description'], ['pt-BR', 'Título', 'Descrição']])
  for (const style of ['sketch', 'c4', 'c4-classic'])
    test.describe(`narrow screen, ${locale}, ${style}`, () => {
      test.use({ locale, viewport: { width: 390, height: 844 }, hasTouch: true });

      test('Enter, Shift+Enter and Esc do the same', async ({ page }) => {
        await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
        await page.locator('#style-button').click();
        await page.locator(`#style-menu [data-style="${style}"]`).click();
        if (style === 'c4') await page.locator('#theme').click();
        await page.evaluate(text => {
          const { editor } = Arc23;
          editor.writeLines(text.split('\n'));
          editor.goTo('shop');
          editor.select({ type: 'box', id: 'shop.api' });
        }, TEXT);
        const panel = page.locator('#panel'),
          f = name => panel.getByRole('textbox', { name, exact: true }),
          text = () => page.evaluate(() => Arc23.editor.source.value),
          box = page.locator('#drawing .n[data-id="shop.api"]');
        await f(description).fill('One');
        expect(await panel.evaluate(p => p.scrollWidth - p.clientWidth)).toBe(0);
        await f(description).press('Enter');
        await expect(panel).toBeHidden();
        await expect(box).toBeFocused();
        const after = await text();
        expect(after).toBe(TEXT.replace('Old text', 'One'));
        await page.keyboard.press('Control+Enter');
        await f(description).press('Shift+Enter');
        await expect(panel).toBeHidden();
        await expect(box).toBeFocused();
        expect(await text()).toBe(after);
        await page.keyboard.press('Control+Enter');
        await expect(f(title)).toBeFocused();
        await page.keyboard.type('Half');
        await page.keyboard.press('Escape');
        await expect(panel).toBeHidden();
        await expect(box).toBeFocused();
        expect(await text()).toBe(after);
      });
    });
