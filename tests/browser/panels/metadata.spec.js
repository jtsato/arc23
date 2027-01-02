// The free properties of a box: its metadata block, written in the panel and kept by every change of the drawing
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TOOL } from '../../helpers.js';

const url = pathToFileURL(path.join(TOOL, 'editor.html')).href;
// how much a text stands out from what is behind it
const contrast = e => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
    behind = [];
  for (let x = e; x; x = x.parentElement) behind.unshift(getComputedStyle(x).backgroundColor);
  const light = () => {
    const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  };
  for (const color of behind) { c.fillStyle = color; c.fillRect(0, 0, 1, 1); }
  const back = light();
  c.fillStyle = getComputedStyle(e).color;
  c.fillRect(0, 0, 1, 1);
  const front = light();
  return Math.max(back, front) / Math.min(back, front);
};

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
// what is said beside the key
const note = editor => editor.panel.locator('.metadata-edit .metadata-note');
const press = (editor, name) => editor.panel.getByRole('button', { name, exact: true }).click();

for (const theme of ['light', 'dark'])
  test(`the metadata key uses the value font while editing and keeps its column in the ${theme} theme`, async ({ editor }) => {
    const { page } = editor,
      key = field(editor, 'Key'),
      value = field(editor, 'Value 1 of squad'),
      summary = editor.panel.locator('.metadata-summary[data-key="squad"] span').first(),
      font = item => item.evaluate(e => getComputedStyle(e).font),
      column = () => summary.evaluate(e => [getComputedStyle(e).font, e.offsetLeft, e.offsetWidth]);
    await open(editor, METADATA);
    if (theme === 'dark') await page.locator('#theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    for (const cloud of await page.locator('[data-cloud]').evaluateAll(all => all.map(b => b.dataset.cloud))) {
      await page.locator('#cloud').click();
      await page.locator(`[data-cloud="${cloud}"]`).click();
      const before = await column();
      await press(editor, 'squad: Payments');
      await key.focus();
      expect(await font(key)).toBe(await font(value));
      expect(await key.evaluate(e => +getComputedStyle(e).fontWeight)).toBeLessThan(600);
      expect(await column()).toEqual(before);
      // the pencil closes the row
      await press(editor, 'Edit squad');
      await expect(key).toBeHidden();
      expect(await column()).toEqual(before);
    }
    expect(await editor.text()).toBe(METADATA);
  });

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
  await expect(editor.panel).toBeHidden();
  await expect(editor.box('API')).toBeFocused();
  await editor.page.keyboard.press('Control+Enter');
  await expect(row('team: Core')).toHaveAttribute('aria-expanded', 'false');
});

test('add and delete a key, rejecting invalid names without changing the text', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'Add');
  await expect(field(editor, 'Key')).toBeFocused();
  await field(editor, 'Key').fill('123');
  await field(editor, 'Key').press('Tab');
  await expect(note(editor)).toContainText('cannot be a key');
  expect(await editor.text()).toBe(METADATA);
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await field(editor, 'Value 1 of owner').fill('Ana');
  expect(await block(editor)).toContain('owner: "Ana"');
  await press(editor, 'Delete owner');
  expect(await block(editor)).not.toContain('owner: "Ana"');
});

test('deleting a key has the bin of the recent drawings, in an open key, in one just named and in one with no name', async ({ editor }) => {
  const shapes = place => place.locator('svg[aria-hidden="true"] > *').evaluateAll(l => l.map(e => e.getAttribute('d')));
  await editor.open('title "Other"\n');
  await editor.menu('New');
  await open(editor, METADATA);
  await editor.menu('Open recent');
  const bin = await shapes(editor.page.getByRole('menuitem', { name: 'Delete Other' })),
    named = name => editor.panel.getByRole('button', { name, exact: true }),
    button = named('Delete squad');
  for (let i = 0; i < 2; i++) await editor.page.keyboard.press('Escape');
  expect(bin).toHaveLength(1);
  await press(editor, 'squad: Payments');
  await expect(button).toHaveAttribute('title', 'Delete squad');
  expect(await shapes(button)).toEqual(bin);
  // the color of the text, as every icon
  const [stroke, color] = await button.evaluate(b => [getComputedStyle(b.querySelector('svg')).stroke, getComputedStyle(b).color]);
  expect(stroke).toBe(color);
  await press(editor, 'Add');
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await expect(named('Delete owner')).toHaveAttribute('title', 'Delete owner');
  expect(await shapes(named('Delete owner'))).toEqual(bin);
  await expect(named('Delete key')).toHaveCount(0);
  // a new key that waits has no row, and its button says it all
  await press(editor, 'Add');
  await field(editor, 'Key').fill('123');
  await field(editor, 'Key').press('Tab');
  await expect(named('Delete key')).toHaveText('Delete key');
  expect(await shapes(named('Delete key'))).toEqual(bin);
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
  await expect(editor.panel).toBeHidden();
  await expect(editor.box('API')).toBeFocused();
  await editor.page.waitForTimeout(900);
  await editor.select('API');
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
  await expect(editor.panel).toBeHidden();
  await editor.select('API');
  await expect(metadata.getByRole('button')).toHaveCount(1);
  expect(await block(editor)).toBeNull();
});

