// The copy to draw.io. Pasting in draw.io itself is checked by hand.
import { test, expect, model, newFolder, TOOL, STYLES } from '../helpers.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

test('the Menu shows it with nothing to turn on', async ({ editor }) => {
  await editor.open();
  await editor.menu('Export');
  await expect(editor.menuItem('Copy to draw.io')).toBeVisible();
});

for (const style of STYLES)
  for (const [name, levelTitle] of [
    ['store', 'Store on GCP'],
    ['digital-bank', 'Digital Bank'],
    ['hints', 'Shop'],
    ['whole-system', null],
    ['cycle', null],
  ])
    test(`copy of ${name} in ${style}: whole, attached and in the same places`, async ({ editor }) => {
      await editor.open(model(name), { style });
      if (levelTitle) await editor.enter(levelTitle);
      const drawn = await editor.drawing.locator('.g').count(),
        titles = await editor.titles();
      await editor.menu('Export', /draw\.io/);
      await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
      const cells = await editor.page.evaluate(async () => {
        const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml');
        if (d.querySelector('parsererror')) throw new Error(d.querySelector('parsererror').textContent);
        if (d.documentElement.tagName !== 'mxGraphModel') throw new Error('not a draw.io model');
        return [...d.querySelectorAll('mxCell')].map(c => ({
          ...Object.fromEntries([...c.attributes].map(a => [a.name, a.value])),
          // what draw.io shows: the value is HTML
          text: new DOMParser().parseFromString(c.getAttribute('value') || '', 'text/html').body.textContent,
          box: ['x', 'y', 'width', 'height'].map(k => +c.querySelector('mxGeometry')?.getAttribute(k)),
        }));
      });
      const byId = new Map(cells.map(c => [c.id, c]));
      expect(byId.size, 'repeated ids').toBe(cells.length);
      for (const c of cells) if (c.id !== '0') expect(byId.has(c.parent), `${c.id} has a parent`).toBe(true);
      const arrows = cells.filter(c => c.edge && c.parent !== 'legend');
      expect(arrows.length).toBe(drawn);
      for (const a of arrows) {
        expect(byId.get(a.source)?.vertex && byId.get(a.target)?.vertex, `${a.id} is attached`).toBeTruthy();
        for (const k of ['exitX', 'exitY', 'entryX', 'entryY']) {
          const v = +a.style.match(new RegExp(`${k}=([^;]+)`))[1];
          expect(v >= 0 && v <= 1, `${a.id} ${k}`).toBe(true);
        }
      }
      const boxes = cells.filter(c => c.vertex && c.id.startsWith('box-') && c.text);
      expect(boxes.length).toBe(titles.length);
      const texts = boxes.map(c => c.text).join('\n');
      for (const t of titles) expect(texts.replace(/\s/g, '')).toContain(t.replace(/\s/g, ''));
      for (const c of boxes) for (const v of c.box) expect(Number.isFinite(v), c.id).toBe(true);
      // no two boxes on top of each other
      const at = c => {
        const p = c.parent === '1' ? [0, 0] : byId.get(c.parent).box;
        return [c.box[0] + p[0], c.box[1] + p[1], c.box[2], c.box[3]];
      };
      boxes.forEach((a, i) =>
        boxes.slice(0, i).forEach(b => {
          const [p, q] = [at(a), at(b)];
          expect(
            p[0] < q[0] + q[2] && q[0] < p[0] + p[2] && p[1] < q[1] + q[3] && q[1] < p[1] + p[3],
            `${a.id} over ${b.id}`,
          ).toBe(false);
        }),
      );
    });

test('in C4, a level with arrows to the frame is copied', async ({ editor }) => {
  await editor.open(model('whole-system'), { style: 'c4' });
  await editor.enter('Library');
  await editor.menu('Export', /draw\.io/);
  await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
});

test('text of the model does not become markup in draw.io', async ({ editor }) => {
  await editor.open('a = web "<img src=x onerror=alert(1)> & \'more\'"\n');
  await editor.menu('Export', /draw\.io/);
  const t = await editor.page.evaluate(async () => {
    const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml'),
      h = new DOMParser().parseFromString(d.querySelector('#box-a').getAttribute('value'), 'text/html').body;
    return [h.textContent, h.querySelectorAll('img').length];
  });
  expect(t).toEqual(["<img src=x onerror=alert(1)> & 'more'", 0]);
});

