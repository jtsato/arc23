// Change cloud: the option of the Menu, the notice and the panel with what to check.
import { test, expect, handFrames, model } from '../../helpers.js';

test.beforeEach(({ page }) => page.setViewportSize({ width: 1440, height: 900 }));

// every box has a sure pair in AWS: nothing to check
const SURE = `// shop
title "Shop"
api = cloudrun "API" "Takes orders"
db = cloudsql "Orders"
api -> db "Writes" "SQL"
`;
// one approximate, two held by what was written, one of them inside a box of another level
const MIXED = `// shop
title "Shop"
wide = bigtable "Events"
jobs = service "Jobs" "Runs the jobs" "GKE"
backend = system "Backend" {
  db = database "Ledger" "" "Oracle"
  api = sqs "Inbox"
}
`;

const menu = e => e.button('Menu').click();
const option = e => e.page.locator('#menu-cloud');
const panel = e => e.page.getByRole('dialog', { name: /^(Change to|Troca para) / });
const change = async (e, cloud) => {
  await menu(e);
  await option(e).click();
  await e.page.locator('#change-cloud-menu').getByRole('menuitem', { name: cloud, exact: true }).click();
};
const rows = e => panel(e).getByRole('listitem');
const row = (e, title) => rows(e).filter({ has: e.page.locator('strong', { hasText: new RegExp(`^${title}$`) }) });
const go = (e, title) => row(e, title).locator('.go');
const anyway = (e, title) => row(e, title).getByRole('button', { name: 'Change anyway' });
const keep = (e, title) => row(e, title).getByRole('button', { name: 'Keep' });
const counts = e => e.page.locator('#change-cloud-counts');
const openEmpty = async (e, text) => {
  await e.open();
  await menu(e);
  await e.menuItem('New').click();
  await e.write(text);
};

test('the Menu has Change cloud, with an icon, Cloud-agnostic and the three clouds', async ({ editor: e }) => {
  await openEmpty(e, SURE);
  await menu(e);
  await expect(option(e)).toHaveText('Change the cloud of the drawing');
  await expect(option(e).locator('svg')).toBeVisible();
  await expect(option(e)).toBeEnabled();
  await option(e).click();
  await expect(e.page.locator('#change-cloud-menu [data-change-cloud]')).toHaveText(['Cloud-agnostic', 'AWS', 'Azure', 'GCP']);
});

test('Change cloud is disabled with nothing to convert and with an error in the text', async ({ editor: e }) => {
  await openEmpty(e, 'a = person "A"\nb = web "B"\nc = external "C"\n');
  await menu(e);
  await expect(option(e)).toBeDisabled();
  await e.page.keyboard.press('Escape');
  await e.write(SURE + 'nonsense here\n');
  await menu(e);
  await expect(option(e)).toBeDisabled();
  await e.page.keyboard.press('Escape');
  // a box held by its technology is still something to check
  await e.write('a = database "A" "" "Oracle"\n');
  await menu(e);
  await expect(option(e)).toBeEnabled();
});

test('it changes every level and every cloud, and only the types', { tag: '@browsers' }, async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'Azure');
  expect(await e.text()).toBe(
    MIXED.replace('bigtable', 'cosmosdb').replace('sqs "Inbox"', 'servicebus "Inbox"'),
  );
  await expect(e.page.locator('#cloud')).toHaveAccessibleName('Toolbar types: Azure');
});

test(
  'one Ctrl+Z undoes all, keeping what was typed just before, and Redo does it again',
  { tag: '@browsers' },
  async ({ editor: e }) => {
    await openEmpty(e, SURE);
    const typed = SURE + 'extra = lambda "Extra"\n';
    // The Menu is used while the text still waits for its drawing, and the change has to keep it as a step. All in the
    // same instant: on a slow machine the drawing would come first, and what was typed less than 900 ms after the last
    // change joins it in one step of Undo
    await e.page.evaluate(text => {
      const source = document.querySelector('#source');
      source.value = text;
      source.dispatchEvent(new Event('input'));
      for (const next of ['#menu-button', '#menu-cloud', '[data-change-cloud="aws"]']) document.querySelector(next).click();
    }, typed);
    const changed = typed.replace('cloudrun', 'fargate').replace('cloudsql', 'rds');
    await expect(e.code).toHaveValue(changed);
    await e.button('Undo').click();
    await expect(e.code).toHaveValue(typed);
    await e.button('Redo').click();
    await expect(e.code).toHaveValue(changed);
    await e.button('Undo').click();
    await e.button('Undo').click();
    await expect(e.code).toHaveValue(SURE);
  },
);

test('the toolbar passes to the chosen cloud, also when no box changes', async ({ editor: e }) => {
  await openEmpty(e, 'a = lambda "A"\n');
  await e.generic();
  await change(e, 'AWS');
  await expect(e.page.locator('#cloud')).toHaveAccessibleName('Toolbar types: AWS');
  await expect(e.page.locator('#toolbar [data-kind="fargate"]')).toBeVisible();
  await expect(e.toast).toHaveText('Nothing to change to AWS.');
  await expect(panel(e)).toBeHidden();
  expect(await e.text()).toBe('a = lambda "A"\n');
});

