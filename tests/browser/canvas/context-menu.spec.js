// The menu of the right button, of the menu key and of Shift+F10, and "Move to…", its list of systems and containers.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, cli, newFolder } from '../../helpers.js';

const TEXT = `title "Company"
u = person "Customer"
bank = system "Bank" {
  api = service "Payments" "Pays" "Go" {
    rules = rules "Rules"
    repo = repository "Store of rules"
    rules -> repo "Asks"
  }
  db = database "Ledger"
  jobs = worker "Jobs"
  api -> db "Reads and writes" "SQL"
  api.repo -> db "Loads"
  jobs --> api "Wakes"
}
shop = system "Shop" {
  api = service "Orders"
  site = web "Site"
  site -> api "Calls"
}
hub = system "Hub" {
  api = service "Orders" {
    core = component "Core"
  }
}
mail = external "Mail"
u -> bank.api "Uses"
bank.api -> mail "Sends"
`;
const LEVEL = ['Back', 'Forward', 'Go up one level', 'Auto-arrange', 'Switch', 'Fit to screen'];
const BOX = ['Open', 'Connect', 'Duplicate', 'Delete', 'Properties', 'Create domain', 'Move to…'];

const menuOf = editor => editor.page.locator('#context');
const item = (editor, name) => menuOf(editor).getByRole('menuitem', { name });
const windowOf = editor => editor.page.locator('#search');
const rows = editor => windowOf(editor).getByRole('option');
const placeOf = async (locator, x = 0.2, y = 0.55) => {
  const b = await locator.boundingBox();
  return [b.x + b.width * x, b.y + b.height * y];
};
const blank = editor => placeOf(editor.drawing, 0.75, 0.04);
const rightClick = async (editor, target) => {
  await editor.painted();
  await editor.page.mouse.click(...(typeof target === 'string' ? await placeOf(editor.box(target)) : target), { button: 'right' });
};
const openMenu = async (editor, target) => {
  await rightClick(editor, target);
  await expect(menuOf(editor)).toBeVisible();
};
const press = async (editor, ...keys) => {
  for (const key of keys) {
    await editor.painted();
    await editor.page.keyboard.press(key);
  }
};
// the options that can be chosen
const on = async editor => (await menuOf(editor).getByRole('menuitem').evaluateAll(l => l.filter(b => !b.disabled).map(b => b.textContent)));
// every connection of the text, by the command line
const linksOf = text => {
  const file = path.join(newFolder(), 'model.arc');
  fs.writeFileSync(file, text);
  const { links } = JSON.parse(cli(file, '--json').stdout);
  return links.map(l => JSON.stringify(l)).sort();
};
const boxesOf = text => {
  const file = path.join(newFolder(), 'model.arc');
  fs.writeFileSync(file, text);
  return JSON.parse(cli(file, '--json').stdout).boxes.map(b => b.id);
};
const start = async (editor, level, text = TEXT) => {
  await editor.open(text);
  await editor.hideCode();
  if (level) await editor.enter(level);
  await editor.painted();
};

test('the menu of the level and the one of a box have only their options @browsers', async ({ editor }) => {
  await start(editor);
  await openMenu(editor, await blank(editor));
  await expect(menuOf(editor)).toHaveAccessibleName('Diagram');
  await expect(menuOf(editor).getByRole('menuitem')).toHaveText(LEVEL.map(t => new RegExp('^' + t)));
  expect(await on(editor)).toEqual(['Auto-arrange', expect.stringMatching(/^Switch to (vertical|horizontal)$/), 'Fit to screen']);
  await press(editor, 'Escape');
  await expect(menuOf(editor)).toBeHidden();

  await openMenu(editor, 'Shop');
  await expect(menuOf(editor)).toHaveAccessibleName('Shop');
  await expect(menuOf(editor).getByRole('menuitem')).toHaveText(BOX);
  expect(await on(editor)).toEqual(BOX);
  await expect(editor.panel).toBeHidden();
  expect(await editor.text()).toBe(TEXT);
});

test('done: with the mouse only, a container goes to a system out of the screen with its connections @browsers', async ({ editor }) => {
  await start(editor, 'Bank');
  await expect(editor.box('Hub')).toHaveCount(0);
  await openMenu(editor, 'Payments');
  await item(editor, 'Move to…').click();
  await expect(windowOf(editor)).toHaveAccessibleName('Move “Payments” to');
  await rows(editor).filter({ hasText: /^HubOverview$/ }).click();
  await expect(windowOf(editor)).toBeHidden();
  await expect(editor.toast).toContainText('“Payments” is now in “Hub”. 5 connections moved with it.');
  await expect(editor.toast).toContainText('Ctrl+Z undoes it.');
  const text = await editor.text();
  expect(linksOf(text)).toEqual(linksOf(TEXT).map(l => l.replace(/"bank\.api([".])/g, '"hub.api2$1')).sort());
  expect(boxesOf(text).filter(id => /rules|repo/.test(id))).toEqual(['hub.api2.rules', 'hub.api2.repo']);
  // the level stays, and one undo brings all back
  expect(await editor.level()).toBe('Overview > Bank');
  await editor.undo();
  expect(await editor.text()).toBe(TEXT);
});

