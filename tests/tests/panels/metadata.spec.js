// The free properties of a box: its metadata block, written in the panel and kept by every change of the drawing
import { test, expect } from '../../helpers.js';

const BASE = `title "Test"

shop = system "Shop" {
  api = service "API"  // way in
  db = database "Database"

  api -> db "Reads the" "SQL"
}
`;

const METADATA = `title "Test"

shop = system "Shop" {
  api = service "API" {
    metadata {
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
    at = all.indexOf('metadata {');
  return at < 0 ? null : all.slice(at + 1, all.indexOf('}', at));
};
const field = (editor, name) => editor.panel.getByRole('textbox', { name, exact: true });
const press = (editor, name) => editor.panel.getByRole('button', { name, exact: true }).click();

test('the compact panel edits metadata and restores focus with the keyboard', async ({ editor }) => {
  await open(editor, METADATA);
  const row = name => editor.panel.getByRole('button', { name, exact: true });
  const squad = row('squad: Payments');
  await expect(squad).toHaveAttribute('aria-expanded', 'false');
  await squad.focus();
  await editor.page.keyboard.press('Enter');
  await expect(squad).toHaveAttribute('aria-expanded', 'true');
  await expect(field(editor, 'Value 1 of squad')).toBeFocused();
  await field(editor, 'Value 1 of squad').fill('Core');
  await press(editor, 'Add value');
  await field(editor, 'Value 2 of squad').fill('Other');
  expect(await block(editor)).toEqual(['squad: "Core", "Other"', 'tags: "pci", "critical"']);
  await press(editor, 'Remove value Other from squad');
  await field(editor, 'Key').fill('team');
  await field(editor, 'Key').press('Tab');
  expect(await block(editor)).toEqual(['team: "Core"', 'tags: "pci", "critical"']);
  await field(editor, 'Value 1 of team').press('Escape');
  await expect(row('team: Core')).toBeFocused();
  await expect(row('team: Core')).toHaveAttribute('aria-expanded', 'false');
  await editor.page.keyboard.press('Escape');
  await expect(editor.panel).toBeHidden();
});

test('add and delete a key, rejecting invalid names without changing the text', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'Add');
  await expect(field(editor, 'Key')).toBeFocused();
  await field(editor, 'Key').fill('bad name');
  await field(editor, 'Key').press('Tab');
  await expect(editor.toast).toContainText('cannot be a key');
  expect(await editor.text()).toBe(METADATA);
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await field(editor, 'Value 1 of owner').fill('Ana');
  expect(await block(editor)).toContain('owner: "Ana"');
  await press(editor, 'Delete key');
  expect(await block(editor)).not.toContain('owner: "Ana"');
});

test('Delete key has the bin of the recent drawings, in an open key and in one just named', async ({ editor }) => {
  const shapes = place => place.locator('svg[aria-hidden="true"] > *').evaluateAll(l => l.map(e => e.getAttribute('d')));
  await editor.open('title "Other"\n');
  await editor.menu('New');
  await open(editor, METADATA);
  await editor.menu('Open recent');
  const bin = await shapes(editor.page.getByRole('menuitem', { name: 'Delete Other' })),
    button = editor.panel.getByRole('button', { name: 'Delete key', exact: true });
  for (let i = 0; i < 2; i++) await editor.page.keyboard.press('Escape');
  expect(bin).toHaveLength(1);
  await press(editor, 'squad: Payments');
  await expect(button).toHaveText('Delete key');
  expect(await shapes(button)).toEqual(bin);
  // the color of the text, as every icon
  const [stroke, color] = await button.evaluate(b => [getComputedStyle(b.querySelector('svg')).stroke, getComputedStyle(b).color]);
  expect(stroke).toBe(color);
  await press(editor, 'Add');
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await expect(button).toHaveText('Delete key');
  expect(await shapes(button)).toEqual(bin);
});

test('six rows open one at a time and expose full values', async ({ editor }) => {
  const text = METADATA.replace('      tags:', '      a: "one"\n      b: "two"\n      c: "three"\n      d: "four"\n      tags:');
  await open(editor, text);
  const rows = editor.panel.locator('.metadata-summary');
  await expect(rows).toHaveCount(6);
  await rows.nth(0).click();
  await expect(rows.nth(0)).toHaveAttribute('aria-expanded', 'true');
  await rows.nth(4).click();
  await expect(rows.nth(0)).toHaveAttribute('aria-expanded', 'false');
  await expect(rows.nth(4)).toHaveAttribute('aria-expanded', 'true');
  await expect(rows.nth(5)).toHaveAccessibleName('tags: pci, critical');
});

test('metadata change nothing on the screen, and a box with only metadata has nothing inside', async ({ editor }) => {
  // data-line, the only trace of the lines of the text, is not drawn
  const drawn = () => editor.drawing.evaluate(d => d.innerHTML.replace(/ data-line="\d+"/g, ''));
  await editor.open(BASE);
  await editor.enter('Shop');
  const before = await drawn();
  await editor.write(METADATA);
  await expect(editor.status).not.toHaveClass('error');
  expect(await drawn()).toBe(before);
  await expect(editor.box('API')).not.toContainText('Open');
});

test('metadata stay with the box through a change of type, a first and a last child, copy, paste and delete', async ({ editor }) => {
  const kept = ['squad: "Payments"', 'tags: "pci", "critical"'];
  await open(editor, METADATA);
  await editor.panel.getByLabel('Type').selectOption('cloudrun');
  expect(await block(editor)).toEqual(kept);
  await editor.panel.getByRole('button', { name: 'Details' }).click();
  await editor.generic();
  await editor.button('Service').click();
  await editor.page.keyboard.press('Enter');
  expect(await editor.lines(/^service = /)).toHaveLength(1);
  expect(await block(editor)).toEqual(kept);
  expect((await editor.text()).indexOf('metadata {')).toBeLessThan((await editor.text()).indexOf('service = '));
  await editor.select('Service');
  await editor.page.keyboard.press('Delete');
  expect(await block(editor)).toEqual(kept);
  await expect(editor.status).not.toHaveClass('error');

  await editor.write(METADATA);
  await editor.page.locator('#levels .level-step').first().click();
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

test('auto-arrange finds the direction line after a box with metadata', async ({ editor }) => {
  await editor.open(METADATA.replace('\n}\n', '\n  direction vertical\n}\n'));
  await editor.enter('Shop');
  await editor.autoArrange();
  expect(await editor.lines(/^direction/)).toEqual([]);
  expect(await block(editor)).toHaveLength(2);
});

test('a key called direction is no direction line, for the button and for Auto-arrange', async ({ editor }) => {
  // on the box of the level itself, where its direction line would be
  const text = METADATA.replace('"Shop" {', '"Shop" {\n  metadata {\n    direction : "north"\n  }');
  await editor.open(text);
  await editor.enter('Shop');
  await editor.page.locator('#direction').click();
  expect(await editor.lines(/^direction/)).toEqual([expect.stringMatching(/^direction (horizontal|vertical)$/), 'direction : "north"']);
  await expect(editor.status).not.toHaveClass('error');
  await editor.autoArrange();
  expect(await editor.lines(/^direction/)).toEqual(['direction : "north"']);
});


test('Escape and Ctrl+Z leave a partly typed key without errors', async ({ editor }) => {
  const errors = [];
  editor.page.on('pageerror', e => errors.push(e.message));
  await open(editor, METADATA);
  await press(editor, 'squad: Payments');
  await field(editor, 'Key').fill('tea');
  await field(editor, 'Key').press('Escape');
  expect(await editor.text()).toBe(METADATA);
  await expect(editor.panel.getByRole('button', { name: 'squad: Payments' })).toBeFocused();
  await editor.page.waitForTimeout(900);
  await press(editor, 'squad: Payments');
  await field(editor, 'Value 1 of squad').fill('Core');
  await field(editor, 'Key').fill('tea');
  await field(editor, 'Key').press('Control+z');
  expect(await editor.text()).toBe(METADATA);
  expect(errors).toEqual([]);
});

test('a key leaves for its own box when another box is chosen', async ({ editor }) => {
  await open(editor, METADATA);
  await editor.hideCode();
  await press(editor, 'squad: Payments');
  await field(editor, 'Key').fill('team');
  await editor.box('Database').click(await editor.point('Database'));
  await expect(field(editor, 'Title')).toHaveValue('Database');
  expect((await block(editor))[0]).toBe('team: "Payments"');
});

test('a partly typed key stays during panel redraw', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'squad: Payments');
  await field(editor, 'Key').fill('team');
  await editor.page.evaluate(() => Arc23.editor.renderPanel());
  await expect(field(editor, 'Key')).toHaveValue('team');
});

test('a key is renamed in a new box that took its name from the title', async ({ editor }) => {
  await editor.open('');
  await editor.generic();
  await editor.button('Service').click();
  await press(editor, 'Add');
  await field(editor, 'Key').fill('squad');
  await field(editor, 'Key').press('Tab');
  await field(editor, 'Title').fill('Shipping');
  await field(editor, 'Title').press('Tab');
  await field(editor, 'Key').fill('team');
  await field(editor, 'Key').press('Tab');
  expect(await editor.lines(/^(shipping|team)/)).toEqual(['shipping = service "Shipping" {', 'team: ""']);
});

test('an empty section starts with just its title and add, and an unnamed draft vanishes', async ({ editor }) => {
  await open(editor, BASE);
  const metadata = editor.panel.locator('fieldset.metadata');
  await expect(metadata.locator('legend')).toHaveText('Metadata');
  await expect(metadata.getByRole('button')).toHaveCount(1);
  await press(editor, 'Add');
  await expect(field(editor, 'Key')).toBeFocused();
  await field(editor, 'Key').press('Escape');
  await expect(metadata.getByRole('button')).toHaveCount(1);
  expect(await block(editor)).toBeNull();
});

test('adding and deleting a key are separate undo steps', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await field(editor, 'Value 1 of owner').fill('Ana');
  await press(editor, 'Delete key');
  expect(await block(editor)).toBeNull();
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toEqual(['owner: "Ana"']);
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toEqual(['owner: ""']);
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toBeNull();
});

test('duplicate and malformed keys are rejected without changing metadata', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'tags: pci, critical');
  await field(editor, 'Key').fill('squad');
  await field(editor, 'Key').press('Tab');
  await expect(editor.toast).toContainText('already on line');
  await expect(field(editor, 'Key')).toHaveValue('tags');
  expect(await editor.text()).toBe(METADATA);
  await field(editor, 'Key').fill('a: "b" //');
  await field(editor, 'Key').press('Tab');
  await expect(editor.toast).toContainText('cannot be a key');
  await expect(field(editor, 'Key')).toHaveValue('tags');
  expect(await editor.text()).toBe(METADATA);
});

test('Enter activates add value, remove value and delete key buttons', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'squad: Payments');
  await editor.panel.getByRole('button', { name: 'Add value', exact: true }).press('Enter');
  await expect(field(editor, 'Value 2 of squad')).toBeFocused();
  await field(editor, 'Value 2 of squad').fill('Core');
  await editor.panel.getByRole('button', { name: 'Remove value Core from squad', exact: true }).press('Enter');
  expect(await block(editor)).toEqual(['squad: "Payments"', 'tags: "pci", "critical"']);
  await editor.panel.getByRole('button', { name: 'Delete key', exact: true }).press('Enter');
  expect(await block(editor)).toEqual(['tags: "pci", "critical"']);
});

test('a multiple-value draft survives redraw and invalid Enter, and keeps distinct indices after naming', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  const group = editor.panel.locator('.metadata-edit');
  await group.locator('.metadata-value').nth(0).fill('first');
  await group.getByRole('button', { name: 'Add value' }).press('Enter');
  await group.locator('.metadata-value').nth(1).fill('second');
  await group.getByRole('button', { name: 'Add value' }).press('Enter');
  await expect(group.locator('.metadata-value').nth(2)).toBeFocused();
  await group.locator('.metadata-value').nth(2).fill('third');
  await expect(group.locator('.metadata-value')).toHaveCount(3);
  await expect(group.locator('.metadata-value').nth(0)).toHaveValue('first');
  await expect(group.locator('.metadata-value').nth(1)).toHaveValue('second');
  await editor.page.evaluate(() => Arc23.editor.renderPanel());
  await expect(group.locator('.metadata-value')).toHaveCount(3);
  for (const [i, value] of ['first', 'second', 'third'].entries()) {
    await expect(group.locator('.metadata-value').nth(i)).toHaveValue(value);
    await expect(group.locator('.metadata-value').nth(i)).toHaveAttribute('data-i', String(i));
  }
  await field(editor, 'Key').fill('bad name');
  await field(editor, 'Key').press('Enter');
  await expect(editor.toast).toContainText('cannot be a key');
  await expect(field(editor, 'Key')).toBeFocused();
  await expect(field(editor, 'Key')).toHaveValue('bad name');
  await expect(group.locator('.metadata-value').nth(2)).toHaveValue('third');
  await field(editor, 'Key').fill('languages');
  await field(editor, 'Key').press('Tab');
  await expect(field(editor, 'Value 2 of languages')).toHaveValue('second');
  await expect(group.getByRole('button', { name: 'Remove value second from languages' })).toHaveCount(1);
  await field(editor, 'Value 2 of languages').fill('changed');
  expect(await block(editor)).toEqual(['languages: "first", "changed", "third"']);
});

test('Enter in a draft value rejects an invalid key without losing either field', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  const key = field(editor, 'Key'), value = editor.panel.locator('.metadata-value');
  await key.fill('bad name');
  await key.press('Tab');
  await expect(editor.toast).toContainText('cannot be a key');
  await value.fill('important draft');
  await value.press('Enter');
  await expect(editor.toast).toContainText('cannot be a key');
  await expect(value).toBeFocused();
  await expect(key).toHaveValue('bad name');
  await expect(value).toHaveValue('important draft');
  expect(await block(editor)).toBeNull();
  await key.fill('owner');
  await value.press('Enter');
  expect(await block(editor)).toEqual(['owner: "important draft"']);
  await expect(editor.panel.getByRole('button', { name: 'owner: important draft' })).toBeFocused();
});

test('Enter removes a draft value and reindexes the remaining fields', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  const group = editor.panel.locator('.metadata-edit');
  await group.locator('.metadata-value').nth(0).fill('first');
  await group.getByRole('button', { name: 'Add value' }).press('Enter');
  await group.locator('.metadata-value').nth(1).fill('second');
  await group.getByRole('button', { name: 'Add value' }).press('Enter');
  await group.locator('.metadata-value').nth(2).fill('third');
  await group.getByRole('button', { name: 'Remove value second from' }).press('Enter');
  await expect(group.locator('.metadata-value')).toHaveCount(2);
  await expect(group.locator('.metadata-value').nth(1)).toHaveValue('third');
  await expect(group.locator('.metadata-value').nth(1)).toHaveAttribute('data-i', '1');
  await field(editor, 'Key').fill('tags');
  await field(editor, 'Key').press('Tab');
  await field(editor, 'Value 2 of tags').fill('changed');
  expect(await block(editor)).toEqual(['tags: "first", "changed"']);
});

test('tabbing out of an unnamed draft preserves the destination focus', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  const draft = editor.panel.locator('.metadata-edit[data-new]');
  await draft.getByRole('button', { name: 'Add value' }).focus();
  await editor.page.keyboard.press('Tab');
  const add = editor.panel.getByRole('button', { name: 'Add', exact: true });
  await expect(draft).toHaveCount(0);
  await expect(add).toBeFocused();
  expect(await block(editor)).toBeNull();
});

test('an open row updates its visual and accessible summary while editing', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'tags: pci, critical');
  const row = editor.panel.locator('.metadata-row').nth(1);
  const summary = row.locator('.metadata-summary');
  await field(editor, 'Value 1 of tags').fill('confidential');
  await expect(field(editor, 'Value 1 of tags')).toBeFocused();
  await expect(summary).toHaveAccessibleName('tags: confidential, critical');
  await expect(summary.locator('span').nth(1)).toHaveText('confidential, critical');
  const scroll = await editor.panel.evaluate(p => p.scrollTop);
  await field(editor, 'Key').fill('labels');
  await field(editor, 'Key').press('Tab');
  await expect(field(editor, 'Value 1 of labels')).toBeFocused();
  await expect(summary).toHaveAccessibleName('labels: confidential, critical');
  await expect(summary.locator('span').nth(0)).toHaveText('labels');
  expect(await editor.panel.evaluate(p => p.scrollTop)).toBe(scroll);
  await field(editor, 'Value 1 of labels').press('Escape');
  await expect(editor.panel.getByRole('button', { name: 'labels: confidential, critical' })).toBeFocused();
});

test('a newly named draft immediately has an expanded accessible summary', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  await editor.panel.locator('.metadata-value').fill('Ana');
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await expect(field(editor, 'Value 1 of owner')).toBeFocused();
  await expect(field(editor, 'Value 1 of owner')).toHaveValue('Ana');
  await expect(editor.panel.getByRole('button', { name: 'owner: Ana', exact: true })).toHaveAttribute('aria-expanded', 'true');
});

test('redraw and language change preserve a partial key, focus, selection and scroll', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'squad: Payments');
  const key = field(editor, 'Key');
  await key.fill('teamDraft');
  await key.evaluate(e => e.setSelectionRange(2, 5, 'backward'));
  const top = await editor.panel.evaluate(e => e.scrollTop);
  await editor.page.evaluate(() => Arc23.editor.renderPanel());
  await expect(key).toBeFocused();
  await expect(key).toHaveValue('teamDraft');
  expect(await key.evaluate(e => [e.selectionStart, e.selectionEnd, e.selectionDirection])).toEqual([2, 5, 'backward']);
  expect(await editor.panel.evaluate(e => e.scrollTop)).toBe(top);
  expect(await editor.text()).toBe(METADATA);
  await editor.page.evaluate(() => Arc23.editor.setLanguage('pt'));
  const translated = editor.page.locator('#panel').getByRole('textbox', { name: 'Chave', exact: true });
  await expect(translated).toBeFocused();
  await expect(translated).toHaveValue('teamDraft');
  expect(await translated.evaluate(e => [e.selectionStart, e.selectionEnd, e.selectionDirection])).toEqual([2, 5, 'backward']);
  expect(await editor.page.locator('#panel').evaluate(e => e.scrollTop)).toBe(top);
});

test('redraw uses changed model values rather than stale persisted inputs', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'tags: pci, critical');
  const value = field(editor, 'Value 1 of tags');
  await value.focus();
  await value.evaluate(e => e.setSelectionRange(1, 2));
  await editor.page.evaluate(() => {
    const ed = Arc23.editor;
    ed.writeLines(ed.source.value.replace('tags: "pci", "critical"', 'tags: "external", "critical"').split('\n'), true);
    ed.renderPanel();
  });
  await expect(value).toBeFocused();
  await expect(value).toHaveValue('external');
  expect(await value.evaluate(e => [e.selectionStart, e.selectionEnd])).toEqual([1, 2]);
  await expect(editor.panel.getByRole('button', { name: 'tags: external, critical' })).toHaveAttribute('aria-expanded', 'true');
  await field(editor, 'Value 2 of tags').fill('updated');
  expect(await block(editor)).toContain('tags: "external", "updated"');
});

test('redraw does not revive a key removed externally or steal outside focus', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'squad: Payments');
  await field(editor, 'Key').fill('partial');
  await editor.page.evaluate(() => {
    const ed = Arc23.editor;
    ed.writeLines(ed.source.value.replace('      squad: "Payments"\n', '').split('\n'), true);
    document.querySelector('#menu-button').focus();
    ed.renderPanel();
  });
  await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);
  await expect(editor.page.locator('#menu-button')).toBeFocused();
  await expect(editor.panel.getByRole('button', { name: 'tags: pci, critical' })).toBeVisible();
  expect(await block(editor)).toEqual(['tags: "pci", "critical"']);
});

test('unnamed draft survives internal redraw but disappears on leaving', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  const value = editor.panel.locator('.metadata-value');
  await value.fill('draft');
  await value.evaluate(e => e.setSelectionRange(1, 3));
  await editor.page.evaluate(() => Arc23.editor.renderPanel());
  await expect(value).toBeFocused();
  await expect(value).toHaveValue('draft');
  expect(await value.evaluate(e => [e.selectionStart, e.selectionEnd])).toEqual([1, 3]);
  await editor.panel.locator('.metadata-edit [data-action="metadata-value-add"]').focus();
  await editor.page.keyboard.press('Tab');
  await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);
  await expect(editor.panel.getByRole('button', { name: 'Add', exact: true })).toBeFocused();
});

test('redraw preserves partial typed value without replacing externally changed data', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'squad: Payments');
  const value = field(editor, 'Value 1 of squad');
  await value.fill('Core  ');
  await value.evaluate(e => e.setSelectionRange(5, 6));
  await editor.page.evaluate(() => Arc23.editor.renderPanel());
  await expect(value).toBeFocused();
  await expect(value).toHaveValue('Core  ');
  expect(await value.evaluate(e => [e.selectionStart, e.selectionEnd])).toEqual([5, 6]);
  expect(await block(editor)).toContain('squad: "Core"');
});

test('redraw does not revive an unnamed draft after focus has left', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  await editor.panel.locator('.metadata-value').fill('draft');
  await editor.page.evaluate(() => {
    document.querySelector('#panel .metadata-add').focus();
    Arc23.editor.renderPanel();
  });
  await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);
  await expect(editor.panel.getByRole('button', { name: 'Add', exact: true })).toBeFocused();
});
