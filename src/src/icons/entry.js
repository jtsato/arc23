// Drawings: the ways into a system.
(Arc23 => {
  const { DRAWINGS, line, ellipse, rect } = Arc23;

  Object.assign(DRAWINGS, {
    browser: [rect(2, 4, 20, 16), line([2, 9], [22, 9]), ellipse(5, 6.5, 0.5), ellipse(8, 6.5, 0.5)],
    phone: [rect(6, 2, 12, 20), line([10.5, 18.5], [13.5, 18.5])],
    // one way in, three ways out
    fork: [
      ellipse(10, 12, 3),
      line([1, 12], [7, 12]),
      line([13, 12], [22, 12]),
      line([12, 10], [19, 3]),
      line([12, 14], [19, 21]),
      line([15, 3], [19, 3], [19, 7]),
      line([15, 21], [19, 21], [19, 17]),
      line([19.5, 9.5], [22, 12], [19.5, 14.5]),
    ],
    'angle-brackets': [line([7, 6], [1.5, 12], [7, 18]), line([17, 6], [22.5, 12], [17, 18]), line([14, 3.5], [10, 20.5])],
    'one-to-three': [
      rect(9, 2, 6, 6),
      rect(1, 16, 6, 6),
      rect(9, 16, 6, 6),
      rect(17, 16, 6, 6),
      line([12, 8], [12, 16]),
      line([4, 16], [4, 12], [20, 12], [20, 16]),
    ],
    globe: [ellipse(12, 12, 10), ellipse(12, 12, 4, 10), line([2, 12], [22, 12])],
    shield: [
      line([12, 2], [21, 5], [21, 12], [18.5, 17], [12, 22], [5.5, 17], [3, 12], [3, 5], [12, 2]),
      line([8, 12], [11, 15], [16, 9]),
    ],
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