test('adding and deleting a key are separate undo steps', async ({ editor }) => {
  await open(editor, BASE);
  await press(editor, 'Add');
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await field(editor, 'Value 1 of owner').fill('Ana');
  await press(editor, 'Delete owner');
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
  await expect(note(editor)).toContainText('already on line 6');
  await expect(field(editor, 'Key')).toHaveValue('squad');
  expect(await editor.text()).toBe(METADATA);
  await field(editor, 'Key').fill('a: "b" //');
  await field(editor, 'Key').press('Tab');
  await expect(note(editor)).toContainText('cannot be a key');
  await expect(field(editor, 'Key')).toHaveValue('a: "b" //');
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
  await editor.panel.getByRole('button', { name: 'Delete squad', exact: true }).press('Enter');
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
  await field(editor, 'Key').fill('123');
  await field(editor, 'Key').press('Enter');
  await expect(note(editor)).toContainText('cannot be a key');
  await expect(field(editor, 'Key')).toBeFocused();
  await expect(field(editor, 'Key')).toHaveValue('123');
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
  await key.fill('123');
  await key.press('Tab');
  await expect(note(editor)).toContainText('cannot be a key');
  await value.fill('important draft');
  await value.press('Enter');
  await expect(note(editor)).toContainText('cannot be a key');
  await expect(value).toBeFocused();
  await expect(key).toHaveValue('123');
  await expect(value).toHaveValue('important draft');
  expect(await block(editor)).toBeNull();
  await key.fill('owner');
  await value.press('Enter');
  expect(await block(editor)).toEqual(['owner: "important draft"']);
  await expect(editor.panel).toBeHidden();
  await expect(editor.box('API')).toBeFocused();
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
  await expect(editor.panel).toBeHidden();
  await editor.select('API');
  await expect(editor.panel.getByRole('button', { name: 'labels: confidential, critical' })).toHaveAttribute('aria-expanded', 'false');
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

for (const [locale, words, tag] of [
  ['en-US', { add: 'Add', key: 'Key', more: 'Add value', drop: 'Delete key', fixed: 'Changed to Versao', bad: '"123" cannot be a key', twice: '"Versao" is already on line' }, '@browsers'],
  ['pt-BR', { add: 'Adicionar', key: 'Chave', more: 'Adicionar valor', drop: 'Excluir chave', fixed: 'Trocada para Versao', bad: '"123" não pode ser uma chave', twice: '"Versao" já está na linha' }],
])
  for (const theme of ['light', 'dark'])
    for (const width of [1440, 390])
      test.describe(`${locale}, ${theme}, ${width} px`, () => {
        test.use({ locale, viewport: { width, height: 844 } });

        test('a key with an accent is corrected, and one with no correction waits beside its error', tag ? { tag } : {}, async ({ editor }) => {
          await editor.page.goto(url);
          if (theme === 'dark') await editor.page.locator('#theme').click();
          await expect(editor.page.locator('html')).toHaveAttribute('data-theme', theme);
          await editor.page.evaluate(text => {
            const ed = Arc23.editor;
            ed.writeLines(text.split('\n'), true);
            ed.goTo('shop');
          }, BASE);
          const go = id => editor.page.evaluate(id => Arc23.editor.select({ type: 'box', id }), id),
            panel = editor.page.locator('#panel'),
            key = panel.getByRole('textbox', { name: words.key, exact: true }),
            value = panel.locator('.metadata-value'),
            said = panel.locator('.metadata-edit .metadata-note'),
            add = panel.getByRole('button', { name: words.add, exact: true }),
            text = () => editor.page.evaluate(() => Arc23.editor.source.value);
          await go('shop.api');

          await add.click();
          await key.fill('Versão');
          await key.press('Tab');
          await expect(key).toHaveValue('Versao');
          await expect(said).toContainText(words.fixed);
          await expect(key).toHaveAccessibleDescription(new RegExp(words.fixed));
          await expect(key).toHaveAttribute('aria-invalid', 'false');
          await value.fill('1.4.2');
          expect(await text()).toContain('Versao: "1.4.2"');

          // with the mouse
          await add.click();
          await key.fill('123');
          await value.click();
          await expect(said).toContainText(words.bad);
          await value.fill('kept');
          await expect(key).toHaveAttribute('aria-invalid', 'true');
          await expect(key).toHaveAccessibleDescription(new RegExp(words.bad));
          await expect(said).toHaveAttribute('role', 'status');
          await expect(editor.page.locator('#toast')).not.toContainText('123');
          // right below the field, inside the panel, and readable
          const [k, m, p] = await Promise.all([key, said, panel].map(x => x.boundingBox()));
          expect(m.y - k.y - k.height).toBeLessThan(12);
          expect(m.x + m.width).toBeLessThanOrEqual(p.x + p.width);
          expect(await panel.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
          expect(await said.evaluate(contrast)).toBeGreaterThanOrEqual(4.5);

          await go('shop.db');
          await expect(panel.locator('.metadata-edit')).toHaveCount(0);
          await go('shop.api');
          await expect(key).toHaveValue('123');
          await expect(value).toHaveValue('kept');
          await expect(said).toContainText(words.bad);
          expect(await text()).not.toContain('123');

          // with the keyboard, two keys never become one
          await key.fill('Versão');
          await key.press('Enter');
          await expect(said).toContainText(words.twice);
          await expect(key).toHaveValue('Versão');
          await expect(key).toBeFocused();
          await panel.getByRole('button', { name: words.drop, exact: true }).press('Enter');
          await expect(panel.locator('.metadata-edit')).toHaveCount(0);
          await expect(add).toBeFocused();
          expect((await text()).match(/Versao/g)).toHaveLength(1);
        });
      });

test('spaces of a key become _, and Enter leaves the note below the closed row', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'squad: Payments');
  await field(editor, 'Key').fill('  Área do   negócio ');
  await field(editor, 'Key').press('Enter');
  expect((await block(editor))[0]).toBe('Area_do_negocio: "Payments"');
  const row = editor.panel.getByRole('button', { name: 'Area_do_negocio: Payments' });
  await expect(row).toBeFocused();
  await expect(row).toHaveAccessibleDescription(/^Changed to Area_do_negocio/);
  // read, it goes with the next row that opens
  await press(editor, 'tags: pci, critical');
  await expect(editor.panel.locator('.metadata-note:not(:empty)')).toHaveCount(0);
});

test('a refused key waits while other keys are edited, and is accepted when the other one is gone', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'tags: pci, critical');
  await field(editor, 'Key').fill('squad');
  await press(editor, 'squad: Payments');
  const closed = editor.panel.getByRole('button', { name: 'tags: pci, critical' });
  await expect(closed).toHaveAccessibleDescription(/already on line 6/);
  await press(editor, 'Delete squad');
  await closed.click();
  await expect(field(editor, 'Key')).toHaveValue('squad');
  await expect(field(editor, 'Key')).toBeFocused();
  await expect(note(editor)).toHaveText('');
  await field(editor, 'Key').press('Tab');
  expect(await block(editor)).toEqual(['squad: "pci", "critical"']);
});

