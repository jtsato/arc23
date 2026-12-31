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

const WIDE = 'MMMMMMM WWWWWWW',
  SERVICES = `s = system "Shop" {
  api = service "Order service" "Receives and follows the orders of the customers" "Java, Spring Boot" {
    rest = component "REST API"
  }
  run = cloudrun "Personal Banking Customer Notifications" "Everything that the bank knows about each one of its customers" "Kotlin, Micronaut and GraalVM native image"
  ec2 = ec2 "${WIDE}" "WWWWW MMMMM WWWWW" "WWWWWWW MMMMMMM"
  job = worker "Jobs"
  api -> run "Calls" "gRPC"
  api -> ec2 "Calls"
  run -> job "Asks"
}`;

for (const theme of ['light', 'dark'])
  test(`in C4 Classic, a service is a hexagon with its texts inside, also when it is open and empty, ${theme}`, async ({ editor }) => {
    await editor.open(SERVICES, { style: 'c4-classic' });
    if (theme === 'dark') await editor.page.locator('#theme').click();
    await editor.enter('Shop');
    // how many pieces the shape has, and how many corners of the texts are out of it, as the browser draws the two
    const roomOf = title =>
      editor.box(title).evaluate(g => {
        const shape = g.querySelector('path'),
          point = (x, y) => new DOMPoint(x, y),
          corners = [...g.querySelectorAll('text')].flatMap(t => {
            const { x, y, width, height } = t.getBBox();
            // the box of a text has room above and below its letters
            return [x - 1, x + width + 1].flatMap(u => [y + height * 0.25, y + height * 0.78].map(v => point(u, v)));
          });
        return { pieces: g.querySelectorAll('path, rect:not(.opener), ellipse').length, out: corners.filter(p => !shape.isPointInFill(p)).length };
      });
    for (const title of ['Order service', 'Personal Banking Customer Notifications', WIDE]) expect(await roomOf(title), title).toEqual({ pieces: 1, out: 0 });
    expect((await roomOf('Jobs')).pieces, 'a worker keeps its shape').toBe(3);
    const outside = await editor.box(WIDE).locator('path').getAttribute('d');
    await editor.box(WIDE).focus();
    await editor.page.keyboard.press('Enter');
    await expect(editor.drawing.locator('.level-box')).toHaveCount(1);
    expect(await roomOf(WIDE)).toEqual({ pieces: 1, out: 0 });
    const inside = await editor.drawing.locator('.level-box path').first().getAttribute('d');
    expect(inside.match(/[ML]/g).length, 'the same outline').toBe(outside.match(/[ML]/g).length);
  });
