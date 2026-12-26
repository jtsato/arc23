// The properties panel of the selected box or arrow.
(Arc23 => {
  const { editor, GCP, AWS, AZURE, PRODUCTS, escapeXml, parse, copyBoxes, addMetadata, setMetadata, renameMetadata } = Arc23;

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

  const kindOptions = k =>
    [
      [t('panel.generic'), Object.keys(KIND_NAMES)],
      [t('panel.gcp'), Object.keys(GCP)],
      [t('panel.aws'), Object.keys(AWS)],
      [t('panel.azure'), Object.keys(AZURE)],
    ]
      .map(
        ([g, l]) =>
          `<optgroup label="${g}">${l.map(x => `<option value="${x}"${x === k ? ' selected' : ''}>${escapeXml(kindLabel(x))}</option>`).join('')}</optgroup>`,
      )
      .join('');

  // Only one metadata row is edited at a time. A new row is a draft until named.
  const listOf = v => [v].flat();
  let metadataBox = null, openKey = null, newMetadata = false, renderedSelection = null, renderingPanel = false;
  let newBoxTitleEdit = null;

  function metadataValues(key, values) {
    return values.map((v, i) => `<div class="metadata-value-line"><input class="metadata-value" value="${escapeXml(v)}" autocomplete="off" spellcheck="false" data-i="${i}" aria-label="${escapeXml(t('panel.itemValue', { name: key, n: i + 1 }))}">${values.length > 1 ? `<button type="button" data-action="metadata-value-delete" data-i="${i}" aria-label="${escapeXml(t('panel.metadataValueDelete', { name: key, value: v }))}">×</button>` : ''}</div>`).join('');
  }

  function metadataSection(n, draftValues) {
    const button = (action, text, more = '') => `<button type="button" data-action="${action}"${more}>${text}</button>`,
      input = (className, value, more = '') => `<input class="${className}" value="${escapeXml(value)}" autocomplete="off" spellcheck="false"${more}>`,
      edit = (key, values, fresh = false) => `<div class="metadata-edit" data-key="${escapeXml(key)}"${fresh ? ' data-new="true"' : ''}>
        <label>${t('panel.metadataKeyLabel')}${input('metadata-key', key, ` aria-label="${escapeXml(t('panel.metadataKeyLabel'))}"`)}</label>
        <span class="metadata-label">${t('panel.metadataValuesLabel')}</span>${metadataValues(key, values)}
        ${button('metadata-value-add', t('panel.valueAdd'), ' class="metadata-more"')}${fresh ? '' : button('metadata-delete', '<span aria-hidden="true">🗑</span> ' + t('panel.metadataDelete'), ' class="outline danger metadata-delete"')}</div>`,
      rows = Object.entries(n.metadata || {}).map(([key, value]) => {
        const values = listOf(value), expanded = !newMetadata && openKey === key;
        return `<div class="metadata-row"><button type="button" class="metadata-summary" data-action="metadata-open" data-key="${escapeXml(key)}" aria-expanded="${expanded}" aria-label="${escapeXml(key + ': ' + values.join(', '))}"><span>${escapeXml(key)}</span><span>${escapeXml(values.join(', '))}</span></button>${expanded ? edit(key, values) : ''}</div>`;
      }).join('');
    return `<fieldset class="metadata" data-box="${escapeXml(n.id)}"><legend>${t('panel.metadata')}</legend>${rows}${newMetadata ? edit('', draftValues || [''], true) : ''}${button('metadata-add', t('panel.metadataAdd'), ' class="outline metadata-add"')}</fieldset>`;
  }

  function writeMetadata(text, ownStep) {
    try { parse(text); } catch (e) {
      const m = coreText(e);
      toast(() => m[0].toUpperCase() + m.slice(1) + '.');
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
    const target = selector === '.metadata-summary' ? [...panel.querySelectorAll(selector)].find(x => x.dataset.key === focusKey) : panel.querySelector(selector);
    target?.focus();
  }

  function syncMetadataSummary(group) {
    const summary = group.closest('.metadata-row')?.querySelector('.metadata-summary');
    if (!summary) return;
    const key = group.dataset.key, value = [...group.querySelectorAll('.metadata-value')].map(input => input.value).join(', '),
      spans = summary.querySelectorAll('span');
    summary.dataset.key = key;
    spans[0].textContent = key;
    spans[1].textContent = value;
    summary.setAttribute('aria-label', key + ': ' + value);
  }

  const badKey = name => ({ key: 'error.metadataKey', values: { name }, m: `"${name}" cannot be a key` });
  function renamedKey(field) {
    const group = field.closest('.metadata-edit'), old = group.dataset.key, name = field.value.trim(),
      id = field.closest('.metadata').dataset.box, fresh = group.hasAttribute('data-new');
    if (fresh && !name) return true;
    if (!fresh && name === old) { field.value = old; return true; }
    if (!/^[A-Za-z]\w*$/.test(name)) {
      const m = coreText(badKey(name));
      toast(() => m[0].toUpperCase() + m.slice(1) + '.');
      if (!fresh) field.value = old;
      return false;
    }
    const node = state.model.nodes.get(id);
    if (!node || (!fresh && node.metadata?.[old] === undefined)) return false;
    const values = [...group.querySelectorAll('.metadata-value')].map(x => cleanText(x.value));
    if (writeMetadata(fresh ? addMetadata(source.value, id, name, values) : renameMetadata(source.value, id, old, name), true)) {
      group.dataset.key = openKey = name;
      group.removeAttribute('data-new');
      newMetadata = false;
      field.value = name;
      group.querySelectorAll('.metadata-value').forEach((input, i) => {
        input.setAttribute('aria-label', t('panel.itemValue', { name, n: i + 1 }));
        input.parentElement.querySelector('[data-action="metadata-value-delete"]')?.setAttribute('aria-label', t('panel.metadataValueDelete', { name, value: input.value }));
      });
      if (fresh) {
        group.insertAdjacentHTML('beforeend', `<button type="button" data-action="metadata-delete" class="outline danger metadata-delete"><span aria-hidden="true">🗑</span> ${t('panel.metadataDelete')}</button>`);
        const active = group.contains(document.activeElement) ? document.activeElement : null,
          start = active?.selectionStart, end = active?.selectionEnd, direction = active?.selectionDirection,
          top = $('panel').scrollTop,
          row = document.createElement('div'), summary = document.createElement('button');
        row.className = 'metadata-row';
        summary.type = 'button';
        summary.className = 'metadata-summary';
        summary.dataset.action = 'metadata-open';
        summary.setAttribute('aria-expanded', 'true');
        summary.innerHTML = '<span></span><span></span>';
        group.before(row);
        row.append(summary, group);
        if (active && document.activeElement !== active) {
          active.focus({ preventScroll: true });
          if (typeof start === 'number') active.setSelectionRange(start, end, direction);
          $('panel').scrollTop = top;
        }
      }
      syncMetadataSummary(group);
      return true;
    }
    if (!fresh) field.value = old;
    return false;
  }

  function typedMetadata(field) {
    const group = field.closest('.metadata-edit');
    if (group.hasAttribute('data-new')) {
      field.parentElement.querySelector('[data-action="metadata-value-delete"]')?.setAttribute('aria-label', t('panel.metadataValueDelete', { name: group.dataset.key, value: field.value }));
      return;
    }
    const key = group.dataset.key, id = state.selection.id,
      values = [...listOf(state.model.nodes.get(id).metadata[key])];
    values[+field.dataset.i] = cleanText(field.value);
    field.parentElement.querySelector('[data-action="metadata-value-delete"]')?.setAttribute('aria-label', t('panel.metadataValueDelete', { name: key, value: field.value }));
    if (writeMetadata(setMetadata(source.value, id, key, values))) syncMetadataSummary(group);
  }

  function metadataAction(action, button) {
    if (!canEdit()) return;
    const id = state.selection.id, group = button.closest('.metadata-edit');
    if (action === 'metadata-open') {
      const key = button.dataset.key;
      if (!newMetadata && openKey === key) { openKey = null; return renderMetadata('.metadata-summary', key); }
      newMetadata = false; openKey = key;
      return renderMetadata('.metadata-value');
    }
    if (action === 'metadata-add') {
      openKey = null; newMetadata = true;
      return renderMetadata('.metadata-key');
    }
    if (!group) return;
    const key = group.dataset.key;
    if (action === 'metadata-delete') {
      const keys = Object.keys(state.model.nodes.get(id).metadata), next = keys[keys.indexOf(key) + 1] || keys[keys.indexOf(key) - 1];
      if (writeMetadata(setMetadata(source.value, id, key, []), true)) { openKey = null; renderMetadata(next ? '.metadata-summary' : '.metadata-add', next); }
      return;
    }
    if (group.hasAttribute('data-new')) {
      const values = [...group.querySelectorAll('.metadata-value')].map(input => input.value);
      if (action === 'metadata-value-add') values.push('');
      else values.splice(+button.dataset.i, 1);
      group.querySelectorAll('.metadata-value-line').forEach(line => line.remove());
      group.querySelector('.metadata-label').insertAdjacentHTML('afterend', metadataValues(key, values));
      const fields = group.querySelectorAll('.metadata-value');
      fields[action === 'metadata-value-add' ? fields.length - 1 : Math.min(+button.dataset.i, fields.length - 1)]?.focus();
      return;
    }
    const values = [...listOf(state.model.nodes.get(id).metadata[key])];
    if (action === 'metadata-value-add') values.push('');
    else values.splice(+button.dataset.i, 1);
    if (writeMetadata(setMetadata(source.value, id, key, values), true)) {
      group.remove();
      renderMetadata(action === 'metadata-value-add' ? '.metadata-value-line:last-of-type .metadata-value' : '.metadata-value');
    }
  }

  // A redraw must not take the cursor away from a control that still represents the same selection.
  function rememberPanelFocus(panel) {
    const el = document.activeElement;
    if (!panel.contains(el)) return null;
    const group = el.closest('.metadata-edit'), summary = el.closest('.metadata-summary');
    return {
      id: el.id, key: group?.dataset.key, fresh: group?.hasAttribute('data-new'),
      summary: summary?.dataset.key, action: el.dataset.action, index: el.dataset.i,
      metadataKey: el.matches('.metadata-key'), metadataValue: el.matches('.metadata-value'),
      start: typeof el.selectionStart === 'number' ? el.selectionStart : null,
      end: typeof el.selectionEnd === 'number' ? el.selectionEnd : null,
      direction: el.selectionDirection, scrollLeft: el.scrollLeft, scrollTop: el.scrollTop,
    };
  }

  function restorePanelFocus(panel, saved) {
    if (!saved) return;
    let el;
    if (saved.summary !== undefined) el = [...panel.querySelectorAll('.metadata-summary')].find(x => x.dataset.key === saved.summary);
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

  function renderPanel() {
    const panel = $('panel'),
      field = (i, l, v, ph = '') =>
        `<label>${l}<input id="${i}" value="${escapeXml(v)}" placeholder="${escapeXml(ph)}" maxlength="140" autocomplete="off"></label>`,
      closeButton = `<button type="button" data-action="close" aria-label="${t('panel.close')}">✕</button>`,
      // the title is always the same, and below it what is selected. One box needs no word on screen, only for who listens
      head = (what, className = 'what') =>
        `<div class="head"><div><h2>${t('panel.label')}</h2><p class="${className}">${what}</p></div>${closeButton}</div>`,
      action = (name, key, className = 'outline') =>
        `<button type="button" class="${className}" data-action="${name}">${t(key)}</button>`;
    const selection = state.selection, selectionKey = selection.type + ':' + (selection.id ?? selection.line ?? selection.ids?.join(',') ?? ''),
      sameSelection = !panel.hidden && renderedSelection === selectionKey,
      focused = sameSelection ? rememberPanelFocus(panel) : null,
      shown = panel.hidden ? null : panel.querySelector('.metadata'), oldGroup = shown?.querySelector('.metadata-edit'),
      sameBox = shown && shown.dataset.box === state.selection.id,
      draft = sameBox && oldGroup && ((newMetadata && oldGroup.hasAttribute('data-new')) || (!newMetadata && oldGroup.dataset.key === openKey))
        ? [oldGroup.querySelector('.metadata-key').value, ...[...oldGroup.querySelectorAll('.metadata-value')].map(x => x.value)] : null,
      top = panel.scrollTop;
    if (sameBox && newMetadata && oldGroup?.hasAttribute('data-new') && !oldGroup.querySelector('.metadata-key').value.trim() && !oldGroup.contains(document.activeElement)) newMetadata = false;
    if (metadataBox !== state.selection.id) { metadataBox = state.selection.id; openKey = null; newMetadata = false; }
    renderedSelection = selectionKey;
    renderingPanel = true;
    panel.hidden = false;
    panel.scrollTop = 0;
    if (state.selection.type === 'boxes') {
      panel.innerHTML = `${head(t('panel.boxes', { n: state.selection.ids.length }))}<p>${state.selection.ids.map(i => escapeXml(state.model.nodes.get(i).title)).join(', ')}</p><div class="buttons">${action('copy', 'panel.copy')}${action('delete', 'panel.delete', 'outline danger')}</div>`;
      restorePanelFocus(panel, focused);
      if (sameSelection) panel.scrollTop = top;
      renderingPanel = false;
      return;
    }
    if (state.selection.type === 'box') {
      const n = state.model.nodes.get(state.selection.id);
      panel.innerHTML = `${head(t('panel.box'), 'what only-read')}${field('box-title', t('panel.title'), n.title)}${field('box-description', t('panel.description'), n.description, t('panel.descriptionHint'))}${field('box-technology', t('panel.technology'), n.ownTech, PRODUCTS[n.kind] ? t('panel.included', { name: PRODUCTS[n.kind][0] }) : t('panel.technologyHint'))}<label>${t('panel.type')}<select id="box-kind">${kindOptions(n.kind)}</select></label>${(() => {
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
<div class="buttons">${action('connect', 'panel.connect')}${action('delete', 'panel.delete', 'outline danger')}${n.kids ? action('open', 'panel.open', 'primary wide') : n.id !== state.level && editor.canOpen(n) ? `<button type="button" class="outline wide" data-action="open" title="${t('panel.detailsTitle')}">${t('panel.details')}</button>` : ''}</div>${metadataSection(n, newMetadata && draft ? draft.slice(1) : null)}`;
      if (draft) {
        const group = panel.querySelector('.metadata-edit');
        if (group) {
          group.querySelector('.metadata-key').value = draft[0];
          if (!newMetadata) {
            group.querySelectorAll('.metadata-value').forEach((input, i) => {
              if (draft[i + 1] !== undefined && cleanText(draft[i + 1]) === input.value) input.value = draft[i + 1];
            });
            syncMetadataSummary(group);
          }
        }
      }
    } else {
      const e = selectedArrow(),
        r = state.model.rels.find(r => r.line === state.selection.line),
        T = i => escapeXml(state.model.nodes.get(i).title),
        endField = (k, name) => {
          const v = r[k],
            a = e && (k === 'a' ? e.a : e.b),
            o = e && state.scene.nodes.find(n => n.id === (k === 'a' ? e.b : e.a)),
            whole =
              state.level && (a === state.level || o?.ext)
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
      panel.innerHTML = `${head(t('panel.connection'))}${e && e.rels.length > 1 ? `<label>${t('panel.group', { n: e.rels.length })}<select id="link-group">${e.rels.map(x => `<option value="${x.line}"${x === r || x.line === r.line ? ' selected' : ''}>${T(x.a)} → ${T(x.b)}${x.label ? ': ' + escapeXml(x.label) : ''}</option>`).join('')}</select></label>` : ''}
${endField('a', t('panel.from'))}${field('link-sentence', t('panel.sentence'), r.label, t('panel.sentenceHint'))}${endField('b', t('panel.to'))}${field('link-protocol', t('panel.protocol'), r.tech, t('panel.protocolHint'))}<label class="checkbox"><input type="checkbox" id="link-async"${r.dash ? ' checked' : ''}>${t('panel.async')}</label>
<div class="buttons">${action('reverse', 'panel.reverse')}${action('delete', 'panel.delete', 'outline danger')}</div>`;
    }
    restorePanelFocus(panel, focused);
    if (sameSelection) panel.scrollTop = top;
    renderingPanel = false;
  }

  $('panel').addEventListener('submit', e => {
    e.preventDefault();
    document.activeElement?.blur();
  });

  $('panel').addEventListener('keydown', e => {
    const group = e.target.closest('.metadata-edit');
    if (!group || e.isComposing) return;
    const undoes = (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key);
    if (undoes && e.target.matches('.metadata-key')) e.target.value = group.dataset.key;
    if (e.key !== 'Escape' && e.key !== 'Enter') return;
    if (e.key === 'Enter' && e.target.closest('button')) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Enter' && (e.target.matches('.metadata-key') || group.hasAttribute('data-new')) && !renamedKey(group.querySelector('.metadata-key'))) return;
    else if (e.key === 'Escape' && e.target.matches('.metadata-key')) e.target.value = group.dataset.key;
    const key = group.dataset.key;
    openKey = null; newMetadata = false;
    renderMetadata(key ? '.metadata-summary' : '.metadata-add', key);
  });

  $('panel').addEventListener('focusout', e => {
    const group = e.target.closest('.metadata-edit[data-new]');
    if (!group) return;
    setTimeout(() => {
      if (group.isConnected && group.hasAttribute('data-new') && !group.querySelector('.metadata-key').value.trim() && !group.contains(document.activeElement)) {
        newMetadata = false;
        group.remove();
      }
    }, 0);
  });

  $('panel').addEventListener('input', e => {
    if (
      !state.selection ||
      state.selection.type === 'boxes' ||
      /^(link-group|link-a|link-b|box-side|box-reference|box-inside)$/.test(e.target.id) ||
      (e.target.closest('.metadata') && !e.target.matches('.metadata-value')) ||
      !canEdit()
    )
      return;
    if (e.target.matches('.metadata-value')) return typedMetadata(e.target);
    const v = i => cleanText($(i).value);
    if (state.selection.type === 'box') {
      const n = state.model.nodes.get(state.selection.id);
      if (e.target.id === 'box-title' && n.id === state.newBox && newBoxTitleEdit?.id !== n.id)
        newBoxTitleEdit = { id: n.id, text: source.value };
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
    if (e.target.id === 'link-a' || e.target.id === 'link-b') return moveEnd(e.target.id.slice(-1), e.target.value);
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
      select({ type: 'arrow', line: +e.target.value });
      return;
    }
    // in the text, a new box gets a name that resembles its title
    if (e.target.id === 'box-title' && state.selection?.id === state.newBox && canEdit()) {
      const n = state.model.nodes.get(state.selection.id),
        before = newBoxTitleEdit?.id === state.selection.id ? newBoxTitleEdit.text : null;
      newBoxTitleEdit = null;
      if (!n) return;
      const p = parentId(n.id), id = freeId(n.title, p, n.kind);
      if (id.replace(/\d+$/, '') === n.id.split('.').pop()) return;
      const { lines, conflicts } = renamedBoxLines(n, id);
      if (conflicts.length) {
        if (before !== null) {
          writeLines(before.split('\n'), true);
          e.target.value = state.model.nodes.get(n.id).title;
        }
        toast(() => t('msg.positionNameConflict', { boxes: conflicts.join(', ') }));
        return;
      }
      state.newBox = (p ? p + '.' : '') + id;
      state.selection = { type: 'box', id: state.newBox };
      writeLines(lines, true);
      $('panel').querySelector('.metadata').dataset.box = state.newBox;
      metadataBox = state.newBox;
    }
  });

  $('panel').addEventListener('click', e => {
    const a = e.target.closest('[data-action]')?.dataset.action;
    if (!a) return;
    if (/^metadata-/.test(a)) return metadataAction(a, e.target.closest('[data-action]'));
    if (a === 'close') clearSelection();
    if (a === 'delete') deleteSelection();
    if (a === 'copy') editor.copyText(copyBoxes(source.value, selectedIds()), editor.copiedMessage());
    if (a === 'open') goTo(state.selection.id);
    if (a === 'connect') {
      const id = state.selection.id;
      clearSelection();
      editor.setMode('connect');
      state.linkFrom = id;
      drawOverlay();
      const title = state.model.nodes.get(id).title;
      toast(() => t('msg.clickUsed', { title }), true);
    }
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

  Object.assign(editor, { renderPanel });
})(globalThis.Arc23);