test('done: the same with the keyboard only @browsers', async ({ editor }) => {
  await start(editor);
  await editor.box('Bank').focus();
  await press(editor, 'Enter');
  await expect.poll(() => editor.level()).toBe('Overview > Bank');
  for (let i = 0; i < 8 && !(await editor.box('Payments').evaluate(b => b === document.activeElement)); i++) await press(editor, 'Tab');
  await expect(editor.box('Payments')).toBeFocused();
  await press(editor, 'Shift+F10');
  await expect(item(editor, 'Open')).toBeFocused();
  await press(editor, 'End');
  await expect(item(editor, 'Move to…')).toBeFocused();
  await press(editor, 'Enter');
  await expect(windowOf(editor).getByRole('combobox', { name: 'Find a system or container' })).toBeFocused();
  await editor.page.keyboard.type('hub');
  await expect(rows(editor).first()).toHaveText(/^Hub/);
  await press(editor, 'Enter');
  await expect(windowOf(editor)).toBeHidden();
  const text = await editor.text();
  expect(linksOf(text)).toEqual(linksOf(TEXT).map(l => l.replace(/"bank\.api([".])/g, '"hub.api2$1')).sort());
  // the box is linked to the Ledger, so its new system shows here and has the focus
  await expect(editor.box('Hub').or(editor.box('Payments'))).toBeFocused();
  await press(editor, 'Control+z');
  await expect.poll(() => editor.text()).toBe(TEXT);
});

test('the list has every system and container that may take the box, with the path, and no other', async ({ editor }) => {
  await start(editor, 'Bank');
  const list = async title => {
    await openMenu(editor, title);
    await item(editor, 'Move to…').click();
    const all = await rows(editor).evaluateAll(l => l.map(b => [b.querySelector('span').firstChild.data, b.querySelector('small').textContent].join(' | ')));
    await press(editor, 'Escape');
    await expect(windowOf(editor)).toBeHidden();
    return all;
  };
  // with components inside, it would put them too deep in a container. Its own system and its components are not there
  expect(await list('Payments')).toEqual(['Shop | Overview', 'Hub | Overview']);
  // the empty ones are there too, and the two of the same name are told apart
  expect(await list('Ledger')).toEqual([
    'Payments | Overview / Bank',
    'Jobs | Overview / Bank',
    'Shop | Overview',
    'Orders | Overview / Shop',
    'Site | Overview / Shop',
    'Hub | Overview',
    'Orders | Overview / Hub',
  ]);
});

test('two places with the same title and path show their names in the code', async ({ editor }) => {
  await start(editor, 'S', 's = system "S" {\n  a = web "A"\n}\nx = system "Same"\ny = system "Same"\n');
  await openMenu(editor, 'A');
  await item(editor, 'Move to…').click();
  await expect(rows(editor).locator('small')).toHaveText(['Overview (x)', 'Overview (y)']);
  await rows(editor).nth(1).click();
  expect(boxesOf(await editor.text())).toContain('y.a');
});

test('a box goes into an empty container, and the search finds by title and says when there is none', async ({ editor }) => {
  await start(editor, 'Bank');
  await openMenu(editor, 'Ledger');
  await item(editor, 'Move to…').click();
  await editor.page.keyboard.type('zzz');
  await expect(windowOf(editor)).toContainText('No element with that name.');
  await windowOf(editor).getByRole('combobox').fill('site');
  await expect(rows(editor)).toHaveCount(1);
  await press(editor, 'Enter');
  expect(boxesOf(await editor.text())).toContain('shop.site.db');
  expect(linksOf(await editor.text())).toEqual(linksOf(TEXT).map(l => l.replace(/"bank\.db"/g, '"shop.site.db"')).sort());
});

