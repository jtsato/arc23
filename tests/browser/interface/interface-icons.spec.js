// The icons that editor.html asks for by name.
import { test, expect } from '../../helpers.js';

test('the page never has a button waiting for its icon', async ({ editor }) => {
  // looks after each part of the page that the browser reads, before anything can be painted
  await editor.page.addInitScript(() => {
    window.waiting_ = [];
    window.looks_ = 0;
    new MutationObserver(() => {
      window.looks_++;
      window.waiting_.push(...[...document.querySelectorAll('ui-icon')].map(i => i.getAttribute('name')));
    }).observe(document, { childList: true, subtree: true });
  });
  await editor.open();
  expect(await editor.page.evaluate(() => window.looks_)).toBeGreaterThan(5);
  expect(await editor.page.evaluate(() => window.waiting_)).toEqual([]);
  for (const id of ['menu-button', 'find', 'screen-code', 'screen-both', 'screen-diagram', 'format', 'undo', 'redo', 'zoom-out', 'zoom-in', 'help'])
    await expect(editor.page.locator(`#${id} > svg.icon[aria-hidden="true"] > *`).first(), id).toBeAttached();
  await expect(editor.page.locator('#style-menu [data-style] > svg')).toHaveCount(3);
});
