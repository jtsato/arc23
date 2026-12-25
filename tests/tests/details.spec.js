// Details: the inside of a box opens empty, and nothing shows up there by itself.
import { test, expect, model } from '../helpers.js';

const BASE = `customer = person "Customer"
shop = system "Shop" {
  site = web "Site" "Pages"
  api = service "API" "Receives" "Java" // way in
  db = database "Database"
  site -> api "Calls the" "HTTPS"
  api -> db "Saves in the" "SQL"
}
customer -> shop.site "Buys on the"
`;
const details = editor => editor.panel.getByRole('button', { name: 'Details' }).click();
const hash = editor => new URL(editor.page.url()).hash;

for (const style of ['sketch', 'c4'])
  test(`the level opens empty, with its frame and who connects to it, in ${style}`, async ({ editor }) => {
    await editor.open(BASE, { style });
    await editor.enter('Shop');
    await editor.select('API');
    await details(editor);
    expect(await editor.level()).toBe('Overview > Shop > API');
    expect(hash(editor)).toBe('#n-shop-api');
    expect(await editor.text(), 'nothing was written').toBe(BASE);
    expect(await editor.titles()).toEqual(['Database', 'Site']);
    await expect(editor.status).toHaveText('Nothing here yet. Pick a box from the toolbar.');
    const frame = await editor.frame();
    for (const title of ['Site', 'Database']) {
      const b = await editor.box(title).boundingBox();
      expect(
        b.x > frame.x + frame.width ||
          b.x + b.width < frame.x ||
          b.y > frame.y + frame.height ||
          b.y + b.height < frame.y,
        `${title} is outside the frame`,
      ).toBe(true);
    }
    // it is still open after a reload
    await editor.page.reload();
    expect(await editor.level()).toBe('Overview > Shop > API');
  });

// Defect of version 30: opening the inside created a component, and it came back every time after being deleted
test('what is deleted does not come back, and the level stays open', async ({ editor }) => {
  await editor.open(BASE);
  await editor.generic();
  await editor.enter('Shop');
  await editor.select('API');
  await details(editor);
  await editor.button('Service').click();
  expect(await editor.text()).toContain('"Java" { // way in\n    service = service "Service"\n  }');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.level()).toBe('Overview > Shop > API');
  expect(hash(editor)).toBe('#n-shop-api');
  expect(await editor.titles()).toEqual(['Database', 'Site']);
  await editor.button('Shop').click();
  expect(await editor.level()).toBe('Overview > Shop');
  await editor.select('API');
  await details(editor);
  expect(await editor.titles()).toEqual(['Database', 'Site']);
  expect(await editor.lines(/service "Service"/)).toEqual([]);
});

// Defect of version 27: the address pointed to a level that was gone
test('when the open box itself is gone, the level and the address go up together', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.select('API');
  await details(editor);
  await editor.write(
    BASE.split('\n')
      .filter(l => !/api/.test(l))
      .join('\n'),
  );
  expect(await editor.level()).toBe('Overview > Shop');
  expect(hash(editor)).toBe('#n-shop');
});

