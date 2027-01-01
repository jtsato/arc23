// The text of an arrow that crosses the frame is whole on one side of its border, outside if it can, on its own arrow
// and over nothing else, no other arrow either. With no clean spot on either side, it may sit beside its arrow.
import { test, expect, render, measure, modelPath, model, newFolder, MODELS, STYLES, EXAMPLES } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const example = name => path.join(EXAMPLES, name + '.arc');

// where the text of an arrow is in relation to the border of the frame: inside, outside or across it
async function side(page, svg, from, to) {
  await page.setContent(svg.slice(svg.indexOf('<svg')));
  return page.evaluate(
    ([from, to]) => {
      const f = document.querySelector('svg > rect[fill="none"]').getBBox(),
        t = document.querySelector(`.g[data-a="${from}"][data-b="${to}"] text`).getBBox(),
        [right, bottom] = [f.x + f.width, f.y + f.height];
      if (t.x > right || t.x + t.width < f.x || t.y > bottom || t.y + t.height < f.y) return 'outside';
      if (t.x > f.x && t.x + t.width < right && t.y > f.y && t.y + t.height < bottom) return 'inside';
      return 'across';
    },
    [from, to],
  );
}

// the other arrows that pass under the text of an arrow
const under = (page, from, to) =>
  page.evaluate(
    ([from, to]) => {
      const own = document.querySelector(`.g[data-a="${from}"][data-b="${to}"]`),
        t = own.querySelector('text').getBBox();
      return [...document.querySelectorAll('.g')]
        .filter(g => g !== own)
        .filter(g => {
          const line = g.querySelector('path:not(.hit-path)');
          for (let d = 0; d <= line.getTotalLength(); d += 2) {
            const p = line.getPointAtLength(d);
            if (p.x > t.x && p.x < t.x + t.width && p.y > t.y && p.y < t.y + t.height) return true;
          }
          return false;
        })
        .map(g => `${g.dataset.a} > ${g.dataset.b}`);
    },
    [from, to],
  );

const NAMED = [
  ['digital-bank', 'bank-transfers', 'bank.transfers.saga', 'bank.fraud'],
  ['ecommerce', 'ecommerce-orders', 'ecommerce.orders.checkout', 'payment'],
  ['digital-bank', 'bank-accounts', 'bank.accounts.outbox', 'bank.events'],
];

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const [file, level, from, to] of NAMED)
    test(`in ${style}, the text from ${from} to ${to} is outside the frame, over nothing`, async ({ page }) => {
      for (const direction of ['horizontal', 'vertical']) {
        const svg = render(example(file), style, direction)[level + '.svg'];
        expect(await side(page, svg, from, to), direction).toBe('outside');
        const m = await measure(page, svg);
        expect([...m.textOverText, ...m.textOverBox].filter(x => x.includes(`${from} > ${to}`))).toEqual([]);
      }
    });

// the arrow from the service to the payment goes outside only near its end: more than twice as far as the clean spot
// inside, so the text goes to that one, close to where it was
test('in sketch, a spot outside more than twice as far as one inside is left alone', async ({ page }) => {
  const svg = render(modelPath('ecommerce'), 'sketch', 'vertical')['ecommerce.svg'];
  expect(await side(page, svg, 'ecommerce.orders', 'payment')).toBe('inside');
  const y = await page.evaluate(
    () => document.querySelector('.g[data-a="ecommerce.orders"][data-b="payment"] text').getBBox().y,
  );
  expect(y).toBeLessThan(1300);
});

// its arrow and the one of the answer go side by side: the text leans on the side of its own, away from the other
test('in c4, the text of one of two arrows between the same boxes does not land on the other', async ({ page }) => {
  for (const direction of ['horizontal', 'vertical']) {
    const svg = render(modelPath('round-trip'), 'c4', direction)['shop.svg'];
    expect(await side(page, svg, 'bank', 'shop.api'), direction).not.toBe('across');
    expect(await under(page, 'bank', 'shop.api'), direction).toEqual([]);
  }
});

test('in sketch, a text on the top border of a horizontal drawing leaves it', async ({ page }) => {
  const svg = render(example('digital-bank'), 'sketch', 'horizontal')['bank.svg'];
  expect(await side(page, svg, 'bank.transfers', 'payments')).not.toBe('across');
  expect(await under(page, 'bank.transfers', 'payments')).toEqual([]);
});

