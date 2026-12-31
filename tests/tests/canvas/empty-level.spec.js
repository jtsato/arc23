// The level of a box with nothing inside: the box as it is from outside, with its arrows on its own border, and no message.
// The frame comes with the first box inside.
import { test, expect } from '../../helpers.js';

const go = (page, id) => page.evaluate(id => Arc23.editor.goTo(id), id),
  setLanguage = (page, language) => page.evaluate(l => document.querySelector(`[data-language=${l}]`).click(), language),
  // Compare the same scale: Firefox reports the width of an SVG tspan at the fitted zoom.
  look = async (page, id) => {
    await page.keyboard.press('Control+0');
    await expect(page.locator('#zoom-level')).toHaveText('100%');
    return page.evaluate(id => {
      const box = document.querySelector(`#drawing .n[data-id="${id}"]`),
        from = box.getBBox();
      return [...box.querySelectorAll('*')].map(e => {
        const b = e.getBBox?.() ?? from,
          s = getComputedStyle(e);
        return {
          part: [e.tagName, s.fill, s.stroke, s.strokeWidth, s.strokeDasharray, s.fontSize, s.fontWeight, e.getAttribute('rx'), e.childElementCount ? '' : e.textContent],
          area: [b.x - from.x, b.y - from.y, b.width, b.height],
        };
      });
    }, id);
  },
  // the message that an empty level had, anywhere on the page
  message = page => page.evaluate(() => /Nothing here yet|Nada aqui ainda/.test(document.body.innerText + document.querySelector('#drawing').textContent));

const FULL = '"Receives the orders of the customers and tells the others about it" "Go"',
  KINDS = { agnostic: 'service', aws: 'lambda', azure: 'azurefunctions', gcp: 'cloudrun' };

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`in ${style}, an empty level shows the box as from outside, in both themes and languages and in every cloud`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await editor.open('a = system "A"\n', { style });
    for (const [cloud, kind] of Object.entries(KINDS)) {
      await editor.load(`s = system "Shop" {\n  a = web "Site"\n  x = ${kind} "Pay" ${FULL}\n  b = database "Store"\n  a -> x "Asks" "HTTPS"\n  x --> b "Tells"\n}\n`);
      for (const theme of ['light', 'dark']) {
        if ((await page.evaluate(() => Arc23.editor.state.theme)) !== theme) await page.locator('#theme').click();
        await go(page, 's');
        const outside = await look(page, 's.x');
        await expect(page.locator('#drawing > rect')).toHaveCount(1);
        await go(page, 's.x');
        for (const language of ['pt', 'en']) {
          await setLanguage(page, language);
          const inside = await look(page, 's.x'),
            name = `${cloud} ${theme} ${language}`;
          expect(inside.map(p => p.part), name).toEqual(outside.map(p => p.part));
          // rounding the letters can move the edge by a fraction of a pixel
          const apart = inside.flatMap((p, i) => p.area.map((v, k) => Math.abs(v - outside[i].area[k])));
          expect(Math.max(...apart), name).toBeLessThan(2);
          expect(await message(page)).toBe(false);
        }
        await expect(page.locator('#drawing > rect'), 'no frame').toHaveCount(0);
        await expect(page.locator('#drawing .n')).toHaveCount(3);
        await expect(page.locator('#drawing .g')).toHaveCount(2);
      }
    }
  });

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`in ${style}, the arrows of an empty level end on the border of its box`, async ({ editor }) => {
    const { page } = editor;
    await editor.open('a = web "Site"\nx = service "Pay"\nb = database "Store"\na -> x "Asks" "HTTPS"\nx --> b "Tells"\nb -> x "Answers"\n', { style });
    await go(page, 'x');
    const gaps = await page.evaluate(() => {
      const { edges, nodes } = Arc23.editor.state.scene,
        n = nodes.find(n => n.id === 'x');
      return edges.map(e => {
        const [x, y] = e.a === 'x' ? e.pts[0] : e.pts.at(-1);
        return Math.max(n.x - x, x - n.x - Arc23.BOX_WIDTH, n.y - y, y - n.y - Arc23.BOX_HEIGHT);
      });
    });
    expect(gaps).toHaveLength(3);
    for (const gap of gaps) expect(Math.abs(gap)).toBeLessThan(14);
    await editor.selectArrow('a', 'x');
    await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Asks');
    await editor.panel.getByLabel('Protocol').fill('gRPC');
    expect(await editor.text()).toContain('a -> x "Asks" "gRPC"');
  });

