// Colors of the C4 Classic style.
(Arc23 => {
  const { c4Type } = Arc23;

  // fill, text and, in the dark theme, the color of the open frame
  const CLASSIC_COLORS = {
    Person: ['#08427b', '#ffffff'],
    'Software System': ['#1168bd', '#ffffff', '#5ea9ea'],
    Container: ['#438dd5', '#ffffff', '#6fb0ec'],
    Component: ['#85bbf0', '#10263d', '#85bbf0'],
    'External system': ['#7d7d7d', '#ffffff', '#a9acb8'],
  };

  const classicLevel = (model, node) => (node.kind === 'external' ? 'External system' : c4Type(model, node));

  const classicPaints = (model, scene) => id => {
    const [a, b, c] = CLASSIC_COLORS[classicLevel(model, model.nodes.get(id))];
    return { fill: a, stroke: b, text: b, frame: scene.theme === 'dark' ? c : a };
  };

  const classicLegend = (scene, model) => {
    const present = new Set(scene.nodes.map(n => classicLevel(model, n)));
    return Object.keys(CLASSIC_COLORS)
      .filter(k => present.has(k))
      .map(k => ({ name: k, color: CLASSIC_COLORS[k][0] }));
  };

  Object.assign(Arc23, { classicPaints, classicLegend });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
