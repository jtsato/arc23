// C4 shapes, shared by the images and the copy to Excalidraw.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, PRODUCTS } = Arc23;

  const KIND_SHAPES = {
    person: 'person',
    web: 'web',
    mobile: 'mobile',
    component: 'component',
    api: 'component',
    rules: 'component',
    repository: 'component',
    publisher: 'component',
    integration: 'component',
    files: 'folder',
    storage: 'bucket',
  };

  for (const k of ['service', 'function', 'worker', 'cloudrun', 'functions', 'gke', 'vm', 'dataflow'])
    KIND_SHAPES[k] = 'service';

  for (const k of [
    'database',
    'nosql',
    'warehouse',
    'cache',
    'cloudsql',
    'alloydb',
    'spanner',
    'firestore',
    'bigtable',
    'memorystore',
    'bigquery',
  ])
    KIND_SHAPES[k] = 'database';

  for (const k of ['queue', 'streaming', 'pubsub', 'tasks', 'managedkafka']) KIND_SHAPES[k] = 'queue';

  // the types of AWS and Azure take the shape of the GCP type they are like
  for (const [kind, [, , , , like]] of Object.entries(PRODUCTS)) if (KIND_SHAPES[like]) KIND_SHAPES[kind] = KIND_SHAPES[like];

  const SHAPE_NAMES = {
    person: 'Person',
    web: 'Web app',
    mobile: 'Mobile app',
    service: 'Service',
    database: 'Database',
    bucket: 'Files',
    folder: 'Files',
    queue: 'Queue or topic',
    component: 'Component',
    box: 'System',
  };

  const shapeOf = kind => KIND_SHAPES[kind] || 'box';

  // parts of a shape: [type, data, fill, stroke]; b background, c color, - none.
  // R x,y,width,height,radius · C center and radii · L points. The page and Excalidraw use the same parts.
  const ellipseArc = (cx, cy, rx, ry, a, b, n = 36) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = ((a + ((b - a) * i) / n) * Math.PI) / 180;
      return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
    });

  // polygon with a radius for each corner: [x, y, radius]
  function roundedPolygon(v) {
    const o = [],
      k = v.length;
    v.forEach(([x, y, r = 0], i) => {
      const p = v[(i + k - 1) % k],
        q = v[(i + 1) % k];
      if (!r) return o.push([x, y]);
      const towards = t => {
          const d = Math.hypot(t[0] - x, t[1] - y),
            m = Math.min(r, d / 2);
          return [x + ((t[0] - x) * m) / d, y + ((t[1] - y) * m) / d];
        },
        a = towards(p),
        b = towards(q),
        c = 0.5523;
      const u = [a[0] + (x - a[0]) * c, a[1] + (y - a[1]) * c],
        w = [b[0] + (x - b[0]) * c, b[1] + (y - b[1]) * c];
      for (let j = 0; j <= 10; j++) {
        const t = j / 10,
          z = 1 - t;
        o.push([0, 1].map(e => z * z * z * a[e] + 3 * z * z * t * u[e] + 3 * z * t * t * w[e] + t * t * t * b[e]));
      }
    });
    return [...o, o[0]];
  }

  const STROKE = 2.6;

  function shapeParts(shape, x, y, w = BOX_WIDTH, h = BOX_HEIGHT) {
    const cx = x + w / 2,
      cy = y + h / 2,
      X = x + w,
      Y = y + h,
      r = (x, y, w, h, q, f = 'b', t = STROKE) => ['R', [x, y, w, h, q], f, t],
      e = (x, y, a, b, f = 'b', t = STROKE) => ['C', [x, y, a, b], f, t],
      l = (p, f = '-', t = 2.4) => ['L', p, f, t];
    return {
      // head with 44% of the body width, round shoulders
      person: () => [
        l(
          roundedPolygon([
            [x + 24, y + 54, 48],
            [X - 24, y + 54, 48],
            [X - 24, Y, 16],
            [x + 24, Y, 16],
          ]),
          'b',
          STROKE,
        ),
        e(cx, y + 35, 34, 34),
      ],
      web: () => [
        r(x, y, w, h, 10),
        l(
          roundedPolygon([
            [x, y, 10],
            [X, y, 10],
            [X, y + 24],
            [x, y + 24],
          ]),
          'c',
          STROKE,
        ),
        ...[14, 27, 40].map(d => e(x + d, y + 12, 4, 4, 'b', 0)),
        r(x + 54, y + 6, w - 66, 12, 6, 'b', 0),
      ],
      mobile: () => [
        r(x, y, w, h, 20),
        l([
          [x + 20, y],
          [x + 20, Y],
        ]),
        l([
          [X - 20, y],
          [X - 20, Y],
        ]),
        l([
          [x + 10, cy - 14],
          [x + 10, cy + 14],
        ]),
        e(X - 10, cy, 4.5, 4.5, '-', 2.2),
      ],
      service: () => [
        r(x, y, w, h, 10),
        l([
          [x + 14, y + 13],
          [x + 23, y + 20],
          [x + 14, y + 27],
        ]),
        l([
          [x + 27, y + 28],
          [x + 38, y + 28],
        ]),
      ],
      database: () => [
        l([[x, y + 16], ...ellipseArc(cx, Y - 16, w / 2, 16, 180, 0), [X, y + 16], [x, y + 16]], 'b', STROKE),
        e(cx, y + 16, w / 2, 16),
      ],
      bucket: () => [
        l([[x, y + 15], ...ellipseArc(cx, Y - 11, w / 2 - 22, 11, 180, 0), [X, y + 15], [x, y + 15]], 'b', STROKE),
        e(cx, y + 15, w / 2, 15),
      ],
      folder: () => [
        l(
          roundedPolygon([
            [x, y, 8],
            [x + 66, y, 6],
            [x + 82, y + 18, 5],
            [X, y + 18, 10],
            [X, Y, 10],
            [x, Y, 10],
          ]),
          'b',
          STROKE,
        ),
      ],
      queue: () => [
        l(
          [[x + 17, y + 18], ...ellipseArc(X - 17, cy, 17, h / 2 - 18, -90, 90), [x + 17, Y - 18], [x + 17, y + 18]],
          'b',
          STROKE,
        ),
        e(x + 17, cy, 17, h / 2 - 18),
      ],
      component: () => [r(x + 13, y, w - 13, h, 10), r(x, y + 26, 26, 15, 3), r(x, y + 53, 26, 15, 3)],
      box: () => [r(x, y, w, h, 12)],
    }[shape]();
  }

  // how far the outline is from the box, at the sides and at the top and bottom, so the arrow touches it
  const SHAPE_INSET = { person: [24, 0], bucket: [11, 0], queue: [0, 18] };

  // body of the shape, where arrows are attached in Excalidraw
  const shapeBody = (shape, x, y) =>
    shape === 'person'
      ? [x + 24, y + 54, BOX_WIDTH - 48, BOX_HEIGHT - 54]
      : shape === 'queue'
        ? [x, y + 18, BOX_WIDTH, BOX_HEIGHT - 36]
        : shape === 'bucket'
          ? [x + 11, y, BOX_WIDTH - 22, BOX_HEIGHT]
          : [x, y, BOX_WIDTH, BOX_HEIGHT];

  // free area for the text: [top, bottom, side inset]
  const TEXT_AREA = {
    person: [72, 8, 36],
    web: [26, 6, 12],
    mobile: [6, 6, 26],
    service: [28, 8, 12],
    database: [34, 16, 12],
    bucket: [32, 14, 30],
    folder: [22, 6, 12],
    queue: [22, 22, 38],
    component: [8, 8, 32],
    box: [6, 6, 14],
  };

  Object.assign(Arc23, { SHAPE_NAMES, shapeOf, shapeParts, SHAPE_INSET, TEXT_AREA, roundedPolygon, shapeBody });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
