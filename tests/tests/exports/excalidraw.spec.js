import { test, expect, model, newFolder, MODELS, STYLES, TOOL } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

for (const style of STYLES)
  for (const [name, levelTitle] of [
    ['store', 'Store on GCP'],
    ['round-trip', 'Shop'],
    ['hints', 'Shop'],
    ['cycle', null],
  ])
    test(`copy of ${name} in ${style}`, { tag: name === 'store' ? '@browsers' : [] }, async ({ editor }) => {
      await editor.open(model(name), { style });
      if (levelTitle) await editor.enter(levelTitle);
      const drawn = await editor.drawing.locator('.g').count(),
        titles = await editor.titles();
      await editor.menu('Export', 'Copy to Excalidraw');
      await expect(editor.toast).toHaveText('Level copied. Paste it into Excalidraw.');
      const c = JSON.parse(await editor.copied());
      expect(c.type).toBe('excalidraw/clipboard');
      const E = new Map(c.elements.map(e => [e.id, e]));
      expect(E.size, 'repeated ids').toBe(c.elements.length);
      const copied = c.elements.filter(e => e.type === 'arrow');
      expect(copied.length).toBe(drawn);
      for (const f of copied)
        for (const p of ['startBinding', 'endBinding']) {
          const q = E.get(f[p].elementId);
          expect(q, 'arrow attached to a box that exists').toBeTruthy();
          expect(q.boundElements.some(b => b.id === f.id)).toBe(true);
        }
      for (const e of c.elements) {
        for (const k of ['x', 'y', 'width', 'height']) expect(Number.isFinite(e[k]), `${e.type}.${k}`).toBe(true);
        if (e.containerId) expect(E.has(e.containerId)).toBe(true);
      }
      const texts = c.elements
        .filter(e => e.type === 'text')
        .map(e => e.text)
        .join('\n');
      for (const t of titles) expect(texts.replace(/\n/g, ' ')).toContain(t);
    });

test('in the copy of a C4 level, the title stands in its band as in the drawing', async ({ editor }) => {
  await editor.open(model('store'), { style: 'c4' });
  await editor.enter('Store on GCP');
  const drawn = await editor.drawing.locator(':scope > text').first().getAttribute('y'),
    boxes = await editor.drawing.locator('.n[data-id^="store."]').evaluateAll(l =>
      l.map(n => {
        const b = n.getBBox();
        return b.y + b.height;
      }),
    );
  await editor.menu('Export', 'Copy to Excalidraw');
  const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
    title = elements.find(e => e.type === 'text' && e.text === 'Store on GCP' && !e.containerId);
  // the line of the letters is 20 below the top of the text
  expect(title.y + 20).toBeCloseTo(+drawn, 0);
  expect(boxes.length).toBeGreaterThan(0);
  expect(title.y).toBeGreaterThanOrEqual(Math.max(...boxes));
});

const TEXTS = [
  ...MODELS.map(model),
  ...fs
    .readdirSync(path.join(TOOL, 'example'))
    .filter(f => f.endsWith('.arc'))
    .map(f => fs.readFileSync(path.join(TOOL, 'example', f), 'utf8')),
];
const rect = (e, x = e.x, y = e.y) => [x, y, x + e.width, y + e.height];
const meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
// whether the line of an arrow goes through a rectangle
const through = (a, r) =>
  a.points.slice(1).some((q, i) => {
    const p = a.points[i],
      n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])) || 1;
    return Array.from({ length: n + 1 }, (_, k) => [0, 1].map(j => p[j] + ((q[j] - p[j]) * k) / n)).some(
      ([x, y]) => a.x + x >= r[0] && a.x + x <= r[2] && a.y + y >= r[1] && a.y + y <= r[3],
    );
  });
// where Excalidraw shows a text attached to an arrow: at its middle point, or at the middle of its middle segment, which
// is on the curve when the arrow is round
const attachedRect = (a, t) => {
  const p = a.points,
    i = Math.floor((p.length - 1) / 2),
    at = k => p[Math.max(0, Math.min(p.length - 1, k))],
    mid = [0, 1].map(k =>
      p.length % 2
        ? p[i][k]
        : a.roundness
          ? (9 * (at(i)[k] + at(i + 1)[k]) - at(i - 1)[k] - at(i + 2)[k]) / 16
          : (p[i][k] + p[i + 1][k]) / 2,
    );
  return rect(t, a.x + mid[0] - t.width / 2, a.y + mid[1] - t.height / 2);
};

