// Copying, downloading and opening a model, and taking the open level to another tool.
(Arc23 => {
  const { editor, parse } = Arc23;
  const { state, $, source, toast, textOf, t, newDrawing } = editor;

  const copyText = async (text, message) => {
    editor.toggleMenu(false);
    try {
      await navigator.clipboard.writeText(text);
      return toast(message);
    } catch {}
    // inside another site the new way may be blocked, and the old one works
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(area);
    area.select();
    let v = false;
    try {
      v = document.execCommand('copy');
    } catch {}
    area.remove();
    toast(v ? message : () => t('msg.blocked'));
  };

  // inside Claude, the page asks for the file to be saved, and only some extensions are accepted
  const downloads = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;

  // saves a text or an image as a file; returns whether it was saved, and says why when it was not
  async function saveFile(name, data) {
    if (downloads) {
      const d = await Promise.race([downloads, new Promise(r => setTimeout(r, 4000, null))]);
      if (!d) return toast(() => t('msg.noDownloads'));
      try {
        await d.save({ filename: name, data });
        return true;
      } catch (e) {
        const key = e?.code === 'declined' ? 'msg.declined' : 'msg.downloadFailed';
        return toast(() => t(key));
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
      errorLine = (() => {
        try {
          parse(text);
          return 0;
        } catch (e) {
          return e.line || 0;
        }
      })();
    if (!text.trim()) return toast(() => t('msg.nothingToSave'));
    // Claude does not take .arc: the file goes as .txt
    if (!(await saveFile(state.fileName + (downloads ? '.txt' : ''), text))) return;
    const name = state.fileName,
      saved = () => (downloads ? t('msg.downloadedTxt') : t('msg.downloaded', { name }));
    toast(errorLine ? () => t('msg.errorNote', { message: textOf(saved), line: errorLine }) : saved);
  }

  $('menu-download').onclick = downloadModel;

  // what a file of exports/ receives: the drawing on the screen, and nothing else of the editor
  const openDrawing = () => ({
    scene: state.scene,
    model: state.model,
    level: state.level,
    curved: editor.curvesArrows(),
  });

  // the browser only lets a page copy inside the click, so nothing here waits before copyText
  const copyLevel = ({ copy, done }) => {
    editor.settleDrawing();
    copyText(copy(openDrawing()), () => t(done));
  };

  const saveLevel = async ({ file, extension, done, failed }) => {
    editor.toggleMenu(false);
    editor.settleDrawing();
    if (!state.scene.nodes.length && !state.level) return toast(() => t('msg.nothingToSave'));
    // the drawing may change while the file is made
    const name = [state.fileName.replace(/\.arc$/, ''), ...(state.level ? state.level.split('.') : ['overview'])].join('-') + extension;
    let data;
    try {
      data = await file(openDrawing());
    } catch {
      return toast(() => t(failed));
    }
    if (await saveFile(name, data)) toast(() => t(done, { name }));
  };

  const exportLevel = to => (to.copy ? copyLevel(to) : saveLevel(to));

  // opens an .arc from the computer, as a new drawing in the list
  const pickFile = () => {
    editor.toggleMenu(false);
    $('file').value = '';
    $('file').click();
  };

  async function openFile(f) {
    if (!f) return;
    let text;
    try {
      if (f.size > 2e6) throw 0;
      text = (await f.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
      if (text.includes('\0')) throw 0;
    } catch {
      return toast(() => t('msg.unreadableFile', { name: f.name }));
    }
    newDrawing(text, f.name.replace(/\.(txt|arc)$/i, '').replace(/\.arc$/i, '') + '.arc', () =>
      t('msg.opened', { title: f.name }),
    );
  }

  $('menu-open').onclick = pickFile;

  $('file').addEventListener('change', e => openFile(e.target.files[0]));

  Object.assign(editor, { copyText, exportLevel, downloadModel, pickFile });
})(globalThis.Arc23);
