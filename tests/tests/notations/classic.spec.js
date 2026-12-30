import { test, expect, model, TOOL } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

test('C4 Classic: blue by level, gray for external, and the same shapes', async ({ editor }) => {
  await editor.open(model('store'), { style: 'c4' });
  const shapes = await editor.drawing.locator('.n path, .n rect, .n ellipse').count();
  await editor.setStyle('c4-classic');
  expect(await editor.drawing.locator('.n path, .n rect, .n ellipse').count()).toBe(shapes);
  const background = t => editor.box(t).locator('path, rect').first().getAttribute('fill');
  expect(await background('Customer')).toBe('#08427b');
  expect(await background('Store on GCP')).toBe('#1168bd');
  expect(await background('Payment')).toBe('#7d7d7d');
  await expect(editor.page.locator('#legend')).toContainText('Legend');
  expect(await editor.page.locator('#legend-items > span').allTextContents()).toEqual([
    'Person',
    'Software System',
    'Container',
    'Component',
    'External System',
  ]);
  await editor.enter('Store on GCP');
  expect(await background('Cache')).toBe('#438dd5');
  await editor.enter('Order service');
  expect(await background('REST API')).toBe('#85bbf0');
  await editor.menu('Export', 'Copy to Excalidraw');
  expect(await editor.page.evaluate(() => navigator.clipboard.readText())).toContain('#85bbf0');
  await editor.page.reload();
  await editor.page.locator('#style-button').click();
  await expect(editor.page.locator('#style-menu [data-style="c4-classic"]')).toHaveAttribute('aria-checked', 'true');
  await editor.page.keyboard.press('Escape');
});

for (const theme of ['light', 'dark'])
  test(`the box of an empty level has in C4 Classic the colors that it has from outside, ${theme}`, async ({
    editor,
  }) => {
    await editor.open(fs.readFileSync(path.join(TOOL, 'example', 'digital-bank.arc'), 'utf8'), { style: 'c4' });
    if (theme === 'dark') await editor.page.locator('#theme').click();
    const frame = editor.drawing.locator('.level-box').locator('path, rect').first(),
      title = editor.drawing.locator('.level-box > text', { hasText: 'Ledger' }),
      paint = l => l.evaluate(e => [e.getAttribute('fill'), e.getAttribute('stroke')]);
    // an empty component is opened with the keyboard
    const openLedger = async () => {
      await editor.box('Ledger').focus();
      await editor.page.keyboard.press('Enter');
      await expect.poll(() => editor.level()).toContain('Accounts > Ledger');
    };
    await editor.enter('Digital Bank');
    await editor.enter('Accounts');
    await openLedger();
    const inC4 = await paint(frame);
    expect(inC4[0], 'C4 Model has the background').toBe(theme === 'dark' ? '#121212' : '#ffffff');
    await expect(editor.drawing.locator(':scope > rect'), 'no frame').toHaveCount(0);
    await editor.setStyle('c4-classic');
    await expect(editor.page.locator('#canvas')).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await editor.page.getByRole('navigation', { name: 'Levels' }).getByText('Accounts').click();
    const box = editor.box('Ledger'),
      outside = await paint(box.locator('path, rect').first()),
      text = await box.locator('text').first().getAttribute('fill');
    await openLedger();
    expect(await paint(frame)).toEqual(outside);
    expect(await title.getAttribute('fill')).toBe(text);

    await editor.menu('Export', 'Copy to Excalidraw');
    await expect(editor.toast).toHaveText('Level copied. Paste it into Excalidraw.');
    const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
      name = elements.find(e => e.type === 'text' && e.text === 'Ledger'),
      copied = elements.find(e => e.type !== 'text' && e.groupIds[0] === name.groupIds[0] && e.backgroundColor !== 'transparent');
    // the copies always have the light colors
    if (theme === 'light')
      expect([copied.backgroundColor, copied.strokeColor, name.strokeColor]).toEqual([...outside, text]);
    else expect(copied.backgroundColor).toMatch(/^#/);

    // the copy to draw.io has the colors of its library, the same for this frame and for the box outside
    const styles = async () => {
      await editor.menu('Export', /draw\.io/);
      await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
      return editor.page.evaluate(async () => {
        const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml'),
          cell = [...d.querySelectorAll('mxCell[vertex]')].find(
            c => c.id.startsWith('box-') && c.getAttribute('style').includes('rounded=1'),
          ),
          // in the library of C4, the names are around the cell
          named = d.querySelector('[id="box-bank-accounts-ledger"]'),
          box = named?.matches('mxCell') ? named : named?.querySelector('mxCell'),
          title = d.querySelector('mxCell[id="title"]'),
          colors = c => ['fillColor', 'strokeColor'].map(k => c.getAttribute('style').match(`${k}=([^;]+)`)[1]);
        return { frame: cell && colors(cell), box: box && colors(box), title: title?.getAttribute('value') };
      });
    };
    const inside = await styles();
    await editor.page.getByRole('navigation', { name: 'Levels' }).getByText('Accounts').click();
    const from = await styles();
    expect(from.box).toBeTruthy();
    expect(inside.box, 'the box of the level is the one from outside').toEqual(from.box);
  });
