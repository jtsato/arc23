// The space behind the text of an arrow: its line never shows inside the block of the text.
import { test, expect, model, modelPath, render, STYLES, TOOL } from '../helpers.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FILES = [modelPath('long-texts'), modelPath('store'), path.join(TOOL, 'example', 'digital-bank.arc')];

// The spots of the letters of a text of an arrow, spaces and slits between lines included, that no rectangle of the
// background covers. The outline of the letters covers half of its width around them, so the ends are taken that much in,
// and 2 px more with a wider font, which the rectangles leave room for only up to there
const holes = (page, svg, font) =>
  page.evaluate(
    async ([markup, font]) => {
      document.body.innerHTML = markup;
      const svg = document.querySelector('svg'),
        background = svg.querySelector(':scope > rect').getAttribute('fill'),
        found = [];
      if (font) for (const e of [svg, ...svg.querySelectorAll('[font-family]')]) e.setAttribute('font-family', font);
      await document.fonts.ready;
      for (const g of svg.querySelectorAll('.g')) {
        const text = g.querySelector('text'),
          rects = [...g.querySelectorAll(':scope > rect')].filter(r => r.getAttribute('fill') === background),
          halo = text.getAttribute('stroke-width') / 2 + (font ? 2 : 0),
          lines = [...text.querySelectorAll('tspan')].map(t => ({
            text: t.textContent,
            x: +t.getAttribute('x'),
            y: +t.getAttribute('y'),
            size: +(t.getAttribute('font-size') || text.getAttribute('font-size')),
            width: t.getComputedTextLength(),
          }));
        const at = (x, y, what) => {
          const on = new DOMPoint(x, y);
          found.push(rects.some(r => r.isPointInFill(on)) ? null : `${text.textContent}: ${what}`);
        };
        lines.forEach((l, i) => {
          const half = l.width / 2 - halo,
            // the small letters and the foot of the line
            rows = [l.y - l.size * 0.65, l.y - l.size * 0.3, l.y];
          for (const y of rows) {
            at(l.x - half, y, `start of ${l.text}`);
            at(l.x + half, y, `end of ${l.text}`);
            for (let j = 0; j < l.width; j += 2)
              if (Math.abs(j - l.width / 2) < half) at(l.x - l.width / 2 + j, y, `inside ${l.text}`);
          }
          const next = lines[i + 1];
          if (next)
            for (let y = l.y; y <= next.y - next.size * 0.75; y++)
              for (const dx of [-half, 0, half]) at(l.x + dx, y, `under ${l.text}`);
        });
      }
      return found;
    },
    [svg, font],
  );

for (const style of [...STYLES, 'c4-classic'])
  for (const theme of ['light', 'dark'])
    test(`behind the text of an arrow there is the background, from letter to letter, in ${style}, ${theme}`, async ({
      page,
    }) => {
      let spots = 0;
      // the font of the drawing and, in C4, which uses the one of the computer, a wider one
      for (const font of style === 'sketch' ? [''] : ['', 'Verdana'])
        for (const file of FILES)
          for (const [name, svg] of Object.entries(render(file, style, 'auto', theme))) {
            const found = await holes(page, svg, font);
            spots += found.length;
            expect([...new Set(found.filter(Boolean))], `${name} ${font}`).toEqual([]);
          }
      expect(spots).toBeGreaterThan(1000);
    });

for (const style of STYLES)
  test(`the background is as wide as capitals with accents and the letters of East Asia, in ${style}`, async ({ page }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'arc23-')),
      file = path.join(folder, 'accents.arc');
    try {
      fs.writeFileSync(
        file,
        `a = system "A"
b = system "B"
c = system "C"
d = system "D"
e = system "E"
a -> b "NOTIFICAÇÃO DE ÓRGÃOS E ÁREAS"
b -> c "发送订单通知给客户"
c -> d "고객에게 주문 알림을 보냅니다"
d -> e "ﾃﾞｰﾀを送信"`,
      );
      for (const [name, svg] of Object.entries(render(file, style, 'auto', 'light'))) {
        const found = await holes(page, svg, '');
        expect(found.length).toBeGreaterThan(100);
        expect([...new Set(found.filter(Boolean))], name).toEqual([]);
        // and not much wider, which would hide what is around it
        const extra = await page.evaluate(() =>
          [...document.querySelectorAll('.g')].flatMap(g => {
            const rects = [...g.querySelectorAll(':scope > rect')];
            return [...g.querySelectorAll('tspan')].map((t, i) => rects[i].width.baseVal.value - t.getComputedTextLength());
          }),
        );
        expect(Math.max(...extra), `${name}: ${extra.map(Math.round)}`).toBeLessThan(32);
      }
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

test('the light that runs along an arrow stays under the space behind its text', async ({ editor }) => {
  await editor.open(model('store'));
  await editor.enter('Store on GCP');
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await editor.box('Public API').hover();
  await expect(editor.drawing.locator('.g > .comet:not(.out) + rect')).not.toHaveCount(0);
});
