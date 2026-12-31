// The Sketch legend has the tones of the theme on screen and in the images, and always the light ones in the copies.
import { test, expect } from '../../helpers.js';

const MODEL = `p = person "Person"
e = web "Web"
c = service "Service"
d = database "Database"
m = queue "Queue"
k = component "Component"
x = external "External"
a = auth "Authentication"
i = ai "AI"
e --> c`;

test('Sketch legend icons follow the theme live, whatever the theme of the system, and remain visible in high contrast', async ({ editor }) => {
  await editor.open(MODEL);
  const page = editor.page, legend = page.locator('#legend'), icons = page.locator('#legend-items svg');
  await expect(icons).toHaveCount(8);
  await expect(page.locator('#legend-items .dashed')).toHaveCount(1);
  const panelShadow = await legend.evaluate(e => getComputedStyle(e).boxShadow);
  expect(panelShadow).toBe(await page.locator('#toolbar').evaluate(e => getComputedStyle(e).boxShadow));
  for (const icon of await icons.all()) {
    expect(await icon.evaluate(e => {
      const s = getComputedStyle(e);
      return [s.backgroundColor, s.borderStyle, s.boxShadow];
    })).toEqual(['rgba(0, 0, 0, 0)', 'none', 'none']);
  }
  expect(await page.locator('#legend-items > span').filter({ hasText: 'Support' }).locator('svg ellipse').count()).toBe(2);
  const person = page.locator('#legend-items > span').first().locator('svg');
  await expect(person).toHaveAttribute('aria-hidden', 'true');
  const contrast = await page.evaluate(() => {
    window.legendContrast = () => {
      const rgb = s => s.match(/\d+/g).slice(0, 3).map(Number).map(v => {
        v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      const bg = rgb(getComputedStyle(document.querySelector('#legend')).backgroundColor);
      return [...document.querySelectorAll('#legend-items svg')].map(e => {
        const c = rgb(getComputedStyle(e).color); return (Math.max(c, bg) + 0.05) / (Math.min(c, bg) + 0.05);
      });
    };
    return true;
  });
  expect(contrast).toBe(true);
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    for (let i = 0; i < 2; i++) {
      const values = await page.evaluate(() => window.legendContrast());
      expect(Math.min(...values), `system ${scheme}, theme ${i}`).toBeGreaterThanOrEqual(3);
      await page.locator('#theme').click();
    }
  }
  await page.emulateMedia({ forcedColors: 'active' });
  expect(Math.min(...await page.evaluate(() => window.legendContrast()))).toBeGreaterThanOrEqual(3);
});

test('Sketch copies, including their legends, are identical in both themes', async ({ editor }) => {
  await editor.open(MODEL);
  const copy = () => editor.page.evaluate(() => {
    const excalidraw = JSON.parse(Arc23.EXPORT_LIST.find(x => x.id === 'excalidraw').copy(Arc23.editor.state)),
      prefix = excalidraw.elements[0].id.slice(0, -1),
      normalized = JSON.stringify(excalidraw, (key, value) => {
        if (key === 'seed' || key === 'versionNonce') return 0;
        return typeof value === 'string' ? value.replaceAll(prefix, 'COPY') : value;
      });
    return {
      excalidraw: JSON.parse(normalized),
      drawio: Arc23.EXPORT_LIST.find(x => x.id === 'drawio').copy(Arc23.editor.state),
      theme: Arc23.editor.state.scene.theme,
    };
  });
  const first = await copy();
  await editor.page.locator('#theme').click();
  const second = await copy();
  expect(first.theme).not.toBe(second.theme);
  expect(first.excalidraw.elements.some(e => e.groupIds.some(g => g.endsWith('legend')))).toBe(true);
  expect(first.drawio).toContain('parent="legend"');
  expect(second.excalidraw).toEqual(first.excalidraw);
  expect(second.drawio).toEqual(first.drawio);
});

test('the Compute symbol is the same across levels, cloud types and themes', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(`s = system "Store" {
  api = lambda "API" {
    pay = azurefunctions "Payment" {
      card = cloudrun "Card"
    }
  }
}
w = service "Worker"`);
  const sample = page.locator('#legend-items > span').filter({ hasText: 'Compute' }).locator('svg'),
    symbol = await sample.innerHTML();
  expect(symbol).not.toBe('');
  for (const box of ['Store', 'API', 'Payment']) {
    await editor.enter(box);
    for (let i = 0; i < 2; i++) {
      expect(await sample.innerHTML()).toBe(symbol);
      await page.locator('#theme').click();
    }
  }
});

