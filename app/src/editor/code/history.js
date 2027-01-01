// Undo and redo.
(Arc23 => {
  const { editor } = Arc23;
  const { state, $, source, endNotice } = editor;

  const undoStack = [],
    // how the screen was before and after the steps that moved a box, { before, after, boxes }, each at the index of its step
    screens = [];

  const record = join => {
    const t = source.value;
    if (undoStack[state.undoIndex] === t) return;
    const now = performance.now();
    if (join && state.undoIndex > 0 && now - state.undoTime < 900) {
      undoStack.length = state.undoIndex + 1;
      undoStack[state.undoIndex] = t;
    } else {
      undoStack.length = ++state.undoIndex;
      undoStack.push(t);
      screens.length = state.undoIndex;
      if (undoStack.length > 200) {
        undoStack.shift();
        screens.shift();
        state.undoIndex--;
      }
    }
    state.undoTime = now;
    updateUndoButtons();
  };

  const updateUndoButtons = () => {
    $('undo').disabled = state.undoIndex < 1;
    $('redo').disabled = state.undoIndex >= undoStack.length - 1;
  };

  // the last step moved a box: Undo and Redo of it bring the screen back too. after is of now, until the caller changes it.
  // boxes: { before, after }, the box that has the focus with each, when it changed its path
  const keepScreens = (before, boxes) => (screens[state.undoIndex] = { before, after: editor.screenNow(), boxes });

  const undo = step => {
    // what was just typed is a step too, and ends what there was to redo
    record(true);
    if (!undoStack[state.undoIndex + step] && undoStack[state.undoIndex + step] !== '') return;
    // before the change, so that a message that comes from it stays
    endNotice();
    const text = undoStack[state.undoIndex],
      side = step < 0 ? 'before' : 'after',
      kept = screens[Math.max(state.undoIndex, state.undoIndex + step)],
      showChange = !kept && editor.watchChange();
    state.undoIndex += step;
    editor.replaceSource(undoStack[state.undoIndex]);
    followLevel(text, source.value);
    state.undoTime = -1e9;
    state.newBox = '';
    editor.clearSelection();
    if (!kept) showChange.keepLevel();
    if (kept) updateTo(kept[side], kept.boxes?.[side]);
    else {
      let to;
      editor.update(false, () => (to = showChange.look()).view);
      // without a drawing of the text, as with an error in it, there is nowhere to go
      if (to && to.level !== state.level) editor.goTo(to.level);
    }
    updateUndoButtons();
  };

  // draws the text with the level and the view of a screen kept before. The focus of a box goes to the one that moved
  const updateTo = (screen, box) => {
    const from = state.level,
      focused = document.activeElement?.closest('#drawing .n');
    state.level = screen.level;
    state.found = screen.found;
    editor.update(false);
    // the text typed right after the move is in the same step: with an error in it, the drawing on the screen stays
    if (state.errorLine) state.level = from;
    if (state.level !== screen.level || state.errorLine) return;
    if (from !== state.level)
      try {
        editor.writeAddress(state.level, true);
      } catch {}
    editor.showScreen(screen);
    if (box && focused) editor.focusQuietly(box, { still: true });
  };

  // The open box went to another owner, and the level with it: { before, after } are the texts, { from, to } its paths.
  // Undoing or redoing that step takes the level along too
  const levelMoves = [];
  const keepLevelMove = move => levelMoves.push(move);
  const followLevel = (was, now) => {
    for (const { before, after, from, to } of levelMoves) {
      const [old, path] = was === after && now === before ? [to, from] : was === before && now === after ? [from, to] : [];
      if (!old || !(state.level + '.').startsWith(old + '.')) continue;
      state.level = path + state.level.slice(old.length);
      try {
        editor.writeAddress(state.level);
      } catch {}
      return;
    }
  };

  // the steps as they are now, and the way back to them, as if nothing had been written since
  const keepSteps = () => ({ steps: undoStack.slice(), screens: screens.slice(), at: state.undoIndex });

  const goBackTo = ({ steps, screens: kept, at }) => {
    undoStack.splice(0, undoStack.length, ...steps);
    screens.splice(0, screens.length, ...kept);
    state.undoIndex = at;
    state.undoTime = -1e9;
    editor.replaceSource(steps[at]);
    editor.update(true);
    updateUndoButtons();
  };

  $('undo').onclick = () => undo(-1);

  $('redo').onclick = () => undo(1);

  // a click on the buttons keeps the focus where it was, in the code or in the drawing
  for (const id of ['undo', 'redo']) $(id).addEventListener('mousedown', e => e.preventDefault());

  Object.assign(editor, { undoStack, record, updateUndoButtons, undo, keepScreens, keepLevelMove, keepSteps, goBackTo });
})(globalThis.Arc23);
