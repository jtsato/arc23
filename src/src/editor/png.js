// Downloads the open level as a PNG. The browser itself turns the SVG into an image.
(Arc23 => {
  const { editor, renderSvg, themeColors } = Arc23;
  const { state, $, toast, saveFile } = editor;

  // twice the size, so that it stays sharp in a document; browsers refuse very large images
  const SCALE = 2,
    MAX_SIDE = 8000;

  async function pngBlob() {
    const svg = renderSvg(
        state.model,
        state.level,
        state.scene.horizontal ? 'horizontal' : 'vertical',
        state.style,
        state.scene.theme,
      ),
      image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await image.decode();
    const k = Math.min(SCALE, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight)),
      canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * k);
    canvas.height = Math.round(image.naturalHeight * k);
    const context = canvas.getContext('2d');
    // the size is rounded, and without this the last line of the image could be half transparent
    context.fillStyle = themeColors(state.scene).background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return new Promise((done, fail) => canvas.toBlob(b => (b ? done(b) : fail(new Error('no image'))), 'image/png'));
  }

  const levelFileName = extension =>
    [state.fileName.replace(/\.arc$/, ''), ...(state.level ? state.level.split('.') : ['overview'])].join('-') +
    extension;

  async function downloadPng() {
    editor.toggleMenu(false);
    if (!state.scene.nodes.length && !state.level) return toast('There is nothing to save yet.');
    let blob;
    try {
      blob = await pngBlob();
    } catch {
      return toast('This browser could not make the image.');
    }
    const name = levelFileName('.png');
    if (await saveFile(name, blob)) toast(`Image downloaded as ${name}.`);
  }

  $('menu-png').onclick = downloadPng;

  Object.assign(editor, { levelFileName });
})(globalThis.Arc23);