test('with nothing to check there is only a short notice that goes away', async ({ editor: e }) => {
  await e.page.clock.install();
  await openEmpty(e, SURE);
  // only runFor moves the clock: the time that the test itself takes is not of the notice
  await e.page.clock.pauseAt(await e.page.evaluate(() => Date.now() + 60_000));
  await e.page.clock.runFor(500);
  await change(e, 'AWS');
  await expect(e.toast).toHaveText('2 elements changed to AWS.');
  await expect(panel(e)).toBeHidden();
  await e.page.clock.runFor(8200);
  await expect(e.toast).toBeHidden();
});

test('the panel counts and lists each box to check, and never blocks the screen', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  await expect(panel(e)).toBeVisible();
  await expect(panel(e)).toBeFocused();
  await expect(counts(e)).toHaveText('1 element changed · 1 approximate · 2 not changed');
  await expect(rows(e)).toHaveCount(3);
  await expect(go(e, 'Events')).toContainText('Bigtable → DynamoDB');
  await expect(go(e, 'Events')).toContainText('Approximate');
  await expect(go(e, 'Jobs')).toContainText('Service → Fargate');
  await expect(go(e, 'Jobs')).toContainText('the technology says “GKE”');
  await expect(go(e, 'Ledger')).toContainText('Database → RDS');
  await expect(go(e, 'Ledger')).toContainText('Overview / Backend');
  await expect(row(e, 'Events').getByRole('button')).toHaveCount(1);
  await expect(anyway(e, 'Jobs')).toHaveAccessibleDescription(/Jobs/);
  // not modal: the rest of the screen still works
  await e.setStyle('c4');
  await expect(panel(e)).toBeVisible();
  await panel(e).getByRole('button', { name: 'Close' }).click();
  await expect(panel(e)).toBeHidden();
});

test('a click on a line goes to the box, also in another level, and the list stays', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  await go(e, 'Ledger').click();
  await expect(e.box('Ledger')).toBeVisible();
  await expect(e.page).toHaveURL(/#.*backend/);
  await expect(panel(e)).toBeVisible();
  await go(e, 'Events').click();
  await expect(e.box('Events')).toBeVisible();
  await expect(rows(e)).toHaveCount(3);
});

test('Change anyway changes the type, removes the technology and has its own Ctrl+Z', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  const changed = await e.text();
  await anyway(e, 'Jobs').click();
  await expect(e.code).toHaveValue(changed.replace('service "Jobs" "Runs the jobs" "GKE"', 'fargate "Jobs" "Runs the jobs"'));
  await expect(rows(e)).toHaveCount(2);
  await expect(counts(e)).toHaveText('2 elements changed · 1 approximate · 1 not changed');
  // the focus goes on in the list
  await expect(go(e, 'Ledger')).toBeFocused();
  await e.page.keyboard.press('Control+z');
  await expect(e.code).toHaveValue(changed);
  await expect(panel(e)).toBeVisible();
  await expect(rows(e)).toHaveCount(3);
  await e.page.keyboard.press('Control+z');
  await expect(e.code).toHaveValue(MIXED);
  await expect(panel(e)).toBeHidden();
});

test('Keep only takes the line out', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  const changed = await e.text();
  await keep(e, 'Jobs').click();
  await keep(e, 'Ledger').click();
  await expect(rows(e)).toHaveCount(1);
  await expect(counts(e)).toHaveText('1 element changed · 1 approximate · 2 not changed');
  expect(await e.text()).toBe(changed);
});

test('with only held boxes, the panel stays open and Change anyway can be undone', async ({ editor: e }) => {
  const text = 'a = database "A" "" "Oracle"\n';
  await openEmpty(e, text);
  await change(e, 'GCP');
  await expect(counts(e)).toHaveText('0 elements changed · 0 approximate · 1 not changed');
  await anyway(e, 'A').click();
  await expect(e.code).toHaveValue('a = cloudsql "A" ""\n');
  await expect(rows(e)).toHaveCount(0);
  await expect(panel(e).getByRole('button', { name: 'Close' })).toBeFocused();
  await e.page.keyboard.press('Control+z');
  await expect(e.code).toHaveValue(text);
  await expect(rows(e)).toHaveCount(1);
});

test('the panel closes when another drawing opens', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  await expect(panel(e)).toBeVisible();
  await menu(e);
  await e.menuItem('New').click();
  await expect(panel(e)).toBeHidden();
});

test('by the keyboard: the submenu, the lines, the buttons and Esc', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await e.button('Menu').press('Enter');
  await option(e).press('ArrowRight');
  await expect(e.page.locator('#change-cloud-menu').getByRole('menuitem', { name: 'Cloud-agnostic' })).toBeFocused();
  await e.page.keyboard.press('ArrowDown');
  await e.page.keyboard.press('Enter');
  await expect(panel(e)).toBeFocused();
  // Close and Change all, then the first line
  await e.page.keyboard.press('Tab');
  await e.page.keyboard.press('Tab');
  await e.page.keyboard.press('Tab');
  await expect(go(e, 'Events')).toBeFocused();
  await e.page.keyboard.press('Tab');
  await e.page.keyboard.press('Enter');
  await expect(e.box('Jobs')).toBeVisible();
  await expect(go(e, 'Jobs')).toBeFocused();
  await e.page.keyboard.press('Tab');
  await e.page.keyboard.press('Tab');
  await expect(keep(e, 'Jobs')).toBeFocused();
  await e.page.keyboard.press('Space');
  await expect(rows(e)).toHaveCount(2);
  await e.page.keyboard.press('Escape');
  await expect(panel(e)).toBeHidden();
  await expect(e.button('Menu')).toBeFocused();
});