// the copy of the level: each cell, with its style split in keys
const copy = async editor => {
  await editor.menu('Export', /draw\.io/);
  await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
  return editor.page.evaluate(async () => {
    const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml');
    return Object.fromEntries(
      [...d.querySelectorAll('mxCell')].map(c => [
        c.id,
        {
          style: Object.fromEntries((c.getAttribute('style') || '').split(';').map(v => v.split('='))),
          colors: [...new Set((c.getAttribute('value') || '').match(/(?<=color=")#\w+/g))],
        },
      ]),
    );
  });
};
const paintOf = c => [c.style.fillColor, c.style.strokeColor, ...c.colors];

const DRAWIO = {
  person: ['#083F75', '#06315C', '#ffffff'],
  system: ['#1061B0', '#0D5091', '#ffffff'],
  container: ['#23A2D9', '#0E7DAD', '#ffffff'],
  component: ['#63BEF2', '#2086C9', '#10263d'],
  external: ['#8C8496', '#736782', '#ffffff'],
};

test('C4 Classic is copied in the colors of the C4 library of draw.io, at every level', async ({ editor }) => {
  await editor.open(model('digital-bank'), { style: 'c4' });
  await editor.page.locator('[data-style="c4-classic"]').click();
  // the colors on the screen stay the ones of the tool
  const onScreen = t => editor.box(t).locator('path, rect').first().getAttribute('fill');
  expect(await onScreen('Customer')).toBe('#08427b');
  let cells = await copy(editor);
  expect(paintOf(cells['box-customer'])).toEqual(DRAWIO.person);
  expect(paintOf(cells['box-bank'])).toEqual(DRAWIO.system);
  expect(paintOf(cells['box-payments'])).toEqual(DRAWIO.external);
  expect(await onScreen('Digital Bank')).toBe('#1168bd');

  await editor.enter('Digital Bank');
  cells = await copy(editor);
  expect(paintOf(cells['box-bank-accounts'])).toEqual(DRAWIO.container);
  // a person is a person also outside the frame
  expect(paintOf(cells['box-customer'])).toEqual(DRAWIO.person);
  expect(cells['box-bank'].style.strokeColor).toBe(DRAWIO.system[1]);
  expect(cells.title.colors).toEqual([DRAWIO.system[1]]);

  await editor.enter('Accounts');
  cells = await copy(editor);
  expect(paintOf(cells['box-bank-accounts-ledger'])).toEqual(DRAWIO.component);
  expect(cells['box-bank-accounts'].style.strokeColor).toBe(DRAWIO.container[1]);
  expect(cells.title.colors).toEqual([DRAWIO.container[1]]);
  expect(await onScreen('Ledger')).toBe('#85bbf0');
});

test('C4 Classic gives a browser and the frames of a component and of an external system the border of their type', async ({
  editor,
}) => {
  await editor.open(
    `w = web "Portal"
s = system "Shop" {
  c = service "Orders" {
    p = web "Page"
    k = component "Cart" {
      x = component "Item"
    }
  }
}
e = external "Bank" {
  y = service "Ledger"
}
`,
    { style: 'c4' },
  );
  await editor.page.locator('[data-style="c4-classic"]').click();
  let cells = await copy(editor);
  expect(cells['box-w'].style.strokeColor2).toBe(DRAWIO.system[1]);
  await editor.enter('Bank');
  cells = await copy(editor);
  expect([cells['box-e'].style.strokeColor, ...cells.title.colors]).toEqual([DRAWIO.external[1], DRAWIO.external[1]]);
  await editor.button('Overview').click();
  await editor.enter('Shop');
  await editor.enter('Orders');
  cells = await copy(editor);
  expect(cells['box-s-c-p'].style.strokeColor2).toBe(DRAWIO.component[1]);
  await editor.enter('Cart');
  cells = await copy(editor);
  expect([cells['box-s-c-k'].style.strokeColor, ...cells.title.colors]).toEqual([
    DRAWIO.component[1],
    DRAWIO.component[1],
  ]);
});

// the colors of the tool, which the other copies and styles keep
test('the other styles and the copy to Excalidraw keep the colors of the tool', async ({ editor }) => {
  await editor.open(model('digital-bank'), { style: 'c4' });
  let cells = await copy(editor);
  expect(cells['box-bank'].style.fillColor).toBe('#ffffff');
  expect(cells['box-bank'].style.strokeColor).toBe('#0e67f6');
  // the browser of C4 keeps the outer line of draw.io
  await editor.enter('Digital Bank');
  cells = await copy(editor);
  expect(cells['box-bank-backoffice'].style.shape).toContain('webBrowser');
  expect(cells['box-bank-backoffice'].style.strokeColor2).toBeUndefined();
  await editor.button('Sketch').click();
  cells = await copy(editor);
  expect(cells['box-bank-accounts'].style.fillColor).toBe('#fafafa');
  await editor.page.locator('[data-style="c4-classic"]').click();
  await editor.menu('Export', 'Copy to Excalidraw');
  await expect(editor.toast).toContainText('Excalidraw');
  const excalidraw = await editor.page.evaluate(() => navigator.clipboard.readText());
  expect(excalidraw).toContain('#1168bd');
  for (const [fill, border] of Object.values(DRAWIO))
    for (const color of [fill, border]) expect(excalidraw.toLowerCase()).not.toContain(color.toLowerCase());
});

// Sketch arrows. The line draw.io draws with curved=1 (mxPolyline.paintCurvedLine): from each point but the ends, it
// bends towards it and stops in the middle of the way to the next one
const curvedLine = p => {
  const line = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const a = line.at(-1),
      c = p[i],
      b = i === p.length - 2 ? p[i + 1] : [(c[0] + p[i + 1][0]) / 2, (c[1] + p[i + 1][1]) / 2];
    for (let t = 0.02; t < 1.001; t += 0.02)
      line.push([0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * c[k] + t * t * b[k]));
  }
  return line;
};
const toSegment = (p, a, b) => {
  const d = [b[0] - a[0], b[1] - a[1]],
    t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1)));
  return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]);
};
const toLine = (p, line) => Math.min(...line.slice(1).map((q, i) => toSegment(p, line[i], q)));
// where draw.io puts the middle of the text: at a fraction of the length along the points, plus the offset
const textAt = (p, x, offset) => {
  const steps = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]));
  let left = (x / 2 + 0.5) * steps.reduce((s, v) => s + v, 0),
    i = 0;
  while (i < steps.length - 1 && left > steps[i]) left -= steps[i++];
  return [0, 1].map(k => p[i][k] + ((p[i + 1][k] - p[i][k]) * left) / steps[i] + offset[k]);
};

