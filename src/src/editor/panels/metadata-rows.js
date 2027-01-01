// How a row of the metadata is written in the page.
(Arc23 => {
  const { editor, escapeXml, interfaceIcon } = Arc23;
  const { t } = editor;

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

  Object.assign(editor, { metadataValues, deleteKeyButton, ROW_TOOLS, isMove, toolName, rowLine });
})(globalThis.Arc23);