// wide letters take more than the room that is counted for a text of this length
test('a text of wide letters over the border leaves it too', async ({ page }) => {
  const file = path.join(newFolder(), 's.arc');
  fs.writeFileSync(
    file,
    's = system "Shop" {\n  a = service "Orders"\n  b = service "Stock"\n}\ne = external "Partner"\ne -> s.b "MMMMMMMMMMM"\ns.a -> s.b\n',
  );
  const svg = render(file, 'c4', 'vertical')['s.svg'];
  expect(await side(page, svg, 'e', 's.b')).toBe('outside');
});

// every capital counted the same is not enough for a word of wide ones: the element goes away from the frame for it
test('a word of wide capitals, longer than the room, is over no border and no element', { tag: '@browsers' }, async ({ page }) => {
  for (const word of ['O'.repeat(21), 'W'.repeat(16), 'M'.repeat(18), 'COMUNICADO_DO_GOOGLE'])
    for (const style of ['sketch', 'c4', 'c4-classic']) {
      const file = path.join(newFolder(), 's.arc');
      fs.writeFileSync(file, `x = external "X"\ns = system "S" {\n  a = service "A"\n}\nx -> s.a "${word}"\n`);
      expect(await side(page, render(file, style, 'horizontal')['s.svg'], 'x', 's.a'), `${word}, ${style}`).toBe('outside');
      const [left, outline] = await page.evaluate(() => {
        const box = document.querySelector('.n[data-id="x"]').getBBox();
        return [document.querySelector('.g[data-a="x"] text').getBBox().x, box.x + box.width];
      });
      expect(left, `${word}, ${style}`).toBeGreaterThan(outline);
    }
});

// the two arrows to the external system run side by side over the border: the clean spot is not on any of the three
test('in sketch, a moved text is on no other arrow', async ({ page }) => {
  const file = path.join(newFolder(), 's.arc');
  fs.writeFileSync(
    file,
    `s = system "s" {
  a0 = service "a0"
  a1 = service "a1"
}
e0 = external "e0"
s.a1 -> e0 "Sends the order to the" "JDBC, port 5432"
e0 -> s.a1 "Sends the order to the" "gRPC"
s.a0 -> s.a1 "Publishes to" "Kafka, port 9092"
`,
  );
  const svg = render(file, 'sketch', 'horizontal')['s.svg'];
  for (const [from, to] of [
    ['s.a1', 'e0'],
    ['e0', 's.a1'],
  ]) {
    await side(page, svg, from, to);
    expect(await under(page, from, to), `${from} > ${to}`).toEqual([]);
  }
});

test('with no clean spot outside, the text goes to one inside', async ({ page }) => {
  const svg = render(modelPath('digital-bank'), 'c4', 'vertical')['bank.svg'];
  expect(await side(page, svg, 'bank.transfers', 'payments')).toBe('inside');
});

// the text of the copy of a level, the arrow it belongs to as a list of points, and the frame of the level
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

async function copied(editor, name, kind, to, first = '') {
  await editor.open(first + model(name), { style: 'c4' });
  await editor.enter(name === 'ecommerce' ? 'E-commerce Platform' : name === 'round-trip' ? 'Shop' : 'Digital Bank');
  const arrow = editor.drawing.locator(`.g[data-a="${to[0]}"][data-b="${to[1]}"]`),
    i = +(await arrow.getAttribute('data-i'));
  const frame = await editor.drawing.locator(':scope > rect').first().evaluate(r => {
    const b = r.getBBox();
    return [b.x, b.y, b.x + b.width, b.y + b.height];
  });
  await editor.menu('Export', kind);
  await expect(editor.toast).toContainText(/Excalidraw|draw\.io/);
  const clip = await editor.page.evaluate(() => navigator.clipboard.readText());
  return { i, frame, clip };
}
const distance = ([x, y], line) =>
  Math.min(
    ...line.slice(1).map((b, i) => {
      const a = line[i],
        [dx, dy] = [b[0] - a[0], b[1] - a[1]],
        t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
    }),
  );
