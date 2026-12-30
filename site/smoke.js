// Opens the site after it is published, as a person does: it loads, the Menu has the new version, and the first drawing shows.
// By hand: npm run smoke, or npm run smoke -- <address> <seconds to go on trying> <folder of the evidence>.
// It changes nothing in the site. On this machine, it writes and deletes only the files of the evidence.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Arc23, arrowsOf, boxesOf, chromium, expectedDrawing, menuVersion, newVisitor, same } from './page.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)),
  ADDRESS = 'https://jtsato.github.io/arc23/',
  // in seconds. GitHub Pages can go on serving the old version for some minutes
  LIMIT = 300,
  PAUSE = 10,
  // of one attempt, for a page that hangs
  ATTEMPT = 60,
  // of the new version. A defect in it does not go away with time, and the tries after the first are for the network
  TRIES = 3;

// the folder may be of a person, with other files: only the ones of this check are deleted, and the folder only when empty
const EVIDENCE = ['failures.txt', 'served.html', 'page.html', 'page.png'];
const clean = folder => {
  for (const f of EVIDENCE) fs.rmSync(path.join(folder, f), { force: true });
  if (fs.existsSync(folder) && !fs.readdirSync(folder).length) fs.rmdirSync(folder);
};

const wait = seconds => new Promise(done => setTimeout(done, seconds * 1000));

const within = (promise, seconds, message) => {
  let timer;
  const late = new Promise((_, fail) => (timer = setTimeout(() => fail(new Error(message)), seconds * 1000)));
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

// the version in the text of the page, which is there even when its code does not run
const versionIn = html =>
  html.includes(Arc23.VERSION) ? Arc23.VERSION : html.match(/\bv\d+ · \d{4}-\d\d-\d\d \d\d:\d\d( \([^)]*\))?/)?.[0];

// with two publications in a row, the check of the first can already find the second
const isNewer = (found, expected) => {
  const parts = v => v?.match(/^v(\d+) · (.{16})/),
    [a, b] = [parts(found), parts(expected)];
  return !!a && !!b && (a[1] === b[1] ? a[2] > b[2] : +a[1] > +b[1]);
};

// a box that is in the page but has no size, is transparent, is outside the screen or is under something does not count
const hiddenBoxes = page =>
  page.locator('#drawing .n').evaluateAll(l =>
    l
      .filter(n => {
        const r = n.getBoundingClientRect(),
          drawn = n.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
          top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return !(r.width > 1 && r.height > 1 && drawn && top?.closest('#drawing'));
      })
      .map(n => n.dataset.id),
  );

// how many parts of a kind have a color and are on the screen: the texts of the boxes by their fill, the arrows by their line
const visibleParts = (page, selector, paint) =>
  page.locator(selector).evaluateAll(
    (l, paint) =>
      l.filter(e => {
        const r = e.getBoundingClientRect(),
          style = getComputedStyle(e),
          inside = r.right > 0 && r.bottom > 0 && r.x < innerWidth && r.y < innerHeight,
          drawn = e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        return r.width + r.height > 1 && inside && drawn && !/^none$|, 0\)$/.test(style[paint]) && +style[`${paint}Opacity`] > 0;
      }).length,
    paint,
  );

// what a person sees, in both themes and with every cloud of the toolbar
async function look(page, { boxes, arrows }, failures) {
  const check = (ok, message) => ok || failures.push(message);
  const drawing = async when => {
    const found = await boxesOf(page),
      count = await arrowsOf(page),
      hidden = await hiddenBoxes(page);
    check(count === arrows, `${when}, the drawing has ${count} arrows instead of ${arrows}`);
    check(same(found, boxes), `${when}, the drawing has the boxes ${found.join(', ')}, and ${boxes.join(', ')} were expected`);
    check(!hidden.length, `${when}, these boxes are not visible: ${hidden.join(', ')}`);
    check(await visibleParts(page, '#drawing .n text', 'fill'), `${when}, no box has a visible title`);
    if (arrows) check(await visibleParts(page, '#drawing .g path:not(.hit-path)', 'stroke'), `${when}, no arrow is visible`);
  };
  await drawing('at the start');

  const version = await menuVersion(page);
  check(version.includes(Arc23.VERSION), `the Menu shows "${version}", and "${Arc23.VERSION}" was expected`);
  await page.keyboard.press('Escape');

  const themes = [];
  for (let i = 0; i < 2; i++) {
    if (i) await page.locator('#theme').click();
    const theme = await page.evaluate(() => document.documentElement.dataset.theme);
    themes.push(theme);
    await drawing(`in the ${theme} theme`);
    const clouds = await page.locator('[data-cloud]').evaluateAll(l => l.map(b => b.dataset.cloud));
    check(clouds.length > 1, 'the toolbar has no clouds to choose');
    for (const cloud of clouds) {
      const option = page.locator(`[data-cloud="${cloud}"]`),
        name = await option.getAttribute('aria-label');
      await page.locator('#cloud').click();
      await option.click();
      check((await option.getAttribute('aria-checked')) === 'true', `the cloud ${name} was not chosen`);
      await drawing(`in the ${theme} theme with the cloud ${name}`);
    }
  }
  check(same(themes, ['dark', 'light']), `the button of the theme showed only: ${themes.join(', ')}`);
}

