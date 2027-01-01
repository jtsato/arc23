// The example of the always-on agent, from the Menu: its name and its icon, and its levels whole on a wide screen and on a phone.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, EXAMPLES, TOOL } from '../../helpers.js';

const PAGE = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  TEXT = fs.readFileSync(path.join(EXAMPLES, 'always-on-agent.arc'), 'utf8').replace(/\r\n/g, '\n');

for (const [language, examples, name, opened] of [
  ['en', 'Examples', 'Always-on agent', 'Always-on agent example opened.'],
  ['pt', 'Exemplos', 'Agente sempre ativo', 'Exemplo de agente sempre ativo aberto.'],
])
  test(`it is in the Menu, with an icon of its own, in ${language}`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await page.addInitScript(l => localStorage.setItem('language-v1', l), language);
    await page.goto(PAGE);
    await page.locator('#menu-button').click();
    await page.getByRole('menuitem', { name: examples, exact: true }).click();
    const icons = await page.locator('#examples [data-example] svg').evaluateAll(l => l.map(s => s.innerHTML));
    expect(icons).toHaveLength(4);
    expect(new Set(icons).size).toBe(4);
    await page.getByRole('menuitem', { name, exact: true }).click();
    await expect(editor.toast).toContainText(opened);
    await expect(editor.code).toHaveValue(TEXT);
  });

for (const width of [1280, 390])
  for (const style of ['sketch', 'c4', 'c4-classic'])
    test(`every level of it fits the screen, in ${style}, at ${width}`, async ({ editor }) => {
      const { page } = editor;
      await page.setViewportSize({ width, height: 800 });
      await editor.open('title "Mine"\n', { style });
      await page.locator('#menu-button').click();
      await page.locator('#menu-examples').click();
      await page.locator('[data-example="always-on-agent"]').click();
      await page.locator('#screen-diagram').click();
      for (const [level, count] of [
        ['', 5],
        ['agent', 14],
        ['agent.run', 10],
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
      }
    });