// the points that the two routers of draw.io find between the ends of an arrow with none written
const routed = (style, [a, b]) => {
  if (style.edgeStyle === 'orthogonalEdgeStyle') {
    const y = (a[1] + b[1]) / 2;
    return [a, [a[0], y], [b[0], y], b];
  }
  const d = Math.sign(b[0] - a[0]) * style.segment;
  return [a, [a[0] + d, a[1]], [b[0] - d, b[1]], b];
};

// each arrow of the level: how it is on the screen and how draw.io draws its copy
const arrows = async editor => {
  await editor.menu('Export', /draw\.io/);
  await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
  const { boxes, list } = await editor.page.evaluate(async () => {
    const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml'),
      number = (e, k) => +(e?.getAttribute(k) || 0),
      boxes = {},
      turned = {};
    for (const c of d.querySelectorAll('mxCell[vertex]')) {
      // the queue of C4 lies down: draw.io turns the points of its sides along with it
      turned[c.id] = c.getAttribute('style').includes('direction=south');
      const g = c.querySelector('mxGeometry'),
        parent = boxes[c.getAttribute('parent')] || [0, 0];
      boxes[c.id] = ['x', 'y', 'width', 'height'].map((k, i) => number(g, k) + (i < 2 ? parent[i] : 0));
    }
    const list = [...d.querySelectorAll('mxCell[edge][source]')].map((c, i) => {
      const style = Object.fromEntries(
          c
            .getAttribute('style')
            .split(';')
            .map(v => v.split('=')),
        ),
        g = c.querySelector('mxGeometry'),
        end = (id, x, y) => {
          const [u, v] = turned[id] ? [1 - y, x] : [x, y];
          return [boxes[id][0] + u * boxes[id][2], boxes[id][1] + v * boxes[id][3]];
        },
        offset = g.querySelector('mxPoint[as="offset"]'),
        path = document.querySelector(`#drawing .g[data-i="${i}"] path:not(.hit-path)`);
      return {
        style,
        ends: [c.getAttribute('source'), c.getAttribute('target')],
        points: [
          end(c.getAttribute('source'), +style.exitX, +style.exitY),
          ...[...g.querySelectorAll('Array mxPoint')].map(p => [number(p, 'x'), number(p, 'y')]),
          end(c.getAttribute('target'), +style.entryX, +style.entryY),
        ],
        x: number(g, 'x'),
        text: c
          .getAttribute('value')
          .replace(/<br>/g, ' ')
          .replace(/<[^>]*>/g, ''),
        offset: [number(offset, 'x'), number(offset, 'y')],
        screen: path
          .getAttribute('d')
          .slice(1)
          .split('L')
          .map(v => v.split(' ').map(Number)),
        dashed: path.hasAttribute('stroke-dasharray'),
      };
    });
    return { boxes, list };
  });
  for (const a of list) {
    a.router = a.style.edgeStyle !== 'none' && a.style.edgeStyle;
    a.written = a.points.length - 2;
    if (a.router) a.points = routed(a.style, a.points);
  }
  return { boxes, list };
};
const isStraight = p => p.every(q => toSegment(q, p[0], p.at(-1)) < 1);
// known limit: after a long drag, draw.io rounds the corners, and these texts, away from the middle, leave the line
const AWAY_FROM_MIDDLE = ['Assists customers through the', 'Routes balance requests to the', 'Manages money in the'];

