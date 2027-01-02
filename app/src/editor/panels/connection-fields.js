// The fields of a connection in the properties.
(Arc23 => {
  const { editor, escapeXml } = Arc23;

  const {
    state,
    $,
    t,
    animateTo,
    fitView,
    isFitted,
    arrowInPanel,
    endProblem,
    moveEnd,
    writeLink,
    select,
  } = editor;

  // "head", "field" and "action" write what every selection has (panel.js)
  function connectionFields({ head, field, action }) {
    const e = arrowInPanel(),
      // a row of the list of connected boxes may be of more than one arrow, as two written between the same boxes
      arrows = e && state.panelFromKeyboard ? [...state.scene.edges, ...(state.scene.repeated ?? [])].filter(x => x.a === e.a && x.b === e.b) : e ? [e] : [],
      // in the order of the text, whichever of them the arrow shows
      links = arrows.flatMap(x => x.rels).sort((x, y) => x.line - y.line),
      r = state.model.rels.find(r => r.line === state.selection.line),
      T = i => escapeXml(state.model.nodes.get(i).title),
      endField = (k, name) => {
        const v = r[k],
          a = e && (k === 'a' ? e.a : e.b),
          o = e && state.scene.nodes.find(n => n.id === (k === 'a' ? e.b : e.a)),
          whole =
            state.level && state.model.nodes.get(state.level).kind !== 'domain' && !state.scene.nodes.includes(state.scene.self) && (a === state.level || o?.ext)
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
    return `${head(t('panel.connection'))}${links.length > 1 ? `<label>${t(arrows.length > 1 ? 'panel.groups' : 'panel.group', { n: links.length })}<select id="link-group">${links.map(x => `<option value="${x.line}"${x === r || x.line === r.line ? ' selected' : ''}>${T(x.a)} → ${T(x.b)}${x.label ? ': ' + escapeXml(x.label) : ''}</option>`).join('')}</select></label>` : ''}
${endField('a', t('panel.from'))}${field('link-sentence', t('panel.sentence'), r.label, t('panel.sentenceHint'))}${endField('b', t('panel.to'))}${field('link-protocol', t('panel.protocol'), r.tech, t('panel.protocolHint'))}<label class="checkbox"><input type="checkbox" id="link-async"${r.dash ? ' checked' : ''}>${t('panel.async')}</label>
<div class="buttons">${action('reverse', 'panel.reverse')}${action('delete', 'panel.delete', 'outline danger')}</div>`;
  }

  // something was typed in a field: "v" gives the text of one
  function typedConnection(v) {
    const r = state.model.rels.find(r => r.line === state.selection.line);
    writeLink(r, r.ra, $('link-async').checked ? '-->' : '->', r.rb, v('link-sentence'), v('link-protocol'));
  }

  function changedConnection(e) {
    if (e.target.id === 'link-a' || e.target.id === 'link-b') {
      const { id, value } = e.target,
        top = $('panel').scrollTop;
      moveEnd(id.slice(-1), value);
      // in another line of the code the panel is made again, as for another arrow: the person goes on from the same field
      $(id)?.focus({ preventScroll: true });
      $('panel').scrollTop = top;
      return;
    }
    if (e.target.id === 'link-group') {
      select({ type: 'arrow', line: +e.target.value }, false, state.panelFromKeyboard);
      // the panel is made again for the other connection: the person may go on to the next one
      $('link-group')?.focus({ preventScroll: true });
      return;
    }
  }

  function reverseConnection() {
    state.undoTime = -1e9;
    const r = state.model.rels.find(r => r.line === state.selection.line);
    writeLink(r, r.rb, r.dash ? '-->' : '->', r.ra, r.label, r.tech);
    editor.renderPanel();
    if (isFitted()) animateTo(fitView(), 160);
  }

  Object.assign(editor, { connectionFields, typedConnection, changedConnection, reverseConnection });
})(globalThis.Arc23);