test('a new key that waits is a closed row while another is open, and Add goes back to it', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'Add');
  await editor.panel.locator('.metadata-value').fill('kept');
  await field(editor, 'Key').fill('123');
  await field(editor, 'Key').press('Tab');
  await press(editor, 'squad: Payments');
  await expect(editor.panel.getByRole('button', { name: '123: kept' })).toHaveAccessibleDescription(/cannot be a key/);
  await press(editor, 'Add');
  await expect(field(editor, 'Key')).toHaveValue('123');
  await expect(editor.panel.locator('.metadata-value')).toHaveValue('kept');
  await field(editor, 'Key').press('Escape');
  await expect(editor.panel).toBeHidden();
  await editor.select('API');
  // it waited before the field got the focus: Escape leaves it waiting, and its button deletes it
  await press(editor, '123: kept');
  await press(editor, 'Delete key');
  await expect(editor.panel.locator('.metadata-row')).toHaveCount(2);
  expect(await editor.text()).toBe(METADATA);
});

test('the button under the pointer does not move away when the error appears', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'squad: Payments');
  await field(editor, 'Key').fill('123');
  await press(editor, 'Add value');
  await expect(field(editor, 'Value 2 of squad')).toBeFocused();
  await expect(note(editor)).toContainText('cannot be a key');
  await expect(field(editor, 'Key')).toHaveValue('123');
});

test('a waiting key follows its box to another path, and ends with the drawing and with a new box of the same name', async ({ editor }) => {
  const wait = async () => {
    await press(editor, 'Add');
    await field(editor, 'Key').fill('123');
    await field(editor, 'Key').press('Tab');
    await expect(note(editor)).toContainText('cannot be a key');
  };
  await open(editor, BASE);
  await wait();
  await editor.write(BASE.replace('shop =', 'store ='));
  await editor.enter('Shop');
  await editor.select('API');
  await expect(field(editor, 'Key')).toHaveValue('123');
  await editor.menu('New');
  await editor.write(BASE.replace('shop =', 'store ='));
  await editor.enter('Shop');
  await editor.select('API');
  await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);

  await editor.write('');
  await editor.generic();
  for (let i = 0; i < 2; i++) {
    await editor.button('Service').click();
    await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);
    await wait();
    await press(editor, 'Delete');
  }
});

test('with two boxes of one name, each waiting key goes with its own box, and with a doubt none changes box', async ({ editor }) => {
  const text = `r = system "R" {
  a = system "A" {
    x = service "API"
  }
  b = system "B" {
    x = service "API"
  }
}
`,
    key = field(editor, 'Key'),
    go = async id => {
      await editor.page.evaluate(id => {
        const ed = Arc23.editor;
        ed.goTo(id.slice(0, id.lastIndexOf('.')));
        ed.select({ type: 'box', id });
      }, id);
      await expect(editor.panel).toBeVisible();
    },
    waits = async () => {
      await editor.open(text);
      for (const [id, typed] of [['r.a.x', '111'], ['r.b.x', '222']]) {
        await go(id);
        await press(editor, 'Add');
        await key.fill(typed);
        await key.press('Tab');
        await expect(note(editor)).toContainText('cannot be a key');
      }
    };
  await waits();
  await editor.write(text.replace('r =', 'q ='));
  await go('q.b.x');
  await expect(key).toHaveValue('222');
  await go('q.a.x');
  await expect(key).toHaveValue('111');

  // both blocks have another name: nothing says which box is which, and what waited is still there on the way back
  await waits();
  await editor.write(text.replace('a =', 'c =').replace('b =', 'd ='));
  for (const id of ['r.c.x', 'r.d.x']) {
    await go(id);
    await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);
  }
  await editor.write(text);
  await go('r.b.x');
  await expect(key).toHaveValue('222');

  // one of the two is gone: the other does not take what waited in it
  await waits();
  await editor.write('q = system "R" {\n  b = system "B" {\n    x = service "API"\n  }\n}\n');
  await go('q.b.x');
  await expect(key).toHaveValue('222');
});

test('the error of a closed row goes and comes with the key it repeats', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'tags: pci, critical');
  await field(editor, 'Key').fill('squad');
  await press(editor, 'squad: Payments');
  const closed = editor.panel.getByRole('button', { name: 'tags: pci, critical' }),
    said = editor.panel.locator('.metadata-row', { has: editor.page.locator('[data-key="tags"]') }).locator('.metadata-note');
  await expect(said).toContainText('already on line 6');
  await field(editor, 'Key').fill('team');
  await field(editor, 'Key').press('Tab');
  await expect(field(editor, 'Value 1 of team')).toBeFocused();
  await expect(said).toHaveCount(0);
  await expect(closed).toHaveAccessibleDescription('');
  await field(editor, 'Key').fill('squad');
  await field(editor, 'Key').press('Tab');
  await expect(closed).toHaveAccessibleDescription(/already on line 6/);
});

