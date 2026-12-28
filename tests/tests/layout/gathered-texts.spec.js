// The texts of the connections gathered in one arrow: each one is a block of its own, with a space between them, and a
// technology that all share is told once, at the end.
import { test, expect, newFolder, render, TOOL } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const BANK = path.join(TOOL, 'example', 'digital-bank.arc');
// step between two lines of a text, and the space between blocks
const STEP = { sketch: 18, c4: 16, 'c4-classic': 16 },
  SPACE = 8;
const pair = (...links) => ['a = service "Orders"', 'b = database "Store"', ...links, ''].join('\n');
const write = text => {
  const file = path.join(newFolder(), 'm.arc');
  fs.writeFileSync(file, text);
  return file;
};

// the lines of the text of an arrow, cut where the space between two of them is wider than a line
async function blocks(page, file, style, from, to) {
  const svgs = Object.values(render(file, style)).filter(s => s.includes(`data-a="${from}" data-b="${to}"`));
  const lines = await page.evaluate(
    ([markup, from, to]) => {
      document.body.innerHTML = markup.slice(markup.indexOf('<svg'));
      return [...document.querySelectorAll(`.g[data-a="${from}"][data-b="${to}"] tspan`)].map(t => [
        t.textContent,
        +t.getAttribute('y'),
      ]);
    },
    [svgs[0], from, to],
  );
  const found = [];
  lines.forEach(([text, y], i) => {
    const step = i && Math.round(y - lines[i - 1][1]);
    if (i) expect([STEP[style], STEP[style] + SPACE], `step before "${text}"`).toContain(step);
    if (!i || step > STEP[style]) found.push([]);
    found.at(-1).push(text);
  });
  return found.map(b => b.join(' '));
}

for (const style of ['sketch', 'c4', 'c4-classic']) {
  test(`in ${style}, two connections of the digital bank in one arrow are two blocks and one technology`, async ({
    page,
  }) => {
    expect(await blocks(page, BANK, style, 'bank.accounts', 'bank.accountsDb')).toEqual([
      'Reads and writes entries in the',
      'Reads pending messages from the',
      '[SQL, port 5432]',
    ]);
  });

  test(`in ${style}, with different technologies each text carries its own`, async ({ page }) => {
    const file = write(pair('a -> b "Writes the orders in" "SQL"', 'a -> b "Reads the reports of" "JDBC"'));
    expect(await blocks(page, file, style, 'a', 'b')).toEqual([
      'Writes the orders in [SQL]',
      'Reads the reports of [JDBC]',
    ]);
  });

  test(`in ${style}, with three texts there is the first one and "+2", as before`, async ({ page }) => {
    const file = write(pair('a -> b "Writes" "SQL"', 'a -> b "Reads" "JDBC"', 'a -> b "Counts" "ODBC"'));
    expect(await blocks(page, file, style, 'a', 'b')).toEqual(['Writes +2 [SQL, JDBC, ODBC]']);
  });
}

test('a connection with no technology or no text keeps what each one says', async ({ page }) => {
  const one = write(pair('a -> b "Writes" "SQL"', 'a -> b "Reads"'));
  expect(await blocks(page, one, 'sketch', 'a', 'b')).toEqual(['Writes [SQL]', 'Reads']);
  const silent = write(pair('a -> b "Writes" "SQL"', 'a -> b "Reads" "SQL"', 'a -> b "" "JDBC"'));
  expect(await blocks(page, silent, 'sketch', 'a', 'b')).toEqual(['Writes [SQL]', 'Reads [SQL]', '[JDBC]']);
});

test('in c4, "async" goes with the technology, once or in each block', async ({ page }) => {
  const same = write(pair('a --> b "Sends" "AMQP"', 'a --> b "Retries" "AMQP"'));
  expect(await blocks(page, same, 'c4', 'a', 'b')).toEqual(['Sends', 'Retries', '[AMQP, async]']);
  const each = write(pair('a --> b "Sends" "AMQP"', 'a --> b "Retries"'));
  expect(await blocks(page, each, 'c4', 'a', 'b')).toEqual(['Sends [AMQP, async]', 'Retries [async]']);
});

