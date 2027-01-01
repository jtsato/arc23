// The example of Internet Banking, from the Menu: its name and place, its levels on a wide screen and on a phone, its long
// titles, the credit only in the text, and its images by the command line.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, cli, measure, render, DIRECTIONS, EXAMPLES, TOOL } from '../../helpers.js';

const PAGE = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  FILE = path.join(EXAMPLES, 'internet-banking.arc'),
  ALL_STYLES = ['sketch', 'c4', 'c4-classic'],
  LONG_TITLES = { customer: 'Personal Banking Customer', ses: 'Amazon Web Services Simple Email Service' },
  text = () => fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');

for (const [language, examples, opened] of [
  ['en', 'Examples', 'Internet Banking example opened.'],
  ['pt', 'Exemplos', 'Exemplo de Internet Banking aberto.'],
])
  test(`it is the last in the Menu, in ${language}`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await page.addInitScript(l => localStorage.setItem('language-v1', l), language);
    await page.goto(PAGE);
    await page.locator('#menu-button').click();
    await page.getByRole('menuitem', { name: examples, exact: true }).click();
    await expect(page.locator('#examples [data-example]')).toHaveCount(4);
    await expect(page.locator('#examples [data-example]').last()).toHaveText('Internet Banking');
    await page.getByRole('menuitem', { name: 'Internet Banking', exact: true }).click();
    await expect(editor.toast).toContainText(opened);
    await expect(editor.code).toHaveValue(text());
  });

for (const width of [1280, 390])
  for (const style of ALL_STYLES)
    test(`every level of it fits the screen, with the long titles whole, in ${style}, at ${width}`, async ({ editor }) => {
      const { page } = editor;
      await page.setViewportSize({ width, height: 800 });
      await editor.open('title "Mine"\n', { style });
      await page.locator('#menu-button').click();
      await page.locator('#menu-examples').click();
      await page.locator('[data-example="internet-banking"]').click();
      await expect(editor.status).not.toHaveClass(/error/);
      await page.locator('#screen-diagram').click();
      for (const [level, count, long] of [
        ['', 4, ['customer', 'ses']],
        ['banking', 8, ['customer', 'ses']],
        ['banking.backend', 12, ['ses']],
      ]) {
        if (level) await page.locator(`#drawing .n[data-id="${level}"]`).press('Enter');
        await expect(page.locator('#drawing .n')).toHaveCount(count);
        // whole inside the drawing, up to the rounding of the numbers
        await expect
          .poll(() =>
            page.evaluate(() => {
              const area = document.getElementById('drawing').getBoundingClientRect();
              return [...document.querySelectorAll('#drawing .n')]
                .filter(n => {
                  const b = n.getBoundingClientRect();
                  return b.left < area.left - 1 || b.top < area.top - 1 || b.right > area.right + 1 || b.bottom > area.bottom + 1;
                })
                .map(n => n.dataset.id);
            }),
          )
          .toEqual([]);
        for (const id of long) {
          const box = page.locator(`#drawing .n[data-id="${id}"]`),
            words = await box.locator('text').evaluateAll(l =>
              l.flatMap(t => (t.children.length ? [...t.children].map(c => c.textContent) : [t.textContent])).join(' '),
            );
          expect(words.replace(/\s+/g, ' ')).toContain(LONG_TITLES[id]);
          // each text between the sides of its box
          const outside = await box.evaluate(n => {
            const r = [...n.querySelectorAll('rect,path')]
              .map(e => e.getBoundingClientRect())
              .reduce((a, b) => (b.width > a.width ? b : a));
            return [...n.querySelectorAll('text')]
              .filter(t => t.getBoundingClientRect().left < r.left - 1 || t.getBoundingClientRect().right > r.right + 1)
              .map(t => t.textContent);
          });
          expect(outside, id).toEqual([]);
        }
      }
      // the credit is for who reads the text
      await expect(page.locator('#drawing')).not.toContainText(/Simon Brown|CC BY|c4model/);
    });

for (const style of ALL_STYLES)
  test(`the command line draws its three levels, with no text over a box or another text, in ${style}`, async ({ page }) => {
    for (const direction of ['auto', ...DIRECTIONS]) {
      const images = render(FILE, style, direction);
      expect(Object.keys(images)).toEqual(['banking-backend.svg', 'banking.svg', 'overview.svg']);
      for (const [name, svg] of Object.entries(images)) {
        const { crossings, ...defects } = await measure(page, svg);
        for (const [kind, found] of Object.entries(defects)) expect(found, `${name}, ${direction}, ${kind}`).toEqual([]);
        expect(svg).not.toMatch(/Simon Brown|CC BY|c4model/);
      }
    }
  });

test('the command line reads it with no error', () => {
  const { status, stderr } = cli(FILE, '--json');
  expect(stderr).toBe('');
  expect(status).toBe(0);
});
