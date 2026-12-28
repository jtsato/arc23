// The name of what is saved: the title of the drawing, while nobody gave it another name.
import path from 'node:path';
import { test, expect, TOOL } from '../../helpers.js';

const drawing = title => `${title === null ? '' : `title "${title}"\n`}shop = system "Shop" {\n  api = service "API"\n}\n`,
  openFile = (editor, name, text) =>
    editor.page.locator('#file').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });

// the names given to the model and to the image
async function names(editor) {
  const found = [];
  for (const save of [() => editor.menu('Save model'), () => editor.menu('Export', 'PNG image')]) {
    const [file] = await Promise.all([editor.page.waitForEvent('download'), save()]);
    found.push(file.suggestedFilename());
  }
  return found;
}

test('the model and the image have the title in their names', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(drawing('Loja da Ana'));
  expect(await names(editor)).toEqual(['loja-da-ana.arc', 'loja-da-ana-overview.png']);
  await expect(editor.toast).toHaveText('Image downloaded as loja-da-ana-overview.png.');
  // the name is made when it is saved, and with the title of that moment
  await editor.load(drawing('Pão & Açúcar: nº 2'));
  await editor.page.evaluate(() => Arc23.editor.goTo('shop'));
  expect(await names(editor)).toEqual(['pao-acucar-nº-2.arc', 'pao-acucar-nº-2-shop.png']);
  await editor.load(drawing(null));
  await editor.page.evaluate(() => Arc23.editor.goTo(''));
  expect(await names(editor)).toEqual(['architecture.arc', 'architecture-overview.png']);
});

test('any title gives a name that a computer takes', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(drawing(null));
  const cases = {
    'Loja da Ana': 'loja-da-ana',
    '  ÁÉÎÕÜ ç Ñ  ': 'aeiou-c-n',
    'Orders / Payments: v2.1 (draft)': 'orders-payments-v2-1-draft',
    '../../etc/passwd': 'etc-passwd',
    'Loja 🛒 da ❤️ Ana 👩‍💻': 'loja-da-ana',
    'Step 1️⃣': 'step-1',
    '注文 システム': '注文-システム',
    'Заказы': 'заказы',
    '한국 상점': '한국-상점',
    // no letter and no number
    '': 'architecture',
    '   ': 'architecture',
    '???': 'architecture',
    '🛒❤️': 'architecture',
    '---': 'architecture',
    // names that Windows does not take, and one that only starts like them
    CON: 'architecture-con',
    nul: 'architecture-nul',
    'Com1': 'architecture-com1',
    'LPT¹': 'architecture-lpt¹',
    Console: 'console',
    // long: up to 60 letters, ending at a word when there is one
    [`${'word '.repeat(12)}end`]: 'word-'.repeat(11) + 'word',
    [`${'word '.repeat(11)}words`]: 'word-'.repeat(11) + 'words',
    [`${'word '.repeat(11)}wordings`]: 'word-'.repeat(10) + 'word',
    ['a'.repeat(300)]: 'a'.repeat(60),
  };
  const found = await editor.page.evaluate(titles => titles.map(t => Arc23.editor.nameFromTitle(t)), Object.keys(cases));
  expect(Object.fromEntries(Object.keys(cases).map((t, i) => [t, found[i]]))).toEqual(cases);
});

test('with an error in the text, the name is still the title that is written', async ({ editor }) => {
  await editor.open(drawing('Before'));
  await editor.write(drawing('Loja da Ana') + 'this line is no model');
  const [file] = await Promise.all([editor.page.waitForEvent('download'), editor.menu('Save model')]);
  expect(file.suggestedFilename()).toBe('loja-da-ana.arc');
});

test('a file from the computer keeps its name, and a new drawing has the one of its title', async ({ editor }) => {
  await editor.open(drawing(null));
  await openFile(editor, 'My Shop.arc', drawing('Loja da Ana'));
  await expect(editor.page.locator('#title')).toHaveText('Loja da Ana');
  expect(await names(editor)).toEqual(['My Shop.arc', 'My Shop-overview.png']);
  // changing the title does not rename it
  await editor.load(drawing('Other'));
  expect(await names(editor)).toEqual(['My Shop.arc', 'My Shop-overview.png']);
  await editor.menu('New');
  await editor.load(drawing('Outra loja'));
  expect(await names(editor)).toEqual(['outra-loja.arc', 'outra-loja-overview.png']);
});

test('the browser keeps the same as before, and a drawing kept by an older version gets the name of its title', { tag: '@browsers' }, async ({ editor, browserName }) => {
  const { page } = editor,
    kept = [
      { i: 'one', t: drawing('Loja da Ana'), n: 'architecture.arc', q: 1766800000000 },
      { i: 'two', t: drawing('Banco'), n: 'My bank.arc', q: 1766700000000 },
    ];
  await page.route('https://arc23.test/**', route =>
    route.fulfill({ path: path.join(TOOL, new URL(route.request().url()).pathname.slice(1)) }),
  );
  await page.addInitScript(list => {
    if (sessionStorage.getItem('desenho-v1')) return;
    localStorage.setItem('desenhos-v1', list);
    localStorage.setItem('language-v1', 'en');
    sessionStorage.setItem('desenho-v1', 'one');
  }, JSON.stringify(kept));
  await page.goto('https://arc23.test/editor.html');
  expect(await names(editor)).toEqual(['loja-da-ana.arc', 'loja-da-ana-overview.png']);
  const keptNames = () => page.evaluate(() => JSON.parse(localStorage.getItem('desenhos-v1')).map(d => [d.i, d.n]).sort());
  expect(await keptNames()).toEqual([['one', 'architecture.arc'], ['two', 'My bank.arc']]);
  // saving did not rename the drawing: a new title gives a new name, also after the page is opened again
  await editor.load(drawing('Loja da Bia'));
  await expect.poll(() => page.evaluate(() => localStorage.getItem('desenhos-v1'))).toContain('Bia');
  await page.reload();
  expect(await names(editor)).toEqual(['loja-da-bia.arc', 'loja-da-bia-overview.png']);
  // the one of the recent list keeps the name it had
  await page.locator('#menu-button').click();
  await page.getByRole('menuitem', { name: 'Open recent' }).click();
  await page.getByRole('menuitem', { name: /Banco/ }).first().click();
  await expect(page.locator('#title')).toHaveText('Banco');
  // WebKit on Linux gives an underscore for each space of the name it is asked for
  const given = (await names(editor)).map(n => (browserName === 'webkit' ? n.replaceAll('_', ' ') : n));
  expect(given).toEqual(['My bank.arc', 'My bank-overview.png']);
});