test('in Portuguese', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  await menu(e);
  await e.page.locator('#menu-preferences').click();
  await e.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(option(e)).toHaveText('Trocar a nuvem do desenho');
  await expect(panel(e)).toHaveAccessibleName('Troca para AWS');
  await expect(counts(e)).toHaveText('1 elemento mudou · 1 aproximado · 2 não mudaram');
  await expect(go(e, 'Jobs')).toContainText('Serviço → Fargate');
  await expect(go(e, 'Jobs')).toContainText('a tecnologia diz “GKE”');
  await expect(row(e, 'Jobs').getByRole('button', { name: 'Trocar mesmo assim' })).toBeVisible();
  await expect(row(e, 'Jobs').getByRole('button', { name: 'Manter' })).toBeVisible();
  await expect(panel(e).getByRole('button', { name: 'Trocar todos', exact: true })).toBeVisible();
  await expect(panel(e).getByRole('button', { name: 'Fechar' })).toBeVisible();
});

const rect = l => l.evaluate(n => n.getBoundingClientRect().toJSON());
for (const reducedMotion of ['no-preference', 'reduce'])
  test(`a click on a line goes as near its box from another level as from its own: ${reducedMotion}`, async ({ editor: e }) => {
    await openEmpty(e, MIXED + 'other = system "Other" {\n  store = database "Archive" "" "Oracle"\n}\n');
    await change(e, 'AWS');
    const frames = await handFrames(e.page);
    await e.page.emulateMedia({ reducedMotion });
    // down from the Overview, to the level beside, and up
    for (const title of ['Ledger', 'Archive', 'Events']) {
      await go(e, title).click();
      await frames.run();
      await expect(e.box(title)).toBeVisible();
      const { view } = await frames.look();
      await go(e, title).click();
      await frames.run();
      const own = (await frames.look()).view;
      for (const i of [0, 1, 2, 3]) expect(view[i], title).toBeCloseTo(own[i], 1);
    }
  });

const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
const inside = (a, b) =>
  a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
const sheet = e => e.page.locator('#change-cloud');

// the box of a line shows whole: in the drawing, and neither under the panel nor under the toolbar
const showsWhole = (e, title) =>
  expect
    .poll(async () => {
      const box = await rect(e.box(title));
      return (
        inside(box, await rect(e.drawing)) &&
        apart(box, await rect(sheet(e))) &&
        apart(box, await rect(e.page.locator('#toolbar')))
      );
    })
    .toBe(true);

for (const [width, height] of [
  [390, 800],
  [768, 1024],
  [1024, 768],
  [1440, 900],
])
  test(`a line centres its box where the panel leaves it free, at ${width}x${height}`, async ({ editor: e }) => {
    await openEmpty(e, MIXED);
    if (width <= 860) await e.hideCode();
    await e.page.setViewportSize({ width, height });
    await change(e, 'AWS');
    for (const title of ['Events', 'Ledger', 'Jobs']) {
      await go(e, title).click();
      await showsWhole(e, title);
    }
  });

for (const [width, height, code] of [
  [900, 768, true],
  [900, 768, false],
  [1024, 768, true],
  [1024, 768, false],
])
  test(`with Properties open the panel stays off the toolbar, at ${width}x${height}, code ${code}`, async ({
    editor: e,
  }) => {
    await openEmpty(e, MIXED);
    await e.page.setViewportSize({ width, height });
    await change(e, 'AWS');
    await e.page.locator(code ? '#screen-both' : '#screen-diagram').click();
    await go(e, 'Events').click();
    await showsWhole(e, 'Events');
    await e.useSelect();
    await e.box('Events').click();
    await expect(e.panel).toBeVisible();
    const p = await rect(sheet(e));
    expect(apart(p, await rect(e.page.locator('#toolbar')))).toBe(true);
    expect(inside(p, await rect(e.page.locator('#canvas')))).toBe(true);
    expect(p.width).toBeGreaterThanOrEqual(180);
    expect(await sheet(e).evaluate(n => n.scrollWidth <= n.clientWidth)).toBe(true);
  });

for (const [cloud, kind, product] of [
  ['AWS', 'sagemaker', 'SageMaker AI'],
  ['Azure', 'foundry', 'Microsoft Foundry'],
])
  test(`Change anyway into an approximate type keeps the line to check, ${cloud}`, async ({ editor: e }) => {
    const text = 'a = ai "Assistant" "" "Gemini"\n';
    await openEmpty(e, text);
    await change(e, cloud);
    await expect(counts(e)).toHaveText('0 elements changed · 0 approximate · 1 not changed');
    await anyway(e, 'Assistant').click();
    await expect(e.code).toHaveValue(`a = ${kind} "Assistant" ""\n`);
    await expect(counts(e)).toHaveText('1 element changed · 1 approximate · 0 not changed');
    await expect(rows(e)).toHaveCount(1);
    await expect(go(e, 'Assistant')).toContainText(`AI model → ${product}`);
    await expect(go(e, 'Assistant')).toContainText('Approximate');
    await expect(row(e, 'Assistant').getByRole('button')).toHaveCount(1);
    await expect(go(e, 'Assistant')).toBeFocused();
    await e.page.keyboard.press('Control+z');
    await expect(anyway(e, 'Assistant')).toBeVisible();
    await expect(counts(e)).toHaveText('0 elements changed · 0 approximate · 1 not changed');
  });

