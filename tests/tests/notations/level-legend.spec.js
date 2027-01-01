// The legend of a level with nothing inside, on the screen, in the PNG and in the copies: in C4 it has the system of the frame,
// whose color the frame has, and only what is drawn is in it.
import { test, expect, TOOL } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

// the empty level is the only one of its role, of its shape, of its system and of its C4 Classic level
const EMPTY =
  'a = system "Alpha" {\n  store = database "Store"\n}\nx = external "Outside"\nx -> a.store "Reads from the"\n';
// with a box inside
const FILLED =
  'a = system "Alpha" {\n  store = database "Store" {\n    w = service "Worker"\n  }\n}\nx = external "Outside"\nx -> a.store "Reads from the"\n';
// the same level with nothing around it also has a legend
const ALONE = 'a = system "Alpha" {\n  store = database "Store"\n}\n';

const CASES = [
  {
    style: 'Sketch',
    button: ['Sketch'],
    empty: ['External'],
    filled: ['Compute', 'External'],
    alone: [],
    // names of the images only: the shapes and the arrow of C4
    drawn: [],
  },
  {
    style: 'C4',
    button: ['C4 Model'],
    empty: ['Alpha', 'Outside'],
    filled: ['Alpha', 'Outside'],
    alone: ['Alpha'],
    drawn: ['Software system'],
  },
  {
    style: 'C4 Classic',
    button: ['C4 Model', 'C4 Model Classic'],
    empty: ['Person', 'Software System', 'Container', 'Component', 'External System'],
    filled: ['Person', 'Software System', 'Container', 'Component', 'External System'],
    alone: ['Person', 'Software System', 'Container', 'Component', 'External System'],
    drawn: [],
  },
];

const onScreen = editor => editor.page.locator('#legend-items > span').allTextContents();

const goTo = async (editor, level) => {
  await editor.page.evaluate(level => Arc23.editor.goTo(level), level);
  await expect(editor.page.locator('#levels [aria-current="page"]')).not.toHaveAttribute('data-level', '');
};

const open = async (editor, text, button, level) => {
  await editor.open(text);
  for (const name of button) await editor.setStyle({ Sketch: 'sketch', 'C4 Model': 'c4', 'C4 Model Classic': 'c4-classic' }[name]);
  await goTo(editor, level);
};

// the names in the legend of both copies
const copied = editor =>
  editor.page.evaluate(() => {
    const excalidraw = JSON.parse(Arc23.EXPORT_LIST.find(x => x.id === 'excalidraw').copy(Arc23.editor.state))
        .elements.filter(e => e.type === 'text' && e.groupIds.some(g => g.endsWith('legend')))
        .map(e => e.text),
      xml = new DOMParser().parseFromString(Arc23.EXPORT_LIST.find(x => x.id === 'drawio').copy(Arc23.editor.state), 'text/xml'),
      // in C4 Classic, the legend is a table, with the cells in its rows
      drawio = [...xml.querySelectorAll('mxCell[parent^="legend"]')]
        .map(c => new DOMParser().parseFromString(c.getAttribute('value') || '', 'text/html').body.textContent)
        .filter(Boolean);
    return { excalidraw, drawio };
  });

// Downloads the PNG and gives the texts of the SVG that the browser turned into it
const pngTexts = async editor => {
  await editor.page.evaluate(() => {
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      get: src.get,
      set(value) {
        if (value.startsWith('data:image/svg')) window.drawnSvg = decodeURIComponent(value.split(',')[1]);
        src.set.call(this, value);
      },
    });
  });
  const download = editor.page.waitForEvent('download');
  await editor.menu('Export', 'PNG image');
  expect(fs.statSync(await (await download).path()).size).toBeGreaterThan(1000);
  return editor.page.evaluate(() =>
    [...new DOMParser().parseFromString(window.drawnSvg, 'image/svg+xml').querySelectorAll('text')].map(
      t => t.textContent,
    ),
  );
};

for (const { style, button, empty, filled, alone, drawn } of CASES) {
  test(`an empty level has its legend on the screen, in ${style}`, async ({ editor }) => {
    await open(editor, EMPTY, button, 'a.store');
    expect((await onScreen(editor)).sort()).toEqual([...empty].sort());
  });

  test(`an empty level has its legend in the PNG, in ${style}`, async ({ editor }) => {
    await open(editor, EMPTY, button, 'a.store');
    const texts = await pngTexts(editor);
    for (const name of [...empty, ...drawn]) expect(texts).toContain(name);
  });

  test(`an empty level has its legend in both copies, in ${style}`, async ({ editor }) => {
    await open(editor, EMPTY, button, 'a.store');
    const { excalidraw, drawio } = await copied(editor);
    for (const names of [excalidraw, drawio])
      for (const name of [...empty, ...drawn])
        // the name that the library of draw.io gives to it
        expect(names).toContain(names === drawio && style === 'C4 Classic' ? name.replace(/^External S/, 'External Software S') : name);
  });

  test(`an empty level with nothing around has in the legend only what it shows, and then the box inside, in ${style}`, async ({
    editor,
  }) => {
    await open(editor, ALONE, button, 'a.store');
    // as in a drawing with nothing in it, there is no legend without items
    await expect(editor.page.locator('#legend')).toBeVisible({ visible: alone.length > 0 });
    expect(await onScreen(editor)).toEqual(alone);
    await editor.write(FILLED);
    await expect.poll(async () => (await onScreen(editor)).sort()).toEqual([...filled].sort());
  });
}

test('at Accounts > Ledger of the digital bank, the legend has the role of the Ledger', async ({ editor }) => {
  const bank = fs.readFileSync(path.join(TOOL, 'example', 'digital-bank.arc'), 'utf8');
  await open(editor, bank, ['Sketch'], 'bank.accounts.ledger');
  expect(await onScreen(editor)).toEqual(expect.arrayContaining(['Entry', 'Compute', 'Data']));
});