test('a person moves to nowhere, and an external system or an empty person does not open', async ({ editor }) => {
  await start(editor);
  await openMenu(editor, 'Customer');
  expect(await on(editor)).toEqual(['Connect', 'Duplicate', 'Delete', 'Properties']);
  await press(editor, 'Escape');
  await openMenu(editor, 'Mail');
  expect(await on(editor)).toEqual(['Connect', 'Duplicate', 'Delete', 'Properties', 'Move to…']);
  await press(editor, 'Escape');
  // a single box has nothing to be connected to
  await editor.write('a = web "A"\n');
  await openMenu(editor, 'A');
  expect(await on(editor)).toEqual(['Open', 'Duplicate', 'Delete', 'Properties']);
  await press(editor, 'Escape');
  // and only a system may be in a domain
  await editor.write('a = system "A"\n');
  await openMenu(editor, 'A');
  expect(await on(editor)).toEqual(['Open', 'Duplicate', 'Delete', 'Properties', 'Create domain']);
});

test('open, connect and properties do what they do elsewhere @browsers', async ({ editor }) => {
  await start(editor);
  await openMenu(editor, 'Bank');
  await item(editor, 'Properties').click();
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Bank');
  await press(editor, 'Escape');
  await openMenu(editor, 'Mail');
  await item(editor, 'Connect').click();
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(1);
  await expect(editor.toast).toHaveText('Click the element that “Mail” uses.');
  await editor.painted();
  await editor.box('Customer').click(await editor.point('Customer'));
  expect(await editor.lines(/^mail ->/)).toEqual(['mail -> u']);
  await editor.undo();
  await openMenu(editor, 'Bank');
  await item(editor, 'Open').click();
  await expect.poll(() => editor.level()).toBe('Overview > Bank');
});

test('duplicate is a copy and a paste in one step, and selects the copy @browsers', async ({ editor }) => {
  await start(editor, 'Bank');
  await openMenu(editor, 'Payments');
  await item(editor, 'Duplicate').click();
  await expect(editor.toast).toHaveText('1 element duplicated. Ctrl+Z undoes it.');
  const text = await editor.text(),
    added = boxesOf(text).filter(id => !boxesOf(TEXT).includes(id));
  expect(added).toEqual(['bank.api2', 'bank.api2.rules', 'bank.api2.repo']);
  // only the connection between what was copied
  expect(linksOf(text).filter(l => !linksOf(TEXT).includes(l))).toHaveLength(1);
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Payments');
  await expect(editor.drawing.locator('[data-id="bank.api2"]')).toBeFocused();
  await editor.undo();
  expect(await editor.text()).toBe(TEXT);
});

test('the copy of a box out of the frame has the owner of the original, and undo is one step @browsers', async ({ editor }) => {
  const text = TEXT + 'bank.api -> shop.api "Asks"\nbank.db -> hub.api.core "Feeds"\n';
  await start(editor, 'Bank', text);
  const added = async () => boxesOf(await editor.text()).filter(id => !boxesOf(text).includes(id));
  await openMenu(editor, 'Hub');
  await item(editor, 'Duplicate').click();
  await expect(editor.toast).toHaveText('1 element duplicated. Ctrl+Z undoes it.');
  expect(await added()).toEqual(['hub2', 'hub2.api', 'hub2.api.core']);
  // the copy has no connection to this level: it does not show, and the original has the focus
  await expect(editor.box('Hub')).toHaveCount(1);
  await expect(editor.box('Hub')).toBeFocused();
  expect(await editor.level()).toBe('Overview > Bank');
  await editor.undo();
  expect(await editor.text()).toBe(text);
  // the copy was only in the Overview, and undo goes there
  expect(await editor.level()).toBe('Overview');
  await editor.enter('Bank');
  await openMenu(editor, 'Customer');
  await item(editor, 'Duplicate').click();
  await expect(editor.toast).toHaveText('1 element duplicated. 1 person or external system went to the Overview. Ctrl+Z undoes it.');
  expect(await added()).toEqual(['u2']);
  await expect(editor.box('Customer')).toBeFocused();
  await editor.undo();
  expect(await editor.text()).toBe(text);
});

test('several boxes of different owners: each copy goes to its own, with the connections between them', async ({ editor }) => {
  const text = TEXT + 'bank.api -> shop.api "Asks"\n';
  await start(editor, 'Bank', text);
  // the one on the side of the panel first: the screen moves for it
  await editor.select('Shop');
  for (const title of ['Payments', 'Customer', 'Ledger']) await editor.box(title).click({ ...(await editor.point(title)), modifiers: ['Shift'] });
  await expect(editor.panel.locator('.what')).toHaveText('4 elements');
  await openMenu(editor, 'Payments');
  await item(editor, 'Duplicate').click();
  const after = await editor.text();
  expect(boxesOf(after).filter(id => !boxesOf(text).includes(id)).sort()).toEqual(
    ['bank.api2', 'bank.api2.repo', 'bank.api2.rules', 'bank.db2', 'shop2', 'shop2.api', 'shop2.site', 'u2'].sort(),
  );
  const copied = JSON.stringify(linksOf(after).filter(l => !linksOf(text).includes(l)));
  for (const label of ['Uses', 'Reads and writes', 'Loads', 'Asks', 'Calls']) expect(copied).toContain(label);
  await editor.undo();
  expect(await editor.text()).toBe(text);
});

