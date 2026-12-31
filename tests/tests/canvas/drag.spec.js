import { test, expect, model, random, limits, STYLES } from '../../helpers.js';

const AGENT = model('agent'),
  SYSTEM = 'Always-on agent';

test('dragging writes the position, and Automatic undoes it', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(AGENT);
  await editor.hideCode();
  await editor.enter(SYSTEM);
  const b = await editor.box('Timers').boundingBox();
  const toast = await editor.drag(editor.box('Memory'), b.x + b.width / 2, b.y + b.height * 1.2, () =>
    editor.toast.innerText(),
  );
  expect(toast).toBe('Drop: below “Timers”');
  expect((await editor.hints()).some(l => l.startsWith('memory '))).toBe(true);
  await editor.undo();
  expect(await editor.text()).toBe(AGENT);
});

test('dragging farther below Timers puts Memory inside Outbox, and one undo restores the model', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(AGENT);
  await editor.hideCode();
  await editor.enter(SYSTEM);
  const b = await editor.box('Timers').boundingBox();
  const toast = await editor.drag(editor.box('Memory'), b.x + b.width / 2, b.y + b.height * 1.9, () =>
    editor.toast.innerText(),
  );
  expect(toast).toContain('“Memory” enters “Outbox”');
  const moved = await editor.text();
  expect(moved).toContain('"Table" {\n    memory = files "Memory"');
  expect(moved).toContain('run.loop -> outbox.memory "Reads and updates the"');
  await editor.undo();
  expect(await editor.text()).toBe(AGENT);
});

for (const theme of ['light', 'dark'])
  test(`the place that the box left is marked, and dropping there changes nothing, ${theme}`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await editor.open(AGENT);
    await editor.hideCode();
    await editor.enter(SYSTEM);
    if ((await page.locator('html').getAttribute('data-theme')) !== theme) await page.locator('#theme').click();
    await editor.useSelect();
    const origin = editor.drawing.locator('#overlay .origin'),
      box = editor.box('Memory'),
      b = await box.boundingBox(),
      other = await editor.box('Timers').boundingBox(),
      from = [b.x + b.width / 2, b.y + b.height * 0.3],
      saved = () => page.evaluate(() => [JSON.stringify(localStorage), Arc23.editor.undoStack.length]),
      before = await saved();
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(other.x + other.width / 2, other.y + other.height * 1.9, { steps: 5 });
    await expect(origin).toHaveCount(1);
    const mark = await origin.boundingBox();
    expect(Math.abs(mark.x + mark.width / 2 - b.x - b.width / 2)).toBeLessThan(3);
    expect(Math.abs(mark.y + mark.height / 2 - b.y - b.height / 2)).toBeLessThan(3);
    // back, but not to the exact point
    await page.mouse.move(from[0] + b.width * 0.12, from[1] + b.height * 0.12, { steps: 5 });
    await expect(origin).toHaveCount(1);
    await page.mouse.up();
    await expect(origin).toHaveCount(0);
    expect(await editor.text()).toBe(AGENT);
    expect(await saved()).toEqual(before);
    const after = await box.boundingBox();
    expect([after.x, after.y]).toEqual([b.x, b.y]);
  });

// the offsets, in units of the drawing, are near other slots: beside a neighbor, in a new column and, of an outer box, on
// the same side
test('dropping a box over the place that it left writes nothing, also with another slot near', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(AGENT);
  await editor.hideCode();
  await editor.enter(SYSTEM);
  await editor.useSelect();
  const look = () => page.evaluate(() => [JSON.stringify(localStorage), Arc23.editor.undoStack.length, Arc23.editor.state.scene.nodes.map(n => [n.id, n.x, n.y])]),
    before = await look(),
    ids = before[2].map(n => n[0]);
  for (const [name, dx, dy] of [
    ['worker', 0, -12],
    ['run', 10, 10],
    ['outbox', 0, 20],
    ['memory', 45, 0],
    ['scheduler', -45, 0],
    ['sources', 12, -8],
  ]) {
    const id = ids.find(i => i === name || i.endsWith('.' + name)),
      b = await editor.drawing.locator(`.n[data-id="${id}"]`).boundingBox(),
      scale = await editor.drawing.evaluate(s => s.getScreenCTM().a),
      [x, y] = [b.x + b.width / 2, b.y + b.height * 0.3];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 90, y + 60, { steps: 4 });
    await page.mouse.move(x + dx * scale, y + dy * scale, { steps: 4 });
    await page.mouse.up();
    expect(await editor.text(), name).toBe(AGENT);
    expect(await look(), name).toEqual(before);
  }
});