test('the generic icon is named for a screen reader only when the level has a box of that type', async ({ editor }) => {
  const samples = editor.page.locator('#legend-items > span');
  for (const [kind, role] of [['web', 'Entry'], ['lambda', 'Compute'], ['files', 'Data']]) {
    await editor.open(`a = ${kind} "A"`);
    await expect(samples).toHaveText([role]);
    await expect(samples.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    await expect(samples.locator('[aria-label], [role]')).toHaveCount(0);
  }
  await editor.open('a = files "A"\nb = database "B"');
  await expect(samples).toHaveText(['Data']);
  await expect(samples.getByRole('img', { name: 'Database', exact: true })).toBeVisible();
});

test('the lifebuoy represents Support with one or several icons, in the image and both copies', async ({ editor }) => {
  await editor.open('a = auth "A"\nb = identity "B"');
  let result = await editor.page.evaluate(() => {
    const { scene, model } = Arc23.editor.state;
    return { icons: Arc23.legendItems(scene, model)[0].icons, svg: Arc23.renderSvg(model, '') };
  });
  expect(result.icons).toEqual([null]);
  expect(result.svg).toContain('data-kind="lifebuoy"');
  await expect(editor.page.locator('#legend-items svg ellipse')).toHaveCount(2);
  await editor.write('a = auth "A"\nb = ai "B"');
  result = await editor.page.evaluate(() => {
    const { scene, model } = Arc23.editor.state;
    const grouped = JSON.parse(Arc23.EXPORT_LIST.find(x => x.id === 'excalidraw').copy(Arc23.editor.state)).elements.filter(e => e.groupIds.some(g => g.endsWith('legend')));
    const xml = new DOMParser().parseFromString(Arc23.EXPORT_LIST.find(x => x.id === 'drawio').copy(Arc23.editor.state), 'text/xml');
    const images = [...xml.querySelectorAll('mxCell[parent="legend"]')].map(e => e.getAttribute('style') || '').filter(s => s.includes('image='));
    return { icons: Arc23.legendItems(scene, model)[0].icons, svg: Arc23.renderSvg(model, ''), grouped, images,
      copyColor: Arc23.ROLE_COLORS.support[1], drawioColor: Arc23.ROLE_COLORS.support[2] };
  });
  expect(result.icons).toEqual([null]);
  expect(result.svg).toContain('data-kind="lifebuoy"');
  expect(result.grouped.filter(e => e.type === 'ellipse')).toHaveLength(2);
  expect(result.grouped.filter(e => e.type === 'ellipse').every(e => e.strokeColor === result.copyColor)).toBe(true);
  expect(result.images).toHaveLength(1);
  const encoded = result.images[0].match(/image=data:image\/svg\+xml,([^;]+)/)[1];
  const image = Buffer.from(encoded, 'base64').toString();
  expect((image.match(/<ellipse/g) || []).length).toBe(2);
  expect(image).toContain(`stroke="${result.drawioColor}"`);
});

const SHOP = 's = system "Shop" {\n  w = web "Site"\n  q = queue "Orders"\n  w --> q "Sends"\n}\nx = external "Mail"\ns.w --> x "Calls"';

test('the sample of the asynchronous arrow has the color of the arrow, in both themes', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(SHOP);
  await editor.enter('Shop');
  const colors = () =>
    editor.page.evaluate(() => {
      const probe = document.createElement('i');
      probe.style.color = document.querySelector('#drawing .g path[stroke-dasharray]').closest('[stroke]').getAttribute('stroke');
      document.body.append(probe);
      const arrow = getComputedStyle(probe).color;
      probe.remove();
      return [getComputedStyle(document.querySelector('#legend-items i.dashed')).borderTopColor, arrow];
    });
  const seen = [];
  for (let i = 0; i < 2; i++) {
    const [sample, arrow] = await colors();
    expect(sample).toBe(arrow);
    seen.push(arrow);
    await editor.page.locator('#theme').click();
  }
  expect(seen.sort()).toEqual(['rgb(172, 92, 16)', 'rgb(255, 179, 80)']);
});

test('the legend of the Overview names the role of the systems, in both languages', async ({ editor }) => {
  await editor.open(SHOP);
  const names = editor.page.locator('#legend-items > span');
  await expect(names).toHaveText(['System', 'External', 'Asynchronous']);
  await editor.page.locator('#menu-button').click();
  await editor.page.locator('#menu-preferences').click();
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(names).toHaveText(['Sistema', 'Externo', 'Assíncrona']);
});

test('the copies of Sketch have a dashed gray frame and navy systems, whatever the theme', async ({ editor }) => {
  await editor.open(SHOP);
  const copies = () =>
      editor.page.evaluate(() => {
        const [excalidraw, drawio] = ['excalidraw', 'drawio'].map(id => Arc23.EXPORT_LIST.find(x => x.id === id).copy(Arc23.editor.state)),
          cell = new DOMParser().parseFromString(drawio, 'text/xml').querySelector('mxCell[id="box-s"]');
        return {
          excalidraw: JSON.parse(excalidraw)
            .elements.filter(e => e.type === 'rectangle')
            .map(e => [e.strokeColor, e.strokeStyle]),
          drawio: Object.fromEntries(cell.getAttribute('style').split(';').map(v => v.split('='))),
        };
      }),
    inBothThemes = async check => {
      for (let i = 0; i < 2; i++) {
        check(await copies());
        await editor.page.locator('#theme').click();
      }
    };
  await inBothThemes(({ excalidraw, drawio }) => {
    expect(excalidraw).toContainEqual(['#00245a', 'solid']);
    expect(excalidraw.filter(([, line]) => line === 'dashed')).toEqual([]);
    expect(drawio).toMatchObject({ strokeColor: '#00245a' });
    expect(drawio.dashed).toBeUndefined();
  });
  await editor.enter('Shop');
  await inBothThemes(({ excalidraw, drawio }) => {
    expect(excalidraw.filter(([, line]) => line === 'dashed')).toEqual([['#777777', 'dashed']]);
    expect(excalidraw.map(([color]) => color)).not.toContain('#00245a');
    // draw.io draws each dash times the width of the line: 12 and 7, as on the screen
    expect(drawio).toMatchObject({ strokeColor: '#777777', dashed: '1', dashPattern: '6 3.5', strokeWidth: '2' });
  });
});
