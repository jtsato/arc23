// The names for whoever uses the voice or a screen reader: the one of a box and the one of the zoom have what is seen in them.
import { test, expect } from '../../helpers.js';

const LONG = 'International Payment Processing and Daily Reconciliation Platform',
  // too long even for the smallest letters of C4, where it ends in an ellipsis
  ENDLESS = Array.from({ length: 12 }, (_, i) => `Reconciliation${i}`).join(' '),
  MODEL = `title "Names"
ana = person "Ana & 'Bia'" "Buys, pays and asks for help"
long = system "${LONG}" "Receives, validates, converts and settles payments in several currencies, with daily reconciliation" {
  one = service "One" "Does it" "Node.js"
  two = database "Two" "" "PostgreSQL 16"
  three = web "Three"
}
endless = system "${ENDLESS}" "What it solves" {
  only = service "Only"
}
empty = system "Nothing yet" "Someday" {
}
ana -> long "Uses the"
long -> endless "Calls the"
`,
  // what WCAG 2.5.3 and Lighthouse compare: the words, without the signs
  words = s =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();

const boxes = editor =>
  editor.drawing.locator('.n').evaluateAll(l =>
    l.map(box => ({
      id: box.dataset.id,
      name: box.getAttribute('aria-label'),
      // the frame of an empty level has its name outside the box that the page puts over it
      lines: [...(box.matches('.level-box') ? [document.querySelector('#drawing > text')] : []), ...box.querySelectorAll('text')].flatMap(t => [...(t.children.length ? t.children : [t])].map(e => e.textContent)).filter(Boolean),
    })),
  );

const check = async (editor, titles) => {
  const all = await boxes(editor);
  expect(all.map(b => b.id).sort()).toEqual(Object.keys(titles).sort());
  for (const { id, name, lines } of all) {
    const title = titles[id],
      // the title whole, in the place of the lines of it that end in an ellipsis
      cut = lines.findIndex((l, i) => l.endsWith('…') && title.startsWith(lines.slice(0, i + 1).join(' ').slice(0, -1))),
      seen = cut < 0 ? lines : [title, ...lines.slice(cut + 1)];
    expect(name.startsWith(title), `${id}: ${name}`).toBe(true);
    // all that is seen, in its order, and nothing else: not said twice
    expect(words(name), id).toBe(words(seen.join(' ')));
    // a pause after the title
    if (seen.join(' ') !== title) expect(name.slice(title.length, title.length + 2), id).toBe(', ');
  }
  return all;
};

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const language of ['en', 'pt'])
    test(`the name of a box has the texts seen in it, in ${style}, in ${language}`, { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor;
      await editor.open(MODEL, { style });
      await page.locator('#menu-button').click();
      await page.locator('#menu-preferences').click();
      await page.locator(`#preferences [data-language=${language}]`).click();
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      const all = await check(editor, { ana: "Ana & 'Bia'", long: LONG, endless: ENDLESS, empty: 'Nothing yet' });
      // the models have what they are here for
      const linesOf = id => all.find(b => b.id === id).lines;
      expect(linesOf('long').at(-1)).toMatch(/3/);
      expect(linesOf('endless').at(-1)).toMatch(/1/);
      if (style !== 'sketch') {
        expect(linesOf('long')[0]).not.toBe(LONG);
        expect(linesOf('endless').some(l => l.endsWith('…'))).toBe(true);
        expect(linesOf('ana')).toContain('[Person]');
      }
      // an invitation to open is said apart from the description
      expect(all.find(b => b.id === 'long').name.endsWith(', ' + linesOf('long').at(-1))).toBe(true);

      await page.locator('.n[data-id=long]').press('Enter');
      await expect(page.locator('.n[data-id="long.one"]')).toBeVisible();
      await check(editor, { 'long.one': 'One', 'long.two': 'Two', 'long.three': 'Three', ana: "Ana & 'Bia'", endless: ENDLESS });
      // the frame of an empty level is a box too
      await page.locator('#levels .level-step').first().click();
      await page.locator('.n[data-id=empty]').press('Enter');
      await expect(page.locator('.level-box')).toBeVisible();
      await check(editor, { empty: 'Nothing yet' });
    });

test('the name of the zoom has its percentage, always the one that is seen', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor,
    zoom = page.locator('#zoom-level'),
    named = async label => {
      const percent = (await zoom.textContent()).trim();
      expect(percent).toMatch(/^\d+%$/);
      await expect(zoom).toHaveAccessibleName(`${label}: ${percent}`);
      // the title says the same, so that it is not read again after the name
      await expect(zoom).toHaveAttribute('title', `${label}: ${percent}`);
      return percent;
    };
  await editor.open(MODEL);
  await editor.waitDrawing();
  const first = await named('Zoom options');
  await page.locator('#zoom-in').click();
  await expect(zoom).not.toHaveText(first);
  await expect(zoom).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(async () => (await zoom.getAttribute('aria-label')) === `Zoom options: ${(await zoom.textContent()).trim()}`).toBe(true);
  await page.locator('#menu-button').click();
  await page.locator('#menu-preferences').click();
  await page.locator('#preferences [data-language=pt]').click();
  await page.keyboard.press('Escape');
  await named('Opções de zoom');
});