const LONG = METADATA.replace('"critical"\n', `"critical"\n      ${'long_key_'.repeat(8)}: "${'a value with no end '.repeat(6).trim()}"\n`);

for (const [locale, words] of [
  ['en-US', { tools: ['Move % up', 'Move % down', 'Edit %', 'Delete %'], edit: 'Edit', drop: 'Delete', add: 'Add' }],
  ['pt-BR', { tools: ['Mover % para cima', 'Mover % para baixo', 'Editar %', 'Excluir %'], edit: 'Editar', drop: 'Excluir', add: 'Adicionar' }],
])
  for (const theme of ['light', 'dark'])
    for (const width of [1440, 390, 320])
      test.describe(`the buttons of a key, ${locale}, ${theme}, ${width} px`, () => {
        test.use({ locale, viewport: { width, height: 844 }, hasTouch: width < 1000 });

        test('up, down, a pencil and a bin in each row, with its name, and a single Add below them', locale === 'en-US' ? { tag: '@browsers' } : {}, async ({ editor }) => {
          const { page } = editor,
            panel = page.locator('#panel'),
            named = name => panel.getByRole('button', { name, exact: true }),
            load = text => page.evaluate(text => {
              const ed = Arc23.editor;
              ed.writeLines(text.split('\n'), true);
              ed.goTo('shop');
              ed.select({ type: 'box', id: 'shop.api' });
            }, text),
            text = () => page.evaluate(() => Arc23.editor.source.value);
          await page.goto(url);
          if (theme === 'dark') await page.locator('#theme').click();
          await load(LONG);
          const keys = ['squad', 'tags', 'long_key_'.repeat(8)],
            lines = panel.locator('.metadata-line');
          await expect(lines).toHaveCount(3);
          const inside = await panel.evaluate(p => p.getBoundingClientRect().left + p.clientLeft + p.clientWidth - parseFloat(getComputedStyle(p).paddingRight));
          for (const [i, key] of keys.entries()) {
            const tools = lines.nth(i).locator('.metadata-tool');
            await expect(tools).toHaveCount(4);
            for (const [k, name] of words.tools.map(x => x.replace('%', key)).entries()) {
              await expect(tools.nth(k)).toHaveAccessibleName(name);
              await expect(tools.nth(k)).toHaveAttribute('title', name);
              expect(await tools.nth(k).evaluate(contrast)).toBeGreaterThanOrEqual(4.5);
              const b = await tools.nth(k).boundingBox();
              expect(Math.round(b.height)).toBeGreaterThanOrEqual(40);
              expect(Math.round(b.width)).toBeGreaterThanOrEqual(width < 1000 ? 40 : 32);
              expect(b.x + b.width).toBeLessThanOrEqual(inside + 0.5);
            }
          }
          expect(await panel.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
          // the four buttons leave room for the texts
          expect(await lines.nth(2).evaluate(line => line.querySelector('.metadata-summary').offsetWidth >= 100 && line.scrollWidth <= line.clientWidth)).toBe(true);

          const add = named(words.add), last = await lines.nth(2).boundingBox();
          await expect(add).toHaveCount(1);
          expect((await add.boundingBox()).y).toBeGreaterThanOrEqual(last.y + last.height);

          await named(`${words.edit} tags`)[width < 1000 ? 'tap' : 'click']();
          await expect(panel.locator('.metadata-edit .metadata-key')).toHaveValue('tags');
          await expect(panel.locator('.metadata-value').first()).toBeFocused();
          await expect(add).toHaveCount(1);
          await named(`${words.drop} squad`)[width < 1000 ? 'tap' : 'click']();
          expect(await text()).toBe(LONG.replace('      squad: "Payments"\n', ''));
          await expect(panel.locator('.metadata-summary[data-key="tags"]')).toBeFocused();
          // the other key goes on open
          await expect(panel.locator('.metadata-edit .metadata-key')).toHaveValue('tags');

          await load(BASE);
          await expect(panel.locator('fieldset.metadata').getByRole('button')).toHaveCount(1);
          await expect(add).toBeVisible();
        });
      });

// with the keyboard, as a second click on the box soon after the first is a double click
const openAgain = async editor => {
  await editor.box('API').focus();
  await editor.page.keyboard.press('Control+Enter');
  await expect(editor.panel).toBeVisible();
};

test('with only the keyboard: the pencil opens and closes, the bin deletes in one step, and the focus is never lost', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, METADATA);
  const { keyboard } = editor.page,
    named = name => editor.panel.getByRole('button', { name, exact: true }),
    pencil = named('Edit squad');
  await named('squad: Payments').focus();
  await named('squad: Payments').press('Shift+Tab');
  // after up and down
  for (let i = 0; i < 4; i++) await keyboard.press('Tab');
  await expect(pencil).toBeFocused();
  expect(await pencil.evaluate(e => getComputedStyle(e).outlineStyle)).toBe('solid');
  await keyboard.press('Enter');
  await expect(pencil).toHaveAttribute('aria-expanded', 'true');
  await expect(field(editor, 'Value 1 of squad')).toBeFocused();
  await pencil.press(' ');
  await expect(pencil).toHaveAttribute('aria-expanded', 'false');
  await expect(pencil).toBeFocused();
  // drawn again, the focus is in the button of the same key
  await named('Edit tags').focus();
  await editor.page.evaluate(() => Arc23.editor.renderPanel());
  await expect(named('Edit tags')).toBeFocused();

  // the last one gives it to the one before, the first to the next, and the only one to Add
  await named('Delete tags').press('Enter');
  expect(await block(editor)).toEqual(['squad: "Payments"']);
  await expect(named('squad: Payments')).toBeFocused();
  await keyboard.press('Control+z');
  expect(await editor.text()).toBe(METADATA);
  // undoing closes the panel
  await openAgain(editor);
  await named('Delete squad').press('Enter');
  expect(await block(editor)).toEqual(['tags: "pci", "critical"']);
  await expect(named('tags: pci, critical')).toBeFocused();
  for (let i = 0; i < 4; i++) await keyboard.press('Tab');
  await expect(named('Delete tags')).toBeFocused();
  await keyboard.press('Enter');
  expect(await block(editor)).toBeNull();
  await expect(named('Add')).toBeFocused();
  await keyboard.press('Control+z');
  expect(await block(editor)).toEqual(['tags: "pci", "critical"']);
  await keyboard.press('Control+z');
  expect(await editor.text()).toBe(METADATA);
});

