// What changes while the editor is in use and is read by more than one file.
(Arc23 => {
  Arc23.editor = {
    state: {
      // box found by the search
      found: '',
      // the parsed model
      model: null,
      // the open level, already laid out
      scene: null,
      // path of the open level; empty in the Overview
      level: '',
      // sketch, c4 or c4-classic
      style: 'sketch',
      // light or dark; empty uses the default of the style
      theme: '',
      // visible area: x, y, width and height
      view: [0, 0, 100, 100],
      // line with an error in the text, or 0
      errorLine: 0,
      // null, { type: box, id }, { type: boxes, ids } or { type: arrow, line }
      selection: null,
      // code, both or diagram; the initial choice is made for the screen width
      screenMode: null,
      // hand, select or connect
      mode: 'hand',
      // box where the connection being drawn starts
      linkFrom: null,
      // box just added, still with the name of its kind
      newBox: '',
      // the panel was opened with Ctrl+Enter, from the box in focus
      panelFromKeyboard: false,
      // the drawing is being made again, and the focus goes back to its box
      rebuilding: false,
      // after a box moves to another owner, the level keeps the direction it had
      keptDirection: null,
      // internal name of the open drawing
      currentId: '',
      // file name of the open drawing
      fileName: 'architecture.arc',
      // the animation of the screen, and what to do when it ends
      frameRequest: null,
      arrive: null,
      // level where the animation is going
      goingTo: '',
      undoIndex: -1,
      // when the last change was recorded
      undoTime: -1e9,
      savedText: null,
      // waits for the person to stop typing
      inputTimer: null,
      press: null,
      lastTap: [0, ''],
      drag: null,
      heldMode: null,
    },
  };
})(globalThis.Arc23);
