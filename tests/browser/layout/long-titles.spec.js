// A long title of a drawing, or a long name of a frame, is broken into lines: it is whole on the screen, in the image and
// in both copies, inside the frame or the image, over no box and no arrow. The letters are measured by the browser.
import { test, expect, newFolder, render } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const STYLES = ['sketch', 'c4', 'c4-classic'],
  NAMES = {
    'with spaces': 'Order management and fulfilment platform for every store and warehouse of the company in South America',
    'of one very long word': 'Pneumonoultramicroscopicsilicovolcanoconiosisresearchplatform',
  },
  // a frame around two boxes in a column, with outer boxes that the arrows go to through its top and its bottom
  system = (name, more = '') =>
    `title "${name}"\ns = system "${name}" {\n direction vertical\n a = web "Shop"\n b = service "Orders"\n a -> b "Sends orders"\n${more}}\nu = person "Customer"\ne = external "Payments"\nu -> s.a "Buys"\ns.b -> e "Charges"\n`,
  // the frame of the company takes the title of the drawing
  landscape = name =>
    `title "${name}"\ndirection vertical\na = system "Shop"\nb = system "Stock"\na -> b "Asks"\nu = person "Customer"\nu -> a "Buys"\ne = external "Payments"\nb -> e "Pays"\nb below a\nu left-of a\ne right-of b\n`,
  CASES = {
    'a system': [system, 's.svg'],
    'a system with an outer box at each side': [name => system(name, ' e right-of a\n u left-of b\n'), 's.svg'],
    'a landscape': [landscape, 'overview.svg'],
  };

// the lines of the name of the frame and what is wrong with them, in the drawing inside root
const wrongInDrawing = (page, root, name) =>
  page.evaluate(
    ([root, name]) => {
      const svg = document.querySelector(root),
        plain = s => s.replace(/\s/g, ''),
        // the name of the frame is in no box and no arrow, and comes before the title of the drawing
        text = [...svg.querySelectorAll('text')].find(
          t => !t.closest('.g, .n') && plain(name).startsWith(plain(t.textContent).slice(0, 8)),
        ),
        frame = [...svg.querySelectorAll('rect')].find(r => !r.closest('.g, .n') && r.getAttribute('fill') === 'none').getBBox(),
        t = text.getBBox(),
        wrong = [],
        meets = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      if (plain(text.textContent) !== plain(name)) wrong.push(`only ${text.textContent}`);
      if (t.x < frame.x + 4 || t.y < frame.y + 4 || t.x + t.width > frame.x + frame.width - 4 || t.y + t.height > frame.y + frame.height - 4)
        wrong.push('out of the frame');
      for (const n of svg.querySelectorAll('.n')) if (meets(t, n.getBBox())) wrong.push(`over ${n.dataset.id}`);
      for (const line of svg.querySelectorAll('.g path:not(.hit-path)'))
        for (let d = 0; d <= line.getTotalLength(); d += 3) {
          const p = line.getPointAtLength(d);
          if (meets(t, { x: p.x, y: p.y, width: 0.1, height: 0.1 })) {
            wrong.push('under an arrow');
            break;
          }
        }
      return wrong;
    },
    [root, name],
  );

const imagesOf = (text, style, theme) => {
  const file = path.join(newFolder(), 'long.arc');
  fs.writeFileSync(file, text);
  return render(file, style, 'auto', theme);
};
const show = async (page, svg) => {
  await page.setContent(svg.slice(svg.indexOf('<svg')));
  await page.evaluate(() => document.fonts.ready);
};

