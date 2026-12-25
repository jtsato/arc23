// The free properties of a box: its props block, written in the panel and kept by every change of the drawing
import { test, expect } from '../helpers.js';

const BASE = `title "Test"

shop = system "Shop" {
  api = service "API"  // way in
  db = database "Database"

  api -> db "Reads the" "SQL"
}
`;

const PROPS = `title "Test"

shop = system "Shop" {
  api = service "API" {
    props {
      squad: "Payments"
      tags: "pci", "critical"
    }
  }
  db = database "Database"

  api -> db "Reads the" "SQL"
}
`;

const open = async (editor, text) => {
  await editor.open(text);
  await editor.enter('Shop');
  await editor.select('API');
};
const block = async editor => {
  const all = await editor.lines(),
    at = all.indexOf('props {');
  return at < 0 ? null : all.slice(at + 1, all.indexOf('}', at));
};
const field = (editor, name) => editor.panel.getByRole('textbox', { name, exact: true });
const press = (editor, name) => editor.panel.getByRole('button', { name, exact: true }).click();

test('the panel adds, edits and deletes properties, with lists value by value', async ({ editor }) => {
  await open(editor, BASE);
  await field(editor, 'New key').fill('squad');
  await field(editor, 'Value of the new key').fill('Pay "ments"');
  await press(editor, 'Add property');
  expect(await block(editor)).toEqual([`squad: "Pay 'ments'"`]);
  expect(await editor.lines(/^api = /)).toEqual(['api = service "API" { // way in']);
  await expect(field(editor, 'New key')).toBeFocused();

  await field(editor, 'Value of squad').fill('Payments');
  await press(editor, 'Add a value to squad');
  await expect(field(editor, 'Value 2 of squad')).toBeFocused();
  await editor.page.keyboard.type('Core, too');
  expect(await block(editor)).toEqual(['squad: "Payments", "Core, too"']);

  await field(editor, 'Key squad').fill('team');
  await field(editor, 'Key squad').or(field(editor, 'Key team')).press('Tab');
  expect(await block(editor)).toEqual(['team: "Payments", "Core, too"']);
  await expect(field(editor, 'Value 1 of team')).toBeVisible();

  await press(editor, 'Remove value 1 of team');
  expect(await block(editor)).toEqual(['team: "Core, too"']);
  await press(editor, 'Delete the key team');
  expect(await block(editor)).toBeNull();
  await expect(editor.status).not.toHaveClass('error');
});

test('a key that is wrong or already there is refused, and the text stays', async ({ editor }) => {
  await open(editor, PROPS);
  for (const [key, message] of [
    ['equipe técnica', 'cannot be a key'],
    ['a: "b" //', 'cannot be a key'],
    ['squad', 'already on line'],
  ]) {
    await field(editor, 'New key').fill(key);
    await field(editor, 'Value of the new key').press('Enter');
    await expect(editor.toast).toContainText(message);
    expect(await editor.text()).toBe(PROPS);
  }
  await field(editor, 'Key squad').fill('tags');
  await field(editor, 'Key squad').press('Tab');
  await expect(editor.toast).toContainText('already on line');
  await expect(field(editor, 'Key squad')).toHaveValue('squad');
  expect(await editor.text()).toBe(PROPS);
});

test('the properties work from the keyboard, and Ctrl+Z brings back each step', async ({ editor }) => {
  await open(editor, BASE);
  await field(editor, 'New key').focus();
  await editor.page.keyboard.type('owner');
  await editor.page.keyboard.press('Tab');
  await editor.page.keyboard.type('Ana');
  await editor.page.keyboard.press('Enter');
  expect(await block(editor)).toEqual(['owner: "Ana"']);
  await expect(field(editor, 'New key')).toBeFocused();
  await editor.panel.getByRole('button', { name: 'Delete the key owner' }).focus();
  await editor.page.keyboard.press('Space');
  expect(await block(editor)).toBeNull();
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toEqual(['owner: "Ana"']);
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toBeNull();
});

test('props change nothing on the screen, and a box with only props has nothing inside', async ({ editor }) => {
  // data-line, the only trace of the lines of the text, is not drawn
  const drawn = () => editor.drawing.evaluate(d => d.innerHTML.replace(/ data-line="\d+"/g, ''));
  await editor.open(BASE);
  await editor.enter('Shop');
  const before = await drawn();
  await editor.write(PROPS);
  await expect(editor.status).not.toHaveClass('error');
  expect(await drawn()).toBe(before);
  await expect(editor.box('API')).not.toContainText('Open');
});

