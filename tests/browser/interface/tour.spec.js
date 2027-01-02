// The tour of the first visit: when it opens, its steps, how it closes, and that it leaves nothing behind.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, model, TOOL } from '../../helpers.js';

const URL_ = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  PHONE = { width: 390, height: 760 },
  SHOP = `title "Shop"

client = person "Client"
shop = system "Shop" {
  site = web "Site"
  orders = service "Orders" {
    api = component "API"
  }
  site -> orders "sends"
}
client -> shop.site "buys"
`;

// as a person who comes for the first time
test.use({ tourSeen: false });

const tour = page => page.locator('#tour'),
  card = page => page.locator('#tour .card'),
  title = page => page.locator('#tour-title'),
  next = page => page.locator('#tour-next'),
  back = page => page.locator('#tour-back'),
  holes = page => page.locator('#tour .hole:visible'),
  styleOf = page => page.locator('#style-menu [aria-checked=true]').getAttribute('data-style'),
  pressed = page => page.locator('#screen-modes [aria-pressed=true]').getAttribute('id'),
  TITLES = ['Create and connect', 'Look inside', 'Diagram as code', 'Choose the style that suits you best'];

const open = async (page, { local = {}, session = {}, url = URL_ } = {}) => {
  await page.addInitScript(
    ([local, session]) => {
      if (sessionStorage.getItem('test')) return;
      for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value);
      for (const [key, value] of Object.entries(session)) sessionStorage.setItem(key, value);
      if (Object.keys(local).length) sessionStorage.setItem('test', 'set');
    },
    [local, session],
  );
  await page.goto(url);
};
// with a drawing of the person, the tour is only in the Menu
const withDrawing = (page, text, more = {}) => open(page, { local: { 'desenhos-v1': JSON.stringify([{ i: 'mine', t: text, n: 'architecture.arc', q: 1 }]), ...more } });
const fromMenu = async page => {
  await page.locator('#menu-button').click();
  await page.locator('#menu-tour').click();
  await expect(tour(page)).toBeVisible();
};
const goTo = async (page, step) => {
  for (let i = 0; i <= step; i++) await next(page).click();
  await expect(title(page)).toHaveText(TITLES[step]);
};
const settled = page => page.evaluate(() => new Promise(r => setTimeout(r, 300)));

// all that the tour may not leave changed
const look = async page => {
  await settled(page);
  return page.evaluate(() => ({
    text: document.querySelector('#source').value,
    local: { ...localStorage },
    session: { ...sessionStorage },
    steps: Arc23.editor.undoStack.length,
    undo: [document.querySelector('#undo').disabled, document.querySelector('#redo').disabled],
    view: document.querySelector('#drawing').getAttribute('viewBox').split(' ').map(v => +(+v).toFixed(3)),
    zoom: document.querySelector('#zoom-level').textContent,
    levels: document.querySelector('#levels').innerText,
    hash: location.hash,
    main: document.querySelector('main').className,
    width: document.querySelector('main').style.getPropertyValue('--code-width'),
    style: document.querySelector('#style-button').getAttribute('aria-label'),
    drawn: document.querySelector('#drawing').innerHTML,
    panel: [document.querySelector('#panel').hidden, document.querySelector('#panel').innerText],
    scroll: document.querySelector('#source').scrollTop,
    caret: [document.querySelector('#source').selectionStart, document.querySelector('#source').selectionEnd],
    lit: document.querySelectorAll('.lit').length,
  }));
};
const area = async locator => {
  const b = await locator.boundingBox();
  return [b.x, b.y, b.x + b.width, b.y + b.height];
};
const touches = (a, b) => a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1;
const holds = (a, b) => a[0] <= b[0] + 1 && a[1] <= b[1] + 1 && a[2] >= b[2] - 1 && a[3] >= b[3] - 1;