test('the box of an empty level gets its copy beside it, in its owner', async ({ editor }) => {
  await start(editor, 'Bank');
  await editor.enter('Ledger');
  await openMenu(editor, 'Ledger');
  await item(editor, 'Duplicate').click();
  expect(boxesOf(await editor.text()).filter(id => !boxesOf(TEXT).includes(id))).toEqual(['bank.db2']);
  expect(await editor.level()).toBe('Overview > Bank > Ledger');
  await expect(editor.box('Ledger')).toBeFocused();
});

test('Enter still held from what opened a list chooses nothing in it @browsers', async ({ editor }) => {
  await start(editor, 'Bank');
  const { keyboard } = editor.page,
    hold = async list => {
      await editor.painted();
      await keyboard.down('Enter');
      await expect(list.getByRole('option').first()).toBeVisible();
      for (let i = 0; i < 3; i++) await keyboard.down('Enter');
      await editor.painted();
      await expect(list).toBeVisible();
      expect(await editor.text()).toBe(TEXT);
      await keyboard.up('Enter');
    };
  await editor.box('Ledger').focus();
  await press(editor, 'Shift+F10', 'End');
  await expect(item(editor, 'Move to…')).toBeFocused();
  await hold(windowOf(editor));
  await press(editor, 'Escape');
  await expect(windowOf(editor)).toBeHidden();
  await editor.button('More types').focus();
  await hold(editor.page.locator('#types-list'));
  // a new press chooses
  await press(editor, 'Enter');
  await expect.poll(() => editor.text()).not.toBe(TEXT);
});

test('delete takes only the box of the menu, and another one stays selected until then', async ({ editor }) => {
  await start(editor, 'Bank');
  await editor.select('Ledger');
  await openMenu(editor, 'Jobs');
  await expect(editor.drawing.locator('.mark-selected')).toHaveCount(1);
  await item(editor, 'Delete').click();
  expect(boxesOf(await editor.text())).toEqual(boxesOf(TEXT).filter(id => id !== 'bank.jobs'));
  await editor.undo();
  expect(await editor.text()).toBe(TEXT);
});

test('with several boxes selected, the menu of one of them is for all, and of another box only for it', async ({ editor }) => {
  await start(editor, 'Bank');
  await editor.select('Ledger');
  await editor.box('Jobs').click({ ...(await editor.point('Jobs')), modifiers: ['Shift'] });
  await expect(editor.panel.locator('.what')).toHaveText('2 elements');
  await openMenu(editor, 'Payments');
  await expect(menuOf(editor)).toHaveAccessibleName('Payments');
  await press(editor, 'Escape');
  await expect(editor.drawing.locator('.mark-selected')).toHaveCount(2);
  await openMenu(editor, 'Jobs');
  await expect(menuOf(editor)).toHaveAccessibleName('2 elements');
  expect(await on(editor)).toEqual(['Duplicate', 'Delete']);
  await item(editor, 'Duplicate').click();
  await expect(editor.toast).toContainText('2 elements duplicated.');
  await editor.undo();
  expect(await editor.text()).toBe(TEXT);
});

test('the options of the level: up, arrange, direction and fit @browsers', async ({ editor }) => {
  await start(editor, 'Bank');
  const direction = await editor.page.locator('#direction').getAttribute('title');
  await openMenu(editor, await blank(editor));
  await item(editor, /^Switch to/).click();
  await expect(editor.page.locator('#direction')).not.toHaveAttribute('title', direction);
  await editor.undo();
  await openMenu(editor, await blank(editor));
  await item(editor, 'Auto-arrange').click();
  await expect(editor.toast).toContainText('Elements arranged.');
  await editor.undo();
  const view = await editor.drawing.getAttribute('viewBox');
  await press(editor, 'Control+=');
  await expect(editor.drawing).not.toHaveAttribute('viewBox', view);
  await openMenu(editor, await blank(editor));
  await item(editor, 'Fit to screen').click();
  await expect(editor.drawing).toHaveAttribute('viewBox', view);
  await openMenu(editor, await blank(editor));
  await item(editor, 'Go up one level').click();
  await expect.poll(() => editor.level()).toBe('Overview');
  expect(await editor.text()).toBe(TEXT);
});

