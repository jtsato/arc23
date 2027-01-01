// The label of a box: its texts in a size that can be read, when the zoom makes the ones of the drawing too small, and at
// any zoom when the style cuts the title or the technology of the box. It comes with the focus on a box (selection.js),
// of the mouse or of the keyboard, and leaves with it.
(Arc23 => {
  const { editor, escapeXml } = Arc23;
  const { state, $, drawing, boxElement, freePart, dropMouseFocus } = editor;

  // from this zoom up, in %, the drawing can be read
  const READABLE = 50,
    // from the box to its label, and from the label to the edge of the canvas, in pixels
    GAP = 8,
    EDGE = 4;

  const label = $('box-label');

  // the box with the focus on screen, and whether its label was closed: it does not come back to the same box by itself
  let labeled,
    closed = false;

  // the percentage that the zoom button shows
  const isSmall = () => Math.round((drawing.clientWidth / state.view[2]) * 100) < READABLE;
  // whether the drawing does not show the whole title of a box, or its whole technology
  const isTextCut = id => {
    const { title, tech } = state.model.nodes.get(id),
      { cutsTitle, cutsTech } = state.scene.style.box;
    return !!(cutsTitle?.(title) || cutsTech?.(tech));
  };
  // Of a menu, of the types or of the clouds. The marked row of the connected boxes shows in the drawing, which stays clear
  const hasListOpen = () =>
    !!state.linked || [...document.querySelectorAll('[aria-expanded="true"]')].some(e => e.checkVisibility());

  const write = ({ title, tech, description }) => {
    label.firstElementChild.innerHTML = [
      ['b', title],
      ['small', tech],
      ['span', description],
    ]
      .map(([tag, text]) => (text ? `<${tag}>${escapeXml(text)}</${tag}>` : ''))
      .join('');
  };

  // Under the box, over it or beside it: where the whole label fits, first in the part of the canvas that the toolbar, the
  // legend and the panel leave free. With no such place, as near as the canvas lets it, over the box if it has to be
  const place = box => {
    const canvas = $('canvas').getBoundingClientRect(),
      b = box.getBoundingClientRect(),
      { width: w, height: h } = label.getBoundingClientRect(),
      { left, top, right, bottom } = freePart(),
      whole = [EDGE, EDGE, canvas.width - EDGE, canvas.height - EDGE],
      free = [left, top, canvas.width - right, canvas.height - bottom],
      x = b.x - canvas.x,
      y = b.y - canvas.y,
      middleX = x + (b.width - w) / 2,
      middleY = y + (b.height - h) / 2,
      spots = {
        under: [middleX, y + b.height + GAP],
        over: [middleX, y - GAP - h],
        right: [x + b.width + GAP, middleY],
        left: [x - GAP - w, middleY],
      },
      into = ([at, up], area) => [
        Math.max(area[0], Math.min(at, area[2] - w)),
        Math.max(area[1], Math.min(up, area[3] - h)),
      ],
      // along the side of the box it may slide, and away from the box it may not
      fits = (side, area) => {
        const [slidX, slidY] = into(spots[side], area),
          along = side === 'under' || side === 'over';
        return (
          w <= area[2] - area[0] && h <= area[3] - area[1] && (along ? slidY === spots[side][1] : slidX === spots[side][0])
        );
      };
    let side = 'under',
      area = whole;
    search: for (const a of [free, whole])
      for (const s of Object.keys(spots))
        if (fits(s, a)) {
          side = s;
          area = a;
          break search;
        }
    const [atX, atY] = into(spots[side], area);
    label.dataset.side = side;
    label.style.left = Math.round(atX) + 'px';
    label.style.top = Math.round(atY) + 'px';
  };

  // the screen moved or changed size, or the drawing was made again
  const placeLabel = () => {
    const box = labeled && !closed && !hasListOpen() && boxElement(labeled);
    label.hidden = !box || !(isSmall() || isTextCut(labeled));
    if (label.hidden) return;
    write(state.model.nodes.get(labeled));
    place(box);
  };

  const closeLabel = () => {
    closed = true;
    label.hidden = true;
  };

  // the box with the focus on screen changed; none, with no id
  const labelBox = id => {
    // the drawing is being made again: the box that leaves comes back in it, and keepFocus says so after it
    if (state.rebuilding && !id) return;
    const another = id !== labeled;
    if (another) closed = false;
    labeled = id;
    placeLabel();
    // a long text starts at its top, and not where the one of another box was left
    if (another) label.firstElementChild.scrollTop = 0;
  };

  // the pointer may go over the label, and the box is still the one it is on
  const isOnLabel = e => !label.hidden && label.contains(e.relatedTarget);
  // back on the drawing, what is under the pointer says it
  label.addEventListener('pointerleave', e => drawing.contains(e.relatedTarget) || dropMouseFocus());
  // a click on it does nothing, and the box keeps the focus of the keyboard
  label.addEventListener('mousedown', e => e.preventDefault());
  // The wheel scrolls a text taller than the label, and stops at its ends. Over any other label it is for the drawing, as
  // if the label were not there; with Ctrl, always, or the browser would zoom the whole page
  label.addEventListener(
    'wheel',
    e => {
      const { scrollHeight, clientHeight } = label.firstElementChild;
      // a fraction of a pixel left by the rounding is not a text to scroll
      if (!e.ctrlKey && scrollHeight - clientHeight > 1) return;
      e.preventDefault();
      drawing.dispatchEvent(new WheelEvent('wheel', e));
    },
    { passive: false },
  );
  // the person goes on to something else
  drawing.addEventListener('pointerdown', closeLabel);
  document.addEventListener('focusin', e => drawing.contains(e.target) || closeLabel());

  // Esc closes it and does nothing else, wherever the focus is: before anyone else hears the key. Held down, neither
  let closing = false;
  addEventListener(
    'keydown',
    e => {
      closing = e.key === 'Escape' && (!label.hidden || (closing && e.repeat));
      if (!closing) return;
      closeLabel();
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );

  Object.assign(editor, { labelBox, placeLabel, isOnLabel });
})(globalThis.Arc23);