const across = ([x, y, w, h], f) =>
  x < f[2] && x + w > f[0] && y < f[3] && y + h > f[1] && !(x > f[0] && x + w < f[2] && y > f[1] && y + h < f[3]);

// an arrow that goes around a box is drawn with right angles in the copy, away from the line of the screen
for (const [name, from, to, words] of [
  ['digital-bank', 'bank.transfers', 'payments', 'Settles'],
  ['ecommerce', 'ecommerce.orders', 'payment', 'Charges'],
])
  test(`the copy to Excalidraw keeps the moved text of ${from} to ${to} on its arrow`, async ({ editor }) => {
    const { i, frame, clip } = await copied(editor, name, /Excalidraw/, [from, to]),
      { elements } = JSON.parse(clip),
      a = elements.filter(e => e.type === 'arrow')[i],
      t = elements.find(e => e.type === 'text' && e.fontSize === 15 && e.text.startsWith(words));
    expect(a.elbowed, 'not a straight arrow').toBe(true);
    if (t.containerId) expect(t.containerId).toBe(a.id);
    else {
      const line = a.points.map(([x, y]) => [a.x + x, a.y + y]);
      expect(distance([t.x + t.width / 2, t.y + t.height / 2], line)).toBeLessThan(t.height / 2);
      expect(across([t.x, t.y, t.width, t.height], frame)).toBe(false);
    }
  });

for (const [name, from, to, direction] of [
  ['round-trip', 'bank', 'shop.api', 'direction vertical\n'],
  ['ecommerce', 'ecommerce.orders', 'payment', 'direction vertical\n'],
])
  test(`the copy to draw.io keeps the moved text of ${from} to ${to} off the border`, async ({ editor }) => {
    const { i, frame, clip } = await copied(editor, name, /draw\.io/, [from, to], direction);
    // the middle of the text: the point of the line that draw.io takes, moved by the offset
    const at = await editor.page.evaluate(
      ([xml, id]) => {
        const d = window.drawioDoc(xml),
          cell = d.querySelector(`mxCell[id="${id}"]`),
          style = Object.fromEntries(cell.getAttribute('style').split(';').map(v => v.split('='))),
          geometry = cell.querySelector('mxGeometry'),
          end = (side, x, y) => {
            let c = d.querySelector(`mxCell[id="${cell.getAttribute(side)}"]`),
              [px, py] = [0, 0];
            const g = c.querySelector('mxGeometry'),
              [w, h] = [+g.getAttribute('width'), +g.getAttribute('height')];
            for (; c?.querySelector('mxGeometry'); c = d.querySelector(`mxCell[id="${c.getAttribute('parent')}"]`)) {
              px += +c.querySelector('mxGeometry').getAttribute('x');
              py += +c.querySelector('mxGeometry').getAttribute('y');
            }
            return [px + x * w, py + y * h];
          },
          pts = [
            end('source', +style.exitX, +style.exitY),
            ...[...geometry.querySelectorAll('Array mxPoint')].map(p => [+p.getAttribute('x'), +p.getAttribute('y')]),
            end('target', +style.entryX, +style.entryY),
          ],
          lengths = pts.slice(1).map((q, j) => Math.hypot(q[0] - pts[j][0], q[1] - pts[j][1])),
          offset = geometry.querySelector('mxPoint[as="offset"]');
        let rest = ((+geometry.getAttribute('x') + 1) / 2) * lengths.reduce((a, b) => a + b, 0),
          j = 0;
        while (j < lengths.length - 1 && rest > lengths[j]) rest -= lengths[j++];
        return ['x', 'y'].map(
          (k, c) => pts[j][c] + ((pts[j + 1][c] - pts[j][c]) * rest) / lengths[j] + +(offset?.getAttribute(k) || 0),
        );
      },
      [clip, `arrow-${i + 1}`],
    );
    // the size of the three lines of the text
    expect(across([at[0] - 66, at[1] - 28, 132, 56], frame)).toBe(false);
  });