// whether back and forward are on, in the menu of the level
const waysOf = async editor => {
  // a message may cover the usual blank point
  await editor.painted();
  const point = await editor.drawing.evaluate(d => {
    const r = d.getBoundingClientRect();
    for (let y = r.top + 20; y < r.bottom; y += 20)
      for (let x = r.left + 20; x < r.right; x += 20) {
        const e = document.elementFromPoint(x, y);
        if (d.contains(e) && !e.closest('.n')) return [x, y];
      }
  });
  await openMenu(editor, point);
  const l = (await on(editor)).filter(t => /^(Back|Forward)$/.test(t));
  await press(editor, 'Escape');
  return l;
};

test('back and forward go through the levels, and are off where there is none, also after a reload @browsers', async ({ editor }) => {
  await start(editor);
  const ways = () => waysOf(editor);
  const go = async (way, level) => {
    await openMenu(editor, await blank(editor));
    await item(editor, way).click();
    await expect.poll(() => editor.level()).toBe(level);
  };
  expect(await ways()).toEqual([]);
  await editor.enter('Bank');
  await editor.enter('Payments');
  expect(await ways()).toEqual(['Back']);
  await go('Back', 'Overview > Bank');
  expect(await ways()).toEqual(['Back', 'Forward']);
  await editor.page.reload();
  await expect.poll(() => editor.level()).toBe('Overview > Bank');
  expect(await ways()).toEqual(['Back', 'Forward']);
  await go('Forward', 'Overview > Bank > Payments');
  expect(await ways()).toEqual(['Back']);
  await go('Back', 'Overview > Bank');
  await go('Back', 'Overview');
  expect(await ways()).toEqual(['Forward']);
  // a new way ends the one that was ahead
  await editor.enter('Bank');
  expect(await ways()).toEqual(['Back']);
});

const openFile = (editor, text) =>
  editor.page.locator('#file').setInputFiles({ name: 'other.arc', mimeType: 'text/plain', buffer: Buffer.from(text) });

test('another drawing starts the count of back and forward again, opened in any way @browsers', async ({ editor }) => {
  await start(editor);
  const recent = async () => {
    await editor.menu('Open recent');
    await editor.page.locator('#recent [data-recent]:not([aria-current="true"])').filter({ hasText: 'Company' }).click();
  };
  const ways = {
    new: () => editor.menu('New'),
    recent,
    example: () => editor.menu('Examples', 'E-commerce'),
    'recent again': recent,
    file: () => openFile(editor, 'title "Other"\nx = system "Xis"\n'),
  };
  for (const [name, open] of Object.entries(ways)) {
    if (/recent/.test(name)) {
      const box = editor.drawing.locator('.n').first();
      expect(await box.count(), name).toBe(1);
    } else {
      await editor.enter('Bank');
      await editor.enter('Payments');
      await editor.page.goBack();
      await expect.poll(() => editor.level()).toBe('Overview > Bank');
      expect(await waysOf(editor), name).toEqual(['Back', 'Forward']);
    }
    const before = await editor.text();
    await open();
    await expect.poll(() => editor.text(), name).not.toBe(before);
    expect(await waysOf(editor), name).toEqual([]);
    await editor.page.reload();
    await editor.painted();
    expect(await waysOf(editor), name + ', after a reload').toEqual([]);
  }
  await editor.enter('Xis');
  expect(await waysOf(editor)).toEqual(['Back']);
});

test('the browser goes back past the change of drawing, and there back and forward are off @browsers', async ({ editor }) => {
  await start(editor, 'Bank');
  await editor.enter('Payments');
  // the box of the same path opens, as it did before the menu
  await openFile(editor, 'title "Other"\nbank = system "Second bank" {\n  a = web "A"\n}\n');
  await expect(editor.box('Second bank')).toBeVisible();
  await editor.enter('Second bank');
  expect(await waysOf(editor)).toEqual(['Back']);
  await editor.page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview');
  expect(await waysOf(editor)).toEqual(['Forward']);
  await editor.page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview > Second bank');
  expect(await waysOf(editor)).toEqual([]);
  await editor.page.reload();
  await expect.poll(() => editor.level()).toBe('Overview > Second bank');
  expect(await waysOf(editor)).toEqual([]);
  await editor.page.goForward();
  await expect.poll(() => editor.level()).toBe('Overview');
  expect(await waysOf(editor)).toEqual(['Forward']);
  // going on from there makes it a place to come back to
  await editor.page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview > Second bank');
  await editor.enter('A');
  expect(await waysOf(editor)).toEqual(['Back']);
  await openMenu(editor, await blank(editor));
  await item(editor, 'Back').click();
  await expect.poll(() => editor.level()).toBe('Overview > Second bank');
  expect(await waysOf(editor)).toEqual(['Forward']);
});

