// What the browser keeps from one visit to the next: the only file that talks to its storage. editor.html reads the theme and
// the language too, before any file loads, with the same keys. Nothing is kept here in memory: another tab may have
// written since. Where the storage is blocked or full, who asks goes on with what it has.
(Arc23 => {
  const { editor } = Arc23;

  // The key of each thing. They never change, or people would lose their drawings and choices; some are in Portuguese
  const KEYS = {
    drawings: 'desenhos-v1',
    clouds: 'clouds-v1',
    style: 'estilo-v1',
    theme: 'tema-v1',
    language: 'language-v1',
    animateArrows: 'animate-arrows-v1',
    codeWidth: 'largura-v1',
    screenMode: 'screen-mode-v1',
  };
  // the drawing of this tab, and not of the others, so that two tabs do not overwrite each other
  const TAB_KEYS = { openDrawing: 'desenho-v1' };

  // a choice of a style has its key in the file of the style
  const placeOf = name => (TAB_KEYS[name] ? [sessionStorage, TAB_KEYS[name]] : [localStorage, KEYS[name] || name]);

  // the text that was kept, or nothing. Who asks checks if it is a value that it knows
  const readSaved = name => {
    try {
      const [storage, key] = placeOf(name);
      return storage.getItem(key);
    } catch {
      return null;
    }
  };

  // whether it was kept
  const save = (name, value) => {
    try {
      const [storage, key] = placeOf(name);
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  };

  // a list or an object, or nothing when what is there is not one
  const readSavedData = name => {
    try {
      return JSON.parse(readSaved(name));
    } catch {
      return null;
    }
  };

  Object.assign(editor, { readSaved, readSavedData, save });
})(globalThis.Arc23);