for (const [style, arrows] of [
  ['sketch', 'straight'],
  ['c4', 'straight'],
  ['c4', 'curved'],
  ['c4-classic', 'straight'],
])
  test(`in the copy, a text of an arrow comes loose only where it would be over something else, and always off the title of the frame, in ${style} with ${arrows} arrows`, async ({
    editor,
  }) => {
    const folder = path.join(newFolder(), 'arc23');
    fs.cpSync(TOOL, folder, { recursive: true });
    const colors = path.join(folder, 'colors.js');
    fs.writeFileSync(
      colors,
      fs.readFileSync(colors, 'utf8').replace("c4Arrows: 'straight'", `c4Arrows: '${arrows}'`),
    );
    await editor.open('a = web "A"', {
      style: style === 'sketch' ? 'sketch' : 'c4',
      url: pathToFileURL(path.join(folder, 'editor.html')).href,
    });
    if (style === 'c4-classic') await editor.setStyle('c4-classic');
    let levels = 0,
      freed = 0,
      backed = 0;
    for (const text of TEXTS) {
      await editor.load(text);
      await expect(editor.status).not.toHaveClass(/error/);
      const copies = await editor.page.evaluate(
        text =>
          Arc23.levelsOf(Arc23.parse(text))
            .filter(Boolean)
            .map(level => {
              Arc23.editor.goTo(level);
              return {
                level,
                elements: JSON.parse(Arc23.EXPORT_LIST.find(x => x.id === 'excalidraw').copy(Arc23.editor.state)).elements,
                edges: Arc23.editor.state.scene.edges.map(e => ({
                  text: e.text.join('\n'),
                  beside: e.beside,
                  moved: e.moved,
                  at: e.labelAt,
                })),
              };
            }),
        text,
      );
      for (const { level, elements, edges } of copies) {
        const E = new Map(elements.map(e => [e.id, e])),
          // the texts of the drawing that are not in a box, an arrow or the legend; the group t is of a text with a background
          loose = elements.filter(
            e => e.type === 'text' && !e.containerId && (!e.groupIds.length || /t\d+$/.test(e.groupIds[0])),
          ),
          titles = loose.filter(t => t.fontSize !== 15),
          arrowsDrawn = elements.filter(e => e.type === 'arrow');
        if (!titles.length) continue;
        levels++;
        expect(arrowsDrawn.length).toBe(edges.length);
        // the text of each arrow, where it shows
        const texts = edges.flatMap((e, i) => {
          if (!e.text) return [];
          const a = arrowsDrawn[i],
            // the line of the copy passes through a loose text, or by its side, where one of a pair of arrows has it
            onLine = t => through(a, [t.x - 16, t.y - 16, t.x + t.width + 16, t.y + t.height + 16]),
            attached = elements.find(t => t.type === 'text' && t.containerId === a.id),
            t =
              attached ||
              loose.find(t => t.text === e.text && Math.abs(t.x + t.width / 2 - e.at[0]) < 1) ||
              // one that moved is on the line of the copy, or beside it
              loose.find(t => t.text.replace(/\n+/g, '\n') === e.text && onLine(t));
          expect(t, `${level}, ${e.text}: beside its arrow`).toBeTruthy();
          return [{ ...e, a, t, r: attached ? attachedRect(a, t) : rect(t) }];
        });
        const boxes = elements.filter(
          e =>
            e.type === 'rectangle' &&
            e.groupIds.length &&
            // not the background of a loose text
            !/t\d+$/.test(e.groupIds[0]) &&
            (style === 'sketch' ? e.width === 204 && e.height === 158 : e.strokeColor === 'transparent'),
        );
        // where the copy would rather have each text, and what it would be over there
        const frame = arrowsDrawn.length && elements.find(e => e.type === 'rectangle' && !e.groupIds.length),
          usual = texts.map(u =>
            u.beside
              ? [u.at[0] - u.t.width / 2, u.at[1] - u.t.height / 2, u.at[0] + u.t.width / 2, u.at[1] + u.t.height / 2]
              : attachedRect(u.a, u.t),
          ),
          tip = a => {
            const [[fx, fy], [x, y]] = a.points.slice(-2),
              d = Math.hypot(x - fx, y - fy) || 1,
              back = [x - ((x - fx) / d) * 25, y - ((y - fy) / d) * 25];
            return [
              a.x + Math.min(x, back[0]) - 10,
              a.y + Math.min(y, back[1]) - 10,
              a.x + Math.max(x, back[0]) + 10,
              a.y + Math.max(y, back[1]) + 10,
            ];
          },
          acrossFrame = r => {
            const f = rect(frame);
            return meet(r, f) && !(r[0] > f[0] + 1 && r[1] > f[1] + 1 && r[2] < f[2] - 1 && r[3] < f[3] - 1);
          },
          disturbs = u => {
            const r = attachedRect(u.a, u.t);
            return (
              acrossFrame(r) ||
              boxes.some(b => meet(r, rect(b, b.x - 2, b.y - 2)) || meet(r, rect(b, b.x + 2, b.y + 2))) ||
              texts.some((q, i) => q !== u && (meet(r, usual[i]) || meet(r, q.r))) ||
              arrowsDrawn.some(q => meet(r, tip(q)))
            );
          };
        for (const u of texts) {
          const { beside, a, t, r, text } = u;
          const where = `${level}, ${text}`,
            covers = titles.some(title => meet(attachedRect(a, t), rect(title)));
          for (const title of titles) expect(meet(r, rect(title)), `${where}: over the title`).toBe(false);
          // a text beside its line is loose on the screen already
          if (!t.containerId) {
            // over its line, a loose text has a background of its size behind it, after all the arrows
            const group = t.groupIds[0],
              behind = elements.find(e => e.type === 'rectangle' && group && e.groupIds[0] === group);
            expect(!!behind, `${where}: background`).toBe(through(a, rect(t)));
            if (behind) {
              backed++;
              expect(rect(behind), where).toEqual(rect(t));
              expect([behind.strokeColor, behind.backgroundColor], where).toEqual(['transparent', '#ffffff']);
              const at = elements.indexOf(behind);
              expect(at, where).toBeGreaterThan(Math.max(...arrowsDrawn.map(q => elements.indexOf(q))));
              expect(at, where).toBeLessThan(elements.indexOf(t));
              for (const b of [...boxes, ...titles])
                expect(meet(rect(behind), rect(b)), `${where}: background over a box or the title`).toBe(false);
              for (const q of texts)
                if (q.t !== t) expect(meet(rect(behind), q.r), `${where}: background over ${q.text}`).toBe(false);
            }
          }
          if (beside) continue;
          if (covers) expect(!t.containerId, `${where}: loose`).toBe(true);
          if (t.containerId) continue;
          expect(covers || disturbs(u), `${where}: loose for nothing`).toBe(true);
          freed++;
          for (const b of boxes) expect(meet(r, rect(b)), `${where}: over a box`).toBe(false);
          for (const q of texts)
            if (q.t !== t) expect(meet(r, q.r), `${where}: over ${q.text}`).toBe(false);
        }
        for (const e of elements) {
          if (e.containerId) expect(E.get(e.containerId)?.boundElements.map(b => b.id)).toContain(e.id);
          for (const b of e.boundElements) expect(E.has(b.id), `${level}: bound to nothing`).toBe(true);
        }
      }
    }
    expect(levels).toBeGreaterThan(20);
    expect(freed).toBeGreaterThan(0);
    expect(backed).toBeGreaterThan(0);
    test.info().annotations.push({ type: 'count', description: `freed ${freed}, backed ${backed}` });
  });

