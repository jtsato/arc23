// The copy to draw.io. Pasting in draw.io itself is checked by hand.
import { test, expect, model, newFolder, TOOL, STYLES } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// The copy as draw.io draws it: the data of an object goes into its label, and its cell takes the id
const DRAWN = () => {
  window.drawioDoc = xml => {
    const d = new DOMParser().parseFromString(xml, 'text/xml');
    for (const o of d.querySelectorAll('object')) {
      const c = o.querySelector('mxCell'),
        value = o.getAttribute('label').replace(/%(\w+)%/g, (m, k) => o.getAttribute(k) ?? m);
      c.setAttribute('id', o.getAttribute('id'));
      c.setAttribute('value', value.replace(/\n/g, '<br>'));
    }
    return d;
  };
};
test.beforeEach(({ editor }) => editor.page.addInitScript(DRAWN));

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
    test(
      `copy of ${name} in ${style}: whole, attached and in the same places`,
      { tag: name === 'store' ? '@browsers' : [] },
      async ({ editor }) => {
        await editor.open(model(name), { style });
        if (levelTitle) await editor.enter(levelTitle);
        const drawn = await editor.drawing.locator('.g').count(),
          titles = await editor.titles();
        await editor.menu('Export', /draw\.io/);
        await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
        const cells = await editor.page.evaluate(
          xml => {
            const d = window.drawioDoc(xml);
            if (d.querySelector('parsererror')) throw new Error(d.querySelector('parsererror').textContent);
            if (d.documentElement.tagName !== 'mxGraphModel') throw new Error('not a draw.io model');
            return [...d.querySelectorAll('mxCell')].map(c => ({
              ...Object.fromEntries([...c.attributes].map(a => [a.name, a.value])),
              // what draw.io shows: the value is HTML
              text: new DOMParser().parseFromString(c.getAttribute('value') || '', 'text/html').body.textContent,
              box: ['x', 'y', 'width', 'height'].map(k => +c.querySelector('mxGeometry')?.getAttribute(k)),
            }));
          },
          await editor.copied(),
        );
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
        // the frame of the level also has the id of a box
        const boxes = cells.filter(
          c => c.vertex && c.id.startsWith('box-') && c.text && !c.style.includes('container=1'),
        );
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
      },
    );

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
    const d = window.drawioDoc(await navigator.clipboard.readText()),
      h = new DOMParser().parseFromString(
        d.querySelector('mxCell[id="box-a"]').getAttribute('value'),
        'text/html',
      ).body;
    // a long title comes in lines: with a space between them, they are the text of the model
    return [[...h.querySelectorAll('b')].map(b => b.textContent).join(' '), h.querySelectorAll('img').length];
  });
  expect(t).toEqual(["<img src=x onerror=alert(1)> & 'more'", 0]);
});

