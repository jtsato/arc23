// The top bar of the page.
(Arc23 => {
  const { editor, escapeXml, interfaceIcon, lineIcon } = Arc23;

  const {
    state,
    $,
    THEME_ICONS,
    kindIcon,
    t,
  } = editor;

  // The name of the drawing and the path of levels come first in the bar, then the names of the styles, then the logo.
  // The styles show their names, and the logo shows, only if that does not change the height of the bar, nor wrap or cut
  // the name and the path. It starts from the icons alone and no logo, so the result depends only on what there is now,
  // and all is measured before the screen is painted again
  const fitBar = () => {
    const logo = $('logo'),
      styles = $('styles'),
      measure = () => [
        document.querySelector('header').offsetHeight,
        ...[$('levels'), ...$('levels').querySelectorAll('.level-step')].flatMap(e => [e.offsetHeight, e.scrollWidth - e.clientWidth]),
        document.documentElement.scrollWidth,
      ],
      // the first measure is the height of the bar, which stays; the others may not grow
      worseThan = least => measure().some((v, i) => (i ? v > least[i] : v !== least[i])),
      // what goes past the window has no way to be reached, and another part as wide would hide it from the measure
      past = () =>
        [...document.querySelectorAll('header button')].some(
          e => e.checkVisibility() && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1,
        );
    // the logo out of the flow, where it keeps the focus
    logo.hidden = false;
    logo.style.position = 'absolute';
    styles.classList.add('icons');
    const icons = measure();
    styles.classList.remove('icons');
    styles.classList.toggle('icons', worseThan(icons) || past());
    const without = measure();
    logo.style.position = '';
    logo.hidden = worseThan(without) || past();
  };
  addEventListener('resize', fitBar);

  // The top bar: the style in use, the title of the drawing and the path of the levels. It comes before the drawing, which
  // has the room that the bar leaves
  function showBar() {
    const styleItem = document.querySelector(`#style-menu [data-style="${state.style}"]`),
      styleButton = $('style-button');
    if (styleItem && styleButton) {
      document.querySelectorAll('#style-menu [data-style]').forEach(b => b.setAttribute('aria-checked', b === styleItem));
      const current = styleButton.querySelector('.style-current');
      current.replaceChildren(styleItem.querySelector('svg').cloneNode(true), document.createTextNode(styleItem.querySelector('span').textContent));
      styleButton.title = styleItem.title;
      styleButton.setAttribute('aria-label', t('bar.styles') + ': ' + styleItem.querySelector('span').textContent);
    }
    const path = state.level ? state.level.split('.') : [];
    // from here on the model says what the title is: translating the page does not write over it
    delete $('title').dataset.i18n;
    $('title').textContent = state.model.title || t('bar.untitled');
    const diagramName = state.model.title || t('bar.untitled'),
      diagramIcon = lineIcon('house', 1.6),
      parent = id => id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '',
      siblings = state.level ? [...state.model.nodes.values()].filter(n => parent(n.id) === parent(state.level) && n.kids > 0) : [],
      steps = ['', ...path.map((_, i) => path.slice(0, i + 1).join('.'))];
    $('levels').innerHTML = steps.map(p => {
      const node = p && state.model.nodes.get(p),
        name = escapeXml(node ? node.title : diagramName),
        icon = node ? kindIcon(node.kind) : diagramIcon,
        label = node ? name : escapeXml(t('bar.overview') + ': ' + diagramName),
        current = p === state.level,
        trigger = `<button type="button" class="level-step" data-level="${escapeXml(p)}" aria-label="${label}" title="${label}"${current ? ' aria-current="page"' : ''}>${icon}<span>${name}</span></button>`;
      if (!current || siblings.length < 2) return trigger;
      const items = siblings.map(n => `<button type="button" role="menuitemradio" tabindex="-1" data-sibling="${escapeXml(n.id)}" aria-checked="${n.id === p}">${kindIcon(n.kind)}<span>${escapeXml(n.title)}</span></button>`).join('');
      return `<span class="level-current">${trigger}<button type="button" class="level-more" aria-label="${escapeXml(t('bar.siblings'))}" aria-haspopup="menu" aria-expanded="false" aria-controls="level-menu">${interfaceIcon('chevron')}</button><span id="level-menu" class="float" role="menu" aria-label="${escapeXml(t('bar.siblings'))}" hidden>${items}</span></span>`;
    }).join('<i aria-hidden="true">/</i>');
    // the button that goes up. On the Overview there is nowhere to go, and it does not take the focus with it
    const up = $('up-level');
    if (!state.level && document.activeElement === up) editor.setLevelByKeys(true);
    up.hidden = !state.level;
    fitBar();
  }

  function showTheme() {
    // the page follows the theme of the drawing (base.css), and the icon shows it
    document.documentElement.dataset.theme = state.theme;
    $('theme').innerHTML = THEME_ICONS[state.theme];
    $('theme').title = t(state.theme === 'dark' ? 'theme.toLight' : 'theme.toDark');
    $('theme').ariaLabel = $('theme').title;
  }

  Object.assign(editor, { showBar, showTheme });
})(globalThis.Arc23);
