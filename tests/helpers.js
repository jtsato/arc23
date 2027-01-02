// Shared functions. The tests use the screen and the text, as a person does, and never the internal code of the tool.
import { test as base, expect } from 'playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// where the tool is; by default, the folder next to this one
// (app in this repository, arc23 where someone copied it)
export const TOOL = path.resolve(
  here,
  process.env.ARC23 || (fs.existsSync(path.join(here, '../app/cli.js')) ? '../app' : '../arc23'),
);
// the examples are beside the tool
export const EXAMPLES = path.join(TOOL, '../examples');
export const STYLES = ['sketch', 'c4'];
export const DIRECTIONS = ['horizontal', 'vertical'];
export const MODELS = fs
  .readdirSync(path.join(here, 'models'))
  .map(f => f.replace(/\.arc$/, ''))
  .sort();
export const modelPath = name => path.join(here, 'models', name + '.arc');
export const model = name => fs.readFileSync(modelPath(name), 'utf8');
export const limits = JSON.parse(fs.readFileSync(path.join(here, 'limits.json'), 'utf8'));
// every temporary folder is made here, so that all of them are deleted: by the fixtures below, after the test that made
// it or, when a beforeAll made it, when the worker ends. A script, such as reference.js, calls removeFolders itself
const folders = new Set();
export const newFolder = () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'arc23-'));
  folders.add(folder);
  return folder;
};
export function removeFolders(keep = new Set()) {
  for (const folder of folders) {
    if (keep.has(folder)) continue;
    folders.delete(folder);
    try {
      // Windows may hold a file for a moment, so it tries again
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (e) {
      console.warn(`temporary folder left behind: ${folder}: ${e.message}`);
    }
  }
}

export const cli = (...args) => spawnSync(process.execPath, [path.join(TOOL, 'cli.js'), ...args], { encoding: 'utf8' });
export function render(file, style, direction = 'auto', theme) {
  const folder = newFolder(),
    r = cli(file, folder, '--style', style, '--direction', direction, ...(theme ? ['--theme', theme] : []));
  if (r.status) throw new Error(r.stderr);
  return Object.fromEntries(
    fs
      .readdirSync(folder)
      .sort()
      .map(f => [f, fs.readFileSync(path.join(folder, f), 'utf8')]),
  );
}

// a cursor of the style sheet as the name of the one it falls back to, "own grab" for the tool's own drawing
export const cursorName = value => (value.startsWith('url(') ? 'own ' + value.split(', ').pop() : value);

// random numbers that are always the same, so that a failure can be repeated
export const random = seed => {
  let s = seed * 7919 + 1;
  return n => {
    s = (s * 48271) % 2147483647;
    return s % n;
  };
};

// The drawing and any error have settled after the last change of the text.
export const waitDrawing = page => page.evaluate(() => new Promise(r => setTimeout(r, 500)));

// Only Chromium lets a test read the clipboard. In the other browsers, what the page writes there is also noted, once
// the write of the browser has accepted it
const noteCopies = page =>
  page.addInitScript(() => {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = text =>
      write(text).then(() => {
        window.copied_ = text;
      });
  });

// The tour of the first visit counts as seen, or it would be over what each test uses. Only the answer to who reads its mark
// changes, and nothing is written: a write in the storage at every opening makes Chromium on Linux hand an empty one more
// often to a page of a file that loads again. test does it for its own context; whoever makes another one calls this, or
// uses Editor.open
export const skipTour = contextOrPage =>
  contextOrPage.addInitScript(() => {
    const { getItem } = Storage.prototype;
    Storage.prototype.getItem = function (key) {
      return getItem.call(this, key) ?? (key === 'tour-v1' ? 'seen' : null);
    };
  });

// the title of a box, from its name: the title and, after a comma, the other texts seen in it
export const titleOf = name => name?.split(', ')[0] ?? null;

export class Editor {
  constructor(page) {
    this.page = page;
    this.drawing = page.locator('#drawing');
    this.code = page.locator('#source');
    this.panel = page.getByRole('form', { name: 'Properties' });
    this.toast = page.locator('#toast');
    this.status = page.locator('#status');
  }
  async open(text, { style = 'sketch', url } = {}) {
    await skipTour(this.page);
    await this.page.goto(url || pathToFileURL(path.join(TOOL, 'editor.html')).href);
    await this.setStyle(style === 'c4' || style === 'c4-classic' ? style : 'sketch');
    await this.showCode();
    if (text !== undefined) await this.write(text);
    return this;
  }
  async setStyle(style) {
    await this.page.locator('#style-button').click();
    await this.page.locator(`#style-menu [data-style="${style}"]`).click();
  }
  // the shop, of the examples: a larger drawing than the one of the first visit, and of GCP
  openShop() {
    return this.menu('Examples', 'E-commerce');
  }
  // the generic types in the toolbar, whatever the cloud of the drawing
  async generic() {
    await this.page.locator('#cloud').click();
    await this.page.locator('#clouds [data-cloud=""]').click();
    await this.page.mouse.move(0, 0);
  }
  button(name) {
    return this.page.getByRole('button', { name: name, exact: true });
  }
  async write(t) {
    await this.showCode();
    await this.code.fill(t);
    await this.waitDrawing();
  }
  // the text that the editor has just copied
  copied() {
    return this.page.evaluate(() => window.copied_ ?? navigator.clipboard.readText());
  }
  // the whole text at once, for the tests that go through many models: to type the larger ones with fill takes Chromium
  // half a second each
  async load(t) {
    await this.showCode();
    await this.code.evaluate((e, t) => {
      e.value = t;
      e.dispatchEvent(new Event('input'));
    }, t);
    await this.waitDrawing();
  }
  waitDrawing() {
    return waitDrawing(this.page);
  }
  // two frames of the screen: what follows the size of the window has run by then
  painted() {
    return this.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  text() {
    return this.code.inputValue();
  }
  async lines(filter) {
    return (await this.text())
      .split('\n')
      .map(l => l.trim())
      .filter(l => (filter ? filter.test(l) : l));
  }
  hints() {
    return this.lines(/^(direction\b|[\w.]+ (below|above|right-of|left-of) )/);
  }
  box(title) {
    const exact = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return this.drawing.getByRole('button', { name: new RegExp(`^${exact}(, |$)`) });
  }
  // The focus of a box, with the rest faded and the pulses, comes only after the mouse or the keyboard stays on it.
  // waitFocus lets that wait go by on the clock of the page: its timer is set after the one of the tool and is as long,
  // so it ends after it, however slow the machine is
  async focusOn(title) {
    await this.box(title).hover();
    await this.waitFocus();
  }
  waitFocus() {
    return this.page.evaluate(() => new Promise(r => setTimeout(r, 500)));
  }
  arrow(from, to) {
    return this.drawing.locator(`.g[data-a="${from}"][data-b="${to}"]`);
  }
  async titles() {
    return this.drawing.getByRole('button').evaluateAll(l => l.map(n => n.getAttribute('aria-label'))).then(l => l.map(titleOf).sort());
  }
  async level() {
    const steps = await this.page.getByRole('navigation', { name: 'Levels' }).locator('.level-step').allInnerTexts();
    return ['Overview', ...steps.slice(1)].join(' > ');
  }
  // a point inside any shape, away from the corners and from the open button
  async point(title) {
    let b;
    await expect.poll(async () => (b = await this.box(title).boundingBox())).toBeTruthy();
    return { position: { x: b.width * 0.2, y: b.height * 0.55 } };
  }
  async enter(title) {
    await this.box(title).dblclick(await this.point(title));
    await expect(this.page.getByRole('navigation', { name: 'Levels' }).locator('[aria-current]')).toHaveText(title);
  }
  // the editor opens with Select, and with the hand where the main pointer is the finger
  async useHand() {
    const hand = this.button('Hand');
    if ((await hand.getAttribute('aria-pressed')) !== 'true') await hand.click();
  }
  // selecting or moving a box needs Select
  async useSelect() {
    const pressed = n => this.button(n).getAttribute('aria-pressed');
    if ((await pressed('Select')) !== 'true' && (await pressed('Connect')) !== 'true')
      await this.button('Select').click();
  }
  async select(title) {
    await this.useSelect();
    await this.box(title).click(await this.point(title));
    await expect(this.panel).toBeVisible();
  }
  async selectArrow(from, to, index) {
    await this.useSelect();
    const arrows = this.arrow(from, to);
    const p = await (index === undefined ? arrows : arrows.nth(index))
      .locator('.hit-path')
      .evaluate(h => {
        const q = h.getPointAtLength(h.getTotalLength() * 0.12).matrixTransform(h.getScreenCTM());
        return [q.x, q.y];
      });
    await this.page.mouse.click(...p);
    await expect(this.panel.locator('.what', { hasText: 'Connection' })).toBeVisible();
  }
  // Helpers that edit or inspect code use the split view unless they explicitly test a screen mode.
  async showCode() {
    const both = this.button('Side by side');
    if ((await both.getAttribute('aria-pressed')) !== 'true') await both.click();
  }
  async hideCode() {
    const diagram = this.button('Diagram only');
    if ((await diagram.getAttribute('aria-pressed')) !== 'true') await diagram.click();
    await this.page.evaluate(
      () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50)))),
    );
  }
  async autoArrange() {
    await this.button('Clear positions').click();
    await expect(this.toast).toContainText('back to the automatic layout');
  }
  undo() {
    return this.button('Undo').click();
  }
  // each item of the Menu, down to the one that does something: menu('Export', 'PNG image')
  async menu(...path) {
    await this.button('Menu').click();
    for (const name of path) await this.menuItem(name).click();
  }
  menuItem(name) {
    return this.page.getByRole('menuitem', { name, exact: typeof name === 'string' });
  }
  // frame of the open system, on the screen
  frame() {
    // the one of an empty level is a box, in its group
    return this.drawing.locator(':scope > rect, :scope > .level-box > rect').first().boundingBox();
  }
  // drags to a point of the screen; `before` runs with the box in the air
  async drag(target, x, y, before, { release = true } = {}) {
    await this.useSelect();
    const b = await target.boundingBox();
    await this.page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.3);
    await this.page.mouse.down();
    await this.page.mouse.move(x, y, { steps: 6 });
    const r = before && (await before());
    if (release) await this.page.mouse.up();
    return r;
  }
  // place of each box in the Sketch style, in units of the drawing
  places() {
    return this.drawing.locator('.n').evaluateAll(l =>
      Object.fromEntries(
        l.map(n => {
          const r = n.querySelector('.hit');
          return [n.dataset.id, [+r.getAttribute('x'), +r.getAttribute('y')]];
        }),
      ),
    );
  }
}

