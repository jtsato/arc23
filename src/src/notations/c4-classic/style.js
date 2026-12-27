// The C4 Model Classic style: C4 Model with the fixed colors of C4-PlantUML, by type, and a legend of bands.
(Arc23 => {
  const { C4_STYLE, c4Type, c4Title } = Arc23;

  // fill, text and, in the dark theme, the color of the open frame
  const CLASSIC_COLORS = {
    Person: ['#08427b', '#ffffff'],
    'Software System': ['#1168bd', '#ffffff', '#5ea9ea'],
    Container: ['#438dd5', '#ffffff', '#6fb0ec'],
    Component: ['#85bbf0', '#10263d', '#85bbf0'],
    'External System': ['#7d7d7d', '#ffffff', '#a9acb8'],
  };

  // the names of the legend beside the drawing; the one in the images stays in English
  const CLASSIC_NAMES = {
    Person: 'legend.person',
    'Software System': 'legend.system',
    Container: 'legend.container',
    Component: 'legend.component',
    'External System': 'legend.externalSystem',
  };

  const classicPaints = (model, scene) => id => {
    const [a, b, c] = CLASSIC_COLORS[c4Type(model, model.nodes.get(id))];
    return { fill: a, stroke: b, text: b, frame: scene.theme === 'dark' ? c : a };
  };

  // The legend of C4 Classic has all five types, always in this order, as in C4-PlantUML, with the colors of their boxes
  // and the color of the text in them.
  const classicLegend = () =>
    Object.entries(CLASSIC_COLORS).map(([name, [color, text]]) => ({ name, key: CLASSIC_NAMES[name], color, text }));

  // The drawing title, the title of the legend, and the five types as stacked bands with their names
  // inside. The size of the letters, bold, is large enough for the minimum contrast of 3 with the white on the container
  // blue and on the gray. The images and copies stay in English.
  const CLASSIC_BAND = { size: 19, height: 28, gap: 2, padX: 10 };

  function classicParts(scene, model, level, x, y, w, textWidth, theme) {
    const items = classicLegend(),
      title = (text, top) => ({
        type: 'text',
        x: x + 20,
        y: y + top,
        size: 19,
        color: theme.label,
        text,
        bold: true,
      }),
      parts = [title(c4Title(model, level), 24), title('Legend', 52)],
      width = Math.max(...items.map(i => textWidth(i.name, CLASSIC_BAND.size))) + 2 * CLASSIC_BAND.padX;
    let top = y + 70;
    for (const item of items) {
      parts.push({
        type: 'band',
        name: item.name,
        x: x + 20,
        y: top,
        w: width,
        h: CLASSIC_BAND.height,
        pad: CLASSIC_BAND.padX,
        size: CLASSIC_BAND.size,
        color: item.color,
        textColor: item.text,
        text: item.name,
      });
      top += CLASSIC_BAND.height + CLASSIC_BAND.gap;
    }
    return { parts, height: top - CLASSIC_BAND.gap + 14 - y };
  }

  (Arc23.STYLE_LIST ??= []).push({
    ...C4_STYLE,
    id: 'c4-classic',
    place: 3,
    name: { en: 'C4 Model Classic', pt: 'Modelo C4 clássico' },
    icon: 'boxes-filled',
    paints: classicPaints,
    fillsEmpty: true,
    legend: { look: 'bands', items: classicLegend, parts: classicParts, textWidth: (t, size) => t.length * size * 0.66 },
    texts: {},
  });

  Object.assign(Arc23, { classicPaints, classicLegend });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
