// A language that does not exist here, added to a copy of the tool with only its file and its line in the page. It shows
// wherever the others do, and the page never shows in English before it.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, newFolder, TOOL } from '../../helpers.js';

// every text is the one in English between ‹ and ›, but one, which the language does not have, and one name with letters
// alone, which can be typed in the code where a type goes
const ESPERANTO = `(Arc23 => {
  const language = { id: 'eo', tag: 'eo', name: 'Esperanto', browser: ['eo'], place: 1.5 };
  const mark = text => (Array.isArray(text) ? text.map(mark) : '‹' + text + '›');
  language.texts = Object.fromEntries(Object.entries(Arc23.LANGUAGE_LIST[0].texts).map(([key, text]) => [key, mark(text)]));
  delete language.texts['about.queue'];
  language.texts['kind.streaming'] = 'Fluado';
  Arc23.LANGUAGE_LIST.push(language);
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
`;

function toolWithEsperanto() {
  const folder = newFolder(),
    page = path.join(folder, 'editor.html');
  for (const f of ['editor.html', 'colors.js', 'clouds.js', 'src'])
    fs.cpSync(path.join(TOOL, f), path.join(folder, f), { recursive: true });
  fs.writeFileSync(path.join(folder, 'src/locales/eo.js'), ESPERANTO);
  fs.writeFileSync(
    page,
    fs.readFileSync(page, 'utf8').replace(/( *<script src="src\/locales\/)pt(\.js"><\/script>\r?\n)/, '$&$1eo$2'),
  );
  return folder;
}
const urlOf = folder => pathToFileURL(path.join(folder, 'editor.html')).href;
const languages = page => page.locator('#preferences [data-language]');

async function openPreferences(page) {
  await page.locator('#menu-button').click();
  await page.locator('#menu-preferences').click();
}

async function onlyEsperanto(page) {
  await expect(page.locator('html')).toHaveAttribute('lang', 'eo');
  await expect(page.locator('body')).toBeVisible();
  const english = await page.evaluate(() =>
    [...document.querySelectorAll('[data-i18n], [data-i18n-label], [data-i18n-title], [data-i18n-placeholder]')]
      .flatMap(e => [
        e.dataset.i18n && [e.dataset.i18n, e.textContent],
        e.dataset.i18nLabel && [e.dataset.i18nLabel, e.getAttribute('aria-label')],
        e.dataset.i18nTitle && [e.dataset.i18nTitle, e.title],
        e.dataset.i18nPlaceholder && [e.dataset.i18nPlaceholder, e.placeholder],
      ])
      // the names of the styles and of the examples are in their files, which do not know this language: in English, without
      // an error
      .filter(x => x && !/^(style|menu\.curved|example)/.test(x[0]) && !x[1].includes('‹')),
  );
  expect(english).toEqual([]);
}

test('a new language is in the Menu, and the whole screen changes to it and stays', async ({ editor }) => {
  const { page } = editor,
    url = urlOf(toolWithEsperanto());
  await editor.open('a = person "A"\n', { url });
  await openPreferences(page);
  await expect(languages(page)).toHaveText(['English', 'Esperanto', 'Português']);
  await page.getByRole('menuitemradio', { name: 'Esperanto', exact: true }).click();
  await expect(languages(page).nth(1)).toHaveAttribute('aria-checked', 'true');
  await expect(languages(page).nth(0)).toHaveAttribute('aria-checked', 'false');
  await onlyEsperanto(page);
  expect(await page.evaluate(() => localStorage.getItem('language-v1'))).toBe('eo');
  await page.reload();
  await onlyEsperanto(page);
  await openPreferences(page);
  await expect(languages(page).nth(1)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // More types, by the name in this language, in another one and in the code
  await editor.button('‹More types›').click();
  await expect(page.locator('#types-list h3').nth(1)).toHaveText('‹GCP services›');
  for (const search of ['‹Queue›', 'fila', 'queue']) {
    await page.locator('#types-search').fill(search);
    await expect(page.locator('#types-list [data-kind=queue] span')).toHaveText('‹Queue›');
  }
  await editor.button('‹More types›').click();

  // the panel
  await page.locator('#toolbar [data-tool=select]').click();
  await editor.box('A').click();
  await expect(page.locator('#panel h2')).toHaveText('‹Properties›');
  await expect(page.locator('#box-kind option:checked')).toHaveText('‹Person›');

  // the autocomplete: a word, a type, a type of a cloud and the one this language does not describe
  for (const [text, about] of [
    ['dir', '‹The direction of this level›'],
    ['a = person', '‹Person›: ‹someone who uses the system›'],
    ['a = fargate', 'Fargate: ‹runs a container without servers to manage›'],
    ['a = queue', '‹Queue›: messages waiting to be handled, one by one'],
  ]) {
    await editor.code.fill(text);
    await editor.code.press('End');
    await editor.code.press('Control+Space');
    await expect(page.locator('#complete [role=option] small').first()).toHaveText(about);
    await editor.code.press('Escape');
  }
  // an error of the text
  await editor.code.fill('a -> b');
  await expect(editor.status).toContainText('‹Line 1:');

  // a type is found by its name in this language also with the screen in another one
  await openPreferences(page);
  await page.getByRole('menuitemradio', { name: 'English', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await editor.button('More types').click();
  await page.locator('#types-search').fill('fluado');
  await expect(page.locator('#types-list [data-kind]')).toHaveCount(1);
  await expect(page.locator('#types-list [data-kind=streaming] span')).toHaveText('Streaming');
  await editor.button('More types').click();
  await editor.code.fill('a = fluado');
  await editor.code.press('End');
  await editor.code.press('Control+Space');
  await expect(page.locator('#complete [role=option] b')).toHaveText(['streaming']);
});

for (const [locale, saved] of [
  ['eo', null],
  ['en-US', 'eo'],
])
  test.describe(`a browser in ${locale}, with ${saved} chosen`, () => {
    test.use({ locale });
    test('shows the new language from the first paint', async ({ editor: { page } }) => {
      const folder = toolWithEsperanto();
      if (saved) await page.addInitScript(l => localStorage.setItem('language-v1', l), saved);
      await page.goto(urlOf(folder));
      await onlyEsperanto(page);

      // served as a site, to stop at the texts and look at the page while it waits. With https, or the page has no clipboard,
      // which the tests of Firefox and WebKit listen to
      let release;
      const wait = new Promise(r => (release = r));
      await page.route('https://arc23.test/**', async route => {
        const file = new URL(route.request().url()).pathname.slice(1);
        if (file.endsWith('/i18n.js')) await wait;
        await route.fulfill({ path: path.join(folder, file) });
      });
      await page.goto('https://arc23.test/editor.html', { waitUntil: 'commit' });
      await expect(page.locator('#shortcuts')).toBeAttached();
      await expect(page.locator('body')).toBeHidden();
      release();
      await onlyEsperanto(page);
    });
  });
