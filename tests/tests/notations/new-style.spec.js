// A style that does not exist, added to a copy of the tool with only its file and its line in the page and in the list of
// Node. It is in the menu, draws the level with its legend and goes to the image and to both copies, by their generic
// translation.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, newFolder, TOOL } from '../../helpers.js';

// the same one of the test of src
const BLUEPRINT = fs.readFileSync(path.join(TOOL, 'style.fixture.js'), 'utf8');

const MODEL = `u = person "User"
s = system "Shop" {
  a = service "API" "Sells" "Java"
  b = database "Data"
  a -> b "Reads" "SQL"
}
u --> s.a "Buys"
`;

// a copy of the tool with one more style, after the file of another one in the page
function toolWith(name, code, after) {
  const folder = newFolder(),
    edit = (file, f) => fs.writeFileSync(path.join(folder, file), f(fs.readFileSync(path.join(folder, file), 'utf8')));
  for (const f of ['editor.html', 'colors.js', 'clouds.js', 'src'])
    fs.cpSync(path.join(TOOL, f), path.join(folder, f), { recursive: true });
  fs.mkdirSync(path.join(folder, 'src/notations', name));
  fs.writeFileSync(path.join(folder, 'src/notations', name, 'style.js'), code);
  edit('editor.html', t => t.replace(`<script src="src/notations/${after}/style.js"></script>`, `$&\n    <script src="src/notations/${name}/style.js"></script>`));
  edit('src/index.js', t => t.replace(`'notations/${after}/style',`, `$& 'notations/${name}/style',`));
  return pathToFileURL(path.join(folder, 'editor.html')).href;
}

// the cells of a copy to draw.io, with the text of each one as it is read
const cellsOf = (page, xml) =>
  page.evaluate(xml => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml'),
      plain = html => new DOMParser().parseFromString(html, 'text/html').body.textContent;
    if (doc.querySelector('parsererror')) return null;
    return [...doc.querySelectorAll('mxCell')].map(c => {
      const g = c.querySelector('mxGeometry');
      return {
        id: c.id,
        text: plain(c.getAttribute('value') || ''),
        style: c.getAttribute('style') || '',
        ends: [c.getAttribute('source'), c.getAttribute('target')],
        parent: c.getAttribute('parent'),
        at: ['x', 'y', 'width', 'height'].map(k => +g?.getAttribute(k)),
      };
    });
  }, xml);

test('a new style is in the menu, in the drawing, in the image and in both copies', async ({ editor }) => {
  const { page } = editor,
    url = toolWith('blueprint', BLUEPRINT, 'sketch'),
    errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await editor.open(MODEL, { url });

  // the menu, in the place its file says
  await page.locator('#style-button').click();
  await expect(page.locator('#style-menu [data-style]')).toHaveText(['Sketch', 'Blueprint', 'C4 Model', 'C4 Model Classic']);
  await page.getByRole('menuitemradio', { name: 'Blueprint' }).click();
  await expect(page.locator('#style-button')).toHaveAccessibleName('Drawing style: Blueprint');

  // the drawing and its legend, also when the page opens again
  await page.reload();
  await expect(page.locator('#style-button')).toContainText('Blueprint');
  await editor.showCode();
  await editor.write(MODEL);
  await page.evaluate(() => Arc23.editor.goTo('s'));
  await expect(editor.box('API')).toBeVisible();
  await expect(page.locator('#legend-items > span')).toHaveText(['Plan service', 'Plan other']);
  await expect(page.locator('#drawing')).toHaveCSS('font-family', 'monospace');

  // the image
  const download = page.waitForEvent('download');
  await editor.menu('Export', 'PNG image');
  const image = fs.readFileSync(await (await download).path());
  expect(image.subarray(1, 4).toString()).toBe('PNG');
  const corner = await page.evaluate(async base64 => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + base64;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
    c.drawImage(img, 0, 0);
    return [...c.getImageData(2, 2, 1, 1).data];
  }, image.toString('base64'));
  expect(corner).toEqual([253, 253, 245, 255]);

  // both copies: the boxes in the colors of the style, the frame with its title, the arrows and the legend
  await editor.menu('Export', 'Copy to Excalidraw');
  await expect(editor.toast).toBeVisible();
  const { elements } = JSON.parse(await editor.copied()),
    texts = elements.filter(e => e.type === 'text').map(e => e.text);
  for (const text of ['Shop', 'API', '[Java]\nSells', 'Data', 'User', 'Reads\n[SQL]', 'Buys', 'Plan service', 'Plan other'])
    expect(texts).toContain(text);
  const arrows = elements.filter(e => e.type === 'arrow');
  expect(arrows).toHaveLength(2);
  for (const a of arrows) {
    expect(a.strokeColor).toBe('#333344');
    for (const end of [a.startBinding, a.endBinding]) expect(elements.some(e => e.id === end.elementId)).toBe(true);
  }
  expect(arrows.map(a => a.strokeStyle).sort()).toEqual(['dashed', 'solid']);
  expect(elements.filter(e => e.type === 'rectangle' && e.strokeColor === '#0a5c8a' && e.backgroundColor === '#fdfdf5')).toHaveLength(1);

  await editor.menu('Export', 'Copy to draw.io');
  await expect.poll(() => editor.copied()).toContain('<mxGraphModel');
  const xml = await editor.copied(),
    cells = await cellsOf(page, xml),
    cell = id => cells.find(c => c.id === id);
  expect(cell('box-s-a')).toMatchObject({ text: 'API[Java]Sells', parent: 'box-s' });
  expect(cell('box-s-a').style).toContain('fillColor=#fdfdf5;strokeColor=#0a5c8a');
  expect(cell('title')).toMatchObject({ text: 'Shop', parent: 'box-s' });
  expect(cells.filter(c => c.ends[0]).map(c => c.ends)).toEqual(expect.arrayContaining([['box-s-a', 'box-s-b'], ['box-u', 'box-s-a']]));
  expect(cells.map(c => c.text)).toEqual(expect.arrayContaining(['Plan service', 'Plan other']));
  expect(xml).not.toMatch(/undefined|NaN/);
  expect(errors).toEqual([]);
});

