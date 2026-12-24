// The properties panel of the selected box or arrow.
(Arc23 => {
  const { editor, GCP, escapeXml, copyBoxes } = Arc23;

  const {
    state,
    $,
    KIND_NAMES,
    kindName,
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
    SIDE_LABELS,
    hintOf,
    referencesFor,
    hasHints,
    autoArrange,
    placeBeside,
    writeBox,
    writeLink,
    clearSelection,
    select,
  } = editor;

  const kindOptions = k =>
    [
      ['Generic', Object.keys(KIND_NAMES)],
      ['GCP', Object.keys(GCP)],
    ]
      .map(
        ([g, l]) =>
          `<optgroup label="${g}">${l.map(x => `<option value="${x}"${x === k ? ' selected' : ''}>${escapeXml(kindName(x))}</option>`).join('')}</optgroup>`,
      )
      .join('');

  function renderPanel() {
    const panel = $('panel'),
      field = (i, l, v, ph = '') =>
        `<label>${l}<input id="${i}" value="${escapeXml(v)}" placeholder="${escapeXml(ph)}" maxlength="140" autocomplete="off"></label>`,
      closeButton = '<button type="button" data-action="close" aria-label="Close panel">✕</button>';
    panel.hidden = false;
    panel.scrollTop = 0;
    if (state.selection.type === 'boxes') {
      panel.innerHTML = `<div class="head"><h2>${state.selection.ids.length} boxes</h2>${closeButton}</div><p>${state.selection.ids.map(i => escapeXml(state.model.nodes.get(i).title)).join(', ')}</p><div class="buttons"><button type="button" class="outline" data-action="copy">Copy</button><button type="button" class="outline danger" data-action="delete">Delete</button></div>`;
      return;
    }
    if (state.selection.type === 'box') {
      const n = state.model.nodes.get(state.selection.id);
      panel.innerHTML = `<div class="head"><h2>Box</h2>${closeButton}</div>${field('box-title', 'Title', n.title)}${field('box-description', 'Description', n.description, 'What it does')}${field('box-technology', 'Technology', n.ownTech, GCP[n.kind] ? `${GCP[n.kind][0]} is already included` : 'E.g. PostgreSQL')}<label>Type<select id="box-kind">${kindOptions(n.kind)}</select></label>${(() => {
        const x = state.scene.nodes.find(q => q.id === n.id),
          list = x ? referencesFor(x) : [],
          hint = hintOf(n.id);
        return list.length
          ? `<label>Position<select id="box-side"><option value="">Automatic</option>${Object.entries(SIDE_LABELS)
              .map(([k, t]) => `<option value="${k}"${hint?.side === k ? ' selected' : ''}>${t}</option>`)
              .join(
                '',
              )}</select></label><label id="box-reference-label"${hint ? '' : ' hidden'}><select id="box-reference" aria-label="Position reference">${hint ? '' : '<option value="">Choose the box</option>'}${list.map(y => `<option value="${y.id}"${hint?.y === y.id ? ' selected' : ''}>${escapeXml(y.title)}</option>`).join('')}</select></label>`
          : '';
      })()}
${(() => {
  const q = state.scene.wholeOnly.find(q => q.id === n.id);
  return q
    ? `<label>Connected to<select id="box-inside"><option value="">${escapeXml(state.model.nodes.get(state.level).title)} (whole)</option>${state.scene.nodes
        .filter(y => !y.ext)
        .map(y => `<option value="${y.id}">${escapeXml(y.title)}</option>`)
        .join('')}</select></label>`
    : '';
})()}
<div class="buttons"><button type="button" class="outline" data-action="connect">Connect</button><button type="button" class="outline danger" data-action="delete">Delete</button>${n.kids ? '<button type="button" class="primary wide" data-action="open">Open</button>' + (hasHints(n.id) ? '<button type="button" class="outline wide" data-action="arrange">Auto-arrange its contents</button>' : '') : editor.canOpen(n) ? '<button type="button" class="outline wide" data-action="open" title="Opens the inside of this box, to say what it is made of">Details</button>' : ''}</div>`;
    } else {
      const e = selectedArrow(),
        r = state.model.rels.find(r => r.line === state.selection.line),
        T = i => escapeXml(state.model.nodes.get(i).title),
        endField = (k, t) => {
          const v = r[k],
            a = e && (k === 'a' ? e.a : e.b),
            o = e && state.scene.nodes.find(n => n.id === (k === 'a' ? e.b : e.a)),
            whole =
              state.level && (a === state.level || o?.ext)
                ? `<option value="${state.level}"${a === state.level ? ' selected' : ''}>${T(state.level)} (whole)</option>`
                : '';
          return e
            ? `<label>${t}<select id="link-${k}">${whole}${state.scene.nodes
                .filter(n => n.id === a || !endProblem(k, n.id))
                .map(
                  n =>
                    `<option value="${n.id}"${n.id === a ? ' selected' : ''}>${escapeXml(n.title)}${n.id === a && v !== a ? ' › ' + T(v) : ''}</option>`,
                )
                .join('')}</select></label>`
            : `<p>${t}: <b>${T(v)}</b></p>`;
        };
      panel.innerHTML = `<div class="head"><h2>Connection</h2>${closeButton}</div>${e && e.rels.length > 1 ? `<label>This arrow groups ${e.rels.length} connections<select id="link-group">${e.rels.map(x => `<option value="${x.line}"${x === r || x.line === r.line ? ' selected' : ''}>${T(x.a)} → ${T(x.b)}${x.label ? ': ' + escapeXml(x.label) : ''}</option>`).join('')}</select></label>` : ''}
${endField('a', 'From')}${field('link-sentence', 'Sentence', r.label, 'E.g. Reads and writes orders in')}${endField('b', 'To')}${field('link-protocol', 'Protocol', r.tech, 'E.g. JSON/HTTPS')}<label class="checkbox"><input type="checkbox" id="link-async"${r.dash ? ' checked' : ''}>Asynchronous message</label>
<div class="buttons"><button type="button" class="outline" data-action="reverse">Reverse</button><button type="button" class="outline danger" data-action="delete">Delete</button></div>`;
    }
  }

  $('panel').addEventListener('submit', e => {
    e.preventDefault();
    document.activeElement?.blur();
  });

  $('panel').addEventListener('input', e => {
    if (
      !state.selection ||
      state.selection.type === 'boxes' ||
      /^(link-group|link-a|link-b|box-side|box-reference|box-inside)$/.test(e.target.id) ||
      !canEdit()
    )
      return;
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
      const n = state.model.nodes.get(state.selection.id);
      if (
        !n ||
        n.kids ||
        state.model.rels.some(r => r.a === n.id || r.b === n.id) ||
        state.model.hints.some(d => [d.x, d.y, ...d.ys].includes(n.id))
      )
        return;
      const p = parentId(n.id),
        L = sourceLines(),
        id = freeId(n.title, p, n.kind);
      if (id.replace(/\d+$/, '') === n.id.split('.').pop()) return;
      L[n.lineIndex] = L[n.lineIndex].replace(/^(\s*)\w+/, '$1' + id);
      state.newBox = (p ? p + '.' : '') + id;
      state.selection = { type: 'box', id: state.newBox };
      writeLines(L, true);
    }
  });

  $('panel').addEventListener('click', e => {
    const a = e.target.closest('[data-action]')?.dataset.action;
    if (!a) return;
    if (a === 'close') clearSelection();
    if (a === 'delete') deleteSelection();
    if (a === 'copy') editor.copyText(copyBoxes(source.value, selectedIds()), editor.copiedMessage());
    if (a === 'open') goTo(state.selection.id);
    if (a === 'arrange') return autoArrange(state.selection.id);
    if (a === 'connect') {
      const id = state.selection.id;
      clearSelection();
      editor.setMode('connect');
      state.linkFrom = id;
      drawOverlay();
      toast(`Click the box that “${state.model.nodes.get(id).title}” uses.`, true);
    }
    if (a === 'reverse' && canEdit()) {
      state.undoTime = -1e9;
      const r = state.model.rels.find(r => r.line === state.selection.line);
      writeLink(r, r.rb, r.dash ? '-->' : '->', r.ra, r.label, r.tech);
      renderPanel();
      if (isFitted()) animateTo(fitView(), 160);
    }
  });

  Object.assign(editor, { renderPanel });
})(globalThis.Arc23);