test('dragging with the right button opens no menu, and neither does the middle one or two buttons together @browsers', async ({ editor }) => {
  await start(editor);
  const { mouse } = editor.page,
    [x, y] = await placeOf(editor.box('Bank')),
    view = await editor.drawing.getAttribute('viewBox');
  await mouse.move(x, y);
  await mouse.down({ button: 'right' });
  await mouse.move(x + 60, y + 30, { steps: 4 });
  await mouse.up({ button: 'right' });
  await expect(editor.drawing).not.toHaveAttribute('viewBox', view);
  await editor.painted();
  await expect(menuOf(editor)).toBeHidden();
  await mouse.click(x + 60, y + 30, { button: 'middle' });
  await editor.painted();
  await expect(menuOf(editor)).toBeHidden();
  await mouse.down({ button: 'right' });
  await mouse.down();
  await mouse.up();
  await mouse.up({ button: 'right' });
  await editor.painted();
  await expect(menuOf(editor)).toBeHidden();
  expect(await editor.level()).toBe('Overview');
});

// Windows asks for the menu of the browser after the release, and Linux and Mac on the press
for (const [when, mac] of [['press', false], ['release', false], ['press', true]])
  test(`${mac ? 'Ctrl and click on a Mac' : 'the right button'}, with the menu of the browser asked for on the ${when}: a click opens the menu, a drag only moves the screen @browsers`, async ({
    editor,
  }) => {
    if (mac) await editor.page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }));
    await start(editor);
    const [x, y] = await placeOf(editor.box('Bank'));
    // gives whether the browser was stopped from opening its own menu, and whether ours was open while the button was down
    const act = far =>
      editor.drawing.evaluate(
        (d, { x, y, far, when, mac }) => {
          const button = mac ? 0 : 2,
            send = (Type, type, at, buttons, e = document.elementFromPoint(x, y)) =>
              e.dispatchEvent(
                new Type(type, {
                  bubbles: true, cancelable: true, composed: true, button: /move/.test(type) ? -1 : button, buttons, ctrlKey: mac,
                  clientX: x + at, clientY: y + at / 2, ...(Type === PointerEvent && { pointerId: 1, pointerType: 'mouse', isPrimary: true }),
                }),
              ),
            down = mac ? 1 : 2,
            menu = document.querySelector('#context');
          let stopped, early;
          send(PointerEvent, 'pointerdown', 0, down);
          send(MouseEvent, 'mousedown', 0, down);
          if (when === 'press') stopped = !send(MouseEvent, 'contextmenu', 0, down);
          for (let i = 1; i <= 4 && far; i++) send(PointerEvent, 'pointermove', (far * i) / 4, down, d);
          early = !menu.hidden;
          send(PointerEvent, 'pointerup', far, 0, d);
          send(MouseEvent, 'mouseup', far, 0, d);
          if (when === 'release') stopped = !send(MouseEvent, 'contextmenu', far, 0);
          return { stopped, early };
        },
        { x, y, far, when, mac },
      );
    const view = await editor.drawing.getAttribute('viewBox');
    expect(await act(0)).toEqual({ stopped: true, early: false });
    await editor.painted();
    await expect(menuOf(editor)).toHaveAccessibleName('Bank');
    await expect(menuOf(editor)).toBeVisible();
    await expect(editor.drawing).toHaveAttribute('viewBox', view);
    // a drag closes the open menu, and opens none
    expect(await act(60)).toEqual({ stopped: true, early: false });
    await editor.painted();
    await expect(menuOf(editor)).toBeHidden();
    await expect(editor.drawing).not.toHaveAttribute('viewBox', view);
    expect(await editor.level()).toBe('Overview');
  });

test('on a Mac, Ctrl and click opens it', async ({ editor }) => {
  await editor.page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }));
  await start(editor);
  await editor.page.keyboard.down('Control');
  await editor.page.mouse.click(...(await placeOf(editor.box('Bank'))));
  await editor.page.keyboard.up('Control');
  await expect(menuOf(editor)).toHaveAccessibleName('Bank');
});