// the text of the two connections moves off the border: the blank line between them is left out if it would hide the
// head of the arrow where the text ends
test('the copy to Excalidraw leaves the heads of both parallel arrows visible', async ({ editor }) => {
  await editor.open(
    `s = system "Shop" {
  direction vertical
  a = service "Orders"
}
e = external "Partner"
s.a -> e "Asks for"
s.a -> e "Uses" "Kafka"
e -> s.a "Sends the order to the"
`,
    { style: 'sketch' },
  );
  await editor.enter('Shop');
  const indices = await editor.arrow('s.a', 'e').evaluateAll(arrows => arrows.map(a => +a.dataset.i));
  expect(indices).toHaveLength(2);
  await editor.menu('Export', /Excalidraw/);
  await expect(editor.toast).toContainText('Excalidraw');
  const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
    arrows = elements.filter(e => e.type === 'arrow'),
    texts = elements.filter(e => e.type === 'text' && /^(Asks for|Uses)/.test(e.text));
  expect(texts).toHaveLength(2);
  for (const i of indices)
    for (const t of texts) {
      const a = arrows[i],
        [[fx, fy], [tx, ty]] = a.points.slice(-2).map(([x, y]) => [a.x + x, a.y + y]),
        d = Math.hypot(tx - fx, ty - fy),
        room = t.containerId ? 5 : 0;
      // the points of the head of Excalidraw under the text, from the tip
      const hidden = Array.from({ length: 25 }, (_, k) => [tx - ((tx - fx) / d) * k, ty - ((ty - fy) / d) * k]).filter(
        ([x, y]) => x >= t.x - room && x <= t.x + t.width + room && y >= t.y - room && y <= t.y + t.height + room,
      );
      expect(hidden).toEqual([]);
    }
});