test('with curved arrows in C4, the text of one that touches a queue is on its line', async ({ editor }) => {
  const folder = path.join(newFolder(), 'arc23');
  fs.cpSync(TOOL, folder, { recursive: true });
  const colors = path.join(folder, 'colors.js');
  fs.writeFileSync(colors, fs.readFileSync(colors, 'utf8').replace("c4Arrows: 'straight'", "c4Arrows: 'curved'"));
  await editor.open(model('round-trip'), { style: 'c4', url: pathToFileURL(path.join(folder, 'editor.html')).href });
  await editor.enter('Shop');
  const curved = (await arrows(editor)).list.filter(a => a.style.curved === '1');
  expect(curved.length).toBeGreaterThan(0);
  for (const a of curved) expect(toLine(textAt(a.points, a.x, a.offset), curvedLine(a.points))).toBeLessThan(1.5);
});

for (const [name, ...levels] of [
  ['digital-bank', 'Digital Bank', 'Accounts'],
  ['ecommerce', 'E-commerce Platform'],
  ['store', 'Store on GCP'],
  ['hints', 'Shop'],
  ['whole-system'],
  ['cycle'],
])
  test(`in Sketch, the arrows of ${name} that are curves on the screen are curves in draw.io`, async ({ editor }) => {
    await editor.open(model(name));
    let single = 0;
    for (const level of [null, ...levels]) {
      if (level) await editor.enter(level);
      const { boxes, list } = await arrows(editor);
      list.forEach((a, i) => {
        const where = `${level || 'overview'}, arrow ${i + 1}`,
          curved = a.style.curved === '1',
          line = curved ? curvedLine(a.points) : a.points;
        expect(a.style.dashed === '1', `${where}: dashes`).toBe(a.dashed);
        if (isStraight(a.screen)) {
          expect(curved, `${where}: straight`).toBe(false);
          expect(a.points.length, `${where}: straight`).toBe(2);
        } else {
          // the one that goes around a box has round corners, with the radius of the screen
          expect(curved || a.style.arcSize === '60', `${where}: curved`).toBe(true);
        }
        if (!curved) return;
        // the shape is the one of the screen; near the ends, the screen stops a little before the box
        const inside = a.screen.filter(p => Math.hypot(p[0] - a.screen[0][0], p[1] - a.screen[0][1]) > 15);
        // going down, the orthogonal router bends more sharply than the screen
        const room = a.router === 'orthogonalEdgeStyle' ? 0.16 * Math.abs(a.points[0][0] - a.points.at(-1)[0]) : 0;
        expect(Math.max(...inside.map(p => toLine(p, line))), `${where}: shape`).toBeLessThan(12 + room);
        if (a.router) {
          single++;
          expect(a.written, `${where}: no points, so that a drag draws it again`).toBe(0);
          // a box dragged far: the router finds new points, and the line still goes through the text, which is two lines high
          // or more, so 16 from its middle
          for (const [dx, dy] of [
            [150, 200],
            [-100, -250],
          ]) {
            const [from, to] = [a.points[0], a.points.at(-1)],
              points = routed(a.style, [from, [to[0] + dx, to[1] + dy]]);
            const away = name === 'digital-bank' && AWAY_FROM_MIDDLE.some(t => a.text.startsWith(t));
            expect(toLine(textAt(points, a.x, a.offset), curvedLine(points)), `${where}: dragged`).toBeLessThan(
              away ? 40 : 16,
            );
          }
        }
        expect(toLine(textAt(a.points, a.x, a.offset), line), `${where}: text on the line`).toBeLessThan(1.5);
        for (const [id, [x, y, w, h]] of Object.entries(boxes))
          if (id.startsWith('box-') && !a.ends.includes(id) && !(w > 400))
            expect(
              line.some(([u, v]) => u > x && u < x + w && v > y && v < y + h),
              `${where}: over ${id}`,
            ).toBe(false);
      });
    }
    if (name === 'digital-bank') expect(single).toBeGreaterThan(5);
  });

