// Drawings: a whole system.
(Arc23 => {
  const { DRAWINGS, line, rect } = Arc23;

  Object.assign(DRAWINGS, {
    servers: [rect(2, 3, 20, 7), rect(2, 14, 20, 7), line([6, 6.5], [8, 6.5]), line([6, 17.5], [8, 17.5])],
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
