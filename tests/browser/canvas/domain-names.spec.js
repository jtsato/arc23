// Creating, naming, renaming and deleting a domain on the screen, each with one undo
import { test, expect, model } from '../../helpers.js';

const BANK = model('domains'),
  // the same drawing, with no domain
  PLAIN = BANK.replace(/^domain .*\n?/gm, '');

const B = { tag: '@browsers' };
const title = editor => editor.panel.locator('#box-title');
const option = (editor, name = 'Create domain') => editor.page.locator('#context').getByRole('menuitem', { name });
const start = async (editor, text = PLAIN, options) => {
  await editor.open(text, options);
  await editor.hideCode();
};
const choose = async (editor, ...titles) => {
  await editor.useSelect();
  for (const [i, name] of titles.entries()) await editor.box(name).click({ ...(await editor.point(name)), modifiers: i ? ['Shift'] : [] });
};
// opens the menu on the last box of the selection, and creates the domain
const create = async (editor, ...titles) => {
  await choose(editor, ...titles);
  await editor.box(titles.at(-1)).click({ ...(await editor.point(titles.at(-1))), button: 'right' });
  await option(editor).click();
  await expect(title(editor)).toBeFocused();
};
const domains = editor =>
  editor.page.evaluate(() => Arc23.parse(document.querySelector('#source').value).domains.map(d => `${d.id} ${d.title}: ${d.ids.join()}`));
const undoTo = async (editor, text) => {
  await editor.undo();
  await editor.waitDrawing();
  expect(await editor.text()).toBe(text);
};

test('selected systems make a domain, with its name ready to write over, and create, name, rename and delete are one undo each', B, async ({ editor }) => {
  await start(editor);
  await create(editor, 'Core Bank', 'Cards', 'Ledger');
  await expect(title(editor)).toHaveValue('New domain');
  const made = await editor.text();
  expect(await domains(editor)).toEqual(['newDomain New domain: bank,cards,ledger']);
  await editor.page.keyboard.type('Payments');
  await editor.page.keyboard.press('Enter');
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual(['payments Payments: bank,cards,ledger']);
  const named = await editor.text();
  // right after the other one
  await editor.select('Payments');
  await title(editor).fill('Money');
  await title(editor).press('Enter');
  const renamed = await editor.text();
  // only the title: the name in the code is of when it was born
  expect(await domains(editor)).toEqual(['payments Money: bank,cards,ledger']);
  await editor.box('Money').press('Control+Enter');
  await editor.box('Money').press('Delete');
  await expect(editor.toast).toHaveText(/^Domain deleted\. Its systems stay in the drawing\./);
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual([]);
  for (const name of ['Core Bank', 'Cards', 'Ledger']) await expect(editor.box(name)).toBeVisible();
  const content = t => t.split('\n').filter(l => l.trim());
  expect(content(await editor.text())).toEqual(content(PLAIN));
  for (const text of [renamed, named, made, PLAIN]) await undoTo(editor, text);
  for (const text of [made, named, renamed]) {
    await editor.button('Redo').click();
    await editor.waitDrawing();
    expect(await editor.text()).toBe(text);
  }
});

for (const kind of ['system', 'domain'])
  test(`the name of a new ${kind} is one undo, with its name in the code, also when the person takes long to leave the field`, async ({ editor }) => {
    await start(editor);
    if (kind === 'domain') await create(editor, 'Core Bank');
    else {
      await editor.button('System').click();
      // a name typed at once goes in the step of the new box
      await editor.page.waitForTimeout(1000);
    }
    const made = await editor.text();
    await title(editor).fill('Front Desk');
    // more than the time that joins what is typed
    await editor.page.waitForTimeout(1000);
    await title(editor).press('Enter');
    const named = await editor.text();
    expect(named).toMatch(new RegExp(`^frontDesk = ${kind} "Front Desk"`, 'm'));
    // and the next name comes at once, in its own step
    await editor.select('Front Desk');
    await title(editor).fill('Desk');
    await title(editor).press('Enter');
    expect(await editor.text()).toContain('"Desk"');
    await undoTo(editor, named);
    await undoTo(editor, made);
  });

