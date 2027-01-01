// Opens the built site in Chromium, as it will be published, before anything is sent.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Arc23, boxesOf, chromium, expectedDrawing, menuVersion, newVisitor, same } from './page.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)),
  DIST = path.join(HERE, 'dist'),
  BASE = '/arc23/'; // the site is in a folder of the address, and not at its root

// besides the page. Written again here, and not taken from build.js, so that a file that leaves that list is noticed
const PUBLISHED = ['LANGUAGE.html', 'LANGUAGE.md', 'LANGUAGE-pt.html', 'LANGUAGE-pt.md', 'LANGUAGE-AI.md', 'src/assets/font-OFL.txt'];

const failures = [],
  check = (ok, message) => ok || failures.push(message);
let expected = [];

const TYPES = { '.html': 'text/html; charset=utf-8' };
const asked = []; // everything that reached the server, also what the browser asks for by itself, such as a favicon
const server = http.createServer((request, response) => {
  asked.push(request.url);
  const name = request.url === BASE ? 'index.html' : request.url.slice(BASE.length),
    found = request.url.startsWith(BASE) && fs.readdirSync(DIST).includes(name);
  response.writeHead(found ? 200 : 404, { 'content-type': TYPES[path.extname(name)] || 'text/plain; charset=utf-8' });
  response.end(found ? fs.readFileSync(path.join(DIST, name)) : 'not found');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}${BASE}`;

const names = PUBLISHED.map(f => path.basename(f)),
  built = fs.readdirSync(DIST);
check(same(built, ['index.html', ...names]), `site/dist has ${built.join(', ')}, and not index.html, ${names.join(', ')}`);

const browser = await chromium.launch();
try {
  expected = (await expectedDrawing(browser)).boxes;
  const context = await newVisitor(browser, failures),
    requests = []; // also the ones to other addresses, which do not reach the server
  context.on('request', r => /^(data|blob):/.test(r.url()) || requests.push(r.url()));

  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  const boxes = await boxesOf(page);
  check(same(boxes, expected), `the drawing has the boxes ${boxes}, and the first drawing of the editor has ${expected}`);
  // the page has its own icon inside, so not even a favicon is expected
  check(same(asked, [BASE]) && same(requests, [url]), `it asked for more than the page: ${[...asked, ...requests].join(' ')}`);

  const version = await menuVersion(page);
  check(version.includes(Arc23.VERSION), `the Menu shows "${version}", and version.js has "${Arc23.VERSION}"`);

  // the Menu is open. The manual follows the language of the screen, and comes back with it
  for (const [language, file] of [
    ['en', 'LANGUAGE.html'],
    ['pt', 'LANGUAGE-pt.html'],
    ['en', 'LANGUAGE.html'],
  ]) {
    await page.locator('#menu-preferences').click();
    await page.locator(`#preferences [data-language="${language}"]`).click();
    const opened = page.waitForEvent('popup');
    await page.locator('#menu-manual').click();
    const manual = await opened;
    await manual.waitForLoadState();
    check(manual.url() === url + file, `the manual in "${language}" opened ${manual.url()}`);
    const title = fs.readFileSync(path.join(HERE, '../src', file), 'utf8').match(/<title>(.+?)<\/title>/)[1];
    check((await manual.title()) === title, `the page of the manual is "${await manual.title()}", and not "${title}"`);
    await manual.close();
    await page.locator('#menu-button').click();
  }

  for (const f of PUBLISHED) {
    const answer = await fetch(url + path.basename(f)),
      equal = Buffer.from(await answer.arrayBuffer()).equals(fs.readFileSync(path.join(HERE, '../src', f)));
    check(answer.ok && equal, `${path.basename(f)} is not served as it is in src/${f}`);
  }
} catch (e) {
  failures.push(e.message);
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(`The site is not ready to publish:\n${failures.map(f => `- ${f}`).join('\n')}`);
  process.exitCode = 1;
} else console.log(`The site opens: version ${Arc23.VERSION}, ${expected.length} boxes, 1 request, and the ${PUBLISHED.length} other files`);
