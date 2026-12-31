// The icons of the screen: buttons, menus and lists. Each one is named for what it shows. In editor.html, <ui-icon> is
// replaced by its drawing as soon as the browser reads it; in the code, interfaceIcon and lineIcon give the drawing as text.
// The icons of the types are in src/icons.
(Arc23 => {
  const SHAPES = {
    lines: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    magnifier: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
    'code-beside-drawing': '<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M11.5 4v16M5 9h3.5M5 12h2.5M5 15h3.5"/><rect x="14.5" y="9.5" width="4.5" height="5" rx="1"/>',
    'linked-elements': '<rect x="2.5" y="3.5" width="8" height="6.5" rx="1.5"/><rect x="13.5" y="14" width="8" height="6.5" rx="1.5"/><path d="M6.5 10v7.2h6.5M10.5 14.7l2.7 2.5-2.7 2.5"/>',
    chevron: '<path d="m3 6 5 5 5-5"/>',
    pencil: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 013 3L8 18.5zM14 6.5l3.5 3.5"/>',
    boxes: '<rect x="8" y="3" width="8" height="6" rx="1"/><rect x="2.5" y="15" width="8" height="6" rx="1"/><rect x="13.5" y="15" width="8" height="6" rx="1"/><path d="M12 9v3M6.5 15v-3h11v3"/>',
    'boxes-filled': '<rect x="8" y="3" width="8" height="6" rx="1" fill="currentColor"/><rect x="2.5" y="15" width="8" height="6" rx="1" fill="currentColor"/><rect x="13.5" y="15" width="8" height="6" rx="1" fill="currentColor"/><path d="M12 9v3M6.5 15v-3h11v3"/>',
    'lines-indented': '<path d="M4 5.5h16M9 10h11M9 14.5h8M4 19h16"/>',
    'arrow-back': '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3"/>',
    'arrow-up': '<path d="M12 19V5M6 11l6-6 6 6"/>',
    'arrow-down': '<path d="M12 5v14M6 13l6 6 6-6"/>',
    'arrow-left': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    'arrow-forward': '<path d="M16 5l4 4-4 4M20 9H10a5 5 0 000 10h3"/>',
    minus: '<path d="M5 12h14"/>',
    cross: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    question: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 114 2.3c-1 .7-1.6 1.2-1.6 2.3M12 17h.01"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M18.7 5.3l-1.5 1.5M6.8 17.2l-1.5 1.5"/>',
    moon: '<path d="M20 14.2A8.3 8.3 0 019.8 4a8.3 8.3 0 1010.2 10.2z"/>',
    'boxes-down': '<path d="M7.5 2.5h9V9h-9zM7.5 15h9v6.5h-9zM12 9v6"/>',
    'boxes-across': '<path d="M2.5 7.5H9v9H2.5zM15 7.5h6.5v9H15zM9 12h6"/>',
    house: '<path d="M3.5 11.5L12 4l8.5 7.5M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>',
    corners: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    pointer: '<path d="M5 3l14 8-6 1.6L9.6 19z"/>',
    'open-hand': '<path d="M8 13V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v6M17 9a1.5 1.5 0 013 0v5.5c0 4-2.6 6.5-6.5 6.5-3 0-4.8-1.1-6.2-3.4l-3-4.9a1.5 1.5 0 012.5-1.6L8 13.5"/>',
    arrow: '<path d="M4 20L19 5M10 5h9v9"/>',
    dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    'screen-and-phone': '<path d="M11 15H3V5h15v3M7 19h4M9 15v4"/><rect x="14" y="11" width="7" height="10" rx="1.5"/>',
    'arrow-from-line': '<path d="M4 4v16M9 12h11M15 7l5 5-5 5"/>',
    'arrow-to-line': '<path d="M20 4v16M4 12h11M10 7l5 5-5 5"/>',
    bin: '<path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 3v7m4-7v7"/>',
    'page-plus': '<path d="M14 3H6v18h12V7zM14 3v4h4M12 11v6M9 14h6"/>',
    'open-folder': '<path d="M3 19V5h6l2 2.5h8V11M3 19l3-8h16l-3 8z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    'arrow-down-to-line': '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
    'page-with-arrow': '<path d="M18 18v3H6V3h8l4 4v3M14 3v4h4M11 14h10M18 11l3 3-3 3"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    picture: '<path d="M4 5h16v14H4zM4 17l5-4.5 3.5 3 3-2.5 4.5 4"/><circle cx="9" cy="9.5" r="1.5"/>',
    'two-squares': '<path d="M9 9h11v11H9zM15 9V4H4v11h5"/>',
    'angle-brackets': '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/>',
    bag: '<path d="M5 8h14l-1 13H6zM9 11V7a3 3 0 016 0v4"/>',
    columns: '<path d="M3 9l9-6 9 6zM5 12v6M9.7 12v6M14.3 12v6M19 12v6M3 21h18"/>',
    cloud: '<path d="M7 18h10.5a3.8 3.8 0 00.4-7.6 6 6 0 00-11.6-1A4.3 4.3 0 007 18z"/>',
    'open-book': '<path d="M12 6.5C10 4.5 7 4 4 4.5v14c3-.5 6 0 8 2 2-2 5-2.5 8-2v-14c-3-.5-6 0-8 2zM12 6.5v14"/>',
  };

  // The ones of the messages: a shape filled with the color of the type, and what is over it. The names of the classes are
  // in panels/lists.css
  const NOTICES = {
    'letter-i': '<circle class="shape" cx="12" cy="12" r="10"/><path class="mark" d="M12 11v6M12 7h.01"/>',
    'light-bulb': '<path class="shape" d="M8.5 16.5c0-2-3-3.4-3-7.2a6.5 6.5 0 0113 0c0 3.8-3 5.2-3 7.2zM9.5 19.5h5M10.5 22h3"/>',
    'check-mark': '<circle class="shape" cx="12" cy="12" r="10"/><path class="mark" d="M7.5 12.3l3 3 6-6.5"/>',
    triangle: '<path class="shape" d="M12 3L1.8 20.5h20.4z"/><path class="mark" d="M12 9.5v5M12 17.5h.01"/>',
    'cross-in-circle': '<circle class="shape" cx="12" cy="12" r="10"/><path class="mark" d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>',
  };

  // drawn on a grid of 24, except this one
  const SMALL = ['chevron'];

  // by default, with the lines of the class icon, in base.css
  const interfaceIcon = (name, look = 'class="icon"') =>
    `<svg viewBox="0 0 ${SMALL.includes(name) ? '16 16' : '24 24'}" ${look} aria-hidden="true">${SHAPES[name]}</svg>`;

  // where the lines have another width
  const lineIcon = (name, width) =>
    interfaceIcon(name, `fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);

  // only decoration: the text of the message says it all
  const noticeIcon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${NOTICES[name]}</svg>`;

  customElements.define(
    'ui-icon',
    class extends HTMLElement {
      connectedCallback() {
        this.outerHTML = interfaceIcon(this.getAttribute('name'), `class="${this.className || 'icon'}"`);
      }
    },
  );

  Object.assign(Arc23, { interfaceIcon, lineIcon, noticeIcon });
})((globalThis.Arc23 ??= {}));
