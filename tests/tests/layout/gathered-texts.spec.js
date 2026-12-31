// Parallel arrows keep their own sentence and technology in images and editable copies.
import { test, expect, newFolder, render, TOOL } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const BANK = path.join(TOOL, 'example', 'digital-bank.arc');
const pair = (...links) => ['a = service "Orders"', 'b = database "Store"', ...links, ''].join('\n');
const write = text => {
  const file = path.join(newFolder(), 'm.arc');
  fs.writeFileSync(file, text);
  return file;
};

async function blocks(page, file, style, from, to) {
  const selector = '.g[data-a="' + from + '"][data-b="' + to + '"]';
  const svg = Object.values(render(file, style)).find(s => s.includes('data-a="' + from + '" data-b="' + to + '"'));
  return page.evaluate(
    ([markup, selector, step]) => {
      document.body.innerHTML = markup.slice(markup.indexOf('<svg'));
      return [...document.querySelectorAll(selector)].map(g => {
        const lines = [...g.querySelectorAll('tspan')];
        for (let i = 1; i < lines.length; i++)
          if (Math.round(lines[i].getAttribute('y') - lines[i - 1].getAttribute('y')) !== step)
            throw new Error('Uneven line spacing');
        return lines.map(t => t.textContent).join(' ');
      });
    },
    [svg, selector, style === 'sketch' ? 18 : 16],
  );
}

for (const style of ['sketch', 'c4', 'c4-classic']) {
  test(`in ${style}, the joined arrow of the digital bank shows its first text, the count and the technology`, async ({
    page,
  }) => {
    expect(await blocks(page, BANK, style, 'bank.accounts', 'bank.accountsDb')).toEqual(['Reads and writes entries in the +1 [SQL, port 5432]']);
  });

  test(`in ${style}, with different technologies each text carries its own`, async ({ page }) => {
    const file = write(pair('a -> b "Writes the orders in" "SQL"', 'a -> b "Reads the reports of" "JDBC"'));
    expect(await blocks(page, file, style, 'a', 'b')).toEqual([
      'Writes the orders in [SQL]',
      'Reads the reports of [JDBC]',
    ]);
  });

  test(`in ${style}, all three arrows show their full text`, async ({ page }) => {
    const file = write(pair('a -> b "Writes" "SQL"', 'a -> b "Reads" "JDBC"', 'a -> b "Counts" "ODBC"'));
    expect(await blocks(page, file, style, 'a', 'b')).toEqual(['Writes [SQL]', 'Reads [JDBC]', 'Counts [ODBC]']);
  });
}

test('a connection with no technology or no text keeps what each one says', async ({ page }) => {
  const one = write(pair('a -> b "Writes" "SQL"', 'a -> b "Reads"'));
  expect(await blocks(page, one, 'sketch', 'a', 'b')).toEqual(['Writes [SQL]', 'Reads']);
  const silent = write(pair('a -> b "Writes" "SQL"', 'a -> b "Reads" "SQL"', 'a -> b "" "JDBC"'));
  expect(await blocks(page, silent, 'sketch', 'a', 'b')).toEqual(['Writes [SQL]', 'Reads [SQL]', '[JDBC]']);
});

test('in c4, "async" goes with the technology, on each arrow', async ({ page }) => {
  const same = write(pair('a --> b "Sends" "AMQP"', 'a --> b "Retries" "AMQP"'));
  expect(await blocks(page, same, 'c4', 'a', 'b')).toEqual(['Sends [AMQP, async]', 'Retries [AMQP, async]']);
  const each = write(pair('a --> b "Sends" "AMQP"', 'a --> b "Retries"'));
  expect(await blocks(page, each, 'c4', 'a', 'b')).toEqual(['Sends [AMQP, async]', 'Retries [async]']);
});

for (const style of ['sketch', 'c4']) {
  test(`in ${style}, the copy to Excalidraw has the joined arrow, with its count`, async ({ editor }) => {
    await editor.open(fs.readFileSync(BANK, 'utf8'), { style });
    await editor.enter('Digital Bank');
    await editor.menu('Export', /Excalidraw/);
    await expect(editor.toast).toContainText('Excalidraw');
    const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
      texts = elements.filter(e => e.type === 'text' && /pending|writes/.test(e.text));
    expect(texts.map(t => t.text.replaceAll('\n', ' '))).toEqual(['Reads and writes entries in the +1 [SQL, port 5432]']);
  });

  test(`in ${style}, the copy to Excalidraw keeps the texts of two arrows written between the same boxes apart`, async ({ editor }) => {
    await editor.open(pair('a -> b "Writes the orders in" "SQL"', 'a -> b "Reads the reports of" "JDBC"'), { style });
    await editor.menu('Export', /Excalidraw/);
    await expect(editor.toast).toContainText('Excalidraw');
    const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
      texts = elements.filter(e => e.type === 'text' && /orders|reports/.test(e.text));
    expect(texts.map(t => t.text.replaceAll('\n', ' '))).toEqual(['Writes the orders in [SQL]', 'Reads the reports of [JDBC]']);
    expect(elements.filter(e => e.type === 'arrow')).toHaveLength(2);
  });

  test(`in ${style}, the copy to draw.io has the joined arrow, with its count`, async ({ editor }) => {
    await editor.open(fs.readFileSync(BANK, 'utf8'), { style });
    await editor.enter('Digital Bank');
    await editor.menu('Export', /draw\.io/);
    await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
    const values = await editor.page.evaluate(async () => {
      const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml');
      const fields = [...d.querySelectorAll('object[c4Type="Relationship"]')];
      if (fields.length)
        return fields.filter(o => /pending|writes/.test(o.getAttribute('c4Description')))
          .map(o => o.getAttribute('c4Description').replaceAll('\n', ' ') + ' [' + o.getAttribute('c4Technology') + ']');
      return [...d.querySelectorAll('mxCell')].map(c => c.getAttribute('value')).filter(v => /pending|writes/.test(v))
        .map(v => new DOMParser().parseFromString(v.replaceAll('<br>', ' '), 'text/html').body.textContent);
    });
    expect(values).toEqual(['Reads and writes entries in the +1 [SQL, port 5432]']);
  });
}

