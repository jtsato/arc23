// The C4 Classic legend: five bands of their types, as in C4-PlantUML, on the screen, in images and in both copies.
import { test, expect, model, TOOL, waitDrawing } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CLASSIC = [
    ['Person', '#08427b', '#ffffff'],
    ['Software System', '#1168bd', '#ffffff'],
    ['Container', '#438dd5', '#ffffff'],
    ['Component', '#85bbf0', '#10263d'],
    ['External System', '#7d7d7d', '#ffffff'],
  ],
  NAMES = CLASSIC.map(c => c[0]),
  DRAWIO = [
    ['Person', '#083F75', '#FFFFFF'],
    ['Software System', '#1061B0', '#FFFFFF'],
    ['Container', '#23A2D9', '#FFFFFF'],
    ['Component', '#63BEF2', '#FFFFFF'],
    ['External Person', '#6C6477', '#FFFFFF'],
    ['External Software System', '#8C8496', '#FFFFFF'],
  ],
  MODEL = `p = person "Customer"
e = external "Exchange"
s = system "Shop" {
  c = service "Orders" {
    k = component "Cart"
  }
}
p -> s
e -> s`,
  URL = pathToFileURL(path.join(TOOL, 'editor.html')).href;

const rgb = hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    return `rgb(${r}, ${g}, ${b})`;
  },
  luminance = s =>
    s
      .match(/\d+/g)
      .slice(0, 3)
      .map(Number)
      .map(v => {
        v /= 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      })
      .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0),
  contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

const bandsOnScreen = page =>
  page.locator('#legend-items > span.band').evaluateAll(list =>
    list.map(e => {
      const c = getComputedStyle(e),
        r = e.getBoundingClientRect();
      return {
        text: e.textContent,
        background: c.backgroundColor,
        color: c.color,
        size: c.fontSize,
        weight: c.fontWeight,
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
        spill: e.scrollWidth - e.clientWidth, // of the name, out of its band
      };
    }),
  );

const legendLayout = page =>
  page.evaluate(() => {
    const rect = s => document.querySelector(s)?.getBoundingClientRect(),
      legend = rect('#legend'),
      overlap = (a, b) =>
        a &&
        b &&
        a.left < b.right - 1 &&
        b.left < a.right - 1 &&
        a.top < b.bottom - 1 &&
        b.top < a.bottom - 1,
      boxes = [...document.querySelectorAll('#drawing .n')].filter(e => overlap(e.getBoundingClientRect(), legend)),
      controls = ['#toolbar', '#history', '#controls'].filter(s => overlap(rect(s), legend)),
      bands = [...document.querySelectorAll('#legend-items > span.band')].map(e => e.getBoundingClientRect()),
      rows = new Map();
    for (const b of bands) rows.set(Math.round(b.y), (rows.get(Math.round(b.y)) || 0) + 1);
    const box = document.querySelector('#legend'),
      items = document.querySelector('#legend-items'),
      gap = 4, // between two bands
      padding = legend.right - items.getBoundingClientRect().right;
    // where a row may end: with the legend as wide as its maximum lets it be, and not as the bands left it
    box.style.width = '9999px';
    const end = box.getBoundingClientRect().right - padding;
    box.style.width = '';
    return {
      rows: [...rows.values()],
      // the bands that began a row with room for them in the one before. In a wide font, a band alone may fill a row
      early: bands.flatMap((b, i) =>
        i && b.top >= bands[i - 1].bottom && bands[i - 1].right + gap + b.width <= end - 0.1 ? [items.children[i].textContent] : [],
      ),
      boxes: boxes.map(e => e.getAttribute('aria-label')),
      controls,
      canvas: rect('#canvas').toJSON(),
      legend: legend.toJSON(),
    };
  });