// in a horizontal drawing the copy draws this arrow away from the line of the screen: where the text would be on its
// arrow, it is not over a box either
test('the copy to Excalidraw puts no moved text over a box', async ({ editor }) => {
  await editor.open(model('round-trip').replace(/(system "Shop"[^\n]*\{\n)/, '$1  direction horizontal\n'), {
    style: 'c4',
  });
  await editor.enter('Shop');
  await editor.menu('Export', /Excalidraw/);
  await expect(editor.toast).toContainText('Excalidraw');
  const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
    t = elements.find(e => e.type === 'text' && e.text.startsWith('Reports the\npayment')),
    boxes = elements.filter(e => e.type === 'rectangle' && e.width >= 190 && e.height >= 140);
  expect(boxes.length).toBeGreaterThan(3);
  expect(
    boxes.filter(
      b => t.x < b.x + b.width && t.x + t.width > b.x && t.y < b.y + b.height && t.y + t.height > b.y,
    ),
  ).toEqual([]);
});

test('with no clean spot on its arrow, the text leaves the border too, over no box and no other text', async ({ page }) => {
  const svg = render(modelPath('ecommerce'), 'sketch', 'vertical')['ecommerce.svg'];
  expect(await side(page, svg, 'customer', 'ecommerce.storefront')).not.toBe('across');
  const m = await measure(page, svg);
  expect([...m.textOverText, ...m.textOverBox].filter(x => x.includes('customer > ecommerce.storefront'))).toEqual([]);
});

test('the copy to Excalidraw puts a moved text where the screen has it', async ({ editor }) => {
  await editor.open(fs.readFileSync(example('digital-bank'), 'utf8'), { style: 'c4' });
  await editor.enter('Digital Bank');
  await editor.enter('Transfers');
  await editor.menu('Export', /Excalidraw/);
  await expect(editor.toast).toContainText('Excalidraw');
  const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
    text = elements.find(e => e.type === 'text' && e.text.startsWith('Asks for')),
    // the frame is the one rectangle that all the components are in
    frame = elements.filter(e => e.type === 'rectangle').sort((a, b) => b.width * b.height - a.width * a.height)[0];
  // loose, or Excalidraw would show it at the middle of its arrow, over the border
  expect(text.containerId).toBeFalsy();
  expect(text.y).toBeGreaterThan(frame.y + frame.height);
});

// Every copy of every level, as the two sites draw it: the line of each arrow and the rectangle of its text. Gives what
// each text is over: the border of the frame, a box, the title, another text or the head of another arrow. And whether it
// is away from its own arrow, or nearer to another one, which it would be read as the text of
const copiesOf = (editor, text, style, kind) =>
  editor.page.evaluate(
    ([text, style, kind]) => {
      const meet = (a, b) => a[0] + 1 < b[2] && b[0] + 1 < a[2] && a[1] + 1 < b[3] && b[1] + 1 < a[3],
        around = ([x, y], w, h) => [x - w, y - h, x + w, y + h],
        lengths = p => p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1])),
        found = [];
      // the points of a line, 2 px from one another
      const dots = line =>
        line.slice(1).flatMap((q, i) => {
          const p = line[i],
            n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2) || 1;
          return Array.from({ length: n + 1 }, (_, k) => [0, 1].map(j => p[j] + ((q[j] - p[j]) * k) / n));
        });
      const passes = (points, r) => points.some(([x, y]) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
      // how far a line is from the middle of a text, and from its nearest side
      const farFrom = (line, [x0, y0, x1, y1]) => {
        const all = dots(line),
          away = (x, y) => Math.hypot(x, y);
        return [
          Math.min(...all.map(([x, y]) => away(x - (x0 + x1) / 2, y - (y0 + y1) / 2))),
          Math.min(...all.map(([x, y]) => away(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)))),
        ];
      };
      const excalidraw = (copy, scene) => {
        const { elements } = JSON.parse(copy),
          arrows = elements.filter(e => e.type === 'arrow'),
          size = t => [t.width / 2, t.height / 2],
          words = t => t.replace(/\n+/g, ' ');
        // the title as it is copied
        const title = elements.find(t => t.type === 'text' && !t.containerId && !t.groupIds.length && t.fontSize > 15);
        if (title) scene.titleBox = [title.x, title.y, title.x + title.width, title.y + title.height];
        return scene.edges.map((e, i) => {
          const a = arrows[i],
            p = a.points.map(([x, y]) => [a.x + x, a.y + y]),
            line = a.roundness ? e.pts : p,
            attached = elements.find(t => t.containerId === a.id),
            k = Math.floor((p.length - 1) / 2),
            z = p.length % 2 ? k : k + 1;
          if (attached) return { line, r: around([0, 1].map(j => (p[k][j] + p[z][j]) / 2), ...size(attached)) };
          const far = t => Math.min(...line.map(q => Math.hypot(q[0] - t.x - t.width / 2, q[1] - t.y - t.height / 2))),
            t = elements
              .filter(t => t.type === 'text' && !t.containerId && t.fontSize === 15 && words(t.text) === e.text.join(' '))
              .sort((t, u) => far(t) - far(u))[0];
          return { line, r: t && [t.x, t.y, t.x + t.width, t.y + t.height] };
        });
      };
      const drawio = (copy, scene) => {
        const d = window.drawioDoc(copy),
          classic = scene.style.id === 'c4-classic',
          // the copy of C4 Classic is larger than the screen, with the sizes of the library of draw.io
          ratio = classic ? 204 / 240 : 1,
          number = (e, key) => (+(e?.getAttribute(key) || 0)) * (key === 'x' && e?.hasAttribute('relative') ? 1 : ratio),
          boxes = {};
        for (const c of d.querySelectorAll('mxCell[vertex]')) {
          const g = c.querySelector('mxGeometry'),
            [px, py] = boxes[c.getAttribute('parent')] || [0, 0];
          boxes[c.id] = [number(g, 'x') + px, number(g, 'y') + py, number(g, 'width'), number(g, 'height')];
          boxes[c.id].turned = c.getAttribute('style').includes('direction=south');
        }
        return [...d.querySelectorAll('mxCell[edge][source]')].map((c, i) => {
          const s = Object.fromEntries(c.getAttribute('style').split(';').map(v => v.split('='))),
            g = c.querySelector('mxGeometry'),
            { text, isTech, shift } = scene.edges[i],
            end = (id, x, y) => {
              const [bx, by, w, h] = boxes[id],
                [u, v] = boxes[id].turned ? [1 - y, x] : [x, y];
              return [bx + u * w, by + v * h];
            },
            a = end(c.getAttribute('source'), +s.exitX, +s.exitY),
            b = end(c.getAttribute('target'), +s.entryX, +s.entryY),
            step = Math.sign(b[0] - a[0]) * s.segment,
            y = (a[1] + b[1]) / 2,
            between =
              s.edgeStyle === 'orthogonalEdgeStyle'
                ? [[a[0], y], [b[0], y]]
                : s.edgeStyle === 'entityRelationEdgeStyle'
                  ? [[a[0] + step, a[1]], [b[0] - step, b[1]]]
                  : [...g.querySelectorAll('Array mxPoint')].map(q => [number(q, 'x'), number(q, 'y')]),
            p = [a, ...between, b],
            steps = lengths(p);
          let line = p;
          if (s.curved === '1') {
            line = [a];
            between.forEach((q, k) => {
              const from = line.at(-1),
                to = k === between.length - 1 ? b : [0, 1].map(j => (q[j] + between[k + 1][j]) / 2);
              for (let t = 0.125; t <= 1; t += 0.125)
                line.push([0, 1].map(j => (1 - t) ** 2 * from[j] + 2 * t * (1 - t) * q[j] + t * t * to[j]));
            });
          }
          let left = ((number(g, 'x') + 1) / 2) * steps.reduce((l, v) => l + v, 0),
            k = 0;
          while (k < steps.length - 1 && left > steps[k]) left -= steps[k++];
          const offset = g.querySelector('mxPoint[as="offset"]'),
            at = [0, 1].map(
              j => p[k][j] + ((p[k + 1][j] - p[k][j]) * left) / (steps[k] || 1) + number(offset, 'xy'[j]),
            ),
            font = scene.style.id === 'sketch' ? 15 : classic ? 10 * ratio : 13;
          return {
            line,
            r:
              text.length &&
              around(
                at,
                Math.max(...text.map((t, j) => Arc23.emWidth(t) * (isTech[j] ? (classic ? font : 12) : font))) / 2,
                text.length * font * 0.6 + shift.at(-1) * ratio,
              ),
          };
        });
      };
      for (const direction of ['horizontal', 'vertical']) {
        const model = Arc23.parse(text);
        model.directions.clear();
        for (const level of Arc23.levelsOf(model)) {
          const scene = Arc23.compose(model, level, 1200, 750, direction, style);
          scene.content = scene.bounds;
          const copy = Arc23.EXPORT_LIST.find(x => x.id === kind).copy({ scene, model, level }),
            f = scene.frame,
            texts = (kind === 'drawio' ? drawio : excalidraw)(copy, scene),
            tips = texts.map(({ line }) => {
              const all = dots(line);
              return all.filter(q => Math.hypot(q[0] - line.at(-1)[0], q[1] - line.at(-1)[1]) < 14);
            });
          texts.forEach(({ r, line }, i) => {
            const e = scene.edges[i];
            if (!e.text.length) return;
            const over = [];
            if (!r) over.push('lost');
            else {
              if (f && meet(r, f) && !(r[0] >= f[0] && r[1] >= f[1] && r[2] <= f[2] && r[3] <= f[3])) over.push('frame');
              if (scene.nodes.some(n => meet(r, [n.x, n.y, n.x + Arc23.BOX_WIDTH, n.y + Arc23.BOX_HEIGHT]))) over.push('box');
              if (scene.titleBox && !scene.nodes.every(n => n.ext) && meet(r, scene.titleBox)) over.push('title');
              if (texts.some((q, j) => j !== i && q.r && meet(r, q.r))) over.push('text');
              if (tips.some((q, j) => j !== i && passes(q, r))) over.push('head');
              if (!passes(dots(line), [r[0] - 20, r[1] - 20, r[2] + 20, r[3] + 20])) over.push('away');
              const own = farFrom(line, r),
                isNearer = q => farFrom(q.line, r).some((d, k) => d < own[k] - 2);
              if (texts.some((q, j) => j !== i && isNearer(q))) over.push('other');
            }
            for (const o of over) found.push(`${direction} ${level} ${e.a} > ${e.b}: ${o}`);
          });
        }
      }
      return found;
    },
    [text, style, kind],
  );

