import { test, expect } from '../helpers.js';

async function open(editor) {
  await editor.open('a = system "A"');
  await editor.page.clock.install();
  await editor.page.clock.pauseAt(await editor.page.evaluate(() => Date.now() + 1000));
}
const run = (editor, ms) => editor.page.clock.runFor(ms);
const errors = editor => editor.page.locator('#highlight > .error');

test('drawing and errors wait independently after typing', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('a = system "B"');
  await run(editor, 249);
  await expect(editor.box('A')).toBeVisible();
  await run(editor, 1);
  await expect(editor.box('B')).toBeVisible();
  await editor.code.fill('a =');
  await run(editor, 499);
  await expect(editor.status).not.toHaveClass(/error/);
  await run(editor, 1);
  await expect(editor.status).toHaveClass(/error/);
  await expect(errors(editor)).toHaveCount(0);
  await editor.code.blur();
  await expect(errors(editor)).toHaveCount(1);
});

test('the line is marked as soon as the cursor leaves it, with the focus still in the code', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  await editor.code.fill('a = system "A"\nbroken');
  await run(editor, 500);
  await expect(editor.status).toHaveClass(/error/);
  await expect(errors(editor)).toHaveCount(0);
  await editor.page.keyboard.press('ArrowUp');
  await expect(errors(editor)).toHaveCount(1);
  await editor.page.keyboard.press('ArrowDown');
  await expect(errors(editor)).toHaveCount(0);
  await editor.code.click({ position: { x: 20, y: 14 } });
  await expect(errors(editor)).toHaveCount(1);
  await expect(editor.code).toBeFocused();
});

test('a persistent error follows its line without repeated live announcements', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('broken\na = system "A"');
  await run(editor, 500);
  await expect(errors(editor)).toHaveCount(1);
  await editor.status.evaluate(el => {
    window.statusChanges = 0;
    new MutationObserver(() => window.statusChanges++).observe(el, { childList: true, characterData: true, subtree: true });
  });
  await editor.code.fill('\nbroken\na = system "A"');
  await expect(errors(editor)).toHaveCount(1);
  await expect(editor.page.locator('#highlight > div').nth(1)).toHaveClass('error');
  await run(editor, 250);
  expect(await editor.page.evaluate(() => window.statusChanges)).toBe(0);
  await editor.code.fill('\nbroken\na = system "AB"');
  await run(editor, 250);
  expect(await editor.page.evaluate(() => window.statusChanges)).toBe(0);
  await run(editor, 250);
  expect(await editor.page.evaluate(() => window.statusChanges)).toBe(1);
  await editor.code.fill('\nbroken\na = system "ABC"');
  await run(editor, 500);
  expect(await editor.page.evaluate(() => window.statusChanges)).toBe(1);
  await editor.code.fill('\na = system "AB"');
  await expect(errors(editor)).toHaveCount(0);
});

test('typing again cancels pending error and drawing updates', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('bad');
  await run(editor, 200);
  await editor.code.fill('a = system "B"');
  await run(editor, 249);
  await expect(editor.box('A')).toBeVisible();
  await run(editor, 1);
  await expect(editor.box('B')).toBeVisible();
  await run(editor, 500);
  await expect(editor.status).not.toHaveClass(/error/);
});


test('cursor movement hides and immediately restores a persistent error', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('broken\na = system "A"');
  await run(editor, 500);
  await expect(errors(editor)).toHaveCount(1);
  await editor.code.evaluate(el => { el.setSelectionRange(0, 0); el.dispatchEvent(new Event('select')); });
  await expect(errors(editor)).toHaveCount(0);
  await editor.code.evaluate(el => { el.setSelectionRange(el.value.length, el.value.length); el.dispatchEvent(new Event('select')); });
  await expect(errors(editor)).toHaveCount(1);
});

test('change cloud checks validity before the error is shown', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('api = cloudrun "API"\nbroken');
  await editor.button('Menu').click();
  await expect(editor.page.locator('#menu-cloud')).toBeDisabled();
  await expect(editor.status).not.toHaveClass(/error/);
});


test('diagram only opens code only after the error wait', async ({ editor }) => {
  await open(editor);
  await editor.page.locator('#screen-diagram').click();
  await editor.code.evaluate(el => { el.value = 'bad'; el.dispatchEvent(new Event('input')); });
  await run(editor, 499);
  await expect(editor.page.locator('#screen-diagram')).toHaveAttribute('aria-pressed', 'true');
  await run(editor, 1);
  await expect(editor.page.locator('#screen-both')).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.status).toHaveClass(/error/);
});

test('download warns of invalid text during the error wait', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('broken');
  await editor.button('Menu').click();
  const downloaded = editor.page.waitForEvent('download');
  await editor.page.locator('#menu-download').click();
  await downloaded;
  await expect(editor.toast).toContainText('error on line 1');
});


test('a persistent marker moves when the first error changes', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('first\nsecond\na = system "A"');
  await run(editor, 500);
  await expect(editor.page.locator('#highlight > div').nth(0)).toHaveClass('error');
  await editor.code.fill('// fixed\nsecond\na = system "A"');
  await expect(editor.page.locator('#highlight > div').nth(1)).toHaveClass('error');
  await expect(errors(editor)).toHaveCount(1);
});


test('a blocked diagram edit does not restart the error wait', async ({ editor }) => {
  await open(editor);
  await editor.generic();
  await editor.code.fill('broken');
  await run(editor, 200);
  await editor.button('Person').click();
  await run(editor, 299);
  await expect(editor.status).not.toHaveClass(/error/);
  await run(editor, 1);
  await expect(editor.status).toHaveClass(/error/);
});
