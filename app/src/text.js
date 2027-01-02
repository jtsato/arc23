// Text helpers: escaping, line breaks and font size.
(Arc23 => {
  const escapeXml = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  // breaks into lines of similar length, without leaving a tiny word alone
  function wrapEven(s, n) {
    let o = wrap(s, n);
    const k = o.length;
    while (--n > 4) {
      const q = wrap(s, n);
      if (q.length > k) break;
      o = q;
    }
    return o;
  }

  // breaks between words into lines of at most n, letters or what measure counts. A longer word has a line of its own
  function wrap(s, n, measure = l => l.length) {
    const o = [''];
    for (const w of s.split(/\s+/)) {
      const l = o[o.length - 1];
      if (l && measure(l + ' ' + w) > n) o.push(w);
      else o[o.length - 1] = l ? l + ' ' + w : w;
    }
    return o.filter(Boolean);
  }

  // A text as the signs that a reader sees: a letter with its accents, or an emoji of several characters, is one. Firefox
  // only has the Segmenter since the version 125: without it, a character keeps the marks and the joined ones after it
  const signsOf = text =>
    Intl.Segmenter
      ? [...new Intl.Segmenter().segment(text)].map(s => s.segment)
      : (text.match(/\P{M}(?:[\p{M}\p{Emoji_Modifier}]|\u200D\P{M})*|\p{M}+/gu) ?? []);

  // Breaks a text into lines of at most a width, between words. Only a word that does not fit in a line of its own is
  // broken in the middle, and it starts a line. measure says how wide a text is
  function wrapWhole(text, width, measure) {
    const lines = [];
    let line = '';
    const end = () => {
      if (line) lines.push(line);
      line = '';
    };
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const longer = line ? line + ' ' + word : word;
      if (measure(longer) <= width) {
        line = longer;
        continue;
      }
      end();
      if (measure(word) <= width) line = word;
      else
        for (const sign of signsOf(word)) {
          if (line && measure(line + sign) > width) end();
          line += sign;
        }
    }
    end();
    return lines;
  }

  const fitFontSize = (s, max, w, f = 0.58) => Math.min(max, w / (s.length * f || 1));

  // The texts of a box under its title, in a few short lines, for a copy to another tool: the technology and the description
  const boxLines = ({ tech, description }) => [
    ...(tech ? wrap(`[${tech}]`, 25).slice(0, 2) : []),
    ...(description === tech ? [] : wrap(description, 25).slice(0, 3)),
  ];

  // the name in the code that a title gives to a box: letters, digits and _, from a lower case letter on
  const nameFrom = (title, fallback) => {
    const name =
      title
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+(.)?/g, (_, c) => (c || '').toUpperCase())
        .replace(/^[^a-zA-Z]+/, '') || fallback;
    return name[0].toLowerCase() + name.slice(1);
  };

  Object.assign(Arc23, { nameFrom, boxLines, escapeXml, wrapEven, wrap, wrapWhole, fitFontSize });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