// where the text is larger than the room between the boxes and the frame, or the text of another arrow or a spot nearer to
// another arrow takes that room: it covers only the border, or the edges of the two boxes of an arrow shorter than it
const NO_ROOM = {
  'digital-bank': ['vertical bank.transfers bank.transfers.network > payments: frame'],
  'example digital-bank': ['vertical bank bank.gateway > bank.accounts: box'],
  'long-texts': ['horizontal core partner > core.gateway: frame'],
};
const ALL = [
  ...MODELS.map(name => [name, model(name)]),
  ...fs
    .readdirSync(EXAMPLES)
    .filter(f => f.endsWith('.arc'))
    .map(f => ['example ' + f.slice(0, -4), fs.readFileSync(path.join(EXAMPLES, f), 'utf8')]),
];
for (const kind of ['excalidraw', 'drawio'])
  for (const style of [...STYLES, 'c4-classic'])
    test(`in the copy to ${kind} in ${style}, each text is beside its arrow and over nothing else`, async ({ editor }) => {
      await editor.open('a = web "A"', { style });
      for (const [name, text] of ALL) {
        const found = await copiesOf(editor, text, style, kind);
        expect.soft(found.filter(x => !NO_ROOM[name]?.includes(x)), name).toEqual([]);
      }
    });