test('the buttons of a row follow its key when it is renamed, and leave what waits in another row', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'Edit squad');
  await field(editor, 'Key').fill('team');
  // the click on the button is what confirms the key
  await press(editor, 'Delete squad');
  expect(await block(editor)).toEqual(['tags: "pci", "critical"']);
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toEqual(['team: "Payments"', 'tags: "pci", "critical"']);

  await openAgain(editor);
  await press(editor, 'Edit tags');
  await field(editor, 'Key').fill('123');
  await press(editor, 'Delete team');
  expect(await block(editor)).toEqual(['tags: "pci", "critical"']);
  await expect(field(editor, 'Key')).toHaveValue('123');
  await expect(note(editor)).toContainText('cannot be a key');
  // the bin takes the key and what waits in it
  await press(editor, 'Delete tags');
  await expect(editor.panel.locator('.metadata-edit, .metadata-row')).toHaveCount(0);
  expect(await block(editor)).toBeNull();
});

test('a new key that waits in a closed row has the two buttons, and its bin writes nothing', async ({ editor }) => {
  await open(editor, METADATA);
  await press(editor, 'Add');
  await editor.panel.locator('.metadata-value').fill('kept');
  await field(editor, 'Key').fill('123');
  await field(editor, 'Key').press('Tab');
  await press(editor, 'Edit squad');
  await press(editor, 'Edit 123');
  await expect(field(editor, 'Key')).toHaveValue('123');
  await expect(field(editor, 'Key')).toBeFocused();
  await press(editor, 'Edit squad');
  await press(editor, 'Delete 123');
  await expect(editor.panel.locator('.metadata-row')).toHaveCount(2);
  await expect(editor.panel.getByRole('button', { name: 'tags: pci, critical' })).toBeFocused();
  expect(await editor.text()).toBe(METADATA);
});

const THREE = METADATA.replace('"critical"\n', '"critical"\n      zone: "a"\n');

test('the open key that waited for the one just deleted is written, in an undo step of its own', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, THREE);
  await press(editor, 'Edit tags');
  await field(editor, 'Key').fill('squad');
  // the click on the bin is what leaves the field, and the key is still refused then
  await press(editor, 'Delete squad');
  expect(await block(editor)).toEqual(['squad: "pci", "critical"', 'zone: "a"']);
  await expect(editor.panel.locator('.metadata-row')).toHaveCount(2);
  await expect(field(editor, 'Key')).toHaveValue('squad');
  await expect(field(editor, 'Key')).toHaveAttribute('aria-invalid', 'false');
  await expect(note(editor)).toHaveText('');
  // the next row, by the name it has now
  await expect(editor.panel.getByRole('button', { name: 'squad: pci, critical', exact: true })).toBeFocused();
  await editor.panel.getByRole('button', { name: 'Close panel' }).click();
  await expect(editor.panel).toBeHidden();
  expect(await block(editor)).toEqual(['squad: "pci", "critical"', 'zone: "a"']);
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toEqual(['tags: "pci", "critical"', 'zone: "a"']);
  await editor.page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(THREE);
});

test('a new key that waited for the one just deleted is written too, and gets the focus as the next row', async ({ editor }) => {
  const one = METADATA.replace('      tags: "pci", "critical"\n', '');
  await open(editor, one);
  await press(editor, 'Add');
  await editor.panel.locator('.metadata-value').fill('Core');
  await field(editor, 'Key').fill('squad');
  await press(editor, 'Delete squad');
  expect(await block(editor)).toEqual(['squad: "Core"']);
  await expect(editor.panel.locator('.metadata-row')).toHaveCount(1);
  await expect(editor.panel.getByRole('button', { name: 'Delete key', exact: true })).toHaveCount(0);
  await expect(editor.panel.getByRole('button', { name: 'squad: Core', exact: true })).toBeFocused();
  await editor.panel.getByRole('button', { name: 'Close panel' }).click();
  expect(await block(editor)).toEqual(['squad: "Core"']);
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toBeNull();
  await editor.page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(one);
});

test('an open key with another problem goes on waiting when a key is deleted', async ({ editor }) => {
  await open(editor, THREE);
  await press(editor, 'Edit tags');
  await field(editor, 'Key').fill('squad');
  await press(editor, 'Delete zone');
  expect(await block(editor)).toEqual(['squad: "Payments"', 'tags: "pci", "critical"']);
  await expect(field(editor, 'Key')).toHaveValue('squad');
  await expect(note(editor)).toContainText('already on line 6');
});

