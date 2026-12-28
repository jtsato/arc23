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

  const fitFontSize = (s, max, w, f = 0.58) => Math.min(max, w / (s.length * f || 1));

  // The texts of a box under its title, in a few short lines, for a copy to another tool: the technology and the description
  const boxLines = ({ tech, description }) => [
    ...(tech ? wrap(`[${tech}]`, 25).slice(0, 2) : []),
    ...(description === tech ? [] : wrap(description, 25).slice(0, 3)),
  ];

  Object.assign(Arc23, { boxLines, escapeXml, wrapEven, wrap, fitFontSize });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
