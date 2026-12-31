// A list with one marked option, walked with the arrows while the focus stays where it is, as in the two searches and
// in the autocomplete of the code.
// The options are what has role="option" in the list, in groups or not
(Arc23 => {
  const { editor } = Arc23;

  // field has the focus and gets the keys; pick is called with the marked option, and marked each time the mark moves.
  // Returns what marks the first option, to be called after the list is written
  function markedList({ field, list, pick, marked }) {
    let index = 0;
    const options = () => list.querySelectorAll('[role="option"]');

    const mark = () => {
      const l = options();
      l.forEach((o, i) => o.setAttribute('aria-selected', i === index));
      // what a screen reader announces, with the focus somewhere else
      if (l[index]) field.setAttribute('aria-activedescendant', l[index].id);
      else field.removeAttribute('aria-activedescendant');
      // the first one shows with the name of its group
      if (index) l[index]?.scrollIntoView({ block: 'nearest' });
      else list.scrollTop = 0;
      marked?.(l[index]);
    };

    field.addEventListener('keydown', e => {
      // a key may close the list before it gets here, by arriving at the level that was on the way (levels.js)
      if (field.hidden || list.hidden) return;
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key],
        l = options();
      if (d && l.length) {
        e.preventDefault();
        index = (index + d + l.length) % l.length;
        mark();
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        // a key still held since before the list opened chooses nothing
        if (l[index] && !e.repeat) pick(l[index]);
      }
    });

    return () => {
      index = 0;
      options().forEach((o, i) => (o.id = `${list.id}-option-${i}`));
      mark();
    };
  }

  Object.assign(editor, { markedList });
})(globalThis.Arc23);
