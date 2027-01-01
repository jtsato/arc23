// The title of a box in Sketch: at the normal size, in up to three lines, with everything inside the box. The letters are
// measured by the browser.
import { test, expect, newFolder, render, random } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const TEXT = 'Takes the payments of every store and answers each one',
  STACK = 'Java, Spring Boot, Kafka, PostgreSQL and Redis',
  CUT = 'International Payment Processing Platform for the Stores of South America',
  TITLES = [
    'Payments',
    'Payment Gateway',
    'Core Banking System',
    'Amazon Web Services Simple Email Service',
    CUT,
    'Pneumonoultramicroscopicsilicovolcanoconiosis',
    'CUSTOMER ACCOUNT ADMINISTRATION',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'NOON HOOD QUOIN IIIIIIIIIIIIIIIIIIIIIII',
    'ÇÇÇÇÇÇÇÇÇ ÁÁÁÁÁÁÁÁÁ ÓÓÓÓÓÓÓ',
    'ÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍÍ ÓÓÓÓÓÓÓÓÓÓÓÓÓÓÓ',
    'Gestão Management Cadastro Platform',
    'Orders → Stock | Payments → Bank | Audit',
    ...'Compartilhamento Interoperabilidade OrderManagement PaymentProcessor payments-gateway customer-accounts NOTIFICATIONS Kundenverwaltung документооборот'.split(' '),
    'Gestão de Operações e Conciliação',
    'Сервис управления заказами магазина',
    '注文管理サービスプラットフォーム',
  ],
  ALPHABETS = ['abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'WMwm', 'ãçéêíõúbdgpq', 'ÁÃÇÉÊÍÕÚQJ', 'абвгдежзийклмнопрстуфхцчшщъыьэюя', 'abcABC→|'],
  // half of them with one very long word
  randomTitles = seed => {
    const next = random(seed);
    return Array.from({ length: 140 }, (_, i) => {
      const letters = [...ALPHABETS[i % ALPHABETS.length]],
        word = most => Array.from({ length: 1 + next(most) }, () => letters[next(letters.length)]).join('');
      return i % 2 ? word(45) : Array.from({ length: 1 + next(6) }, () => word(11)).join(' ');
    });
  },
  // every title with and without texts under it and parts inside
  modelOf = titles =>
    titles
      .flatMap((t, i) => [
        `a${i} = service "${t}"`,
        `b${i} = service "${t}" "${TEXT}" "Java"`,
        `c${i} = system "${t}" "Short" "Java" {\n x = service "X"\n}`,
        `d${i} = system "${t}" "${TEXT}" "${STACK}" {\n x = service "X"\n}`,
      ])
      .join('\n');

// What is wrong in the boxes of a drawing, by the ink of each line: the letters, and not the room that the font asks for.
// Between two lines, the accents of the capitals and the bars do not count: they may come up to what is right over them
const wrongIn = (page, root, titles) =>
  page.evaluate(async ([root, titles]) => {
    await document.fonts.ready;
    const pen = document.createElement('canvas').getContext('2d'),
      wrong = [],
      LIMIT = 188,
      // how wide a line is in the font of the drawing, with no rounding
      widthOf = text => pen.measureText(text).width / 100,
      isWide = (text, limit) => widthOf(text) > limit;
    for (const n of document.querySelectorAll(`${root} .n`)) {
      const box = n.querySelector('.hit').getBBox(),
        icon = n.querySelector('g').getBBox(),
        title = n.querySelector('text[font-weight="500"]'),
        say = what => wrong.push(`${title.textContent}: ${what}`),
        lines = [...n.querySelectorAll('text')].flatMap(text => {
          const { fontFamily, fontSize, fontWeight } = getComputedStyle(text),
            parts = text.querySelector('tspan') ? [...text.querySelectorAll('tspan')] : [text];
          pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
          return parts
            .filter(p => p.textContent)
            .map(p => {
              const y = p.getStartPositionOfChar(0).y,
                m = pen.measureText(p.textContent),
                plain = pen.measureText(p.textContent.replace(/\p{Lu}/gu, c => c.normalize('NFD')[0]).replaceAll('|', '')),
                width = p.getComputedTextLength();
              return {
                isTitle: text === title,
                words: p.textContent,
                left: box.x + box.width / 2 - width / 2,
                right: box.x + box.width / 2 + width / 2,
                top: y - m.actualBoundingBoxAscent,
                bottom: y + m.actualBoundingBoxDescent,
                bodyTop: y - plain.actualBoundingBoxAscent,
                bodyBottom: y + plain.actualBoundingBoxDescent,
              };
            });
        });
      // Only what does not fit is broken in the middle or cut. The characters that the font of Sketch does not have come
      // from one of the computer, and its width is only about known
      const whole = titles[+n.dataset.id.slice(1)],
        isForeign = /[^\0-\u017f\u2010-\u2026]/.test(whole),
        shown = lines.filter(l => l.isTitle).map(l => l.words),
        isCut = shown.at(-1).endsWith('…'),
        limit = isForeign ? LIMIT * 0.85 : LIMIT - 0.01,
        // in a drawing seen from far, as so many boxes on the screen, the browser rounds the width of each letter
        edge = isForeign || root !== 'svg' ? 1 : 4;
      pen.font = `500 2100px ${getComputedStyle(title).fontFamily}`;
      let at = 0;
      for (const line of isCut ? shown.slice(0, -1) : shown) {
        at += line.length;
        if (at === whole.length) break;
        if (whole[at] === ' ') at++;
        else {
          const from = whole.lastIndexOf(' ', at - 1) + 1,
            [word] = whole.slice(from).split(' ');
          if (!isWide(word, limit)) say(`${word} is broken and fits`);
        }
      }
      if (isCut) {
        let count = 1,
          line = '';
        for (const word of whole.split(' ')) {
          const longer = line ? line + ' ' + word : word;
          if (!isWide(longer, limit)) {
            line = longer;
            continue;
          }
          if (line) count++;
          line = '';
          for (const sign of word) {
            if (line && isWide(line + sign, limit)) {
              count++;
              line = '';
            }
            line += sign;
          }
        }
        if (count <= 3) say('is cut and fits');
      }
      if (parseFloat(getComputedStyle(title).fontSize) !== 21) say('not at the normal size');
      const b = title.getBBox();
      if (b.x < box.x + edge || b.x + b.width > box.x + box.width - edge) say(`${b.width.toFixed()} wide`);
      if (lines.filter(l => l.isTitle).length > 3) say('more than three lines');
      // the technology is right under the title, in its line, whole or with an ellipsis
      const under = lines.filter(l => !l.isTitle),
        tech = { b: /^Java$/, c: /^Java$/, d: /^Java, .*…$/ }[n.dataset.id[0]];
      if (tech && !tech.test(under[0]?.words)) say(`no technology, but ${under[0]?.words}`);
      if (tech && (under[0].left < box.x + 4 || under[0].right > box.x + box.width - 4)) say('technology out of the sides');
      if (lines[0].top < icon.y + icon.height) say('over the icon');
      lines.forEach((l, i) => {
        if (l.bottom > box.y + box.height - 5) say(`${l.words} out of the box`);
        if (l.isTitle && (l.left < box.x + edge || l.right > box.x + box.width - edge)) say(`${l.words} out of the sides`);
        // the browser rounds each of these up to a whole pixel
        if (i && l.bodyTop < lines[i - 1].bodyBottom - 1) say(`${l.words} over ${lines[i - 1].words}`);
      });
    }
    return wrong;
  }, [root, titles]);

for (const [what, titles] of [['chosen', TITLES], ['random', randomTitles(65)]]) {
  test(`in the images, ${what} titles are at the normal size inside their boxes, in light and dark`, async ({ page }) => {
    const file = path.join(newFolder(), 'titles.arc');
    fs.writeFileSync(file, modelOf(titles));
    for (const theme of ['light', 'dark']) {
      const svg = render(file, 'sketch', 'auto', theme)['overview.svg'];
      await page.setContent(svg.slice(svg.indexOf('<svg')));
      expect(await wrongIn(page, 'svg', titles), theme).toEqual([]);
    }
  });

  test(`on the screen, ${what} titles are at the normal size inside their boxes, in light and dark`, async ({ editor }) => {
    await editor.open('');
    await editor.load(modelOf(titles));
    for (const colorScheme of ['light', 'dark']) {
      await editor.page.emulateMedia({ colorScheme });
      expect(await wrongIn(editor.page, '#drawing', titles), colorScheme).toEqual([]);
    }
  });
}

test('the box of an open component has the same lines, inside its border', async ({ editor }) => {
  await editor.open(`s = system "S" {\n  c = service "C" {\n    a = service "${CUT}" "${TEXT}" "Java"\n    u = web "U"\n    u -> a "Uses"\n    a -> u "Answers"\n  }\n}\n`);
  await editor.enter('S');
  await editor.enter('C');
  const lines = () => editor.drawing.locator('.level-box text[font-weight="500"][font-size="21"]').locator('tspan').allTextContents();
  const outside = await editor.box(CUT).locator('text[font-weight="500"] tspan').allTextContents();
  expect(outside).toEqual(['International', 'Payment', 'Processing…']);
  await editor.enter(CUT);
  expect(await lines()).toEqual(outside);
  const { frame, texts } = await editor.drawing.evaluate(d => {
    const rect = q => (({ x, y, width, height }) => [x, y, x + width, y + height])(q.getBBox());
    return { frame: rect(d.querySelector('.level-box rect')), texts: [...d.querySelectorAll('.level-box text')].map(rect) };
  });
  expect(texts.length).toBeGreaterThan(1);
  for (const [x0, y0, x1, y1] of texts) {
    expect(x0).toBeGreaterThan(frame[0]);
    expect(y0).toBeGreaterThan(frame[1]);
    expect(x1).toBeLessThan(frame[2]);
    expect(y1).toBeLessThan(frame[3]);
  }
});

const linesOnScreen = editor =>
  editor.drawing.locator('.n').evaluateAll(l =>
    l.map(n => {
      const t = n.querySelector('text[font-weight="500"]'),
        spans = [...t.querySelectorAll('tspan')];
      return (spans.length ? spans : [t]).map(s => s.textContent);
    }),
  );

// the first line under the title of each box: the technology, when it has one
const techOnScreen = async editor => {
  const all = await editor.drawing.locator('.n').evaluateAll(l => l.map(n => n.querySelector('text[font-size="14"] tspan')?.textContent));
  expect(new Set(all)).toEqual(new Set([undefined, 'Java', 'Java, Spring Boot, Kafka…']));
  return all;
};

test('the copy to Excalidraw has the same lines at a normal size, all inside the box', async ({ editor }) => {
  await editor.open(modelOf(TITLES));
  const screen = await linesOnScreen(editor),
    tech = await techOnScreen(editor);
  await editor.menu('Export', 'Copy to Excalidraw');
  const { elements } = JSON.parse(await editor.copied()),
    boxes = elements.filter(e => e.type === 'rectangle' && e.width === 204 && e.height === 158);
  expect(boxes.length).toBe(screen.length);
  boxes.forEach((box, i) => {
    const texts = elements.filter(e => e.type === 'text' && e.groupIds[0] === box.groupIds[0]);
    expect(texts[0].text.split('\n')).toEqual(screen[i]);
    expect(texts[0].fontSize).toBe(20);
    expect(texts[1]?.text.split('\n')[0]).toBe(tech[i]);
    // the icon ends 54 below the top
    expect(texts[0].y).toBeGreaterThanOrEqual(box.y + 54);
    if (texts[1]) expect(texts[1].y).toBeGreaterThanOrEqual(texts[0].y + texts[0].height);
    expect(texts.at(-1).y + texts.at(-1).height).toBeLessThan(box.y + box.height - 4);
  });
});

// the label of draw.io, drawn as it does: HTML in Comic Sans, or the font of the page where there is none, in the width
// and from the height that the style of the box leaves
test('the copy to draw.io has the same lines at a normal size, all inside the box', async ({ editor }) => {
  await editor.open(modelOf(TITLES));
  const screen = await linesOnScreen(editor),
    tech = await techOnScreen(editor);
  await editor.menu('Export', 'Copy to draw.io');
  const text = await editor.copied(),
    found = await editor.page.evaluate(text => {
      const doc = new DOMParser().parseFromString(text, 'text/xml');
      return [...doc.querySelectorAll('mxCell[vertex]')]
        .filter(c => c.getAttribute('style').startsWith('shape=label'))
        .map(c => {
          const style = Object.fromEntries(c.getAttribute('style').split(';').map(v => v.split('='))),
            n = k => +(style[k] ?? 0),
            label = document.createElement('div');
          label.innerHTML = c.getAttribute('value');
          label.style.cssText = `position:absolute;font:12px/1.2 "Comic Sans MS","Comic Relief";text-align:center;width:${204 - 2 * n('spacing') - n('spacingLeft') - n('spacingRight')}px`;
          document.body.append(label);
          const fonts = [...label.querySelectorAll('font')],
            // one that draw.io would break again takes the height of two
            again = fonts.filter(f => f.getClientRects().length > 1).map(f => f.textContent),
            bottom = n('spacing') + n('spacingTop') + label.offsetHeight,
            title = [...label.querySelectorAll('b font')];
          label.remove();
          const under = fonts.filter(f => !title.includes(f)).map(f => f.textContent);
          return { title: title.map(f => f.textContent), tech: under[0], sizes: title.map(f => f.style.fontSize), again, bottom };
        });
    }, text);
  expect(found.map(f => f.title)).toEqual(screen);
  expect(found.map(f => f.tech)).toEqual(tech);
  for (const { title, sizes, again, bottom } of found) {
    expect(new Set(sizes), title[0]).toEqual(new Set(['20px']));
    expect(again).toEqual([]);
    expect(bottom, title[0]).toBeLessThan(158 - 4);
  }
});
