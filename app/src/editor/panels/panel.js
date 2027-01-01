// The properties panel: opening and closing it, its focus, Enter and Esc, and which fields it shows.
(Arc23 => {
  const { editor, escapeXml, copyBoxes } = Arc23;

  const {
    state,
    $,
    t,
    onLanguage,
    source,
    selectedIds,
    goTo,
    canEdit,
    cleanText,
    deleteSelection,
    clearSelection,
    isMove,
    openMetadata,
    typeAgain,
    typedMetadata,
    metadataAction,
    renamedKey,
    keyWaits,
    confirmMetadata,
    finishMetadata,
    cancelMetadata,
    resetKey,
    leaveMetadata,
    fitDescription,
    boxFields,
    typedBox,
    changedBox,
    connectFrom,
    connectionFields,
    typedConnection,
    changedConnection,
    reverseConnection,
  } = editor;

  let renderedSelection = null, renderingPanel = false;

  // A redraw must not take the cursor away from a control that still represents the same selection.
  function rememberPanelFocus(panel) {
    const el = document.activeElement;
    if (!panel.contains(el)) return null;
    const group = el.closest('.metadata-edit'), line = el.closest('.metadata-line');
    return {
      id: el.id, key: group?.dataset.key, fresh: group?.hasAttribute('data-new'),
      line: line ? el.className : null, lineKey: el.dataset.key, action: el.dataset.action, index: el.dataset.i,
      metadataKey: el.matches('.metadata-key'), metadataValue: el.matches('.metadata-value'),
      start: typeof el.selectionStart === 'number' ? el.selectionStart : null,
      end: typeof el.selectionEnd === 'number' ? el.selectionEnd : null,
      direction: el.selectionDirection, scrollLeft: el.scrollLeft, scrollTop: el.scrollTop,
    };
  }

  function restorePanelFocus(panel, saved) {
    if (!saved) return;
    let el;
    if (saved.line) el = [...panel.querySelectorAll('.metadata-line button')].find(x => x.className === saved.line && x.dataset.key === saved.lineKey);
    else if (saved.metadataKey || saved.metadataValue || (saved.action && saved.key !== undefined)) {
      const group = [...panel.querySelectorAll('.metadata-edit')].find(x => x.dataset.key === saved.key && x.hasAttribute('data-new') === saved.fresh);
      if (group) {
        if (saved.metadataKey) el = group.querySelector('.metadata-key');
        else if (saved.metadataValue) el = [...group.querySelectorAll('.metadata-value')].find(x => x.dataset.i === saved.index);
        else el = [...group.querySelectorAll('[data-action]')].find(x => x.dataset.action === saved.action && x.dataset.i === saved.index);
      }
    } else if (saved.id) el = document.getElementById(saved.id);
    else if (saved.action) el = [...panel.querySelectorAll('[data-action]')].find(x => x.dataset.action === saved.action);
    if (!el || !panel.contains(el)) return;
    el.focus({ preventScroll: true });
    if (saved.start !== null && typeof el.setSelectionRange === 'function') el.setSelectionRange(saved.start, saved.end, saved.direction);
    el.scrollLeft = saved.scrollLeft;
    el.scrollTop = saved.scrollTop;
  }

  // The last click of the pointer on up, down or a bin, for the next one of a double click. It ends with the panel or the box
  let rowClicked = null;

  function renderPanel() {
    // a domain has no properties
    if (state.selection.type === 'domain') return;
    const panel = $('panel'),
      field = (i, l, v, ph = '') =>
        `<label>${l}<input id="${i}" value="${escapeXml(v)}" placeholder="${escapeXml(ph)}" maxlength="140" autocomplete="off"></label>`,
      closeButton = `<button type="button" data-action="close" aria-label="${t('panel.close')}">✕</button>`,
      // the title is always the same, and below it what is selected. One box needs no word on screen, only for who listens
      head = (what, className = 'what') =>
        `<div class="head"><div><h2>${t('panel.label')}</h2><p class="${className}">${what}</p></div>${closeButton}</div>`,
      action = (name, key, className = 'outline') =>
        `<button type="button" class="${className}" data-action="${name}">${t(key)}</button>`;
    const selection = state.selection, box = selectedIds().join(','), selectionKey = selection.type + ':' + (selection.id ?? selection.line ?? selection.ids?.join(',') ?? ''),
      sameSelection = !panel.hidden && renderedSelection === selectionKey,
      focused = sameSelection ? rememberPanelFocus(panel) : null,
      top = panel.scrollTop;
    if (!sameSelection) rowClicked = null;
    const [metadata, draft] = openMetadata(panel, box, sameSelection);
    renderedSelection = selectionKey;
    renderingPanel = true;
    panel.hidden = false;
    panel.scrollTop = 0;
    if (state.selection.type === 'boxes') {
      panel.innerHTML = `${head(t('panel.boxes', { n: state.selection.ids.length }))}<p>${state.selection.ids.map(i => escapeXml(state.model.nodes.get(i).title)).join(', ')}</p><div class="buttons">${action('copy', 'panel.copy')}${action('delete', 'panel.delete', 'outline danger')}</div>${metadata}`;
    } else if (state.selection.type === 'box') {
      panel.innerHTML = boxFields({ head, field, action }, metadata);
    } else {
      panel.innerHTML = connectionFields({ head, field, action });
    }
    typeAgain(panel, draft);
    fitDescription();
    restorePanelFocus(panel, focused);
    if (sameSelection) panel.scrollTop = top;
    renderingPanel = false;
  }

  $('panel').addEventListener('submit', e => {
    e.preventDefault();
    // from a keyboard on the screen that sends the form in the place of the key
    confirmPanel();
  });

  // Safari takes the focus away from the panel when one of its buttons is pressed: during the click, what counts is where
  // the focus was before the press
  let pressedInside = false,
    clickedInside = false;
  const hasFocus = () => $('panel').contains(document.activeElement),
    inPanel = () => clickedInside || hasFocus();
  $('panel').addEventListener('pointerdown', () => (pressedInside = hasFocus()), true);
  $('panel').addEventListener(
    'click',
    () => {
      clickedInside = pressedInside;
      pressedInside = false;
      setTimeout(() => (clickedInside = false));
    },
    true,
  );

  // The field with the focus: its value when the person got there, what already waited there if it is a key and, once
  // something is typed, how the text was before
  let entry = null,
    // the field that lost the focus only because the window did
    away = null,
    tabbing = false;
  const isTyped = field => field.matches('input:not([type="checkbox"]), textarea');

  $('panel').addEventListener('focusin', e => {
    if (renderingPanel || e.target === away) return;
    const group = e.target.matches('.metadata-key') && e.target.closest('.metadata-edit');
    entry = { value: e.target.value, waited: !!group && keyWaits(group), before: null, written: false };
    // as the browser does with the other fields. Safari puts the cursor at the start a moment later
    if (tabbing && e.target.matches('textarea')) {
      const { target } = e, { value } = target;
      target.select();
      setTimeout(() => document.activeElement === target && target.value === value && target.select());
    }
  });
  $('panel').addEventListener('focusout', e => (away = document.activeElement === e.target ? e.target : null));

  // leaving the field first finishes it, as the name of a new box, which comes from its title
  function leavePanel() {
    clickedInside = true;
    document.activeElement?.blur();
    clearSelection();
    clickedInside = false;
  }

  function confirmPanel() {
    const group = document.activeElement?.closest('.metadata-edit');
    if (!group || confirmMetadata(group)) leavePanel();
  }

  // For whoever closes the panel to go somewhere else: finishes the field being typed. A key that cannot be written, or that
  // is missing, waits in its box. Gives the message that says so, or null
  function finishPanel() {
    const panel = $('panel'),
      key = !panel.hidden && panel.querySelector('.metadata-key'),
      typing = document.activeElement === key;
    if (!panel.hidden && hasFocus()) document.activeElement.blur();
    return finishMetadata(key, typing);
  }

  // the field goes back to what it had, in the text and in the drawing, with the undo steps as they were
  function cancelPanel(field) {
    const group = field.closest('.metadata-edit'), before = entry?.before;
    if (before && isTyped(field)) {
      state.selection = before.selection;
      state.newBox = before.newBox;
      editor.goBackTo(before.steps);
    }
    if (group) cancelMetadata(group, field, entry);
    leavePanel();
  }

  // Enter confirms and closes, and Escape cancels what was being typed and closes. The buttons have their own Enter
  $('panel').addEventListener('keydown', e => {
    tabbing = e.key === 'Tab';
    if (tabbing) setTimeout(() => (tabbing = false));
    const field = e.target;
    if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) && !e.isComposing && field.matches('.metadata-key')) resetKey(field);
    if ((e.key !== 'Escape' && e.key !== 'Enter') || !field.matches('input, textarea, select')) return;
    // the key belongs to who is composing a letter (229 is how Safari says it), or to the open list
    if (e.isComposing || e.keyCode === 229 || (CSS.supports('selector(:open)') && field.matches('select:open'))) return e.stopPropagation();
    // with something in the air in the drawing, Escape is for it
    if (e.key === 'Escape' && state.press) return;
    e.preventDefault();
    e.stopPropagation();
    // held down since before the panel opened
    if (e.repeat) return;
    if (e.key === 'Enter') confirmPanel();
    else cancelPanel(field);
  });

  $('panel').addEventListener('focusout', e => leaveMetadata(e, renderingPanel));

  $('panel').addEventListener('input', e => {
    if (
      !state.selection ||
      /^(link-group|link-a|link-b|box-side|box-reference|box-inside)$/.test(e.target.id) ||
      (e.target.closest('.metadata') && !e.target.matches('.metadata-value')) ||
      !canEdit()
    )
      return;
    if (entry && isTyped(e.target)) entry.before ??= { selection: state.selection, newBox: state.newBox, steps: editor.keepSteps() };
    if (e.target.matches('textarea')) fitDescription();
    if (e.target.matches('.metadata-value')) return typedMetadata(e.target, entry);
    const v = i => cleanText($(i).value);
    if (state.selection.type === 'box') typedBox(e, v);
    else typedConnection(v);
  });

  $('panel').addEventListener('change', e => {
    if (renderingPanel) return;
    if (e.target.matches('.metadata-key')) {
      if (canEdit()) renamedKey(e.target);
      return;
    }
    changedConnection(e);
    // in the text, a new box may have got another name: the panel is still of the same one
    if (changedBox(e)) renderedSelection = 'box:' + state.newBox;
  });

  // The next click of a double click finds under the pointer whatever came to the place of the row. On a bin it does nothing,
  // and on the arrows it goes on moving the same key. The focus stays where the first one left it
  let byFinger = false,
    again = false;
  $('panel').addEventListener('pointerdown', e => (byFinger = e.pointerType === 'touch'), true);
  function rememberClick(e, action, key) {
    rowClicked = { action, key, time: e.timeStamp, x: e.clientX, y: e.clientY };
    // a press outside the panel ends it
    addEventListener('pointerdown', e => $('panel').contains(e.target) || (rowClicked = null), { capture: true, once: true });
  }
  // In the same place and soon after the last one. The system says when two clicks are a double one, and may wait 900 ms for
  // the second; but only Chromium counts the touches, and in the others a short time says it
  $('panel').addEventListener('mousedown', e => {
    const wait = e.detail > 1 ? 900 : byFinger ? 500 : 0;
    again = !!rowClicked && e.timeStamp - rowClicked.time < wait && Math.hypot(e.clientX - rowClicked.x, e.clientY - rowClicked.y) < 20;
    if (again) e.preventDefault();
  });
  $('panel').addEventListener('click', e => {
    let button = e.target.closest('[data-action]');
    // the keyboard clicks with no count (0)
    const goesOn = again && e.detail > 0 && rowClicked;
    again = false;
    if (goesOn) {
      const { action, key } = rowClicked;
      button = isMove(action) && [...$('panel').querySelectorAll('.' + action)].find(x => x.dataset.key === key);
      if (!button) return rememberClick(e, action, key);
    }
    const a = button?.dataset.action;
    rowClicked = null;
    if (e.detail && (a === 'metadata-delete' || isMove(a))) rememberClick(e, a, button.dataset.key);
    if (!a) return;
    if (/^metadata-/.test(a)) return metadataAction(a, button);
    if (a === 'close') clearSelection();
    if (a === 'delete') deleteSelection();
    if (a === 'copy') editor.copyText(copyBoxes(source.value, selectedIds()), editor.copiedMessage());
    if (a === 'open') goTo(state.selection.id);
    if (a === 'connect') connectFrom(state.selection.id);
    if (a === 'reverse' && canEdit()) reverseConnection();
  });

  onLanguage(() => {
    if (state.selection) renderPanel();
  });

  Object.assign(editor, { renderPanel, inPanel, finishPanel });
})(globalThis.Arc23);
