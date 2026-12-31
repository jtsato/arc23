// What the two checks of the site share: check.js, before it is published, and smoke.js, after it.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// the one of the browser tests, so that there is a single version of it to keep
export const { chromium } = createRequire(path.join(HERE, '../tests/package.json'))('playwright');

// what the page has to show comes from the source, and not from the built file
export const Arc23 = createRequire(import.meta.url)('../src/src/index.js');

export const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// a person who opens the site with nothing saved in it but that the tour was seen, or it would be over what is checked. Every error of the page goes to `failures`
export const newVisitor = async (browser, failures) => {
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  context.setDefaultTimeout(15_000);
  await context.addInitScript(() => {
    try {
      localStorage.setItem('tour-v1', 'seen');
    } catch {}
  });
  context.on('weberror', e => failures.push(`JavaScript error: ${e.error().message}`));
  context.on('console', m => m.type() === 'error' && failures.push(`error in the console: ${m.text()}`));
  return context;
};

export const boxesOf = async page => {
  await page
    .locator('#drawing .n')
    .first()
    .waitFor()
    .catch(e => {
      throw new Error(`the drawing shows no box (${e.message.split('\n')[0]})`);
    });
  return page.locator('#drawing .n').evaluateAll(l => l.map(n => n.dataset.id));
};

export const arrowsOf = page => page.locator('#drawing .g').count();

// The boxes and the number of arrows of the first drawing, as the editor of this folder shows them. Which drawing it is,
// only the editor knows
export const expectedDrawing = async browser => {
  const failures = [],
    context = await newVisitor(browser, failures);
  try {
    const page = await context.newPage();
    await page.goto(pathToFileURL(path.join(HERE, '../src/editor.html')).href);
    const boxes = await boxesOf(page),
      arrows = await arrowsOf(page);
    if (failures.length) throw new Error(failures.join('; '));
    return { boxes, arrows };
  } catch (e) {
    throw new Error(`src/editor.html does not open: ${e.message}`);
  } finally {
    await context.close();
  }
};

// opens the Menu, and leaves it open
export const menuVersion = async page => {
  await page.locator('#menu-button').click();
  return page.locator('#version').innerText();
};