for (const style of STYLES)
  test(`in the copy of a row of boxes, the arrows that go around the ones in the middle keep their way, in ${style}`, async ({
    editor,
  }) => {
    await editor.open(model('shop-in-a-row'), { style });
    await editor.enter('Shop');
    await editor.menu('Export', 'Copy to Excalidraw');
    await expect(editor.toast).toHaveText('Level copied. Paste it into Excalidraw.');
    const { elements } = JSON.parse(await editor.copied()),
      // the title of a box, and not its body, which in C4 is a rectangle with no color
      at = name => {
        const t = elements.find(e => e.type === 'text' && e.text === name && e.groupIds.length);
        return rect(t);
      },
      arrows = elements.filter(e => e.type === 'arrow'),
      around = arrows.filter(a => a.fixedSegments);
    expect(arrows).toHaveLength(3);
    // without fixed segments, Excalidraw would draw them straight through the boxes
    expect(around).toHaveLength(2);
    for (const a of around) {
      expect(a.elbowed).toBe(true);
      expect(a.fixedSegments.map(s => s.index)).toEqual([2, 3, 4]);
      for (const name of ['Orders', 'Database', 'Site']) expect(through(a, at(name)), name).toBe(false);
    }
  });

for (const style of ['c4', 'c4-classic'])
  test(`in the copy in ${style}, a title of more than two lines is whole in every shape`, async ({ editor }) => {
    const titles = ['Personal Banking Customer', 'Amazon Web Services Simple Email Service'],
      kinds = ['person', 'service', 'database', 'queue', 'storage', 'mobile', 'web', 'files', 'component', 'system'];
    for (const title of titles) {
      await editor.open(kinds.map((kind, i) => `b${i} = ${kind} "${title}" "What it does"\n`).join(''), { style });
      await editor.menu('Export', 'Copy to Excalidraw');
      await expect(editor.toast).toHaveText('Level copied. Paste it into Excalidraw.');
      const groups = new Map();
      for (const e of JSON.parse(await editor.copied()).elements)
        if (e.type === 'text' && e.groupIds.length)
          groups.set(e.groupIds[0], [...(groups.get(e.groupIds[0]) || []), e.text.replace(/\n/g, ' ')]);
      const boxes = [...groups.values()].map(rows => rows.join(' ')).filter(text => text.includes('What it does'));
      expect(boxes.length).toBe(kinds.length);
      for (const text of boxes) expect(text.startsWith(`${title} [`), text).toBe(true);
    }
  });
