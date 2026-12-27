// The page opens with no JavaScript error: not one of syntax in a script, and not one while it starts.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TOOL } from '../../helpers.js';

// what the browser may already hold from another visit
const VISITS = {
  'for the first time': {},
  'again in the Sketch style': { 'estilo-v1': 'sketch', 'tema-v1': 'light', 'language-v1': 'en' },
  'again in the C4 Model style and the dark theme': { 'estilo-v1': 'c4', 'tema-v1': 'dark' },
  'again in the C4 Classic style and in Portuguese': { 'estilo-v1': 'c4-classic', 'language-v1': 'pt' },
};

for (const [visit, saved] of Object.entries(VISITS))
  test(`opens ${visit} with no JavaScript error`, { tag: '@browsers' }, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(saved => {
      for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
    }, saved);
    await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
    // what runs one frame after the load counts too
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(errors, 'errors in the page').toEqual([]);
    // and the example is drawn, so the page went all the way
    await expect(page.locator('#drawing .n').first()).toBeVisible();
  });
