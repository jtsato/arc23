// What changes while the editor is in use and is read by more than one file.
(Arc23 => {
  const { DEFAULT_STYLE } = Arc23;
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
      // the name of a style, one of STYLES
      style: DEFAULT_STYLE,
      // light or dark, the same for the whole tool and for every style
      theme: 'light',
      // visible area: x, y, width and height
      view: [0, 0, 100, 100],
      // line with an error in the text as it is now, or 0, also before the error shows. Only code.js writes it
      errorLine: 0,
      // null, { type: box, id }, { type: boxes, ids }, { type: arrow, line } or { type: domain, name }
      selection: null,
      // code, both or diagram; the initial choice is made for the screen width
      screenMode: null,
      // select, hand or connect
      mode: 'select',
      // box where the connection being drawn starts
      linkFrom: null,
      // box just added, still with the name of its kind
      newBox: '',
      // the box whose list of connected boxes opened the panel of an arrow, or false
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
      // the text of the open drawing as this tab last read or saved it
      savedText: null,
      // the last text of the open drawing with no error in it, if there was one
      validText: '',
      press: null,
      lastTap: [0, ''],
      drag: null,
      heldMode: null,
    },
  };
})(globalThis.Arc23);
