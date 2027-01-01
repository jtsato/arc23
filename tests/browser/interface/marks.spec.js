// Not relying only on color: each state has a mark of its own, by shape, style of line or width.
import { test, expect, titleOf } from '../../helpers.js';

const TEXT = 'a = service "Alpha"\nb = database "Beta"\nc = queue "Gamma"\na -> b "Reads"\na --> c "Sends"';

// what a pseudo element draws
const drawn = (locator, pseudo) =>
  locator.evaluate((e, p) => {
    const s = getComputedStyle(e, p);
    return { content: s.content, left: s.borderLeftWidth, bottom: s.borderBottomWidth, display: s.display };
  }, pseudo);
const bar = async (locator, side = 'left') => {
  const s = await drawn(locator, '::before');
  return s.content !== 'none' && s[side] === '3px';
};

for (const scheme of ['light', 'dark']) {
  test.describe(`${scheme} theme`, () => {
    test.beforeEach(async ({ editor }) => {
      await editor.page.emulateMedia({ colorScheme: scheme });
      await editor.open(TEXT);
      const theme = editor.page.locator('#theme');
      if (!(await editor.page.locator('#canvas').getAttribute('class')).includes(scheme)) await theme.click();
      await expect(editor.page.locator('#canvas')).toHaveClass(new RegExp(scheme));
    });

    test('a line with an error has a "!" beside its number, and the status an alert icon', async ({ editor }) => {
      const line = editor.page.locator('#highlight .error'),
        icon = () => drawn(editor.status, '::before');
      expect((await icon()).content).toBe('none');
      await editor.write(TEXT + '\nx = nothing "X"');
      await expect(editor.status).toContainText('Line 6');
      // the line with the cursor is not marked: the mark comes when the cursor leaves it
      await expect(line).toHaveCount(0);
      await editor.page.keyboard.press('Control+Home');
      // the highlight is drawn again when the cursor moves: an element read in between has no style
      await expect.poll(async () => (await drawn(line, '::after')).content).toBe('"!"');
      expect((await icon()).content).toBe('""');
      expect((await icon()).display).toBe('inline-block');
      await editor.write(TEXT);
      await expect(line).toHaveCount(0);
      await expect(editor.page.locator('#highlight div').filter({ hasText: 'Alpha' })).toHaveCount(1);
      expect((await icon()).content).toBe('none');
    });

    test('the line of the selected box has a bar, without moving the text', async ({ editor }) => {
      const first = editor.page.locator('#highlight div').first(),
        at = () => first.evaluate(d => JSON.stringify(d.getBoundingClientRect()));
      const before = await at();
      expect((await drawn(first, '::after')).content).toBe('none');
      await editor.select('Alpha');
      await expect(first).toHaveClass('current');
      expect(await drawn(first, '::after')).toMatchObject({ content: '""', left: '3px' });
      expect(await at()).toBe(before);
      await editor.page.keyboard.press('Escape');
      expect((await drawn(first, '::after')).content).toBe('none');
    });

    test('the active tool has a bar, at the left and, on a narrow screen, under it', async ({ editor }) => {
      const select = editor.button('Select'),
        connect = editor.button('Connect'),
        more = editor.page.locator('#toolbar [data-tool=more]');
      await editor.useHand();
      expect(await bar(select)).toBe(false);
      await select.click();
      await expect(select).toHaveAttribute('aria-pressed', 'true');
      expect(await bar(select)).toBe(true);
      expect(await bar(connect)).toBe(false);
      await connect.click();
      expect(await bar(connect)).toBe(true);
      expect(await bar(select)).toBe(false);
      await more.click();
      expect(await bar(more)).toBe(true);
      await more.click();
      expect(await bar(more)).toBe(false);
      await editor.hideCode();
      await editor.page.setViewportSize({ width: 390, height: 780 });
      expect(await bar(connect, 'bottom')).toBe(true);
      expect(await bar(connect)).toBe(false);
    });

    test('the outline is solid when selected, double when found and dashed at the origin of a connection', async ({
      editor,
    }) => {
      const marks = name => editor.page.locator(`#overlay rect.mark-${name}`),
        dashes = l => l.evaluateAll(r => r.map(e => e.getAttribute('stroke-dasharray')));
      const none = async () => {
        for (const m of ['selected', 'found', 'link']) await expect(marks(m)).toHaveCount(0);
      };
      await none();
      await editor.select('Alpha');
      await expect(marks('selected')).toHaveCount(1);
      expect(await dashes(marks('selected'))).toEqual([null]);
      await editor.page.keyboard.press('Escape');
      await none();

      await editor.page.keyboard.press('Control+k');
      await editor.page.locator('#search-input').fill('Beta');
      await editor.page.keyboard.press('Enter');
      await expect(marks('found')).toHaveCount(2);
      expect(await dashes(marks('found'))).toEqual([null, null]);
      const widths = await marks('found').evaluateAll(r => r.map(e => +e.getAttribute('width')));
      // one inside the other, with room between the two lines
      expect(widths[1] - widths[0]).toBeGreaterThanOrEqual(12);
      await editor.drawing.click({ position: { x: 5, y: 300 } });
      await none();

      await editor.button('Connect').click();
      await editor.box('Alpha').click(await editor.point('Alpha'));
      await expect(marks('link')).toHaveCount(1);
      expect((await dashes(marks('link')))[0]).toBeTruthy();
      await editor.button('Select').click();
      await none();
    });

    // Ctrl+K, find Beta, Enter, and Tab to a box, the one found or another: the hands stay on the keyboard
    const findWithKeyboard = async (editor, reach = 'Beta') => {
      const { keyboard } = editor.page;
      await keyboard.press('Control+k');
      await editor.page.locator('#search-input').fill('Beta');
      await keyboard.press('Enter');
      await expect(editor.page.locator('#overlay rect.mark-found')).toHaveCount(2);
      for (let i = 0; i < 40; i++) {
        if (titleOf(await editor.page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === reach) return;
        // Tab in the code indents: after Esc it leaves the field
        if (await editor.code.evaluate(e => e === document.activeElement)) await keyboard.press('Escape');
        await keyboard.press('Tab');
      }
      throw new Error('Tab did not reach the box');
    };
    const counts = async editor =>
      Object.fromEntries(
        await Promise.all(
          ['selected', 'found', 'link'].map(async m => [m, await editor.page.locator(`#overlay rect.mark-${m}`).count()]),
        ),
      );

    test('a box found and then selected with the keyboard shows only that it is selected', async ({ editor }) => {
      await findWithKeyboard(editor);
      await editor.page.keyboard.press('Control+Enter');
      await expect(editor.panel).toBeVisible();
      expect(await counts(editor)).toEqual({ selected: 1, found: 0, link: 0 });
    });

    test('a box found and then chosen as the origin with the keyboard shows only the dashes', async ({ editor }) => {
      await findWithKeyboard(editor);
      await editor.page.keyboard.press('l');
      await editor.page.keyboard.press('Enter');
      expect(await counts(editor)).toEqual({ selected: 0, found: 0, link: 1 });
    });

    test('the mark of the search ends when another box is selected with the keyboard', async ({ editor }) => {
      await findWithKeyboard(editor, 'Alpha');
      await editor.page.keyboard.press('Control+Enter');
      await expect(editor.panel).toBeVisible();
      expect(await counts(editor)).toEqual({ selected: 1, found: 0, link: 0 });
    });

    test('the mark of the search ends when another box is chosen as origin with the keyboard', async ({ editor }) => {
      await findWithKeyboard(editor, 'Alpha');
      await editor.page.keyboard.press('l');
      await editor.page.keyboard.press('Enter');
      expect(await counts(editor)).toEqual({ selected: 0, found: 0, link: 1 });
    });

    test('a box both selected and the origin shows only the dashes', async ({ editor }) => {
      await editor.select('Alpha');
      // the one of the toolbar: the panel of the box has another
      await editor.page.locator('#toolbar [data-tool=connect]').click();
      await editor.box('Alpha').click(await editor.point('Alpha'));
      expect(await counts(editor)).toEqual({ selected: 0, found: 0, link: 1 });
    });

    test('a search for the box that is already the origin keeps its dashes', async ({ editor }) => {
      await editor.button('Connect').click();
      await editor.box('Beta').click(await editor.point('Beta'));
      await editor.page.keyboard.press('Control+k');
      await editor.page.locator('#search-input').fill('Beta');
      await editor.page.keyboard.press('Enter');
      await expect(editor.page.getByRole('dialog')).toHaveCount(0);
      expect(await counts(editor)).toEqual({ selected: 0, found: 0, link: 1 });
    });

    test('the icons and the dashed sample of the legend show on the panel, also after changing the theme', async ({
      editor,
    }) => {
      // relative luminance of an "rgb(r, g, b)"
      const light = rgb =>
        rgb
          .match(/\d+/g)
          .slice(0, 3)
          .map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const measure = () =>
        editor.page.locator('#legend').evaluate(l => ({
          panel: getComputedStyle(l).backgroundColor,
          marks: [...l.querySelectorAll('#legend-items svg')]
            .map(s => getComputedStyle(s).stroke)
            .concat(getComputedStyle(l.querySelector('i.dashed')).borderTopColor),
        }));
      for (let i = 0; i < 2; i++) {
        const { panel, marks } = await measure();
        expect(marks).toHaveLength(4);
        for (const mark of marks) {
          const [low, high] = [light(mark), light(panel)].sort((a, b) => a - b);
          expect((high + 0.05) / (low + 0.05), `${mark} on ${panel}`).toBeGreaterThanOrEqual(3);
        }
        // the other theme, of the panel and of the drawing
        await editor.page.locator('#theme').click();
      }
    });

    test('the marked result of the search has a bar', async ({ editor }) => {
      await editor.page.keyboard.press('Control+k');
      const results = editor.page.getByRole('option');
      await expect(results).toHaveCount(3);
      expect(await bar(results.nth(0))).toBe(true);
      expect(await bar(results.nth(1))).toBe(false);
      await editor.page.keyboard.press('ArrowDown');
      expect(await bar(results.nth(0))).toBe(false);
      expect(await bar(results.nth(1))).toBe(true);
    });

    test('the legend has the icons of each role and a sample of the asynchronous arrow', async ({ editor }) => {
      const legend = editor.page.locator('#legend-items');
      await expect(legend.getByRole('img', { name: 'Database', exact: true })).toBeVisible();
      await expect(legend.getByRole('img', { name: 'Queue', exact: true })).toBeVisible();
      await expect(legend).toContainText('Asynchronous');
      expect(await legend.locator('i.dashed').evaluate(i => getComputedStyle(i).borderTopStyle)).toBe('dashed');
      await editor.write(TEXT.replace('-->', '->'));
      await expect(legend).not.toContainText('Asynchronous');
      await expect(legend.locator('i.dashed')).toHaveCount(0);
    });
  });
}

test('the bars stay with forced colors, and the legend is translated', async ({ editor }) => {
  await editor.page.emulateMedia({ forcedColors: 'active' });
  await editor.open(TEXT);
  await editor.button('Select').click();
  expect(await bar(editor.button('Select'))).toBe(true);
  await editor.page.locator('#menu-button').click();
  await editor.page.locator('#menu-preferences').click();
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(editor.page.locator('#legend-items')).toContainText('Assíncrona');
});
