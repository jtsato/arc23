// Drawings: messages, events and steps.
(Arc23 => {
  const { DRAWINGS, line, ellipse, rect, arcLine } = Arc23;

  const wave = y =>
    line(...Array.from({ length: 25 }, (_, i) => [2 + (20 * i) / 24, y + 2.2 * Math.sin((i / 6) * Math.PI)]));

  Object.assign(DRAWINGS, {
    megaphone: [
      line([2, 9], [2, 15], [7, 15], [16, 20], [16, 4], [7, 9], [2, 9]),
      line([5, 15], [6.5, 21], [9.5, 21], [8.6, 16]),
      arcLine(16, 12, 4, 4, -55, 55),
      arcLine(16, 12, 7.5, 7.5, -50, 50),
    ],
    pipe: [
      ellipse(4.8, 12, 3.3, 7.2),
      line([4.8, 4.8], [19.2, 4.8]),
      line([4.8, 19.2], [19.2, 19.2]),
      arcLine(19.2, 12, 3.3, 7.2, -90, 90),
      line([11, 12], [18, 12]),
      line([15.2, 9.2], [18, 12], [15.2, 14.8]),
    ],
    waves: [wave(5), wave(12), wave(19)],
    hub: [
      ellipse(12, 12, 3.5),
      ellipse(4, 4, 2),
      ellipse(20, 4, 2),
      ellipse(12, 22, 2),
      line([9.6, 9.5], [5.5, 5.5]),
      line([14.4, 9.5], [18.5, 5.5]),
      line([12, 15.5], [12, 20]),
    ],
    'fan-out': [
      ellipse(4, 12, 2.5),
      line([6.5, 12], [11, 12]),
      line([21, 4], [16, 4], [11, 12], [16, 20], [21, 20]),
      line([11, 12], [21, 12]),
      line([19, 2], [21, 4], [19, 6]),
      line([19, 10], [21, 12], [19, 14]),
      line([19, 18], [21, 20], [19, 22]),
    ],
    checklist: [
      line([2, 5], [4, 7], [7, 3]),
      line([2, 12], [4, 14], [7, 10]),
      line([2, 19], [4, 21], [7, 17]),
      line([11, 5], [22, 5]),
      line([11, 12], [22, 12]),
      line([11, 19], [22, 19]),
    ],
    clock: [ellipse(12, 12, 10), line([12, 6], [12, 12], [16, 14])],
    flowchart: [
      rect(8, 1, 8, 6),
      rect(1, 17, 8, 6),
      rect(15, 17, 8, 6),
      line([12, 7], [12, 12]),
      line([5, 17], [5, 12], [19, 12], [19, 17]),
    ],
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