test('a small move and Esc leave everything as it was', async ({ editor }) => {
  await editor.open(AGENT);
  await editor.enter(SYSTEM);
  const c = editor.box('Timers'),
    b = await c.boundingBox();
  await editor.drag(c, b.x + b.width / 2 + 9, b.y + b.height * 0.3 + 7);
  expect(await editor.text()).toBe(AGENT);
  await editor.drag(c, b.x - 200, b.y - 100, () => editor.page.keyboard.press('Escape'));
  expect(await editor.text()).toBe(AGENT);
});

for (const [side, dx, dy] of [
  ['bottom', 0, 1],
  ['top', 0, -1],
  ['direita', 1, 0],
  ['esquerda', -1, 0],
])
  test(`on the ${side} edge, the frame grows and opens a new row or column`, async ({ editor }) => {
    await editor.open(AGENT);
    await editor.hideCode();
    await editor.enter(SYSTEM);
    const id = 'agent.inbox',
      c = editor.box('Event inbox'),
      m = await editor.frame(),
      b = await c.boundingBox();
    const x = dx ? m.x + (dx > 0 ? m.width : 0) : b.x + b.width / 2,
      y = dy ? m.y + (dy > 0 ? m.height : 0) : b.y + b.height * 0.3;
    const before = await editor.drawing
      .locator(':scope > rect')
      .first()
      .evaluate(r => [+r.getAttribute('width'), +r.getAttribute('height')]);
    const [toast, after] = await editor.drag(c, x, y, async () => [
      await editor.toast.innerText(),
      await editor.drawing
        .locator(':scope > rect')
        .first()
        .evaluate(r => [+r.getAttribute('width'), +r.getAttribute('height')]),
    ]);
    expect(toast).toContain(dy ? 'in a new row' : 'in a new column');
    expect(after[dy ? 1 : 0]).toBeGreaterThan(before[dy ? 1 : 0] + 20);
    const p = await editor.places(),
      e = dy ? 1 : 0,
      s = dx + dy,
      inner = Object.keys(p).filter(k => k.startsWith('agent.') && k !== id);
    for (const k of inner) expect((p[id][e] - p[k][e]) * s, `${id} after ${k}`).toBeGreaterThan(100);
  });

// Payments and Backup are linked to the first and to the last box of the system, and stay together on the right. User is on
// the left
const TWO_ON_A_SIDE = `u = person "User"
s = system "Store" {
  direction horizontal
  h = gateway "Hub"
  k = web "Site"
  l = service "Api"
  m = database "Data"
  n = files "Files"
  h -> k "Calls"
  h -> l "Calls"
  h -> m "Calls"
  h -> n "Calls"
}
p = external "Payments"
q = external "Backup"
u -> s.n "Sends to"
s.k -> p "Pays with"
s.n -> q "Copies to"
`;

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`an outer box dragged beside another goes with all of that side to its middle, in ${style}`, async ({ editor }) => {
    await editor.open(TWO_ON_A_SIDE, { style });
    await editor.hideCode();
    await editor.enter('Store');
    // the corners of the outer boxes, and the middle of the inner ones, in units of the drawing
    const look = () =>
        editor.page.evaluate(() => {
          const { nodes } = Arc23.editor.state.scene,
            inner = nodes.filter(n => !n.ext).map(n => n.y);
          return {
            places: Object.fromEntries(nodes.filter(n => n.ext).map(n => [n.id, [n.x, n.y]])),
            middle: (Math.min(...inner) + Math.max(...inner)) / 2,
          };
        }),
      // the boxes on the right, from the top, are these, with the normal gap and in the middle
      expectTogether = async ids => {
        const { places, middle } = await look();
        ids.forEach((id, i) => {
          // a person is drawn a little higher than a box of its row
          const [x, y] = places[id];
          expect(Math.abs(y - middle - (i - (ids.length - 1) / 2) * 218), id).toBeLessThan(id === 'u' ? 40 : 1);
          expect(Math.abs(x - places[ids[0]][0]), id).toBeLessThan(1);
        });
      };
    await expectTogether(['p', 'q']);
    const before = await look(),
      b = await editor.box('Backup').boundingBox();
    await editor.drag(editor.box('User'), b.x + b.width / 2, b.y + b.height * 1.6);
    await editor.waitDrawing();
    expect(await editor.lines(/^\w+ (below|above|right-of|left-of) /)).toEqual(['u below q']);
    await expectTogether(['p', 'q', 'u']);
    await editor.undo();
    expect(await editor.text()).toBe(TWO_ON_A_SIDE);
    expect(await look()).toEqual(before);
  });

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`an outer box dragged beside an inner one keeps that place, with others on the same side, in ${style}`, async ({
    editor,
  }) => {
    const outer = [0, 1, 2].map(i => `o${i} = external "Out ${i}"\n`).join(''),
      links = [0, 1, 2].map(i => `s.k0 -> o${i} "Uses"\n`).join('');
    await editor.open(`s = system "Store" {\n  direction horizontal\n  k0 = service "Site"\n}\n${outer}${links}`, { style });
    await editor.hideCode();
    await editor.enter('Store');
    const middleOf = async title => {
      const b = await editor.box(title).boundingBox();
      return [b.x + b.width / 2, b.y + b.height / 2, b.width, b.height];
    };
    const [x0, y0, w0] = await middleOf('Out 0');
    await editor.drag(editor.box('Out 1'), x0 + w0 * 1.6, y0);
    await editor.waitDrawing();
    // the width of the place of a box: the shape of a service may be narrower
    const [x1, y1] = await middleOf('Site'),
      [, , w1] = await middleOf('Out 0');
    await editor.drag(editor.box('Out 2'), x1 + w1 * 1.6, y1);
    await editor.waitDrawing();
    expect(await editor.lines(/^\w+ (below|above|right-of|left-of) /)).toEqual(['o1 right-of o0', 'o2 right-of k0']);
    const places = await editor.page.evaluate(() =>
      Object.fromEntries(Arc23.editor.state.scene.nodes.map(n => [n.id, [n.x, n.y]])),
    );
    expect(Math.abs(places.o2[1] - places['s.k0'][1])).toBeLessThan(1);
    expect(places.o0[0]).toBeGreaterThan(places.o2[0] + 204);
    expect(places.o1[0]).toBeGreaterThan(places.o0[0] + 204);
  });

