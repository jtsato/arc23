// A cloud that does not exist, added to a copy of the tool with only its file and its line in the page and in the list of
// Node. It shows wherever the others do.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, newFolder, TOOL } from '../../helpers.js';

const NIMBUS = `(Arc23 => {
  (Arc23.CLOUD_LIST ??= []).push({
    id: 'nimbus',
    name: 'Nimbus',
    fullName: 'Nimbus Cloud',
    manualName: 'Nimbus Cloud',
    place: 1.5,
    toolbar: ['nimbusrun', 'nimbusdb'],
    kinds: {
      nimbusrun: { name: 'Nimbus Run', role: 'compute', icon: 'gear', shape: 'service', like: 'cloudrun' },
      nimbusdb: { name: 'Nimbus DB', role: 'data', icon: 'cylinder', shape: 'database', like: 'database' },
    },
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
`;

function toolWithNimbus(colors = '') {
  const folder = newFolder(),
    edit = (file, f) => fs.writeFileSync(path.join(folder, file), f(fs.readFileSync(path.join(folder, file), 'utf8')));
  for (const f of ['editor.html', 'colors.js', 'clouds.js', 'src'])
    fs.cpSync(path.join(TOOL, f), path.join(folder, f), { recursive: true });
  fs.writeFileSync(path.join(folder, 'src/clouds/nimbus.js'), NIMBUS.replace('place: 1.5,', '$&' + colors));
  edit('editor.html', t => t.replace(/( *<script src="src\/clouds\/)azure(\.js"><\/script>\r?\n)/, '$&$1nimbus$2'));
  edit('src/index.js', t => t.replace("'clouds/azure',", "$& 'clouds/nimbus',"));
  return pathToFileURL(path.join(folder, 'editor.html')).href;
}

test('a new cloud is in the toolbar, in More types, in the panel and in the autocomplete', async ({ editor }) => {
  const { page } = editor;
  await editor.open('a = nimbusrun "A"\n', { url: toolWithNimbus() });
  await expect(editor.box('A')).toBeVisible();

  // the list of clouds, in the place its file says, and its toolbar
  await page.locator('#cloud').click();
  await expect(page.locator('#clouds [data-cloud]')).toHaveText(['', 'AWS', 'Nimbus', 'Azure', 'GCP']);
  expect(await page.locator('#clouds [data-cloud]').evaluateAll(l => l.map(b => b.getAttribute('aria-label')))).toEqual([
    'Cloud-agnostic',
    'Amazon Web Services (AWS)',
    'Nimbus Cloud',
    'Microsoft Azure',
    'Google Cloud (GCP)',
  ]);
  await page.getByRole('menuitemradio', { name: 'Nimbus Cloud' }).click();
  await expect(page.locator('#cloud')).toHaveAccessibleName('Toolbar types: Nimbus');
  await expect(page.locator('#toolbar [data-kind]')).toHaveText(['Person', 'System', 'Nimbus Run', 'Nimbus DB', 'External']);

  // More types, with the chosen cloud first
  await editor.button('More types').click();
  await expect(page.locator('#types-list h3')).toHaveText(['Nimbus services', 'Cloud-agnostic', 'AWS services', 'Azure services', 'GCP services']);
  await page.locator('#types-list [data-kind="nimbusdb"]').click();
  expect(await editor.lines(/= nimbusdb "Nimbus DB"/)).toHaveLength(1);

  // the panel, in the same order
  await page.keyboard.press('Escape');
  await editor.select('A');
  const kind = page.locator('#box-kind');
  await expect(kind).toHaveValue('nimbusrun');
  expect(await kind.locator('optgroup').evaluateAll(g => g.map(x => x.label))).toEqual(['Nimbus', 'Cloud-agnostic', 'AWS', 'Azure', 'GCP']);
  await expect(page.locator('#box-technology')).toHaveAttribute('placeholder', /Nimbus Run/);

  // the autocomplete, with the description of the type it is like
  await editor.write('a = nimbus');
  await editor.code.press('End');
  await editor.code.press('Control+Space');
  const options = page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option');
  await expect(options.locator('b')).toHaveText(['nimbusrun', 'nimbusdb']);
  await expect(options.first()).toContainText('Nimbus Run: runs a container');
  await expect(options.first().locator('svg')).toBeVisible();

  // Change cloud only offers the clouds of its table
  await editor.write('a = service "A"\n');
  await editor.menu('Change the cloud of the drawing');
  await expect(page.locator('#change-cloud-menu [data-change-cloud]')).toHaveText(['Cloud-agnostic', 'AWS', 'Azure', 'GCP']);
  // and to Cloud-agnostic it leaves alone a box that the table does not know
  for (let i = 0; i < 2; i++) await page.keyboard.press('Escape');
  await editor.write('a = nimbusrun "A"\nb = sqs "B"\n');
  await editor.menu('Change the cloud of the drawing');
  await page.locator('#change-cloud-menu').getByRole('menuitem', { name: 'Cloud-agnostic' }).click();
  await expect(editor.code).toHaveValue('a = nimbusrun "A"\nb = queue "B"\n');
});

for (const [title, colors, button, border, star] of [
  ['its color is the one of its button and of the effect', " color: { light: '#7a3fb0', dark: '#c9a6f0' },", 'rgb(122, 63, 176)', 'rgb(122, 63, 176)', 'rgb(122, 63, 176)'],
  ['with no color, it is as neutral as Cloud-agnostic', '', 'rgb(27, 27, 31)', 'rgb(106, 106, 117)', 'rgb(106, 106, 117)'],
])
  test(`a new cloud in the toolbar: ${title}`, async ({ editor }) => {
    const { page } = editor;
    await editor.open('a = nimbusrun "A"\n', { url: toolWithNimbus(colors) });
    await page.locator('#cloud').click();
    await page.getByRole('menuitemradio', { name: 'Microsoft Azure' }).click();
    // what the effect does stands still
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...how) {
        const a = animate.apply(this, how);
        a.pause();
        return a;
      };
    });
    await page.locator('#cloud').click();
    await page.getByRole('menuitemradio', { name: 'Nimbus Cloud' }).click();
    await expect(page.locator('.star').first()).toHaveCSS('background-color', star);
    await page.locator('#cloud').evaluate(b => b.getAnimations().forEach(a => a.finish()));
    await expect(page.locator('#cloud')).toHaveCSS('color', button);
    await expect(page.locator('#cloud')).toHaveCSS('border-top-color', border);
  });