test('the first visit opens the welcome, only with the keyboard it goes to the end, and a reload does not show it again', { tag: '@browsers' }, async ({
  editor,
}) => {
  const { page } = editor;
  await open(page);
  const dialog = page.getByRole('dialog', { name: 'Welcome to Arc23' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription("Draw your solution's architecture, from the big picture to the details. See how in 4 steps.");
  await expect(next(page)).toBeFocused();
  await expect(next(page)).toHaveText('See how it works');
  await expect(back(page)).toHaveText('Not now');
  const before = await look(page);
  // the arrows, and Tab that stays in the card, both ways
  for (const [i, name] of TITLES.entries()) {
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('dialog', { name })).toBeVisible();
    await expect(page.locator('#tour-count')).toHaveText(`Step ${i + 1} of 4.`);
    const buttons = await card(page).getByRole('button').count();
    expect(buttons).toBe([2, 3, 3, 6][i]);
    const seen = new Set();
    for (const key of ['Tab', 'Shift+Tab'])
      for (let k = 0; k < buttons; k++) {
        await page.keyboard.press(key);
        seen.add(await page.evaluate(() => (document.activeElement.closest('#tour .card') ? document.activeElement.textContent || document.activeElement.id : 'outside')));
      }
    expect(seen.size).toBe(buttons);
    expect(seen.has('outside')).toBe(false);
    await next(page).focus();
  }
  await page.keyboard.press('ArrowLeft');
  await expect(title(page)).toHaveText(TITLES[2]);
  await page.keyboard.press('Shift+Tab');
  await expect(back(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText(TITLES[1]);
  await next(page).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  await expect(tour(page)).toBeHidden();
  await expect(page.locator('#menu-button')).toBeFocused();
  expect(await look(page)).toEqual(before);
  expect(before.local).toEqual({ 'tour-v1': 'seen' });
  await page.reload();
  await expect(editor.box('User')).toBeVisible();
  await settled(page);
  await expect(tour(page)).toBeHidden();
  // nor in another tab
  const other = await page.context().newPage();
  await other.goto(URL_);
  await settled(other);
  await expect(other.locator('#tour')).toBeHidden();
});

for (const [how, close] of [
  ['Not now', page => back(page).click()],
  ['Esc', page => page.keyboard.press('Escape')],
])
  test(`${how} closes the welcome, and counts as seen`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await open(page);
    await expect(tour(page)).toBeVisible();
    await close(page);
    await expect(tour(page)).toBeHidden();
    await expect(page.locator('#menu-button')).toBeFocused();
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await settled(page);
    await expect(tour(page)).toBeHidden();
  });

for (const [what, saved] of [
  ['a drawing', { local: { 'desenhos-v1': JSON.stringify([{ i: 'mine', t: SHOP, n: 'architecture.arc', q: 1 }]) } }],
  ['the theme', { local: { 'tema-v1': 'light' } }],
  ['the arrows of a style', { local: { 'c4-arrows-v1': 'curved' } }],
  ['the drawing of the tab', { session: { 'desenho-v1': 'start' } }],
  ['a level in the address', { url: URL_ + '#n-main' }],
])
  test(`it does not open by itself with ${what}`, async ({ editor }) => {
    const { page } = editor;
    await open(page, saved);
    await settled(page);
    await expect(tour(page)).toBeHidden();
    // and nothing says that it was seen
    expect(await page.evaluate(() => localStorage.getItem('tour-v1'))).toBeNull();
  });

test('a page that loads again and finds the storage empty, as may happen on Linux, is not a first visit', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await open(page);
  await page.keyboard.press('Escape');
  await expect(tour(page)).toBeHidden();
  await page.evaluate(() => (localStorage.clear(), sessionStorage.clear()));
  await page.reload();
  await expect(editor.box('User')).toBeVisible();
  await settled(page);
  await expect(tour(page)).toBeHidden();
});

test('it does not open by itself over a drawing that came with the page', async ({ editor }) => {
  const { page } = editor;
  await page.addInitScript(t => (window.claude = { hot: { data: { t, n: 'architecture.arc', level: '' } } }), SHOP);
  await page.goto(URL_);
  await expect(editor.box('Shop')).toBeVisible();
  await settled(page);
  await expect(tour(page)).toBeHidden();
});

for (const [what, script] of [
  [
    'blocked',
    () => {
      for (const name of ['localStorage', 'sessionStorage'])
        Object.defineProperty(window, name, {
          get() {
            throw new DOMException('blocked', 'SecurityError');
          },
        });
    },
  ],
  [
    'full',
    () => {
      Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    },
  ],
])
  test(`with the storage ${what} it is only in the Menu, with no error`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await page.addInitScript(script);
    await page.goto(URL_);
    await expect(editor.box('User')).toBeVisible();
    await settled(page);
    await expect(tour(page)).toBeHidden();
    await fromMenu(page);
    await goTo(page, 3);
    await next(page).click();
    await expect(tour(page)).toBeHidden();
  });

