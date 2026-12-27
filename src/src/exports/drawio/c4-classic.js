// The C4 Model Classic style in draw.io: C4 Model with the colors of the C4 library of draw.io.
(Arc23 => {
  const { DRAWIO_STYLES, c4Type } = Arc23;

  // fill, border and text. The frame takes the border, which can be read on a light page
  const COLORS = {
    Person: ['#083F75', '#06315C', '#ffffff'],
    'Software System': ['#1061B0', '#0D5091', '#ffffff'],
    Container: ['#23A2D9', '#0E7DAD', '#ffffff'],
    Component: ['#63BEF2', '#2086C9', '#10263d'],
    'External System': ['#8C8496', '#736782', '#ffffff'],
  };

  // the ink of the bands of the legend: white on the Container blue of the library does not reach a contrast of 3, so the
  // band uses the dark ink that the library already has; the fills and the boxes keep the library colors
  const BAND_INK = { Container: '#10263d' };

  Object.assign(DRAWIO_STYLES, {
    'c4-classic': {
      ...DRAWIO_STYLES.c4,
      outlined: ['mobile', 'web'],
      paints: model => id => {
        const [fill, stroke, text] = COLORS[c4Type(model, model.nodes.get(id))];
        return { fill, stroke, text, frame: stroke };
      },
      // each band has the name of a type
      legendFill: p => COLORS[p.name]?.[0],
      legendInk: p => BAND_INK[p.name] ?? COLORS[p.name]?.[2],
    },
  });
})(globalThis.Arc23);