// The animations of the page move only when the test says, so it sees what they ask for, whatever the clock.
// run() goes to the end, one ms at a time, and tells how the drawing was at each of them.
// finish() goes to the end in large steps, for the way back that the test does not look at: each ms costs a drawing
export async function handFrames(page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => {
    let now = 0,
      id = 0;
    const queue = new Map(),
      drawing = document.querySelector('#drawing');
    performance.now = () => now;
    // and so does the time of each click
    Object.defineProperty(Event.prototype, 'timeStamp', { get: () => now });
    window.requestAnimationFrame = f => (queue.set(++id, f), id);
    window.cancelAnimationFrame = i => queue.delete(i);
    // the size of the drawing is read again only at another level: reading it makes the browser lay out the page, which
    // at each ms takes most of the time of a test
    const look = (ms, last) => {
      const current = document.querySelector('#levels [aria-current]'),
        level = current.dataset.level === '' ? 'Overview' : current.textContent,
        { width, height } = last?.level === level ? last : { width: drawing.clientWidth, height: drawing.clientHeight };
      return { ms, level, view: drawing.getAttribute('viewBox').split(' ').map(Number), width, height };
    };
    window.frames_ = {
      pending: () => queue.size,
      look: () => look(0),
      run(until = 5000, step = 1) {
        const t0 = now,
          seen = [look(0)];
        while (queue.size && now - t0 < until) {
          now += step;
          for (const [i, f] of [...queue]) {
            queue.delete(i);
            f(now);
          }
          seen.push(look(now - t0, seen.at(-1)));
        }
        // a later click is not the second of a double click
        if (!queue.size) now += 1000;
        return seen;
      },
    };
  });
  return {
    pending: () => page.evaluate(() => window.frames_.pending()),
    look: () => page.evaluate(() => window.frames_.look()),
    run: until => page.evaluate(u => window.frames_.run(u), until),
    finish: () => page.evaluate(() => void window.frames_.run(5000, 25)),
  };
}