for (const [name, from, to] of [
  ['has no technology', '"Runs the jobs" "GKE"', '"Runs the jobs"'],
  ['was deleted', 'jobs = service "Jobs" "Runs the jobs" "GKE"\n', ''],
  ['had its type changed by hand', 'jobs = service', 'jobs = gke'],
])
  test(`a held line goes away when its box ${name}`, async ({ editor: e }) => {
    await openEmpty(e, MIXED);
    await change(e, 'AWS');
    const changed = await e.text();
    await e.write(changed.replace(from, to));
    await expect(row(e, 'Jobs')).toHaveCount(0);
    await expect(counts(e)).toHaveText('1 element changed · 1 approximate · 1 not changed');
  });

test('an approximate line goes away when the type was changed by hand', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  await e.write((await e.text()).replace('dynamodb', 'redshift'));
  await expect(row(e, 'Events')).toHaveCount(0);
  await expect(counts(e)).toHaveText('1 element changed · 0 approximate · 2 not changed');
});

test('with nothing changed in the text, the zoom and the position stay', async ({ editor: e }) => {
  await openEmpty(e, 'a = lambda "A"\nb = database "B" "" "Oracle"\n');
  await e.button('Zoom in').click();
  await e.button('Zoom in').click();
  await e.page.waitForTimeout(500);
  const view = await e.drawing.getAttribute('viewBox');
  await change(e, 'AWS');
  await expect(panel(e)).toBeVisible();
  await e.page.waitForTimeout(500);
  expect(await e.drawing.getAttribute('viewBox')).toBe(view);
});

test('a technology written after Change anyway does not take the box out of the counts', async ({ editor: e }) => {
  await openEmpty(e, 'a = service "Jobs" "" "GKE"\n');
  await change(e, 'AWS');
  await anyway(e, 'Jobs').click();
  await expect(counts(e)).toHaveText(/^1 element changed/);
  await e.write('a = fargate "Jobs" "" "Java"\n');
  await expect(counts(e)).toHaveText(/^1 element changed/);
});

const all = e => e.page.locator('#change-cloud-all');
const BANK = model('digital-bank');
const said = e => e.page.locator('#change-cloud-status');

for (const [cloud, asked, approximate] of [
  ['GCP', 6, 0],
  ['AWS', 5, 1],
  ['Azure', 6, 1],
])
  test(`Change all answers every line of the digital bank, and one Ctrl+Z undoes it: ${cloud}`, { tag: '@browsers' }, async ({
    editor: e,
  }) => {
    await e.open(BANK);
    const before = await e.text();
    await change(e, cloud);
    await expect(rows(e)).toHaveCount(asked);
    await expect(row(e, 'Statements')).toHaveCount(cloud === 'AWS' ? 0 : 1);
    const changed = await e.text();
    if (cloud === 'AWS') expect(changed).toMatch(/= s3 "Statements" "[^"]*"\s*\n/);
    await expect(all(e)).toHaveText('Change all');
    await all(e).click();
    await expect(all(e)).toBeHidden();
    // what is only told stays in the list
    await expect(rows(e)).toHaveCount(approximate);
    await expect(counts(e)).toHaveText(new RegExp(`· ${approximate} approximate · 0 not changed$`));
    expect(await e.text()).not.toMatch(/Kong|Keycloak|XGBoost|PostgreSQL"|Kafka"/);
    await e.page.keyboard.press('Control+z');
    await expect(e.code).toHaveValue(changed);
    await expect(rows(e)).toHaveCount(asked);
    await expect(all(e)).toBeVisible();
    await e.page.keyboard.press('Control+z');
    await expect(e.code).toHaveValue(before);
    await expect(panel(e)).toBeHidden();
  });

test('Change all by the keyboard: before the list, and the focus goes to what is left or to Close', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  await expect(panel(e)).toBeFocused();
  await expect(said(e)).toHaveText('');
  await e.page.keyboard.press('Tab');
  await e.page.keyboard.press('Tab');
  await expect(all(e)).toBeFocused();
  await e.page.keyboard.press('Enter');
  await expect(rows(e)).toHaveCount(1);
  await expect(go(e, 'Events')).toBeFocused();
  // what a screen reader hears
  await expect(said(e)).toHaveRole('status');
  await expect(said(e)).toHaveText('3 elements changed · 1 approximate · 0 not changed');
  await e.page.keyboard.press('Control+z');
  await expect(said(e)).toHaveText('1 element changed · 1 approximate · 2 not changed');
  // the button is not in the way of the focus when Redo takes it out
  await all(e).focus();
  await e.page.keyboard.press('Control+Shift+z');
  await expect(all(e)).toBeHidden();
  await expect(go(e, 'Events')).toBeFocused();
});