test('in Sketch, an arrow that goes around a box keeps its right angles, with the round corners of the screen', async ({
  editor,
}) => {
  await editor.open('a = service "A"\nb = service "B"\nc = service "C"\na -> c "Calls"\nb right-of a\nc right-of b\n');
  const [a] = (await arrows(editor)).list;
  expect([a.style.curved, a.style.rounded, a.style.arcSize]).toEqual([undefined, '1', '60']);
  expect(a.points.length).toBeGreaterThan(2);
  a.points.slice(1, -2).forEach((p, i) => {
    const q = a.points[i + 2];
    expect(Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])), 'right angles').toBeLessThan(1);
  });
});

test('in Sketch, a curve that goes down is left to the orthogonal router', async ({ editor }) => {
  await editor.open(model('whole-system'));
  const down = (await arrows(editor)).list.filter(a => a.router === 'orthogonalEdgeStyle');
  expect(down.length).toBeGreaterThan(1);
  for (const a of down) expect([a.style.curved, a.written]).toEqual(['1', 0]);
});

// in C4 the arrows are copied as before the curves of Sketch: the place of the text goes in steps of a hundredth
test('in C4, the text of an arrow is at the same place along the line', async ({ editor }) => {
  await editor.open(model('digital-bank'), { style: 'c4' });
  await editor.enter('Digital Bank');
  const a = (await arrows(editor)).list.find(a => String(a.ends) === 'box-bank-transfers,box-payments');
  expect(a.x).toBeCloseTo(-0.49, 5);
});

// its straight stretch is tilted by less than a pixel, and it was taken for a single bend, over a box
test('a long arrow of Sketch keeps its points when its straight stretch is not quite straight', async ({ editor }) => {
  const tool = path.join(newFolder(), 'arc23');
  fs.cpSync(TOOL, tool, { recursive: true });
  const colors = path.join(tool, 'colors.js'),
    on = fs.readFileSync(colors, 'utf8').replace(/(\bcenterArrows: *)false/, '$1true');
  expect(on, 'centerArrows is in colors.js').toMatch(/centerArrows: *true/);
  fs.writeFileSync(colors, on);
  await editor.open(
    `b0 = system "S0" {
  z = queue "Z"
}
b2 = database "B2"
b3 = system "S3" {
  x = service "X"
  y = database "Y"
  x -> y "r"
  direction vertical
}
b3 --> b2 "text 0"
b3.x -> b0.z "text 4"
`,
    { url: pathToFileURL(path.join(tool, 'editor.html')).href },
  );
  await editor.enter('S3');
  const { boxes, list } = await arrows(editor),
    a = list.find(a => String(a.ends) === 'box-b3-x,box-b0'),
    line = curvedLine(a.points);
  expect([a.style.curved, a.router]).toEqual(['1', false]);
  expect(Math.max(...a.screen.slice(2, -2).map(p => toLine(p, line))), 'shape').toBeLessThan(12);
  for (const [id, [x, y, w, h]] of Object.entries(boxes))
    if (id.startsWith('box-') && !a.ends.includes(id) && !(w > 400))
      expect(
        line.some(([u, v]) => u > x && u < x + w && v > y && v < y + h),
        `over ${id}`,
      ).toBe(false);
});

for (const style of ['C4', 'C4 Classic'])
  test(`in ${style} no arrow is curved in draw.io`, async ({ editor }) => {
    await editor.open(model('digital-bank'), { style: 'c4' });
    if (style !== 'C4') await editor.page.locator('[data-style="c4-classic"]').click();
    await editor.enter('Digital Bank');
    for (const a of (await arrows(editor)).list) {
      expect(a.style.edgeStyle).toBe('none');
      expect(a.style.curved).toBeUndefined();
      expect(a.style.arcSize).toBeUndefined();
    }
  });