test('a double click on a bin deletes one key, and opens no new one in the place of the last', { tag: '@browsers' }, async ({ editor }) => {
  const bin = name => editor.panel.getByRole('button', { name, exact: true });
  await open(editor, THREE);
  await bin('Delete squad').dblclick();
  expect(await block(editor)).toEqual(['tags: "pci", "critical"', 'zone: "a"']);
  // Enter and Space are no double click
  await bin('Delete tags').press('Enter');
  for (let i = 0; i < 4; i++) await editor.page.keyboard.press('Tab');
  await expect(bin('Delete zone')).toBeFocused();
  await editor.page.keyboard.press(' ');
  expect(await block(editor)).toBeNull();
  await editor.page.keyboard.press('Control+z');
  await openAgain(editor);
  await bin('Delete zone').dblclick();
  expect(await block(editor)).toBeNull();
  await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);
});

const FOUR = METADATA.replace('"critical"\n', '"critical"  // by law\n\n      // where it runs\n      zone: "a"\n      cost: "1"\n'),
  // the keys as the panel and the code have them, which is always the same order
  order = async editor => {
    const shown = await editor.panel.locator('.metadata-summary').evaluateAll(all => all.map(b => b.dataset.key));
    expect((await editor.lines(/^\w+: "/)).map(l => l.split(':')[0])).toEqual(shown);
    return shown.join(' ');
  };

test('up and down change a key with its neighbor, many times in a row with the mouse, and each is one undo step', { tag: '@browsers' }, async ({ editor }) => {
  const { keyboard, mouse } = editor.page,
    named = name => editor.panel.getByRole('button', { name, exact: true }),
    // fast, and always in the same place
    clicks = async (button, times) => {
      const b = await button.boundingBox();
      await mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      for (let clickCount = 1; clickCount <= times; clickCount++) {
        await mouse.down({ clickCount });
        await mouse.up({ clickCount });
      }
    };
  await open(editor, FOUR);
  await expect(named('Move squad up')).toBeDisabled();
  await expect(named('Move cost down')).toBeDisabled();
  await expect(editor.panel.locator('.metadata-tool[aria-disabled="true"]')).toHaveCount(2);

  // the key that moved goes on moving, and not the one that came to be under the pointer
  await clicks(named('Move cost up'), 2);
  expect(await order(editor)).toBe('squad cost tags zone');
  await expect(named('Move cost up')).toBeFocused();
  await clicks(named('Move squad down'), 3);
  expect(await order(editor)).toBe('cost tags zone squad');
  await expect(named('Move squad down')).toBeFocused();
  // at the end, one click more changes nothing, and the focus stays
  await expect(named('Move squad down')).toBeDisabled();
  await clicks(named('Move tags up'), 3);
  expect(await order(editor)).toBe('tags cost zone squad');
  await expect(named('Move tags up')).toBeFocused();
  await expect(named('Move tags up')).toBeDisabled();
  const last = await editor.text();
  expect(last).toBe(METADATA.replace(/ {6}squad[^}]*\n(?= +\})/, '      tags: "pci", "critical"  // by law\n      cost: "1"\n\n      // where it runs\n      zone: "a"\n      squad: "Payments"\n'));

  const steps = ['cost tags zone squad', 'cost tags squad zone', 'cost squad tags zone', 'squad cost tags zone', 'squad tags cost zone', 'squad tags zone cost'];
  for (const step of steps) {
    await keyboard.press('Control+z');
    await openAgain(editor);
    expect(await order(editor)).toBe(step);
  }
  expect(await editor.text()).toBe(FOUR);
  for (const step of [...steps.slice(0, -1).reverse(), 'tags cost zone squad']) {
    await keyboard.press('Control+Shift+z');
    await openAgain(editor);
    expect(await order(editor)).toBe(step);
  }
  expect(await editor.text()).toBe(last);
});

test('with only the keyboard, a key goes to the end and back without losing the focus', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, FOUR);
  const { keyboard } = editor.page,
    named = name => editor.panel.getByRole('button', { name, exact: true }),
    down = named('Move squad down');
  await named('squad: Payments').focus();
  // the one that is disabled is still a stop, and does nothing
  await keyboard.press('Tab');
  await expect(named('Move squad up')).toBeFocused();
  await keyboard.press('Enter');
  expect(await editor.text()).toBe(FOUR);
  await keyboard.press('Tab');
  for (const [key, then] of [['Enter', 'tags squad zone cost'], [' ', 'tags zone squad cost'], ['Enter', 'tags zone cost squad'], ['Enter', 'tags zone cost squad'], [' ', 'tags zone cost squad']]) {
    await expect(down).toBeFocused();
    await keyboard.press(key);
    expect(await order(editor)).toBe(then);
  }
  await expect(down).toBeFocused();
  await expect(down).toBeDisabled();
  expect(await down.evaluate(e => [getComputedStyle(e).outlineStyle, getComputedStyle(e).opacity])).toEqual(['solid', '1']);
  await keyboard.press('Shift+Tab');
  await expect(named('Move squad up')).toBeFocused();
  for (let i = 0; i < 3; i++) await keyboard.press('Enter');
  expect(await order(editor)).toBe('squad tags zone cost');
  // the comments are with their keys, and the blank line is where it was
  expect(await editor.text()).toBe(FOUR);
  for (let i = 0; i < 6; i++) await keyboard.press('Control+z');
  expect(await editor.text()).toBe(FOUR);
});