// one visit, with a browser of its own, so that nothing is left of the one before
async function visit(address, drawing, evidence) {
  const failures = [],
    browser = await chromium.launch();
  let page, version, html = '';
  const go = async () => {
    const context = await newVisitor(browser, failures);
    page = await context.newPage();
    const url = new URL(address);
    url.searchParams.set('smoke', Date.now()); // another address for the caches on the way
    const response = await page.goto(url.href);
    html = await response.text();
    version = versionIn(html);
    if (!response.ok()) failures.push(`the address answered ${response.status()}`);
    // of another version, there is nothing to compare
    else if (!version || version === Arc23.VERSION) await look(page, drawing, failures);
  };
  try {
    await within(go(), ATTEMPT, `the page did not finish in ${ATTEMPT} s`);
  } catch (e) {
    failures.push(e.message);
  }
  try {
    if (version && version !== Arc23.VERSION) failures.unshift(`the site still has the version ${version}`);
    if (failures.length && !isNewer(version, Arc23.VERSION)) {
      clean(evidence);
      fs.mkdirSync(evidence, { recursive: true });
      const keep = (name, text) => fs.writeFileSync(path.join(evidence, name), text);
      keep('failures.txt', failures.join('\n') + '\n');
      keep('served.html', html);
      // a page that hangs gives neither
      await page?.screenshot({ path: path.join(evidence, 'page.png'), timeout: 10_000 }).catch(() => {});
      await within(page?.content(), 10, 'no answer').then(text => text && keep('page.html', text), () => {});
    }
  } finally {
    await browser.close();
  }
  return { version, failures };
}

// Tries until the new version is there and right, or the time is over. Returns { ok, result, message }
export async function smoke({
  address = ADDRESS,
  limit = LIMIT,
  pause = PAUSE,
  tries = TRIES,
  evidence = path.join(HERE, 'smoke-result'),
  log = console.log,
} = {}) {
  new URL(address); // a wrong one stops here, and is not tried again and again
  clean(evidence);
  const browser = await chromium.launch(),
    drawing = await expectedDrawing(browser).finally(() => browser.close()),
    end = Date.now() + limit * 1000;
  for (let attempt = 1, ofTheNew = 0; ; attempt++) {
    const { version, failures } = await visit(address, drawing, evidence),
      attempts = `${attempt} attempt${attempt > 1 ? 's' : ''}`;
    if (isNewer(version, Arc23.VERSION)) {
      clean(evidence);
      return {
        ok: true,
        result: 'Not checked',
        message:
          `Not checked: ${address} already has a newer version, ${version}, than ${Arc23.VERSION}. ` +
          'The check of that publication looks at it',
      };
    }
    if (!failures.length) {
      clean(evidence);
      return {
        ok: true,
        result: 'Passed',
        message:
          `The published site is right: ${address} has the version ${Arc23.VERSION} and shows the boxes of the first ` +
          `drawing (${drawing.boxes.length}), in both themes and with every cloud (${attempts})`,
      };
    }
    log(`Attempt ${attempt}: ${failures.join('; ')}`);
    if (version === Arc23.VERSION) ofTheNew++;
    if (ofTheNew >= tries || !(Date.now() + pause * 1000 <= end)) {
      const list = [...new Set(failures)].map(f => `- ${f}`).join('\n');
      return {
        ok: false,
        result: 'Failed',
        message:
          `The published site is not right.\nAddress: ${address}\nExpected version: ${Arc23.VERSION}\n` +
          `Found version: ${version || 'none'}\nAttempts: ${attempt}\n${list}`,
      };
    }
    await wait(pause);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [address, seconds, evidence] = process.argv.slice(2);
  const { ok, result, message } = await smoke({ address, limit: seconds && +seconds, evidence }).catch(e => ({
    ok: false,
    result: 'Failed',
    message: `The check of the published site did not run: ${e.message}`,
  }));
  (ok ? console.log : console.error)(message);
  if (!ok) {
    // GitHub shows this line at the top of the run, and reads %0A as a line break
    const line = message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=Published site::${line}`);
    process.exitCode = 1;
  }
  const summary = process.env.GITHUB_STEP_SUMMARY,
    title = `### ${result}: check of the published site`;
  if (summary) fs.appendFileSync(summary, `${title}\n\n${message}\n`);
}