// Chromium on Linux rounded the width of each letter to a whole pixel of the screen, and a text grew with the zoom
test('in sketch, a text is as wide as the drawing counts it at any zoom, on the screen and in the image', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(model('store'), { style: 'sketch' });
  await editor.enter('Store on GCP');
  const wrong = await editor.page.evaluate(async () => {
    await document.fonts.ready;
    const { size, techSize, widthOf } = Arc23.styleOf('sketch').arrows.text,
      image = document.createElement('div'),
      found = [];
    image.innerHTML = Arc23.renderSvg(Arc23.parse(document.querySelector('#source').value), 'store', 'horizontal', 'sketch').replace(/<!--.*?-->/, '');
    document.body.append(image);
    for (const [name, svg] of [['screen', document.querySelector('#drawing')], ['image', image.firstElementChild]]) {
      const lines = [...svg.querySelectorAll('.g text tspan')];
      if (!lines.length) found.push(`${name}: no text`);
      for (const zoom of [0.3, 0.5, 0.9, 1, 1.25, 2]) {
        const [, , width, height] = svg.getAttribute('viewBox').split(' ');
        Object.assign(svg.style, { width: width * zoom + 'px', height: height * zoom + 'px' });
        for (const line of lines) {
          const counted = widthOf(line.textContent) * (line.getAttribute('font-size') ? techSize : size),
            drawn = line.getComputedTextLength();
          if (getComputedStyle(line).textRendering.toLowerCase() !== 'geometricprecision' || Math.abs(drawn - counted) > 0.5)
            found.push(`${name}, ${zoom}: ${line.textContent}, ${drawn.toFixed(1)} and not ${counted.toFixed(1)}`);
        }
      }
    }
    return found;
  });
  expect(wrong).toEqual([]);
});

// the texts on the screen, as the browser writes them, in the font of each style: the frame of a system and of the company
for (const [name, level] of [['store', 'Store on GCP'], ['long-texts', 'International Payment Processing Platform'], ['whole-system', null]])
  test(`on the screen, no text of ${name} is over the border of the frame, in any style`, { tag: '@browsers' }, async ({ editor }) => {
    for (const style of [...STYLES, 'c4-classic'])
      for (const direction of ['horizontal', 'vertical']) {
        const line = `direction ${direction}\n`;
        await editor.open(level ? model(name).replace(/( = system [^\n]*\{\n)/, `$1  ${line}`) : line + model(name), { style });
        if (level) await editor.enter(level);
        const over = await editor.drawing.evaluate(svg => {
          // in the units of the drawing: on the screen, Firefox gives a text a larger box than its letters have
          const f = svg.querySelector(':scope > rect[fill="none"]').getBBox();
          return [...svg.querySelectorAll('.g')]
            .filter(g => {
              const t = g.querySelector('text')?.getBBox();
              if (!t?.width) return false;
              const isOut = t.x > f.x + f.width || t.x + t.width < f.x || t.y > f.y + f.height || t.y + t.height < f.y,
                isIn = t.x > f.x && t.x + t.width < f.x + f.width && t.y > f.y && t.y + t.height < f.y + f.height;
              return !isOut && !isIn;
            })
            .map(g => `${g.dataset.a} > ${g.dataset.b}`);
        });
        expect.soft(over, `${style}, ${direction}`).toEqual([]);
      }
  });