test('moving keeps the open row, what is typed in it and what waits, and a key with no line yet does not move', async ({ editor }) => {
  const named = name => editor.panel.getByRole('button', { name, exact: true });
  await open(editor, THREE);
  // a value is already in the text, and a key is written when its field is left, each in its own step
  await press(editor, 'Edit tags');
  await field(editor, 'Value 1 of tags').fill('law');
  await field(editor, 'Key').fill('labels');
  await press(editor, 'Move tags down');
  expect(await block(editor)).toEqual(['squad: "Payments"', 'zone: "a"', 'labels: "law", "critical"']);
  await expect(field(editor, 'Key')).toHaveValue('labels');
  await expect(named('Move labels down')).toBeFocused();
  await expect(editor.panel.locator('.metadata-row').nth(2).locator('.metadata-edit')).toHaveCount(1);
  await editor.page.keyboard.press('Control+z');
  expect(await block(editor)).toEqual(['squad: "Payments"', 'labels: "law", "critical"', 'zone: "a"']);

  // a refused key goes on waiting, open and closed, and says the new line of the one it repeats
  await openAgain(editor);
  await expect(field(editor, 'Key')).toHaveValue('labels');
  await field(editor, 'Key').fill('squad');
  await press(editor, 'Move labels up');
  expect(await block(editor)).toEqual(['labels: "law", "critical"', 'squad: "Payments"', 'zone: "a"']);
  await expect(field(editor, 'Key')).toHaveValue('squad');
  await expect(note(editor)).toContainText('already on line 7');
  await press(editor, 'Edit zone');
  await press(editor, 'Move squad down');
  await expect(named('labels: law, critical')).toHaveAccessibleDescription(/already on line 8/);

  // a new key that waits, open and then closed
  await press(editor, 'Add');
  await editor.panel.locator('.metadata-value').fill('kept');
  await field(editor, 'Key').fill('123');
  await press(editor, 'Move zone up');
  expect(await block(editor)).toEqual(['zone: "a"', 'labels: "law", "critical"', 'squad: "Payments"']);
  await expect(field(editor, 'Key')).toHaveValue('123');
  await expect(editor.panel.locator('.metadata-edit .metadata-value')).toHaveValue('kept');
  await press(editor, 'Edit zone');
  await expect(named('Edit 123')).toBeVisible();
  await expect(editor.panel.getByRole('button', { name: /^Move 123/ })).toHaveCount(0);
  await expect(named('Move squad down')).toBeDisabled();

  // once it has a name it is the last, and the one before may go down
  await press(editor, 'Edit 123');
  await field(editor, 'Key').fill('owner');
  await field(editor, 'Key').press('Tab');
  await expect(named('Move owner down')).toBeDisabled();
  await expect(named('Move squad down')).toBeEnabled();
  await press(editor, 'Move owner up');
  expect(await block(editor)).toEqual(['zone: "a"', 'labels: "law", "critical"', 'owner: "kept"', 'squad: "Payments"']);
});

test('after a double click on a bin, the focus is in the next row, in the one before or in Add', { tag: '@browsers' }, async ({ editor }) => {
  const named = name => editor.panel.getByRole('button', { name, exact: true });
  await open(editor, THREE);
  await named('Delete squad').dblclick();
  expect(await block(editor)).toEqual(['tags: "pci", "critical"', 'zone: "a"']);
  await expect(named('tags: pci, critical')).toBeFocused();
  await named('Delete zone').dblclick();
  expect(await block(editor)).toEqual(['tags: "pci", "critical"']);
  await expect(named('tags: pci, critical')).toBeFocused();
  await named('Delete tags').dblclick();
  expect(await block(editor)).toBeNull();
  await expect(named('Add')).toBeFocused();
});

for (const [locale, up, down] of [['en-US', 'Move squad up', 'Move squad down'], ['pt-BR', 'Mover squad para cima', 'Mover squad para baixo']])
  for (const theme of ['light', 'dark'])
    for (const width of [1440, 1024, 390, 320])
      test.describe(`the order of the keys, ${locale}, ${theme}, ${width} px`, () => {
        const touch = width !== 1440;
        test.use({ locale, viewport: { width, height: 844 }, hasTouch: touch });

        test('up and down have a name, room and size, and work with the finger', locale === 'en-US' && theme === 'light' ? { tag: '@browsers' } : {}, async ({ editor }) => {
          const { page } = editor,
            panel = page.locator('#panel'),
            named = name => panel.getByRole('button', { name, exact: true }),
            keys = () => panel.locator('.metadata-summary').evaluateAll(all => all.map(b => b.dataset.key.slice(0, 5)).join(' '));
          await page.goto(url);
          if (theme === 'dark') await page.locator('#theme').click();
          await page.evaluate(text => {
            const ed = Arc23.editor;
            ed.writeLines(text.split('\n'), true);
            ed.goTo('shop');
            ed.select({ type: 'box', id: 'shop.api' });
          }, LONG);
          for (const [name, disabled] of [[up, true], [down, false]]) {
            await expect(named(name)).toHaveAttribute('title', name);
            await expect(named(name)).toHaveAttribute('aria-disabled', String(disabled));
            expect(await named(name).evaluate(contrast)).toBeGreaterThanOrEqual(4.5);
          }
          for (const line of await panel.locator('.metadata-line').all()) {
            const sizes = await line.evaluate(l => ({
              tools: [...l.querySelectorAll('.metadata-tool')].map(b => [b.offsetWidth, b.offsetHeight]),
              texts: [...l.querySelectorAll('.metadata-summary span')].map(s => s.offsetWidth),
              over: l.scrollWidth - l.clientWidth,
            }));
            expect(sizes.tools).toHaveLength(4);
            for (const [w, h] of sizes.tools) {
              expect(w).toBeGreaterThanOrEqual(touch ? 40 : 32);
              expect(h).toBeGreaterThanOrEqual(40);
            }
            for (const w of sizes.texts) expect(w).toBeGreaterThanOrEqual(35);
            expect(sizes.over).toBeLessThanOrEqual(0);
          }
          expect(await panel.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);

          // twice fast in the same place
          const at = async name => {
            await named(name).scrollIntoViewIfNeeded();
            const b = await named(name).boundingBox();
            return [b.x + b.width / 2, b.y + b.height / 2];
          };
          if (touch) {
            const place = await at(down);
            for (let i = 0; i < 2; i++) await page.touchscreen.tap(...place);
          } else await page.mouse.dblclick(...(await at(down)));
          expect(await keys()).toBe('tags long_ squad');
          await expect(named(down)).toHaveAttribute('aria-disabled', 'true');
          await expect(named(down)).toBeFocused();
        });
      });