// In a vertical drawing the text stands along its arrow: the distance grows with it, so it stays clear of the boxes,
// of the head of its arrow and of the border of the frame
const PAIRS = {
  'two long sentences': ['"Tells the changes of the entries to the" "CDC"', '"Sends the pending messages again to the" "AMQP"'],
  'two sentences of the bank': ['"Reads and writes entries in the" "SQL"', '"Reads pending messages from the" "JDBC"'],
  'two long sentences with one technology': [
    '"Tells the changes of the entries to the" "SQL"',
    '"Sends the pending messages again to the" "SQL"',
  ],
  'two sentences of the bank with one technology': [
    '"Reads and writes entries in the" "SQL"',
    '"Reads pending messages from the" "SQL"',
  ],
};
const BETWEEN = Object.entries(PAIRS).map(([name, texts]) => ({
  name: `${name} between two boxes`,
  text: pair(...texts.map(t => `a -> b ${t}`)),
  from: 'a',
  to: 'b',
  inside: 'a',
}));
const TO_FRAME = Object.entries(PAIRS).flatMap(([name, texts]) =>
  [
    ['bank', 'shop'],
    ['shop', 'bank'],
  ].map(([from, to]) => ({
    name: `${name} from ${from} to the whole of ${to}`,
    text: [
      'shop = system "Shop" {',
      '  a = service "Orders"',
      '}',
      'bank = external "Bank"',
      ...texts.map(t => `${from} -> ${to} ${t}`),
      '',
    ].join('\n'),
    from,
    to,
    inside: 'shop.a',
  })),
);

// what the text of the arrow covers
async function covered(page, { text, from, to, inside }, style) {
  const svg = Object.values(render(write(text), style, 'vertical')).find(
    s => s.includes(`data-a="${from}" data-b="${to}"`) && s.includes(`data-id="${inside}"`),
  );
  return page.evaluate(
    ([markup, from, to]) => {
      document.body.innerHTML = markup.slice(markup.indexOf('<svg'));
      const svg = document.querySelector('svg'),
        arrows = [...svg.querySelectorAll(`.g[data-a="${from}"][data-b="${to}"]`)];
      if (arrows.length !== 2) throw new Error('Expected two parallel arrows');
      return arrows.flatMap(g => {
        const words = g.querySelector('text').getBBox(),
          overlap = b =>
            words.x + 1 < b.x + b.width &&
            b.x + 1 < words.x + words.width &&
            words.y + 1 < b.y + b.height &&
            b.y + 1 < words.y + words.height,
          found = [...svg.querySelectorAll('.n')].filter(n => overlap(n.getBBox())).map(n => n.dataset.id),
          // the head is the last path of the arrow
          head = [...g.querySelectorAll('path')].at(-1);
        if (overlap(head.getBBox())) found.push('head');
        if (arrows.some(q => q !== g && overlap(q.querySelector('text').getBBox()))) found.push('text');
        // the frame: the rectangle of the drawing with round corners and no box
        for (const f of svg.querySelectorAll(':scope > rect[rx]')) {
          const b = f.getBBox(),
            within =
              words.x >= b.x &&
              words.x + words.width <= b.x + b.width &&
              words.y >= b.y &&
              words.y + words.height <= b.y + b.height;
          if (overlap(b) && !within) found.push('frame');
        }
        return found;
      });
    },
    [svg, from, to],
  );
}

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const c of [...BETWEEN, ...TO_FRAME])
    test(`in ${style}, vertical, the text of ${c.name} covers nothing`, async ({ page }) => {
      expect(await covered(page, c, style)).toEqual([]);
    });