test('the frame comes with the first box and leaves with the last, in every screen mode, with no message', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor,
    frame = page.locator('#drawing > rect');
  await editor.open('x = service "Pay"\n');
  await go(page, 'x');
  for (const mode of ['Side by side', 'Diagram only']) {
    await editor.button(mode).click();
    await expect(frame).toHaveCount(0);
    await expect(page.locator('#drawing .level-box')).toHaveCount(1);
    expect(await message(page)).toBe(false);
    await page.locator('#toolbar [data-kind]:not([data-kind=person])').first().click();
    await expect(frame).toHaveCount(1);
    await expect(page.locator('#drawing .level-box')).toHaveCount(0);
    await expect(page.locator('#drawing .n')).toHaveCount(1);
    await page.locator('#undo').click();
    await expect(frame).toHaveCount(0);
    await expect(page.locator('#drawing .level-box')).toHaveCount(1);
  }
});

test('nothing read aloud invites to fill an empty level', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open('x = service "Pay"\ny = service "Ship"\n');
  await page.evaluate(() => {
    window.heard = [];
    for (const place of document.querySelectorAll('[role=status], [aria-live]'))
      new MutationObserver(() => window.heard.push(place.textContent)).observe(place, { childList: true, characterData: true, subtree: true });
  });
  for (const mode of ['Side by side', 'Diagram only']) {
    await editor.button(mode).click();
    for (const id of ['x', 'y']) {
      await go(page, id);
      await expect(page.locator('#drawing .level-box')).toHaveAccessibleName(id === 'x' ? 'Pay' : 'Ship');
    }
  }
  expect((await page.evaluate(() => window.heard)).filter(text => /Nothing|toolbar/.test(text))).toEqual([]);
});

test('the image and the copies have the box, and no frame', async ({ editor }) => {
  const { page } = editor;
  await editor.open('x = service "Pay" "Charges"\na = web "Site"\na -> x "Asks"\n');
  await go(page, 'x');
  for (const style of ['sketch', 'c4', 'c4-classic']) {
    await editor.setStyle(style);
    const { svg, sketch, xml } = await page.evaluate(() => {
      const { state } = Arc23.editor,
        copy = id => Arc23.EXPORT_LIST.find(x => x.id === id).copy(state);
      return { svg: Arc23.renderSvg(state.model, 'x', 'auto', state.style), sketch: copy('excalidraw'), xml: copy('drawio') };
    });
    expect(svg.match(/data-id="x"/g)).toHaveLength(1);
    expect(svg.match(/<desc>(.*?)<\/desc>/)[1]).toBe('Shows: Pay. Site asks Pay.');
    const elements = JSON.parse(sketch).elements;
    expect(elements.filter(e => e.type === 'text' && e.text.startsWith('Pay')).length).toBeGreaterThan(0);
    const arrow = elements.find(e => e.type === 'arrow' && e.endBinding);
    expect(elements.some(e => e.id === arrow.endBinding.elementId)).toBe(true);
    expect(xml).toContain('Pay');
    expect(xml).not.toContain('undefined');
  }
});

// ---------- a component opens, and takes no box inside
const DEEP = `s = system "Shop" {
  api = service "API" {
    pay = service "Pay"
    old = service "Old" {
      part = service "Part"
      other = service "Other"
      part -> other "Uses"
    }
  }
  box = service "Box" {
    inner = service "Inner"
  }
}
`;
const refusal = 'A Component takes no elements inside';

