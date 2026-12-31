// Undo and redo.
(Arc23 => {
  const { editor } = Arc23;
  const { state, $, source, endNotice } = editor;

  const undoStack = [];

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
      if (undoStack.length > 200) {
        undoStack.shift();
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

  const undo = step => {
    // what was just typed is a step too, and ends what there was to redo
    record(true);
    if (!undoStack[state.undoIndex + step] && undoStack[state.undoIndex + step] !== '') return;
    // before the change, so that a message that comes from it stays
    endNotice();
    const text = undoStack[state.undoIndex];
    state.undoIndex += step;
    editor.replaceSource(undoStack[state.undoIndex]);
    followLevel(text, source.value);
    state.undoTime = -1e9;
    state.newBox = '';
    editor.clearSelection();
    editor.update(false);
    updateUndoButtons();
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
  const keepSteps = () => ({ steps: undoStack.slice(), at: state.undoIndex });

  const goBackTo = ({ steps, at }) => {
    undoStack.splice(0, undoStack.length, ...steps);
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

  Object.assign(editor, { undoStack, record, updateUndoButtons, undo, keepLevelMove, keepSteps, goBackTo });
})(globalThis.Arc23);
