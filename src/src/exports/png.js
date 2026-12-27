// The open level as a PNG. The browser itself turns the SVG into an image.
(Arc23 => {
  const { renderSvg, themeColors } = Arc23;

  // twice the size, so that it stays sharp in a document; browsers refuse very large images
  const SCALE = 2,
    MAX_SIDE = 8000;

  async function pngBlob({ scene, model, level, curved }) {
    const svg = renderSvg(
        model,
        level,
        scene.horizontal ? 'horizontal' : 'vertical',
        scene.style.id,
        scene.theme,
        curved,
      ),
      background = themeColors(scene).background,
      image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await image.decode();
    const k = Math.min(SCALE, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight)),
      canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * k);
    canvas.height = Math.round(image.naturalHeight * k);
    const context = canvas.getContext('2d');
    // the size is rounded, and without this the last line of the image could be half transparent
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return new Promise((done, fail) => canvas.toBlob(b => (b ? done(b) : fail(new Error('no image'))), 'image/png'));
  }

  (Arc23.EXPORT_LIST ??= []).push({
    id: 'png',
    place: 1,
    name: 'menu.png',
    icon: 'picture',
    file: pngBlob,
    extension: '.png',
    done: 'msg.imageDownloaded',
    failed: 'msg.imageFailed',
  });
})(globalThis.Arc23);
