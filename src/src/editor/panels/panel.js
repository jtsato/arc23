// The properties panel of the selected box or arrow.
(Arc23 => {
  const { editor, CLOUD_LIST, PRODUCTS, escapeXml, interfaceIcon, parse, copyBoxes, addMetadata, setMetadata, putMetadata, renameMetadata, moveMetadata } = Arc23;

  const {
    state,
    $,
    KIND_NAMES,
    kindName,
    kindLabel,
    t,
    onLanguage,
    source,
    animateTo,
    toast,
    selectedIds,
    fitView,
    isFitted,
    selectedArrow,
    drawOverlay,
    goTo,
    canEdit,
    sourceLines,
    writeLines,
    cleanText,
    parentId,
    freeId,
    refineLink,
    endProblem,
    moveEnd,
    deleteSelection,
    SIDES,
    hintOf,
    referencesFor,
    hasHints,
    autoArrange,
    placeBeside,
    renamedBoxLines,
    writeBox,
    writeLink,
    clearSelection,
    select,
    coreText,
  } = editor;

  // the types, in the order of More types
  const kindOptions = k =>
    editor
      .typeGroups([
        [t('panel.generic'), Object.keys(KIND_NAMES)],
        ...CLOUD_LIST.map(c => [c.name, Object.keys(c.kinds), c.id]),
      ])
      .map(
        ([g, l]) =>
          `<optgroup label="${escapeXml(g)}">${l.map(x => `<option value="${x}"${x === k ? ' selected' : ''}>${escapeXml(kindLabel(x))}</option>`).join('')}</optgroup>`,
      )
      .join('');

  // another cloud was chosen: only this list is made again, so the focus and what is being typed stay
  const orderKinds = () => {
    const list = $('box-kind');
    if (list) list.innerHTML = kindOptions(list.value);
  };

  // Only one metadata row is edited at a time. A new row is a draft until named.
  const listOf = v => [v].flat();
  let metadataBox = null, openKey = null, newMetadata = false, renderedSelection = null, renderingPanel = false;

  // The section is of one box or of all the selected ones. "box" is the path of the only one, or all of them with commas
  const idsOf = box => box.split(','),
    nodesOf = box => idsOf(box).map(id => state.model.nodes.get(id)).filter(Boolean);

  // The keys of these boxes: the ones of the first, and then the ones that only the others have. "count" is in how many of
  // them the key is, and "mixed" says that they do not have the same values for it
  function entriesOf(box) {
    const entries = new Map();
    for (const n of nodesOf(box))
      for (const [key, value] of Object.entries(n.metadata ?? {})) {
        const values = listOf(value), entry = entries.get(key);
        if (!entry) entries.set(key, { values, count: 1, mixed: false });
        else {
          entry.count++;
          if (values.length !== entry.values.length || values.some((v, i) => v !== entry.values[i])) entry.mixed = true;
        }
      }
    return entries;
  }

  // A key that cannot be written waits here, by box, or by the set of them in any order, and by the key it was in the text ('' for a new one), until it is
  // corrected or deleted, or another drawing opens. "fixed" is the last key written in another way than it was typed
  const drafts = new Map();
  let draftsDrawing = null, fixed = null;

  const titlesOf = nodes => new Map([...nodes.values()].map(n => [n.id, n.title]));

  const setOf = box => idsOf(box).sort().join(',');

  function draftsOf(box) {
    const { nodes } = state.model, set = setOf(box), ids = idsOf(box), here = ids.every(id => nodes.has(id));
    if (!drafts.has(set) && here) {
      // A box has another path since then: it, or a box around it, was moved or renamed. The end of the path says which
      // one it was. With two that match as well, none takes what waits in another
      const same = (p, q) => {
          const [u, v] = [p, q].map(x => x.split('.').reverse()), i = u.findIndex((name, k) => name !== v[k]);
          return i < 0 ? u.length : i;
        },
        follows = (old, id, { known, titles }) => {
          const { title } = nodes.get(id);
          if (nodes.has(old) || known.has(id) || titles.get(old) !== title) return false;
          const match = same(old, id);
          return ![...nodes.values()].some(x => x.id !== id && x.title === title && !known.has(x.id) && same(old, x.id) >= match)
            && ![...known].some(([x, name]) => x !== old && name === title && !nodes.has(x) && same(x, id) >= match);
        },
        from = [...drafts].filter(([was, draft]) => {
          const before = idsOf(was), gone = before.filter(old => !ids.includes(old)), came = ids.filter(id => !before.includes(id));
          if (!draft.keys.size || gone.length !== came.length) return false;
          const pairs = came.map(id => gone.filter(old => follows(old, id, draft)));
          return pairs.every(p => p.length === 1) && new Set(pairs.flat()).size === came.length;
        });
      if (from.length === 1) {
        const [[was, draft]] = from;
        drafts.set(set, { ...draft, known: titlesOf(nodes) });
        drafts.delete(was);
      }
    }
    const kept = drafts.get(set);
    if (kept && here) {
      const entries = entriesOf(box);
      kept.titles = new Map(ids.map(id => [id, nodes.get(id).title]));
      for (const key of kept.keys.keys()) if (key && !entries.has(key)) kept.keys.delete(key);
    }
    return kept?.keys ?? new Map();
  }

  const boxOf = group => group.closest('.metadata').dataset.box,
    valuesOf = group => [...group.querySelectorAll('.metadata-value')].map(x => x.value),
    dropDraft = group => draftsOf(boxOf(group)).delete(group.dataset.key);

  function keepDraft(group) {
    const box = boxOf(group), keys = draftsOf(box);
    keys.set(group.dataset.key, { typed: group.querySelector('.metadata-key').value, values: valuesOf(group) });
    drafts.set(setOf(box), { titles: new Map(nodesOf(box).map(n => [n.id, n.title])), known: titlesOf(state.model.nodes), keys });
  }

  // the key as the language takes it: no accents, and _ for the spaces
  const cleanKey = typed => typed.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_');

  // why the text cannot have this key in the place of the old one, or null
  function keyProblem(box, old, typed) {
    const name = cleanKey(typed);
    if (name === old && old) return null;
    if (!/^[A-Za-z]\w*$/.test(name)) return { key: 'error.metadataKey', values: { name: typed.trim() } };
    const at = nodesOf(box).map(n => n.metadataBlock?.lines.get(name)).find(line => line !== undefined);
    return at === undefined ? null : { key: 'error.metadataKeyTwice', values: { name, line: at + 1 } };
  }

  // what is said beside a key
  function noteOf(box, key) {
    const draft = draftsOf(box).get(key), problem = draft && keyProblem(box, key, draft.typed);
    if (problem) {
      const m = coreText(problem);
      return { error: true, text: m[0].toUpperCase() + m.slice(1) + '.' };
    }
    if (fixed?.box === box && fixed.key === key) return { error: false, text: t('panel.metadataKeyFixed', { name: key }) };
    const entry = entriesOf(box).get(key), total = idsOf(box).length,
      some = !!entry && !entry.mixed && entry.count < total;
    return { error: false, some, text: some ? t('panel.metadataSome', { n: entry.count, total }) : '' };
  }

  const noteHtml = ({ error, some, text }, id) =>
    `<p class="metadata-note${error ? ' error' : some ? ' some' : ''}" id="${id}" role="status">${escapeXml(text)}</p>`;

  // The note takes room. While a button is pressed it waits, or what is under the pointer would leave before the click
  let pressing = false, waitingNote = null;
  function showNote(group) {
    if (pressing) { waitingNote = group; return; }
    if (!group.isConnected) return;
    const { error, some, text } = noteOf(boxOf(group), group.dataset.key), note = group.querySelector('.metadata-note');
    note.classList.toggle('error', error);
    note.classList.toggle('some', !!some);
    if (note.textContent !== text) note.textContent = text;
    group.querySelector('.metadata-key').setAttribute('aria-invalid', error);
    // the row of a key has its own bin, and a new key has no row yet
    if (error && group.hasAttribute('data-new') && !group.querySelector('.metadata-delete')) group.insertAdjacentHTML('beforeend', deleteKeyButton());
    // what this key was called, or is called now, may be what another one waits for
    group.closest('.metadata').querySelectorAll('.metadata-row').forEach((row, i) => {
      const summary = row.querySelector('.metadata-summary');
      // the row being made for a new key is still empty when its field, on the way into it, tells that it changed
      if (!summary || row.contains(group)) return;
      const old = row.querySelector('.metadata-note'),
        now = noteOf(boxOf(group), summary.dataset.key), id = 'metadata-note-' + i;
      if ((old?.textContent ?? '') === now.text) return;
      old?.remove();
      summary.removeAttribute('aria-describedby');
      if (!now.text) return;
      row.insertAdjacentHTML('beforeend', noteHtml(now, id));
      summary.setAttribute('aria-describedby', id);
    });
  }
  function released() {
    pressing = false;
    const group = waitingNote;
    waitingNote = null;
    if (group) showNote(group);
  }
  $('panel').addEventListener('pointerdown', () => {
    pressing = true;
    if (fixed) fixed.seen = !!$('panel').querySelector('.metadata-note:not(.error, .some, :empty)');
    // the click comes right after the button goes up; with touch, all of it comes after the finger leaves
    const once = { capture: true, once: true };
    addEventListener('mouseup', () => setTimeout(released), once);
    addEventListener('pointerup', e => setTimeout(released, e.pointerType === 'mouse' ? 0 : 400), once);
    addEventListener('pointercancel', released, once);
  }, true);
  function metadataValues(key, values, mixed) {
    return values.map((v, i) => `<div class="metadata-value-line"><input class="metadata-value" value="${escapeXml(v)}"${mixed ? ` placeholder="${escapeXml(t('panel.metadataSeveral'))}"` : ''} autocomplete="off" spellcheck="false" data-i="${i}" aria-label="${escapeXml(t('panel.itemValue', { name: key, n: i + 1 }))}">${values.length > 1 ? `<button type="button" data-action="metadata-value-delete" data-i="${i}" aria-label="${escapeXml(t('panel.metadataValueDelete', { name: key, value: v }))}">×</button>` : ''}</div>`).join('');
  }

  // the same bin as in the recent drawings
  const deleteKeyLabel = () => interfaceIcon('bin') + t('panel.metadataDelete'),
    deleteKeyButton = () => `<button type="button" data-action="metadata-delete" class="outline danger metadata-delete">${deleteKeyLabel()}</button>`;

  // the buttons at the end of the line of a key: class, action, icon and name
  const WAY_ICONS = { up: 'arrow-up', down: 'arrow-down' },
    ROW_TOOLS = [
      ['metadata-up', 'metadata-up', WAY_ICONS.up, 'panel.metadataUp'],
      ['metadata-down', 'metadata-down', WAY_ICONS.down, 'panel.metadataDown'],
      ['metadata-pencil', 'metadata-open', 'pencil', 'panel.metadataEditKey'],
      ['metadata-bin', 'metadata-delete', 'bin', 'panel.metadataDeleteKey'],
    ],
    isMove = action => /^metadata-(up|down)$/.test(action),
    // a new key that waits may have only its value
    toolName = (text, name, value) => t(text, { name: name.trim() || value });

  // it opens with a click on its text or on the pencil
  function rowLine(key, name, value, expanded, noteId, mixed) {
    const does = action => ` data-action="${action}" data-key="${escapeXml(key)}"${action === 'metadata-open' ? ` aria-expanded="${expanded}"` : ''}`,
      // a new key that waits is not in the text yet, and has no place to change
      tools = ROW_TOOLS.filter(([, action]) => key || !isMove(action)).map(([className, action, icon, text]) => {
        const label = escapeXml(toolName(text, name, value));
        return `<button type="button" class="metadata-tool ${className}"${does(action)} aria-label="${label}" title="${label}">${interfaceIcon(icon)}</button>`;
      });
    return `<div class="metadata-line"><button type="button" class="metadata-summary"${does('metadata-open')} aria-label="${escapeXml(name + ': ' + value)}"${noteId ? ` aria-describedby="${noteId}"` : ''}><span>${escapeXml(name)}</span><span${mixed ? ' class="several"' : ''}>${escapeXml(value)}</span></button>${tools.join('')}</div>`;
  }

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
    renderPanel();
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
    if (typed && (name !== old || name !== typed)) fixed = name === typed ? null : { box, key: name };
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

  function typedMetadata(field) {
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
    if ((action === 'metadata-open' || action === 'metadata-add') && fixed?.seen) fixed = null;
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

  // the description is as tall as its lines
  function fitDescription() {
    const area = $('panel').querySelector('textarea');
    if (!area) return;
    watchWidth();
    const fit = () => (area.style.height = area.scrollHeight + area.offsetHeight - area.clientHeight + 'px');
    area.style.height = '';
    fit();
    // with this height the panel may get its scroll bar, which leaves less width and maybe one more line
    if (area.scrollHeight > area.clientHeight) fit();
  }

  // and with another width it has other lines. In the next frame, as the height of the panel changes with it
  // Watched from the first description
  let fittedWidth = 0,
    widths = null;
  function watchWidth() {
    if (widths) return;
    widths = new ResizeObserver(() => {
      const width = $('panel').clientWidth;
      if (!width || width === fittedWidth) return;
      fittedWidth = width;
      requestAnimationFrame(fitDescription);
    });
    widths.observe($('panel'));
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
      shown = panel.hidden ? null : panel.querySelector('.metadata'), oldGroup = shown?.querySelector('.metadata-edit'),
      sameBox = shown && shown.dataset.box === box,
      draft = sameBox && oldGroup && ((newMetadata && oldGroup.hasAttribute('data-new')) || (!newMetadata && oldGroup.dataset.key === openKey))
        ? [oldGroup.querySelector('.metadata-key').value, ...[...oldGroup.querySelectorAll('.metadata-value')].map(x => x.value)] : null,
      top = panel.scrollTop;
    if (!sameSelection) rowClicked = null;
    if (draftsDrawing !== state.currentId) { draftsDrawing = state.currentId; drafts.clear(); fixed = null; metadataBox = null; }
    // a box just made, maybe with the name or the title of one that was deleted, starts with nothing waiting
    if (selection.type === 'box' && selection.id === state.newBox && !sameSelection) {
      for (const set of [...drafts.keys()]) if (idsOf(set).includes(box)) drafts.delete(set);
      drafts.set(box, { known: new Set(), keys: new Map() });
      metadataBox = null;
      if (fixed && idsOf(fixed.box).includes(box)) fixed = null;
    }
    if (sameBox && newMetadata && oldGroup?.hasAttribute('data-new') && !oldGroup.querySelector('.metadata-key').value.trim() && !oldGroup.contains(document.activeElement)) { newMetadata = false; dropDraft(oldGroup); }
    if (metadataBox !== box) {
      metadataBox = box; openKey = null; newMetadata = false;
      // coming back to a box opens the key that waits there
      const [waiting] = box ? draftsOf(box).keys() : [];
      if (waiting !== undefined) { newMetadata = !waiting; openKey = waiting || null; }
    }
    renderedSelection = selectionKey;
    renderingPanel = true;
    const metadata = box && metadataSection(box, newMetadata && draft ? draft.slice(1) : null);
    panel.hidden = false;
    panel.scrollTop = 0;
    if (state.selection.type === 'boxes') {
      panel.innerHTML = `${head(t('panel.boxes', { n: state.selection.ids.length }))}<p>${state.selection.ids.map(i => escapeXml(state.model.nodes.get(i).title)).join(', ')}</p><div class="buttons">${action('copy', 'panel.copy')}${action('delete', 'panel.delete', 'outline danger')}</div>${metadata}`;
    } else if (state.selection.type === 'box') {
      const n = state.model.nodes.get(state.selection.id);
      panel.innerHTML = `${head(t('panel.box'), 'what only-read')}${field('box-title', t('panel.title'), n.title)}<label>${t('panel.description')}<textarea id="box-description" rows="1" placeholder="${escapeXml(t('panel.descriptionHint'))}" maxlength="140" autocomplete="off" enterkeyhint="done">${escapeXml(n.description)}</textarea></label>${field('box-technology', t('panel.technology'), n.ownTech, PRODUCTS[n.kind] ? t('panel.included', { name: PRODUCTS[n.kind].name }) : t('panel.technologyHint'))}<label>${t('panel.type')}<select id="box-kind">${kindOptions(n.kind)}</select></label>${(() => {
        const x = state.scene.nodes.find(q => q.id === n.id),
          list = x ? referencesFor(x) : [],
          hint = hintOf(n.id);
        return list.length
          ? `<label>${t('panel.position')}<select id="box-side"><option value="">${t('panel.automatic')}</option>${SIDES.map(k => `<option value="${k}"${hint?.side === k ? ' selected' : ''}>${t('side.' + k)}</option>`)
              .join(
                '',
              )}</select></label><label id="box-reference-label"${hint ? '' : ' hidden'}><select id="box-reference" aria-label="${t('panel.reference')}">${hint ? '' : `<option value="">${t('panel.chooseBox')}</option>`}${list.map(y => `<option value="${y.id}"${hint?.y === y.id ? ' selected' : ''}>${escapeXml(y.title)}</option>`).join('')}</select></label>`
          : '';
      })()}
${(() => {
  const q = state.scene.wholeOnly.find(q => q.id === n.id);
  return q
    ? `<label>${t('panel.connectedTo')}<select id="box-inside"><option value="">${t('panel.whole', { title: escapeXml(state.model.nodes.get(state.level).title) })}</option>${state.scene.nodes
        .filter(y => !y.ext)
        .map(y => `<option value="${y.id}">${escapeXml(y.title)}</option>`)
        .join('')}</select></label>`
    : '';
})()}
<div class="buttons">${action('connect', 'panel.connect')}${action('delete', 'panel.delete', 'outline danger')}${n.kids ? action('open', 'panel.open', 'primary wide') : n.id !== state.level && editor.canOpen(n) ? `<button type="button" class="outline wide" data-action="open" title="${t('panel.detailsTitle')}">${t('panel.details')}</button>` : ''}</div>${metadata}`;
    } else {
      const e = selectedArrow(),
        // a row of the list of connected boxes may be of more than one arrow, as two written between the same boxes
        arrows = e && state.panelFromKeyboard ? state.scene.edges.filter(x => x.a === e.a && x.b === e.b) : e ? [e] : [],
        // in the order of the text, whichever of them the arrow shows
        links = arrows.flatMap(x => x.rels).sort((x, y) => x.line - y.line),
        r = state.model.rels.find(r => r.line === state.selection.line),
        T = i => escapeXml(state.model.nodes.get(i).title),
        endField = (k, name) => {
          const v = r[k],
            a = e && (k === 'a' ? e.a : e.b),
            o = e && state.scene.nodes.find(n => n.id === (k === 'a' ? e.b : e.a)),
            whole =
              state.level && !state.scene.self && (a === state.level || o?.ext)
                ? `<option value="${state.level}"${a === state.level ? ' selected' : ''}>${t('panel.whole', { title: T(state.level) })}</option>`
                : '';
          return e
            ? `<label>${name}<select id="link-${k}">${whole}${state.scene.nodes
                .filter(n => n.id === a || !endProblem(k, n.id))
                .map(
                  n =>
                    `<option value="${n.id}"${n.id === a ? ' selected' : ''}>${escapeXml(n.title)}${n.id === a && v !== a ? ' › ' + T(v) : ''}</option>`,
                )
                .join('')}</select></label>`
            : `<p>${name}: <b>${T(v)}</b></p>`;
        };
      panel.innerHTML = `${head(t('panel.connection'))}${links.length > 1 ? `<label>${t(arrows.length > 1 ? 'panel.groups' : 'panel.group', { n: links.length })}<select id="link-group">${links.map(x => `<option value="${x.line}"${x === r || x.line === r.line ? ' selected' : ''}>${T(x.a)} → ${T(x.b)}${x.label ? ': ' + escapeXml(x.label) : ''}</option>`).join('')}</select></label>` : ''}
${endField('a', t('panel.from'))}${field('link-sentence', t('panel.sentence'), r.label, t('panel.sentenceHint'))}${endField('b', t('panel.to'))}${field('link-protocol', t('panel.protocol'), r.tech, t('panel.protocolHint'))}<label class="checkbox"><input type="checkbox" id="link-async"${r.dash ? ' checked' : ''}>${t('panel.async')}</label>
<div class="buttons">${action('reverse', 'panel.reverse')}${action('delete', 'panel.delete', 'outline danger')}</div>`;
    }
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
    entry = { value: e.target.value, waited: !!group && draftsOf(boxOf(group)).has(group.dataset.key), before: null, written: false };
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

  // Closes the row of metadata. False when something in it still needs the person
  function confirmMetadata(group) {
    const key = group.querySelector('.metadata-key'), fresh = group.hasAttribute('data-new'), fixedBefore = fixed;
    // values with no key have nowhere to go
    if (fresh && !key.value.trim() && valuesOf(group).some(v => v.trim())) { key.focus(); return false; }
    if ((document.activeElement === key || fresh || draftsOf(boxOf(group)).has(group.dataset.key)) && !renamedKey(key)) return false;
    const name = group.dataset.key;
    openKey = null; newMetadata = false;
    renderMetadata(name ? '.metadata-summary' : '.metadata-add', name);
    // the key was written in another way just now: its note is still to be read
    return !fixed || fixed === fixedBefore;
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

  // the field goes back to what it had, in the text and in the drawing, with the undo steps as they were
  function cancelPanel(field) {
    const group = field.closest('.metadata-edit'), before = entry?.before;
    if (before && isTyped(field)) {
      state.selection = before.selection;
      state.newBox = before.newBox;
      editor.goBackTo(before.steps);
    }
    if (group) {
      // a refused key that waited since before goes on waiting
      if (field.matches('.metadata-key') && !entry?.waited) dropDraft(group);
      else if (draftsOf(boxOf(group)).has(group.dataset.key)) {
        field.value = entry.value;
        keepDraft(group);
      }
      openKey = null; newMetadata = false;
      renderMetadata('.metadata-add');
    }
    leavePanel();
  }

  // Enter confirms and closes, and Escape cancels what was being typed and closes. The buttons have their own Enter
  $('panel').addEventListener('keydown', e => {
    tabbing = e.key === 'Tab';
    if (tabbing) setTimeout(() => (tabbing = false));
    const field = e.target;
    if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) && !e.isComposing && field.matches('.metadata-key')) {
      const group = field.closest('.metadata-edit');
      field.value = group.dataset.key;
      dropDraft(group);
      showNote(group);
    }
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

  $('panel').addEventListener('focusout', e => {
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
  });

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
    if (e.target.matches('.metadata-value')) return typedMetadata(e.target);
    const v = i => cleanText($(i).value);
    if (state.selection.type === 'box') {
      const n = state.model.nodes.get(state.selection.id);
      writeBox(n, $('box-kind').value, v('box-title') || kindName(n.kind), v('box-description'), v('box-technology'));
      if (e.target.id === 'box-kind') renderPanel();
    } else {
      const r = state.model.rels.find(r => r.line === state.selection.line);
      writeLink(r, r.ra, $('link-async').checked ? '-->' : '->', r.rb, v('link-sentence'), v('link-protocol'));
    }
  });

  $('panel').addEventListener('change', e => {
    if (renderingPanel) return;
    if (e.target.matches('.metadata-key')) {
      if (canEdit()) renamedKey(e.target);
      return;
    }
    if (e.target.id === 'link-a' || e.target.id === 'link-b') {
      const { id, value } = e.target,
        top = $('panel').scrollTop;
      moveEnd(id.slice(-1), value);
      // in another line of the code the panel is made again, as for another arrow: the person goes on from the same field
      $(id)?.focus({ preventScroll: true });
      $('panel').scrollTop = top;
      return;
    }
    if (e.target.id === 'box-inside') {
      const q = state.scene.wholeOnly.find(q => q.id === state.selection.id);
      if (q && e.target.value) refineLink(q.id, e.target.value, q.rels);
      return;
    }
    if (e.target.id === 'box-side' || e.target.id === 'box-reference') {
      const l = $('box-side').value,
        y = $('box-reference').value,
        id = state.selection.id;
      $('box-reference-label').hidden = !l;
      if (!l) {
        placeBeside(id, '');
        renderPanel();
      } else if (y) {
        placeBeside(id, l, y);
        renderPanel();
      } else $('box-reference').focus();
      return;
    }
    if (e.target.id === 'link-group') {
      select({ type: 'arrow', line: +e.target.value }, false, state.panelFromKeyboard);
      // the panel is made again for the other connection: the person may go on to the next one
      $('link-group')?.focus({ preventScroll: true });
      return;
    }
    // in the text, a new box gets a name that resembles its title
    if (e.target.id === 'box-title' && state.selection?.id === state.newBox && canEdit()) {
      const n = state.model.nodes.get(state.selection.id);
      if (!n) return;
      // the first free name that leaves every reference with a way to its box
      let lines = null;
      const p = parentId(n.id),
        id = freeId(n.title, p, n.kind, { own: n.id, refused: name => !(lines = renamedBoxLines(n, name)) }),
        own = n.id.split('.').pop();
      if (id === own || id.replace(/\d+$/, '') === own) return;
      const kept = drafts.get(n.id);
      drafts.delete(n.id);
      state.newBox = (p ? p + '.' : '') + id;
      if (kept) drafts.set(state.newBox, kept);
      if (fixed?.box === n.id) fixed.box = state.newBox;
      state.selection = { type: 'box', id: state.newBox };
      writeLines(lines, true);
      $('panel').querySelector('.metadata').dataset.box = state.newBox;
      metadataBox = state.newBox;
      renderedSelection = 'box:' + state.newBox;
    }
  });

  // starts a connection at a box: the next one chosen is its other end
  const connectFrom = id => {
    clearSelection();
    editor.setMode('connect');
    state.linkFrom = id;
    drawOverlay();
    const { title } = state.model.nodes.get(id);
    toast('tip', () => t('msg.clickUsed', { title }), 'stays');
  };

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
    if (a === 'reverse' && canEdit()) {
      state.undoTime = -1e9;
      const r = state.model.rels.find(r => r.line === state.selection.line);
      writeLink(r, r.rb, r.dash ? '-->' : '->', r.ra, r.label, r.tech);
      renderPanel();
      if (isFitted()) animateTo(fitView(), 160);
    }
  });

  onLanguage(() => {
    if (state.selection) renderPanel();
  });

  Object.assign(editor, { renderPanel, orderKinds, inPanel, finishPanel, connectFrom });
})(globalThis.Arc23);