test('Change all with one line only leaves the list empty and the focus on Close', async ({ editor: e }) => {
  await openEmpty(e, 'a = database "A" "" "Oracle"\n');
  await change(e, 'GCP');
  await expect(rows(e)).toHaveCount(1);
  // the space bar presses a button that was reached with Tab
  await e.page.keyboard.press('Tab');
  await e.page.keyboard.press('Tab');
  await e.page.keyboard.press('Space');
  await expect(e.code).toHaveValue('a = cloudsql "A" ""\n');
  await expect(rows(e)).toHaveCount(0);
  await expect(panel(e).getByRole('button', { name: 'Close' })).toBeFocused();
  await expect(said(e)).toHaveText('1 element changed · 0 approximate · 0 not changed');
});

test('Change all leaves what was kept, and is not there with nothing to answer', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  const changed = await e.text();
  await keep(e, 'Jobs').click();
  await all(e).click();
  await expect(e.code).toHaveValue(changed.replace('database "Ledger" "" "Oracle"', 'rds "Ledger" ""'));
  await expect(counts(e)).toHaveText('2 elements changed · 1 approximate · 1 not changed');
  // only an approximate one, which has no answer to give
  await e.write('a = bigtable "A"\n');
  await change(e, 'AWS');
  await expect(rows(e)).toHaveCount(1);
  await expect(all(e)).toBeHidden();
});

const view = e => e.drawing.evaluate(d => d.getAttribute('viewBox').split(' ').map(Number));
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1);
// every box shows whole, apart from the panel and from the toolbar
const allShow = async e => {
  const boxes = await e.drawing.locator('.n').evaluateAll(l => l.map(n => n.getBoundingClientRect().toJSON()));
  const [area, p, bar] = [await rect(e.drawing), await rect(sheet(e)), await rect(e.page.locator('#toolbar'))];
  return boxes.length > 0 && boxes.every(b => inside(b, area) && apart(b, p) && apart(b, bar));
};

for (const [width, height] of [
  [390, 844],
  [1280, 800],
])
  test(`a fitted drawing fits to what the panel leaves free, and comes back, at ${width}x${height}`, { tag: '@browsers' }, async ({
    editor: e,
  }) => {
    await e.page.setViewportSize({ width, height });
    await e.open(BANK);
    await e.page.locator('#screen-diagram').click();
    await e.enter('Digital Bank');
    await e.page.keyboard.press('Shift+1');
    await expect(e.box('Statements')).toBeVisible();
    await change(e, 'AWS');
    await expect(panel(e)).toBeVisible();
    await expect.poll(() => allShow(e)).toBe(true);
    // also after an answer, which draws again
    await rows(e).first().getByRole('button', { name: 'Change anyway' }).click();
    await expect(rows(e)).toHaveCount(4);
    await expect.poll(() => allShow(e)).toBe(true);
    const free = await view(e);
    await panel(e).getByRole('button', { name: 'Close' }).click();
    await expect.poll(async () => (await view(e))[2] < free[2] - 1).toBe(true);
  });

for (const [width, height, cloud, theme] of [
  [390, 844, 'AWS', 'light'],
  [390, 844, 'GCP', 'dark'],
  [1280, 800, 'AWS', 'dark'],
  [1280, 800, 'Azure', 'light'],
  [1280, 800, 'GCP', 'light'],
])
  test(`another level fits to what the panel leaves free, at ${width}x${height}, ${cloud}, ${theme}`, async ({ editor: e }) => {
    await e.page.setViewportSize({ width, height });
    await e.page.emulateMedia({ colorScheme: theme });
    await e.open(BANK);
    await e.page.locator('#screen-diagram').click();
    await change(e, cloud);
    await expect(panel(e)).toBeVisible();
    // in, out, and by the address
    await e.enter('Digital Bank');
    await e.page.waitForTimeout(900);
    expect(await allShow(e)).toBe(true);
    await e.page.locator('#levels [data-level=""]').click();
    await expect(e.box('Digital Bank')).toBeVisible();
    await e.page.waitForTimeout(900);
    expect(await allShow(e)).toBe(true);
    await e.page.goBack();
    await expect(e.box('Statements')).toBeVisible();
    await e.page.waitForTimeout(900);
    expect(await allShow(e)).toBe(true);
    // closed, the level is where it would be without the panel
    await panel(e).getByRole('button', { name: 'Close' }).click();
    await e.page.waitForTimeout(400);
    const closed = await view(e);
    await e.page.keyboard.press('Shift+1');
    await e.page.waitForTimeout(400);
    expect(near(await view(e), closed)).toBe(true);
  });

test('a fitted drawing stays clear of the panel when the window changes size', { tag: '@browsers' }, async ({ editor: e }) => {
  await e.page.setViewportSize({ width: 1440, height: 900 });
  await e.open(BANK);
  await e.page.locator('#screen-diagram').click();
  await e.enter('Digital Bank');
  await e.page.keyboard.press('Shift+1');
  await change(e, 'AWS');
  await expect(panel(e)).toBeVisible();
  await expect.poll(() => allShow(e)).toBe(true);
  const width = () => e.drawing.evaluate(d => d.clientWidth),
    before = await width();
  await e.page.setViewportSize({ width: 1240, height: 820 });
  await expect.poll(width).not.toBe(before);
  await expect.poll(() => allShow(e)).toBe(true);
});

