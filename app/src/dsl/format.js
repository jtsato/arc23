// Lays out the text of a model: only spaces and blank lines change, never the drawing.
(Arc23 => {
  // a quoted text or a comment, kept as written
  const KEPT = /("[^"]*"|\/\/.*$)/;

  // the spaces of the line with the systems of a domain, as it is now and as it was: domain "Payments": bank, cards
  const tidyDomain = line =>
    line.replace(
      /^(?:systems|domain\s*("[^"]*"))\s*:\s*([\w.]+(?:\s*,\s*[\w.]+)*)/i,
      (_, name, list) => `${name ? 'domain ' + name : 'systems'}: ${list.split(/\s*,\s*/).join(', ')}`,
    );

  const tidy = line =>
    tidyDomain(line)
      .split(KEPT)
      .map((part, i) =>
        i % 2
          ? part
          : part
              .replace(/\s+/g, ' ')
              .replace(/ ?(-->|->|=) ?/g, ' $1 ')
              .replace(/ ?\{/g, ' {'),
      )
      .join('')
      .trim();

  // two spaces for each block around a line, and one blank line where there were several. For a text with no error
  function formatCode(text) {
    const lines = [];
    let depth = 0;
    for (const full of text.split('\n')) {
      const line = tidy(full.trim());
      if (!line) {
        if (lines[lines.length - 1] !== '') lines.push('');
        continue;
      }
      // what the line says, without its texts and comment
      const code = line
        .split(KEPT)
        .filter((_, i) => !(i % 2))
        .join('')
        .trim();
      if (code === '}') depth = Math.max(0, depth - 1);
      lines.push('  '.repeat(depth) + line);
      if (code.endsWith('{')) depth++;
    }
    return lines.join('\n');
  }

  // the same point of the text in another layout of it: the same line, after the same characters
  function samePlace(from, to, at) {
    const a = from.split('\n'),
      b = to.split('\n'),
      before = from.slice(0, at).split('\n'),
      row = before.length - 1,
      col = before[row].length,
      written = l => l.trim() !== '',
      // where the written lines of the other text are, and how many come before this one
      rows = b.map((l, i) => (written(l) ? i : -1)).filter(i => i >= 0),
      n = a.slice(0, row).filter(written).length;
    let target, column;
    if (written(a[row])) {
      target = rows[n];
      const line = b[target],
        head = before[row],
        chars = head.replace(/\s/g, '').length,
        gap = head.length - head.trimEnd().length;
      if (!chars) {
        const indent = line.length - line.trimStart().length;
        // the start of the line stays the start: a selection that ends there does not take the line in
        column = col && col >= a[row].length - a[row].trimStart().length ? indent : Math.min(col, indent);
      } else {
        column = 0;
        for (let seen = 0; seen < chars; column++) if (/\S/.test(line[column])) seen++;
        column += Math.min(gap, line.slice(column).match(/^\s*/)[0].length);
      }
    } else {
      // a blank line: as far into the run of blank lines as before, while the run lasts
      let first = row;
      while (first > 0 && !written(a[first - 1])) first--;
      const start = n ? rows[n - 1] + 1 : 0,
        run = (rows[n] ?? b.length) - start;
      target = run > 0 ? start + Math.min(row - first, run - 1) : Math.max(0, start - 1);
      column = Math.min(col, b[target].length);
    }
    return b.slice(0, target).reduce((sum, l) => sum + l.length + 1, 0) + column;
  }

  Object.assign(Arc23, { formatCode, samePlace });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