test('a slow double click deletes one key, and on an arrow goes on with the same key', { tag: '@browsers' }, async ({ editor }) => {
  const named = name => editor.panel.getByRole('button', { name, exact: true }),
    { mouse } = editor.page,
    // the longest wait of Windows is 900 ms
    slow = async button => {
      const b = await button.boundingBox();
      await mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      for (const clickCount of [1, 2]) {
        if (clickCount > 1) await editor.page.waitForTimeout(700);
        await mouse.down({ clickCount });
        await mouse.up({ clickCount });
      }
    };
  await open(editor, FOUR);
  await slow(named('Move squad down'));
  expect(await order(editor)).toBe('tags zone squad cost');
  await slow(named('Delete tags'));
  expect(await order(editor)).toBe('zone squad cost');
  await expect(named('zone: a')).toBeFocused();
});

// a slow machine gives the second click late: if the browser counts it, it is of the same double click
test('a second click that comes after more than 900 ms, and that the browser counts as the second one, deletes no other key', { tag: '@browsers' }, async ({ editor }) => {
  const named = name => editor.panel.getByRole('button', { name, exact: true }),
    { mouse } = editor.page,
    press = async (button, clicks) => {
      const b = await button.boundingBox();
      await mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      for (const clickCount of clicks) {
        if (clickCount > 1) await editor.page.waitForTimeout(1100);
        await mouse.down({ clickCount });
        await mouse.up({ clickCount });
      }
    };
  await open(editor, FOUR);
  await press(named('Move squad down'), [1, 2]);
  expect(await order(editor)).toBe('tags zone squad cost');
  await press(named('Delete tags'), [1, 2]);
  expect(await order(editor)).toBe('zone squad cost');
  await expect(named('zone: a')).toBeFocused();
  // one that the browser counts as a first click is another click
  await press(named('Delete zone'), [1]);
  expect(await order(editor)).toBe('squad cost');
  await editor.page.waitForTimeout(1100);
  await press(named('Delete squad'), [1]);
  expect(await order(editor)).toBe('cost');
});

// up to 380 ms the second click still opens the box (canvas/click.js); after that it is of the panel
for (const width of [390, 1440])
  for (const [what, name, enter, left, wait] of [
    ['a click on an arrow', 'Move squad down', false, 'tags squad zone', 450],
    ['a click on an arrow', 'Move squad down', false, 'tags squad zone', 350],
    ['a click on a bin', 'Delete squad', false, 'tags zone', 450],
    ['Enter on an arrow', 'Move squad down', true, 'tags squad zone', 450],
  ])
    test.describe(`${width} px`, () => {
      test.use({ viewport: { width, height: 844 } });

      test(`after ${what}, a double click of ${wait} ms on another box, with the panel opening under the pointer, changes no key`, { tag: '@browsers' }, async ({ editor }) => {
        const { page } = editor,
          keys = '    metadata {\n      squad: "P"\n      tags: "t"\n      zone: "z"\n    }\n',
          title = editor.panel.locator('#box-title'),
          keysOf = id => page.evaluate(id => Object.keys(Arc23.editor.state.model.nodes.get(id).metadata).join(' '), id);
        await editor.open(`shop = system "Shop" {\n  aa = service "Aa" {\n${keys}  }\n  dd = service "Dd" {\n${keys}  }\n  aa -> dd "Calls"\n}\n`);
        await page.evaluate(() => {
          const ed = Arc23.editor;
          ed.goTo('shop');
          ed.select({ type: 'box', id: 'shop.aa' });
        });
        await editor.useSelect();
        if (!(await editor.panel.isVisible())) await page.evaluate(() => Arc23.editor.select({ type: 'box', id: 'shop.aa' }));
        const field = await title.boundingBox(),
          [x, y] = [field.x + field.width / 2, field.y + field.height / 2],
          button = editor.panel.getByRole('button', { name, exact: true });
        await (enter ? button.press('Enter') : button.click());
        expect(await keysOf('shop.aa')).toBe(left);
        await page.keyboard.press('Escape');
        await expect(editor.panel).toBeHidden();
        // Dd is drawn where the panel opens
        const place = async () => {
          const b = await editor.box('Dd').boundingBox();
          return [b.x + b.width * 0.2, b.y + b.height * 0.55];
        };
        await page.waitForTimeout(400);
        const from = await place();
        await page.evaluate(([dx, dy]) => {
          const { state, setView, drawing } = Arc23.editor,
            [a, b, w, h] = state.view,
            k = drawing.getScreenCTM().a;
          setView([a - dx / k, b - dy / k, w, h]);
        }, [x - from[0], y - from[1]]);
        const now = await place();
        expect(Math.hypot(now[0] - x, now[1] - y)).toBeLessThan(3);

        await page.mouse.move(x, y);
        for (const clickCount of [1, 2]) {
          if (clickCount > 1) await page.waitForTimeout(wait);
          await page.mouse.down({ clickCount });
          await page.mouse.up({ clickCount });
        }
        // the field under the pointer works as with any click
        if (wait > 380) {
          await expect(title).toHaveValue('Dd');
          await expect(title).toBeFocused();
        }
        expect(await keysOf('shop.dd')).toBe('squad tags zone');
        expect(await keysOf('shop.aa')).toBe(left);
      });
    });
