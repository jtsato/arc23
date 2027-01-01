// The outer boxes that share a side of a frame: together in the middle of that side, unless the drawing gets worse.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, countCrossings, offFrame, inkOf, titleSpot, crossesRect, copySpots, gapTo } = Arc23;

  // The outer boxes on the same side and as far from the frame as each other make a group, and this is its name.
  // The ways to place one: in the middle of the side, in the middle of what its boxes are linked to or, with no way, each
  // box beside what it is linked to
  const sideKey = (isBefore, depth) => (isBefore ? 'before ' : 'after ') + depth,
    WAYS = ['side', 'targets'];

  // How much further out a side of the frame may go: half of the smallest gap between two boxes. The arrows of a group in
  // the middle spread a little more, by less than this, and one that goes around a box takes the whole gap and more
  const MOST_SPREAD = 30;

  // Where an outer box is drawn to: the mean place of the boxes it is linked to, on the way to the frame if there are any.
  // `at` gives the place of a box, and `middle` is the one of the side, for a box that is linked to none
  function targetOf(edges, id, depth, at, middle) {
    const linked = edges.filter(e => e.a === id || e.b === id).map(e => (e.a === id ? e.b : e.a)),
      depthOf = i => depth.get(i) ?? 0,
      closer = linked.filter(i => depthOf(i) < depthOf(id)),
      targets = closer.length ? closer : linked;
    return targets.length ? targets.reduce((s, i) => s + at(i), 0) / targets.length : middle;
  }

  // In the order of their targets. Two with the same one stay in the order of the layers
  const byTarget = (a, b) => (Math.abs(a.target - b.target) < 0.01 ? a.order - b.order : a.target - b.target);

  // the middle of the places given, where a box takes `size`
  const middleOf = (places, size) => (Math.min(...places) + Math.max(...places) + size) / 2;

  // The shift closest to `wanted` that leaves none of the places over what does not move: each interval has the shifts
  // that would
  function nearestShift(wanted, intervals) {
    const isFree = d => intervals.every(([a, b]) => d <= a + 0.01 || d >= b - 0.01);
    return [wanted, ...intervals.flat()].filter(isFree).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0];
  }

  // whether a box is on the side of the others that its hint says
  function holds({ x, side, y, ys }, byId) {
    const a = byId.get(x),
      isPast = b =>
        ({
          below: a.y >= b.y + BOX_HEIGHT,
          above: b.y >= a.y + BOX_HEIGHT,
          right: a.x >= b.x + BOX_WIDTH,
          left: b.x >= a.x + BOX_WIDTH,
        })[side];
    return [y, ...ys].every(i => isPast(byId.get(i)));
  }

  // Whether an outer box left its place beside the inner one that its hint gives: out of line with it, or much further from
  // it. placed has the boxes as they are with no group, and the inner ones never move
  function isDisplaced({ x, side, y }, byId, placed) {
    const [was, is, inner] = [placed.get(x), byId.get(x), byId.get(y)],
      [along, away] = side === 'left' || side === 'right' ? ['y', 'x'] : ['x', 'y'];
    return (
      was.ext > 0 &&
      !inner.ext &&
      Math.abs(was[along] - inner[along]) < 1 &&
      (Math.abs(is[along] - inner[along]) >= 1 || Math.abs(is[away] - was[away]) > MOST_SPREAD)
    );
  }

  // How many texts have no place clear of the border of the frame right beside their arrows, in the size that a copy to
  // Excalidraw gives them, the largest one: the ones that copySpots() leaves over the border, and more than 4 away from
  // their lines
  function withoutRoom({ nodes, edges, frame, titleBox, titleAt, ...title }, view) {
    const size = e => [(Math.max(...e.text.map(t => t.length)) * 15 * 0.55) / 2, e.text.length * 9.4],
      written = edges.flatMap((e, index) => (e.text.length ? [{ e, index, at: e.labelAt, size: size(e), gap: 0 }] : [])),
      rect = ([x, y], [w, h]) => [x - w, y - h, x + w, y + h],
      // a pixel over it is not seen
      isAcross = ([a, b, c, d]) =>
        a + 1 < frame[2] && c - 1 > frame[0] && b + 1 < frame[3] && d - 1 > frame[1] &&
        (a < frame[0] || b < frame[1] || c > frame[2] || d > frame[3]);
    if (!written.some(t => isAcross(rect(t.at, t.size)))) return [0, 0];
    const [x, y, w, h] = titleAt === null ? [] : titleSpot(view.style, { titleAt, ...title }),
      spots = copySpots(
        { nodes, frame },
        written,
        edges.map(e => ({ line: e.pts, head: 16 })),
        w ? [rect([x, y], [w, h])] : [],
      );
    const places = written.map((t, i) => rect(spots[i]?.at ?? t.at, t.size));
    return [places.filter(isAcross).length, written.filter((t, i) => spots[i] && gapTo(t.e.pts, places[i]) > 5).length];
  }

  // What makes a drawing worse, each kind with how many there are. The texts are where layout() leaves them in the end
  function faultsOf(scene, view, isUsual, today) {
    const { nodes, frame, hints } = scene,
      edges = scene.edges.map(e => ({ ...e })),
      labelBoxes = scene.labelBoxes.map(l => [...l]);
    offFrame({ ...scene, edges, labelBoxes }, view);
    const byId = new Map(nodes.map(n => [n.id, n])),
      boxes = nodes.map(n => [n.id, n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT]),
      written = edges.filter(e => e.text.length),
      around = (x, y, w, h) => ['', x - w, y - h, x + w, y + h],
      texts = labelBoxes.map(l => around(...l)),
      // by their letters, and not by the room kept for them, in the widest font of a computer: see C4_STRETCH
      letters = labelBoxes.map(([x, y, , h], i) => around(x, y, inkOf(written[i], view.style.arrows.text) * 1.125, h)),
      titles = scene.titleAt === null ? [] : [around(...titleSpot(view.style, scene))],
      isOver = ([, a, b, c, d], [, x, y, z, w]) => a + 3 < z && c - 3 > x && b + 3 < w && d - 3 > y,
      isInside = ([, a, b, c, d]) => a >= frame[0] && b >= frame[1] && c <= frame[2] && d <= frame[3],
      isAcross = t => isOver(t, ['', ...frame]) && !isInside(t),
      count = (list, f) => list.filter(f).length,
      sum = (list, f) => list.reduce((s, v, i) => s + f(v, i), 0),
      outward = ([a, b, c, d]) => [-a, -b, c, d],
      before = outward(today.frame),
      placed = new Map(today.nodes.map(n => [n.id, n]));
    return [
      sum(edges, (e, i) => sum(edges.slice(0, i), q => countCrossings(e.pts, q.pts))),
      sum(texts, t => count(boxes, b => isOver(t, b))),
      sum(texts, (t, i) => count(texts.slice(0, i), q => isOver(t, q))),
      sum(edges, e =>
        count(
          boxes,
          ([id, x, y, z, w]) =>
            id !== e.a && id !== e.b && e.pts.some(([u, v]) => u > x + 3 && u < z - 3 && v > y + 3 && v < w - 3),
        ),
      ),
      count(hints, d => !holds(d, byId)),
      count(hints, d => isDisplaced(d, byId, placed)),
      // the sides of the frame that make room for an arrow that goes around
      count(outward(frame), (v, i) => v > before[i] + MOST_SPREAD),
      // what only counts with the arrows as the style has them, before a person curves them: texts over the border of the
      // frame, and what is over its title
      ...(isUsual
        ? [
            count(letters, isAcross),
            sum(titles, t => count(texts, q => isOver(q, t)) + count(edges, e => crossesRect(e.pts, t.slice(1)))),
          ]
        : []),
    ];
  }

  // Gives the drawing with each group where it does not make it worse, and whether a group moved. draw(view, ways) gives a
  // scene and the names of the groups that it has, and ways has how to place each group. The complete drawings are compared
  // even when only the boxes are asked for, straight and curved in a style that gives the choice: neither moves a box. Nor
  // does a title that is only drawn again in one line, which a drawing of the boxes does not try
  function chooseSides(view, draw) {
    const [today, sides] = draw(view, new Map());
    if (!sides.length) return [today, false];
    const all = new Map(sides.map(s => [s, WAYS[0]]));
    if (view.quick) return [draw(view, all)[0], true];
    const { choice } = view.style.arrows,
      asked = choice && !!(view.curved ?? choice.curved),
      views = (choice ? [asked, !asked] : [view.curved]).map(curved => ({
        ...view,
        onlyBoxes: false,
        curved,
        titleRows: view.titleRows > 1 ? view.titleRows : undefined,
      })),
      isJudged = !view.onlyBoxes && view.titleRows !== 1,
      // each drawing is made only when it is asked for
      drawings = (ways, made = []) => {
        const sceneOf = i => (made[i] ??= { scene: draw(views[i], ways)[0] });
        return {
          scene: i => sceneOf(i).scene,
          result: () => (isJudged ? sceneOf(0).scene : draw(view, ways)[0]),
          faults: i => (sceneOf(i).faults ??= faultsOf(sceneOf(i).scene, views[i], !views[i].curved, before.scene(i))),
          // slower to count, and so only when the rest is no worse
          crowded: i => (sceneOf(i).crowded ??= views[i].curved ? [] : withoutRoom(sceneOf(i).scene, views[i])),
        };
      },
      before = drawings(new Map(), isJudged ? [{ scene: today }] : []),
      isNoWorse = d =>
        views.every((_, i) => d.faults(i).every((v, k) => v <= before.faults(i)[k])) &&
        // with none, there is nothing to compare
        views.every((_, i) => !d.crowded(i).some(Boolean) || d.crowded(i).every((v, k) => v <= before.crowded(i)[k])),
      isMoved = ways => {
        const [{ nodes }] = draw({ ...view, onlyBoxes: true }, ways);
        return nodes.some((n, i) => Math.hypot(n.x - today.nodes[i].x, n.y - today.nodes[i].y) > 0.01);
      };
    if (!isMoved(all)) return [today, false];
    const middle = drawings(all);
    if (isNoWorse(middle)) return [middle.result(), true];
    let ways = new Map(),
      best = null;
    for (const side of sides)
      for (const way of WAYS) {
        const next = new Map(ways).set(side, way);
        // already seen above
        if (next.size === sides.length && [...next.values()].every(w => w === WAYS[0])) continue;
        const drawn = drawings(next);
        if (!isNoWorse(drawn)) continue;
        [ways, best] = [next, drawn];
        break;
      }
    return best ? [best.result(), true] : [today, false];
  }

  Object.assign(Arc23, { sideKey, targetOf, byTarget, middleOf, nearestShift, chooseSides });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
