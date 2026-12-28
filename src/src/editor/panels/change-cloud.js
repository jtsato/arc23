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

  const nameOf = id => CHANGE_CLOUDS.find(c => c.id === id).name;

  // the options of the Menu
  $('change-cloud-menu').innerHTML = CHANGE_CLOUDS.map(
    c => `<button type="button" role="menuitem" tabindex="-1" data-change-cloud="${c.id}">${escapeXml(c.name)}</button>`,
  ).join('');

  // the change on the screen: its drawing, the text before it, what it found and the lines the person took out
  let shown;

  // whether some cloud has something to do with this text: a box to change, or one held that the person may change
  const canChangeCloud = () => {
    if (!Arc23.convertCloud) return false;
    try {
      return CHANGE_CLOUDS.some(({ id }) => {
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

  const changeCloud = cloud => {
    if (!settle()) return;
    const before = source.value,
      r = Arc23.convertCloud(before, cloud),
      n = r.changed.length;
    close();
    if (n) rewrite(r.src);
    setCloud(cloud);
    if (!r.approximate.length && !r.held.length) {
      const values = { n, cloud: nameOf(cloud) };
      return toast(() => (n ? t('change.notice', values) : t('change.nothing', values)));
    }
    toast('');
    shown = {
      cloud,
      drawing: state.currentId,
      before: n ? before : null,
      changed: n,
      approximate: r.approximate,
      held: r.held,
      kept: new Set(),
    };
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

  // whether the generic type goes to a type of the cloud that is only close to it
  const isClose = h => Arc23.GENERIC_TARGETS[h.from][shown.cloud].startsWith('≈');

  // Written again when the text or the language changes, with the boxes as they are now. A held box is changed once it
  // has the new type, also with a technology written after, and waiting with the old type and a technology; one that was
  // deleted or edited by hand is neither. Undo brings the lines back
  const render = () => {
    const { nodes } = state.model,
      cloud = nameOf(shown.cloud),
      done = shown.held.filter(h => nodes.get(h.id)?.kind === h.to),
      still = shown.held.filter(h => nodes.get(h.id)?.kind === h.from && nodes.get(h.id).ownTech),
      waiting = still.filter(h => !shown.kept.has(h.id)),
      approximate = [...shown.approximate.filter(c => nodes.get(c.id)?.kind === c.to), ...done.filter(isClose)];
    const lines = [
      ...approximate.map(c => [c, c.reason === 'generic' ? t('change.reasonGeneric', { cloud }) : t('change.reasonApproximate')]),
      ...waiting.map(h => [h, t('change.reasonTechnology', { tech: nodes.get(h.id).ownTech }), true]),
    ];
    const counts = [
      t('change.changed', { n: shown.changed + done.length }),
      t('change.approximate', { n: approximate.length }),
      t('change.unchanged', { n: still.length }),
    ].join(' · ');
    const html = lines.map(([entry, reason, held], i) => line(entry, i, reason, held)).join('');
    $('change-cloud-title').textContent = t('change.title', { cloud });
    $('change-cloud-counts').textContent = counts;
    // the same list stays, with the focus where it is
    if (html === written) return;
    const focused = document.activeElement?.dataset.key;
    $('change-cloud-list').innerHTML = written = html;
    $('change-cloud-list').hidden = !html;
    if (focused) [...$('change-cloud-list').querySelectorAll('[data-key]')].find(b => b.dataset.key === focused)?.focus();
  };

  const close = () => {
    if (!shown) return;
    const hadFocus = $('change-cloud').contains(document.activeElement);
    shown = null;
    $('change-cloud').hidden = true;
    if (hadFocus) $('menu-button').focus();
  };

  // after each new text: the panel closes with another drawing and when the change is undone
  const checkChangeCloud = () => {
    if (!shown) return;
    if (state.currentId !== shown.drawing || source.value === shown.before) close();
    else render();
  };

  // the part of the drawing that the panel and the toolbar leave free, on the screen
  const freeArea = () => {
    const d = drawing.getBoundingClientRect(),
      panel = $('change-cloud').getBoundingClientRect(),
      bar = $('toolbar').getBoundingClientRect();
    let { left, top, right, bottom } = d;
    // the toolbar stands at the left, or lies at the top
    if (bar.width > bar.height) top = bar.bottom;
    else left = bar.right;
    // the panel is at the right, or a sheet at the bottom
    if (panel.width >= d.width - 2) bottom = panel.top;
    else right = panel.left;
    return { d, x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
  };

  const showFree = (id, ms, ease) => {
    const q = sceneBox(id);
    if (!q) return;
    state.found = id;
    drawOverlay();
    const { d, x, y, width, height } = freeArea(),
      // never so close that the box does not fit in the free part
      fits = d.width * Math.max(BOX_WIDTH / Math.max(width - 16, 16), BOX_HEIGHT / Math.max(height - 16, 16)),
      w = Math.max(fits, Math.min(state.scene.bounds[2], BOX_WIDTH * 6)),
      unit = w / d.width;
    animateTo(
      [q.x + BOX_WIDTH / 2 - (x - d.left) * unit, q.y + BOX_HEIGHT / 2 - (y - d.top) * unit, w, d.height * unit],
      ms,
      () => {},
      ease,
    );
  };

  // as a result of the search: to its level and close enough to read, with the box in the middle of the free part
  const goToBox = id => {
    clearSelection();
    hushFocus();
    const move = (ms = 240, ease) =>
      // the path of levels may take a line more and make the drawing smaller, which fits the level again (start.js): two
      // frames later that is done
      requestAnimationFrame(() => requestAnimationFrame(() => showFree(id, ms, ease)));
    goTo(parentId(id), true, { move });
  };

  // a line that goes away gives the focus to the next one, or to the one before; with none, to Close
  const takeOut = (button, action) => {
    const i = [...$('change-cloud-list').children].indexOf(button.closest('li'));
    action();
    if (!shown) return;
    render();
    const items = $('change-cloud-list').children;
    (items[Math.min(i, items.length - 1)]?.querySelector('.go') || $('change-cloud-close')).focus();
  };

  $('change-cloud-list').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { go, anyway, keep } = b.dataset;
    if (go) return goToBox(go);
    takeOut(b, () => {
      if (keep) return shown.kept.add(keep);
      const entry = shown.held.find(h => h.id === anyway);
      // what was typed just before may have changed the box
      if (settle() && state.model.nodes.get(anyway)?.kind === entry.from)
        rewrite(Arc23.changeAnyway(source.value, anyway, entry.to));
    });
  });

  $('change-cloud-close').onclick = close;

  $('change-cloud').addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  });

  onLanguage(() => {
    if (shown) render();
  });

  Object.assign(editor, { canChangeCloud, changeCloud, checkChangeCloud });
})(globalThis.Arc23);