// as whoever starts a style from another one: its file with another name and place, and no translation
const LONG = `u = person "User"
e = external "Bank"
s = system "Shop" {
  a = service "API" "Sells everything that the shop has in stock today" "Java, Spring Boot and a very long name"
  b = database "Data"
  q = queue "Orders" "" "Kafka"
  a -> b "Reads" "SQL"
  a --> q "Sends"
}
u -> s.a "Buys"
s.a -> e "Charges"
`;
for (const id of ['sketch', 'c4', 'c4-classic'])
  test(`a style that is a copy of ${id} is copied to both tools, whole and in its colors`, async ({ editor }) => {
    const { page } = editor,
      source = fs.readFileSync(path.join(TOOL, 'src/notations', id, 'style.js'), 'utf8'),
      code = source
        .replace(`id: '${id}',`, "id: 'mine',")
        .replace(/place: \d,/, 'place: 9,')
        .replace(/ *isDefault: true,\n/, ''),
      errors = [];
    expect(code).toContain("id: 'mine',");
    page.on('pageerror', e => errors.push(String(e)));
    await editor.open(LONG, { url: toolWith('mine', code, 'c4-classic') });
    await editor.setStyle('mine');
    for (const level of ['', 's', 's.b']) {
      await page.evaluate(l => Arc23.editor.goTo(l), level);
      await expect.poll(() => page.evaluate(() => Arc23.editor.state.scene.level)).toBe(level);
      const { boxes, frame, title, style } = await page.evaluate(() => {
          const { scene, model, level } = Arc23.editor.state,
            paintOf = scene.style.paints(model, { ...scene, theme: 'light' });
          return {
            style: scene.style.id,
            frame: scene.frame && { at: scene.frame, color: paintOf(level).frame },
            title: level && model.nodes.get(level).title,
            boxes: scene.nodes.map(n => ({ id: n.id, title: n.title, x: n.x, y: n.y, ...paintOf(n.id) })),
          };
        }),
        inside = ([x, y, w, h], [x0, y0, x1, y1]) => x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1;
      expect(style).toBe('mine');

      await page.evaluate(() => navigator.clipboard.writeText(''));
      await editor.menu('Export', 'Copy to Excalidraw');
      await expect.poll(() => editor.copied()).toContain('excalidraw/clipboard');
      const { elements } = JSON.parse(await editor.copied()),
        rectOf = e => [e.x, e.y, e.width, e.height],
        legend = elements.find(e => e.type === 'text' && e.y > Math.max(...boxes.map(b => b.y)) + 158 && e.groupIds.length);
      expect(legend, 'a legend below the boxes').toBeTruthy();
      for (const b of boxes) {
        const e = elements.find(q => q.type === 'rectangle' && q.x === b.x && q.y === b.y),
          texts = elements.filter(q => q.type === 'text' && q.groupIds[0] === e.groupIds[0]);
        expect([e.strokeColor, e.backgroundColor, e.width, e.height]).toEqual([b.stroke, b.fill, 204, 158]);
        expect(texts[0].text).toBe(b.title);
        for (const t of texts) {
          expect(t.strokeColor).toBe(b.text);
          expect(inside(rectOf(t), [b.x, b.y, b.x + 204, b.y + 158]), `${t.text} inside ${b.id}`).toBe(true);
        }
        if (texts[1]) expect(texts[1].y).toBeGreaterThanOrEqual(texts[0].y + texts[0].height);
      }
      if (frame) {
        const f = elements.find(q => q.type === 'rectangle' && q.x === frame.at[0] && q.y === frame.at[1]),
          name = elements.find(q => q.type === 'text' && q.text === title && !q.groupIds.length);
        expect(f.strokeColor).toBe(frame.color);
        expect(inside(rectOf(name), frame.at), 'the title in the frame').toBe(true);
      }

      await editor.menu('Export', 'Copy to draw.io');
      await expect.poll(() => editor.copied()).toContain('<mxGraphModel');
      const xml = await editor.copied(),
        cells = await cellsOf(page, xml),
        cell = q => cells.find(c => c.id === 'box-' + q.replaceAll('.', '-'));
      expect(xml).not.toMatch(/undefined|NaN/);
      for (const b of boxes) {
        const c = cell(b.id);
        expect(c.text.startsWith(b.title)).toBe(true);
        expect(c.style).toContain(`fillColor=${b.fill};strokeColor=${b.stroke}`);
        expect(c.at.slice(2)).toEqual([204, 158]);
      }
      if (frame) {
        const f = cell(level),
          name = cells.find(c => c.id === 'title');
        expect(f.style).toContain(`strokeColor=${frame.color}`);
        expect(name).toMatchObject({ text: title, parent: f.id });
        expect(name.at[1] >= 0 && name.at[1] + name.at[3] <= f.at[3], 'the title in the frame').toBe(true);
      }
      expect(cells.filter(c => c.parent === 'legend').length).toBeGreaterThan(1);
    }
    expect(errors).toEqual([]);
  });
