// Drawings: people.
(Arc23 => {
  const { DRAWINGS, ellipse, arcLine } = Arc23;

  Object.assign(DRAWINGS, {
    person: [ellipse(12, 7, 4.5), arcLine(12, 21, 8.5, 7, 180, 360)],
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
