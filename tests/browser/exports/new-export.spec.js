// Two exports that do not exist here, one that copies a text and one that saves a file, added to a copy of the tool as
// CONTRIBUTING.md says: a file, its line in the page and its texts in each language. The Menu has them, and they work.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, newFolder, TOOL } from '../../helpers.js';

const OUTLINE = `(Arc23 => {
  const { boxLines } = Arc23;
  (Arc23.EXPORT_LIST ??= []).push({
    id: 'outline',
    place: 1.5,
    name: 'menu.outline',
    icon: 'lines-indented',
    copy: ({ scene, level }) => [level || 'top', ...scene.nodes.map(n => '- ' + [n.title, ...boxLines(n)].join(', '))].join(' '),
    done: 'msg.outlineCopied',
  });
})(globalThis.Arc23);
`;
const TABLE = `(Arc23 => {
  (Arc23.EXPORT_LIST ??= []).push({
    id: 'table',
    place: 9,
    name: 'menu.table',
    icon: 'grid',
    async file({ model }) {
      if (model.nodes.has('broken')) throw new Error('no table');
      return new Blob([[...model.nodes.keys()].join(';')]);
    },
    extension: '.csv',
    done: 'msg.tableSaved',
    failed: 'msg.tableFailed',
  });
})(globalThis.Arc23);
`;
const TEXTS = {
  en: ['Copy the outline', 'Outline copied.', 'Table of boxes', '{name} saved.', 'No table this time.'],
  pt: ['Copiar o resumo', 'Resumo copiado.', 'Tabela de caixas', '{name} salvo.', 'Sem tabela desta vez.'],
};

function toolWithExports() {
  const folder = newFolder(),
    edit = (file, from, to) => {
      const old = fs.readFileSync(path.join(folder, file), 'utf8'),
        text = old.replace(from, to);
      expect(text, file).not.toBe(old);
      fs.writeFileSync(path.join(folder, file), text);
    };
  for (const f of ['editor.html', 'colors.js', 'clouds.js', 'src'])
    fs.cpSync(path.join(TOOL, f), path.join(folder, f), { recursive: true });
  fs.writeFileSync(path.join(folder, 'src/exports/outline.js'), OUTLINE);
  fs.writeFileSync(path.join(folder, 'src/exports/table.js'), TABLE);
  edit('editor.html', /( *<script src="src\/exports\/)png(\.js"><\/script>\r?\n)/, '$1table$2$1outline$2$&');
  for (const [language, [outline, copied, table, saved, failed]] of Object.entries(TEXTS))
    edit(
      `src/locales/${language}.js`,
      /'menu\.png':/,
      `'menu.outline': '${outline}', 'msg.outlineCopied': '${copied}', 'menu.table': '${table}', 'msg.tableSaved': '${saved}', 'msg.tableFailed': '${failed}',\n    $&`,
    );
  return pathToFileURL(path.join(folder, 'editor.html')).href;
}

test('a new export is in the Menu, by its place and its name in each language, and works', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor,
    options = page.locator('#export [role=menuitem]:not(.back)');
  await editor.open('shop = system "Shop" {\n  api = service "API" "" "Java"\n}\n', { url: toolWithExports() });
  await editor.menu('Export');
  await expect(options).toHaveText([
    'PNG image',
    'Copy the outline',
    'Copy to Excalidraw',
    'Copy to draw.io',
    'Table of boxes',
    'Copy model code',
  ]);
  await expect(page.locator('#export svg')).toHaveCount(6);
  await editor.menuItem('Copy the outline').click();
  await expect(editor.toast).toHaveText('Outline copied.');
  await expect(page.locator('#menu')).toBeHidden();
  expect(await editor.copied()).toBe('top - Shop');

  // inside a level, with what was just typed, and with the keyboard
  await editor.enter('Shop');
  await editor.code.fill('shop = system "Shop" {\n  api = service "New" "" "Java"\n}\n');
  await page.locator('#menu-button').focus();
  for (const key of ['Enter', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key);
  await expect(options.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => editor.copied()).toBe('shop - New, [Java]');

  // the one that saves a file, with the name of the drawing and of the level
  let file = page.waitForEvent('download');
  await editor.menu('Export', 'Table of boxes');
  file = await file;
  expect(file.suggestedFilename()).toBe('architecture-shop.csv');
  expect(fs.readFileSync(await file.path(), 'utf8')).toBe('shop;shop.api');
  await expect(editor.toast).toHaveText('architecture-shop.csv saved.');
  await editor.write('broken = system "Shop"');
  await editor.menu('Export', 'Table of boxes');
  await expect(editor.toast).toHaveText('No table this time.');

  await editor.menu('Preferences');
  await page.getByRole('menuitemradio', { name: 'Português' }).click();
  await page.keyboard.press('Escape');
  await page.locator('#menu-export').click();
  await expect(options.nth(1)).toHaveText('Copiar o resumo');
  await options.nth(1).click();
  await expect(editor.toast).toHaveText('Resumo copiado.');
});
