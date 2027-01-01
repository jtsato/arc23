// Where the screen is over the drawing.
(Arc23 => {
  const { editor } = Arc23;

  const {
    state,
    $,
    drawing,
    isNarrow,
    t,
    onLanguage,
    readSaved,
    save,
  } = editor;

  // where the screen is going: during an animation, state.view is a point of the way
  let heading,
    // the view that slideTo goes to, until it arrives
    sliding = null;

  // Whoever uses the voice says what is seen in the button, so its name has the percentage. The title is the same, or a
  // screen reader would read both
  const nameZoom = () => {
    const button = $('zoom-level');
    button.title = button.ariaLabel = `${t('bar.zoomOptions')}: ${button.textContent.trim()}`;
  };
  nameZoom();
  onLanguage(nameZoom);

  const showView = v => {
    state.view = v;
    const box = v.join(' ');
    // the boxes move away from under a still mouse
    if (box !== drawing.getAttribute('viewBox')) editor.dropMouseFocus?.();
    drawing.setAttribute('viewBox', box);
    editor.placeLabel?.();
    editor.placeDomainField?.();
    const percent = Math.round((drawing.clientWidth / v[2]) * 100) + '%';
    // not in every step of an animation, but only when it changes
    if ($('zoom-level').textContent === percent) return;
    $('zoom-level').textContent = percent;
    nameZoom();
  };

  // The scene that was open when the view was chosen: a view is of the area that this scene was made for. Setting the same
  // view again after a new drawing, as when the theme changes, does not choose another one
  let viewScene = null;
  const headTo = v => {
    if (v !== heading && v !== state.view) viewScene = state.scene;
    heading = v;
  };

  const setView = v => {
    headTo(v);
    showView(v);
  };

  const headedTo = () => heading;

  const endSlide = () => {
    if (!sliding) return false;
    cancelAnimationFrame(state.frameRequest);
    setView(sliding);
    sliding = null;
    return true;
  };

  // Stops the animation. If it has an end callback, as on the way to another level, arrives at its end at once, and
  // at the end of the one that the callback starts. A slide arrives too
  const stopAnimation = () => {
    let arrived = endSlide();
    cancelAnimationFrame(state.frameRequest);
    while (state.arrive) {
      const arrive = state.arrive;
      state.arrive = null;
      arrive();
      cancelAnimationFrame(state.frameRequest);
      arrived = true;
    }
    heading = state.view;
    return arrived;
  };

  // ease says how much of the way, from one view to the other, is done at each fraction of the time; by default, it
  // starts fast and slows down
  const animateTo = (to, ms, done, ease = k => k * (2 - k)) => {
    cancelAnimationFrame(state.frameRequest);
    state.arrive = null;
    sliding = null;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches || !ms) {
      setView(to);
      done && done();
      return;
    }
    headTo(to);
    const a = state.view,
      t0 = performance.now(),
      f = t => {
        const k = Math.min(1, Math.max(0, (t - t0) / ms)),
          e = ease(k, a, to);
        showView(a.map((v, i) => v + (to[i] - v) * e));
        if (k < 1) state.frameRequest = requestAnimationFrame(f);
        else {
          state.arrive = null;
          sliding = null;
          done && done();
        }
      };
    state.arrive =
      done &&
      (() => {
        setView(to);
        done();
      });
    state.frameRequest = requestAnimationFrame(f);
  };

  // Transition animations, in the Preferences: the zoom from one level to another. Until the person chooses, or with another
  // value in the storage, it follows the system, as Animate arrows. With the system asking for less motion, animateTo moves
  // nothing even if the person chose it, and a zoom that had begun arrives
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let transitionChoice = readSaved('animateTransitions');

  const animatesTransitions = () => transitionChoice === 'on' || (transitionChoice !== 'off' && !reducedMotion.matches);
  // the choice of the person and what the system asks for
  const movesTransitions = () => animatesTransitions() && !reducedMotion.matches;

  // a zoom that had begun has already arrived: a click or a key does that first (levels.js)
  const setTransitions = on => {
    transitionChoice = on ? 'on' : 'off';
    save('animateTransitions', transitionChoice);
  };

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && state.arrive) stopAnimation();
  });

  // An animation that arrives at once when something else comes in the middle, as a press or a new drawing. It is not
  // state.arrive, which means the way to another level
  const slideTo = (to, ms) => {
    animateTo(to, ms);
    if (state.view !== to) sliding = to;
  };

  // the least height that a drawing is fitted to. In a style whose legend never covers it, it shrinks to what there is
  const leastHeight = () => (state.scene.style.legend.keepsClear ? 0.05 : 80);

  // at the right, the panel or only a gap
  const rightRoom = withPanel => (withPanel ? 296 : 10);

  // The free part of the canvas: how much is taken at each side, in pixels, by the toolbar, the legend and the panel, if it
  // is open. On a narrow screen the panel is at the bottom, over the legend
  const freePart = () => {
    const [left, top, bottom] = state.scene.margins,
      open = !$('panel').hidden,
      narrow = isNarrow();
    return {
      left,
      top,
      right: rightRoom(open && !narrow),
      bottom: open && narrow ? Math.max(bottom, $('canvas').clientHeight - $('panel').offsetTop) : bottom,
    };
  };

  // the view that puts bounds in the middle of the free area, between the toolbar, the legend and the panel, if it is open
  function frameView(bounds, withPanel, max = 1.5) {
    const width = drawing.clientWidth || 600,
      height = drawing.clientHeight || 400,
      [left, top, bottom] = state.scene.margins,
      freeWidth = Math.max(80, width - left - rightRoom(withPanel)),
      freeHeight = Math.max(leastHeight(), height - top - bottom),
      // no floor above the size that fits: a tall drawing must still stay clear of the legend in a low window
      k = Math.max(1e-6, Math.min(freeWidth / bounds[2], freeHeight / bounds[3], max));
    return [
      bounds[0] + bounds[2] / 2 - (left + freeWidth / 2) / k,
      bounds[1] + bounds[3] / 2 - (top + freeHeight / 2) / k,
      width / k,
      height / k,
    ];
  }

  // The last view that the tool chose to fit the drawing. It still counts as fitted when the area has another size and the
  // drawing was not made for it yet, or when it was made again without fitting it, as when the theme changes
  let lastFit = null;

  const fitView = () => (lastFit = frameView(state.scene.fitArea, !$('panel').hidden && !isNarrow()));

  // a new drawing is coming: a view that was fitted to the one of now still counts as fitted
  const keepFit = () => {
    if (state.scene && isLeftFitted(editor.homeView())) lastFit = editor.homeView();
  };

  // Fits the drawing at once, by the tool and not by the person: with the panel over the drawing, this is known by it, also
  // when no new drawing comes with it
  const refit = () => {
    animateTo(fitView(), 0);
    editor.followPanel({ refitted: true });
  };

  const isNear = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1);

  // true while the person has not changed the zoom or the position of the screen. It compares with the views of the area
  // that the scene was made for, so it is still right after the area changes size and before the drawing is made again
  const isFitted = (view = state.view) => state.scene.fits.some(q => isNear(q, view));

  // the same, also for a view that the tool fitted before the last drawing
  const isLeftFitted = view => isFitted(view) || editor.isFreeFit() || (!!lastFit && isNear(lastFit, view));

  // the middle of the part of an area that the toolbar and the legend leave, in pixels
  const middleOf = ({ size: [width, height], margins: [left, top, bottom] }) => [
    (left + width - rightRoom(false)) / 2,
    (top + height - bottom) / 2,
  ];

  // For the area of now, the view with the same zoom as this one, which may be of another area, and the same point in the
  // middle
  const viewForNow = (view, area = viewScene || state.scene) => {
    const unit = view[2] / area.size[0],
      [x, y] = middleOf(area),
      [toX, toY] = middleOf(state.scene),
      [width, height] = state.scene.size;
    return [view[0] + (x - toX) * unit, view[1] + (y - toY) * unit, width * unit, height * unit];
  };

  // How the screen is, or is going to be, for Undo and Redo to bring it back (history.js). The view is without what the
  // panel over the drawing moved it
  const screenNow = (view = editor.homeView()) => ({
    level: state.level,
    view,
    size: state.scene.size,
    margins: state.scene.margins,
    fitted: isLeftFitted(view),
    found: state.found,
  });

  // Goes to the view of screenNow, with its level open. In an area of another size, as in any change of size, a fitted
  // drawing is fitted, and another one keeps its zoom and what is in the middle
  const showScreen = ({ view, size, margins, fitted }) => {
    const same = [...size, ...margins].every((v, i) => v === [...state.scene.size, ...state.scene.margins][i]);
    animateTo(same ? view : fitted ? editor.levelView() : viewForNow(view, { size, margins }), 0);
    editor.followPanel({ refitted: true });
  };

  // The room around the drawing on the screen, in units of it: FIT_MARGIN pixels, or what the ring of the focus needs around
  // a box at the edge, of which RING_GAP pixels may be of the gap before the toolbar. The 20 units that the layout leaves,
  // which the images use, are fewer pixels in a drawing seen from far, and there they stay
  const LAYOUT_MARGIN = 20,
    FIT_MARGIN = 8,
    RING_ROOM = 16,
    RING_GAP = 4;
  const fitMargin = ([, , w, h], room) => {
    const zooms = [w, h].flatMap((side, i) => {
        const inner = side - 2 * LAYOUT_MARGIN;
        return [(room[i] - 2 * FIT_MARGIN) / inner, (room[i] + 2 * RING_GAP) / (inner + 2 * RING_ROOM)];
      }),
      zoom = Math.min(...zooms, 1.5);
    return zoom > 0 ? Math.min(LAYOUT_MARGIN, Math.max(FIT_MARGIN / zoom, RING_ROOM - RING_GAP / zoom)) : LAYOUT_MARGIN;
  };
  const withMargin = ([x, y, w, h], margin) => {
    const less = LAYOUT_MARGIN - margin;
    return [x + less, y + less, w - 2 * less, h - 2 * less];
  };

  const toScene = (x, y) => {
    const p = new DOMPoint(x, y).matrixTransform(drawing.getScreenCTM().inverse());
    return [p.x, p.y];
  };

  const zoomBy = (k, cx, cy) => {
    // the wheel, the pinch, the buttons and the keys end the wait and the focus of a box
    editor.focusBox();
    // the zoom is about a spot of the screen: arriving at once changes what is under it
    const spot = new DOMPoint(cx, cy).matrixTransform(drawing.getScreenCTM());
    if (stopAnimation()) [cx, cy] = toScene(spot.x, spot.y);
    const w = Math.min(state.scene.bounds[2] * 6, Math.max(160, state.view[2] * k));
    k = w / state.view[2];
    setView([cx - (cx - state.view[0]) * k, cy - (cy - state.view[1]) * k, w, state.view[3] * k]);
  };

  const viewCenter = () => [state.view[0] + state.view[2] / 2, state.view[1] + state.view[3] / 2];

  Object.assign(editor, { setView, headedTo, endSlide, stopAnimation, animateTo, animatesTransitions, movesTransitions, setTransitions, slideTo, leastHeight, freePart, frameView, fitView, keepFit, refit, isFitted, isLeftFitted, viewForNow, screenNow, showScreen, fitMargin, withMargin, toScene, zoomBy, viewCenter });
})(globalThis.Arc23);
