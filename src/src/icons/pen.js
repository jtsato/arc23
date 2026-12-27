// What the drawings are made of, on a 24 grid, and the list where the file of each role puts its own.
(Arc23 => {
  const line = (...p) => ['L', p],
    ellipse = (x, y, r, q = r) => ['C', x, y, r, q],
    rect = (x, y, w, h) => ['R', x, y, w, h];

  // from the angle a to the angle b, in degrees
  const arcLine = (cx, cy, rx, ry, a, b) => [
    'L',
    Array.from({ length: 15 }, (_, i) => {
      const t = ((a + ((b - a) * i) / 14) * Math.PI) / 180;
      return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
    }),
  ];

  // each drawing by its name, which says what it shows
  const DRAWINGS = {};

  Object.assign(Arc23, { line, ellipse, rect, arcLine, DRAWINGS });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