// the copy of the level: each cell, with its style split in keys
const copy = async editor => {
  await editor.menu('Export', /draw\.io/);
  await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
  return editor.page.evaluate(async () => {
    const d = window.drawioDoc(await navigator.clipboard.readText());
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
const paintOf = c => [c.style.fillColor, c.style.strokeColor, c.style.fontColor];

const DRAWIO = {
  person: ['#083F75', '#06315C', '#ffffff'],
  system: ['#1061B0', '#0D5091', '#ffffff'],
  container: ['#23A2D9', '#0E7DAD', '#ffffff'],
  component: ['#63BEF2', '#2086C9', '#ffffff'],
  external: ['#8C8496', '#736782', '#ffffff'],
};
// every boundary of the library is gray
const BOUNDARY = ['none', '#666666', '#333333'];

test('C4 Classic is copied in the colors of the C4 library of draw.io, at every level', async ({ editor }) => {
  await editor.open(model('digital-bank'), { style: 'c4' });
  await editor.setStyle('c4-classic');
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
  expect(paintOf(cells['box-bank'])).toEqual(BOUNDARY);

  await editor.enter('Accounts');
  cells = await copy(editor);
  expect(paintOf(cells['box-bank-accounts-ledger'])).toEqual(DRAWIO.component);
  expect(paintOf(cells['box-bank-accounts'])).toEqual(BOUNDARY);
  expect(await onScreen('Ledger')).toBe('#85bbf0');
});

test('C4 Classic gives a browser, a part and every frame the look of the library of draw.io', async ({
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
  await editor.setStyle('c4-classic');
  let cells = await copy(editor);
  expect(cells['box-w'].style.strokeColor2).toBe(DRAWIO.container[1]);
  await editor.enter('Bank');
  cells = await copy(editor);
  expect(paintOf(cells['box-e'])).toEqual(BOUNDARY);
  await editor.page.locator('#levels .level-step').first().click();
  await editor.enter('Shop');
  await editor.enter('Orders');
  cells = await copy(editor);
  // the library has one shape for every component
  expect(cells['box-s-c-p'].style.shape).toBeUndefined();
  expect(paintOf(cells['box-s-c-p'])).toEqual(DRAWIO.component);
  await editor.enter('Cart');
  cells = await copy(editor);
  expect(paintOf(cells['box-s-c-k'])).toEqual(BOUNDARY);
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
  await editor.setStyle('sketch');
  cells = await copy(editor);
  expect(cells['box-bank-accounts'].style.fillColor).toBe('#fafafa');
  await editor.setStyle('c4-classic');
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
    const d = window.drawioDoc(await navigator.clipboard.readText()),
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
        // about half the size of the text
        half: (lines => [Math.max(...lines.map(l => Arc23.emWidth(l))) * 7, lines.length * 8.5])(
          c
            .getAttribute('value')
            .replace(/<\/div>/g, '<br>')
            .split('<br>')
            .map(l => l.replace(/<[^>]*>/g, ''))
            .filter(Boolean),
        ),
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
// The text of an arrow is on its line, or near it where on the line it would touch another arrow or its text, a box or a side of the frame
const textFollows = (list, i, boxes) => {
  const line = a => (a.style.curved === '1' ? curvedLine(a.points) : a.points),
    a = list[i],
    at = textAt(a.points, a.x, a.offset),
    rectOf = ([x, y], [w, h], by = 0) => [x - w - by, y - h - by, x + w + by, y + h + by],
    meet = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  if (toLine(at, line(a)) < 1.5) return true;
  const [x0, y0, x1, y1] = rectOf(at, a.half, 20),
    isNear = line(a).some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1),
    // the point of its line nearest to it
    on = line(a).reduce((p, q) => (Math.hypot(q[0] - at[0], q[1] - at[1]) < Math.hypot(p[0] - at[0], p[1] - at[1]) ? q : p));
  const r = rectOf(on, a.half),
    isInside = b => r[0] > b[0] && r[1] > b[1] && r[2] < b[2] && r[3] < b[3],
    others = list.filter((q, j) => j !== i),
    passes = q => line(q).some(([x, y]) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
  return (
    isNear &&
    (others.some(q => passes(q) || meet(r, rectOf(textAt(q.points, q.x, q.offset), q.half))) ||
      Object.values(boxes)
        .map(([x, y, w, h]) => [x, y, x + w, y + h])
        .some(b => meet(r, b) && !isInside(b)))
  );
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
  const { boxes, list } = await arrows(editor),
    curved = list.filter(a => a.style.curved === '1');
  expect(curved.length).toBeGreaterThan(0);
  for (const a of curved) expect(textFollows(list, list.indexOf(a), boxes), a.text).toBe(true);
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
          // or more, so 16 from its middle. A text beside its line counts from how far it was
          const before = toLine(textAt(a.points, a.x, a.offset), line);
          for (const [dx, dy] of [
            [150, 200],
            [-100, -250],
          ]) {
            const [from, to] = [a.points[0], a.points.at(-1)],
              points = routed(a.style, [from, [to[0] + dx, to[1] + dy]]);
            const away = name === 'digital-bank' && AWAY_FROM_MIDDLE.some(t => a.text.startsWith(t));
            const after = toLine(textAt(points, a.x, a.offset), curvedLine(points));
            expect(after - before, `${where}: dragged`).toBeLessThan(away ? 40 : 16);
          }
        }
        expect(textFollows(list, i, boxes), `${where}: text on the line`).toBe(true);
        for (const [id, [x, y, w, h]] of Object.entries(boxes))
          if (id.startsWith('box-') && id !== 'box-level' && !a.ends.includes(id) && !(w > 400))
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

// in C4 the arrows are copied in straight stretches: the place of the text goes in steps of a hundredth
test('in C4, the text of an arrow is at the same place along the line', async ({ editor }) => {
  await editor.open(model('digital-bank'), { style: 'c4' });
  await editor.enter('Digital Bank');
  const a = (await arrows(editor)).list.find(a => String(a.ends) === 'box-bank-transfers,box-payments');
  expect(a.x).toBeCloseTo(-0.59, 5);
});

// a straight stretch tilted by less than a pixel is still a stretch: taken for a single bend, the arrow would cross a box
test('a long arrow of Sketch keeps its points when its straight stretch is not quite straight', async ({ editor }) => {
  await editor.open(`b0 = system "S0" {
  z = database "Z"
}
b2 = service "B2"
b3 = system "S3" {
  x = service "X"
  y = database "Y"
  x -> y "r"
  direction vertical
}
b3.x --> b0.z "text 0"
b3.y -> b0 "text 1"
b3.y --> b0 "text 2"
`);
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
    if (style !== 'C4') await editor.setStyle('c4-classic');
    await editor.enter('Digital Bank');
    for (const a of (await arrows(editor)).list) {
      expect(a.style.edgeStyle).toBe('none');
      expect(a.style.curved).toBeUndefined();
      expect(a.style.arcSize).toBeUndefined();
    }
  });

// each object of the copy: its data, its label and the style of its cell
const objects = async editor => {
  await editor.menu('Export', /draw\.io/);
  await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
  return editor.page.evaluate(async () => {
    const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml');
    return Object.fromEntries(
      [...d.querySelectorAll('object')].map(o => {
        const { id, ...data } = Object.fromEntries([...o.attributes].map(a => [a.name, a.value]));
        return [id, { ...data, style: o.querySelector('mxCell').getAttribute('style') }];
      }),
    );
  });
};
const fields = ({ label, style, placeholders, ...data }) => data;

for (const style of ['C4 Model', 'C4 Model Classic'])
  test(`in ${style}, boxes, arrows and the frame are objects of the C4 library of draw.io`, async ({ editor }) => {
    await editor.open(model('digital-bank'), { style: 'c4' });
    if (style !== 'C4 Model') await editor.setStyle(style === 'Sketch' ? 'sketch' : 'c4-classic');
    await editor.enter('Digital Bank');
    const cells = await objects(editor),
      box = cells['box-bank-accounts'];
    expect(box, 'a container is an object').toBeDefined();
    expect(fields(box)).toEqual({
      c4Name: 'Accounts',
      c4Type: 'Container',
      c4Technology: 'Java, Quarkus',
      c4Description: 'Balances and statements',
    });
    expect(box.placeholders).toBe('1');
    expect(box.style).toContain('metaEdit=1');
    for (const k of ['c4Name', 'c4Type', 'c4Technology', 'c4Description']) expect(box.label).toContain(`%${k}%`);
    expect(box.label).not.toContain('Accounts');

    expect(fields(cells['box-customer'])).toEqual({
      c4Name: 'Customer',
      c4Type: 'Person',
      c4Description: 'Has an account and a card',
    });
    expect(cells['box-customer'].label).not.toContain('%c4Technology%');
    expect(cells['box-customer'].style).toContain('shape=mxgraph.c4.person2');
    expect(cells['box-bank-app'].style).toContain('shape=mxgraph.c4.mobileDeviceContainer');
    expect(cells['box-bank-backoffice'].style).toContain('shape=mxgraph.c4.webBrowserContainer2');

    expect(fields(cells['box-bank'])).toEqual({
      c4Name: 'Digital Bank',
      c4Type: 'SystemScopeBoundary',
      c4Application: 'Software System',
    });
    expect(cells['box-bank'].style).toContain('dashed=1');
    expect(cells['box-bank'].label).toContain('%c4Application%');

    const relationships = Object.entries(cells).filter(([id]) => id.startsWith('arrow-'));
    expect(relationships.length).toBeGreaterThan(5);
    for (const [id, r] of relationships) {
      expect([r.c4Type, r.placeholders, r.style.includes('metaEdit=1')], id).toEqual(['Relationship', '1', true]);
      expect(r.label.includes('%c4Description%'), id).toBe('c4Description' in r);
      expect(r.label.includes('%c4Technology%'), id).toBe('c4Technology' in r);
      expect(r.c4Technology || '', id).not.toMatch(/^\[|\]$/);
    }
    expect(relationships.some(([, r]) => r.c4Description && r.c4Technology)).toBe(true);

    await editor.enter('Accounts');
    const inside = await objects(editor);
    expect([inside['box-bank-accounts'].c4Type, inside['box-bank-accounts'].c4Technology]).toEqual([
      'ContainerScopeBoundary',
      'Java, Quarkus',
    ]);
    expect(inside['box-bank-accounts-ledger'].c4Type).toBe('Component');
    expect(inside['box-bank-accounts-ledger'].label).toContain('[%c4Type%]');
  });

test('in draw.io in C4, parallel arrows have separate editable fields', async ({ editor }) => {
  await editor.open(
    'a = service "A"\nb = service "B"\nc = service "C"\na -> b "Reads" "SQL"\na -> b "Writes" "HTTP"\na -> c "Calls" "gRPC"\n',
    { style: 'c4' },
  );
  const cells = await objects(editor);
  const arrows = Object.values(cells).filter(c => c.c4Type === 'Relationship');
  expect(arrows.map(r => [r.c4Description, r.c4Technology])).toEqual([
    ['Reads', 'SQL'],
    ['Writes', 'HTTP'],
    ['Calls', 'gRPC'],
  ]);
});

test('in draw.io, what was typed stays text in the fields, placeholders and markup included', async ({ editor }) => {
  const name = "<img src=x onerror=alert(1)> R&D &copy; 'q' %c4Type%",
    description = '%c4Name% </b> 100% &lt; a < b';
  await editor.open(
    `a = service "${name}" "${description}" "%c4Description%"\nb = service "B"\na -> b "%c4Type% <i>" "<&>"\n`,
    { style: 'c4' },
  );
  const cells = await objects(editor);
  // a & that starts no character reference stays as typed in the field
  expect(cells['box-a']?.c4Name).toContain('R&D');
  const shown = await editor.page.evaluate(async () => {
    const d = window.drawioDoc(await navigator.clipboard.readText());
    return Object.fromEntries(
      [...d.querySelectorAll('object > mxCell')].map(c => {
        const h = new DOMParser().parseFromString(c.getAttribute('value'), 'text/html').body;
        return [c.id, { text: h.textContent, tags: h.querySelectorAll('img, i').length }];
      }),
    );
  });
  expect(shown['box-a'].tags + shown['arrow-1'].tags).toBe(0);
  for (const t of [name, description, '%c4Description%']) expect(shown['box-a'].text).toContain(t);
  for (const t of ['%c4Type% <i>', '<&>']) expect(shown['arrow-1'].text).toContain(t);
});

// how far the end of each arrow that touches a box is from the outline of the bucket of draw.io
const fromBucket = async (editor, id) => {
  await editor.menu('Export', /draw\.io/);
  await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
  return editor.page.evaluate(async id => {
    const d = window.drawioDoc(await navigator.clipboard.readText()),
      cell = d.querySelector(`mxCell[id="${id}"]`),
      [bx, by, w, h] = ['x', 'y', 'width', 'height'].map(k => +cell.querySelector('mxGeometry').getAttribute(k)),
      style = Object.fromEntries(
        cell
          .getAttribute('style')
          .split(';')
          .map(v => v.split('=')),
      ),
      s = +style.size,
      t = style.taper * w;
    return [...d.querySelectorAll('mxCell[edge]')].flatMap(edge =>
      [
        ['source', 'exit'],
        ['target', 'entry'],
      ]
        .filter(([side]) => edge.getAttribute(side) === id)
        .map(([, end]) => {
          const value = k => +edge.getAttribute('style').match(new RegExp(`${end}${k}=([^;]+)`))[1],
            x = value('X') * w,
            y = value('Y') * h,
            arc = radius => s * Math.sqrt(Math.max(0, 1 - ((x - w / 2) / radius) ** 2));
          if (y <= s && Math.abs(x - w / 2) < w / 2 - 1) return Math.abs(y - (s - arc(w / 2)));
          if (y >= h - s && Math.abs(x - w / 2) < w / 2 - t) return Math.abs(y - (h - s + arc(w / 2 - t)));
          const lean = (t * (y - s)) / (h - 2 * s);
          return Math.abs(x - (x < w / 2 ? lean : w - lean));
        }),
    );
  }, id);
};

for (const direction of ['horizontal', 'vertical'])
  test(`in draw.io in C4, the arrows of a ${direction} drawing touch the bucket`, async ({ editor }) => {
    await editor.open(
      `p = person "P"\nf = storage "Files"\na = service "A"\np -> f "Sends"\nf -> a "Is read by"\ndirection ${direction}\n`,
      { style: 'c4' },
    );
    const gaps = await fromBucket(editor, 'box-f');
    expect(gaps.length).toBe(2);
    for (const gap of gaps) expect(gap).toBeLessThan(1);
  });

// the room of the text in each shape of draw.io: what its label margins leave of the box (mxC4.js, and the lid of a
// cylinder), and for the browser what keeps a centered text below its bar
const ROOM = {
  person: [156, 102],
  web: [204, 114],
  mobile: [156, 142],
  blobStore: [163, 128],
  database: [204, 123],
  queue: [169, 122],
  folder: [204, 144],
  box: [204, 158],
};
// the boxes whose text, laid out as draw.io does it, is wider or taller than its shape
const overflowing = async (editor, room) => {
  await editor.menu('Export', /draw\.io/);
  await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
  return editor.page.evaluate(async room => {
    const d = window.drawioDoc(await navigator.clipboard.readText());
    return [...d.querySelectorAll('object > mxCell[vertex]')]
      .filter(c => !c.getAttribute('style').includes('container=1'))
      .flatMap(c => {
        const style = c.getAttribute('style'),
          // the queue is a cylinder too: it is told first
          key =
            [
              ['direction=south', 'queue'],
              ['c4.person', 'person'],
              ['webBrowser', 'web'],
              ['mobileDevice', 'mobile'],
              ['blobStore', 'blobStore'],
              ['cylinder3', 'database'],
              ['shape=folder', 'folder'],
            ].find(([mark]) => style.includes(mark))?.[1] || 'box',
          [w, h] = room[key],
          top = +(style.match(/spacingTop=(\d+)/)?.[1] || 0),
          div = document.createElement('div');
        div.style.cssText = `position:absolute;width:${w - 6}px;font:11px/1.2 Helvetica,Arial,sans-serif;text-align:center;white-space:normal`;
        div.innerHTML = c.getAttribute('value');
        document.body.append(div);
        const over = [div.scrollWidth > div.clientWidth && 'wide', div.offsetHeight + top > h && 'tall'].filter(
          Boolean,
        );
        div.remove();
        return over.map(o => `${c.id} (${key}) ${o}`);
      });
  }, room);
};

test('in draw.io in C4, a name with no spaces stays in its shape, whole in the field', async ({ editor }) => {
  const names = {
    s: ['service', 'CustomerAuthenticationController'],
    d: ['database', 'customer_transactions_history'],
    q: ['queue', 'PaymentNotificationsTopic'],
    b: ['storage', 'InvoiceAttachmentsBucket'],
    m: ['mobile', 'CustomerSelfServiceApp'],
    w: ['web', 'CustomerSelfServicePortal'],
    p: ['person', 'RegionalOperationsSupervisor'],
    f: ['files', 'MonthlyReconciliationReports'],
    r: ['service', 'RulesEngineWithNoSpacesInItsName'],
    u: ['service', 'Short" "https://example.com/a/very/long/address/with/no/space/at/all'],
  };
  await editor.open(
    Object.entries(names)
      .map(([id, [kind, name]]) => `${id} = ${kind} "${name}"\n`)
      .join(''),
    { style: 'c4' },
  );
  expect(await overflowing(editor, ROOM)).toEqual([]);
  const cells = await objects(editor);
  for (const [id, [, name]] of Object.entries(names)) expect(cells['box-' + id].c4Name).toBe(name.split('"')[0]);
});

test('in draw.io in C4, a description of a hundred characters stays in every shape', async ({ editor }) => {
  const description =
    'Keeps the record of every request of the customers and tells the other teams when one of them is late';
  expect(description.length).toBeGreaterThanOrEqual(100);
  await editor.open(
    ['person', 'service', 'database', 'queue', 'storage', 'mobile', 'web', 'files', 'component']
      .map(kind => `${kind}1 = ${kind} "A ${kind} with a name" "${description}" "Java"\n`)
      .join(''),
    { style: 'c4' },
  );
  expect(await overflowing(editor, ROOM)).toEqual([]);
});

for (const style of ['c4', 'c4-classic'])
  test(`in draw.io in ${style}, a title of more than two lines stays in every shape, whole in the field`, async ({ editor }) => {
    const titles = [
        'Personal Banking Customer',
        'Amazon Web Services Simple Email Service',
        'Sistema de Gestão de Operações Bancárias Internacionais e de Câmbio',
      ],
      kinds = ['person', 'service', 'database', 'queue', 'storage', 'mobile', 'web', 'files', 'component', 'system'],
      boxes = kinds.flatMap(kind =>
        titles.flatMap((title, i) =>
          ['', 'Keeps the record of every request'].map((text, j) => ({ id: `${kind}${i}${j}`, kind, title, text })),
        ),
      );
    await editor.open(boxes.map(b => `${b.id} = ${b.kind} "${b.title}" "${b.text}"\n`).join(''), { style });
    // in C4 Classic, drawio-library.spec.js measures the texts in the shapes of the library
    if (style === 'c4') expect(await overflowing(editor, ROOM)).toEqual([]);
    const cells = await objects(editor);
    for (const { id, title } of boxes) expect(cells['box-' + id].c4Name).toBe(title);
  });

for (const style of STYLES)
  test(`the copy of the Overview with domains and of an open domain in ${style}: each element of the screen, and the domain as what it is there`, async ({ editor }) => {
    await editor.open(model('domains'), { style });
    const copy = async () => {
      const shown = await editor.page.evaluate(() => Arc23.editor.state.scene.nodes.map(n => n.id).sort());
      await editor.menu('Export', /draw\.io/);
      await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
      const xml = await editor.copied(),
        cells = await editor.page.evaluate(x => [...window.drawioDoc(x).querySelectorAll('mxCell')].map(c => [c.getAttribute('id'), c.getAttribute('value') ?? '']), xml);
      return { shown, cells: new Map(cells), xml };
    };
    const over = await copy();
    expect(over.shown).toEqual(['app', 'client', 'logistics', 'mail', 'ops', 'payments', 'visa']);
    for (const id of over.shown) expect(over.cells.has(`box-${id}`), id).toBe(true);
    expect(over.cells.get('box-payments')).toContain('Payments');
    expect(over.cells.has('box-bank')).toBe(false);
    await editor.enter('Payments');
    const inside = await copy();
    expect(inside.shown).toEqual(['app', 'bank', 'cards', 'ledger', 'visa']);
    for (const id of inside.shown) expect(inside.cells.has(`box-${id}`), id).toBe(true);
    // the frame has the name of the domain
    expect([...inside.cells.values()].some(v => v.includes('Payments'))).toBe(true);
  });