test('C4 Classic on the screen has the five bands in order, with the colors of the boxes, at any level', async ({
  editor,
}) => {
  await editor.open(model('store'), { style: 'c4-classic' });
  await expect(editor.page.locator('#legend b')).toHaveText('Legend');
  let bands = await bandsOnScreen(editor.page);
  expect(bands.map(b => b.text)).toEqual(NAMES);
  expect(bands.map(b => [b.background, b.color])).toEqual(CLASSIC.map(([, fill, text]) => [rgb(fill), rgb(text)]));
  for (const b of bands) {
    expect(b.size).toBe('19px');
    expect(Number(b.weight)).toBeGreaterThanOrEqual(700);
    expect(contrast(b.background, b.color), b.text).toBeGreaterThanOrEqual(3);
  }
  // side by side, with the name inside each band: each one at the right of the one before, or in the next row
  expect((await legendLayout(editor.page)).early).toEqual([]);
  for (let i = 1; i < bands.length; i++)
    if (bands[i].y === bands[i - 1].y) expect(bands[i].x).toBeGreaterThan(bands[i - 1].x);
    else expect(bands[i].y).toBeGreaterThan(bands[i - 1].y);
  // the old line of the shape, the arrow and the color swatches are gone
  await expect(editor.page.locator('#legend-items svg, #legend-items i')).toHaveCount(0);
  await expect(editor.page.locator('#legend')).not.toContainText('Relationship');

  await editor.enter('Store on GCP');
  expect((await bandsOnScreen(editor.page)).map(b => b.text)).toEqual(NAMES);
  await editor.open(MODEL, { style: 'c4-classic' });
  expect((await bandsOnScreen(editor.page)).map(b => b.text)).toEqual(NAMES);

  // outside C4 Classic the legends keep what they had
  await editor.setStyle('c4');
  await expect(editor.page.locator('#legend .band')).toHaveCount(0);
  await expect(editor.page.locator('#legend')).toContainText('Shop');
  const c4 = await editor.page.evaluate(() =>
    Arc23.renderSvg(Arc23.editor.state.model, '', 'auto', 'c4'),
  );
  expect(c4).toContain('Relationship');
  await editor.open('p = person "P"\ns = service "S"\np -> s');
  await expect(editor.page.locator('#legend-items svg').first()).toBeVisible();
});

for (const [width, height, wraps] of [
  [1440, 900],
  [1280, 600],
  [1000, 500, true],
  [1440, 360, true],
  [900, 360, true],
  [390, 420, true],
  [390, 500, true],
  [390, 780],
])
  test(`C4 Classic on the screen does not cover boxes or buttons and lays out its bands at ${width} x ${height}`, async ({
    editor,
  }) => {
    await editor.page.setViewportSize({ width, height });
    await editor.open(model('store'), { style: 'c4-classic' });
    // on a narrow screen the diagram alone has the height of the screen
    if (width <= 860) await editor.hideCode();
    await editor.painted();
    const layout = await legendLayout(editor.page);
    expect(layout.boxes, 'boxes under the legend').toEqual([]);
    expect(layout.controls, 'buttons under the legend').toEqual([]);
    expect(layout.legend.left).toBeGreaterThanOrEqual(layout.canvas.left - 1);
    expect(layout.legend.right).toBeLessThanOrEqual(width);
    expect(layout.legend.top).toBeGreaterThanOrEqual(layout.canvas.top - 1);
    expect(layout.legend.bottom).toBeLessThanOrEqual(height + 1);
    // side by side at any height, wrapping into rows only for the width
    expect(layout.early, 'bands that fit in the row before').toEqual([]);
    if (wraps) expect.soft(layout.rows.length, 'rows').toBeGreaterThan(1);
    const bands = await bandsOnScreen(editor.page);
    expect(bands).toHaveLength(5);
    for (const b of bands) {
      expect.soft(b.x + b.width, b.text + ' ends inside the legend').toBeLessThanOrEqual(layout.legend.right);
      expect.soft(b.spill, b.text + ' fits in its band').toBeLessThanOrEqual(0);
    }
    for (const b of bands) expect(contrast(b.background, b.color), b.text).toBeGreaterThanOrEqual(3);
  });

