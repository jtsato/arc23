// Records the animation shown in the README, in docs/demo.gif. Run `npm run gif` after the screen changes, and look at
// the result before committing it. It is not a test, and the pipeline does not run it.
// The time of each frame is set here, and not measured, and the clock of the page moves only as much, so the rhythm and
// the time the messages stay on the screen do not depend on the speed of the machine.
import { chromium } from 'playwright';
import gifenc from 'gifenc';
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Editor, TOOL } from './helpers.js';

const { GIFEncoder, quantize, applyPalette } = gifenc;
const here = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT = path.resolve(process.argv[2] || path.join(here, '../docs/demo.gif'));
const SIZE = { width: 960, height: 680 };
const STEP = 50; // time of one frame of a movement, in ms

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: SIZE, locale: 'en-US', colorScheme: 'light', reducedMotion: 'reduce' });
const editor = new Editor(page);
// the tool draws 200 ms after the last change of the text. Only for the steps after the clock is stopped
const drawn = () => page.clock.runFor(200);
await page.clock.install();

// an empty drawing, in the light theme, with the generic types. The reload leaves nothing to undo
await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
await page.locator('#theme').click(); // Sketch starts dark
await editor.generic();
await editor.write('');
await editor.button('Diagram only').click();
await page.reload();
await page.clock.pauseAt(Date.now() + 60_000); // from here on, time passes only with the frames

// Playwright draws no pointer: this one follows the mouse, with a ring while a button is down
await page.evaluate(() => {
  const pointer = document.createElement('div');
  pointer.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none';
  pointer.innerHTML =
    '<div style="position:absolute;left:-18px;top:-18px;width:30px;height:30px;border-radius:50%;' +
    'border:3px solid #1c7ed6;background:#1c7ed633;display:none"></div>' +
    '<svg width="22" height="30" viewBox="0 0 22 30" style="position:absolute;left:-2px;top:-2px">' +
    '<path d="M2 2v22l5.500-5 3.800 9 4.200-1.800-3.800-8.700h7.800z" fill="#111" stroke="#fff" stroke-width="2"/></svg>';
  document.body.append(pointer);
  const move = e => (pointer.style.transform = `translate(${e.clientX}px,${e.clientY}px)`);
  addEventListener('mousemove', move, true);
  addEventListener('mousedown', () => (pointer.firstChild.style.display = 'block'), true);
  addEventListener('mouseup', () => (pointer.firstChild.style.display = 'none'), true);
});

const frames = [];
const frame = async (delay = STEP) => {
  await page.clock.runFor(delay);
  frames.push({ png: await page.screenshot(), delay });
};
const hold = delay => frame(delay);

let at = [SIZE.width / 2, SIZE.height - 120];
await page.mouse.move(...at);

// goes to a point, faster in the middle of the way than at the ends
async function moveTo(x, y, time = 450) {
  const [x0, y0] = at,
    steps = Math.round(time / STEP);
  for (let i = 1; i <= steps; i++) {
    const k = i / steps,
      e = k * k * (3 - 2 * k);
    await page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e);
    await frame();
  }
  at = [x, y];
}

async function press(count = 1) {
  for (let i = 1; i <= count; i++) {
    await page.mouse.down({ clickCount: i });
    await frame(90);
    await page.mouse.up({ clickCount: i });
    if (i < count) await frame(70);
  }
  await drawn();
  await frame(120);
}

// goes to an element and clicks it. fx and fy say where, as parts of its size
async function click(target, { fx = 0.5, fy = 0.5, count = 1, time } = {}) {
  await target.waitFor();
  const b = await target.boundingBox();
  await moveTo(b.x + b.width * fx, b.y + b.height * fy, time);
  await press(count);
}

async function type(text) {
  for (const c of text) {
    await page.keyboard.type(c);
    await frame(60);
  }
  await drawn();
  await frame(STEP);
}

// the same point of a box that the tests use: inside any shape, away from the open button
const box = (title, options) => click(editor.box(title), { fx: 0.2, fy: 0.55, ...options });

await hold(500);

await click(editor.button('Service'));
await type('Orders API');
await hold(300);

await click(editor.button('Database'));
await type('Orders DB');
await hold(400);

await click(page.locator('#toolbar [data-tool=connect]'));
await box('Orders API');
await box('Orders DB');
await type('Stores orders');
await hold(700);
await page.keyboard.press('Escape'); // closes the panel
await page.keyboard.press('v'); // back to Select
await drawn();
await hold(400);

await box('Orders API', { count: 2 });
await editor.page.getByRole('navigation', { name: 'Levels' }).locator('[aria-current]', { hasText: 'Orders API' }).waitFor();
await hold(600);
await click(editor.button('Service'));
await type('Checkout');
await hold(500);
await page.keyboard.press('Escape');
await drawn();

await click(page.locator('#levels .level-step').first());
await hold(600);

await click(page.locator('#style-button'));
await click(page.locator('#style-menu [data-style="c4"]'), { time: 500 });
await moveTo(SIZE.width / 2, SIZE.height - 120);
await hold(1700);

await browser.close();

// one palette for all the frames, from the colors of some of them, with one place left for "same as before"
const images = frames.map(f => PNG.sync.read(f.png)),
  sample = images.filter((_, i) => i % 12 === 0 || i === images.length - 1),
  palette = quantize(Buffer.concat(sample.map(i => i.data)), 255),
  SAME = palette.length;
const indexed = images.map(i => applyPalette(i.data, palette));
palette.push([0, 0, 0]);

// frames that change nothing only add their time to the one before
const shown = [];
let last;
indexed.forEach((pixels, n) => {
  let changed = !last;
  const data = !last ? pixels : pixels.map((p, i) => (p === last[i] ? SAME : ((changed = true), p)));
  if (changed) shown.push({ data, delay: frames[n].delay });
  else shown.at(-1).delay += frames[n].delay;
  last = pixels;
});

const gif = GIFEncoder();
shown.forEach(({ data, delay }, n) =>
  gif.writeFrame(data, SIZE.width, SIZE.height, {
    palette: n ? undefined : palette,
    delay,
    dispose: 1, // the next frame is drawn over this one
    transparent: n > 0,
    transparentIndex: SAME,
  }),
);
gif.finish();
fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, gif.bytes());

const seconds = shown.reduce((s, f) => s + f.delay, 0) / 1000;
console.log(`${OUTPUT}\n${SIZE.width}x${SIZE.height}, ${shown.length} frames, ${seconds.toFixed(1)} s, ${(gif.bytes().length / 1e6).toFixed(2)} MB`);
