// Composition: from the model to the placed scene, and from it to a complete SVG.
(Arc23 => {
  const {
    escapeXml,
    themesOf,
    c4Type,
    themeColors,
    buildView,
    layout,
    possibleBoxes,
    paintSketch,
    c4Title,
    paintC4,
    sketchLegend,
    c4Legend,
    FONT_CSS,
    C4_CURVED,
  } = Arc23;

  // Picks horizontal or vertical: whichever is larger in an area of width w and height h
  const paint = (scene, model, level, interactive) =>
    (scene.style === 'c4' ? paintC4 : paintSketch)(scene, model, level, interactive);

  const VERSION = '44, 2026-12-25';

  const STYLES = ['sketch', 'c4', 'c4-classic'],
    baseStyle = style => (style === 'c4-classic' ? 'c4' : style);

  // what layout() needs to know of a level
  function viewOf(model, level, style) {
    const view = buildView(model, level);
    view.level = level;
    view.style = baseStyle(style);
    view.title = level ? model.nodes.get(level).title : '';
    // how wide the title of the frame is, so that the arrows and it stay apart
    if (level) {
      const n = model.nodes.get(level);
      // with nothing inside, the frame has no title to keep the arrows away from, and does not grow for one
      view.titleWidth = view.nodes.every(i => i.ext)
        ? 0
        : view.style === 'c4'
          ? Math.max(n.title.length * 10, (c4Type(model, n).length + (n.tech ? n.tech.length + 4 : 2)) * 6.4)
          : n.title.length * 12 + 12;
    }
    {
      const visible = i => view.nodes.some(n => n.id === i);
      view.hints = model.hints
        .filter(d => d.scope === level && visible(d.x) && visible(d.y))
        .map(d => ({ ...d, ys: d.ys.filter(visible) }));
    }
    return view;
  }

  // Where the boxes of a level with loose ones may be, without drawing any arrow. null if there is no loose box
  const boxesMayBe = (model, level, direction, style) =>
    possibleBoxes(viewOf(model, level, style), (model.directions.get(level) || direction) === 'horizontal');

  // Composes a level for any size of screen: gives (w, h) => scene. The size only counts to pick the direction and to place
  // a box with no connection outside the frame, so otherwise each layout is made once. curved says if the arrows of C4
  // are curved; without it, colors.js does
  function composer(model, level, direction = 'auto', style = 'sketch', theme, onlyBoxes = false, curved = C4_CURVED) {
    const view = viewOf(model, level, style),
      finish = scene => {
        // a level with nothing inside draws its own box, which is not one of scene.nodes: the legend counts it
        scene.levelBox = level && view.nodes.every(n => n.ext) ? { id: level, kind: model.nodes.get(level).kind } : null;
        scene.lost = view.lost;
        scene.wholeOnly = view.wholeOnly;
        scene.style = view.style;
        scene.curved = curved;
        scene.theme = themesOf(style).includes(theme) ? theme : themesOf(style)[0];
        if (style !== view.style) scene.variant = style;
        return scene;
      };
    direction = model.directions.get(level) || direction;
    // to pick the direction it takes the bounds, which only the complete drawing has
    view.onlyBoxes = onlyBoxes && direction !== 'auto';
    view.curved = curved;
    const made = new Map();
    return (w = 1200, h = 750) => {
      const make = horizontal => {
          if (made.has(horizontal)) return made.get(horizontal);
          const sized = { ...view, w, h },
            scene = layout(sized, horizontal);
          if (!sized.usedSize) made.set(horizontal, scene);
          return scene;
        },
        k = s => Math.min(w / s.bounds[2], h / s.bounds[3]);
      if (direction !== 'auto') return finish(make(direction === 'horizontal'));
      const a = make(true),
        b = make(false);
      return finish(k(a) * 1.1 >= k(b) ? a : b);
    };
  }

  // onlyBoxes is for the attempts of the editor: the boxes are where the complete drawing puts them, and the rest may be missing
  const compose = (model, level, w, h, direction, style, theme, onlyBoxes, curved) =>
    composer(model, level, direction, style, theme, onlyBoxes, curved)(w, h);

  const levelsOf = model => ['', ...[...model.nodes.values()].filter(n => n.kids).map(n => n.id)];

  const C4_FONT = "system-ui,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

  // What the image says, for who listens to it: the boxes and each arrow, read as in the model
  function describe(scene, model, level) {
    const titleOf = id => model.nodes.get(id).title,
      // the sentence of an arrow goes in the middle of another: only a word such as "API" keeps its capital letter
      inline = s => (/^\p{Lu}(?!\p{Lu})/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s),
      inner = scene.nodes.filter(n => !n.ext).map(n => n.title),
      // an arrow that groups several connections becomes one sentence for each
      sentences = scene.edges.flatMap(e =>
        e.rels.map(r => {
          const how = [r.tech, r.dash && 'asynchronous'].filter(Boolean).join(', ');
          return `${titleOf(e.a)} ${inline(r.label) || 'connects to'} ${titleOf(e.b)}${how && ` (${how})`}.`;
        }),
      );
    return [
      `${level ? titleOf(level) + ' contains' : 'Shows'}: ${inner.join(', ') || 'nothing yet'}.`,
      ...new Set(sentences),
    ].join(' ');
  }

  // Complete, standalone SVG of a level, with the font embedded
  function renderSvg(model, level, direction = 'auto', style = 'sketch', theme, curved) {
    const scene = compose(model, level, 1200, 750, direction, style, theme, false, curved),
      isC4 = scene.style === 'c4',
      [x, y, w0, h0] = scene.bounds.map(v => +v.toFixed(1)),
      w = isC4 ? Math.max(w0, 560) : w0,
      [legend, legendHeight] = isC4
        ? c4Legend(scene, model, level, x, y + h0, w)
        : sketchLegend(scene, model, x, y + h0, w),
      h = h0 + legendHeight;
    const title = isC4 ? c4Title(model, level) : level ? model.nodes.get(level).title : model.title || 'Overview';
    const description = describe(scene, model, level);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${Math.round(w)}" height="${Math.round(h)}" role="img" aria-label="${escapeXml(title)}" aria-description="${escapeXml(description)}" font-family="${isC4 ? C4_FONT : "'Comic Relief','Comic Sans MS',sans-serif"}">
<!-- generated by arc23: do not edit, change the .arc file -->
<title>${escapeXml(title)}</title><desc>${escapeXml(description)}</desc>${isC4 ? '' : `<style>${FONT_CSS}</style>`}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${themeColors(scene).background}"/>
${paint(scene, model, level, false)}${legend}
</svg>
`;
  }

  Object.assign(Arc23, { compose, composer, boxesMayBe, levelsOf, paint, renderSvg, STYLES, VERSION });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
