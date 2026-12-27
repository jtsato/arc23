// Colors of the C4 Classic style.
(Arc23 => {
  const { c4Type } = Arc23;

  // fill, text and, in the dark theme, the color of the open frame
  const CLASSIC_COLORS = {
    Person: ['#08427b', '#ffffff'],
    'Software System': ['#1168bd', '#ffffff', '#5ea9ea'],
    Container: ['#438dd5', '#ffffff', '#6fb0ec'],
    Component: ['#85bbf0', '#10263d', '#85bbf0'],
    'External System': ['#7d7d7d', '#ffffff', '#a9acb8'],
  };

  const classicLevel = (model, node) => c4Type(model, node);

  const classicPaints = (model, scene) => id => {
    const [a, b, c] = CLASSIC_COLORS[classicLevel(model, model.nodes.get(id))];
    return { fill: a, stroke: b, text: b, frame: scene.theme === 'dark' ? c : a };
  };

  // The legend of C4 Classic has all five types, always in this order, as in C4-PlantUML, with the colors of their boxes
  // and the color of the text in them.
  const classicLegend = () =>
    Object.entries(CLASSIC_COLORS).map(([name, [color, text]]) => ({ name, color, text }));

  Object.assign(Arc23, { classicPaints, classicLegend });
})(typeof module === 'object' ? require('../../namespace.js') : (globalThis.Arc23 ??= {}));
