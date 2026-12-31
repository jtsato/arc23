// The C4 Model Classic style: C4 Model with the fixed colors of C4-PlantUML, by type, and a legend of bands.
(Arc23 => {
  const { C4_STYLE, c4Paints, c4Type, c4Title, imageTitle, shapeOf, hexagonReach, convertCloud } = Arc23;

  // fill, text and, in the dark theme, the color of the open frame
  const CLASSIC_COLORS = {
    Person: ['#08427b', '#ffffff'],
    'Software System': ['#1168bd', '#ffffff', '#5ea9ea'],
    Container: ['#438dd5', '#ffffff', '#6fb0ec'],
    Component: ['#85bbf0', '#10263d', '#85bbf0'],
    'External System': ['#7d7d7d', '#ffffff', '#a9acb8'],
  };

  // the outline of every box: it only shows in the dark theme
  const OUTLINE = '#ffffff';

  // the types that run a service: the generic one and the products that correspond to it in clouds/equivalences
  const services = new Map(),
    isService = kind => {
      if (!services.has(kind))
        services.set(
          kind,
          kind === 'service' || (shapeOf(kind) === 'service' && convertCloud(`a = ${kind} "A"`, '').changed[0]?.to === 'service'),
        );
      return services.get(kind);
    },
    // a service is a hexagon, as in the C4 library of draw.io; one inside another service is a component
    isContainer = (model, n) => c4Type(model, n) === 'Container',
    classicShape = (model, n) => (isService(n.kind) && isContainer(model, n) ? 'hexagon' : shapeOf(n.kind));

  // the names of the legend beside the drawing; the one in the images stays in English
  const CLASSIC_NAMES = {
    Person: 'legend.person',
    'Software System': 'legend.system',
    Container: 'legend.container',
    Component: 'legend.component',
    'External System': 'legend.externalSystem',
  };

  const classicPaints = (model, scene) => id => {
    // the company, around a System Landscape, is of no type of the legend
    if (!id) return c4Paints(model, scene)(id);
    const [a, b, c] = CLASSIC_COLORS[c4Type(model, model.nodes.get(id))];
    return { fill: a, stroke: OUTLINE, text: b, frame: scene.theme === 'dark' ? c : a };
  };

  // The legend of C4 Classic has all five types, always in this order, as in C4-PlantUML, with the colors of their boxes
  // and the color of the text in them.
  const classicLegend = () =>
    Object.entries(CLASSIC_COLORS).map(([name, [color, text]]) => ({ name, key: CLASSIC_NAMES[name], color, text }));

  // The title of the legend and the five types as stacked bands with their names inside. The size of the letters, bold, is
  // large enough for the minimum contrast of 3 with the white on the container blue and on the gray. The images and copies
  // stay in English.
  const CLASSIC_BAND = { size: 19, height: 28, gap: 2, padX: 10 };

  const boldTitle = (text, x, y, theme) => ({ type: 'text', x, y, size: 19, color: theme.label, text, bold: true });

  // the legend with its title at the height y; gives its parts, the width of the bands and where they end
  function bandParts(x, y, textWidth, theme) {
    const { size, height: h, gap, padX: pad } = CLASSIC_BAND,
      items = classicLegend(),
      w = Math.max(...items.map(i => textWidth(i.name, size))) + 2 * pad;
    let top = y + 18;
    const bands = items.map(({ name, color, text }) => {
      const band = { type: 'band', name, x, y: top, w, h, pad, size, color, textColor: text, text: name };
      top += h + gap;
      return band;
    });
    return { parts: [boldTitle('Legend', x, y, theme), ...bands], width: w, bottom: top - gap };
  }

  // the title of the drawing and, under it, the legend
  function classicParts(scene, model, level, x, y, w, textWidth, theme) {
    const { title, extra } = imageTitle(c4Title(model, level), x, y, w, theme),
      { parts, bottom } = bandParts(x + 20, y + 52 + extra, textWidth, theme);
    return { parts: [title, ...parts], height: bottom + 14 - y };
  }

  // the legend alone, for the right of a drawing, as in C4-PlantUML: its first line begins where the drawing does
  function classicBeside(textWidth, theme) {
    const { parts, width, bottom } = bandParts(20, 34, textWidth, theme);
    return { parts, width: width + 40, height: bottom + 20 };
  }

  (Arc23.STYLE_LIST ??= []).push({
    ...C4_STYLE,
    id: 'c4-classic',
    place: 3,
    name: { en: 'C4 Model Classic', pt: 'Modelo C4 clássico' },
    icon: 'boxes-filled',
    paints: classicPaints,
    shapeOf: classicShape,
    box: { ...C4_STYLE.box, outlineAt: (model, n) => (classicShape(model, n) === 'hexagon' ? hexagonReach : null) },
    fillsEmpty: true,
    legend: {
      look: 'bands',
      items: classicLegend,
      parts: classicParts,
      beside: classicBeside,
      textWidth: (t, size) => t.length * size * 0.66,
    },
    texts: {},
  });

  Object.assign(Arc23, { classicPaints, classicLegend });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