test('a component opens to be connected, and the toolbar and paste add nothing inside it', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(DEEP);
  await editor.generic();
  await go(page, 's.api.pay');
  await expect(page.locator('#drawing .level-box')).toHaveCount(1);
  await editor.button('Service').click();
  await expect(editor.toast).toContainText(refusal);
  expect(await editor.text()).toBe(DEEP);
  await setLanguage(page, 'pt');
  await page.locator('#toolbar [data-kind=database]').click();
  await expect(editor.toast).toContainText('Um Componente não recebe elementos dentro dele');
  await setLanguage(page, 'en');
  const paste = text =>
    page.evaluate(text => {
      // Firefox creates its own clipboardData for a synthetic paste. Fill the event itself.
      const event = new ClipboardEvent('paste', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true });
      event.clipboardData.setData('text/plain', text);
      document.activeElement.blur();
      document.dispatchEvent(event);
    }, text);
  await paste('z = service "Z"\n');
  await expect(editor.toast).toContainText(refusal);
  expect(await editor.text()).toBe(DEEP);
  // a box that brings its own inside would make a component with boxes, one level above
  await go(page, 's.api');
  await paste('z = service "Z" {\n  w = service "W"\n}\n');
  await expect(editor.toast).toContainText(refusal);
  expect(await editor.text()).toBe(DEEP);
  await paste('z = service "Z"\n');
  expect(await editor.text()).toContain('    z = service "Z"');
});

test('a person added from a component goes to the Overview, as always', async ({ editor }) => {
  const { page } = editor;
  await editor.open(DEEP);
  await go(page, 's.api.pay');
  await page.evaluate(() => Arc23.editor.addBox('person'));
  expect(await editor.level()).toBe('Overview');
  expect(await editor.lines(/= person /)).toHaveLength(1);
});

test('an older model with boxes inside a component opens, shows them and is edited, and takes no new one', async ({ editor }) => {
  const { page } = editor;
  await editor.open(DEEP);
  await editor.generic();
  await go(page, 's.api.old');
  await expect(page.locator('#drawing > rect')).toHaveCount(1);
  expect(await editor.titles()).toEqual(['Other', 'Part']);
  await editor.button('Service').click();
  await expect(editor.toast).toContainText(refusal);
  expect(await editor.text()).toBe(DEEP);
  await editor.select('Part');
  await editor.panel.getByLabel('Title').fill('Piece');
  expect(await editor.text()).toContain('part = service "Piece"');
  await editor.box('Piece').click({ position: { x: 20, y: 20 } });
  await page.keyboard.press('Escape');
  await editor.select('Other');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.text()).not.toContain('Other');
});

test('dragging puts no box in a component, nor a box with an inside in a container', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(DEEP);
  await editor.hideCode();
  const onto = async (box, target) => {
    const b = await editor.box(target).boundingBox();
    return editor.drag(editor.box(box), b.x + b.width / 2, b.y + b.height / 2, () => editor.toast.innerText());
  };
  await go(page, 's.api');
  expect(await onto('Pay', 'Old')).toContain(refusal);
  expect(await editor.text()).toBe(DEEP);
  await go(page, 's');
  expect(await onto('Box', 'API')).toContain(refusal);
  expect(await editor.text()).toBe(DEEP);
  // onto the box of the open component
  await editor.load(DEEP.replace('    old =', '    near = service "Near"\n    near -> pay "Asks"\n    old ='));
  await editor.hideCode();
  const text = await editor.text();
  await go(page, 's.api.pay');
  expect(await onto('Near', 'Pay')).toContain(refusal);
  expect(await editor.text()).toBe(text);
});

test('an arrow of an empty level goes to another box and back by its end, and offers its box once', async ({ editor }) => {
  const { page } = editor;
  await editor.open('a = web "Site"\nx = service "Pay"\nb = database "Store"\na -> x "Asks" "HTTPS"\nx --> b "Tells"\n');
  await go(page, 'x');
  await editor.selectArrow('a', 'x');
  const ends = await page.locator('#link-b option').evaluateAll(l => l.map(o => o.value));
  expect(ends.filter(v => v === 'x')).toHaveLength(1);
  await editor.panel.getByRole('button', { name: 'Reverse' }).click();
  expect(await editor.text()).toContain('x -> a "Asks" "HTTPS"');
});
