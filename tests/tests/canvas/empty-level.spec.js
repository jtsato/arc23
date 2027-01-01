// The level of an element with nothing inside. A system or a container has its frame, its name and a sentence that says what
// to do. A component, which takes nothing, shows its box as from outside, with its arrows on its own border, and no sentence.
import { test, expect } from '../../helpers.js';

const go = (page, id) => page.evaluate(id => Arc23.editor.goTo(id), id),
  setLanguage = (page, language) => page.evaluate(l => document.querySelector(`[data-language=${l}]`).click(), language),
  STYLES = ['sketch', 'c4', 'c4-classic'],
  SENTENCE = { en: 'Add the first element', pt: 'Adicione o primeiro elemento' },
  noteOf = page => page.locator('#drawing .empty-note'),
  frameOf = page => page.locator('#drawing > rect'),
  // the frame as it is painted, without its place
  frameLook = page =>
    frameOf(page).evaluate(e => {
      const s = getComputedStyle(e);
      return [s.fill, s.stroke, s.strokeWidth, s.strokeDasharray, e.getAttribute('rx'), e.getAttribute('width'), e.getAttribute('height')];
    }),
  // the texts of the frame: its name and, in C4, its type
  frameTexts = page => page.locator('#drawing > text').allTextContents(),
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
  };

// in C4 the first system with something inside is blue, and the others have a color each: with another one before it, the
// system has the same color empty or not
const AROUND = 'd = system "Done" {\n  z = service "Z"\n}\na = person "Ana"\ne = external "Bank"\na -> s "Buys" "HTTPS"\ns --> e "Pays"\n',
  EMPTY = `${AROUND}s = system "Shop"\n`,
  FILLED = `${AROUND}s = system "Shop" {\n  x = service "First"\n}\n`;

for (const style of STYLES)
  for (const width of [1440, 390])
    test(`in ${style}, ${width} wide, an empty system shows the frame of any system, its name, its neighbors and the sentence in the middle`, { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor;
      await page.setViewportSize({ width, height: 900 });
      await editor.open('a = system "A"\n', { style });
      for (const theme of ['light', 'dark']) {
        if ((await page.evaluate(() => Arc23.editor.state.theme)) !== theme) await page.evaluate(() => document.querySelector('#theme').click());
        await editor.load(FILLED);
        await editor.hideCode();
        await go(page, 's');
        const filled = [await frameLook(page), await frameTexts(page)];
        await expect(noteOf(page)).toHaveCount(0);
        await editor.load(EMPTY);
        await editor.hideCode();
        await go(page, 's');
        for (const language of ['pt', 'en']) {
          await setLanguage(page, language);
          const where = `${theme} ${language}`;
          expect([await frameLook(page), await frameTexts(page)], where).toEqual(filled);
          await expect(noteOf(page), where).toHaveText(SENTENCE[language]);
          await expect(page.locator('#drawing .n:not(.level-box)'), where).toHaveCount(2);
          await expect(page.locator('#drawing .g'), where).toHaveCount(2);
          const { frame, note, names, canvas, arrows } = await page.evaluate(() => {
            const rect = e => {
                const { left, top, right, bottom } = e.getBoundingClientRect();
                return [left, top, right, bottom];
              },
              { edges, frame: [l, t, r, b] } = Arc23.editor.state.scene;
            return {
              frame: rect(document.querySelector('#drawing > rect')),
              note: rect(document.querySelector('#drawing .empty-note')),
              names: [...document.querySelectorAll('#drawing > text')].map(rect),
              canvas: rect(document.querySelector('#canvas')),
              // how far outside the frame each arrow ends
              arrows: edges.map(e => {
                const [x, y] = e.a === 's' ? e.pts[0] : e.pts.at(-1);
                return Math.max(l - x, x - r, t - y, y - b);
              }),
            };
          });
          expect(note[0], where).toBeGreaterThan(frame[0]);
          expect(note[2], where).toBeLessThan(frame[2]);
          expect(Math.abs((note[0] + note[2] - frame[0] - frame[2]) / 2), where).toBeLessThan(2);
          for (const name of names) expect(name[1] >= note[3] || name[3] <= note[1], `${where}: apart from the name`).toBe(true);
          expect(Math.abs((note[1] + note[3] - frame[1] - frame[3]) / 2), where).toBeLessThan((frame[3] - frame[1]) / 5);
          expect(frame[0] >= canvas[0] && frame[2] <= canvas[2], `${where}: on the screen`).toBe(true);
          for (const out of arrows) expect(out >= 0 && out < 14, `${where}: ${out}`).toBe(true);
        }
        await setLanguage(page, 'en');
      }
    });