test('the keys: arrows, Home, End, Tab and Esc, with the focus back on the box @browsers', async ({ editor }) => {
  await start(editor);
  const box = editor.box('Shop');
  for (const key of ['ContextMenu', 'Shift+F10']) {
    await box.focus();
    await press(editor, key);
    await expect(item(editor, 'Open')).toBeFocused();
    // Windows asks for the menu of the browser when the key is let go: it does not open over this one
    const stopped = await editor.page.evaluate(() => !document.activeElement.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
    expect(stopped).toBe(true);
    await expect(menuOf(editor)).toHaveCount(1);
    await press(editor, 'ArrowUp');
    await expect(item(editor, 'Move to…')).toBeFocused();
    await press(editor, 'ArrowDown', 'ArrowDown');
    await expect(item(editor, 'Connect')).toBeFocused();
    await press(editor, 'End', 'Home');
    await expect(item(editor, 'Open')).toBeFocused();
    // the keys of the tools do nothing here
    await press(editor, 'h', 'Delete');
    await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
    await press(editor, 'Escape');
    await expect(menuOf(editor)).toBeHidden();
    await expect(box).toBeFocused();
    expect(await editor.level()).toBe('Overview');
  }
  await press(editor, 'Shift+F10', 'Tab');
  await expect(menuOf(editor)).toBeHidden();
  await expect(editor.drawing.locator('.n:focus')).not.toHaveAttribute('data-id', 'shop');
  expect(await editor.text()).toBe(TEXT);
});

test('the key opens the menu of the level with no box in focus, and a disabled option is skipped', async ({ editor }) => {
  await start(editor);
  await editor.button('Hand').focus();
  await press(editor, 'Shift+F10');
  await expect(menuOf(editor)).toHaveAccessibleName('Diagram');
  await expect(item(editor, 'Back')).toBeDisabled();
  await expect(item(editor, 'Auto-arrange')).toBeFocused();
  await press(editor, 'Escape');
  await expect(editor.button('Hand')).toBeFocused();
});

test('the menu of the browser goes on in the code, in a field and in the search', async ({ editor }) => {
  await editor.open(TEXT);
  const asks = locator => locator.evaluate(e => e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  const keeps = async field => {
    await field.click({ button: 'right' });
    expect(await asks(field)).toBe(true);
    await field.focus();
    await press(editor, 'Shift+F10');
    expect(await asks(field)).toBe(true);
    await expect(menuOf(editor)).toBeHidden();
  };
  await keeps(editor.code);
  await editor.select('Bank');
  await keeps(editor.panel.getByLabel('Title'));
  await press(editor, 'Control+k');
  await keeps(editor.page.locator('#search-input'));
});

test('it closes with a click elsewhere, the wheel, another size and another level', async ({ editor }) => {
  await start(editor, 'Bank');
  const { page } = editor,
    ways = {
      click: async () => page.mouse.click(...(await placeOf(editor.box('Ledger')))),
      right: () => page.locator('header').click({ position: { x: 2, y: 2 }, button: 'right' }),
      middle: async () => page.mouse.click(...(await placeOf(editor.box('Ledger'))), { button: 'middle' }),
      header: () => page.locator('header').click({ position: { x: 2, y: 2 } }),
      wheel: async () => {
        await page.mouse.move(...(await placeOf(editor.box('Ledger'))));
        await page.mouse.wheel(0, 100);
      },
      size: () => page.setViewportSize({ width: 1300, height: 800 }),
      level: () => page.goBack(),
    };
  for (const [name, close] of Object.entries(ways)) {
    await openMenu(editor, await blank(editor));
    await close();
    await expect(menuOf(editor), name).toBeHidden();
    await expect(editor.drawing.locator('.focus-ring'), name).toHaveCount(0);
  }
  await expect.poll(() => editor.level()).toBe('Overview');
});

test('it stays whole in the window at every corner, on a wide, a narrow and a low one', async ({ editor }) => {
  await start(editor);
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 480],
    [720, 220],
  ]) {
    await editor.page.setViewportSize({ width, height });
    await editor.painted();
    const d = await editor.drawing.boundingBox();
    // the corners of the drawing, where the pointer may be over a button: the press is sent to the drawing itself
    for (const [x, y] of [[2, 2], [d.width - 3, 2], [2, d.height - 3], [d.width - 3, d.height - 3]]) {
      await editor.drawing.evaluate(
        (e, [clientX, clientY]) => {
          const init = { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 2, clientX, clientY };
          e.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 2 }));
          e.dispatchEvent(new PointerEvent('pointerup', init));
        },
        [d.x + x, d.y + y],
      );
      const b = await menuOf(editor).boundingBox(),
        where = `${width}x${height} at ${x},${y}`;
      expect(b.x, where).toBeGreaterThanOrEqual(0);
      expect(b.y, where).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, where).toBeLessThanOrEqual(width);
      expect(b.y + b.height, where).toBeLessThanOrEqual(height);
    }
  }
});

test('what is being typed in the panel is finished, and a name of a new box is kept @browsers', async ({ editor }) => {
  await start(editor, 'Bank');
  await editor.button('Service').click();
  await expect(editor.panel.getByLabel('Title')).toBeFocused();
  await editor.page.keyboard.type('Invoices');
  await openMenu(editor, 'Invoices');
  await expect(menuOf(editor)).toHaveAccessibleName('Invoices');
  expect(await editor.lines(/Invoices/)).toEqual(['invoices = service "Invoices"']);
  await item(editor, 'Move to…').click();
  await rows(editor).filter({ hasText: /^Shop/ }).click();
  expect(boxesOf(await editor.text())).toContain('shop.invoices');
});

