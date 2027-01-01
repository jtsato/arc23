// Composition: from the model to the placed scene, and from it to a complete SVG.
(Arc23 => {
  const {
    escapeXml,
    STYLE_LIST,
    themeColors,
    buildView,
    landscapeHints,
    frameOwner,
    layout,
    arrowsToOutlines,
    possibleBoxes,
    drawnLegend,
  } = Arc23;

  // Picks horizontal or vertical: whichever is larger in an area of width w and height h
  const paint = (scene, model, level, interactive) =>
    scene.style.paint(scene, model, level, interactive);

  // the styles, by name, in the order of the menu and of the command line, and the one that a new drawing has
  STYLE_LIST.sort((a, b) => a.place - b.place);
  const STYLES = STYLE_LIST.map(s => s.id),
    DEFAULT_STYLE = STYLE_LIST.find(s => s.isDefault).id,
    styleOf = id => STYLE_LIST.find(s => s.id === id) ?? styleOf(DEFAULT_STYLE),
    themesOf = id => Object.keys(styleOf(id).themes);

  // what layout() needs to know of a level
  function viewOf(model, level, style) {
    const view = buildView(model, level);
    view.level = level;
    // layout() places everything with all of them, and then takes away the repeated ones
    view.wholeEdges = view.allWhole;
    view.style = styleOf(style);
    // The frame with nothing inside is the one around a single box, which layout() takes away at the end: the first box
    // that the person adds goes there, and the frame stays as it is. No element can have its id: the parser refuses a name
    // that starts with _
    if (view.empty) view.nodes.unshift({ id: level + '._', ext: 0, kind: 'service', title: '', description: '', tech: '', kids: 0 });
    const owner = frameOwner(model, level);
    // domains are only for the level where their boxes are
    if (!level && model.domains.length) view.domains = model.domains;
    // an open component is a box alone, with its title in it
    view.title = view.alone ? '' : (owner?.title ?? '');
    // how wide the title of the frame is, so that the arrows and it stay apart
    if (owner) {
      view.titleWidth = view.alone ? 0 : view.style.frame.title.width(model, owner);
      // the same with no title: the room of what the style writes with it, such as its type
      view.underTitle = view.style.frame.title.width(model, { ...owner, title: '' });
    }
    {
      const visible = i => view.nodes.some(n => n.id === i);
      const written = (view.landscape ? landscapeHints(model) : model.hints).filter(d => d.scope === level);
      // who has a position in this level, or gives one, even when the other box of it is not here
      view.placed = new Set(written.flatMap(d => [d.x, d.y, ...d.ys]));
      view.hints = written
        .filter(d => visible(d.x) && visible(d.y))
        .map(d => ({ ...d, ys: d.ys.filter(visible) }));
    }
    return view;
  }

  // Where the boxes of a level with loose ones may be, without drawing any arrow. null if there is no loose box
  const boxesMayBe = (model, level, direction, style) =>
    possibleBoxes(viewOf(model, level, style), (model.directions.get(level) || direction) === 'horizontal');

  // Composes a level for any size of screen: gives (w, h) => scene. The size only counts to pick the direction and to place
  // a box with no connection outside the frame, so otherwise each layout is made once. curved says if the arrows are
  // curved, in a style that gives the choice; without it, the style does, from colors.js
  function composer(model, level, direction = 'auto', style = DEFAULT_STYLE, theme, onlyBoxes = false, curved, quick = false) {
    const view = viewOf(model, level, style),
      { choice } = view.style.arrows,
      { outlineAt } = view.style.box,
      finished = new Map(),
      finish = scene => {
        scene.lost = view.lost;
        // with nothing inside, there is no box for these to be connected to
        scene.wholeOnly = view.empty ? [] : view.wholeOnly;
        scene.style = view.style;
        scene.curved = curved;
        scene.theme = themesOf(style).includes(theme) ? theme : themesOf(style)[0];
        if (!outlineAt || onlyBoxes || !scene.edges) return scene;
        // the editor asks for the same drawing again, for the size that the legend leaves
        if (finished.has(scene)) return finished.get(scene);
        // Only made when the arrows are asked for: who only measures takes the boxes, or the plain drawing. It is also for a
        // copy with shapes of its own: there the arrows and their texts are as the plain boxes ask
        let shown;
        const onScreen = () => (shown ??= arrowsToOutlines(scene, n => outlineAt(model, n)));
        finished.set(scene, {
          ...scene,
          plain: scene,
          get edges() {
            return onScreen().edges;
          },
          get labelBoxes() {
            return onScreen().labelBoxes;
          },
        });
        return finished.get(scene);
      };
    // the choice only counts in a style that gives it
    curved = !!choice && (curved ?? choice.curved);
    direction = model.directions.get(level) || direction;
    // to pick the direction it takes the bounds, which only the complete drawing has
    view.onlyBoxes = onlyBoxes && direction !== 'auto';
    view.curved = curved;
    view.quick = quick;
    const made = new Map();
    return (w = 1200, h = 750) => {
      const make = horizontal => {
          if (made.has(horizontal)) return made.get(horizontal);
          const sized = { ...view, w, h },
            scene = layout(sized, horizontal);
          if (!sized.usedSize) made.set(horizontal, scene);
          return scene;
        },
        k = ({ boxBounds, bounds }) => {
          const [, , width, height] = boxBounds ?? bounds;
          return Math.min(w / width, h / height);
        };
      if (direction !== 'auto') return finish(make(direction === 'horizontal'));
      const a = make(true),
        b = make(false);
      return finish(k(a) * 1.1 >= k(b) ? a : b);
    };
  }

  // onlyBoxes is for the attempts of the editor: the boxes are where the complete drawing puts them, and the rest may be missing.
  // But the outer ones may go a little further from the frame there, for the texts that the other arrows leave with no place
  // quick, only with onlyBoxes, puts the outer boxes of each side in its middle without asking if the arrows get worse: for who
  // compares many drawings, as the complete one may be different
  const compose = (model, level, w, h, direction, style, theme, onlyBoxes, curved, quick) =>
    composer(model, level, direction, style, theme, onlyBoxes, curved, quick)(w, h);

  const levelsOf = model => ['', ...[...model.nodes.values()].filter(n => n.kids).map(n => n.id)];

  // What the image says, for who listens to it: the boxes and each arrow, read as in the model
  function describe(scene, model, level) {
    const titleOf = id => model.nodes.get(id).title,
      // the sentence of an arrow goes in the middle of another: only a word such as "API" keeps its capital letter
      inline = s => (/^\p{Lu}(?!\p{Lu})/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s),
      inner = scene.nodes.filter(n => !level || !n.ext).map(n => n.title),
      // an arrow that groups several connections becomes one sentence for each
      sentences = scene.edges.flatMap(e =>
        e.rels.map(r => {
          const how = [r.tech, r.dash && 'asynchronous'].filter(Boolean).join(', ');
          return `${titleOf(e.a)} ${inline(r.label) || 'connects to'} ${titleOf(e.b)}${how && ` (${how})`}.`;
        }),
      );
    return [
      `${level && !scene.nodes.some(n => n.id === level) ? titleOf(level) + ' contains' : 'Shows'}: ${inner.join(', ') || 'nothing yet'}.`,
      ...(scene.domains ?? []).map(d => `Domain ${d.name}: ${d.ids.map(titleOf).join(', ')}.`),
      ...new Set(sentences),
    ].join(' ');
  }

  // Complete, standalone SVG of a level, with the font embedded
  function renderSvg(model, level, direction = 'auto', style = DEFAULT_STYLE, theme, curved) {
    const scene = compose(model, level, 1200, 750, direction, style, theme, false, curved),
      { font, css, title: titleOf } = scene.style.image,
      bounds = scene.bounds.map(v => +v.toFixed(1)),
      [x, y] = bounds,
      { svg: legend, width: w, height: h } = drawnLegend(scene, model, level, bounds);
    const title = titleOf(model, level);
    const description = describe(scene, model, level);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${Math.round(w)}" height="${Math.round(h)}" role="img" aria-label="${escapeXml(title)}" aria-description="${escapeXml(description)}" font-family="${font}">
<!-- generated by arc23: do not edit, change the .arc file -->
<title>${escapeXml(title)}</title><desc>${escapeXml(description)}</desc>${css && `<style>${css}</style>`}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${themeColors(scene).background}"/>
${paint(scene, model, level, false)}${legend}
</svg>
`;
  }

  Object.assign(Arc23, { compose, composer, boxesMayBe, levelsOf, paint, renderSvg, STYLES, DEFAULT_STYLE, styleOf, themesOf });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