test('another level fits beside the panel also when the path of levels takes one more line', async ({ editor: e }) => {
  await e.page.setViewportSize({ width: 390, height: 844 });
  await openEmpty(e, 'a = system "A system with quite a long name" {\n  b = database "B" "" "Oracle"\n  c = service "C"\n  c -> b\n}\n');
  await e.page.locator('#screen-diagram').click();
  await change(e, 'AWS');
  await expect(panel(e)).toBeVisible();
  const { top } = await rect(e.page.locator('#canvas'));
  await e.enter('A system with quite a long name');
  await e.page.waitForTimeout(900);
  expect((await rect(e.page.locator('#canvas'))).top).toBeGreaterThan(top);
  expect(await allShow(e)).toBe(true);
});

test('a drawing that the person moved stays where it is when the panel opens, answers and closes', async ({ editor: e }) => {
  await e.open(BANK);
  await e.button('Zoom in').click();
  await e.page.waitForTimeout(500);
  const before = await view(e);
  await change(e, 'AWS');
  await expect(panel(e)).toBeVisible();
  expect(near(await view(e), before)).toBe(true);
  await all(e).click();
  await expect(all(e)).toBeHidden();
  expect(near(await view(e), before)).toBe(true);
  await panel(e).getByRole('button', { name: 'Close' }).click();
  await e.page.waitForTimeout(400);
  expect(near(await view(e), before)).toBe(true);
});

const HELD = 'x = bigtable "Events"\na = database "A" "" "Oracle"\nb = database "B" "" "Oracle"\nc = database "C" "" "Oracle"\n';
const overview = async e => {
  await e.page.waitForTimeout(400);
  expect(new URL(e.page.url()).hash).not.toMatch(/bank|backend/);
};

for (const [name, button, left] of [
  ['Change all', e => all(e), 1],
  ['Change anyway', e => anyway(e, 'A'), 3],
  ['Keep', e => keep(e, 'A'), 3],
])
  test(`a double click on ${name} answers once, and a later click works`, { tag: '@browsers' }, async ({ editor: e }) => {
    await openEmpty(e, HELD);
    await change(e, 'AWS');
    const view0 = await view(e);
    await button(e).dblclick();
    await e.page.waitForTimeout(400);
    // Change anyway and Keep take one line out, and the next box still waits
    await expect(rows(e)).toHaveCount(left);
    if (name !== 'Change all') await expect(anyway(e, 'B')).toBeVisible();
    expect(near(await view(e), view0)).toBe(true);
    await e.page.waitForTimeout(600);
    await go(e, 'Events').click();
    await expect.poll(async () => near(await view(e), view0)).toBe(false);
  });