test('the sentence leaves with the first element, by the toolbar, pasted or dropped, and one undo brings it back', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor,
    shows = async () => {
      await expect(frameOf(page)).toHaveCount(1);
      await expect(noteOf(page)).toHaveText(SENTENCE.en);
    },
    filled = async () => {
      await expect(frameOf(page)).toHaveCount(1);
      await expect(noteOf(page)).toHaveCount(0);
      await expect(page.locator('#drawing .level-box')).toHaveCount(0);
    },
    undone = async text => {
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press('Control+z');
      await shows();
      expect(await editor.text()).toBe(text);
    };
  await editor.open('');
  // with no connection at all, and with a loose element beside it
  for (const text of ['s = system "Shop"\n', `${EMPTY}loose = service "Loose"\nloose -> s "Calls"\n`]) {
    await editor.load(text);
    for (const mode of ['Side by side', 'Diagram only']) {
      await editor.button(mode).click();
      await go(page, '');
      await go(page, 's');
      await shows();
      expect(await editor.text(), 'opening writes nothing').toBe(text);
      await page.locator('#toolbar [data-kind]:not([data-kind=person])').first().click();
      await filled();
      await undone(text);
      await page.evaluate(() => {
        const event = new ClipboardEvent('paste', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true });
        event.clipboardData.setData('text/plain', 'z = service "Z"\n');
        document.activeElement.blur();
        document.dispatchEvent(event);
      });
      await filled();
      await undone(text);
    }
    if (!text.includes('loose')) continue;
    const { x, y, width, height } = await frameOf(page).boundingBox();
    const said = await editor.drag(editor.box('Loose'), x + width / 2, y + height / 2, () => editor.toast.innerText());
    expect(said).toContain('Shop');
    await filled();
    expect(await editor.text()).toMatch(/s = system "Shop" \{\n\s+loose = service "Loose"/);
    await undone(text);
  }
});

test('the sentence does not take the mouse, and a screen reader hears it in the name of the frame', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(EMPTY);
  await editor.hideCode();
  await go(page, 's');
  // boundingBox gives another place for the text of an SVG in WebKit
  const { x, y, width, height } = await noteOf(page).evaluate(e => e.getBoundingClientRect().toJSON()),
    under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).matches('.level-box > rect'), [x + width / 2, y + height / 2]);
  expect(under).toBe(true);
  await expect(page.locator('#drawing .level-box')).toHaveRole('button');
  await expect(page.locator('#drawing .level-box')).toHaveAccessibleName(`Shop, ${SENTENCE.en}`);
  await setLanguage(page, 'pt');
  await expect(page.locator('#drawing .level-box')).toHaveAccessibleName(`Shop, ${SENTENCE.pt}`);
  await setLanguage(page, 'en');
  // the frame is still the system: a click on it opens its properties
  await page.keyboard.press('v');
  await page.mouse.click(x + width / 2, y + height / 2);
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Shop');
  await editor.panel.getByLabel('Title').fill('Store');
  await expect(page.locator('#drawing > text').first()).toHaveText('Store');
  expect(await editor.text()).toContain('s = system "Store"');
  await page.keyboard.press('Escape');
});

// the middle of each text of the frame: its name and, in C4, its type. boundingBox gives another place for the text of an SVG
// in WebKit
const textPlaces = page =>
  page.locator('#drawing > text').evaluateAll(l =>
    l.map(e => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    }),
  );