for (const style of STYLES)
  for (const [kind, name] of Object.entries(NAMES)) {
    test(`in the images of ${style}, the name of a frame ${kind} is whole in it`, async ({ page }) => {
      for (const [where, [text, file]] of Object.entries(CASES))
        for (const theme of ['light', 'dark']) {
          await show(page, imagesOf(text(name), style, theme)[file]);
          expect(await wrongInDrawing(page, 'svg', name), `${where}, ${theme}`).toEqual([]);
        }
    });

    test(`on the screen in ${style}, the name of a frame ${kind} is whole in it, in light and dark`, async ({ editor }) => {
      await editor.open(landscape(name), { style });
      for (const colorScheme of ['light', 'dark']) {
        await editor.page.emulateMedia({ colorScheme });
        expect(await wrongInDrawing(editor.page, '#drawing', name), colorScheme).toEqual([]);
      }
    });

    // the label of draw.io, drawn as it does: HTML in Helvetica or Comic Sans, in the room that the style leaves
    test(`in the copies of ${style}, the name of a frame ${kind} is whole in it`, async ({ editor }) => {
      const { page } = editor;
      await editor.open(landscape(name), { style });
      await editor.menu('Export', 'Copy to draw.io');
      const found = await page.evaluate(async () => {
        const doc = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml'),
          read = cell => {
            const o = cell.closest('object'),
              g = cell.querySelector('mxGeometry');
            return {
              id: (o ?? cell).id || (o ?? cell).getAttribute('id'),
              html: o ? o.getAttribute('label').replace(/%(\w+)%/g, (m, k) => o.getAttribute(k) ?? m) : cell.getAttribute('value'),
              style: Object.fromEntries(cell.getAttribute('style').split(';').map(v => v.split('='))),
              parent: cell.getAttribute('parent'),
              rect: ['x', 'y', 'width', 'height'].map(k => +g.getAttribute(k)),
            };
          },
          cells = [...doc.querySelectorAll('mxCell[vertex]')].map(read),
          frame = cells.find(c => c.id === 'box-level'),
          // in Sketch the title is a cell of its own, and in C4 the label of the frame
          title = cells.find(c => c.id === 'title' && c.parent === frame.id) ?? frame,
          { style } = title,
          label = document.createElement('div'),
          n = k => +(style[k] ?? 0);
        label.innerHTML = title.html;
        const wraps = style.whiteSpace === 'wrap',
          space = title === frame ? n('spacing') : 0;
        label.style.cssText = `position:absolute;left:0;top:0;line-height:1.2;font:${n('fontSize') || 12}px ${style.fontFamily ?? 'Helvetica'};white-space:${wraps ? 'normal' : 'nowrap'};overflow-wrap:normal;${wraps ? `width:${title.rect[2] - 2 * space - n('spacingLeft') - n('spacingRight')}px` : ''}`;
        document.body.append(label);
        const range = document.createRange();
        range.selectNodeContents(label);
        const { width } = range.getBoundingClientRect(),
          height = label.offsetHeight,
          [x, y, w, h] = title.rect,
          inFrame = title === frame,
          left = inFrame ? space + n('spacingLeft') : x + (w - width) / 2,
          top = inFrame ? h - space - n('spacingBottom') - height : y + (h - height) / 2,
          boxes = cells.filter(c => c.parent === frame.id && c !== title).map(c => c.rect);
        // it would be over the Menu
        label.remove();
        return {
          text: label.textContent,
          sides: [left, top, frame.rect[2] - left - width, frame.rect[3] - top - height],
          over: boxes.filter(b => left < b[0] + b[2] && left + width > b[0] && top < b[1] + b[3] && top + height > b[1]).length,
        };
      });
      expect(found.text.replace(/\s/g, '')).toContain(name.replace(/\s/g, ''));
      for (const side of found.sides) expect(side).toBeGreaterThan(3);
      expect(found.over).toBe(0);

      await editor.menu('Export', 'Copy to Excalidraw');
      const { elements } = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())),
        [frame] = elements,
        plain = s => s.replace(/\s/g, ''),
        title = elements.find(e => e.type === 'text' && plain(e.text) === plain(name));
      expect(title.text.split('\n').length).toBeGreaterThan(1);
      expect(title.x).toBeGreaterThan(frame.x + 3);
      expect(title.y).toBeGreaterThan(frame.y + 3);
      expect(title.x + title.width).toBeLessThan(frame.x + frame.width - 3);
      expect(title.y + title.height).toBeLessThan(frame.y + frame.height - 3);
      const over = elements.filter(
        e =>
          e.type === 'rectangle' &&
          e !== frame &&
          title.x < e.x + e.width &&
          title.x + title.width > e.x &&
          title.y < e.y + e.height &&
          title.y + title.height > e.y,
      );
      expect(over).toEqual([]);
    });
  }

for (const style of ['c4', 'c4-classic'])
  for (const [kind, name] of Object.entries(NAMES))
    test(`the title of a drawing ${kind} is whole in its image and in its copies, in ${style}`, async ({ page, editor }) => {
      const text = `title "${name}"\na = web "A"\nb = web "B"\na -> b "Calls"\n`,
        whole = `System Context: ${name}`.replace(/\s/g, '');
      for (const theme of ['light', 'dark']) {
        await show(page, imagesOf(text, style, theme)['overview.svg']);
        const lines = await page.evaluate(() => {
          const svg = document.querySelector('svg'),
            view = svg.viewBox.baseVal,
            title = svg.querySelector('text[font-size="19"]'),
            b = title.getBBox(),
            room = Math.min(view.x + view.width - b.x - b.width, view.y + view.height - b.y - b.height);
          return [...title.querySelectorAll('tspan')].map(t => ({ text: t.textContent, room }));
        });
        expect(lines.length, theme).toBeGreaterThan(1);
        expect(lines.map(l => l.text).join('').replace(/\s/g, '')).toBe(whole);
        for (const { text, room } of lines) expect(room, text).toBeGreaterThan(3);
      }
      await editor.open(text, { style });
      await editor.menu('Export', 'Copy to Excalidraw');
      const { elements } = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
      const words = elements.filter(e => e.type === 'text').map(e => e.text);
      expect(words.join('').replace(/\s/g, '')).toContain(whole);
      await editor.menu('Export', 'Copy to draw.io');
      const cells = await page.evaluate(async () => {
        const doc = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml'),
          own = doc.querySelector('object#title, object[id="title"]');
        // C4 Classic has one label, that breaks by itself; C4 has a text for each line
        if (!own) return [...doc.querySelectorAll('mxCell[value]')].map(c => c.getAttribute('value').replace(/<[^>]*>/g, '')).join('');
        const label = document.createElement('div'),
          g = own.querySelector('mxGeometry');
        label.innerHTML = own.getAttribute('label').replace(/%(\w+)%/g, (m, k) => own.getAttribute(k) ?? '');
        label.style.cssText = `position:absolute;font:12px/1.2 Helvetica;width:${g.getAttribute('width') - 4}px`;
        document.body.append(label);
        return { wide: label.scrollWidth - label.clientWidth, high: label.offsetHeight - g.getAttribute('height'), text: label.textContent };
      });
      if (typeof cells === 'string') expect(cells.replace(/\s/g, '')).toContain(whole);
      else {
        expect(cells.wide).toBeLessThanOrEqual(0);
        expect(cells.high).toBeLessThanOrEqual(0);
        expect(cells.text.replace(/\s/g, '')).toContain(name.replace(/\s/g, ''));
      }
    });