test('a box dragged to the middle of an empty level goes into it', async ({ editor }) => {
  await editor.open(BASE);
  await editor.hideCode();
  await editor.enter('Shop');
  await editor.select('API');
  await details(editor);
  const f = await editor.frame();
  await editor.drag(editor.box('Database'), f.x + f.width / 2, f.y + f.height / 2);
  await expect(editor.toast).toContainText('“Database” is now in “API”');
  await editor.showCode();
  expect(await editor.text()).toMatch(/api = service [^\n]*\{[^\n]*\n {4}db = database "Database"/);
  expect(await editor.level()).toBe('Overview > Shop > API');
});

test('a system alone in the drawing can be detailed; people and external systems cannot', async ({ editor }) => {
  await editor.open('s = system "Alone"\np = person "Person"\ne = external "Outside"\n');
  await editor.generic();
  for (const title of ['Person', 'Outside']) {
    await editor.select(title);
    await expect(editor.panel.getByRole('button', { name: 'Details' })).toHaveCount(0);
  }
  await editor.select('Alone');
  await details(editor);
  expect(await editor.level()).toBe('Overview > Alone');
  expect(await editor.titles()).toEqual([]);
  await editor.button('C4 Model').click();
  await editor.button('Web').click();
  expect(await editor.titles()).toEqual(['Web app']);
});

test('undoing the first box leaves the level empty and open', async ({ editor }) => {
  await editor.open(model('store'));
  await editor.generic();
  await editor.enter('Store on GCP');
  await editor.select('Order topic');
  await details(editor);
  await editor.button('Service').click();
  await editor.undo();
  expect(await editor.level()).toBe('Overview > Store on GCP > Order topic');
  expect(await editor.text()).toBe(model('store'));
});

const ABOUT = `shop = system "Shop" "Sells to people all over the country and ships the orders in two days" "Java"
pay = external "Payments"
shop -> pay "Charges with" "REST"
`;
for (const style of ['Sketch', 'C4 Model', 'C4 Model Classic'])
  test(`the empty frame repeats the box until something is inside, in ${style}`, async ({ editor }) => {
    await editor.open(ABOUT, { style: style === 'Sketch' ? 'sketch' : 'c4' });
    await editor.generic();
    await editor.button(style).click();
    await editor.select('Shop');
    await details(editor);
    const frame = editor.drawing.locator(':scope > rect').first(),
      written = text => editor.drawing.locator(':scope > text, :scope > g:not(.n, .g) > text', { hasText: text }),
      technology = style === 'Sketch' ? 'Java' : '[Software System: Java]';
    for (const text of ['Shop', 'Sells to people', technology]) {
      await expect(written(text)).toHaveCount(1);
      const t = await written(text).boundingBox(),
        f = await frame.boundingBox();
      expect(Math.abs(t.x + t.width / 2 - f.x - f.width / 2), `${text} is in the middle`).toBeLessThan(f.width * 0.05);
      expect(t.y > f.y && t.y + t.height < f.y + f.height, `${text} is in the frame`).toBe(true);
    }
    // it is not a box: only the outer one is
    expect(await editor.titles()).toEqual(['Payments']);

    await editor.button('Service').click();
    await expect(written('Shop')).toHaveCount(1);
    await expect(written('Sells to people')).toHaveCount(0);
    await editor.panel.getByRole('button', { name: 'Delete' }).click();
    await expect(written('Shop')).toHaveCount(1);
    await expect(written('Sells to people')).toHaveCount(1);
  });

// Defect of version 40: a click on an empty level showed the outline of the browser around the whole drawing
for (const colors of ['none', 'active'])
  test(`a click never outlines the whole drawing, and the keyboard does, with forced colors ${colors}`, async ({
    editor,
  }) => {
    await editor.page.emulateMedia({ forcedColors: colors });
    await editor.open(ABOUT);
    const outline = () =>
        editor.drawing.evaluate(d => {
          const s = getComputedStyle(d);
          return s.outlineStyle === 'none' ? 'none' : [s.outlineStyle, s.outlineWidth, s.outlineOffset].join(' ');
        }),
      background = async () => {
        const b = await editor.drawing.boundingBox();
        await editor.page.mouse.click(b.x + b.width - 40, b.y + b.height / 2);
        await expect(editor.drawing).toBeFocused();
      };
    for (const level of ['the Overview', 'an empty level']) {
      await background();
      expect(await outline(), `after a click on ${level}`).toBe('none');
      // a key with the focus still there does not bring it
      await editor.page.keyboard.press('Shift');
      expect(await outline(), `after a key on ${level}`).toBe('none');
      // the window loses the focus and gets it back, and the drawing has it all the time
      await editor.drawing.evaluate(d => {
        d.dispatchEvent(new FocusEvent('blur'));
        d.dispatchEvent(new FocusEvent('focus'));
      });
      await editor.page.keyboard.press('Shift');
      expect(await outline(), `after another window on ${level}`).toBe('none');
      if (level === 'the Overview') {
        await editor.generic();
        await editor.select('Shop');
        await details(editor);
      }
    }
    // the focus that the keyboard gives has the outline of the tool, inside the drawing
    await editor.code.focus();
    await editor.page.keyboard.press('Shift');
    await editor.drawing.focus();
    expect(await outline()).toBe('solid 2px -2px');
  });