// at each size, with the code open and closed, in the three styles
// the wider letters are as in the fonts of other systems, where fewer bands fit in a row
for (const locale of ['en-US', 'pt-BR'])
  for (const [theme, letters] of [['light', 0], ['dark', 0], ['light', 1.5]])
    test.describe(`${locale}, ${theme}${letters ? ', wider letters' : ''}`, () => {
      test.use({ locale });
      test('the bands are side by side, cover no button and take no type off the toolbar', async ({ editor }) => {
        const { page } = editor;
        // by their ids: the names of the buttons change with the language
        await page.goto(URL);
        await page.addStyleTag({ content: `body { letter-spacing: ${letters}px }` });
        await page.locator('#screen-both').click();
        await page.locator('#source').fill(model('store'));
        await editor.waitDrawing();
        if (theme === 'dark') await page.locator('#theme').click();
        for (const [width, height] of [[1440, 900], [1280, 800], [860, 800], [390, 844]])
          for (const code of [true, false]) {
            await page.setViewportSize({ width, height });
            await page.locator(code ? '#screen-both' : '#screen-diagram').click();
            const types = {};
            for (const style of ['sketch', 'c4', 'c4-classic']) {
              await editor.setStyle(style);
              await editor.painted();
              types[style] = await page
                .locator('#toolbar :is([data-kind], #client)')
                .evaluateAll(list => list.filter(b => b.checkVisibility()).map(b => b.dataset.kind || b.id));
            }
            const where = `${width} x ${height}, code: ${code}`,
              layout = await legendLayout(page);
            expect(types['c4-classic'], where).toEqual(types.sketch);
            expect(types['c4-classic'], where).toEqual(types.c4);
            expect(layout.controls, where).toEqual([]);
            expect(layout.boxes, where).toEqual([]);
            expect(layout.rows.reduce((a, n) => a + n), where).toBe(5);
            expect(layout.early, where).toEqual([]);
            // on a wide screen with the diagram alone, as tall as the group at the right, in one row or, in a wide font, two
            if (width > 860 && !code)
              expect(layout.legend.height, where).toBe((await page.locator('#controls').boundingBox()).height);
          }
      });
    });

// the fonts of other systems are wider, and the bands may take three rows. After each font comes the one as wide as it on
// Linux. The spacing is over a font of known width: over one already as wide as Verdana, the bands would take four rows
for (const locale of ['en-US', 'pt-BR'])
  for (const [name, css] of [
    ['the normal font', ''],
    ['Verdana', 'font-family: Verdana, "DejaVu Sans"'],
    ['Verdana spaced by 0.35px', 'font-family: Verdana, "DejaVu Sans"; letter-spacing: 0.35px'],
    ['Courier New', 'font-family: "Courier New", "Liberation Mono"'],
    ['letters spaced by 1.5px', 'font-family: Arial, "Liberation Sans"; letter-spacing: 1.5px'],
  ])
    test.describe(`${locale}, ${name}`, () => {
      test.use({ locale });
      test('at 1440 x 900 the three styles keep the eleven types in the toolbar', async ({ editor }) => {
        const { page } = editor;
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(URL);
        // also in the buttons, which do not take the spacing of the page
        await page.addStyleTag({ content: `body, button { ${css} }` });
        await page.locator('#screen-both').click();
        await page.locator('#source').fill(model('store'));
        await editor.waitDrawing();
        // the cloud with the widest name
        await page.locator('#cloud').click();
        await page.locator('#clouds [data-cloud=azure]').click();
        for (const code of ['both', 'diagram'])
          for (const style of ['sketch', 'c4', 'c4-classic']) {
            await page.locator('#screen-' + code).click();
            await editor.setStyle(style);
            await editor.painted();
            const where = `${style}, ${code}`,
              box = i => page.locator(i).boundingBox();
            await expect(page.locator('#toolbar :is([data-kind], #client)').filter({ visible: true }), where).toHaveCount(11);
            expect(await page.locator('#toolbar').evaluate(e => e.scrollHeight - e.clientHeight), where).toBe(0);
            const [bar, history, legend] = await Promise.all(['#toolbar', '#history', '#legend'].map(box));
            // 8 between the groups; with three rows of bands, 4
            expect(history.y - bar.y - bar.height, where).toBe(legend.height > 48 ? 4 : 8);
            expect(legend.y - history.y - history.height, where).toBeGreaterThanOrEqual(4);
          }
      });
    });

for (const [width, height] of [[390, 500], [844, 390], [667, 375], [568, 320]]) {
  for (const diagramOnly of [false, true]) {
    test(`digital-bank legend clears boxes and controls at ${width} x ${height}, diagram only: ${diagramOnly}`, async ({ editor }) => {
      await editor.page.setViewportSize({ width, height });
      await editor.open(model('digital-bank'), { style: 'c4-classic' });
      if (diagramOnly) await editor.hideCode();
      await editor.painted();
      const layout = await legendLayout(editor.page);
      expect(layout.boxes, 'boxes under the legend').toEqual([]);
      expect(layout.controls, 'controls under the legend').toEqual([]);
      expect(layout.legend.top).toBeGreaterThanOrEqual(layout.canvas.top - 1);
      expect(layout.legend.bottom).toBeLessThanOrEqual(layout.canvas.bottom + 1);
    });
  }
}