export const test = base.extend({
  // passed or failed. Set up before the page, and so torn down after the page has closed its files
  temporaryFolders: [
    async ({}, use) => {
      const fromBeforeAll = new Set(folders);
      await use();
      removeFolders(fromBeforeAll);
    },
    { auto: true },
  ],
  workerFolders: [
    async ({}, use) => {
      await use();
      removeFolders();
    },
    { scope: 'worker', auto: true },
  ],
  // false for a test that opens the page as the first visit of a person, with the tour
  tourSeen: [true, { option: true }],
  context: async ({ context, tourSeen }, use) => {
    if (tourSeen) await skipTour(context);
    await use(context);
  },
  // every screen test fails if the page has an error
  editor: async ({ page, browserName }, use) => {
    if (browserName !== 'chromium') await noteCopies(page);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await use(new Editor(page));
    expect(errors, 'errors in the page').toEqual([]);
  },
});
export { expect };

// the titles of the boxes with the double outline of what was found, around the box on the screen
export const marked = editor =>
  editor.page.evaluate(() => {
    const middle = e => {
        const r = e.getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      },
      marks = [...document.querySelectorAll('.mark-found')].map(middle);
    return [...document.querySelectorAll('#drawing .n')]
      .filter(n => marks.filter(m => middle(n.querySelector('.hit') || n).every((v, i) => Math.abs(v - m[i]) < 8)).length === 2)
      .map(n => n.getAttribute('aria-label').split(', ')[0]);
  });

