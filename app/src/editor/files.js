// Copying, downloading and opening a model, and taking the open level to another tool.
(Arc23 => {
  const { editor, parse } = Arc23;
  const { state, $, source, toast, textOf, t, newDrawing, withoutAccents } = editor;

  const copyText = async (text, message) => {
    editor.toggleMenu(false);
    try {
      await navigator.clipboard.writeText(text);
      return toast('done', message);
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
    v ? toast('done', message) : toast('error', () => t('msg.blocked'));
  };

  // inside Claude, the page asks for the file to be saved, and only some extensions are accepted
  const downloads = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;

  // saves a text or an image as a file; returns whether it was saved, and says why when it was not
  async function saveFile(name, data) {
    if (downloads) {
      const d = await Promise.race([downloads, new Promise(r => setTimeout(r, 4000, null))]);
      if (!d) return toast('error', () => t('msg.noDownloads'));
      try {
        await d.save({ filename: name, data });
        return true;
      } catch (e) {
        return e?.code === 'declined' ? toast('warning', () => t('msg.declined')) : toast('error', () => t('msg.downloadFailed'));
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/plain' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return true;
  }

  // the name of a drawing that nobody named, as state.js and Menu > New give it
  const DEFAULT_NAME = 'architecture';

  // the names that Windows keeps for its devices, whatever comes after the dot
  const RESERVED = /^(con|prn|aux|nul|(com|lpt)[0-9\u00b9\u00b2\u00b3])$/;

  // The start of the name of a file made from the title of the drawing: "Loja da Ana" gives loja-da-ana. Any alphabet
  // stays, as its letters are a good name too. The marks out are the ones that make a sign an emoji
  function nameFromTitle(title) {
    const all = [
      ...withoutAccents(title)
        .replace(/[\ufe0e\ufe0f\u20e3]/g, '')
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '')
        .normalize('NFC'),
    ];
    let name = all.slice(0, 60).join('');
    // a long one ends at the end of a word, when there is one to end at
    if (all.length > 60 && all[60] !== '-') name = name.replace(/-[^-]*$/, '');
    name = name.replace(/-$/, '');
    if (!/[\p{L}\p{N}]/u.test(name)) return DEFAULT_NAME;
    return RESERVED.test(name) ? `${DEFAULT_NAME}-${name}` : name;
  }

  // The title is read from the text: with an error in it, the open model is an older one
  function titleOf(text) {
    try {
      return parse(text).title;
    } catch {
      return [...text.matchAll(/^\s*title\s+"([^"]*)"/gim)].at(-1)?.[1] || '';
    }
  }

  // The start of the name of what is saved. A drawing that nobody named has the name of its title, made only now, so what
  // the browser keeps does not change with it. One opened from the computer keeps the name of its file,
  // unless it is architecture.arc: that is how the browser keeps a drawing that nobody named, so it gets its title too
  const nameToSave = () => {
    const name = state.fileName.replace(/\.arc$/, '');
    return name === DEFAULT_NAME ? nameFromTitle(titleOf(source.value)) : name;
  };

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
    if (!text.trim()) return toast('info', () => t('msg.nothingToSave'));
    // Claude does not take .arc: the file goes as .txt
    const name = nameToSave() + '.arc';
    if (!(await saveFile(name + (downloads ? '.txt' : ''), text))) return;
    const saved = () => (downloads ? t('msg.downloadedTxt') : t('msg.downloaded', { name }));
    if (errorLine) toast('warning', () => t('msg.errorNote', { message: textOf(saved), line: errorLine }));
    else toast('done', saved);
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
    if (!state.scene.nodes.length && !state.level) return toast('info', () => t('msg.nothingToSave'));
    // the drawing may change while the file is made
    const name = [nameToSave(), ...(state.level ? state.level.split('.') : ['overview'])].join('-') + extension;
    let data;
    try {
      data = await file(openDrawing());
    } catch {
      return toast('error', () => t(failed));
    }
    if (await saveFile(name, data)) toast('done', () => t(done, { name }));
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
      return toast('error', () => t('msg.unreadableFile', { name: f.name }));
    }
    newDrawing(text, f.name.replace(/\.(txt|arc)$/i, '').replace(/\.arc$/i, '') + '.arc', () =>
      t('msg.opened', { title: f.name }),
    );
  }

  $('menu-open').onclick = pickFile;

  $('file').addEventListener('change', e => openFile(e.target.files[0]));

  Object.assign(editor, { copyText, exportLevel, downloadModel, pickFile, nameFromTitle });
})(globalThis.Arc23);