for (const [width, height] of [
  [1280, 800],
  [390, 844],
])
  test(`what is left of a press on Change all opens no level, at ${width}x${height}`, { tag: '@browsers' }, async ({ editor: e }) => {
    await e.page.setViewportSize({ width, height });
    await e.open(BANK);
    await e.page.locator('#screen-diagram').click();
    await change(e, 'AWS');
    await all(e).dblclick();
    await expect(all(e)).toBeHidden();
    await overview(e);
    await e.page.keyboard.press('Control+z');
    await expect(rows(e)).toHaveCount(5);
    // the elements of this step are inside the bank, and undo goes there
    await expect(e.page).toHaveURL(/#n-bank$/);
    await e.page.goBack();
    await overview(e);
    // Enter held down
    await all(e).focus();
    await e.page.keyboard.down('Enter');
    await e.page.keyboard.down('Enter');
    await e.page.keyboard.down('Enter');
    await e.page.keyboard.up('Enter');
    await expect(go(e, 'Fraud Score')).toBeFocused();
    await overview(e);
    await e.page.keyboard.press('Enter');
    await expect(e.page).toHaveURL(/#.*bank/);
  });

test('with too little room beside the panel, the view stays', async ({ editor: e }) => {
  await e.open(BANK);
  await e.page.locator('#screen-both').click();
  await e.enter('Digital Bank');
  await e.page.setViewportSize({ width: 700, height: 500 });
  await e.page.waitForTimeout(300);
  await e.page.keyboard.press('Shift+1');
  await e.page.waitForTimeout(500);
  const before = await view(e);
  await change(e, 'AWS');
  await expect(panel(e)).toBeVisible();
  expect(near(await view(e), before)).toBe(true);
});

for (const [width, height] of [
  [390, 844],
  [1280, 800],
])
  test(`Properties closes when the panel opens with nothing changed, at ${width}x${height}`, { tag: '@browsers' }, async ({
    editor: e,
  }) => {
    await e.page.setViewportSize({ width, height });
    await openEmpty(e, 'a = database "A" "" "Oracle"\n');
    await e.page.locator('#screen-diagram').click();
    await e.useSelect();
    await e.box('A').click();
    await expect(e.panel).toBeVisible();
    await change(e, 'AWS');
    await expect(panel(e)).toBeFocused();
    await expect(e.panel).toBeHidden();
    // nothing over the button, and the drawing is fitted beside the panel
    await all(e).click({ trial: true });
    await expect.poll(() => allShow(e)).toBe(true);
  });

// ---------- to Cloud-agnostic
const AGNOSTIC = 'Cloud-agnostic';
const back = e => e.page.locator('#change-cloud-back');
// one that does not come back, one that does, and two held by the name of a product, one of them inside a box
const PRODUCTS = `title "Shop"
jobs = eks "Jobs" "Runs the jobs" "Java"
api = fargate "API" "" "Go"
photos = s3 "Photos" "Of the products" "S3"
backend = system "Backend" {
  search = ec2 "Search" "" "Amazon EC2"
}
api -> jobs "Asks" "HTTP"
`;
const NEUTRAL = PRODUCTS.replace('eks "Jobs"', 'service "Jobs"').replace('fargate', 'service');
const ANSWERED = NEUTRAL.replace('s3 "Photos" "Of the products" "S3"', 'files "Photos" "Of the products"').replace(
  'ec2 "Search" "" "Amazon EC2"',
  'service "Search" ""',
);

test('to Cloud-agnostic only the types change, and the panel says that the way back is not exact', { tag: '@browsers' }, async ({
  editor: e,
}) => {
  await openEmpty(e, PRODUCTS);
  await change(e, AGNOSTIC);
  await expect(e.code).toHaveValue(NEUTRAL);
  await expect(e.page.locator('#cloud')).toHaveAccessibleName('Toolbar types: Cloud-agnostic');
  await expect(e.page.locator('#toolbar [data-kind="service"]')).toBeVisible();
  await expect(panel(e)).toBeFocused();
  await expect(panel(e)).toHaveAccessibleName('Change to Cloud-agnostic');
  await expect(counts(e)).toHaveText('2 elements changed · 1 approximate · 2 not changed');
  await expect(back(e)).toHaveText('The way back is not exact: some elements would return as another type.');
  await expect(panel(e)).toHaveAccessibleDescription(/1 approximate.*The way back is not exact/);
  await expect(rows(e)).toHaveCount(3);
  await expect(go(e, 'Jobs')).toContainText('EKS → Service');
  await expect(go(e, 'Jobs')).toContainText('Back in AWS, it would be Fargate');
  await expect(go(e, 'Photos')).toContainText('Not changed: the technology says “S3”');
  await expect(go(e, 'Search')).toContainText('Overview / Backend');
  await e.page.keyboard.press('Control+z');
  await expect(e.code).toHaveValue(PRODUCTS);
  await expect(panel(e)).toBeHidden();
});

test('to Cloud-agnostic, Change all takes the names of the products out in one step, and tells what would not come back', async ({
  editor: e,
}) => {
  await openEmpty(e, PRODUCTS);
  await change(e, AGNOSTIC);
  // by the keyboard, with the result spoken and the focus on what is left
  await e.page.keyboard.press('Tab');
  await e.page.keyboard.press('Tab');
  await expect(all(e)).toBeFocused();
  await e.page.keyboard.press('Enter');
  await expect(e.code).toHaveValue(ANSWERED);
  await expect(said(e)).toHaveText('4 elements changed · 2 approximate · 0 not changed');
  await expect(rows(e)).toHaveCount(2);
  await expect(go(e, 'Jobs')).toBeFocused();
  await expect(go(e, 'Search')).toContainText('Back in AWS, it would be Fargate');
  await e.page.keyboard.press('Control+z');
  await expect(e.code).toHaveValue(NEUTRAL);
  await expect(rows(e)).toHaveCount(3);
  // one by one
  await anyway(e, 'Photos').click();
  await expect(row(e, 'Photos')).toHaveCount(0);
  await keep(e, 'Search').click();
  await expect(rows(e)).toHaveCount(1);
  await expect(e.code).toHaveValue(NEUTRAL.replace('s3 "Photos" "Of the products" "S3"', 'files "Photos" "Of the products"'));
  // the way back, as it was said
  await change(e, 'AWS');
  await expect(e.code).toHaveValue(/jobs = fargate "Jobs" "Runs the jobs" "Java"\napi = fargate /);
  await expect(back(e)).toBeHidden();
});

test('to Cloud-agnostic, a double click on Change all answers once and opens no level', { tag: '@browsers' }, async ({ editor: e }) => {
  await openEmpty(e, PRODUCTS);
  await change(e, AGNOSTIC);
  const before = await view(e);
  await all(e).dblclick();
  await expect(e.code).toHaveValue(ANSWERED);
  await expect(rows(e)).toHaveCount(2);
  expect(near(await view(e), before)).toBe(true);
  await e.page.keyboard.press('Control+z');
  await expect(e.code).toHaveValue(NEUTRAL);
});

test('to Cloud-agnostic with every way back exact there is only a notice, and with no product there is nothing to change', async ({
  editor: e,
}) => {
  await openEmpty(e, SURE);
  await change(e, AGNOSTIC);
  await expect(e.toast).toHaveText('2 elements changed to Cloud-agnostic.');
  await expect(panel(e)).toBeHidden();
  const neutral = SURE.replace('cloudrun', 'service').replace('cloudsql', 'database');
  await expect(e.code).toHaveValue(neutral);
  await change(e, AGNOSTIC);
  await expect(e.toast).toHaveText('Nothing to change to Cloud-agnostic.');
  await expect(e.code).toHaveValue(neutral);
  await change(e, 'GCP');
  await expect(e.code).toHaveValue(SURE);
});

for (const cloud of ['AWS', 'Azure', 'GCP'])
  test(`the digital bank goes to ${cloud} and comes back to Cloud-agnostic`, async ({ editor: e }) => {
    await e.open(BANK);
    await change(e, cloud);
    await all(e).click();
    await expect(all(e)).toBeHidden();
    const there = await e.text();
    // every type as before, but a worker, which runs where a service does
    const types = text => [...text.matchAll(/^\s*\w+ = (\w+)/gm)].map(m => m[1].replace('worker', 'service'));
    expect(types(there)).not.toEqual(types(BANK));
    await change(e, AGNOSTIC);
    expect(types(await e.text())).toEqual(types(BANK));
    await expect(panel(e)).toBeHidden();
    await e.page.keyboard.press('Control+z');
    await expect(e.code).toHaveValue(there);
  });

for (const [language, title, name, text] of [
  ['en', 'Change to Cloud-agnostic', AGNOSTIC, 'The way back is not exact: some elements would return as another type.'],
  ['pt', 'Troca para Agnóstico de nuvem', 'Agnóstico de nuvem', 'A volta não é exata: alguns elementos voltariam com outro tipo.'],
])
  for (const [width, height] of [
    [390, 844],
    [1280, 800],
  ])
    test(`Cloud-agnostic fits in every list, in ${language}, at ${width}x${height}`, { tag: '@browsers' }, async ({ editor: e }) => {
      const { page } = e;
      await page.setViewportSize({ width, height });
      await openEmpty(e, PRODUCTS);
      await page.locator('#screen-diagram').click();
      await page.evaluate(l => document.querySelector(`[data-language=${l}]`).click(), language);
      // all of a text inside its element and the window
      const isWhole = async place => {
        await expect(place).toBeInViewport({ ratio: 1 });
        expect(await place.evaluate(n => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
      };
      await page.locator('#menu-button').click();
      await option(e).click();
      const first = page.locator('#change-cloud-menu [data-change-cloud]').first();
      await expect(first).toHaveText(name);
      await isWhole(first);
      await first.click();
      await expect(panel(e)).toHaveAccessibleName(title);
      await expect(back(e)).toHaveText(text);
      for (const part of ['#change-cloud', '#change-cloud-title', '#change-cloud-counts', '#change-cloud-back', '#change-cloud-all', '#change-cloud-close'])
        await isWhole(page.locator(part));
      expect(await page.locator('#change-cloud-list').evaluate(n => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
      // the drawing beside the panel, or over it
      await expect.poll(() => allShow(e)).toBe(true);
      await page.locator('#change-cloud-close').click();
      await page.locator('#toolbar [data-tool=more]').click();
      await expect(page.locator('#types-list h3').first()).toHaveText(name);
      await isWhole(page.locator('#types-list h3').first());
    });

const BACK = ' The way back is not exact: some elements would return as another type.';
const described = (e, text) => expect(panel(e)).toHaveAccessibleDescription(text);

for (const [name, text, cloud, description] of [
  ['to a cloud', 'a = bigtable "A"\nb = cloudrun "B"\n', 'AWS', '2 elements changed · 1 approximate · 0 not changed'],
  ['with nothing changed yet', 'a = s3 "A" "" "S3"\n', AGNOSTIC, '0 elements changed · 0 approximate · 1 not changed'],
  ['with a box that would not come back', 'a = eks "A"\n', AGNOSTIC, '1 element changed · 1 approximate · 0 not changed' + BACK],
])
  test(`the description of the panel says what is on the screen: ${name}`, { tag: '@browsers' }, async ({ editor: e }) => {
    await openEmpty(e, text);
    await change(e, cloud);
    await described(e, description);
  });

test('the description of the panel follows the answers, the language and another change', { tag: '@browsers' }, async ({ editor: e }) => {
  await openEmpty(e, 'a = ec2 "A" "" "EC2"\nb = s3 "B" "" "S3"\n');
  await change(e, AGNOSTIC);
  await described(e, '0 elements changed · 0 approximate · 2 not changed');
  await keep(e, 'B').click();
  await described(e, '0 elements changed · 0 approximate · 2 not changed');
  await anyway(e, 'A').click();
  await described(e, '1 element changed · 1 approximate · 1 not changed' + BACK);
  const language = l => e.page.evaluate(l => document.querySelector(`[data-language=${l}]`).click(), l);
  await language('pt');
  await described(e, '1 elemento mudou · 1 aproximado · 1 não mudou A volta não é exata: alguns elementos voltariam com outro tipo.');
  await language('en');
  await e.page.keyboard.press('Control+z');
  await described(e, '0 elements changed · 0 approximate · 2 not changed');
  await language('pt');
  await described(e, '0 elementos mudaram · 0 aproximados · 2 não mudaram');
  await language('en');
  // the panel again, for the same change, and Change all
  await change(e, AGNOSTIC);
  await all(e).click();
  await described(e, '2 elements changed · 1 approximate · 0 not changed' + BACK);
  // and for a cloud, with the panel still open
  await e.write('a = bigtable "A"\n');
  await change(e, 'AWS');
  await described(e, '1 element changed · 1 approximate · 0 not changed');
});