test('the ones that are not systems stay out and are named, and a domain that gets empty goes away', async ({ editor }) => {
  await start(editor, BANK);
  await create(editor, 'Mobile App', 'Client', 'Card Issuer');
  await expect(editor.toast).toContainText('“Client” and “Card Issuer” stayed out: a domain has only systems.');
  expect((await domains(editor)).at(-1)).toBe('newDomain New domain: app');
  await undoTo(editor, BANK);
  await editor.write(PLAIN + 'domain "Front": app\n');
  await editor.hideCode();
  await editor.page.evaluate(() => Arc23.editor.createDomain(['app', 'mail'], false));
  await expect(editor.toast).toContainText('“Mobile App” left the domain “Front”.');
  await expect(editor.toast).toContainText('The domain “Front” had no other system, and is gone.');
  expect(await domains(editor)).toEqual(['newDomain New domain: app,mail']);
});

test('only with the keyboard: create, name, open, go up, rename and delete', B, async ({ editor }) => {
  await start(editor);
  const { keyboard } = editor.page;
  await editor.box('Stock').focus();
  await keyboard.press('Shift+F10');
  await option(editor).press('Enter');
  await expect(title(editor)).toBeFocused();
  await keyboard.type('Logistics');
  await keyboard.press('Enter');
  await expect(editor.box('Logistics')).toBeFocused();
  await editor.box('Shipping').focus();
  await keyboard.press('Shift+F10');
  await option(editor, 'Move to…').press('Enter');
  await keyboard.type('Logis');
  await keyboard.press('Enter');
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual(['logistics Logistics: stock,ship']);
  await editor.box('Logistics').focus();
  await keyboard.press('Shift+F10');
  await option(editor, 'Open').press('Enter');
  await expect.poll(() => editor.level()).toBe('Overview > Logistics');
  await editor.box('Stock').focus();
  await keyboard.press('Escape');
  await expect.poll(() => editor.level()).toBe('Overview');
  await editor.box('Logistics').focus();
  await keyboard.press('Shift+F10');
  await option(editor, 'Properties').press('Enter');
  await title(editor).fill('Delivery');
  await title(editor).press('Enter');
  await editor.box('Delivery').press('Shift+F10');
  await option(editor, 'Delete').press('Enter');
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual([]);
  await expect(editor.box('Shipping')).toBeVisible();
});

test('renaming an old domain writes it in the form of now, with its comment, and leaves the other one as it was', async ({ editor }) => {
  await start(editor, BANK);
  await editor.select('Payments');
  await title(editor).fill('Money');
  await editor.panel.locator('#box-description').fill('Who moves it');
  await title(editor).press('Enter');
  const text = await editor.text();
  expect(text).toContain('payments = domain "Money" "Who moves it" {  // who moves the money\n  systems: bank, cards, ledger\n}');
  expect(text).toContain('domain "Logistics": stock, ship');
  await expect(editor.box('Money')).toBeVisible();
});

test('a new domain has the name of the language of the screen, and its option is off inside a system, with an error and with no system', async ({ editor }) => {
  await start(editor);
  await editor.box('Client').click({ ...(await editor.point('Client')), button: 'right' });
  await expect(option(editor)).toBeDisabled();
  await editor.page.keyboard.press('Escape');
  await editor.enter('Core Bank');
  await editor.box('Accounts API').click({ ...(await editor.point('Accounts API')), button: 'right' });
  await expect(option(editor)).toBeDisabled();
  await editor.page.keyboard.press('Escape');
  await editor.page.evaluate(() => {
    Arc23.editor.goTo('');
    document.querySelector('[data-language=pt]').click();
    Arc23.editor.createDomain(['mail'], false);
  });
  await editor.waitDrawing();
  expect(await domains(editor)).toEqual(['novoDominio Novo domínio: mail']);
});