for (const style of STYLES) {
  const names = style === 'sketch' ? ['name'] : ['name', 'type'];
  for (const [index, name] of names.entries()) {
    const ready = async editor => {
      await editor.open(EMPTY, { style });
      await editor.hideCode();
      await go(editor.page, 's');
      await editor.painted();
      const places = await textPlaces(editor.page);
      expect(places).toHaveLength(names.length);
      return places[index];
    };

    test(`in ${style}, the ${name} of an empty system answers to a click, a double click and the right button as the rest of its frame`, { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor,
        place = await ready(editor);
      await editor.useSelect();
      await page.mouse.click(...place);
      await expect(editor.panel.getByLabel('Title')).toHaveValue('Shop');
      await page.keyboard.press('Escape');
      await page.mouse.dblclick(...place);
      expect(await page.evaluate(() => Arc23.editor.state.level)).toBe('s');
      expect(await editor.text()).toBe(EMPTY);
      await page.keyboard.press('Escape');
      await page.mouse.click(...place, { button: 'right' });
      // the menu of the background has no Duplicate
      await expect(page.locator('#context').getByRole('menuitem', { name: 'Duplicate' })).toBeVisible();
    });

    test(`in ${style}, a connection starts and ends on the ${name} of an empty system`, { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor;
      for (const fromName of [true, false]) {
        const place = await ready(editor),
          { x, y, width, height } = await editor.box('Bank').boundingBox(),
          ends = [place, [x + width / 2, y + height * 0.3]];
        await editor.button('Connect').click();
        for (const p of fromName ? ends : ends.reverse()) await page.mouse.click(...p);
        const made = fromName ? /^s -> e$/ : /^e -> s$/;
        await expect.poll(() => editor.lines(made)).toHaveLength(1);
      }
    });

    test(`in ${style}, the ${name} of an empty system gives it the focus, and takes what is dropped on it`, async ({ editor }) => {
      const { page } = editor;
      await ready(editor);
      await editor.load(`${EMPTY}loose = service "Loose"\nloose -> s "Calls"\n`);
      await editor.hideCode();
      await go(page, 's');
      await editor.painted();
      const place = (await textPlaces(page))[index];
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.mouse.move(...place);
      await editor.waitFocus();
      await expect(page.locator('#drawing .comet')).toHaveCount(3);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const said = await editor.drag(editor.box('Loose'), ...place, () => editor.toast.innerText());
      expect(said).toContain('Shop');
      expect(await editor.text()).toMatch(/s = system "Shop" \{\n\s+loose = service "Loose"/);
    });

    test.describe('with a finger', () => {
      test.use({ hasTouch: true });

      test(`in ${style}, a tap on the ${name} of an empty system selects it`, async ({ editor }) => {
        const place = await ready(editor);
        await editor.useSelect();
        await editor.page.touchscreen.tap(...place);
        await expect(editor.panel.getByLabel('Title')).toHaveValue('Shop');
      });
    });
  }
}

test('the connections of an empty system are chosen, edited and turned around, and a new one reaches its frame', async ({ editor }) => {
  const { page } = editor;
  await editor.open(EMPTY + 'x = service "Loose"\nx -> a "Tells"\n');
  await go(page, 's');
  await editor.selectArrow('a', 's');
  await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Buys');
  await editor.panel.getByLabel('Protocol').fill('gRPC');
  expect(await editor.text()).toContain('a -> s "Buys" "gRPC"');
  const ends = await page.locator('#link-b option').evaluateAll(l => l.map(o => o.value));
  expect(ends.filter(v => v === 's')).toHaveLength(1);
  await editor.panel.getByRole('button', { name: 'Reverse' }).click();
  expect(await editor.text()).toContain('s -> a "Buys" "gRPC"');
  await expect(frameOf(page)).toHaveCount(1);
  await expect(noteOf(page)).toHaveCount(1);
  await page.evaluate(() => Arc23.editor.connect('e', 's'));
  await expect(editor.arrow('e', 's')).toHaveCount(1);
  expect(await editor.text()).toMatch(/^e -> s$/m);
});

test('the image and the copies of an empty system have its frame, and not the sentence', async ({ editor }) => {
  const { page } = editor;
  await editor.open(EMPTY);
  await go(page, 's');
  for (const style of STYLES) {
    await editor.setStyle(style);
    await expect(noteOf(page)).toHaveText(SENTENCE.en);
    const { svg, sketch, xml, size } = await page.evaluate(() => {
      const { state } = Arc23.editor,
        copy = id => Arc23.EXPORT_LIST.find(x => x.id === id).copy(state);
      return {
        svg: Arc23.renderSvg(state.model, 's', 'auto', state.style),
        sketch: copy('excalidraw'),
        xml: copy('drawio'),
        size: state.scene.frame[2] - state.scene.frame[0],
      };
    });
    for (const text of [svg, sketch, xml]) {
      expect(text).toContain('Shop');
      expect(text).not.toContain(SENTENCE.en);
      expect(text).not.toContain('undefined');
    }
    const { elements } = JSON.parse(sketch),
      frame = elements.find(e => e.type === 'rectangle' && Math.abs(e.width - size) < 1);
    expect(elements.filter(e => e.type === 'arrow' && [e.startBinding, e.endBinding].some(b => b?.elementId === frame.id))).toHaveLength(2);
  }
});

// ---------- a component: its box, as from outside
const inside = text => `s = system "Shop" {\n  c = service "Core" {\n${text.replace(/^/gm, '    ').trimEnd()}\n  }\n}\n`,
  FULL = '"Receives the orders of the customers and tells the others about it" "Go"',
  KINDS = { agnostic: 'service', aws: 'lambda', azure: 'azurefunctions', gcp: 'cloudrun' };

for (const style of STYLES)
  test(`in ${style}, an open component shows the box as from outside, in both themes and languages and in every cloud`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await editor.open('a = system "A"\n', { style });
    for (const [cloud, kind] of Object.entries(KINDS)) {
      await editor.load(inside(`a = web "Site"\nx = ${kind} "Pay" ${FULL}\nb = database "Store"\na -> x "Asks" "HTTPS"\nx --> b "Tells"\n`));
      for (const theme of ['light', 'dark']) {
        if ((await page.evaluate(() => Arc23.editor.state.theme)) !== theme) await page.locator('#theme').click();
        await go(page, 's.c');
        const outside = await look(page, 's.c.x');
        await expect(frameOf(page)).toHaveCount(1);
        await go(page, 's.c.x');
        for (const language of ['pt', 'en']) {
          await setLanguage(page, language);
          const within = await look(page, 's.c.x'),
            name = `${cloud} ${theme} ${language}`;
          expect(within.map(p => p.part), name).toEqual(outside.map(p => p.part));
          // rounding the letters can move the edge by a fraction of a pixel
          const apart = within.flatMap((p, i) => p.area.map((v, k) => Math.abs(v - outside[i].area[k])));
          expect(Math.max(...apart), name).toBeLessThan(2);
          await expect(noteOf(page)).toHaveCount(0);
        }
        await expect(frameOf(page), 'no frame').toHaveCount(0);
        await expect(page.locator('#drawing .n')).toHaveCount(3);
        await expect(page.locator('#drawing .g')).toHaveCount(2);
      }
    }
  });

