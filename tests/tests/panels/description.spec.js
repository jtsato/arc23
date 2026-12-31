// The description in the properties is as tall as its text, with nothing left over and nothing to scroll inside it.
// With the scroll bars that a person sees, which Playwright hides in Chromium: they take width from the text
import { test, expect } from '../../helpers.js';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const LONG = 'Receives the orders of the shop, checks the payment with the bank and tells the storage what to send, to whom and when. '.repeat(8);
const model = description => `api = service "API" "${description}" "Node"\n`;
const field = editor => editor.panel.getByRole('textbox', { name: 'Description', exact: true });

// the text in a block of the same width and letters: the longest start of `long` with that many lines, or the lines of what
// is in the field. The last line is full, so any width lost gives one more
const inBlock = (editor, long = '', wanted = 0) =>
  field(editor).evaluate((area, [long, wanted]) => {
    const look = getComputedStyle(area),
      px = k => parseFloat(look[k]),
      block = document.createElement('div');
    block.style.cssText = `position: absolute; visibility: hidden; white-space: pre-wrap; overflow-wrap: break-word; font: ${look.font}`;
    block.style.width = area.getBoundingClientRect().width - px('paddingLeft') - px('paddingRight') - px('borderLeftWidth') - px('borderRightWidth') + 'px';
    document.body.append(block);
    const lines = text => {
      block.textContent = text;
      return Math.round(block.getBoundingClientRect().height / px('lineHeight'));
    };
    let end = long.length;
    if (wanted) while (lines(long.slice(0, end).trim()) > wanted) end--;
    const found = wanted ? long.slice(0, end).trim() : lines(area.value);
    block.remove();
    return found;
  }, [long, wanted]);

// how many lines fit in the field, and what is left to scroll
const shown = editor =>
  field(editor).evaluate(area => {
    const look = getComputedStyle(area),
      px = k => parseFloat(look[k]),
      free = area.getBoundingClientRect().height - px('paddingTop') - px('paddingBottom') - px('borderTopWidth') - px('borderBottomWidth');
    return { lines: Math.round((free / px('lineHeight')) * 10) / 10, scroll: area.scrollHeight - area.clientHeight };
  });

const isWhole = async editor => {
  await expect(async () => expect(await shown(editor)).toEqual({ lines: await inBlock(editor), scroll: 0 })).toPass({ timeout: 5000 });
  return inBlock(editor);
};

const openBox = async (editor, description) => {
  await editor.write(model(description));
  await editor.hideCode();
  await editor.select('API');
};
const close = async editor => {
  await field(editor).press('Escape');
  await expect(editor.panel).toBeHidden();
};

for (const [name, viewport] of [['wide', { width: 1440, height: 900 }], ['narrow', { width: 390, height: 844 }]])
  test.describe(`${name} screen`, () => {
    test.use({ viewport });

    for (const lines of [1, 2, 6, 12])
      test(`${lines} ${lines === 1 ? 'line' : 'lines'} of text: the field has that height, when typing and when opening`, { tag: '@browsers' }, async ({ editor }) => {
        await editor.open();
        await openBox(editor, 'x');
        const text = await inBlock(editor, LONG, lines);
        // the field takes 140 letters, and the code any number
        await field(editor).fill('');
        await field(editor).pressSequentially(text.slice(0, 140));
        await expect(field(editor)).toHaveValue(text.slice(0, 140));
        await isWhole(editor);
        await close(editor);

        await openBox(editor, text);
        await expect(field(editor)).toHaveValue(text);
        // more only when the scroll bar of the panel leaves less width
        expect(await isWhole(editor)).toBeGreaterThanOrEqual(lines);
      });
  });

test('the scroll bar that the panel gets with a long description does not cut its last line', async ({ editor }) => {
  await editor.open();
  await openBox(editor, 'x');
  const text = await inBlock(editor, LONG, 6);
  await close(editor);
  const bars = new Set();
  for (let height = 560; height <= 860; height += 20) {
    await editor.page.setViewportSize({ width: 1440, height });
    await openBox(editor, text);
    // what the panel does in the frames after it opens
    await editor.page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
    expect(await shown(editor), `screen of ${height}`).toEqual({ lines: await inBlock(editor), scroll: 0 });
    bars.add(await editor.page.locator('#panel').evaluate(p => p.offsetWidth - p.clientWidth > 2));
    await close(editor);
  }
  expect(bars, 'with the scroll bar and without it').toEqual(new Set([true, false]));
});
