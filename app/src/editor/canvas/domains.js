// The domains on the screen: selecting, creating, renaming and deleting one, and the field where its name is written.
(Arc23 => {
  const { editor, takesDomain, domainOf, joinDomain, leaveDomains, renameDomain: renamed, freeDomainName } = Arc23;

  const {
    state,
    $,
    drawing,
    source,
    t,
    toast,
    update,
    canEdit,
    smoothly,
    animateTo,
    screenNow,
    showScreen,
    keepScreens,
    sceneBox,
    selectedIds,
    selectIds,
    clearSelection,
    drawOverlay,
    focusQuietly,
    showArea,
  } = editor;

  const holder = $('domain-field'),
    field = $('domain-name'),
    problem = $('domain-problem');

  const placed = name => state.scene?.domains?.find(d => d.name === name),
    elementOf = name => [...drawing.querySelectorAll('.domain')].find(g => g.dataset.domain === name);

  // ---------- selection and focus

  // the domain with the focus, and whether the keyboard gave it, which draws a ring
  let focused = null,
    ringed = null;

  // In a new drawing, each outline gets what the pointer and the keyboard need, whatever the style. These shapes do not show
  const markDomains = () => {
    drawing.querySelectorAll('.domain').forEach((g, i) => {
      const {
        name,
        rect: [l, top, r, b],
        box: [x0, y0, x1, y1],
      } = state.scene.domains[i];
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', t('domain.label', { name }));
      g.insertAdjacentHTML(
        'beforeend',
        `<path class="domain-line" d="M${l} ${top}H${r}V${b}H${l}Z"/><path class="domain-name" d="M${x0 - 6} ${y0 - 4}H${x1 + 6}V${y1 + 4}H${x0 - 6}Z"/>`,
      );
    });
    const was = focused,
      ring = ringed;
    if (was !== null) {
      if (elementOf(was)) focusDomain(was, !!ring);
      else focused = ringed = null;
    }
    placeDomainField();
  };

  const focusDomain = (name, ring) => elementOf(name)?.focus({ preventScroll: true, ...(ring && { focusVisible: true }) });

  drawing.addEventListener('focusin', e => {
    const domain = e.target.closest('.domain');
    if (!domain) return;
    focused = domain.dataset.domain;
    ringed = domain.matches(':focus-visible') ? focused : null;
    if (state.rebuilding) return;
    drawOverlay();
    if (ringed) showArea(placed(focused).box);
  });
  // some browsers tell that it lost the focus when a new drawing takes it off the page: it goes back to it
  drawing.addEventListener('focusout', e => {
    if (state.rebuilding || !e.target.closest('.domain')) return;
    focused = ringed = null;
    drawOverlay();
  });

  const selected = () => (state.selection?.type === 'domain' ? state.selection.name : null),
    // the one that Delete is for: with the focus of the keyboard, or selected
    domainInHand = () => ringed ?? selected();

  // the outlines of the selection and of the focus, as around a box
  const domainMarks = () => {
    const around = ([l, top, r, b], gap, more) => `<rect x="${l - gap}" y="${top - gap}" width="${r - l + 2 * gap}" height="${b - top + 2 * gap}" ${more}/>`,
      chosen = placed(selected()),
      ring = placed(ringed);
    return (
      (chosen ? around(chosen.rect, 9, 'class="mark-selected" rx="30" fill="none" stroke="#4a9ae0" stroke-width="2.5"') : '') +
      (ring ? around(ring.box, 8, 'class="focus-ring" rx="8"') : '')
    );
  };

  const selectedDomainCorners = () => {
    const { rect: [l, top, r, b] } = placed(selected()) ?? { rect: [] };
    return l === undefined ? [] : [[l, top], [r, b]];
  };

  // the code goes to the line of a domain that was just written, with nothing selected
  const showLine = name => {
    state.selection = { type: 'domain', name };
    editor.highlight();
    editor.scrollToSelection();
    state.selection = null;
    editor.highlight();
  };

  // its line in the code is lit too. It has no properties
  const selectDomain = name => {
    clearSelection();
    if (!placed(name)) return;
    state.found = '';
    state.selection = { type: 'domain', name };
    drawOverlay();
    editor.highlight();
    editor.scrollToSelection();
  };

  // ---------- writing

  // Writes the text and draws it, in a step of its own unless it is not to be recorded yet. The screen stays where it is
  // when still is asked and no box moved
  const write = (text, { recorded = true, still = false } = {}) => {
    const places = () => state.scene.nodes.map(n => [n.id, n.x, n.y]).join(),
      before = places(),
      view = state.view;
    state.undoTime = -1e9;
    // the same direction as before: a domain is not a reason to turn the drawing
    state.keptDirection = { level: state.level, d: state.scene.horizontal ? 'horizontal' : 'vertical' };
    const draw = () => {
      editor.replaceSource(text);
      update(recorded ? undefined : false);
    };
    if (still) draw();
    else smoothly(draw);
    state.undoTime = -1e9;
    if (still && places() === before) animateTo(view, 0);
  };

  function deleteDomain(name = domainInHand()) {
    if (!canEdit()) return;
    const domain = placed(name);
    if (!domain) return;
    const byKeys = ringed === name,
      screen = screenNow();
    clearSelection();
    write(leaveDomains(source.value, domain.ids));
    keepScreens(screen);
    if (byKeys) focusQuietly(domain.ids[0], { still: true, ring: true });
    toast('done', () => t('msg.domainDeleted'));
  }

  // ---------- the field of the name

  // While it is open: the name that the domain has in the drawing, the text with it, the names that are taken, whether
  // the domain is a new one, and what accept(name) and giveUp() do
  let editing = null,
    // whether a press outside was refused, and the click that comes from it goes nowhere. It ends with the field
    held = false;

  const closeField = () => {
    const had = editing;
    editing = null;
    held = false;
    holder.hidden = true;
    return had;
  };

  // over the name, as wide as the outline lets it, and always whole in the canvas
  function placeDomainField() {
    const d = editing && placed(editing.name);
    holder.hidden = !d;
    if (!d) {
      // never open with nothing under it, or it would go on refusing every press. Not in the middle of a new drawing
      if (editing) queueMicrotask(() => editing && !placed(editing.name) && endDomainField());
      return;
    }
    const k = drawing.clientWidth / state.view[2],
      { size, align } = state.scene.style.domain,
      [l, , r] = d.rect,
      outline = (r - l) * k,
      width = Math.min(Math.max(160, outline - 12), 320, drawing.clientWidth - 8),
      left = (l - state.view[0]) * k + (align === 'left' ? 6 : (outline - width) / 2),
      top = (d.base - size * 0.35 - state.view[1]) * k - field.offsetHeight / 2,
      into = (v, room) => Math.max(4, Math.min(v, room - 4));
    field.style.fontFamily = drawing.style.fontFamily;
    holder.style.width = width + 'px';
    holder.style.left = into(left, drawing.clientWidth - width) + 'px';
    holder.style.top = into(top, drawing.clientHeight - holder.offsetHeight) + 'px';
  }

  const cleanName = typed => typed.replace(/\s+/g, ' ').trim(),
    // why a domain cannot have this name, or null
    problemOf = name =>
      !name
        ? 'domain.empty'
        : name.includes('"')
          ? 'domain.quotes'
          : editing.taken.includes(name)
            ? 'domain.repeated'
            : null;

  const showProblem = key => {
    problem.hidden = !key;
    if (problem.textContent !== (key ? t(key) : '')) problem.textContent = key ? t(key) : '';
    field.setAttribute('aria-invalid', !!key);
    placeDomainField();
  };

  const openField = open => {
    editing = open;
    field.value = open.name;
    showProblem(null);
    field.focus({ preventScroll: true });
    field.select();
  };

  // a name left as it was is no change, whatever spaces it has in the code
  const typedName = () => (field.value === editing.name ? editing.name : cleanName(field.value));

  // what was written is not the name of the domain: why, as a key of the texts
  const sayNotNamed = ({ name, isNew }, why) =>
    toast('warning', () => t(isNew ? 'msg.domainNotCreated' : 'msg.domainNotRenamed', { name, why: t(why) }));

  // The text changed by other means: there is nothing to name any more, and nothing to take back. A new domain that is
  // still in the text stays with the name that it has there
  const closeOverOtherText = () => {
    const typed = typedName(),
      { name, isNew } = closeField(),
      isGone = isNew && !state.model.domains.some(d => d.name === name);
    if (isGone || typed !== name) sayNotNamed({ name, isNew: isGone }, 'domain.wasChanged');
  };

  // false when the name cannot be: the field stays open and says why
  const accept = () => {
    if (source.value !== editing.text) {
      closeOverOtherText();
      return true;
    }
    const name = typedName(),
      key = problemOf(name);
    if (key) {
      showProblem(key);
      field.focus({ preventScroll: true });
      return false;
    }
    closeField().accept(name);
    return true;
  };

  // The drawing under the field is about to go away, as with another level or another drawing. A name that can be is
  // accepted. With any other it ends as with Esc, and says so
  function endDomainField() {
    if (!editing) return;
    if (source.value !== editing.text) return closeOverOtherText();
    const name = typedName(),
      key = problemOf(name);
    if (!key) return closeField().accept(name);
    const had = closeField();
    had.giveUp();
    sayNotNamed(had, key === 'domain.empty' ? 'domain.wasEmpty' : key);
  }

  function renameDomain(name) {
    if (!canEdit() || !placed(name)) return;
    selectDomain(name);
    openField({
      name,
      text: source.value,
      taken: state.model.domains.map(d => d.name).filter(n => n !== name),
      accept(next) {
        if (next === name) return;
        const screen = screenNow();
        clearSelection();
        write(renamed(source.value, name, next), { still: true });
        keepScreens(screen);
        selectDomain(next);
      },
      giveUp() {},
    });
  }

  // The domain is in the text at once, with a name to write over, and becomes a step of undo only with its name
  function createDomain(ids, byKey) {
    if (!canEdit()) return;
    const { nodes } = state.model,
      titles = list => list.map(i => `“${nodes.get(i).title}”`),
      mine = ids.filter(i => takesDomain(nodes.get(i).kind)),
      out = ids.filter(i => !mine.includes(i)),
      name = freeDomainName(state.model, t('domain.new')),
      // also the ones that this one empties: the message could not tell them apart
      taken = state.model.domains.map(d => d.name),
      level = state.level,
      // the domains that lose an element, and whether any is left in them
      from = [...new Set(mine.map(i => domainOf(state.model, i)).filter(Boolean))].map(d => ({
        domain: d.name,
        gone: d.ids.filter(i => mine.includes(i)),
        isEmpty: d.ids.every(i => mine.includes(i)),
      })),
      chosen = selectedIds(),
      screen = screenNow(),
      before = source.value,
      direction = state.keptDirection;
    if (!mine.length) return;
    clearSelection();
    write(joinDomain(before, mine, name), { recorded: false });
    showLine(name);
    openField({
      name,
      isNew: true,
      text: source.value,
      taken,
      accept(next) {
        write(joinDomain(before, mine, next), { still: true });
        keepScreens(screen);
        toast('done', () =>
          t('msg.undoIt', {
            message: [
              t('msg.domainCreated', { name: next }),
              ...(out.length ? [t('msg.domainLeftOut', { titles: titles(out), n: out.length })] : []),
              ...from.flatMap(({ domain, gone, isEmpty }) => [
                t('msg.domainMoved', { titles: titles(gone), n: gone.length, domain }),
                ...(isEmpty ? [t('msg.domainEmptied', { domain })] : []),
              ]),
            ].join(' '),
          }),
        );
      },
      giveUp() {
        write(before, { recorded: false });
        state.keptDirection = direction;
        if (state.level !== level) return;
        showScreen(screen);
        if (chosen.length) selectIds(chosen);
        if (sceneBox(ids.at(-1))) focusQuietly(ids.at(-1), { still: true, ring: byKey });
      },
    });
  }

  // the keys of the page that make sense with a name half written: it is accepted first, and then they do what they do
  const OF_THE_PAGE = /^[kosb0=+_-]$/i;

  holder.addEventListener('keydown', e => {
    // the key belongs to who is composing a letter (229 is how Safari says it)
    if (e.isComposing || e.keyCode === 229) return e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && OF_THE_PAGE.test(e.key) && accept()) return;
    e.stopPropagation();
    if (!['Enter', 'Tab', 'Escape'].includes(e.key)) {
      if ((e.ctrlKey || e.metaKey) && OF_THE_PAGE.test(e.key)) e.preventDefault();
      return;
    }
    e.preventDefault();
    // held down since before the field opened
    if (e.repeat) return;
    if (e.key === 'Escape') {
      if (source.value !== editing.text) {
        const { name, isNew } = editing;
        closeOverOtherText();
        // giving up does not take the new domain away from a text that is another one
        if (isNew && state.model.domains.some(d => d.name === name)) toast('warning', () => t('msg.domainStays', { name }));
        return;
      }
      const { name, giveUp } = closeField();
      giveUp();
      // a new one is not there any more
      if (placed(name)) focusDomain(name);
      return;
    }
    const typed = typedName();
    if (accept()) focusDomain(typed);
  });
  field.addEventListener('input', () => showProblem(null));

  // A press outside accepts the name. On the drawing it does nothing else, as on a name that cannot be, whose field stays
  addEventListener(
    'pointerdown',
    e => {
      held = false;
      if (!editing || holder.contains(e.target)) return;
      // what was pressed leaves the page when the drawing is made again
      const onDrawing = drawing.contains(e.target);
      held = !accept();
      if (held || onDrawing) e.stopPropagation();
    },
    true,
  );
  addEventListener(
    'click',
    e => {
      // a click with no press before it, as of a screen reader or of a key
      if (editing && !e.detail && !holder.contains(e.target)) held = !accept();
      if (!held || holder.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  // the press that opened the field, or that it refused, does not take its focus
  addEventListener('mousedown', e => editing && !holder.contains(e.target) && e.preventDefault(), true);
  // without a press, as when a list opens. When the whole window loses the focus, the field goes on
  field.addEventListener('blur', () =>
    setTimeout(() => {
      if (editing && document.activeElement !== field && document.hasFocus()) accept();
    }),
  );

  // only the code on the screen
  new ResizeObserver(() => drawing.clientWidth || endDomainField()).observe(drawing);
  // the page closes: before the text is saved (recent.js)
  addEventListener('pagehide', endDomainField, true);

  Object.assign(editor, {
    endDomainField,
    markDomains,
    domainMarks,
    domainInHand,
    selectedDomainCorners,
    selectDomain,
    deleteDomain,
    renameDomain,
    createDomain,
    placeDomainField,
  });
})(globalThis.Arc23);