// measures a generated SVG: arrow texts, boxes and lines, as they show in the browser
export const measure = (page, svg) =>
  page.evaluate(svg => {
    document.body.innerHTML = svg.slice(svg.indexOf('<svg'));
    const s = document.querySelector('svg'),
      bb = e => {
        const b = e.getBBox();
        return [b.x, b.y, b.x + b.width, b.y + b.height];
      };
    const boxes = [...s.querySelectorAll('.n')].map(n => ({
      id: n.dataset.id,
      b: [...n.querySelectorAll('rect,path,ellipse')]
        .filter(e => !e.closest('g:not(.n)'))
        .map(bb)
        .reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]),
    }));
    const arrows = [...s.querySelectorAll('.g')].map(g => {
      const p = [...g.querySelectorAll('path')].sort((a, b) => b.getTotalLength() - a.getTotalLength())[0],
        L = p.getTotalLength(),
        t = g.querySelector('text');
      return {
        a: g.dataset.a,
        b: g.dataset.b,
        pts: Array.from({ length: 60 }, (_, i) => {
          const q = p.getPointAtLength((L * i) / 59);
          return [q.x, q.y];
        }),
        txt: t && t.textContent.trim() ? bb(t) : null,
      };
    });
    const overlaps = (a, b, m) => a[0] + m < b[2] && a[2] - m > b[0] && a[1] + m < b[3] && a[3] - m > b[1];
    const r = { textOverText: [], textOverBox: [], arrowOverBox: [], boxOverBox: [], outsideImage: [], crossings: 0 };
    const [vx, vy, vw, vh] = s.getAttribute('viewBox').split(' ').map(Number),
      name = e => `${e.a} > ${e.b}`;
    arrows.forEach((e, i) => {
      if (e.txt) {
        arrows
          .slice(0, i)
          .forEach(f => f.txt && overlaps(e.txt, f.txt, 3) && r.textOverText.push(`${name(e)} e ${name(f)}`));
        boxes.forEach(c => overlaps(e.txt, c.b, 3) && r.textOverBox.push(`${name(e)} in ${c.id}`));
        if (e.txt[0] < vx - 1 || e.txt[1] < vy - 1 || e.txt[2] > vx + vw + 1 || e.txt[3] > vy + vh + 1)
          r.outsideImage.push(name(e));
      }
      boxes.forEach(
        c =>
          c.id !== e.a &&
          c.id !== e.b &&
          e.pts.some(([x, y]) => x > c.b[0] + 3 && x < c.b[2] - 3 && y > c.b[1] + 3 && y < c.b[3] - 3) &&
          r.arrowOverBox.push(`${name(e)} in ${c.id}`),
      );
      const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      arrows.slice(0, i).forEach(f => {
        for (let m = 1; m < 60; m++)
          for (let n = 1; n < 60; n++) {
            const [a, b, c, d] = [e.pts[m - 1], e.pts[m], f.pts[n - 1], f.pts[n]];
            if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) r.crossings++;
          }
      });
    });
    boxes.forEach((c, i) =>
      boxes.slice(0, i).forEach(d => overlaps(c.b, d.b, 2) && r.boxOverBox.push(`${c.id} e ${d.id}`)),
    );
    return r;
  }, svg);
