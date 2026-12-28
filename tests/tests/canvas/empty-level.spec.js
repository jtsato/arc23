// The level of a box with nothing inside: what to do in it is written under the data of the box, on the screen only, in any
// screen mode, style and theme, and a screen reader hears it once.
import fs from 'node:fs';
import { test, expect } from '../../helpers.js';

const NOTE = { en: 'Nothing here yet. Pick a box from the toolbar.', pt: 'Nada aqui ainda. Escolha uma caixa na barra de ferramentas.' },
  FULL = '"Receives the orders of the customers, checks each payment and tells the others about it" "Cloud Run and PostgreSQL with a long technology"',
  // with little and with much data, alone and between two boxes that also connect with each other
  LEVELS = {
    bare: 'x = service "Pay"\n',
    full: `x = service "Payments and orders of the store" ${FULL}\n`,
    between: `x = system "Payments and orders of the store" ${FULL}\na = person "Customer"\nb = system "Bank"\na -> b "Uses"\na -> x "Asks"\nx -> b "Calls"\n`,
  };

const note = page => page.locator('#drawing .empty-note'),
  said = page => page.locator('#level-status'),
  go = (page, id) => page.evaluate(id => Arc23.editor.goTo(id), id),
  setLanguage = (page, language) => page.evaluate(l => document.querySelector(`[data-language=${l}]`).click(), language),
  // the lines of the note as one text
  read = page => note(page).evaluate(g => [...g.querySelectorAll('tspan')].map(t => t.textContent).join(' '));

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`in ${style}, the note is inside the frame, under the data, and readable`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await editor.open(LEVELS.bare, { style });
    await editor.hideCode();
    for (const [name, text] of Object.entries(LEVELS)) {
      await editor.load(text);
      await go(page, 'x');
      for (const language of ['pt', 'en']) {
        await setLanguage(page, language);
        for (const theme of ['light', 'dark']) {
          if ((await page.evaluate(() => Arc23.editor.state.theme)) !== theme) await page.locator('#theme').click();
          await expect(note(page), `${name} ${language} ${theme}`).toBeVisible();
          expect(await read(page)).toBe(NOTE[language]);
          const found = await note(page).evaluate(g => {
            const box = document.querySelector('#drawing .level-box'),
              frame = box.querySelector('rect'),
              // a text without a fill of its own takes the one of its group
              rgb = c => c.match(/[\d.]+/g).slice(0, 3).map(Number),
              luminance = c => {
                const [r, g, b] = rgb(c).map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
              },
              filled = getComputedStyle(frame).fill,
              back = filled === 'none' ? getComputedStyle(document.querySelector('#canvas')).backgroundColor : filled,
              [a, b] = [luminance(getComputedStyle(g.querySelector('text')).fill), luminance(back)].sort((x, y) => y - x),
              n = g.getBBox(),
              f = frame.getBBox(),
              data = [...box.querySelectorAll('text')].map(t => t.getBBox());
            return {
              contrast: (a + 0.05) / (b + 0.05) >= 4.5,
              inside: n.x > f.x && n.x + n.width < f.x + f.width && n.y + n.height < f.y + f.height,
              under: data.every(d => d.y + d.height < n.y + 4),
              smaller: parseFloat(getComputedStyle(g.querySelector('text')).fontSize) <= 13,
            };
          });
          expect(found, `${name} ${language} ${theme}`).toEqual({ contrast: true, inside: true, under: true, smaller: true });
        }
      }
      await page.evaluate(() => Arc23.editor.goTo(''));
      await expect(note(page)).toHaveCount(0);
    }
  });

test('the note is in every screen mode with a drawing, and leaves with the first box', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(LEVELS.bare);
  await go(page, 'x');
  await expect(note(page)).toBeVisible();
  await editor.button('Diagram only').click();
  await expect(note(page)).toBeVisible();
  await editor.button('Code only').click();
  await editor.button('Diagram only').click();
  await expect(note(page)).toBeVisible();
  await page.locator('#toolbar [data-kind]:not([data-kind=person])').first().click();
  await expect(page.locator('#drawing .n:not(.level-box)')).toHaveCount(1);
  await expect(note(page)).toHaveCount(0);
  await expect(said(page)).toHaveText('');
  // and comes back when the box is taken away
  await page.locator('#undo').click();
  await expect(note(page)).toBeVisible();
});

test('the note is no part of the box: a click on it selects the box, with its data only', async ({ editor }) => {
  const { page } = editor;
  await editor.open(LEVELS.bare);
  await go(page, 'x');
  await editor.useSelect();
  await expect(page.locator('#drawing .level-box')).not.toContainText('Nothing');
  await expect(page.locator('#drawing .level-box')).toHaveAccessibleName('Pay');
  const b = await note(page).boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(editor.panel).toBeVisible();
  await expect(editor.panel.locator('input').first()).toHaveValue('Pay');
});

test('a screen reader hears it once, on entering the level', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open('x = service "Pay"\ny = service "Ship"\nz = service "Full" {\n  a = web "A"\n}\n');
  // what the page writes in the places that are read aloud and are on the screen
  await page.evaluate(() => {
    window.heard = [];
    for (const place of document.querySelectorAll('#status, #level-status'))
      new MutationObserver(() => place.textContent && place.offsetParent && window.heard.push(place.textContent)).observe(place, { childList: true });
  });
  const heard = () => page.evaluate(() => new Promise(done => setTimeout(() => done(window.heard.splice(0).filter(t => t.startsWith('Nothing'))), 0)));
  await expect(said(page)).toHaveRole('status');
  // side by side, the text under the code says it
  await go(page, 'x');
  expect(await heard()).toEqual([NOTE.en]);
  await expect(said(page)).toHaveText('');
  // already heard
  await editor.button('Diagram only').click();
  await page.locator('#theme').click();
  expect(await heard()).toEqual([]);
  await go(page, 'y');
  expect(await heard()).toEqual([NOTE.en]);
  // drawing again says nothing
  await page.locator('#theme').click();
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.locator('#zoom-level').click();
  expect(await heard()).toEqual([]);
  await go(page, 'z');
  await expect(said(page)).toHaveText('');
  expect(await heard()).toEqual([]);
  await go(page, 'x');
  expect(await heard()).toEqual([NOTE.en]);
  // the drawing does not say it a second time to who goes through it
  await expect(note(page)).toHaveAttribute('aria-hidden', 'true');
  await setLanguage(page, 'pt');
  await expect(said(page)).toHaveText(NOTE.pt);
});

test('the images and the copies do not have it', async ({ editor }) => {
  const { page } = editor;
  await editor.open(LEVELS.full);
  await go(page, 'x');
  const png = async (menu, item) => {
    await page.locator('#menu-button').click();
    await page.getByRole('menuitem', { name: menu }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: item }).click()]);
    return fs.readFileSync(await download.path()).toString('base64');
  };
  // the note changes with the language, and the image does not
  const english = await png('Export', 'PNG image');
  await setLanguage(page, 'pt');
  await expect(note(page)).toBeVisible();
  expect((await png('Exportar', 'Imagem PNG')) === english).toBe(true);
  const texts = await page.evaluate(() => {
    const { model, level } = Arc23.editor.state;
    return Arc23.renderSvg(model, level, 'auto', 'sketch');
  });
  expect(texts).not.toMatch(/Nothing here|Nada aqui|empty-note/);
  await page.locator('#menu-button').click();
  await page.getByRole('menuitem', { name: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: 'Copiar para o Excalidraw' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('excalidraw');
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toMatch(/Nothing here|Nada aqui/);
});
