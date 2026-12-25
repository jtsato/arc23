// The properties panel of the selected box or arrow.
(Arc23 => {
  const { editor, GCP, AWS, AZURE, PRODUCTS, escapeXml, copyBoxes } = Arc23;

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
    writeBox,
    writeLink,
    clearSelection,
    select,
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
    panel.hidden = false;
    panel.scrollTop = 0;
    if (state.selection.type === 'boxes') {
      panel.innerHTML = `${head(t('panel.boxes', { n: state.selection.ids.length }))}<p>${state.selection.ids.map(i => escapeXml(state.model.nodes.get(i).title)).join(', ')}</p><div class="buttons">${action('copy', 'panel.copy')}${action('delete', 'panel.delete', 'outline danger')}</div>`;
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
<div class="buttons">${action('connect', 'panel.connect')}${action('delete', 'panel.delete', 'outline danger')}${n.kids ? action('open', 'panel.open', 'primary wide') + (hasHints(n.id) ? action('arrange', 'panel.arrangeContents', 'outline wide') : '') : n.id !== state.level && editor.canOpen(n) ? `<button type="button" class="outline wide" data-action="open" title="${t('panel.detailsTitle')}">${t('panel.details')}</button>` : ''}</div>`;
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
