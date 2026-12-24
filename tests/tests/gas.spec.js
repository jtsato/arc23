// The copy for Apps Script, inside a frame with the same restrictions that Google uses. It does not replace publishing and checking there.
import { test as base, expect } from 'playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { TOOL, model } from '../helpers.js';

const test = base.extend({
  app: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const serve = f =>
      new Promise(r => {
        const s = http
          .createServer((_, q) => {
            q.setHeader('content-type', 'text/html; charset=utf-8');
            q.end(f());
          })
          .listen(0, '127.0.0.1', () => r(s));
      });
    const inner = await serve(() => fs.readFileSync(path.join(TOOL, 'gas/index.html')));
    const outer = await serve(
      () =>
        `<body style="margin:0"><iframe name="app" src="http://localhost:${inner.address().port}/" sandbox="allow-same-origin allow-forms allow-scripts allow-popups allow-downloads allow-modals" style="border:0;width:100vw;height:100vh"></iframe>`,
    );
    await page.goto(`http://127.0.0.1:${outer.address().port}/`);
    const f = page.frame('app');
    await f.waitForSelector('#drawing .n');
    await f.getByRole('button', { name: 'Show code' }).click();
    await use(f);
    expect(errors).toEqual([]);
    inner.close();
    outer.close();
  },
});

test('opens with the whole example, edits and saves', async ({ app, page }) => {
  const c = app.getByRole('textbox', { name: 'Model code' });
  expect(await c.inputValue()).toContain('   // made-up example\n\n// Box:');
  await c.fill(model('cycle'));
  await expect(app.getByRole('heading', { level: 1 })).toHaveText('Cycle');
  await page.reload();
  await expect
    .poll(async () => {
      const f = page.frame('app');
      return (
        f &&
        f
          .locator('#source')
          .inputValue()
          .catch(() => '')
      );
    })
    .toBe(model('cycle'));
});

test('copies and downloads', async ({ app, page }) => {
  await app.getByRole('textbox', { name: 'Model code' }).fill(model('cycle'));
  await page.waitForTimeout(260);
  await app.getByRole('button', { name: 'Menu' }).click();
  await app.getByRole('menuitem', { name: 'Export' }).click();
  await app.getByRole('menuitem', { name: 'Copy model code' }).click();
  await expect(app.locator('#toast')).toHaveText('Code copied.');
  const d = page.waitForEvent('download');
  await app.getByRole('button', { name: 'Menu' }).click();
  await app.getByRole('menuitem', { name: /^Save model/ }).click();
  expect(fs.readFileSync(await (await d).path(), 'utf8')).toBe(model('cycle'));
});

test('has no // inside template texts, which Google takes as a comment', () => {
  const h = fs.readFileSync(path.join(TOOL, 'gas/index.html'), 'utf8');
  for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) expect(m[1]).not.toContain('//');
});
