// The C4 Model Classic style in Excalidraw: C4 Model, whose shapes take the colors of the style, with a larger legend.
(Arc23 => {
  const { EXCALIDRAW_STYLES } = Arc23;

  Object.assign(EXCALIDRAW_STYLES, {
    // Excalidraw text has no bold-weight field. The legend goes from 19px to 24px, the large-text threshold for regular
    // text, retaining its spacing and band colors without changing the image or draw.io formats
    'c4-classic': { ...EXCALIDRAW_STYLES.c4, legendScale: 24 / 19 },
  });
})(globalThis.Arc23);
