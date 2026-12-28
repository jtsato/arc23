// Change cloud: the option of the Menu, the notice and the panel with what to check.
import { test, expect, handFrames } from '../../helpers.js';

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

test('the Menu has Change cloud, with an icon and the three clouds', async ({ editor: e }) => {
  await openEmpty(e, SURE);
  await menu(e);
  await expect(option(e)).toHaveText('Change the cloud of the drawing');
  await expect(option(e).locator('svg')).toBeVisible();
  await expect(option(e)).toBeEnabled();
  await option(e).click();
  await expect(e.page.locator('#change-cloud-menu [data-change-cloud]')).toHaveText(['GCP', 'AWS', 'Azure']);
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
  async ({ editor: e, browserName }) => {
    await openEmpty(e, SURE);
    const typed = SURE + 'extra = lambda "Extra"\n';
    // In Chromium the Menu is used while the text still waits for its drawing, and the change has to keep it as a step.
    // In the other browsers the clicks are slower and the drawing may come first: what was typed less than 900 ms after
    // the last change then joins it in one step of Undo, so there this timer lets that time go by
    if (browserName !== 'chromium') await e.page.evaluate(() => new Promise(r => setTimeout(r, 900)));
    await e.code.fill(typed);
    await change(e, 'AWS');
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
  await e.page.clock.runFor(500);
  await change(e, 'AWS');
  await expect(e.toast).toHaveText('2 boxes changed to AWS.');
  await expect(panel(e)).toBeHidden();
  await e.page.clock.runFor(5000);
  await expect(e.toast).toBeHidden();
});

test('the panel counts and lists each box to check, and never blocks the screen', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  await expect(panel(e)).toBeVisible();
  await expect(panel(e)).toBeFocused();
  await expect(counts(e)).toHaveText('1 box changed · 1 approximate · 2 not changed');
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
  await expect(counts(e)).toHaveText('2 boxes changed · 1 approximate · 1 not changed');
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
  await expect(counts(e)).toHaveText('1 box changed · 1 approximate · 2 not changed');
  expect(await e.text()).toBe(changed);
});

test('with only held boxes, the panel stays open and Change anyway can be undone', async ({ editor: e }) => {
  const text = 'a = database "A" "" "Oracle"\n';
  await openEmpty(e, text);
  await change(e, 'GCP');
  await expect(counts(e)).toHaveText('0 boxes changed · 0 approximate · 1 not changed');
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
  await expect(e.page.locator('#change-cloud-menu').getByRole('menuitem', { name: 'GCP' })).toBeFocused();
  await e.page.keyboard.press('ArrowDown');
  await e.page.keyboard.press('Enter');
  await expect(panel(e)).toBeFocused();
  // Close, then the first line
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
  await expect(counts(e)).toHaveText('1 caixa mudou · 1 aproximada · 2 não mudaram');
  await expect(go(e, 'Jobs')).toContainText('Serviço → Fargate');
  await expect(go(e, 'Jobs')).toContainText('a tecnologia diz “GKE”');
  await expect(row(e, 'Jobs').getByRole('button', { name: 'Trocar mesmo assim' })).toBeVisible();
  await expect(row(e, 'Jobs').getByRole('button', { name: 'Manter' })).toBeVisible();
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
    await expect(counts(e)).toHaveText('0 boxes changed · 0 approximate · 1 not changed');
    await anyway(e, 'Assistant').click();
    await expect(e.code).toHaveValue(`a = ${kind} "Assistant" ""\n`);
    await expect(counts(e)).toHaveText('1 box changed · 1 approximate · 0 not changed');
    await expect(rows(e)).toHaveCount(1);
    await expect(go(e, 'Assistant')).toContainText(`AI model → ${product}`);
    await expect(go(e, 'Assistant')).toContainText('Approximate');
    await expect(row(e, 'Assistant').getByRole('button')).toHaveCount(1);
    await expect(go(e, 'Assistant')).toBeFocused();
    await e.page.keyboard.press('Control+z');
    await expect(anyway(e, 'Assistant')).toBeVisible();
    await expect(counts(e)).toHaveText('0 boxes changed · 0 approximate · 1 not changed');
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
    await expect(counts(e)).toHaveText('1 box changed · 1 approximate · 1 not changed');
  });

test('an approximate line goes away when the type was changed by hand', async ({ editor: e }) => {
  await openEmpty(e, MIXED);
  await change(e, 'AWS');
  await e.write((await e.text()).replace('dynamodb', 'redshift'));
  await expect(row(e, 'Events')).toHaveCount(0);
  await expect(counts(e)).toHaveText('1 box changed · 0 approximate · 2 not changed');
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
  await expect(counts(e)).toHaveText(/^1 box changed/);
  await e.write('a = fargate "Jobs" "" "Java"\n');
  await expect(counts(e)).toHaveText(/^1 box changed/);
});
