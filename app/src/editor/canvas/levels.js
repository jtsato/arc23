// Levels: opening a box, going back and the address of each level.
(Arc23 => {
  const { editor, buildView, isPerson, BOX_WIDTH, BOX_HEIGHT } = Arc23;
  const { state, drawing, setView, animateTo, stopAnimation, movesTransitions, build } = editor;

  // the level that shows a box inside it, and whether a box is another one or has it inside at any depth. A domain has its
  // systems inside too, though their names in the code do not say it
  const levelOf = id => Arc23.levelOf(state.model, id),
    holds = (outer, id) => Arc23.holds(state.model, outer, id);

  const levelHash = l => (l ? 'n-' + l.replace(/\./g, '-') : '');

  // a box can be open with nothing inside yet; people and external systems, only if the text puts something in them
  const canOpen = n => !!n && (n.kids > 0 || !(isPerson(n.kind) || n.kind === 'external'));

  // The two stages of entering and of leaving a level, in ms: up to the change of level, and after it
  const STAGES = [335, 365];
  // how much farther than the whole level the screen is, inside, at the change of level
  const FAR = 2.5;
  // The speed of a stage is measured against its average: at the start of the first one; at the change, how much
  // above the geometric mean of the two averages; and the most that each stage takes of it there
  const START = 0.3,
    BOOST = 1.7,
    MOST = [2.4, 2.5],
    RISING = 1.35; // from this on, the first stage does not slow down before the change

  // how large the drawing shows with this view
  const scale = v => Math.min(drawing.clientWidth / v[2], drawing.clientHeight / v[3]) || 1;
  const around = ([x, y, w, h], k) => [x - (w * (k - 1)) / 2, y - (h * (k - 1)) / 2, w * k, h * k];
  const zoomBetween = (a, b) => Math.log(scale(b) / scale(a));
  const distance = zoom => Math.max(0.05, Math.abs(zoom));

  // from 0 to 1, with the speeds given at both ends
  const hermite = (k, start, end) => k * k * (3 - 2 * k) + start * k * (1 - k) ** 2 + end * k * k * (k - 1);

  // The curves of the two stages, for how much each one zooms, so that together the zoom, as it is seen, speeds up
  // and then slows down, with the same speed on both sides of the change. The second one is only known after the
  // change: the first is made for what is expected of it, and the second adapts to what it is
  function levelCurves(zoom1, expected) {
    const [ms1, ms2] = STAGES,
      d1 = distance(zoom1),
      ratio = distance(expected) / ms2 / (d1 / ms1),
      most = MOST[1] * ratio,
      end = Math.max(Math.min(BOOST * Math.sqrt(ratio), MOST[0], most), Math.min(RISING, most));
    return {
      first: k => hermite(k, START, end),
      second: zoom2 => {
        const start = Math.min(MOST[1], (end * d1 * ms2) / (ms1 * distance(zoom2)));
        return k => hermite(k, start, 0);
      },
    };
  }

  // The curve for animateTo in which the zoom, as it is seen, follows progress: a small view would otherwise
  // make the zoom explode at the end of the way
  const zooming = (zoom, progress) => k =>
    Math.abs(zoom) < 0.01 ? progress(k) : Math.expm1(-zoom * progress(k)) / Math.expm1(-zoom);

  // Back and forward go through the levels that this tab visited. The browser does not say whether there is one on each side,
  // so each address has its number and the number of the last one: they come back with it, also after a reload. The count
  // is of one drawing, from when it was opened: an address of the one before it, met on the way back, does not count
  const newCount = () => ({ at: 0, last: 0, opening: Date.now() + Math.random() });
  let visit = newCount(),
    // on an address of another drawing: what that address had
    foreign = null;

  // a drawing was opened. The next address written is its first one
  const restartVisits = () => {
    visit = newCount();
    foreign = null;
  };

  // the address of a level: a new step for the browser to go back from, or the same step. Throws when the browser refuses
  const writeAddress = (level, push) => {
    if (!push) return history.replaceState(foreign ? { visit: foreign, now: visit } : { visit }, '', '#' + levelHash(level));
    // whoever goes on from an address of another drawing comes back to it, so it is now the first one of this drawing
    if (foreign) {
      const first = { ...visit, at: 0, last: 1 };
      history.replaceState({ visit: first }, '');
      visit = first;
      foreign = null;
    }
    const next = { ...visit, at: visit.at + 1, last: visit.at + 1 };
    history.pushState({ visit: next }, '', '#' + levelHash(level));
    visit = next;
  };

  // the address on the screen may have been written before this page loaded, or by the person: then it is a new step
  const readVisit = first => {
    try {
      const { visit: saved, now } = history.state || {};
      if (first) visit = now || saved || visit;
      if (saved && saved.opening !== visit.opening) foreign = saved;
      else {
        const at = saved ? saved.at : first || foreign ? 0 : visit.at + 1;
        visit = { ...visit, at, last: saved || first ? visit.last : at };
        foreign = null;
      }
      history.replaceState(foreign ? { visit: foreign, now: visit } : { visit }, '');
    } catch {}
  };
  readVisit(true);

  const canGoBack = () => !foreign && visit.at > 0,
    canGoForward = () => !foreign && visit.at < visit.last;

  // Goes to a view of this level, changes the level, and goes from the first view of the other one to its last.
  // expected is how much the second stage should zoom. arrived and move are the ones of goTo. Without
  // the transition animations, each stage takes no time, and the first view of the other level never shows
  function twoStages(near, expected, change, { arrived, move }) {
    const zoom = zoomBetween(state.view, near),
      curves = levelCurves(zoom, expected),
      moves = movesTransitions(),
      [ms1, ms2] = moves ? STAGES : [0, 0];
    // the second stage may end somewhere else, as in the search: the curve is made for where it goes
    const second = (k, from, to) => {
      const zoom = zoomBetween(from, to);
      return zooming(zoom, curves.second(zoom))(k);
    };
    animateTo(
      near,
      ms1,
      () => {
        const [from, to] = change();
        setView(moves ? from : to);
        arrived?.();
        if (move) return move(ms2, second);
        // the end callback, even with little to do, lets a click or a key arrive at once
        // the wait of the box with the focus of the keyboard counts from the arrival
        animateTo(to, ms2, () => editor.countAgain(), second);
      },
      zooming(zoom, curves.first),
    );
  }

  // how large each level showed, to know how far the way out goes
  const shown = new Map();

  // Opens a level, which ends fitted to the screen. Who asks may add, once the level is on the screen or at once when it is
  // already open:
  // - arrived(): something else to do, as giving the focus. The screen goes on by itself to the whole level
  // - move(ms, ease): the way to another place of the level. It takes the place of the second stage, so it moves the
  //   screen from far away to where it stops. Without ms, it takes its own time;
  //   with 0, it is there before it returns, or the whole level would show for a moment
  function goTo(target, push = true, { arrived, move } = {}) {
    if (state.arrive && target === state.goingTo) return;
    stopAnimation();
    editor.settleDrawing();
    if (target === state.level || (target && !canOpen(state.model.nodes.get(target)))) {
      state.goingTo = state.level;
      arrived?.();
      return move?.();
    }
    // what a button still held had begun is of the level left behind. Every other change of level ends it in update
    editor.endGesture();
    state.found = '';
    state.goingTo = target;
    editor.focusBox();
    editor.clearSelection();
    const from = state.level,
      // entering: the box on screen that is the target, or that holds it
      box = state.scene.nodes.find(n => holds(n.id, target)),
      hasFrom = n => holds(n.id, from),
      // leaving: the level we go to shows a box with the one we are in
      out = !box && buildView(state.model, target).nodes.some(hasFrom),
      change = () => {
        shown.set(from, scale(state.scene.bounds));
        state.level = target;
        build();
      };
    if (push)
      try {
        writeAddress(target, true);
      } catch {
        location.hash = levelHash(target);
      }
    if (box)
      // into the box; inside, from a little farther to the whole level
      twoStages(
        [box.x, box.y, BOX_WIDTH, BOX_HEIGHT],
        Math.log(FAR),
        () => {
          change();
          const t = editor.levelView();
          return [around(t, FAR), t];
        },
        { arrived, move },
      );
    else if (out) {
      // the inverse: back to a little farther; outside, from the box to the whole level
      const t = editor.levelView(),
        far = around(t, FAR);
      twoStages(
        // already almost that far away: farther still, to move back anyway
        scale(state.view) < 2 * scale(far) ? around(state.view, FAR) : far,
        Math.log(scale([0, 0, BOX_WIDTH, BOX_HEIGHT]) / (shown.get(target) || scale(t))),
        () => {
          change();
          const c = state.scene.nodes.find(hasFrom);
          const whole = editor.levelView();
          return [c ? [c.x, c.y, BOX_WIDTH, BOX_HEIGHT] : whole, whole];
        },
        { arrived, move },
      );
    } else {
      change();
      setView(editor.levelView());
      arrived?.();
      move?.(movesTransitions() ? undefined : 0);
    }
  }

  // A click outside the diagram or a key in the middle of the way arrives first, and then does its job at the
  // other level. The diagram has its own, in pointer.js
  const arriveNow = () => {
    if (state.arrive) stopAnimation();
  };
  addEventListener('click', e => drawing.contains(e.target) || arriveNow(), true);
  addEventListener('keydown', e => ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key) || arriveNow(), true);

  // the screen changed size on the way: arrives, before the drawing is made again for the new size
  let size;
  new ResizeObserver(() => {
    const now = drawing.clientWidth + 'x' + drawing.clientHeight;
    if (size && now !== size) arriveNow();
    size = now;
  }).observe(drawing);

  const levelFromHash = () =>
    [...state.model.nodes.values()].find(n => canOpen(n) && '#' + levelHash(n.id) === location.hash)?.id || '';

  // back, forward and the address, by the browser: the person going on, as with a key, so the box with the focus of the
  // keyboard counts its wait again after a search. A change of the address that the tool itself made is already there
  const followAddress = () => {
    readVisit();
    const target = levelFromHash();
    if (target !== (state.arrive ? state.goingTo : state.level)) {
      // the tour is over a level: it closes first, so that the way starts from the screen of the person
      editor.closeTour();
      editor.unhushFocus();
    }
    goTo(target, false);
  };

  addEventListener('hashchange', followAddress);

  addEventListener('popstate', followAddress);

  const goUp = () => goTo(levelOf(state.level));

  // the block that has a box in the text
  const parentId = id => (id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '');

  Object.assign(editor, { levelCurves, levelHash, canOpen, goTo, levelFromHash, goUp, parentId, levelOf, holds, restartVisits, writeAddress, canGoBack, canGoForward });
})(globalThis.Arc23);
