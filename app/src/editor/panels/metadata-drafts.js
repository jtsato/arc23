// The keys of the metadata that the text cannot have yet: each one waits here, with a note that says why.
(Arc23 => {
  const { editor, escapeXml } = Arc23;
  const { state, $, t, coreText, deleteKeyButton } = editor;

  const listOf = v => [v].flat();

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

  // whether what was typed in this key before still waits
  const keyWaits = group => draftsOf(boxOf(group)).has(group.dataset.key);

  // the last key written in another way than it was typed
  const fixedKey = () => fixed,
    setFixedKey = key => (fixed = key);

  // true when another drawing opened: nothing waits any more
  function forgetDrafts() {
    if (draftsDrawing === state.currentId) return false;
    draftsDrawing = state.currentId; drafts.clear(); fixed = null;
    return true;
  }
  function startDrafts(box) {
    for (const set of [...drafts.keys()]) if (idsOf(set).includes(box)) drafts.delete(set);
    drafts.set(box, { known: new Set(), keys: new Map() });
    if (fixed && idsOf(fixed.box).includes(box)) fixed = null;
  }
  // a new box gets another name
  function moveDrafts(from, to) {
 const kept = drafts.get(from);
 drafts.delete(from);
    if (kept) drafts.set(to, kept);
    if (fixed?.box === from) fixed.box = to;
  }

  Object.assign(editor, { idsOf, nodesOf, entriesOf, boxOf, valuesOf, draftsOf, keepDraft, dropDraft, cleanKey, keyProblem, noteOf, noteHtml, showNote, keyWaits, fixedKey, setFixedKey, forgetDrafts, startDrafts, moveDrafts });
})(globalThis.Arc23);
