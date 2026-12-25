// The drawing stays in the middle of the free area after any change that rearranges the boxes.
import { test, expect, model, STYLES } from '../helpers.js';

// how far the middle of the drawing is from the middle of the screen, with or without the panel, and how many boxes are covered or outside it
const measureScreen = editor =>
  editor.page.evaluate(() => {
    const r = i => document.querySelector(i).getBoundingClientRect(),
      c = r('#canvas'),
      p = document.querySelector('#panel'),
      x0 = r('#toolbar').right,
      q0 = p.hidden ? null : r('#panel'),
      x1 = q0 ? q0.left : c.right,
      l = [...document.querySelectorAll('#drawing .n')].map(n => n.getBoundingClientRect()),
      m = document.querySelector('#drawing > rect')?.getBoundingClientRect(),
      t = m ? [...l, m] : l;
    const a = Math.min(...t.map(q => q.left)),
      b = Math.max(...t.map(q => q.right)),
      d = Math.min(...t.map(q => q.top)),
      e = Math.max(...t.map(q => q.bottom)),
      y1 = r('#legend').top;
    return {
      dx: Math.min(...[x1, c.right].map(x => Math.abs((a + b) / 2 - (x0 + x) / 2))),
      dy: Math.abs((d + e) / 2 - (c.top + y1) / 2),
      outside: l.filter(
        q =>
          q.left < x0 ||
          q.right > c.right ||
          (q0 && q.right > q0.left && q.top < q0.bottom) ||
          q.top < c.top ||
          q.bottom > y1,
      ).length,
    };
  });
const isCentered = async (editor, o) => {
  const m = await measureScreen(editor);
  expect(m.outside, `${o}: boxes outside`).toBe(0);
  expect(m.dx, `${o}: across`).toBeLessThan(75);
  expect(m.dy, `${o}: down`).toBeLessThan(60);
};

// Defect of version 26: when an arrow was reversed, the boxes changed place and the screen did not
for (const [name, levelTitle] of [
  ['store', 'Store on GCP'],
  ['agent', 'Always-on agent'],
  ['round-trip', 'Shop'],
  ['three-levels', 'Digital bank'],
])
  test(`reversing each arrow of ${name} keeps the drawing in the middle`, async ({ editor }) => {
    await editor.open(model(name), { style: name === 'store' ? 'c4' : 'sketch' });
    await editor.enter(levelTitle);
    for (const [a, b] of await editor.drawing.locator('.g').evaluateAll(l => l.map(g => [g.dataset.a, g.dataset.b]))) {
      await editor.selectArrow(a, b);
      await editor.panel.getByRole('button', { name: 'Reverse' }).click();
      await isCentered(editor, `${a} > ${b}`);
      await editor.undo();
      await isCentered(editor, `undo ${a} > ${b}`);
    }
  });

for (const style of STYLES)
  test(`adding, deleting, moving an end, changing direction and rearranging keep the drawing in the middle, in ${style}`, async ({
    editor,
  }) => {
    await editor.open(model('store'), { style });
    await editor.generic();
    await editor.enter('Store on GCP');
    await editor.button('Client').click();
    await editor.page.getByRole('menuitem', { name: 'Web' }).click();
    await isCentered(editor, 'add');
    await editor.page.keyboard.press('Escape');
    await editor.selectArrow('store.gateway', 'store.login');
    await editor.panel.getByLabel('From').selectOption({ label: 'Worker' });
    await isCentered(editor, 'move an end');
    await editor.page.keyboard.press('Escape');
    await editor.page.locator('#direction').click();
    await isCentered(editor, 'change direction');
    await editor.autoArrange();
    await isCentered(editor, 'rearrange');
    await editor.select('Cache');
    await editor.panel.getByRole('button', { name: 'Delete' }).click();
    await isCentered(editor, 'delete');
  });

test('editing a field that rearranges nothing keeps the screen still', async ({ editor }) => {
  await editor.open(model('store'));
  await editor.enter('Store on GCP');
  await editor.select('Cache');
  await editor.button('Zoom in').click();
  await editor.button('Zoom in').click();
  const v = await editor.drawing.getAttribute('viewBox');
  await editor.panel.getByLabel('Title').fill('Another name');
  await editor.panel.getByLabel('Description').fill('Another description');
  expect(await editor.drawing.getAttribute('viewBox')).toBe(v);
});

test('Auto-arrange asks first: cancelling changes nothing, confirming rearranges', async ({ editor }) => {
  const t = model('hints');
  await editor.open(t);
  await editor.enter('Shop');
  const d = editor.page.getByRole('dialog');
  await editor.button('Auto-arrange').click();
  await expect(d).toContainText('Rearrange the diagram?');
  await expect(d).toContainText('This removes 4 positions you chose and the direction.');
  await d.getByRole('button', { name: 'Cancel' }).click();
  expect(await editor.text()).toBe(t);
  await editor.button('Auto-arrange').click();
  await editor.page.keyboard.press('Escape');
  await expect(d).toBeHidden();
  expect(await editor.text()).toBe(t);
  expect(await editor.level()).toBe('Overview > Shop');
  await editor.autoArrange();
  expect(await editor.hints()).toEqual([]);
  await editor.undo();
  expect(await editor.text()).toBe(t);
});

test('zoom menu: the five options, with their shortcuts', async ({ editor }) => {
  await editor.open(model('store'));
  const z = editor.button('Zoom options'),
    i = editor.page.getByRole('menuitem'),
    v = () => editor.drawing.getAttribute('viewBox'),
    v0 = await v();
  await z.click();
  await expect(i).toHaveText([
    'Zoom inCtrl+',
    'Zoom outCtrl-',
    'Fit to screenShift1',
    'Zoom to selectionShift2',
    'Reset to 100%Ctrl0',
  ]);
  await expect(i.nth(3)).toBeDisabled();
  await editor.page.keyboard.press('Escape');
  await expect(editor.page.locator('#zoom-menu')).toBeHidden();
  const choose = async n => {
    await z.click();
    await i.nth(n).click();
    await expect(editor.page.locator('#zoom-menu')).toBeHidden();
  };
  await choose(4);
  await expect(z).toHaveText('100%');
  await choose(0);
  await expect(z).toHaveText('125%');
  await choose(1);
  await expect(z).toHaveText('100%');
  await choose(2);
  expect(await v()).toBe(v0);
  await editor.select('Payment');
  await choose(3);
  const b = await editor.box('Payment').boundingBox(),
    c = await editor.drawing.boundingBox();
  expect(b.width).toBeGreaterThan(250);
  expect(b.x).toBeGreaterThan(c.x + 90);
  expect(b.x + b.width).toBeLessThan(c.x + c.width - 290);
});
