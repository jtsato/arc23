// The metadata in the properties: what is done in their rows.
(Arc23 => {
  const { editor, escapeXml, parse, addMetadata, setMetadata, putMetadata, renameMetadata, moveMetadata } = Arc23;

  const {
    state,
    $,
    t,
    source,
    toast,
    canEdit,
    writeLines,
    cleanText,
    coreText,
    idsOf,
    nodesOf,
    entriesOf,
    boxOf,
    valuesOf,
    draftsOf,
    keepDraft,
    dropDraft,
    cleanKey,
    keyProblem,
    noteOf,
    noteHtml,
    showNote,
    fixedKey,
    setFixedKey,
    forgetDrafts,
    startDrafts,
    metadataValues,
    deleteKeyButton,
    ROW_TOOLS,
    isMove,
    toolName,
    rowLine,
  } = editor;

  // Only one metadata row is edited at a time. A new row is a draft until named.
  let metadataBox = null, openKey = null, newMetadata = false;

  // The first key does not go up, nor the last one down, and with other keys, or another order, in one of the boxes none
  // moves. Not with "disabled", which would lose the focus of who got there
  function markEnds() {
    const section = $('panel').querySelector('.metadata');
    if (!section) return;
    const orders = nodesOf(section.dataset.box).map(n => Object.keys(n.metadata ?? {}).join()),
      still = orders.some(order => order !== orders[0]);
    for (const [name, end] of [['up', 0], ['down', -1]]) {
      const all = [...section.querySelectorAll('.metadata-' + name)];
      for (const button of all) {
        button.setAttribute('aria-disabled', still || button === all.at(end));
        button.title = still ? t('panel.metadataOrder') : button.getAttribute('aria-label');
      }
    }
  }

  function metadataSection(box, draftValues) {
    const waiting = draftsOf(box), fresh = waiting.get('');
    const button = (action, text, more = '') => `<button type="button" data-action="${action}"${more}>${text}</button>`,
      input = (className, value, more = '') => `<input class="${className}" value="${escapeXml(value)}" autocomplete="off" spellcheck="false"${more}>`,
      // with several values there is one empty field, and nothing to add to until something is typed in it
      edit = (key, values, isNew = false, mixed = false) => {
        const note = noteOf(box, key);
        return `<div class="metadata-edit" data-key="${escapeXml(key)}"${isNew ? ' data-new="true"' : ''}${mixed ? ' data-mixed' : ''}>
        <label>${t('panel.metadataKeyLabel')}${input('metadata-key', waiting.get(key)?.typed ?? key, ` aria-label="${escapeXml(t('panel.metadataKeyLabel'))}" aria-describedby="metadata-note" aria-invalid="${note.error}"`)}</label>${noteHtml(note, 'metadata-note')}
        <span class="metadata-label">${t('panel.metadataValuesLabel')}</span>${metadataValues(key, mixed ? [''] : values, mixed)}
        ${button('metadata-value-add', t('panel.valueAdd'), ` class="metadata-more"${mixed ? ' hidden' : ''}`)}${isNew && note.error ? deleteKeyButton() : ''}</div>`;
      },
      // a closed row keeps its note, below it
      row = (key, name, values, i, mixed = false) => {
        const expanded = !newMetadata && openKey === key, note = !expanded && noteOf(box, key), noteId = 'metadata-note-' + i;
        return `<div class="metadata-row">${rowLine(key, name, mixed ? t('panel.metadataSeveral') : values.join(', '), expanded, note.text && noteId, mixed)}${expanded ? edit(key, values, false, mixed) : note.text ? noteHtml(note, noteId) : ''}</div>`;
      },
      rows = [...entriesOf(box)].map(([key, { values, mixed }], i) => row(key, key, values, i, mixed)).join('')
        + (fresh && !newMetadata ? row('', fresh.typed, fresh.values, 'new') : '');
    return `<fieldset class="metadata" data-box="${escapeXml(box)}"><legend>${t('panel.metadata')}</legend>${rows}${newMetadata ? edit('', draftValues || fresh?.values || [''], true) : ''}${button('metadata-add', t('panel.metadataAdd'), ' class="outline metadata-add"')}</fieldset>`;
  }

  // The panel is about to be made again, for these boxes. Gives the section and what was typed in its open row, for typeAgain
  function openMetadata(panel, box, sameSelection) {
    const { selection } = state,
      shown = panel.hidden ? null : panel.querySelector('.metadata'), oldGroup = shown?.querySelector('.metadata-edit'),
      sameBox = shown && shown.dataset.box === box,
      draft = sameBox && oldGroup && ((newMetadata && oldGroup.hasAttribute('data-new')) || (!newMetadata && oldGroup.dataset.key === openKey))
        ? [oldGroup.querySelector('.metadata-key').value, ...[...oldGroup.querySelectorAll('.metadata-value')].map(x => x.value)] : null;
    if (forgetDrafts()) metadataBox = null;
    // a box just made, maybe with the name or the title of one that was deleted, starts with nothing waiting
    if (selection.type === 'box' && selection.id === state.newBox && !sameSelection) {
      startDrafts(box);
      metadataBox = null;
    }
    if (sameBox && newMetadata && oldGroup?.hasAttribute('data-new') && !oldGroup.querySelector('.metadata-key').value.trim() && !oldGroup.contains(document.activeElement)) { newMetadata = false; dropDraft(oldGroup); }
    if (metadataBox !== box) {
      metadataBox = box; openKey = null; newMetadata = false;
      // coming back to a box opens the key that waits there
      const [waiting] = box ? draftsOf(box).keys() : [];
      if (waiting !== undefined) { newMetadata = !waiting; openKey = waiting || null; }
    }
    return [box && metadataSection(box, newMetadata && draft ? draft.slice(1) : null), draft];
  }

  function typeAgain(panel, draft) {
    const group = draft && panel.querySelector('.metadata-edit');
    if (group) {
      group.querySelector('.metadata-key').value = draft[0];
      if (!newMetadata) {
        group.querySelectorAll('.metadata-value').forEach((input, i) => {
          if (draft[i + 1] !== undefined && cleanText(draft[i + 1]) === input.value) input.value = draft[i + 1];
        });
        syncMetadataSummary(group);
      }
    }
    markEnds();
  }

  // "change" gives the new text from the one of now. Nothing is written when it cannot be done in every box
  function writeMetadata(change, ownStep) {
    let text;
    try { parse(text = change(source.value)); } catch (e) {
      const m = coreText(e);
      toast('warning', () => m[0].toUpperCase() + m.slice(1) + '.');
      return false;
    }
    if (ownStep) state.undoTime = -1e9;
    writeLines(text.split('\n'), true);
    if (ownStep) state.undoTime = -1e9;
    return true;
  }

  function renderMetadata(selector, focusKey = openKey) {
    const panel = $('panel'), top = panel.scrollTop;
    editor.renderPanel();
    panel.scrollTop = top;
    const target = /^\.metadata-(summary|pencil|up|down)$/.test(selector) ? [...panel.querySelectorAll(selector)].find(x => x.dataset.key === focusKey) : panel.querySelector(selector);
    target?.focus();
  }

  function syncMetadataSummary(group) {
    const summary = group.closest('.metadata-row')?.querySelector('.metadata-summary');
    if (!summary) return;
    const key = group.dataset.key, mixed = group.hasAttribute('data-mixed'),
      value = mixed ? t('panel.metadataSeveral') : valuesOf(group).join(', '),
      spans = summary.querySelectorAll('span');
    summary.dataset.key = key;
    for (const [className, , , text] of ROW_TOOLS) {
      const tool = summary.parentElement.querySelector('.' + className);
      tool.dataset.key = key;
      tool.title = toolName(text, key, value);
      tool.setAttribute('aria-label', tool.title);
    }
    spans[0].textContent = key;
    spans[1].textContent = value;
    spans[1].classList.toggle('several', mixed);
    summary.setAttribute('aria-label', key + ': ' + value);
    markEnds();
  }

  function renamedKey(field) {
    const group = field.closest('.metadata-edit'), old = group.dataset.key, typed = field.value.trim(), name = cleanKey(typed),
      box = boxOf(group), ids = idsOf(box), fresh = group.hasAttribute('data-new');
    // a box that is gone, or a key that is
    if (nodesOf(box).length < ids.length || (!fresh && !entriesOf(box).has(old))) return false;
    if (keyProblem(box, old, typed) && (typed || !fresh)) {
      keepDraft(group);
      showNote(group);
      return false;
    }
    dropDraft(group);
    if (typed && (name !== old || name !== typed)) setFixedKey(name === typed ? null : { box, key: name });
    if ((fresh && !typed) || name === old) {
      field.value = old;
      showNote(group);
      return true;
    }
    const values = valuesOf(group).map(cleanText);
    if (writeMetadata(text => (fresh ? addMetadata(text, ids, name, values) : renameMetadata(text, ids, old, name)), true)) {
      group.dataset.key = openKey = name;
      group.removeAttribute('data-new');
      newMetadata = false;
      field.value = name;
      group.querySelectorAll('.metadata-value').forEach((input, i) => {
        input.setAttribute('aria-label', t('panel.itemValue', { name, n: i + 1 }));
        input.parentElement.querySelector('[data-action="metadata-value-delete"]')?.setAttribute('aria-label', t('panel.metadataValueDelete', { name, value: input.value }));
      });
      if (fresh) {
        // its row has the bin
        group.querySelector('.metadata-delete')?.remove();
        const active = group.contains(document.activeElement) ? document.activeElement : null,
          start = active?.selectionStart, end = active?.selectionEnd, direction = active?.selectionDirection,
          top = $('panel').scrollTop,
          row = document.createElement('div'), line = document.createElement('template');
        row.className = 'metadata-row';
        line.innerHTML = rowLine(name, name, values.join(', '), true);
        group.before(row);
        row.append(line.content, group);
        if (active && document.activeElement !== active) {
          active.focus({ preventScroll: true });
          if (typeof start === 'number') active.setSelectionRange(start, end, direction);
          $('panel').scrollTop = top;
        }
      }
      syncMetadataSummary(group);
      showNote(group);
      return true;
    }
    return false;
  }

  // "entry" is the visit of the person to the field (panel.js)
  function typedMetadata(field, entry) {
    const group = field.closest('.metadata-edit');
    if (group.hasAttribute('data-new')) {
      field.parentElement.querySelector('[data-action="metadata-value-delete"]')?.setAttribute('aria-label', t('panel.metadataValueDelete', { name: group.dataset.key, value: field.value }));
      if (draftsOf(boxOf(group)).has('')) keepDraft(group);
      return;
    }
    const key = group.dataset.key, box = boxOf(group), ids = idsOf(box),
      { values: written, mixed, count } = entriesOf(box).get(key),
      values = mixed ? [''] : [...written],
      before = source.value;
    values[+field.dataset.i] = cleanText(field.value);
    // a space is still nothing typed over the several values
    if (mixed && !values[0]) return;
    field.parentElement.querySelector('[data-action="metadata-value-delete"]')?.setAttribute('aria-label', t('panel.metadataValueDelete', { name: key, value: field.value }));
    // in several boxes, all that is typed in one visit to the field is one step, however slow
    if (ids.length > 1) state.undoTime = entry.written ? performance.now() : -1e9;
    if (!writeMetadata(text => putMetadata(text, ids, key, values))) return;
    if (source.value !== before) entry.written = true;
    if (mixed) {
      group.removeAttribute('data-mixed');
      field.removeAttribute('placeholder');
      group.querySelector('.metadata-more').hidden = false;
    }
    syncMetadataSummary(group);
    // now it is in all of them
    if (count < ids.length) showNote(group);
  }

  function metadataAction(action, button) {
    if (!canEdit()) return;
    const box = boxOf(button), ids = idsOf(box), group = button.closest('.metadata-edit');
    // a note that was already there before this click has been read
    if ((action === 'metadata-open' || action === 'metadata-add') && fixedKey()?.seen) setFixedKey(null);
    if (action === 'metadata-open') {
      const key = button.dataset.key;
      if (!newMetadata && openKey === key) { openKey = null; return renderMetadata(button.matches('.metadata-pencil') ? '.metadata-pencil' : '.metadata-summary', key); }
      newMetadata = !key; openKey = key || null;
      return renderMetadata(draftsOf(box).has(key) ? '.metadata-key' : '.metadata-value');
    }
    if (action === 'metadata-add') {
      openKey = null; newMetadata = true;
      return renderMetadata('.metadata-key');
    }
    if (isMove(action)) {
      const key = button.dataset.key;
      if (button.getAttribute('aria-disabled') === 'true') return button.focus();
      if (writeMetadata(text => moveMetadata(text, ids, key, action === 'metadata-up' ? -1 : 1), true)) renderMetadata('.' + action, key);
      return;
    }
    if (action === 'metadata-delete') {
      // from the bin of a row, or from inside a new key, which has no row
      const key = (group || button).dataset.key, row = button.closest('.metadata-row');
      draftsOf(box).delete(key);
      if (key) {
        if (!writeMetadata(text => setMetadata(text, ids, key, []), true)) return;
        if (openKey === key) openKey = null;
        // the open key may have waited only for this one to go: it is written now, in a step of its own
        const waits = $('panel').querySelector('.metadata-edit'), old = waits?.dataset.key, draft = draftsOf(box).get(old);
        if (draft && !keyProblem(box, old, draft.typed)) renamedKey(waits.querySelector('.metadata-key'));
      } else if (group) newMetadata = false;
      // the row that goes is still on the screen, and the others have the names of now
      const rows = [...$('panel').querySelectorAll('.metadata-row')], at = rows.indexOf(row),
        next = row && (rows[at + 1] ?? rows[at - 1]);
      renderMetadata(next ? '.metadata-summary' : '.metadata-add', next?.querySelector('.metadata-summary').dataset.key);
      return;
    }
    if (!group) return;
    const key = group.dataset.key;
    if (group.hasAttribute('data-new')) {
      const values = valuesOf(group);
      if (action === 'metadata-value-add') values.push('');
      else values.splice(+button.dataset.i, 1);
      group.querySelectorAll('.metadata-value-line').forEach(line => line.remove());
      group.querySelector('.metadata-label').insertAdjacentHTML('afterend', metadataValues(key, values));
      if (draftsOf(box).has('')) keepDraft(group);
      const fields = group.querySelectorAll('.metadata-value');
      fields[action === 'metadata-value-add' ? fields.length - 1 : Math.min(+button.dataset.i, fields.length - 1)]?.focus();
      return;
    }
    const values = [...entriesOf(box).get(key).values];
    if (action === 'metadata-value-add') values.push('');
    else values.splice(+button.dataset.i, 1);
    if (writeMetadata(text => putMetadata(text, ids, key, values), true)) {
      group.remove();
      renderMetadata(action === 'metadata-value-add' ? '.metadata-value-line:last-of-type .metadata-value' : '.metadata-value');
    }
  }

  // Closes the row of metadata. False when something in it still needs the person
  function confirmMetadata(group) {
    const key = group.querySelector('.metadata-key'), fresh = group.hasAttribute('data-new'), fixedBefore = fixedKey();
    // values with no key have nowhere to go
    if (fresh && !key.value.trim() && valuesOf(group).some(v => v.trim())) { key.focus(); return false; }
    if ((document.activeElement === key || fresh || draftsOf(boxOf(group)).has(group.dataset.key)) && !renamedKey(key)) return false;
    const name = group.dataset.key;
    openKey = null; newMetadata = false;
    renderMetadata(name ? '.metadata-summary' : '.metadata-add', name);
    // the key was written in another way just now: its note is still to be read
    return !fixedKey() || fixedKey() === fixedBefore;
  }

  // finishes the row of this key, as finishPanel says (panel.js). "typing" is whether the focus was in it
  function finishMetadata(key, typing) {
    const group = key && key.closest('.metadata-edit');
    if (!group?.isConnected || state.errorLine) return null;
    const fresh = group.hasAttribute('data-new'),
      box = boxOf(group);
    if (fresh && !key.value.trim() && valuesOf(group).some(v => v.trim())) {
      keepDraft(group);
      // or it would be thrown away, as a row left empty
      group.remove();
    } else if (typing || fresh || draftsOf(box).has(group.dataset.key)) renamedKey(key);
    // the next time, the box opens the key that waits
    metadataBox = null;
    const waiting = draftsOf(box).get(group.dataset.key),
      problem = waiting && keyProblem(box, group.dataset.key, waiting.typed),
      title = nodesOf(box).map(n => n.title).join(', ');
    if (!problem) return null;
    return () => {
      if (!waiting.typed.trim()) return t('msg.keyMissing', { title });
      const m = coreText(problem);
      return t('msg.keyWaits', { problem: m[0].toUpperCase() + m.slice(1), title });
    };
  }

  // closes the row without what was being typed in it
  function cancelMetadata(group, field, entry) {
    // a refused key that waited since before goes on waiting
    if (field.matches('.metadata-key') && !entry?.waited) dropDraft(group);
    else if (draftsOf(boxOf(group)).has(group.dataset.key)) {
      field.value = entry.value;
      keepDraft(group);
    }
    openKey = null; newMetadata = false;
    renderMetadata('.metadata-add');
  }

  // the key as it is in the text
  function resetKey(field) {
    const group = field.closest('.metadata-edit');
    field.value = group.dataset.key;
    dropDraft(group);
    showNote(group);
  }

  // the focus leaves a field
  function leaveMetadata(e, renderingPanel) {
    // the other key with this name is gone: what was typed is accepted now, although it did not change
    if (!renderingPanel && e.target.matches('.metadata-key') && e.target.isConnected) {
      const group = e.target.closest('.metadata-edit'), box = boxOf(group), key = group.dataset.key;
      if (draftsOf(box).has(key) && !keyProblem(box, key, e.target.value) && canEdit()) renamedKey(e.target);
    }
    const group = e.target.closest('.metadata-edit[data-new]');
    if (!group) return;
    setTimeout(() => {
      if (group.isConnected && group.hasAttribute('data-new') && !group.querySelector('.metadata-key').value.trim() && !group.contains(document.activeElement)) {
        newMetadata = false;
        dropDraft(group);
        group.remove();
      }
    }, 0);
  }

  // a new box got another name, and the section is still of it
  function moveMetadataTo(box) {
    $('panel').querySelector('.metadata').dataset.box = box;
    metadataBox = box;
  }

  Object.assign(editor, { openMetadata, typeAgain, typedMetadata, metadataAction, renamedKey, confirmMetadata, finishMetadata, cancelMetadata, resetKey, leaveMetadata, moveMetadataTo });
})(globalThis.Arc23);
