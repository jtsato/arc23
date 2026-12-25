// Colors: reads colors.js, checks it and builds the tones of each theme.
(Arc23 => {
  const { ICONS, KIND_COLORS, PRODUCTS } = Arc23;

  for (const k in PRODUCTS) {
    ICONS[k] = PRODUCTS[k][2];
    KIND_COLORS[k] = PRODUCTS[k][1];
  }

  const CONFIG =
    typeof COLORS !== 'undefined'
      ? COLORS
      : typeof require === 'function'
        ? (() => {
            try {
              return require('../colors.js');
            } catch (e) {
              if (e.code === 'MODULE_NOT_FOUND') return {};
              throw e;
            }
          })()
        : {};

  // [dark background, Excalidraw, white background]; Excalidraw inverts its own in dark mode.
  // The tones were picked together, so that people with any kind of color blindness can tell the ones that show side by side
  // apart, and the text in them stays readable. A test measures both
  const PALETTE = {
    blue: ['#6db2ff', '#0e67f6', '#0e67f6'],
    pink: ['#c969b4', '#890078', '#890078'],
    green: ['#4ea62b', '#005b3b', '#005b3b'],
    orange: ['#ffb350', '#ac5c10', '#ac5c10'],
    red: ['#fd8082', '#a80001', '#a80001'],
    purple: ['#9579fe', '#6612bd', '#6612bd'],
    cyan: ['#13dedb', '#29777d', '#29777d'],
    yellow: ['#ffec57', '#6f5310', '#6f5310'],
    gray: ['#a2adb3', '#363e4b', '#363e4b'],
  };

  // the message in English, for the command line, and its key and values, for the screen
  const warnings = [],
    warningDetails = [],
    warn = (key, m, values) => {
      warnings.push(m);
      warningDetails.push({ key, values, m });
    },
    DEFAULTS = {
      sketch: {
        people: 'cyan',
        entry: 'blue',
        compute: 'pink',
        data: 'green',
        messaging: 'orange',
        component: 'purple',
        external: 'red',
        support: 'gray',
      },
      c4: { person: 'green', system: 'blue', externals: ['red', 'orange', 'purple', 'cyan', 'pink'] },
    };

  const luminance = h =>
    [1, 3, 5]
      .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);

  // lightens or darkens a color until it reads well on the background
  const makeReadable = (h, dark) => {
    const f = luminance(dark ? '#17171a' : '#ffffff');
    for (let i = 0; i < 40; i++) {
      const a = luminance(h);
      if ((Math.max(a, f) + 0.05) / (Math.min(a, f) + 0.05) >= 4.5) break;
      h =
        '#' +
        [1, 3, 5]
          .map(i => {
            const v = parseInt(h.slice(i, i + 2), 16);
            return Math.round(v + ((dark ? 255 : 0) - v) * 0.08)
              .toString(16)
              .padStart(2, '0');
          })
          .join('');
    }
    return h;
  };

  const resolveColor = (v, where, fallback) => {
    if (typeof v === 'string') {
      const k = v.trim().toLowerCase();
      if (Object.hasOwn(PALETTE, k)) return PALETTE[k];
      if (/^#[0-9a-f]{6}$/.test(k)) return [makeReadable(k, true), makeReadable(k, false), makeReadable(k, false)];
    }
    const colors = Object.keys(PALETTE).join(', ');
    warn('warning.notColor', `colors.js: "${v}" in ${where} is not a color. Use ${colors} or a code like #0a7d5c`, {
      value: v,
      where,
      colors,
    });
    return PALETTE[fallback];
  };

  const warnUnknownKeys = (o, known, where) =>
    Object.keys(o || {}).forEach(k => {
      if (known.includes(k)) return;
      // a long list is the one of the types
      if (known.length > 12)
        return warn('warning.unknownType', `colors.js: unknown "${k}" in ${where}. Use a type from the editor list`, {
          name: k,
          where,
        });
      const list = known.join(', ');
      warn('warning.unknownKey', `colors.js: unknown "${k}" in ${where}. Use ${list}`, { name: k, where, known: list });
    });

  // classic, darkC4 and drawio are now part of the product; an old colors.js that has them is still valid
  warnUnknownKeys(CONFIG, ['sketch', 'c4', 'c4Arrows', 'roles', 'experiments'], 'COLORS');

  const c4Arrows = CONFIG.c4Arrows ?? 'straight';
  if (!['straight', 'curved'].includes(c4Arrows))
    warn('warning.c4Arrows', `colors.js: c4Arrows is 'straight' or 'curved', not "${c4Arrows}"`, { value: c4Arrows });

  warnUnknownKeys(CONFIG.experiments, ['centerArrows', 'classic', 'darkC4', 'drawio'], 'experiments');

  warnUnknownKeys(CONFIG.sketch, Object.keys(DEFAULTS.sketch), 'sketch');

  warnUnknownKeys(CONFIG.c4, Object.keys(DEFAULTS.c4), 'c4');

  warnUnknownKeys(CONFIG.roles, Object.keys(ICONS), 'roles');

  const KIND_ROLES = { ...KIND_COLORS };

  for (const [k, p] of Object.entries(CONFIG.roles || {}))
    if (Object.hasOwn(ICONS, k)) {
      if (Object.hasOwn(DEFAULTS.sketch, p)) KIND_ROLES[k] = p;
      else {
        const roles = Object.keys(DEFAULTS.sketch).join(', ');
        warn('warning.notRole', `colors.js: "${p}" is not a role. Use ${roles}`, { value: p, roles });
      }
    }

  const ROLE_COLORS = Object.fromEntries(
    Object.entries(DEFAULTS.sketch).map(([p, d]) => [p, resolveColor(CONFIG.sketch?.[p] ?? d, `sketch.${p}`, d)]),
  );

  for (const k in KIND_COLORS) KIND_COLORS[k] = ROLE_COLORS[KIND_ROLES[k]];

  const MESSAGE_COLORS = ROLE_COLORS.messaging;

  const c4Externals = CONFIG.c4?.externals,
    C4_EXTERNAL_COLORS = (Array.isArray(c4Externals) && c4Externals.length ? c4Externals : DEFAULTS.c4.externals).map(
      (v, i) => resolveColor(v, 'c4.externals', DEFAULTS.c4.externals[i % 5]),
    );

  const C4_PERSON_COLORS = resolveColor(CONFIG.c4?.person ?? 'green', 'c4.person', 'green'),
    C4_SYSTEM_COLORS = resolveColor(CONFIG.c4?.system ?? 'blue', 'c4.system', 'blue');

  if (c4Externals !== undefined && !(Array.isArray(c4Externals) && c4Externals.length))
    warn('warning.externalsList', "colors.js: c4.externals must be a list, like ['red', 'purple']");

  // ---------- themes: what changes from one background to the other. tone is the position in PALETTE; the first theme is the default of the style
  const SKETCH_THEMES = {
    dark: {
      tone: 0,
      background: '#121212',
      box: '#17171a',
      text: '#f2f2f2',
      muted: '#a3a3a8',
      line: '#dcdcdc',
      label: '#cfcfd4',
    },
    light: {
      tone: 2,
      background: '#ffffff',
      box: '#fafafa',
      text: '#1b1b1f',
      muted: '#5d5d68',
      line: '#4a4a52',
      label: '#3d3d45',
    },
  };

  const C4_THEMES = {
    light: { tone: 2, background: '#ffffff', line: '#4a4a4a', label: '#333333', gray: '#666666' },
    dark: { tone: 0, background: '#121212', line: '#b4b4bc', label: '#e2e2e6', gray: '#9a9aa3' },
  };

  const themesOf = style => Object.keys(style === 'sketch' ? SKETCH_THEMES : C4_THEMES),
    themeColors = scene => (scene.style === 'c4' ? C4_THEMES : SKETCH_THEMES)[scene.theme];

  const ROLE_NAMES = {
    people: 'People',
    entry: 'Entry',
    compute: 'Compute',
    data: 'Data',
    messaging: 'Messaging',
    component: 'Component',
    external: 'External',
    support: 'Support',
  };

  Object.assign(Arc23, {
    KIND_ROLES,
    ROLE_COLORS,
    MESSAGE_COLORS,
    C4_EXTERNAL_COLORS,
    C4_PERSON_COLORS,
    C4_SYSTEM_COLORS,
    themesOf,
    EXPERIMENTS: CONFIG.experiments || {},
    C4_CURVED: c4Arrows === 'curved',
    themeColors,
    ROLE_NAMES,
    warnings,
    warningDetails,
    warn,
  });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