// Both labels stay away from the arrowheads, with and without a longer pair next to them.
const SHORT = ['a -> b "Writes" "SQL"', 'a -> b "Reads" "SQL"'];
const COPIES = {
  'beside another pair': [...SHORT, ...PAIRS['two long sentences'].map(t => `c -> d ${t}`)],
  'by themselves': SHORT,
};
for (const [style, head] of [
  ['sketch', 25],
  ['c4', 15],
])
  for (const [name, links] of Object.entries(COPIES))
    test(`in ${style}, vertical, the copy to Excalidraw keeps the heads clear ${name}`, async ({ editor }) => {
      await editor.open(['direction vertical', 'c = service "Cart"', 'd = database "Data"', pair(...links)].join('\n'), {
        style,
      });
      await editor.menu('Export', /Excalidraw/);
      await expect(editor.toast).toContainText('Excalidraw');
      const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
        words = elements.filter(e => e.type === 'text' && /^(Writes|Reads)/.test(e.text)),
        arrows = elements.filter(e => e.type === 'arrow');
      expect(words).toHaveLength(2);
      expect(arrows).toHaveLength(links.length);
      for (const arrow of arrows.slice(0, 2)) {
        expect(arrow.points.at(-1)[0], 'the arrow is vertical').toBeCloseTo(0, 0);
        const tip = arrow.y + arrow.points.at(-1)[1];
        for (const w of words) {
          expect(w.text).toContain('[SQL]');
          if (arrow.x >= w.x - 5 && arrow.x <= w.x + w.width + 5)
            expect(Math.abs(tip - w.y - w.height / 2) - w.height / 2 - 5).toBeGreaterThanOrEqual(head);
        }
      }
      const [a, b] = words;
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    });

// a neighbour pushes a tall text along its arrow: it still leaves the head of its own arrow to be seen
test('in sketch, vertical, a text pushed by its neighbours stays off the head of its arrow', async ({ page }) => {
  const text = [
    'shop = system "Shop" {',
    '  n0 = service "Box 0"',
    '  n1 = queue "Box 1"',
    '}',
    'bank = external "Bank"',
    'bank -> shop.n0 "Reads" "HTTPS, REST"',
    'shop.n0 -> bank "Tells the changes of the entries to the" "SQL"',
    'shop.n0 -> bank "Publishes to" ""',
    'bank -> shop.n1 "Reads pending messages from the" "AMQP"',
    'bank -> shop.n1 "Asks for the risk to the" "HTTPS, REST"',
    '',
  ].join('\n');
  for (const [from, to] of [
    ['shop.n0', 'bank'],
    ['bank', 'shop.n1'],
  ])
    expect(await covered(page, { text, from, to, inside: 'shop.n0' }, 'sketch'), `${from} > ${to}`).not.toContain('head');
});

// three arrows between a system and an outer box, two with long sentences: in the copy too, each head is
// whole. Excalidraw leaves the line out behind an attached text and 5 px around it
for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const direction of ['horizontal', 'vertical'])
    test(`in ${style}, ${direction}, the copy to Excalidraw leaves the heads of parallel arrows whole`, async ({ editor }) => {
      const long = '"Tells the changes of the entries to the" "Kafka, port 9092"';
      await editor.open(
        `shop = system "Shop" {
  direction ${direction}
  n0 = database "Items"
  n1 = database "Orders"
  n2 = web "Site"
  n3 = service "Stock"
}
e0 = external "Partner"
shop.n1 -> shop.n3 "Uses" "SQL"
shop.n2 -> e0 "Reads pending messages from the" "Kafka, port 9092"
shop.n2 -> e0 ${long}
e0 -> shop.n2 ${long}
`,
        { style },
      );
      await editor.enter('Shop');
      await editor.menu('Export', /Excalidraw/);
      await expect(editor.toast).toContainText('Excalidraw');
      const { elements } = JSON.parse(await editor.copied()),
        arrows = elements.filter(e => e.type === 'arrow'),
        length = style === 'sketch' ? 25 : 15;
      expect(arrows).toHaveLength(4);
      const texts = elements
        .filter(e => e.type === 'text' && /9092|SQL/.test(e.text))
        .map(t => {
          const a = arrows.find(q => q.id === t.containerId);
          if (!a) return [t.x, t.y, t.x + t.width, t.y + t.height];
          const p = a.points,
            k = Math.floor((p.length - 1) / 2),
            z = p.length % 2 ? k : k + 1,
            [x, y] = [a.x + (p[k][0] + p[z][0]) / 2, a.y + (p[k][1] + p[z][1]) / 2];
          return [x - t.width / 2 - 5, y - t.height / 2 - 5, x + t.width / 2 + 5, y + t.height / 2 + 5];
        });
      expect(texts).toHaveLength(4);
      for (const a of arrows) {
        const [[fx, fy], [tx, ty]] = a.points.slice(-2).map(([x, y]) => [a.x + x, a.y + y]),
          d = Math.hypot(tx - fx, ty - fy),
          hidden = Array.from({ length }, (_, k) => [tx - ((tx - fx) / d) * k, ty - ((ty - fy) / d) * k]).filter(([x, y]) =>
            texts.some(r => x > r[0] && x < r[2] && y > r[1] && y < r[3]),
          );
        expect(hidden, `from ${fx}, ${fy}`).toEqual([]);
      }
    });