test('props stay with the box through a change of type, a first and a last child, copy, paste and delete', async ({ editor }) => {
  const kept = ['squad: "Payments"', 'tags: "pci", "critical"'];
  await open(editor, PROPS);
  await editor.panel.getByLabel('Type').selectOption('cloudrun');
  expect(await block(editor)).toEqual(kept);
  await editor.panel.getByRole('button', { name: 'Details' }).click();
  await editor.generic();
  await editor.button('Service').click();
  await editor.page.keyboard.press('Enter');
  expect(await editor.lines(/^service = /)).toHaveLength(1);
  expect(await block(editor)).toEqual(kept);
  expect((await editor.text()).indexOf('props')).toBeLessThan((await editor.text()).indexOf('service = '));
  await editor.select('Service');
  await editor.page.keyboard.press('Delete');
  expect(await block(editor)).toEqual(kept);
  await expect(editor.status).not.toHaveClass('error');

  await editor.write(PROPS);
  await editor.page.getByRole('navigation', { name: 'Levels' }).getByRole('button', { name: 'Overview' }).click();
  await editor.enter('Shop');
  await editor.select('API');
  const clip = await editor.page.evaluate(() => {
    const data = new DataTransfer();
    document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    return data.getData('text/plain');
  });
  expect(clip).toContain('tags: "pci", "critical"');
  expect(await editor.lines(/^tags:/)).toHaveLength(2);
  await editor.page.keyboard.press('Delete');
  expect(await editor.lines(/^tags:/)).toHaveLength(1);
  await expect(editor.status).not.toHaveClass('error');
});

test('auto-arrange finds the direction line after a box with props', async ({ editor }) => {
  await editor.open(PROPS.replace('\n}\n', '\n  direction vertical\n}\n'));
  await editor.enter('Shop');
  await editor.autoArrange();
  expect(await editor.lines(/^direction/)).toEqual([]);
  expect(await block(editor)).toHaveLength(2);
});

test('a key called direction is no direction line, for the button and for Auto-arrange', async ({ editor }) => {
  // on the box of the level itself, where its direction line would be
  const text = PROPS.replace('"Shop" {', '"Shop" {\n  props {\n    direction : "north"\n  }');
  await editor.open(text);
  await editor.enter('Shop');
  await editor.page.locator('#direction').click();
  expect(await editor.lines(/^direction/)).toEqual([expect.stringMatching(/^direction (horizontal|vertical)$/), 'direction : "north"']);
  await expect(editor.status).not.toHaveClass('error');
  await editor.autoArrange();
  expect(await editor.lines(/^direction/)).toEqual(['direction : "north"']);
});

test('Escape and Ctrl+Z with a key half typed leave it as it was, without errors', async ({ editor }) => {
  const errors = [];
  editor.page.on('pageerror', e => errors.push(e.message));
  await open(editor, PROPS);
  await field(editor, 'Key squad').fill('tea');
  await field(editor, 'Key squad').press('Escape');
  await expect(editor.panel).toBeHidden();
  expect(await editor.text()).toBe(PROPS);
  // not the second click of a double click, which would open the box. And past the 900 ms in which the editor joins
  // two changes into one step of Undo: the value written below must not join the text that was opened
  await editor.page.waitForTimeout(900);
  await editor.select('API');
  await field(editor, 'Value of squad').fill('Core');
  await field(editor, 'Key squad').fill('tea');
  await field(editor, 'Key squad').press('Control+z');
  expect(await editor.text()).toBe(PROPS);
  expect(errors).toEqual([]);
});

test('a key leaves for the box of its field, even after another box was chosen', async ({ editor }) => {
  await open(editor, PROPS);
  // with the code folded, the panel covers no box
  await editor.hideCode();
  await field(editor, 'Key squad').fill('team');
  await editor.box('Database').click(await editor.point('Database'));
  await expect(field(editor, 'Title')).toHaveValue('Database');
  expect((await block(editor))[0]).toBe('team: "Payments"');
  await expect(editor.status).not.toHaveClass('error');
});

test('a new key that was typed and not added stays while the other properties change', async ({ editor }) => {
  await open(editor, PROPS);
  await field(editor, 'New key').fill('owner');
  await field(editor, 'Value of the new key').fill('Ana');
  await press(editor, 'Add a value to squad');
  await press(editor, 'Delete the key tags');
  await editor.panel.getByLabel('Type').selectOption('web');
  await expect(field(editor, 'New key')).toHaveValue('owner');
  await expect(field(editor, 'Value of the new key')).toHaveValue('Ana');
  await press(editor, 'Add property');
  await expect(field(editor, 'New key')).toHaveValue('');
});

test('a key is renamed in a new box that took its name from the title', async ({ editor }) => {
  await editor.open('');
  await editor.generic();
  await editor.button('Service').click();
  await field(editor, 'New key').fill('squad');
  await press(editor, 'Add property');
  await field(editor, 'Title').fill('Shipping');
  await field(editor, 'Title').press('Tab');
  await field(editor, 'Key squad').fill('team');
  await field(editor, 'Key squad').press('Tab');
  expect(await editor.lines(/^(shipping|team)/)).toEqual(['shipping = service "Shipping" {', 'team: ""']);
});