test('C4 Classic images, PNG and copies have the five bands in English and the drawing title, with no old legend items', async ({
  editor,
}) => {
  await editor.open(MODEL, { style: 'c4-classic' });
  await editor.enter('Shop');

  // PNG, made from the image SVG
  await editor.page.evaluate(() => {
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      get: src.get,
      set(value) {
        if (value.startsWith('data:image/svg')) window.pngSvg = decodeURIComponent(value.split(',')[1]);
        src.set.call(this, value);
      },
    });
  });
  const download = editor.page.waitForEvent('download');
  await editor.menu('Export', 'PNG image');
  expect(fs.statSync(await (await download).path()).size).toBeGreaterThan(1000);
  const svg = await editor.page.evaluate(() => window.pngSvg);
  const svgInfo = await editor.page.evaluate(
    ({ svg, names }) => {
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
        texts = [...doc.querySelectorAll('text')].map(t => ({
          text: t.textContent,
          size: t.getAttribute('font-size'),
          weight: t.getAttribute('font-weight'),
          color: t.getAttribute('fill'),
        }));
      return {
        texts: texts.map(t => t.text),
        bands: texts
          .filter(t => t.size === '19' && t.weight === '700' && t.color && names.includes(t.text))
          .map(t => [t.text, t.color]),
        rects: [...doc.querySelectorAll('rect')].map(r => [
          r.getAttribute('width'),
          r.getAttribute('height'),
          r.getAttribute('rx'),
          r.getAttribute('fill'),
        ]),
      };
    },
    { svg, names: NAMES },
  );
  for (const name of NAMES) expect(svgInfo.texts).toContain(name);
  expect(svgInfo.texts).not.toContain('Relationship');
  expect(svgInfo.texts).not.toContain('System or service');
  expect(svgInfo.texts).toContain('Containers: Shop');
  expect(svgInfo.bands.map(b => b[0])).toEqual(NAMES);
  expect(svgInfo.bands.map(b => b[1])).toEqual(CLASSIC.map(c => c[2]));
  expect(svgInfo.rects.filter(r => r[0] === '16' && r[1] === '16' && r[2] === '4')).toEqual([]);
  expect(
    svgInfo.rects
      .filter(r => r[1] === '28' && r[2] === '2')
      .map(r => r[3]),
  ).toEqual(CLASSIC.map(c => c[1]));
  expect(svg).not.toContain('legend-icon');

  // Excalidraw, with editable bands and the colors of the tool
  const excal = await editor.page.evaluate(() => JSON.parse(Arc23.EXPORT_LIST.find(x => x.id === 'excalidraw').copy(Arc23.editor.state)).elements),
    grouped = excal.filter(e => e.groupIds.some(g => g.endsWith('legend'))),
    texts = grouped.filter(e => e.type === 'text');
  for (const name of NAMES) expect(texts.map(t => t.text)).toContain(name);
  expect(texts.map(t => t.text)).not.toContain('Relationship');
  expect(grouped.filter(e => e.type === 'arrow' || e.startBinding)).toEqual([]);
  expect(grouped.filter(e => e.type === 'rectangle')).toHaveLength(5);
  const measured = await editor.page.evaluate(texts => {
    const context = document.createElement('canvas').getContext('2d');
    return Object.fromEntries(texts.map(t => {
      context.font = `${t.fontSize}px Helvetica, Arial, sans-serif`;
      return [t.text, context.measureText(t.text).width];
    }));
  }, texts);
  for (const [name, fill, ink] of CLASSIC) {
    const t = texts.find(e => e.text === name),
      r = grouped.find(e => e.type === 'rectangle' && e.backgroundColor === fill);
    expect(t, name).toBeDefined();
    expect(r, name).toBeDefined();
    // Excalidraw's text schema supports fontSize and fontFamily, not fontWeight; 24px regular is large text.
    expect(t.fontSize, name).toBeGreaterThanOrEqual(24);
    expect(t.fontFamily, name).toBe(2); // Helvetica
    expect(t).not.toHaveProperty('fontWeight');
    expect(t.strokeColor, name).toBe(ink);
    expect(contrast(rgb(fill), rgb(ink)), name).toBeGreaterThanOrEqual(3);
    expect(t.x, name).toBeGreaterThanOrEqual(r.x);
    expect(t.x + measured[name], name).toBeLessThanOrEqual(r.x + r.width);
    expect(t.y, name).toBeGreaterThanOrEqual(r.y);
    expect(t.y + t.height, name).toBeLessThanOrEqual(r.y + r.height + 0.01);
  }

  // draw.io, with the colors of its C4 library
  const cells = await editor.page.evaluate(() => {
    const d = new DOMParser().parseFromString(Arc23.EXPORT_LIST.find(x => x.id === 'drawio').copy(Arc23.editor.state), 'text/xml');
    return [...d.querySelectorAll('mxCell[id="title"], [id="title"] mxCell, mxCell[id^="legend"]')].map(c => {
      const style = c.getAttribute('style') || '';
      return {
        style,
        edge: c.hasAttribute('edge'),
        text: c.getAttribute('value') ?? c.parentNode.getAttribute('c4Name'),
        fill: style.match(/fillColor=(#\w+)/)?.[1],
        ink: style.match(/fontColor=(#\w+)/)?.[1],
      };
    });
  });
  // the title of the diagram, the table, and a row and a cell for each type
  expect(cells).toHaveLength(2 + 2 * DRAWIO.length);
  expect(cells.some(c => c.edge || c.style.includes('shape=image'))).toBe(false);
  const drawioBands = cells.filter(c => c.style.includes('shape=partialRectangle'));
  expect(drawioBands.map(c => [c.text, c.fill, c.ink])).toEqual(DRAWIO);
  const drawioTexts = cells.map(c => c.text).filter(Boolean);
  expect(drawioTexts).toContain('Legend');
  expect(drawioTexts).not.toContain('Relationship');
  expect(drawioTexts).toContain('[Containers] Shop');
});

for (const locale of ['en-US', 'pt-BR'])
  test.describe(locale, () => {
    test.use({ locale });
    test('in the image the legend is at the right of the drawing and covers nothing', { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor;
      await page.goto(URL);
      const texts = [
        MODEL,
        'a = web "A"',
        'a = system "A" {\n}\nb = external "B"\nb -> a "Calls the"',
        's = system "WWWW Um título muito comprido, bem mais largo que o desenho do nível" {\n a = web "Página"\n}',
        ...['ecommerce', 'digital-bank', 'internet-banking'].map(n => fs.readFileSync(path.join(TOOL, 'example', n + '.arc'), 'utf8')),
      ];
      const found = await page.evaluate(
        ({ texts, names }) => {
          const wrong = [];
          let levels = 0;
          for (const text of texts) {
            const model = Arc23.parse(text);
            for (const level of Arc23.levelsOf(model))
              for (const direction of ['auto', 'horizontal', 'vertical'])
                for (const theme of ['light', 'dark']) {
                  levels++;
                  const where = [text.slice(0, 20), level, direction, theme].join(', '),
                    host = document.createElement('div');
                  host.style.cssText = 'position:absolute;left:0;top:0';
                  host.innerHTML = Arc23.renderSvg(model, level, direction, 'c4-classic', theme);
                  document.body.append(host);
                  const svg = host.querySelector('svg'),
                    // of a rectangle of the page, as the texts of a box may be moved
                    rect = e => e.getBoundingClientRect(),
                    all = [...svg.children].filter(e => ['g', 'text', 'rect', 'path'].includes(e.tagName)).slice(1),
                    legendAt = all.findLastIndex(e => e.textContent === 'Legend'),
                    legend = all.slice(legendAt).map(rect),
                    title = all[legendAt - 1],
                    // the frame is an empty rectangle, but the legend is not inside it either
                    drawing = all.slice(0, legendAt),
                    page = rect(svg);
                  if (legend.length !== 11) wrong.push(where + ': the legend has ' + legend.length);
                  if (!/^(System Context|Containers|Components)/.test(title.textContent)) wrong.push(where + ': title ' + title.textContent);
                  for (const a of legend) {
                    if (a.right > page.right || a.bottom > page.bottom) wrong.push(where + ': legend outside the image');
                    for (const e of drawing) {
                      const b = rect(e);
                      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
                        wrong.push(where + ': legend over ' + (e.textContent || e.tagName));
                    }
                  }
                  for (const e of drawing) if (rect(e).right > page.right + 1) wrong.push(where + ': cut ' + e.textContent);
                  const boxes = drawing.filter(e => e.matches('.n, .g, rect')).map(e => rect(e).right);
                  if (legend[0].left < Math.max(...boxes)) wrong.push(where + ': not at the right');
                  const written = all.slice(legendAt + 1).filter(e => e.tagName === 'text').map(e => e.textContent);
                  if (written.join() !== names.join()) wrong.push(where + ': ' + written);
                  host.remove();
                }
          }
          return { wrong, levels };
        },
        { texts, names: NAMES },
      );
      expect(found.wrong).toEqual([]);
      expect(found.levels).toBeGreaterThan(80);
    });
  });

test('both editable copies contain all five bands and titles at every level', async ({ editor }) => {
  await editor.open(MODEL, { style: 'c4-classic' });
  for (const [level, title] of [['', 'System Context'], ['s', 'Containers: Shop'], ['s.c', 'Components: Orders']]) {
    if (level) {
      await editor.page.evaluate(level => Arc23.editor.goTo(level), level);
      await expect.poll(() => editor.page.evaluate(() => Arc23.editor.state.level)).toBe(level);
      await expect.poll(() => editor.page.evaluate(() => !!Arc23.editor.state.arrive)).toBe(false);
    }
    await editor.menu('Export', 'Copy to Excalidraw');
    const excalCopy = await editor.copied();
    await editor.menu('Export', 'Copy to draw.io');
    const drawioCopy = await editor.copied();
    const copies = await editor.page.evaluate(({ excalCopy, drawioCopy }) => {
      const excal = JSON.parse(excalCopy).elements
        .filter(e => e.groupIds.some(g => g.endsWith('legend')) && e.type === 'text').map(e => e.text);
      const doc = new DOMParser().parseFromString(drawioCopy, 'text/xml');
      const drawio = [...doc.querySelectorAll('object[id="title"], mxCell[id^="legend"]')].map(
        c => c.getAttribute('value') ?? c.getAttribute('c4Name'),
      );
      return { excal, drawio };
    }, { excalCopy, drawioCopy });
    // draw.io has the title and the legend of its library
    for (const [texts, names, start] of [
      [copies.excal, NAMES, title],
      [copies.drawio, DRAWIO.map(([name]) => name), title.replace(/^([^:]+):?/, '[$1]')],
    ]) {
      for (const name of names) expect(texts).toContain(name);
      expect(texts).toContain('Legend');
      expect(texts.some(t => t.includes(start))).toBe(true);
    }
  }
});

test.describe('C4 Classic in Portuguese', () => {
  test.use({ locale: 'pt-BR' });

  test('the screen uses Portuguese and the images and copies stay in English', async ({ page }) => {
    await page.goto(URL);
    await page.locator('#screen-both').click();
    await page.locator('#style-button').click();
    await page.locator('#style-menu [data-style="c4-classic"]').click();
    await page.locator('#source').fill(MODEL);
    await waitDrawing(page);
    await expect(page.locator('#legend b')).toHaveText('Legenda');
    const pt = ['Pessoa', 'Sistema de software', 'Contêiner', 'Componente', 'Sistema externo'];
    expect(await page.locator('#legend-items > span.band').allTextContents()).toEqual(pt);
    const copies = await page.evaluate(() => {
      const excal = JSON.parse(Arc23.EXPORT_LIST.find(x => x.id === 'excalidraw').copy(Arc23.editor.state))
          .elements.filter(e => e.groupIds.some(g => g.endsWith('legend')) && e.type === 'text')
          .map(e => e.text),
        svg = Arc23.renderSvg(Arc23.editor.state.model, Arc23.editor.state.level, 'auto', 'c4-classic'),
        svgTexts = [...new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('text')].map(
          t => t.textContent,
        ),
        xml = new DOMParser().parseFromString(Arc23.EXPORT_LIST.find(x => x.id === 'drawio').copy(Arc23.editor.state), 'text/xml'),
        drawio = [...xml.querySelectorAll('mxCell[id^="legend"]')].map(c => c.getAttribute('value')).filter(Boolean);
      return { excal, svgTexts, drawio };
    });
    for (const [list, names] of [
      [copies.excal, NAMES],
      [copies.svgTexts, NAMES],
      [copies.drawio, DRAWIO.map(([name]) => name)],
    ]) {
      for (const name of names) expect(list).toContain(name);
      for (const name of pt) expect(list).not.toContain(name);
    }
  });
});