test('values of metadata with no key wait in their box, with the message', async ({ editor }) => {
  await start(editor, 'Bank');
  await editor.select('Ledger');
  await editor.panel.getByRole('button', { name: 'Add', exact: true }).click();
  await editor.panel.locator('.metadata-value').fill('Payments team');
  await openMenu(editor, 'Jobs');
  await expect(editor.toast).toHaveText('The metadata still needs a key. What you typed is kept in "Ledger".');
  await press(editor, 'Escape');
  await expect(editor.panel.locator('.metadata-value')).toHaveValue('Payments team');
});

test('with an error in the text, only what changes nothing is on', async ({ editor }) => {
  await editor.open(TEXT);
  await editor.enter('Bank');
  await editor.write(TEXT + 'oops = nothing "x"\n');
  await openMenu(editor, 'Payments');
  expect(await on(editor)).toEqual(['Open']);
  await press(editor, 'Escape');
  await openMenu(editor, await blank(editor));
  expect(await on(editor)).toEqual(['Back', 'Go up one level', 'Fit to screen']);
});

test('while connecting, opening and closing it keeps the connection begun', async ({ editor }) => {
  await start(editor);
  await editor.button('Connect').click();
  await editor.box('Mail').click(await editor.point('Mail'));
  await openMenu(editor, 'Bank');
  await press(editor, 'Escape');
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(1);
  await expect(editor.button('Connect')).toHaveAttribute('aria-pressed', 'true');
});

test('over an arrow it is the one of the level, and the box of an empty level moves with the level open', async ({ editor }) => {
  await start(editor, 'Bank');
  await openMenu(editor, await placeOf(editor.arrow('bank.jobs', 'bank.api').locator('text').first(), 0.5, 0.5));
  await expect(menuOf(editor)).toHaveAccessibleName('Diagram');
  await press(editor, 'Escape');
  await editor.enter('Ledger');
  await openMenu(editor, 'Ledger');
  expect(await on(editor)).toEqual(['Connect', 'Duplicate', 'Delete', 'Properties', 'Move to…']);
  await item(editor, 'Move to…').click();
  await rows(editor).filter({ hasText: /^Shop/ }).click();
  expect(await editor.level()).toBe('Overview > Shop > Ledger');
  await editor.page.reload();
  expect(await editor.level()).toBe('Overview > Shop > Ledger');
});

test('undo and redo of moving the open box take the level along @browsers', async ({ editor }) => {
  await start(editor, 'Bank');
  await editor.enter('Ledger');
  await openMenu(editor, 'Ledger');
  await item(editor, 'Move to…').click();
  await rows(editor).filter({ hasText: /^Shop/ }).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop > Ledger');
  await editor.undo();
  expect(await editor.text()).toBe(TEXT);
  expect(await editor.level()).toBe('Overview > Bank > Ledger');
  await press(editor, 'Control+Shift+z');
  await expect.poll(() => editor.level()).toBe('Overview > Shop > Ledger');
  await press(editor, 'Control+z');
  await expect.poll(() => editor.level()).toBe('Overview > Bank > Ledger');
  await editor.page.reload();
  await expect.poll(() => editor.level()).toBe('Overview > Bank > Ledger');
});

test('in Portuguese, in the three styles and in the dark theme @browsers', async ({ editor }) => {
  await start(editor);
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  await editor.page.locator('#theme').click();
  for (const style of ['sketch', 'c4', 'c4-classic']) {
    await editor.setStyle(style);
    await editor.page.locator('#zoom-level').click();
    await editor.page.locator('[data-zoom="2"]').click();
    await openMenu(editor, 'Bank');
    await expect(menuOf(editor).getByRole('menuitem')).toHaveText(['Entrar', 'Conectar', 'Duplicar', 'Excluir', 'Propriedades', 'Criar domínio', 'Mover para…']);
    const colors = await menuOf(editor).evaluate(e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]);
    expect(colors).toEqual(['rgb(28, 28, 31)', 'rgb(237, 237, 240)']);
    await press(editor, 'Escape');
  }
  await openMenu(editor, await blank(editor));
  await expect(menuOf(editor).getByRole('menuitem')).toHaveText(['Voltar', 'Avançar', 'Subir um nível', 'Organizar', /^Mudar para (vertical|horizontal)$/, 'Ajustar à tela']);
});
