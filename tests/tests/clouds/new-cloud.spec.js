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

function toolWithNimbus() {
  const folder = newFolder(),
    edit = (file, f) => fs.writeFileSync(path.join(folder, file), f(fs.readFileSync(path.join(folder, file), 'utf8')));
  for (const f of ['editor.html', 'colors.js', 'clouds.js', 'src'])
    fs.cpSync(path.join(TOOL, f), path.join(folder, f), { recursive: true });
  fs.writeFileSync(path.join(folder, 'src/clouds/nimbus.js'), NIMBUS);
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
  await expect(page.locator('#clouds [data-cloud]')).toHaveText([
    'Generic',
    'Google Cloud (GCP)',
    'Nimbus Cloud',
    'Amazon Web Services (AWS)',
    'Microsoft Azure',
  ]);
  await page.getByRole('menuitemradio', { name: 'Nimbus Cloud' }).click();
  await expect(page.locator('#cloud')).toHaveAccessibleName('Cloud: Nimbus');
  await expect(page.locator('#toolbar [data-kind]')).toHaveText(['Person', 'System', 'Nimbus Run', 'Nimbus DB', 'External']);

  // More types, with the chosen cloud first
  await editor.button('More types').click();
  await expect(page.locator('#types-list h3')).toHaveText(['Nimbus services', 'Generic', 'GCP services', 'AWS services', 'Azure services']);
  await page.locator('#types-list [data-kind="nimbusdb"]').click();
  expect(await editor.lines(/= nimbusdb "Nimbus DB"/)).toHaveLength(1);

  // the panel
  await page.keyboard.press('Escape');
  await editor.select('A');
  const kind = page.locator('#box-kind');
  await expect(kind).toHaveValue('nimbusrun');
  expect(await kind.locator('optgroup').evaluateAll(g => g.map(x => x.label))).toEqual(['Generic', 'GCP', 'Nimbus', 'AWS', 'Azure']);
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
  await editor.menu('Change cloud');
  await expect(page.locator('#change-cloud-menu [data-change-cloud]')).toHaveText(['GCP', 'AWS', 'Azure']);
});