const SCREENS = [
  ['a computer', { width: 1280, height: 800 }],
  ['a phone', PHONE],
  ['the narrowest phone', { width: 320, height: 568 }],
  ['a phone lying down', { width: 844, height: 390 }],
  ['a small phone lying down', { width: 667, height: 375 }],
];
// the texts of the last ones are wider, as with another font or a longer text
const WIDER = '#tour .card, #tour button, .code { letter-spacing: 0.07em !important; }';
for (const [name, viewport, css] of [...SCREENS, ...SCREENS.map(([name, viewport]) => [name + ', with wider texts', viewport, WIDER])])
  for (const language of ['en', 'pt'])
    test(`on ${name}, in ${language}, the card is whole and does not cover what each step shows`, async ({ editor }) => {
      const { page } = editor;
      await page.setViewportSize(viewport);
      // the language is a choice that is saved, so the tour is the one of the Menu
      await open(page, { local: { 'language-v1': language } });
      if (css) await page.addStyleTag({ content: css });
      await fromMenu(page);
      const { width, height } = viewport,
        whole = async () => {
          const a = await area(card(page));
          expect(a[0]).toBeGreaterThanOrEqual(0);
          expect(a[1]).toBeGreaterThanOrEqual(0);
          expect(a[2]).toBeLessThanOrEqual(width);
          expect(a[3]).toBeLessThanOrEqual(height);
          expect(await card(page).evaluate(e => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight])).toEqual([0, 0]);
          for (const b of await card(page).getByRole('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(40);
          return a;
        };
      await whole();
      await expect(holes(page)).toHaveCount(0);
      await next(page).click();

      // the toolbar, from the arrow to the three dots, in one opening
      let a = await whole(),
        hole = await area(holes(page));
      for (const tool of ['connect', 'more']) expect(holds(hole, await area(page.locator(`#toolbar [data-tool=${tool}]`)))).toBe(true);
      expect(touches(hole, await area(page.locator('#toolbar [data-tool=select]')))).toBe(false);
      expect(touches(a, hole)).toBe(false);

      await next(page).click();
      a = await whole();
      hole = await area(holes(page));
      expect(holds(hole, await area(editor.box('My system').locator('.hit')))).toBe(true);
      expect(touches(a, hole)).toBe(false);

      await next(page).click();
      a = await whole();
      const lit = page.locator('#highlight .lit');
      await expect(lit).toHaveText(['user = person "User" "Uses the system"', 'main = system "My system" "What it solves" {']);
      const narrow = width <= 860;
      await expect(page.locator('#code-panel')).toBeVisible();
      await expect(editor.drawing).toBeVisible({ visible: !narrow });
      await expect(holes(page)).toHaveCount(narrow ? 1 : 3);
      const panel = await area(page.locator('#source'));
      for (const line of await lit.all()) {
        const text = await line.evaluate(l => {
          const range = document.createRange();
          range.selectNodeContents(l);
          const r = range.getBoundingClientRect();
          return [r.left, r.top, r.right, r.bottom];
        });
        expect(holds(panel, text)).toBe(true);
        expect(touches(a, text)).toBe(false);
      }
      if (!narrow)
        for (const [i, box] of ['User', 'My system'].entries()) {
          hole = await area(holes(page).nth(i + 1));
          expect(holds(hole, await area(editor.box(box).locator('.hit')))).toBe(true);
          expect(touches(a, hole)).toBe(false);
        }

      await next(page).click();
      a = await whole();
      await expect(page.locator('#highlight .lit')).toHaveCount(0);
      hole = await area(holes(page));
      expect(holds(hole, await area(page.locator('#style-button')))).toBe(true);
      expect(touches(a, hole)).toBe(false);
      if (width >= 700) expect(a[1] - hole[3]).toBeLessThan(20);
      await next(page).click();
      await expect(tour(page)).toBeHidden();
    });

test('in Portuguese, the texts are the ones asked for', async ({ editor }) => {
  const { page } = editor;
  await open(page, { local: { 'language-v1': 'pt' } });
  await fromMenu(page);
  const read = async () => [await title(page).innerText(), await page.locator('#tour-text').innerText()];
  expect(await read()).toEqual(['Bem-vindo ao Arc23', 'Desenhe a arquitetura da solução, da visão geral ao detalhe. Veja como em 4 passos.']);
  await expect(back(page)).toHaveText('Agora não');
  await expect(next(page)).toHaveText('Ver como funciona');
  for (const step of [
    ['Crie e conecte', 'Clique em um tipo para adicionar elementos e use a seta para ligá-los.'],
    ['Expanda o interior', 'Alguns elementos guardam os seus detalhes. Clique em “Abrir” para entrar e Esc para voltar.'],
    ['Diagrama com código', 'O código e o desenho evoluem de forma integrada: qualquer alteração em um se reflete no outro.'],
    ['Escolha o estilo que mais se adapta a você', 'Esboço, Modelo C4 ou C4 clássico. Altere quando quiser, na barra superior.'],
  ]) {
    await next(page).click();
    expect(await read()).toEqual(step);
  }
  await expect(page.locator('#tour-styles button')).toHaveText(['Esboço', 'Modelo C4', 'Clássico']);
});

test.describe('with the finger', () => {
  test.use({ viewport: PHONE, hasTouch: true });
  test('the step of the inside says how to go back without keys', async ({ browser }) => {
    const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, reducedMotion: 'reduce', locale: 'pt-BR' }),
      page = await context.newPage();
    await page.goto(URL_);
    await next(page).tap();
    await next(page).tap();
    await expect(page.locator('#tour-text')).toHaveText(
      'Alguns elementos guardam os seus detalhes. Toque em “Abrir” para entrar e no título, na barra superior, para voltar.',
    );
    await context.close();
  });

  for (const language of ['pt', 'en'])
    test(`the title that it speaks of stays in sight, also on the narrowest phone, in ${language}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', locale: language }),
        page = await context.newPage();
      await page.goto(URL_);
      const view = () => page.locator('#drawing').getAttribute('viewBox'),
        before = await view();
      await next(page).tap();
      await next(page).tap();
      const a = await area(card(page)),
        hole = await area(holes(page));
      expect(touches(a, await area(page.locator('#levels .level-step')))).toBe(false);
      expect(touches(a, hole)).toBe(false);
      expect(touches(hole, await area(page.locator('#toolbar')))).toBe(false);
      expect(holds(hole, await area(page.locator('#drawing .n[data-id=main] .hit')))).toBe(true);
      await back(page).tap();
      expect(await view()).toBe(before);
      await next(page).tap();
      await page.keyboard.press('Escape');
      expect(await view()).toBe(before);
      await context.close();
    });
});

for (const theme of ['light', 'dark'])
  test(`every text of the tour has contrast in the ${theme} theme`, async ({ editor }) => {
    const { page } = editor;
    await open(page, { local: { 'tema-v1': theme } });
    await fromMenu(page);
    const worst = () =>
      page.evaluate(() => {
        const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
          rgb = color => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            return [...context.getImageData(0, 0, 1, 1).data];
          },
          light = c => c.slice(0, 3).reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0),
          behind = e => {
            for (; e; e = e.parentElement) {
              const c = rgb(getComputedStyle(e).backgroundColor);
              if (c[3]) return c;
            }
          };
        return Math.min(
          ...[...document.querySelectorAll('#tour .card :is(h2, p, button), #highlight .lit, #highlight .lit span')]
            .filter(e => e.checkVisibility() && e.textContent.trim())
            .map(e => {
              const [a, b] = [light(rgb(getComputedStyle(e).color)), light(behind(e))].sort((a, b) => b - a);
              return (a + 0.05) / (b + 0.05);
            }),
        );
      });
    expect(await worst()).toBeGreaterThanOrEqual(4.5);
    for (let i = 0; i < 4; i++) {
      await next(page).click();
      expect(await worst(), TITLES[i]).toBeGreaterThanOrEqual(4.5);
    }
  });

// a state that a person may have, with all that must come back
for (const [name, viewport, more, prepare] of [
  ['the code hidden', undefined, { 'screen-mode-v1': 'diagram' }],
  ['only the code, scrolled', undefined, { 'screen-mode-v1': 'code' }, page => page.locator('#source').evaluate(e => (e.scrollTop = 200))],
  ['another style, width of the code and zoom', undefined, { 'estilo-v1': 'c4', 'largura-v1': '30' }, async page => {
    await page.locator('#zoom-in').click();
    await page.locator('#zoom-in').click();
  }],
  ['a level open and an element selected', undefined, {}, async (page, editor) => {
    await editor.enter('Shop');
    await editor.select('Orders');
  }],
  ['a phone, with an element selected', PHONE, {}, (page, editor) => editor.select('Shop')],
  ['a phone, side by side', PHONE, { 'screen-mode-v1': 'both' }],
])
  test(`nothing is left changed after it, with ${name}`, async ({ editor }) => {
    const { page } = editor,
      text = SHOP + '\n// a comment\n'.repeat(60);
    if (viewport) await page.setViewportSize(viewport);
    await withDrawing(page, text, more);
    await prepare?.(page, editor);
    const before = await look(page);
    // each way out, from each step
    for (const step of [-1, 0, 1, 2, 3])
      for (const way of ['Escape', 'X']) {
        if (step < 0 && way === 'X') continue;
        await fromMenu(page);
        await goTo(page, step).catch(e => {
          if (step >= 0) throw e;
        });
        if (step === 3) await page.locator('#tour-styles button').last().click();
        if (way === 'X') await page.getByRole('button', { name: 'Close the tour' }).click();
        else await page.keyboard.press('Escape');
        await expect(tour(page)).toBeHidden();
        await expect(page.locator('#menu-button')).toBeFocused();
        expect(await look(page), `step ${step}, ${way}`).toEqual(before);
      }
  });

for (const step of [2, 3])
  test(`closing the page in the middle of step ${step + 1} saves nothing of it`, async ({ editor }) => {
    const { page } = editor;
    await withDrawing(page, SHOP, { 'screen-mode-v1': 'diagram', 'estilo-v1': 'c4' });
    const before = await look(page);
    await fromMenu(page);
    await goTo(page, step);
    if (step === 3) {
      await page.locator('#tour-styles button').first().click();
      expect(await styleOf(page)).toBe('sketch');
    } else expect(await pressed(page)).toBe('screen-both');
    await page.reload();
    await expect(editor.box('Shop')).toBeVisible();
    expect(await look(page)).toEqual(before);
  });

test('a page that is replaced in the middle of the styles goes on with the one of the person', async ({ editor }) => {
  const { page } = editor;
  await page.addInitScript(() => (window.claude = { hot: { snapshot: f => (window.snapshot_ = f) } }));
  await withDrawing(page, SHOP);
  await fromMenu(page);
  await goTo(page, 3);
  await page.locator('#tour-styles button').last().click();
  expect(await styleOf(page)).toBe('c4-classic');
  expect(await page.evaluate(() => window.snapshot_().style)).toBe('sketch');
});

test.describe('the round of the styles', () => {
  const start = async (page, style) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.clock.install();
    await withDrawing(page, SHOP, { 'estilo-v1': style });
    await fromMenu(page);
    // from here on only runFor moves the clock: each style lasts 3 s, and the time that the test itself takes is not of it
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60_000));
    await goTo(page, 3);
  };
  for (const [style, ...round] of [
    ['sketch', 'c4', 'c4-classic', 'sketch'],
    ['c4', 'c4-classic', 'sketch', 'c4'],
    ['c4-classic', 'sketch', 'c4', 'c4-classic'],
  ])
    test(`from ${style}, it goes once through the others, and back`, async ({ editor }) => {
      const { page } = editor;
      await start(page, style);
      for (const [i, now] of round.entries()) {
        await page.clock.runFor(2500);
        expect(await styleOf(page)).toBe(round[i - 1] ?? style);
        await page.clock.runFor(600);
        expect(await styleOf(page)).toBe(now);
        await expect(page.locator('#tour-styles [aria-pressed=true]')).toHaveAttribute('data-tour-style', now);
        // the focus stays where it was
        await expect(next(page)).toBeFocused();
      }
      await page.clock.runFor(20_000);
      expect(await styleOf(page)).toBe(style);
    });

  test('a click on a style stops it, and leaving the step ends it', async ({ editor }) => {
    const { page } = editor;
    await start(page, 'sketch');
    await page.locator('#tour-styles button', { hasText: 'Classic' }).click();
    await expect(page.locator('#tour-styles button', { hasText: 'Classic' })).toBeFocused();
    expect(await styleOf(page)).toBe('c4-classic');
    await page.clock.runFor(20_000);
    expect(await styleOf(page)).toBe('c4-classic');
    // back to the step before, and out of the tour, in the middle of a round
    await back(page).click();
    expect(await styleOf(page)).toBe('sketch');
    await page.clock.runFor(20_000);
    expect(await styleOf(page)).toBe('sketch');
    await next(page).click();
    await page.clock.runFor(3100);
    expect(await styleOf(page)).toBe('c4');
    await page.keyboard.press('Escape');
    expect(await styleOf(page)).toBe('sketch');
    await page.clock.runFor(20_000);
    expect(await styleOf(page)).toBe('sketch');
    expect(await page.evaluate(() => localStorage.getItem('estilo-v1'))).toBe('sketch');
  });

  test('with less motion asked for, it does not change by itself', async ({ editor }) => {
    const { page } = editor;
    await start(page, 'sketch');
    await back(page).click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await next(page).click();
    await page.clock.runFor(20_000);
    expect(await styleOf(page)).toBe('sketch');
    await page.locator('#tour-styles button').nth(1).click();
    expect(await styleOf(page)).toBe('c4');
  });
});

// Back and Forward of the browser change the level behind the tour: it closes, and the screen is as without it
for (const [name, viewport, mode] of [
  ['a computer', { width: 1280, height: 800 }, 'diagram'],
  ['a phone', PHONE, 'diagram'],
])
  for (const [way, step] of [
    ['goBack', -1],
    ['goBack', 0],
    ['goBack', 1],
    ['goBack', 2],
    ['goBack', 3],
    ['goForward', 1],
  ])
    test(`${way} on ${name}, in the step ${step + 1}, closes it, and the level is the one of the browser`, { tag: step === 2 ? '@browsers' : [] }, async ({ editor }) => {
      const { page } = editor,
        // the same way with the tour and without it
        travel = async withTour => {
          await editor.enter('Shop');
          if (way === 'goForward') await page.goBack();
          // the view of the person, which is not the one of the level
          for (let i = 0; i < 2; i++) await page.keyboard.press('Control+=');
          if (withTour) {
            await fromMenu(page);
            for (let i = 0; i <= step; i++) await next(page).click();
            if (step === 3) await page.locator('#tour-styles button').last().click();
          }
          await page[way]();
          await expect(tour(page)).toBeHidden();
          await expect(page.locator('#levels [aria-current]')).toHaveText(way === 'goBack' ? 'Store' : 'Shop');
          const { session, ...seen } = await look(page);
          return seen;
        };
      await page.setViewportSize(viewport);
      await withDrawing(page, SHOP.replace('title "Shop"', 'title "Store"'), { 'screen-mode-v1': mode });
      const plain = await travel(false);
      // another address, or the page would not open again
      await page.goto(URL_ + '?again');
      const after = await travel(true);
      expect(after).toEqual(plain);
      // and it opens again, on that level
      await fromMenu(page);
      await goTo(page, 3);
    });

test('a level that changes behind it by something else closes it at the next step', async ({ editor }) => {
  const { page } = editor;
  await withDrawing(page, SHOP, { 'screen-mode-v1': 'diagram' });
  await fromMenu(page);
  await goTo(page, 2);
  await page.evaluate(() => Arc23.editor.goTo('shop'));
  await next(page).click();
  await expect(tour(page)).toBeHidden();
  expect(await editor.level()).toBe('Overview > Shop');
  expect(await pressed(page)).toBe('screen-diagram');
  await settled(page);
  const seen = await editor.drawing.getAttribute('viewBox');
  await page.keyboard.press('Shift+Digit1');
  await settled(page);
  expect(await editor.drawing.getAttribute('viewBox')).toBe(seen);
});

for (const size of [
  { width: 844, height: 390 },
  { width: 667, height: 375 },
  PHONE,
])
  test(`a word with a hyphen stays in one line, at ${size.width}`, async ({ editor }) => {
    const { page } = editor;
    await page.setViewportSize(size);
    await open(page, { local: { 'language-v1': 'pt' } });
    await fromMenu(page);
    await next(page).click();
    const lines = await page.locator('#tour-text').evaluate(p => {
      const nodes = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let n; (n = nodes.nextNode()); ) {
        const at = n.data.indexOf('ligá-los');
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(n, at);
        range.setEnd(n, at + 8);
        return new Set([...range.getClientRects()].map(r => Math.round(r.top))).size;
      }
    });
    expect(lines).toBe(1);
  });

test('the shortcuts, the clicks and the clipboard do nothing behind it', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await withDrawing(page, SHOP);
  const before = await look(page);
  await fromMenu(page);
  await next(page).click();
  for (const key of ['h', 'l', 'a', 'Delete', 'Control+z', 'Control+b', 'Control+k', 'Shift+Digit1', '?', 'g', 'ArrowDown']) await page.keyboard.press(key);
  await expect(title(page)).toHaveText(TITLES[0]);
  // on the cover, and in the opening
  const [x, y, right, bottom] = await area(page.locator('#toolbar [data-tool=more]'));
  await page.mouse.click((x + right) / 2, (y + bottom) / 2);
  await page.mouse.dblclick(...(([x, y, right, bottom]) => [(x + right) / 2, (y + bottom) / 2])(await area(editor.box('Shop'))));
  await expect(tour(page)).toBeVisible();
  await expect(page.locator('#types')).toBeHidden();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page.locator('#toolbar [aria-pressed=true]')).toHaveAttribute('data-tool', 'select');
  await page.keyboard.press('Escape');
  expect(await look(page)).toEqual(before);
});

test('the Menu has it after the manual, with the element of the drawing that is on the screen', async ({ editor }) => {
  const { page } = editor;
  await withDrawing(page, SHOP);
  await editor.enter('Shop');
  await page.locator('#menu-button').click();
  await expect(page.locator('#menu-manual + #menu-tour')).toHaveText('See how it works');
  await page.keyboard.press('Escape');
  await fromMenu(page);
  await goTo(page, 1);
  expect(holds(await area(holes(page)), await area(editor.box('Orders').locator('.hit')))).toBe(true);
});

test('an element out of the screen comes to it for its step', async ({ editor }) => {
  const { page } = editor;
  await withDrawing(page, SHOP);
  for (let i = 0; i < 6; i++) await page.locator('#zoom-in').click();
  const before = await look(page);
  await fromMenu(page);
  await goTo(page, 1);
  const box = await area(editor.box('Shop').locator('.hit'));
  expect(holds(await area(editor.drawing), box)).toBe(true);
  expect(holds(await area(holes(page)), box)).toBe(true);
  await page.keyboard.press('Escape');
  expect(await look(page)).toEqual(before);
});

for (const [what, text, shown] of [
  ['an empty drawing', '', [0, 3]],
  ['no element with an inside', 'title "Flat"\na = system "A"\nb = system "B"\n', [0, 2, 3]],
  ['an error in the code', 'shop = system "Shop"\nshop -> nobody "asks"', [0, 3]],
])
  test(`with ${what}, a step with nothing to show is left out, and the count follows`, async ({ editor }) => {
    const { page } = editor;
    await withDrawing(page, text);
    await settled(page);
    await settled(page);
    await fromMenu(page);
    await expect(page.locator('#tour-text')).toContainText(`See how in ${shown.length} steps.`);
    for (const [i, step] of shown.entries()) {
      await next(page).click();
      await expect(title(page)).toHaveText(TITLES[step]);
      await expect(page.locator('#tour-count')).toHaveText(`Step ${i + 1} of ${shown.length}.`);
      await expect(page.locator('#tour .dots i')).toHaveCount(shown.length);
      await expect(back(page)).toBeVisible({ visible: i > 0 });
    }
    await expect(next(page)).toHaveText('Start');
    await back(page).click();
    await expect(title(page)).toHaveText(TITLES[shown.at(-2)]);
  });

test('the lines of a long code come to the screen, and only for their step', async ({ editor }) => {
  const { page } = editor;
  await page.setViewportSize(PHONE);
  await withDrawing(page, '// a comment\n'.repeat(80) + model('store'), { 'screen-mode-v1': 'code' });
  const before = await look(page);
  await fromMenu(page);
  await goTo(page, 2);
  const lit = page.locator('#highlight .lit'),
    panel = await area(page.locator('#source')),
    a = await area(card(page));
  await expect(lit).toHaveCount(2);
  for (const line of await lit.all()) {
    expect(holds(panel, await area(line))).toBe(true);
    expect(touches(a, await area(line))).toBe(false);
  }
  await page.keyboard.press('Escape');
  expect(await look(page)).toEqual(before);
});

test('a phone that turns with it open keeps the card and the opening in their places', async ({ editor }) => {
  const { page } = editor;
  await page.setViewportSize({ width: 600, height: 960 });
  await open(page);
  for (const step of [0, 1, 2, 3]) {
    await next(page).click();
    for (const size of [
      { width: 960, height: 600 },
      { width: 600, height: 960 },
    ]) {
      await page.setViewportSize(size);
      await settled(page);
      const a = await area(card(page)),
        hole = await area(holes(page).first()),
        part = [page.locator('#toolbar [data-tool=more]'), editor.box('My system').locator('.hit'), page.locator('#format'), page.locator('#style-button')][step];
      expect(a[0] >= 0 && a[1] >= 0 && a[2] <= size.width && a[3] <= size.height, `step ${step + 1}`).toBe(true);
      expect(holds(hole, await area(part)), `step ${step + 1}`).toBe(true);
      await expect(holes(page)).toHaveCount(step === 2 && size.width > 860 ? 3 : 1);
    }
  }
  // the screen mode that nobody chose is the drawing only, at any width, as without the tour
  await page.setViewportSize({ width: 960, height: 600 });
  await settled(page);
  await next(page).click();
  expect(await pressed(page)).toBe('screen-diagram');
});

test('on a first visit there is only the drawing, and the code comes beside it just for its step', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor,
    shows = async code => {
      await expect(page.locator('#code-panel')).toBeVisible({ visible: code });
      await expect(editor.drawing).toBeVisible();
      await expect(page.locator('#highlight .lit')).toHaveCount(code ? 2 : 0);
      expect(await pressed(page)).toBe(code ? 'screen-both' : 'screen-diagram');
    };
  await open(page);
  await expect(tour(page)).toBeVisible();
  await shows(false);
  const before = await look(page);
  for (const step of [0, 1, 2, 3]) {
    await next(page).click();
    await expect(title(page)).toHaveText(TITLES[step]);
    await shows(step === 2);
  }
  for (const step of [2, 1, 2, 3]) {
    await (step === 1 || (await title(page).innerText()) === TITLES[3] ? back(page) : next(page)).click();
    await expect(title(page)).toHaveText(TITLES[step]);
    await shows(step === 2);
  }
  await next(page).click();
  await expect(tour(page)).toBeHidden();
  await shows(false);
  // with the drawing fitted as before, and no screen mode saved
  expect(await look(page)).toEqual(before);
  expect(before.local).toEqual({ 'tour-v1': 'seen' });
});

for (const [name, viewport] of [
  ['a computer', undefined],
  ['a phone', PHONE],
])
  test(`closing it at any step on ${name} leaves only the drawing`, async ({ editor }) => {
    const { page } = editor;
    if (viewport) await page.setViewportSize(viewport);
    await open(page);
    await page.keyboard.press('Escape');
    await expect(tour(page)).toBeHidden();
    const before = await look(page);
    expect(await pressed(page)).toBe('screen-diagram');
    for (const step of [0, 1, 2, 3]) {
      await fromMenu(page);
      await goTo(page, step);
      await page.keyboard.press('Escape');
      await expect(tour(page)).toBeHidden();
      await expect(page.locator('#code-panel')).toBeHidden();
      expect(await look(page), `step ${step + 1}`).toEqual(before);
    }
  });

test('who chose the code beside the drawing has it in every step, and after', async ({ editor }) => {
  const { page } = editor;
  await open(page, { local: { 'screen-mode-v1': 'both' } });
  await fromMenu(page);
  for (let step = -1; step < 4; step++) {
    expect(await pressed(page)).toBe('screen-both');
    await next(page).click();
  }
  await expect(tour(page)).toBeHidden();
  expect(await pressed(page)).toBe('screen-both');
});