for (const style of ['sketch', 'c4']) {
  test(`in ${style}, the copy to Excalidraw keeps the blocks apart`, async ({ editor }) => {
    await editor.open(fs.readFileSync(BANK, 'utf8'), { style });
    await editor.enter('Digital Bank');
    await editor.menu('Export', /Excalidraw/);
    await expect(editor.toast).toContainText('Excalidraw');
    const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
      text = elements.find(e => e.type === 'text' && e.text.includes('pending'));
    expect(text.text.split('\n\n').map(b => b.replaceAll('\n', ' '))).toEqual([
      'Reads and writes entries in the',
      'Reads pending messages from the',
      '[SQL, port 5432]',
    ]);
  });

  test(`in ${style}, the copy to draw.io keeps the blocks apart`, async ({ editor }) => {
    await editor.open(fs.readFileSync(BANK, 'utf8'), { style });
    await editor.enter('Digital Bank');
    await editor.menu('Export', /draw\.io/);
    await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
    const value = await editor.page.evaluate(async () => {
      const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml');
      return [...d.querySelectorAll('mxCell')].map(c => c.getAttribute('value')).find(v => v?.includes('pending'));
    });
    // as draw.io lays it out: the lines, the blocks, and how much taller the space between two of them makes it
    const { blocks, spaces } = await editor.page.evaluate(value => {
      const label = document.createElement('div');
      label.style.cssText = 'font: 11px Helvetica; line-height: 1.2; position: absolute';
      document.body.append(label);
      const height = html => ((label.innerHTML = html), label.getBoundingClientRect().height),
        parts = value.split(/<div[^>]*><br><\/div>/),
        text = html => ((label.innerHTML = html.replaceAll('<br>', ' ')), label.textContent),
        spaces = (height(value) - parts.reduce((s, p) => s + height(p), 0)) / (parts.length - 1);
      const blocks = parts.map(text);
      label.remove();
      return { blocks, spaces };
    }, value);
    expect(blocks).toEqual(['Reads and writes entries in the', 'Reads pending messages from the', '[SQL, port 5432]']);
    expect(spaces).toBeCloseTo(8, 0);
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
        g = svg.querySelector(`.g[data-a="${from}"][data-b="${to}"]`),
        words = g.querySelector('text').getBBox(),
        overlap = b =>
          words.x + 1 < b.x + b.width &&
          b.x + 1 < words.x + words.width &&
          words.y + 1 < b.y + b.height &&
          b.y + 1 < words.y + words.height,
        found = [...svg.querySelectorAll('.n')].filter(n => overlap(n.getBBox())).map(n => n.dataset.id),
        // the head is the last path of the arrow
        head = [...g.querySelectorAll('path')].at(-1);
      if (overlap(head.getBBox())) found.push('head');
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
    },
    [svg, from, to],
  );
}

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const c of [...BETWEEN, ...TO_FRAME])
    test(`in ${style}, vertical, the text of ${c.name} covers nothing`, async ({ page }) => {
      expect(await covered(page, c, style)).toEqual([]);
    });

// The copy to Excalidraw has one size of line, so the space between blocks is a whole line there. Excalidraw leaves the
// line of an arrow out behind its text and 5 px around it. The space stays where it takes nothing from the head, and
// goes where it would: the distance between the boxes is the one of the screen
const SHORT = ['a -> b "Writes" "SQL"', 'a -> b "Reads" "SQL"'];
// the two connections alone, or beside an arrow with a tall text, which moves all the boxes apart
const COPIES = {
  'keeps the space where the arrow is long': {
    links: [...SHORT, ...PAIRS['two long sentences'].map(t => `c -> d ${t}`)],
    apart: true,
  },
  'drops the space where it would hide the head': { links: SHORT, apart: false },
};
for (const [style, head] of [
  ['sketch', 25],
  ['c4', 15],
])
  for (const [name, { links, apart }] of Object.entries(COPIES))
    test(`in ${style}, vertical, the copy to Excalidraw ${name}`, async ({ editor }) => {
      await editor.open(['direction vertical', 'c = service "Cart"', 'd = database "Data"', pair(...links)].join('\n'), {
        style,
      });
      await editor.menu('Export', /Excalidraw/);
      await expect(editor.toast).toContainText('Excalidraw');
      const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
        words = elements.find(e => e.type === 'text' && e.text.startsWith('Writes')),
        arrow = elements.find(e => e.id === words.containerId),
        tip = arrow.y + arrow.points.at(-1)[1];
      expect(arrow.points.at(-1)[0], 'the arrow is vertical').toBeCloseTo(0, 0);
      expect(words.text.includes('\n\n'), words.text).toBe(apart);
      expect(Math.abs(tip - words.y - words.height / 2) - words.height / 2 - 5).toBeGreaterThanOrEqual(head);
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

// the two arrows between a system and an outer box, one of them with two long sentences: in the copy too, each head is
// whole. Excalidraw leaves the line out behind an attached text and 5 px around it
for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const direction of ['horizontal', 'vertical'])
    test(`in ${style}, ${direction}, the copy to Excalidraw leaves the heads of gathered arrows whole`, async ({ editor }) => {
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
      expect(arrows).toHaveLength(3);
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
      expect(texts).toHaveLength(3);
      for (const a of arrows) {
        const [[fx, fy], [tx, ty]] = a.points.slice(-2).map(([x, y]) => [a.x + x, a.y + y]),
          d = Math.hypot(tx - fx, ty - fy),
          hidden = Array.from({ length }, (_, k) => [tx - ((tx - fx) / d) * k, ty - ((ty - fy) / d) * k]).filter(([x, y]) =>
            texts.some(r => x > r[0] && x < r[2] && y > r[1] && y < r[3]),
          );
        expect(hidden, `from ${fx}, ${fy}`).toEqual([]);
      }
    });