// the band of the title, on the side of the frame where it is
for (const [style, dy] of [
  ['sketch', -1],
  ['c4', 1],
])
  test(`dragged beyond the band of the title in ${style}, the frame does not jump and the box stays out of the band`, async ({
    editor,
  }) => {
    await editor.open(AGENT, { style });
    await editor.hideCode();
    await editor.enter(SYSTEM);
    const c = editor.box('Event inbox'),
      frame = editor.drawing.locator(':scope > rect').first(),
      rect = () => frame.evaluate(r => ['x', 'y', 'width', 'height'].map(a => +r.getAttribute(a))),
      // from the side of the frame where the title is to the nearest inner box
      band = async () => {
        const [, y, , height] = await rect(),
          inner = await editor.drawing.locator('.n[data-id^="agent."]').evaluateAll(l =>
            l.map(n => {
              const b = n.getBBox();
              return [b.y, b.y + b.height];
            }),
          );
        return dy < 0 ? Math.min(...inner.map(q => q[0])) - y : y + height - Math.max(...inner.map(q => q[1]));
      };
    // as arranged by the tool, the nearest box is where the band ends
    const arranged = await band(),
      m = await editor.frame(),
      b = await c.boundingBox();
    const inAir = await editor.drag(c, b.x + b.width / 2, m.y + (dy > 0 ? m.height : 0), rect);
    expect((await rect())[3]).toBeCloseTo(inAir[3], 0);
    expect(await band()).toBeGreaterThanOrEqual(arranged - 1);
  });

test('Clear positions goes back to automatic, and undo brings the positions back', async ({ editor }) => {
  await editor.open(model('hints'));
  await expect(editor.button('Clear positions')).toBeDisabled();
  await editor.enter('Shop');
  await editor.autoArrange();
  expect(await editor.hints()).toEqual([]);
  expect((await editor.lines()).length).toBe(
    model('hints')
      .split('\n')
      .filter(l => l.trim()).length - 5,
  );
  await expect(editor.button('Clear positions')).toBeDisabled();
  await editor.undo();
  expect(await editor.text()).toBe(model('hints'));
});

test('position from the panel', async ({ editor }) => {
  await editor.open(AGENT);
  await editor.enter(SYSTEM);
  await editor.select('Memory');
  await editor.panel.getByLabel(/^Position(?! reference)/).selectOption({ label: 'Below' });
  await editor.panel.getByLabel('Position reference').selectOption({ label: 'Worker' });
  const p = await editor.places();
  expect(Math.abs(p['agent.memory'][0] - p['agent.worker'][0])).toBeLessThan(1);
  expect(p['agent.memory'][1]).toBeGreaterThan(p['agent.worker'][1] + 150);
  await editor.panel.getByLabel(/^Position(?! reference)/).selectOption({ label: 'Automatic' });
  expect((await editor.hints()).filter(l => l.startsWith('memory'))).toEqual([]);
});

