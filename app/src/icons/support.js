// Drawings: what supports the others.
(Arc23 => {
  const { DRAWINGS, line, ellipse, rect, arcLine } = Arc23;

  Object.assign(DRAWINGS, {
    padlock: [
      rect(4, 11, 16, 11),
      arcLine(12, 8, 5, 6, 180, 360),
      line([7, 8], [7, 11]),
      line([17, 8], [17, 11]),
      line([12, 15], [12, 18]),
    ],
    chip: [
      rect(6, 6, 12, 12),
      rect(10, 10, 4, 4),
      ...[9, 15].flatMap(v => [
        line([v, 2], [v, 6]),
        line([v, 18], [v, 22]),
        line([2, v], [6, v]),
        line([18, v], [22, v]),
      ]),
    ],
    key: [ellipse(7, 16, 5), line([10.6, 12.4], [21, 2]), line([17, 6], [21, 10]), line([14, 9], [16.5, 11.5])],
    'line-chart': [line([2, 2], [2, 22], [22, 22]), line([6, 16], [10, 10], [14, 13], [20, 5])],
    hammer: [
      line([14, 4], [20, 10], [17, 13], [11, 7], [14, 4]),
      line([13, 10], [3, 20]),
      line([15, 11], [5, 22], [3, 20]),
    ],
    'archive-box': [
      rect(1.5, 3, 21, 6),
      line([3.5, 9], [3.5, 21.5], [20.5, 21.5], [20.5, 9]),
      line([9, 13.5], [15, 13.5]),
    ],
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
