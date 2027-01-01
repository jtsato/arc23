// The drawing stays in the middle of the free area after any change that rearranges the boxes.
import { test, expect, model, STYLES } from '../../helpers.js';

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

// when an arrow is reversed and the boxes change place, the screen follows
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

// what each level loses, and what the message says of it in both languages
const ARRANGED = [
  // from the model of the hints: four positions and the direction
  [model('hints'), 'Shop', '4 positions and the direction removed', '4 posições e a direção removidas'],
  ['s = system "Shop" {\n  a = web "A"\n  b = service "B"\n\n  a below b\n}\n', 'Shop', '1 position removed', '1 posição removida'],
  ['s = system "Shop" {\n  a = web "A"\n  b = service "B"\n  c = service "C"\n\n  a below b\n  c below a\n}\n', 'Shop', '2 positions removed', '2 posições removidas'],
  ['s = system "Shop" {\n  a = web "A"\n  b = service "B"\n\n  direction vertical\n  a below b\n}\n', 'Shop', '1 position and the direction removed', '1 posição e a direção removidas'],
  ['a = system "A"\nb = system "B"\n\ndirection vertical\n', '', 'direction removed', 'direção removida'],
];
for (const [text, level, removed, removida] of ARRANGED)
  test(`Clear positions acts at once, says ${removed}, and one Ctrl+Z brings all back`, { tag: '@browsers' }, async ({ editor }) => {
    const { page, toast } = editor;
    await editor.open(text);
    if (level) await editor.enter(level);
    await editor.button('Clear positions').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await editor.hints()).toEqual([]);
    const said = level ? [`“${level}” is`, `“${level}” voltou`] : ['The Overview is', 'A Visão geral voltou'];
    await expect(toast).toHaveText(`${said[0]} back to the automatic layout: ${removed}. Ctrl+Z brings yours back.`);
    // the message on the screen is written again in the other language
    await page.evaluate(() => document.querySelector('[data-language=pt]').click());
    await expect(toast).toHaveText(`${said[1]} à disposição automática: ${removida}. Ctrl+Z traz a sua de volta.`);
    // with the focus still where the click left it
    await page.keyboard.press('Control+z');
    expect(await editor.text()).toBe(text);
  });

test('zoom menu: the five options, with their shortcuts', async ({ editor }) => {
  await editor.open(model('store'));
  const z = editor.page.locator('#zoom-level'),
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
