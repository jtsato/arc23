// Drawings: the parts inside a service, and other systems.
(Arc23 => {
  const { DRAWINGS, line, rect } = Arc23;

  Object.assign(DRAWINGS, {
    blocks: [
      rect(2.5, 2.5, 8, 8),
      rect(2.5, 13.5, 8, 8),
      rect(13.5, 13.5, 8, 8),
      line([17.5, 1.2], [22.8, 6.5], [17.5, 11.8], [12.2, 6.5], [17.5, 1.2]),
    ],
    plug: [
      line([8, 1.5], [8, 7]),
      line([16, 1.5], [16, 7]),
      line([4.5, 7], [19.5, 7], [19.5, 11], [17, 15], [7, 15], [4.5, 11], [4.5, 7]),
      line([12, 15], [12, 22.5]),
    ],
    // an arrow that leaves its frame
    'arrow-leaving': [
      line([10, 4], [3, 4], [3, 21], [20, 21], [20, 14]),
      line([14, 3], [21, 3], [21, 10]),
      line([21, 3], [11, 13]),
    ],
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
