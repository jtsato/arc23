// The fields of a box in the properties.
(Arc23 => {
  const { editor, CLOUD_LIST, PRODUCTS, escapeXml } = Arc23;

  const {
    state,
    $,
    KIND_NAMES,
    kindName,
    kindLabel,
    t,
    toast,
    drawOverlay,
    canEdit,
    writeLines,
    parentId,
    freeId,
    refineLink,
    SIDES,
    hintOf,
    referencesFor,
    placeBeside,
    renamedBoxLines,
    writeBox,
    clearSelection,
    moveDrafts,
    moveMetadataTo,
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

  // "head", "field" and "action" write what every selection has (panel.js)
  function boxFields({ head, field, action }, metadata) {
    const n = state.model.nodes.get(state.selection.id);
    return `${head(t('panel.box'), 'what only-read')}${field('box-title', t('panel.title'), n.title)}<label>${t('panel.description')}<textarea id="box-description" rows="1" placeholder="${escapeXml(t('panel.descriptionHint'))}" maxlength="140" autocomplete="off" enterkeyhint="done">${escapeXml(n.description)}</textarea></label>${field('box-technology', t('panel.technology'), n.ownTech, PRODUCTS[n.kind] ? t('panel.included', { name: PRODUCTS[n.kind].name }) : t('panel.technologyHint'))}<label>${t('panel.type')}<select id="box-kind">${kindOptions(n.kind)}</select></label>${(() => {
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
  }

  // something was typed in a field: "v" gives the text of one
  function typedBox(e, v) {
    const n = state.model.nodes.get(state.selection.id);
    writeBox(n, $('box-kind').value, v('box-title') || kindName(n.kind), v('box-description'), v('box-technology'));
    if (e.target.id === 'box-kind') editor.renderPanel();
  }

  // Gives true when the box got another name
  function changedBox(e) {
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
        editor.renderPanel();
      } else if (y) {
        placeBeside(id, l, y);
        editor.renderPanel();
      } else $('box-reference').focus();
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
      const from = n.id;
      state.newBox = (p ? p + '.' : '') + id;
      moveDrafts(from, state.newBox);
      state.selection = { type: 'box', id: state.newBox };
      writeLines(lines, true);
      moveMetadataTo(state.newBox);
      return true;
    }
  }

  // starts a connection at a box: the next one chosen is its other end
  const connectFrom = id => {
    clearSelection();
    editor.setMode('connect');
    state.linkFrom = id;
    drawOverlay();
    const { title } = state.model.nodes.get(id);
    toast('tip', () => t('msg.clickUsed', { title }), 'stays');
  };

  Object.assign(editor, { orderKinds, fitDescription, boxFields, typedBox, changedBox, connectFrom });
})(globalThis.Arc23);
