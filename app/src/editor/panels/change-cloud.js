// Change cloud: the action of the Menu, and the panel with what the person should check. The panel is only on the screen:
// nothing of it goes into the model.
(Arc23 => {
  const { editor, CHANGE_CLOUDS, BOX_WIDTH, BOX_HEIGHT, escapeXml } = Arc23;
  const {
    state,
    $,
    source,
    drawing,
    toast,
    update,
    record,
    clearSelection,
    animateTo,
    headedTo,
    fitView,
    isFitted,
    freePart,
    isNarrow,
    sceneBox,
    drawOverlay,
    hushFocus,
    goTo,
    parentId,
    kindLabel,
    setCloud,
    t,
    onLanguage,
  } = editor;

  // '' is Cloud-agnostic, as in the toolbar
  const nameOf = id => CHANGE_CLOUDS.find(c => c.id === id)?.name ?? t('cloud.generic'),
    TARGETS = ['', ...CHANGE_CLOUDS.map(c => c.id)];

  // the options of the Menu, in the order of the toolbar
  const listOptions = () => {
    $('change-cloud-menu').innerHTML = TARGETS.map(
      id => `<button type="button" role="menuitem" tabindex="-1" data-change-cloud="${id}">${escapeXml(nameOf(id))}</button>`,
    ).join('');
  };

  // the change on the screen: its drawing, the text before it, what it found and the lines the person took out
  let shown;

  // whether some cloud has something to do with this text: a box to change, or one held that the person may change
  const canChangeCloud = () => {
    if (!Arc23.convertCloud) return false;
    try {
      return TARGETS.some(id => {
        const r = Arc23.convertCloud(source.value, id);
        return r.changed.length + r.held.length > 0;
      });
    } catch (e) {
      if (!e.line) throw e;
      return false;
    }
  };

  // puts the text in the model and in Undo, with what was typed just before; false with an error in it
  // The zoom and the position stay: with nothing to change, nothing on the screen moves
  const settle = () => {
    const view = state.view;
    update();
    if (state.errorLine) return false;
    animateTo(view, 0);
    return true;
  };

  // a change of the text by the tool, which is one step of Undo by itself
  const rewrite = text => {
    clearSelection();
    editor.replaceSource(text);
    update();
    // what is typed next is another step
    state.undoTime = -1e9;
  };

  // where freeView last put the drawing
  let freeFit = null;

  const isFreeFit = () => !!freeFit && headedTo().every((v, i) => Math.abs(v - freeFit[i]) < 1);

  // A change of the text with the panel on the screen after it. The drawing is fitted again if it was fitted, and stays
  // where the person left it if not
  const keepingView = change => {
    const view = headedTo(),
      { level } = state,
      fitted = isFitted() || isFreeFit();
    change();
    if (!shown || state.level !== level) return;
    if (fitted) fitFree();
    else animateTo(view, 0);
  };

  // The properties close, as they do when a box changes: on a narrow screen they would cover this panel. There the drawing
  // that they had raised comes back at the end of the task, and only then it is known whether it was fitted
  const closeProperties = () => {
    const raised = !$('panel').hidden && isNarrow();
    clearSelection();
    if (raised)
      queueMicrotask(() => {
        animateTo(headedTo(), 0);
        if (shown && isFitted()) fitFree();
      });
  };

  const changeCloud = cloud => keepingView(() => convert(cloud));

  const convert = cloud => {
    if (!settle()) return;
    const before = source.value,
      r = Arc23.convertCloud(before, cloud),
      n = r.changed.length;
    close();
    if (n || r.held.length) closeProperties();
    if (n) rewrite(r.src);
    setCloud(cloud);
    if (!r.approximate.length && !r.held.length) {
      const values = { n, cloud: nameOf(cloud) };
      return n ? toast('done', () => t('change.notice', values)) : toast('info', () => t('change.nothing', values));
    }
    editor.hideToast();
    shown = {
      cloud,
      drawing: state.currentId,
      before: n ? before : null,
      changed: n,
      approximate: r.approximate,
      held: r.held,
      kept: new Set(),
    };
    $('change-cloud-status').textContent = '';
    render();
    $('change-cloud').hidden = false;
    $('change-cloud').focus();
  };

  // the path of levels of a box that is inside another
  const pathOf = id => {
    const ids = id.split('.').slice(0, -1);
    if (!ids.length) return '';
    const titles = ids.map((_, i) => state.model.nodes.get(ids.slice(0, i + 1).join('.')).title);
    return [t('bar.overview'), ...titles].join(' / ');
  };

  const line = (entry, i, reason, held) => {
    const n = state.model.nodes.get(entry.id),
      path = pathOf(entry.id),
      button = (action, text) =>
        `<button type="button" class="outline" data-${action}="${escapeXml(entry.id)}" data-key="${action} ${escapeXml(entry.id)}" aria-describedby="change-line-${i}">${escapeXml(text)}</button>`;
    return `<li><button type="button" class="go" id="change-line-${i}" data-go="${escapeXml(entry.id)}" data-key="go ${escapeXml(entry.id)}"><strong>${escapeXml(n.title)}</strong> ${path ? `<small>${escapeXml(path)}</small> ` : ''}<span>${escapeXml(kindLabel(entry.from))} → ${escapeXml(kindLabel(entry.to))}</span> <span class="why">${escapeXml(reason)}</span></button>${
      held ? `<div>${button('anyway', t('change.anyway'))}${button('keep', t('change.keep'))}</div>` : ''
    }</li>`;
  };

  let written = '';

  // the held boxes as they were found, and the ones of them still with an answer to give
  const stillHeld = () =>
      shown.held.filter(h => {
        const n = state.model.nodes.get(h.id);
        return n?.kind === h.from && n.ownTech;
      }),
    waitingHeld = () => stillHeld().filter(h => !shown.kept.has(h.id));

  // what there is to check in a held box once it is changed: a type of the cloud that is only close to it or, in
  // Cloud-agnostic, a type that would not come back
  const reasonOf = ({ from }) =>
    shown.cloud
      ? Arc23.GENERIC_TARGETS[from][shown.cloud].startsWith('≈') && 'approximate'
      : Arc23.wayBack(from).kind !== from && 'back';

  const reasonText = ({ from, reason }) => {
    if (reason === 'back') {
      const back = Arc23.wayBack(from);
      return t('change.reasonBack', { cloud: nameOf(back.cloud), kind: kindLabel(back.kind) });
    }
    return reason === 'generic' ? t('change.reasonGeneric', { cloud: nameOf(shown.cloud) }) : t('change.reasonApproximate');
  };

  // Written again when the text or the language changes, with the boxes as they are now. A held box is changed once it
  // has the new type, also with a technology written after, and waiting with the old type and a technology; one that was
  // deleted or edited by hand is neither. Undo brings the lines back
  const render = () => {
    const { nodes } = state.model,
      cloud = nameOf(shown.cloud),
      done = shown.held.filter(h => nodes.get(h.id)?.kind === h.to).map(h => ({ ...h, reason: reasonOf(h) })),
      still = stillHeld(),
      waiting = waitingHeld(),
      approximate = [...shown.approximate.filter(c => nodes.get(c.id)?.kind === c.to), ...done.filter(h => h.reason)];
    const lines = [
      ...approximate.map(c => [c, reasonText(c)]),
      ...waiting.map(h => [h, t('change.reasonTechnology', { tech: nodes.get(h.id).ownTech }), true]),
    ];
    const counts = [
      t('change.changed', { n: shown.changed + done.length }),
      t('change.approximate', { n: approximate.length }),
      t('change.unchanged', { n: still.length }),
    ].join(' · ');
    const html = lines.map(([entry, reason, held], i) => line(entry, i, reason, held)).join('');
    $('change-cloud-title').textContent = t('change.title', { cloud });
    // a screen reader hears what a change did. When the panel opens, the counts are already its description
    if (!$('change-cloud').hidden && $('change-cloud-counts').textContent !== counts)
      $('change-cloud-status').textContent = counts;
    $('change-cloud-counts').textContent = counts;
    const exact = !approximate.some(c => c.reason === 'back');
    $('change-cloud-back').hidden = exact;
    // a hidden text that is named here would still be read
    $('change-cloud').setAttribute('aria-describedby', 'change-cloud-counts' + (exact ? '' : ' change-cloud-back'));
    const all = $('change-cloud-all'),
      losesFocus = !waiting.length && document.activeElement === all;
    all.hidden = !waiting.length;
    writeList(html);
    if (losesFocus) focusLine(0);
  };

  const writeList = html => {
    // the same list stays, with the focus where it is
    if (html === written) return;
    const focused = document.activeElement?.dataset.key;
    $('change-cloud-list').innerHTML = written = html;
    $('change-cloud-list').hidden = !html;
    if (focused) [...$('change-cloud-list').querySelectorAll('[data-key]')].find(b => b.dataset.key === focused)?.focus();
  };

  // the focus on a line, or on the last one; with none, on Close
  const focusLine = i => {
    const items = $('change-cloud-list').children;
    (items[Math.min(i, items.length - 1)]?.querySelector('.go') || $('change-cloud-close')).focus();
  };

  const close = () => {
    if (!shown) return;
    // the part under the panel is free again
    if (isFreeFit()) animateTo(fitView(), 160);
    freeFit = null;
    const hadFocus = $('change-cloud').contains(document.activeElement);
    shown = null;
    $('change-cloud').hidden = true;
    if (hadFocus) $('menu-button').focus();
  };

  // after each new text: the panel closes with another drawing and when the change is undone
  const checkChangeCloud = () => {
    if (!shown) return;
    if (state.currentId !== shown.drawing || source.value === shown.before) close();
    else {
      render();
      // a new text fits the drawing to the whole screen
      if (isFitted()) fitFree();
    }
  };

  // the panel is at the right, or a sheet at the bottom
  const isSheet = (panel, d) => panel.width >= d.width - 2;

  // the part of the drawing that the panel and the toolbar leave free, on the screen
  const freeArea = () => {
    const d = drawing.getBoundingClientRect(),
      panel = $('change-cloud').getBoundingClientRect(),
      bar = $('toolbar').getBoundingClientRect();
    let { left, top, right, bottom } = d;
    // the toolbar stands at the left, or lies at the top
    if (bar.width > bar.height) top = bar.bottom;
    else left = bar.right;
    if (isSheet(panel, d)) bottom = panel.top;
    else right = panel.left;
    return { d, x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
  };

  // the view with the middle of an area of the drawing at a point of the screen, and this width
  const viewAt = ([left, top, width, height], { d, x, y }, w) => {
    const unit = w / d.width;
    return [left + width / 2 - (x - d.left) * unit, top + height / 2 - (y - d.top) * unit, w, d.height * unit];
  };

  const MIN_ROOM = 80;

  // The view that fits the drawing to what the panel leaves of the part that the toolbar, the legend and the properties
  // leave. None with less than MIN_ROOM pixels in one direction: the boxes would be under the panel or too small to see
  const freeView = () => {
    const d = drawing.getBoundingClientRect(),
      panel = $('change-cloud').getBoundingClientRect(),
      free = freePart(),
      { fitArea: content } = state.scene;
    // the drawing is hidden, with only the code on the screen
    if (!d.width || !panel.width) return null;
    if (isSheet(panel, d)) free.bottom = Math.max(free.bottom, d.bottom - panel.top + 8);
    else free.right = Math.max(free.right, d.right - panel.left + 8);
    const width = d.width - free.left - free.right,
      height = d.height - free.top - free.bottom;
    freeFit = null;
    if (Math.min(width, height) < MIN_ROOM) return null;
    const zoom = Math.min(width / content[2], height / content[3], 1.5),
      middle = { d, x: d.left + free.left + width / 2, y: d.top + free.top + height / 2 };
    return (freeFit = viewAt(content, middle, d.width / zoom));
  };

  // with no such view, the screen stays
  const fitFree = () => {
    const to = freeView();
    if (!to) return;
    animateTo(to, 0);
    editor.followPanel({ refitted: true });
  };

  // the whole level on the screen, which is where a change of level ends: beside the panel, when it is open
  const levelView = () => (shown && freeView()) || state.scene.bounds;

  const showFree = (id, ms, ease) => {
    const q = sceneBox(id);
    if (!q) return;
    state.found = id;
    drawOverlay();
    const area = freeArea(),
      { d, width, height } = area,
      // never so close that the box does not fit in the free part
      fits = d.width * Math.max(BOX_WIDTH / Math.max(width - 16, 16), BOX_HEIGHT / Math.max(height - 16, 16)),
      w = Math.max(fits, Math.min(state.scene.bounds[2], BOX_WIDTH * 6));
    animateTo(viewAt([q.x, q.y, BOX_WIDTH, BOX_HEIGHT], area, w), ms, () => {}, ease);
  };

  // as a result of the search: to its level and close enough to read, with the box in the middle of the free part
  const goToBox = id => {
    clearSelection();
    hushFocus();
    // the path of levels may take a line more and make the drawing smaller, which fits the level again (start.js): two
    // frames later that is done. With no animation it is done now, so that no other view shows before the last one
    const move = (ms = 240, ease) => {
      if (ms) return requestAnimationFrame(() => requestAnimationFrame(() => showFree(id, ms, ease)));
      editor.prepareVisibleDrawing();
      showFree(id, 0);
    };
    goTo(parentId(id), true, { move });
  };

  // a line that goes away gives the focus to the next one, or to the one before
  const takeOut = (button, action) => {
    const i = [...$('change-cloud-list').children].indexOf(button.closest('li'));
    action();
    if (!shown) return;
    render();
    focusLine(i);
  };

  // Changes the held boxes with these names, in one step of Undo. What was typed just before may have changed them
  const answer = ids =>
    keepingView(() => {
      if (!settle() || !shown) return;
      const entries = stillHeld().filter(h => ids.includes(h.id));
      if (entries.length) rewrite(entries.reduce((text, h) => Arc23.changeAnyway(text, h.id, h.to), source.value));
    });

  $('change-cloud-list').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { go, anyway, keep } = b.dataset;
    if (go) return goToBox(go);
    takeOut(b, () => {
      if (keep) return shown.kept.add(keep);
      answer([anyway]);
    });
  });

  $('change-cloud-all').onclick = () => {
    answer(waitingHeld().map(h => h.id));
    // not every browser gives the focus to a button that is clicked
    if (shown && $('change-cloud-all').hidden) focusLine(0);
  };

  $('change-cloud-close').onclick = close;

  // An answer moves the list, or takes the panel from under the pointer. What is left of the same press, which is the
  // second click of a double click or Enter held down, is not for what came to that place
  const isAnswer = target => !!target.closest?.('#change-cloud-all, #change-cloud [data-anyway], #change-cloud [data-keep]');
  let answered = null,
    heldEnter = false;

  addEventListener(
    'click',
    e => {
      if (answered && e.detail > 1) {
        e.preventDefault();
        return e.stopImmediatePropagation();
      }
      answered = e.detail && isAnswer(e.target) ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
    },
    true,
  );
  // the drawing acts on the press, which does not say its number
  drawing.addEventListener(
    'pointerdown',
    e => {
      if (answered && e.timeStamp - answered.at < 500 && Math.hypot(e.clientX - answered.x, e.clientY - answered.y) < 10)
        e.stopImmediatePropagation();
    },
    true,
  );
  drawing.addEventListener('dblclick', e => answered && e.stopImmediatePropagation(), true);

  $('change-cloud').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      if (!e.repeat) heldEnter = isAnswer(e.target);
      else if (heldEnter) e.preventDefault();
    }
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  });

  onLanguage(() => {
    listOptions();
    if (shown) render();
  });
  listOptions();

  Object.assign(editor, { canChangeCloud, changeCloud, checkChangeCloud, levelView, isFreeFit });
})(globalThis.Arc23);
