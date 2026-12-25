// The properties panel of the selected box or arrow.
(Arc23 => {
  const { editor, GCP, AWS, AZURE, PRODUCTS, escapeXml, parse, copyBoxes, addProp, setProp, renameProp } = Arc23;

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

  // the free properties of a box: one group for each key, and below them the fields of a new one
  const listOf = v => [v].flat(),
    propsSection = n => {
      const button = (action, text, more = '') =>
          `<button type="button" class="outline" data-action="${action}"${more}>${text}</button>`,
        input = (className, value, more = '') =>
          `<input class="${className}" value="${escapeXml(value)}" autocomplete="off" spellcheck="false"${more}>`,
        row = ([key, value]) => {
          const values = listOf(value);
          return `<div class="prop" role="group" data-key="${key}"><div class="prop-line">${input('prop-key', key)}${button('prop-delete', '✕')}</div>${values
            .map(
              (v, i) =>
                `<div class="prop-line">${input('prop-value', v, ` data-i="${i}"`)}${values.length > 1 ? button('value-delete', '−', ` data-i="${i}"`) : ''}</div>`,
            )
            .join('')}${button('value-add', t('panel.valueAdd'))}</div>`;
        };
      return `<fieldset class="props" data-box="${n.id}"><legend>${t('panel.props')}</legend>${Object.entries(n.props || {})
        .map(row)
        .join('')}<div class="prop new"><input id="prop-new-key" placeholder="${t('panel.newKey')}" aria-label="${t('panel.newKey')}" autocomplete="off" spellcheck="false"><input id="prop-new-value" placeholder="${t('panel.value')}" aria-label="${t('panel.newValue')}" autocomplete="off">${button('prop-add', t('panel.propAdd'))}</div></fieldset>`;
    },
    // what each control of a key is called, for whoever listens; again when the key changes its name
    labelProp = group => {
      const name = group.dataset.key,
        inputs = group.querySelectorAll('.prop-value'),
        label = (e, key, n) => e.setAttribute('aria-label', t(key, { name, n }));
      label(group, 'panel.propGroup');
      label(group.querySelector('.prop-key'), 'panel.propKey');
      label(group.querySelector('[data-action="prop-delete"]'), 'panel.propDelete');
      label(group.querySelector('[data-action="value-add"]'), 'panel.valueAddTo');
      inputs.forEach((e, i) => label(e, inputs.length > 1 ? 'panel.itemValue' : 'panel.propValue', i + 1));
      group.querySelectorAll('[data-action="value-delete"]').forEach(e => label(e, 'panel.valueDelete', +e.dataset.i + 1));
    };

  // writes a change of the properties, if the text is still a model; else says why. The drawing stays where it is
  function writeProps(text, ownStep) {
    try {
      parse(text);
    } catch (e) {
      const m = coreText(e);
      toast(() => m[0].toUpperCase() + m.slice(1) + '.');
      return false;
    }
    if (ownStep) state.undoTime = -1e9;
    writeLines(text.split('\n'), true);
    if (ownStep) state.undoTime = -1e9;
    return true;
  }

  // draws the panel again where it was scrolled, with the focus on a control of the properties
  function renderProps(key, selector) {
    const panel = $('panel'),
      top = panel.scrollTop;
    renderPanel();
    panel.scrollTop = top;
    const group = key && panel.querySelector(`.prop[data-key="${key}"]`),
      found = group ? group.querySelectorAll(selector) : [];
    (found[found.length - 1] || $('prop-new-key')).focus();
  }

  const badKey = name => ({
    key: 'error.propsKey',
    values: { name },
    m: `"${name}" cannot be a key`,
  });

  function propAction(action, button) {
    if (!canEdit()) return;
    const id = state.selection.id,
      props = state.model.nodes.get(id).props,
      group = button.closest('.prop'),
      key = group.dataset.key;
    if (action === 'prop-add') {
      const name = $('prop-new-key').value.trim();
      if (!name) return $('prop-new-key').focus();
      // a key with a colon or a quote would be read as something else
      if (!/^[A-Za-z]\w*$/.test(name)) {
        const m = coreText(badKey(name));
        return toast(() => m[0].toUpperCase() + m.slice(1) + '.');
      }
      if (!writeProps(addProp(source.value, id, name, [cleanText($('prop-new-value').value)]), true)) return;
      $('prop-new-key').value = $('prop-new-value').value = '';
      return renderProps();
    }
    const values = [...listOf(props[key])];
    if (action === 'prop-delete') {
      const keys = Object.keys(props),
        next = keys[keys.indexOf(key) + 1];
      if (writeProps(setProp(source.value, id, key, []), true)) renderProps(next, '.prop-key');
      return;
    }
    if (action === 'value-add') values.push('');
    else values.splice(+button.dataset.i, 1);
    if (writeProps(setProp(source.value, id, key, values), true)) renderProps(key, '.prop-value');
  }

  // typing in a field of the properties: a value goes to the text at once, a key when the person leaves it
  function typedValue(field) {
    const key = field.closest('.prop').dataset.key,
      id = state.selection.id,
      values = [...listOf(state.model.nodes.get(id).props[key])];
    values[+field.dataset.i] = cleanText(field.value);
    writeProps(setProp(source.value, id, key, values));
  }

  function renamedKey(field) {
    const group = field.closest('.prop'),
      key = group.dataset.key,
      name = field.value.trim();
    if (name === key) return (field.value = key);
    const valid = /^[A-Za-z]\w*$/.test(name);
    if (!valid) {
      const m = coreText(badKey(name));
      toast(() => m[0].toUpperCase() + m.slice(1) + '.');
    }
    // the box of the field: the panel may already be closed, or on another box
    const id = field.closest('.props').dataset.box;
    if (valid && state.model.nodes.get(id)?.props?.[key] !== undefined && writeProps(renameProp(source.value, id, key, name), true)) {
      // drawn again, the panel would lose the focus that is moving on with Tab
      group.dataset.key = name;
      labelProp(group);
      field.value = name;
    } else field.value = key;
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
    // a new key typed and not added yet stays while the panel is drawn again for the same box
    const shown = !panel.hidden && panel.querySelector('.props'),
      draft = shown && shown.dataset.box === state.selection.id ? [$('prop-new-key').value, $('prop-new-value').value] : null;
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
<div class="buttons">${action('connect', 'panel.connect')}${action('delete', 'panel.delete', 'outline danger')}${n.kids ? action('open', 'panel.open', 'primary wide') + (hasHints(n.id) ? action('arrange', 'panel.arrangeContents', 'outline wide') : '') : n.id !== state.level && editor.canOpen(n) ? `<button type="button" class="outline wide" data-action="open" title="${t('panel.detailsTitle')}">${t('panel.details')}</button>` : ''}</div>${propsSection(n)}`;
      panel.querySelectorAll('.prop[data-key]').forEach(labelProp);
      if (draft) [$('prop-new-key').value, $('prop-new-value').value] = draft;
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

  // Escape and undo leave a key half typed: it goes back to what it was before the panel closes
  $('panel').addEventListener('keydown', e => {
    const undoes = (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key);
    if (e.target.matches('.prop-key') && (e.key === 'Escape' || undoes)) e.target.value = e.target.closest('.prop').dataset.key;
  });

  // Enter in the fields of a new key adds it
  $('panel').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !/^prop-new-/.test(e.target.id) || e.isComposing) return;
    e.preventDefault();
    propAction('prop-add', e.target);
  });

  $('panel').addEventListener('input', e => {
    if (
      !state.selection ||
      state.selection.type === 'boxes' ||
      /^(link-group|link-a|link-b|box-side|box-reference|box-inside)$/.test(e.target.id) ||
      (e.target.closest('.props') && !e.target.matches('.prop-value')) ||
      !canEdit()
    )
      return;
    if (e.target.matches('.prop-value')) return typedValue(e.target);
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
    if (e.target.matches('.prop-key')) {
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
      $('panel').querySelector('.props').dataset.box = state.newBox;
    }
  });

  $('panel').addEventListener('click', e => {
    const a = e.target.closest('[data-action]')?.dataset.action;
    if (!a) return;
    if (/^(prop|value)-/.test(a)) return propAction(a, e.target.closest('[data-action]'));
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