for (const style of STYLES)
  test(`in ${style}, the arrows of an open component end on the border of its box`, async ({ editor }) => {
    const { page } = editor;
    await editor.open(inside('a = web "Site"\nx = service "Pay"\nb = database "Store"\na -> x "Asks" "HTTPS"\nx --> b "Tells"\nb -> x "Answers"\n'), { style });
    await go(page, 's.c.x');
    const gaps = await page.evaluate(() => {
      const { edges, nodes } = Arc23.editor.state.scene,
        n = nodes.find(n => n.id === 's.c.x');
      return edges.map(e => {
        const [x, y] = e.a === 's.c.x' ? e.pts[0] : e.pts.at(-1);
        return Math.max(n.x - x, x - n.x - Arc23.BOX_WIDTH, n.y - y, y - n.y - Arc23.BOX_HEIGHT);
      });
    });
    expect(gaps).toHaveLength(3);
    for (const gap of gaps) expect(Math.abs(gap)).toBeLessThan(14);
    await editor.selectArrow('s.c.a', 's.c.x');
    await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Asks');
    await editor.panel.getByLabel('Protocol').fill('gRPC');
    expect(await editor.text()).toContain('a -> x "Asks" "gRPC"');
  });

test('nothing read aloud invites to fill a component', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(inside('x = service "Pay"\ny = service "Ship"\n'));
  await page.evaluate(() => {
    window.heard = [];
    for (const place of document.querySelectorAll('[role=status], [aria-live]'))
      new MutationObserver(() => window.heard.push(place.textContent)).observe(place, { childList: true, characterData: true, subtree: true });
  });
  for (const mode of ['Side by side', 'Diagram only']) {
    await editor.button(mode).click();
    for (const [id, title] of [['s.c.x', 'Pay'], ['s.c.y', 'Ship']]) {
      await go(page, id);
      await expect(page.locator('#drawing .level-box')).toHaveAccessibleName(new RegExp(`^${title}(?!.*first element)`));
    }
  }
  expect((await page.evaluate(() => window.heard)).filter(text => /Nothing|toolbar|first element/.test(text))).toEqual([]);
});

test('the image and the copies of an open component have the box, and no frame', async ({ editor }) => {
  const { page } = editor;
  await editor.open(inside('x = service "Pay" "Charges"\na = web "Site"\na -> x "Asks"\n'));
  await go(page, 's.c.x');
  for (const style of STYLES) {
    await editor.setStyle(style);
    const { svg, sketch, xml } = await page.evaluate(() => {
      const { state } = Arc23.editor,
        copy = id => Arc23.EXPORT_LIST.find(x => x.id === id).copy(state);
      return { svg: Arc23.renderSvg(state.model, 's.c.x', 'auto', state.style), sketch: copy('excalidraw'), xml: copy('drawio') };
    });
    expect(svg.match(/data-id="s\.c\.x"/g)).toHaveLength(1);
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

test('an arrow of an open component goes to another box and back by its end, and offers its box once', async ({ editor }) => {
  const { page } = editor;
  await editor.open(inside('a = web "Site"\nx = service "Pay"\nb = database "Store"\na -> x "Asks" "HTTPS"\nx --> b "Tells"\n'));
  await go(page, 's.c.x');
  await editor.selectArrow('s.c.a', 's.c.x');
  const ends = await page.locator('#link-b option').evaluateAll(l => l.map(o => o.value));
  expect(ends.filter(v => v === 's.c.x')).toHaveLength(1);
  await editor.panel.getByRole('button', { name: 'Reverse' }).click();
  expect(await editor.text()).toContain('x -> a "Asks" "HTTPS"');
});
