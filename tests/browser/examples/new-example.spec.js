// An example that does not exist here, added to a copy of the tool as CONTRIBUTING.md says: its .arc, its line in the list
// and node manual.js. The Menu has it, and it opens as it is in its file.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { test, expect, newFolder, EXAMPLES, TOOL } from '../../helpers.js';

const CLINIC = 'title "Clinic `one` ${two} \\\\n"\n\nnurse = person "Nurse"\nward = system "Ward" "Beds"\nnurse -> ward "Looks after the"\n',
  LINE = `    {
      id: 'clinic',
      icon: 'grid',
      name: { en: 'Small clinic', pt: 'Clínica pequena' },
      opened: { en: 'Small clinic example opened.', pt: 'Exemplo de clínica pequena aberto.' },
    },
`;

function toolWithClinic() {
  const root = newFolder(),
    folder = path.join(root, 'arc23'),
    list = path.join(folder, 'src/examples/examples.js');
  for (const f of ['editor.html', 'colors.js', 'clouds.js', 'manual.js', 'LANGUAGE.md', 'LANGUAGE-AI.md', 'src'])
    fs.cpSync(path.join(TOOL, f), path.join(folder, f), { recursive: true });
  fs.cpSync(EXAMPLES, path.join(root, 'examples'), { recursive: true });
  fs.writeFileSync(path.join(root, 'examples/clinic.arc'), CLINIC);
  fs.writeFileSync(list, fs.readFileSync(list, 'utf8').replace(/^  \];\r?\n/m, end => LINE + end));
  const { status, stderr } = spawnSync(process.execPath, ['manual.js'], { cwd: folder, encoding: 'utf8' });
  expect(status, stderr).toBe(0);
  return pathToFileURL(path.join(folder, 'editor.html')).href;
}

test('a new example is in the Menu, by its name in each language, and opens as its file', async ({ editor }) => {
  const { page } = editor;
  await page.goto(toolWithClinic());
  // the drawing of the first visit is still the one of New
  await expect(page.locator('#title')).toHaveText('My system');
  await editor.menu('Examples');
  await expect(page.locator('#examples [data-example]')).toHaveText(['E-commerce', 'Digital bank', 'Always-on agent', 'Internet Banking', 'Small clinic']);
  await expect(page.locator('#examples [data-example] svg')).toHaveCount(5);
  await page.getByRole('menuitem', { name: 'Small clinic', exact: true }).click();
  await expect(editor.toast).toContainText('Small clinic example opened.');
  await expect(editor.box('Ward')).toBeVisible();
  expect(await page.locator('#source').inputValue()).toBe(CLINIC);
  // nobody changed it, so it takes no place among the recent drawings when another one opens: there is none
  await editor.menu('Examples', 'E-commerce');
  await page.locator('#menu-button').click();
  await expect(page.locator('#menu-recent')).toBeDisabled();

  await page.locator('#menu-preferences').click();
  await page.getByRole('menuitemradio', { name: 'Português' }).click();
  await page.keyboard.press('Escape');
  await page.locator('#menu-examples').click();
  await expect(page.locator('#examples [data-example]')).toHaveText(['E-commerce', 'Banco digital', 'Agente sempre ativo', 'Internet Banking', 'Clínica pequena']);
});
