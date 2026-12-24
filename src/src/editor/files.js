// Copying, downloading and opening a model.
(Arc23 => {
  const { editor, parse } = Arc23;
  const { state, $, source, toast, newDrawing } = editor;

  const copyText = async (text, message) => {
    editor.toggleMenu(false);
    try {
      await navigator.clipboard.writeText(text);
      return toast(message);
    } catch {}
    // inside another site, as in Apps Script, the new way is blocked and the old one works
    const t = document.createElement('textarea');
    t.value = text;
    t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(t);
    t.select();
    let v = false;
    try {
      v = document.execCommand('copy');
    } catch {}
    t.remove();
    toast(v ? message : 'The browser blocked copying.');
  };

  // inside Claude, the page asks for the file to be saved, and only some extensions are accepted
  const downloads = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;

  // saves a text or an image as a file; returns whether it was saved, and says why when it was not
  async function saveFile(name, data) {
    if (downloads) {
      const d = await Promise.race([downloads, new Promise(r => setTimeout(r, 4000, null))]);
      if (!d) return toast('Downloads are not available here.');
      try {
        await d.save({ filename: name, data });
        return true;
      } catch (e) {
        return toast(e?.code === 'declined' ? 'The file was not saved.' : 'Could not download the file.');
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/plain' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return true;
  }

  async function downloadModel() {
    editor.toggleMenu(false);
    const text = source.value,
      warning = (() => {
        try {
          parse(text);
          return '';
        } catch (e) {
          return e.line ? ` Note: there is an error on line ${e.line}.` : '';
        }
      })();
    if (!text.trim()) return toast('There is nothing to save yet.');
    // Claude does not take .arc: the file goes as .txt
    if (!(await saveFile(state.fileName + (downloads ? '.txt' : ''), text))) return;
    toast(
      (downloads
        ? 'Model downloaded. Remove .txt from the name before adding it to the repository.'
        : `Model downloaded as ${state.fileName}.`) + warning,
    );
  }

  $('menu-download').onclick = downloadModel;

  // opens an .arc from the computer, as a new drawing in the list
  const pickFile = () => {
    editor.toggleMenu(false);
    $('file').value = '';
    $('file').click();
  };

  async function openFile(f) {
    if (!f) return;
    let t;
    try {
      if (f.size > 2e6) throw 0;
      t = (await f.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
      if (t.includes('\0')) throw 0;
    } catch {
      return toast(`Could not read “${f.name}” as a model.`);
    }
    newDrawing(t, f.name.replace(/\.(txt|arc)$/i, '').replace(/\.arc$/i, '') + '.arc', `Opened “${f.name}”.`);
  }

  $('menu-open').onclick = pickFile;

  $('file').addEventListener('change', e => openFile(e.target.files[0]));

  Object.assign(editor, { copyText, saveFile, downloadModel, pickFile });
})(globalThis.Arc23);
