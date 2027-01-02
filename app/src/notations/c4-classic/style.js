// The C4 Model Classic style: C4 Model with the fixed colors of C4-PlantUML, by type, and a legend of them.
(Arc23 => {
  const { C4_STYLE, c4Paints, swatchParts, c4Type, c4Title, imageTitle, shapeOf, hexagonReach, convertCloud } = Arc23;

  // fill, text and, in the dark theme, the color of the open frame
  const CLASSIC_COLORS = {
    Person: ['#08427b', '#ffffff'],
    'Software System': ['#1168bd', '#ffffff', '#5ea9ea'],
    Container: ['#438dd5', '#ffffff', '#6fb0ec'],
    Component: ['#85bbf0', '#10263d', '#85bbf0'],
    'External System': ['#7d7d7d', '#ffffff', '#a9acb8'],
  };

  // the outline of every box and of the squares of the legend: it only shows in the dark theme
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
    const n = model.nodes.get(id),
      // a domain is not in C4-PlantUML: it has the blue of its systems
      [a, b, c] = CLASSIC_COLORS[n.kind === 'domain' ? 'Software System' : c4Type(model, n)];
    return { fill: a, stroke: OUTLINE, text: b, frame: scene.theme === 'dark' ? c : a };
  };

  // The legend of C4 Classic has all five types, always in this order, as in C4-PlantUML, with the colors of their boxes.
  const classicLegend = () =>
    Object.entries(CLASSIC_COLORS).map(([name, [color]]) => ({ name, key: CLASSIC_NAMES[name], color, outline: OUTLINE }));

  // from one square of the legend to the one below
  const ROW = 26;

  // The legend with its title at the height y: the five types, one below the other, each with its square as in C4 Model.
  // Gives its parts, its width and where it ends. The images and copies stay in English
  function stackedParts(x, y, textWidth, theme) {
    const items = classicLegend(),
      title = { type: 'text', x, y, size: 19, color: theme.label, text: 'Legend', bold: true };
    return {
      parts: [title, ...items.flatMap((item, i) => swatchParts(item, x, y + 5 + ROW * i, theme))],
      width: Math.max(textWidth(title.text, title.size), ...items.map(i => 25 + textWidth(i.name, 13))),
      bottom: y + 28 + ROW * (items.length - 1),
    };
  }

  // the title of the drawing and, under it, the legend
  function classicParts(scene, model, level, x, y, w, textWidth, theme) {
    const { title, extra } = imageTitle(c4Title(model, level), x, y, w, theme),
      { parts, bottom } = stackedParts(x + 20, y + 52 + extra, textWidth, theme);
    return { parts: [title, ...parts], height: bottom + 14 - y };
  }

  // the legend alone, for the right of a drawing, as in C4-PlantUML: its first line begins where the drawing does
  function classicBeside(textWidth, theme) {
    const { parts, width, bottom } = stackedParts(20, 34, textWidth, theme);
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
    frame: { ...C4_STYLE.frame, isDashed: n => n.kind === 'domain' },
    legend: {
      ...C4_STYLE.legend,
      keepsClear: true,
      items: classicLegend,
      parts: classicParts,
      beside: classicBeside,
      // the titles are bold, and the names as in C4 Model
      textWidth: (t, size) => (size > 13 ? t.length * size * 0.66 : C4_STYLE.legend.textWidth(t)),
    },
    texts: {},
  });

  Object.assign(Arc23, { classicPaints, classicLegend });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