// Seen as a phone keypad, a corner (1, 3, 7 or 9) with both neighbors free takes a box.
// The corners are spots where a row crosses a column, with nobody next to them
const grid = l => {
  // each box is guided by a neighbor that is already placed
  const o = [],
    placed = [l[0]],
    side = (a, b) =>
      b === a + 3
        ? 'below'
        : b === a - 3
          ? 'above'
          : b === a + 1 && a % 3
            ? 'right-of'
            : b === a - 1 && b % 3
              ? 'left-of'
              : null;
  while (placed.length < l.length) {
    const [a, b] = l
      .filter(b => !placed.includes(b))
      .flatMap(b => placed.map(a => [a, b]))
      .find(([a, b]) => side(a, b));
    o.push(`  b${b} ${side(a, b)} b${a}\n`);
    placed.push(b);
  }
  return o.join('');
};

for (const style of ['sketch', 'c4'])
  for (const direction of ['horizontal', 'vertical'])
    for (const taken of [
      [1, 2, 3, 4, 5, 7],
      [1, 2, 3, 5, 6, 9],
      [1, 4, 5, 7, 8, 9],
      [3, 5, 6, 7, 8, 9],
      [1, 2, 3, 4, 7],
      [1, 2, 3, 4, 5, 6, 7],
    ])
      test(`keypad, ${style}, ${direction}: with ${taken.join(' ')} taken, the box goes to each spot`, async ({
        editor,
      }) => {
        const m = `s = system "S" {\n${taken.map(n => `  b${n} = web "${n}"\n`).join('')}  extra = service "Extra"\n  direction ${direction}\n${grid(taken)}}\n`,
          sameColumn = (a, b) => (a - 1) % 3 === (b - 1) % 3,
          sameRow = (a, b) => Math.ceil(a / 3) === Math.ceil(b / 3);
        await editor.open(m, { style });
        await editor.enter('S');
        for (const spot of [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(n => !taken.includes(n))) {
          await editor.write(m);
          const center = async n => {
              const b = await editor.box(String(n)).boundingBox();
              return [b.x + b.width / 2, b.y + b.height / 2, b.height];
            },
            [x] = await center(taken.find(n => sameColumn(n, spot))),
            [, y, h] = await center(taken.find(n => sameRow(n, spot)));
          const n = await center('Extra');
          if (Math.hypot(n[0] - x, n[1] - y) < 25) continue;
          const c = await editor.drag(editor.box('Extra'), x, y - h * 0.2, () =>
            editor.page.evaluate(() => {
              const r = document.querySelector('#overlay rect')?.getBoundingClientRect();
              return r && [r.x + r.width / 2, r.y + r.height / 2];
            }),
          );
          expect(c, `outline on ${spot}`).toBeTruthy();
          expect(Math.hypot(c[0] - x, c[1] - y), `outline on ${spot}`).toBeLessThan(25);
          // dropped: it is in the right column and row, and nobody moved
          const P = Object.fromEntries(await Promise.all([...taken, 'Extra'].map(async k => [k, await center(k)]))),
            l = P.Extra[2];
          for (const k of taken) {
            if (sameColumn(k, spot)) expect(Math.abs(P[k][0] - P.Extra[0]), `column of ${spot}`).toBeLessThan(l * 0.3);
            if (sameRow(k, spot)) expect(Math.abs(P[k][1] - P.Extra[1]), `row of ${spot}`).toBeLessThan(l * 0.3);
          }
          for (const a of taken)
            for (const b of taken)
              if (a < b) {
                if (sameColumn(a, b)) expect(P[b][1] - P[a][1]).toBeGreaterThan(l);
                if (sameRow(a, b)) expect(P[b][0] - P[a][0]).toBeGreaterThan(l);
              }
        }
      });

// Drops boxes in random places and checks two things: the box stops where the outline showed, and the others keep their order
for (let seed = 0; seed < 8; seed++)
  test(`random drags, seed ${seed}`, async ({ editor }) => {
    const R = random(seed + 1),
      failures = [];
    let n = 0;
    await editor.page.setViewportSize({ width: seed % 2 ? 1440 : 1100, height: 900 });
    await editor.open(AGENT);
    if (seed % 2) await editor.hideCode();
    await editor.enter(SYSTEM);
    for (let k = 0; k < 12; k++) {
      const before = await editor.places(),
        inner = Object.keys(before).filter(i => i.startsWith('agent.')),
        m = await editor.frame(),
        which = inner[R(inner.length)];
      const target = editor.drawing.locator(`.n[data-id="${which}"]`);
      const x = m.x + m.width * (0.05 + R(90) / 100),
        y = R(3) ? m.y + m.height * (0.05 + R(90) / 100) : m.y + m.height;
      const v = await editor.drag(target, x, y, () =>
        editor.drawing.evaluate(s => {
          const held = s.querySelector('.dragging'),
            r = [...s.querySelectorAll('#overlay rect')].map(q => ['x', 'y'].map(a => +q.getAttribute(a)));
          // over a box with something inside, it enters instead of changing place
          if (document.getElementById('toast').textContent.includes(' enters ')) return null;
          return held && r.length
            ? {
                id: held.dataset.id,
                spot: r[0],
                ref: r[1] && [r[1][0] + 7, r[1][1] + 7],
                isNew: document.getElementById('toast').textContent.includes('in a new'),
              }
            : null;
        }),
      );
      if (!v || !before[v.id]) continue;
      const after = await editor.places();
      n++;
      await expect(editor.status).not.toHaveClass(/error/);
      const o = inner.filter(i => i !== v.id),
        near = (a, b) => Math.abs(a - b) < 1,
        ref =
          v.ref &&
          o.concat(Object.keys(before)).find(i => near(before[i][0], v.ref[0]) && near(before[i][1], v.ref[1]));
      const swapped = (a, b, c, d) =>
        [0, 1].some(e => Math.abs(a[e] - b[e]) > 40 && Math.abs(c[e] - d[e]) > 40 && (a[e] - b[e]) * (c[e] - d[e]) < 0);
      const swaps = o.flatMap((i, j) =>
        o
          .slice(0, j)
          .filter(q => swapped(before[i], before[q], after[i], after[q]))
          .map(q => `${i} x ${q}`),
      );
      if (
        !v.isNew &&
        ref &&
        [0, 1].some(e => Math.abs(after[v.id][e] - after[ref][e] - v.spot[e] + before[ref][e]) > 8)
      )
        failures.push(`${k}: ${v.id} far from the outline`);
      if (swaps.length) failures.push(`${k}: ${v.id} swapped ${swaps.join(', ')}`);
    }
    expect(n).toBeGreaterThan(4);
    test.info().annotations.push({ type: 'drags', description: `${n} drags, ${failures.length} failures` });
    expect(
      failures.filter(f => f.includes('far')),
      'away from the outline',
    ).toEqual([]);
    expect(failures.length, failures.join('\n')).toBeLessThanOrEqual(limits.swapsPerSeed);
  });

// An outer box beside another outer box does not push the inner ones out of the frame.
// Drops boxes around the outer ones, in random places, and checks who is inside the frame after each drop
for (const style of STYLES)
  for (let seed = 0; seed < 3; seed++)
    test(`moving outer boxes keeps every inner box inside the frame, in ${style}, seed ${seed}`, async ({ editor }) => {
      const R = random(seed + 40);
      await editor.open(model('store'), { style });
      await editor.hideCode();
      await editor.enter('Store on GCP');
      for (let k = 0; k < 12; k++) {
        const boxes = await editor.drawing.locator('.n').evaluateAll(l => l.map(n => n.dataset.id)),
          outer = boxes.filter(i => !i.startsWith('store.')),
          list = R(3) ? outer : boxes,
          id = list[R(list.length)],
          near = await editor.drawing.locator(`.n[data-id="${outer[R(outer.length)]}"]`).boundingBox(),
          x = near.x + (near.width * (R(300) - 100)) / 100,
          y = near.y + (near.height * (R(400) - 150)) / 100,
          message = await editor.drag(editor.drawing.locator(`.n[data-id="${id}"]`), x, y, () =>
            editor.toast.innerText(),
          );
        const wrong = await editor.drawing.evaluate(drawing => {
          const f = drawing.querySelector(':scope > rect').getBoundingClientRect();
          return [...drawing.querySelectorAll('.n')]
            .filter(n => {
              const b = n.getBoundingClientRect(),
                cx = b.x + b.width / 2,
                cy = b.y + b.height / 2,
                inside = cx > f.x && cx < f.right && cy > f.y && cy < f.bottom;
              return inside !== n.dataset.id.startsWith('store.');
            })
            .map(n => n.dataset.id);
        });
        expect(wrong, `${k}: ${id}, ${message}`).toEqual([]);
      }
    });
