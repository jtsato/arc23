// Positions: hints, direction and automatic layout.
(Arc23 => {
  const { editor, SIDE_KEYWORDS, parse, isLandscape, landscapeHints, slotBeside, addBlock, removeEmptyBlock } = Arc23;

  const {
    state,
    $,
    source,
    toast,
    smoothly,
    DIRECTIONS,
    t,
    update,
    canEdit,
    sourceLines,
    writeLines,
    trailingComment,
    clearSelection,
  } = editor;

  // the sides, in the order of the panel
  const SIDES = ['below', 'above', 'right', 'left'];

  // The positions of the drawing and the lines of the text that say them. In a System Landscape, one that puts an inner box
  // beside an outer one is drawn the other way around (landscapeHints): the panel says what is drawn, and so does the text
  // from the first position changed there. In every other case, the text as it is
  let drawn = {},
    // the text of asIf, while it runs
    imagined = null;
  function positions() {
    const { model, level } = state,
      text = imagined ?? source.value;
    if (drawn.model === model && drawn.level === level && drawn.text === text) return { hints: drawn.hints, lines: [...drawn.lines] };
    const lines = text.split('\n');
    let { hints } = model;
    if (!level && isLandscape(model)) {
      const read = landscapeHints(model),
        turned = hints.filter(d => !d.scope && !read.includes(d));
      for (const d of turned) {
        const c = trailingComment(lines[d.line - 1]),
          said = read.filter(q => q.line === d.line).map(q => hintText(lines, q.x, q.side, q.y, q.ys, q.own));
        lines[d.line - 1] = said.length ? said.join('\n') + (c ? '  ' + c : '') : c || null;
      }
      if (turned.length) {
        const settled = lines.filter(l => l !== null).join('\n');
        lines.splice(0, lines.length, ...settled.split('\n'));
        hints = parse(settled).hints;
      }
    }
    drawn = { model, level, text, hints, lines };
    return { hints, lines: [...lines] };
  }

  // what f gives with another text, model and scene in the place of the ones on the screen, which stay as they are
  function asIf({ text, model, scene }, f) {
    const now = { model: state.model, scene: state.scene };
    imagined = text;
    Object.assign(state, { model, scene });
    try {
      return f();
    } finally {
      imagined = null;
      Object.assign(state, now);
    }
  }

  const hintOf = id => positions().hints.find(d => d.scope === state.level && d.x === id);

  // a box that follows another through hints cannot be its reference
  const followersOf = (id, v = new Set()) => {
    positions().hints.forEach(d => {
      if (d.scope === state.level && [d.y, ...d.ys].includes(id) && !v.has(d.x)) {
        v.add(d.x);
        followersOf(d.x, v);
      }
    });
    return v;
  };

  // a position belongs to the level, and the box of an empty one is in none of its positions
  const referencesFor = x =>
    x.id === state.level ? [] : state.scene.nodes.filter(y => y.id !== x.id && y.id !== state.level && (x.ext || !y.ext));

  const directionLine = (level, sourceLines) => {
    let found = -1;
    const scopes = [];
    // a line inside metadata is a key and its values, whatever it looks like
    let inMetadata = false;
    const lines = sourceLines.map(l => l.replace(/("[^"]*")|\/\/.*$/g, (m, q) => q || '').trim());
    lines.forEach((t, i) => {
      if (inMetadata) {
        inMetadata = t !== '}';
        return;
      }
      if (/^metadata\s*\{$/.test(t)) {
        inMetadata = true;
        return;
      }
      if (t === '}') {
        scopes.pop();
        return;
      }
      if (/^direction\s/i.test(t) && (scopes[scopes.length - 1] || '') === level) found = i;
      const m = t.match(/^([A-Za-z]\w*)\s*=.*\{$/);
      if (m) scopes.push((scopes.length ? scopes[scopes.length - 1] + '.' : '') + m[1]);
    });
    return found;
  };

  const hasHints = l => state.model.hints.some(d => d.scope === l) || state.model.directions.has(l);

  // the text without the lines of some hints. The blank line that separated them goes too, and so does a block left empty
  const withoutHints = (lines, drop, level) => {
    const out = [];
    lines.forEach((t, i) => {
      if (drop.has(i)) return;
      const v = out.length ? out[out.length - 1].trim() : '';
      if (drop.has(i - 1) && !v && (!t.trim() || t.trim()[0] === '}')) out.pop();
      out.push(t);
    });
    return level ? removeEmptyBlock(out.join('\n'), level) : out.join('\n');
  };

  // removes the hints of a level at once, as undo brings them back: the boxes arrange themselves again
  function autoArrange(target = state.level) {
    if (!canEdit()) return;
    if (!hasHints(target)) return toast('info', () => t('msg.alreadyArranged'));
    const hints = state.model.hints.filter(d => d.scope === target),
      hasDirection = state.model.directions.has(target),
      title = target && state.model.nodes.get(target).title,
      lines = sourceLines();
    const drop = new Set(hints.map(d => d.line - 1));
    if (hasDirection) drop.add(directionLine(target, lines));
    const text = withoutHints(lines, drop, target);
    clearSelection();
    state.keptDirection = null;
    smoothly(() => writeLines([text]));
    const removed = !hints.length ? 'msg.removedDirection' : hasDirection ? 'msg.removedBoth' : 'msg.removedPositions';
    toast('done', () =>
      t(target ? 'msg.arranged' : 'msg.arrangedOverview', { title, removed: t(removed, { n: hints.length }) }),
    );
  }

  const TURNED = {
    below: 'right-of', 'right-of': 'below',
    above: 'left-of', 'left-of': 'above',
    'own-column': 'own-row', 'own-row': 'own-column',
  };

  function matchCase(word, replacement) {
    if (word === word.toUpperCase()) return replacement.toUpperCase();
    if (/^[A-Z]/.test(word)) return replacement[0].toUpperCase() + replacement.slice(1);
    return replacement;
  }

  const turnWord = (_, prefix, word) => prefix + matchCase(word, TURNED[word.toLowerCase()]);

  // Change only the two keywords. A reference or a comment may itself say "above" or "below".
  function turnPositions(lines, hints, level) {
    for (const { scope, line, own } of hints) {
      if (scope !== level) continue;
      lines[line - 1] = lines[line - 1].replace(/^(\s*[\w.]+\s+)([\w-]+)/, turnWord);
      if (own) lines[line - 1] = lines[line - 1].replace(/(\s)(own-column|own-row)(?=\s*(?:\/\/|$))/i, turnWord);
    }
  }

  const setDirection = (line, direction) =>
    line.replace(/^(\s*direction\s+)(horizontal|vertical)/i, (_, prefix, word) => prefix + matchCase(word, direction));

  // switches the open level between horizontal and vertical, by writing the direction line
  function flipDirection() {
    if (!canEdit()) return;
    const direction = DIRECTIONS[+!state.scene.horizontal],
      lines = sourceLines(),
      i = directionLine(state.level, lines),
      box = state.model.nodes.get(state.level);
    turnPositions(lines, state.model.hints, state.level);
    if (i >= 0) lines[i] = setDirection(lines[i], direction);
    else if (box && !box.opens) addBlock(lines, box, [`${lines[box.lineIndex].match(/^\s*/)[0]}  direction ${direction}`]);
    else
      lines.splice(
        (box ? box.lineIndex : lines.findIndex(l => /^\s*title\s+"/i.test(l))) + 1,
        0,
        `${box ? lines[box.lineIndex].match(/^\s*/)[0] + '  ' : ''}direction ${direction}`,
      );
    clearSelection();
    state.keptDirection = null;
    smoothly(() => writeLines(lines));
    const key = state.level
        ? { vertical: 'msg.nowVertical', horizontal: 'msg.nowHorizontal' }[direction]
        : { vertical: 'msg.overviewVertical', horizontal: 'msg.overviewHorizontal' }[direction],
      title = box?.title;
    toast('done', () => t(key, { title }));
  }

  const hintText = (lines, box, side, to, others, own) =>
    `${state.level ? lines[state.model.nodes.get(state.level).lineIndex].match(/^\s*/)[0] + '  ' : ''}${state.model.shortName(box, state.level)} ${SIDE_KEYWORDS[side]} ${[to, ...others].map(i => state.model.shortName(i, state.level)).join(', ')}${own ? (AXIS[side][0] ? ' own-column' : ' own-row') : ''}`;

  // whatever was guided by a box is now guided by another one, so that it can move alone. The lines are the ones of positions()
  function releaseFollowers(lines, box) {
    const { hints } = positions(),
      refsOf = new Map(hints.filter(d => d.scope === state.level).map(d => [d.x, [d.y, ...d.ys]])),
      follow = (id, v = new Set([id])) => {
        refsOf.forEach((l, k) => {
          if (l.includes(id) && !v.has(k)) {
            v.add(k);
            follow(k, v);
          }
        });
        return v;
      };
    for (const d of hints) {
      if (d.scope !== state.level || ![d.y, ...d.ys].includes(box)) continue;
      // looks for the neighbor, or pair of neighbors, that keeps it closest to where it already is
      const z = state.scene.nodes.find(n => n.id === d.x),
        no = follow(d.x),
        candidates = z ? state.scene.nodes.filter(n => n.id !== box && n.id !== state.level && !no.has(n.id) && (z.ext || !n.ext) && state.model.shortName(n.id, state.level) != null) : [];
      let best = 1e9,
        m = null;
      for (const l of SIDES)
        for (const y of candidates)
          for (const q of [null, ...(z.ext ? [] : candidates)]) {
            if (q === y) continue;
            const [a, c] = slotBeside(z, y, l, state.scene, q ? [q] : []),
              v = Math.hypot(a - z.x, c - z.y) + (q ? 6 : 0) + (l === d.side ? 0 : 3);
            if (v < best) {
              best = v;
              m = { l, y, q };
            }
          }
      const t = lines[d.line - 1],
        c = trailingComment(t);
      if (m) refsOf.set(d.x, [m.y.id, ...(m.q ? [m.q.id] : [])]);
      else refsOf.delete(d.x);
      lines[d.line - 1] = m
        ? hintText(lines, d.x, m.l, m.y.id, m.q ? [m.q.id] : [], false) + (c ? '  ' + c : '')
        : null;
    }
  }

  // whether a box is already on that side of another one, in its row or column
  function isDrawnAt(box, side, to) {
    const [a, b] = [box, to].map(id => state.scene.nodes.find(n => n.id === id)),
      [vertical, sign] = AXIS[side],
      d = [a.x - b.x, a.y - b.y];
    return sign * d[vertical] > 0 && Math.abs(d[1 - vertical]) < 21;
  }

  // the last position that the domains did not allow, as its message says it
  let refusal = null;

  function placeBeside(box, side, to, others, own) {
    if (!canEdit()) return;
    const isInner = id => state.scene.nodes.some(n => n.id === id && !n.ext),
      withDomains = side && state.scene.domains && isInner(box) && isInner(to),
      text = withDomains ? editor.domainBeside(box, side, to) : placedText(box, side, to, others, own);
    if (withDomains && text === null && !isDrawnAt(box, side, to)) {
      const titleOf = id => state.model.nodes.get(id).title,
        [title, title2] = [titleOf(box), titleOf(to)];
      refusal = () => t('msg.domainsApart', { box: title, place: t('drop.' + side, { title: title2 }) });
      toast('warning', refusal);
    } else if (refusal) {
      // another position was accepted: the message of the one before no longer holds
      if ($('toast').textContent === refusal()) editor.hideToast();
      refusal = null;
    }
    if (text === null || text === source.value) return;
    if (state.selection?.type === 'arrow') state.selection = null;
    smoothly(() => {
      if (editor.replaceSource) editor.replaceSource(text);
      else source.value = text;
      update();
    });
  }

  // The text without the position of a box. The direction goes with the last position of the level, unless it is to stay
  function unplacedText(box, keepDirection = false) {
    const { hints, lines } = positions(),
      hint = hintOf(box),
      level = state.model.nodes.get(state.level);
    if (!hint) return null;
    const drop = new Set([hint.line - 1]),
      isLast = hints.filter(q => q.scope === state.level).length === 1;
    if (isLast && !keepDirection && state.model.directions.has(state.level)) drop.add(directionLine(state.level, lines));
    // a box with nothing inside goes back to how it was before the position
    if (level && !level.kids) return withoutHints(lines, drop, state.level);
    return lines.filter((_, i) => !drop.has(i)).join('\n');
  }

  function placedText(box, side, to, others = [], own = false, release = true) {
    if (side) {
      const unreachable = [box, to, ...others].filter(id => state.model.shortName(id, state.level) == null);
      if (unreachable.length) {
        const names = new Set(unreachable.map(id => {
          const root = id.split('.')[0];
          return state.model.nodes.has(root) ? root : id;
        }));
        for (const id of unreachable) {
          for (let scope = state.level; scope; scope = scope.includes('.') ? scope.slice(0, scope.lastIndexOf('.')) : '') {
            const shadow = scope + '.' + id.split('.')[0];
            if (state.model.nodes.has(shadow)) {
              names.add(shadow);
              break;
            }
          }
        }
        toast('warning', () => t('msg.positionNameConflict', { boxes: [...names].join(', ') }));
        return null;
      }
    }
    if (!side) return unplacedText(box);
    const { hints, lines } = positions();
    if (release) releaseFollowers(lines, box);
    const hint = hintOf(box),
      levelHints = hints.filter(q => q.scope === state.level),
      level = state.model.nodes.get(state.level),
      indent = level ? lines[level.lineIndex].match(/^\s*/)[0] + '  ' : '',
      newHint = () => hintText(lines, box, side, to, others, own);
    const hasDirection = state.model.directions.has(state.level);
    if (hint) {
      lines[hint.line - 1] =
        newHint() + (trailingComment(lines[hint.line - 1]) ? '  ' + trailingComment(lines[hint.line - 1]) : '');
    } else if (levelHints.length) lines.splice(Math.max(...levelHints.map(q => q.line)), 0, newHint());
    else {
      const added = [
        '',
        ...(hasDirection ? [] : [`${indent}direction ${state.scene.horizontal ? 'horizontal' : 'vertical'}`]),
        newHint(),
      ];
      if (level && level.endIndex === undefined) addBlock(lines, level, added.slice(1));
      else if (level) lines.splice(level.endIndex, 0, ...added);
      else {
        while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
        lines.push(...added, '');
      }
    }
    return lines.filter(l => l !== null).join('\n');
  }

  // best slot for the dragged box: beside the box closest to where it is.
  // On the edge, the slot is always a new row or column, and the frame grows
  const AXIS = { below: [1, 1], above: [1, -1], right: [0, 1], left: [0, -1] };

  // Build each candidate from the same source. Only the winner enters the editor and its undo history.
  $('organize').onclick = () => {
    if (!canEdit()) return;
    const { level, style } = state,
      vertical = !state.scene.horizontal,
      original = sourceLines(),
      direction = directionLine(level, original);
    // The search works from left to right. Turn a vertical level for the search and turn the winner back.
    const turnManual = vertical && state.model.hints.some(h => h.scope === level);
    if (turnManual) turnPositions(original, state.model.hints, level);
    // With no manual hints the search compares against the original automatic layout.
    const model = turnManual ? parse(original.join('\n')) : state.model,
      owner = model.nodes.get(level),
      indent = owner ? original[owner.lineIndex].match(/^\s*/)[0] + '  ' : '';
    // an empty box may have no block yet: the lines go right after its own, in a new one
    const isBare = !!owner && owner.endIndex === undefined;
    let end = isBare ? owner.lineIndex + 1 : (owner?.endIndex ?? original.length);
    while (end > 0 && !original[end - 1].trim()) end--;
    const text = Arc23.organizeLevel(model, level, style, hints => {
      const lines = [...original], added = hints.map(h => indent + h);
      if (vertical && direction >= 0) lines[direction] = setDirection(lines[direction], 'horizontal');
      if (direction < 0) added.unshift(`${indent}direction horizontal`);
      if (isBare) addBlock(lines, owner, added);
      else lines.splice(end, 0, ...added);
      return lines.join('\n');
    }, { vertical, curved: editor.curvesArrows() });
    if (!text) {
      const key = text === false ? 'msg.tooManyToArrange' : hasHints(level) ? 'msg.noArrangementClear' : 'msg.noArrangement';
      return toast('info', () => t(key));
    }
    // with nothing selected, writing the text is enough: the colored copy of the code is made only once
    if (state.selection || !$('panel').hidden) clearSelection();
    state.keptDirection = null;
    const lines = text.split('\n');
    if (vertical) {
      // Everything before the added lines stays exactly as typed, including mixed-case manual hints.
      const source = sourceLines();
      for (let i = 0; i < end - isBare; i++) lines[i] = source[i];
      turnPositions(lines, parse(text).hints.filter(h => h.line > end), level);
      if (direction < 0) lines[end] = setDirection(lines[end], 'vertical');
    }
    writeLines(lines);
    toast('done', () => t('msg.organized'));
  };
  $('auto-arrange').onclick = () => autoArrange();

  $('direction').onclick = flipDirection;

  Object.assign(editor, {
    SIDES,
    positions,
    asIf,
    hintOf,
    referencesFor,
    hasHints,
    autoArrange,
    hintText,
    releaseFollowers,
    placeBeside,
    placedText,
    unplacedText,
    AXIS,
  });
})(globalThis.Arc23);
