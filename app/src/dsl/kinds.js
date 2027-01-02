// The types that can be written in a model: the generic ones, which are here, and the ones of each cloud, from its file.
(Arc23 => {
  const { DRAWINGS, CLOUD_LIST } = Arc23;

  // The role gives the color, in colors.js; the icon is a name of the folder icons, and the shape one of C4. The order is the
  // one of the manual and of the autocomplete
  // prettier-ignore
  const KINDS = {
    person: { role: 'people', icon: 'person', shape: 'person' },
    staff: { role: 'people', icon: 'person', shape: 'person' },
    system: { role: 'system', icon: 'servers', shape: 'box' },
    web: { role: 'entry', icon: 'browser', shape: 'web' },
    mobile: { role: 'entry', icon: 'phone', shape: 'mobile' },
    gateway: { role: 'entry', icon: 'fork', shape: 'box' },
    service: { role: 'compute', icon: 'cube', shape: 'service' },
    component: { role: 'component', icon: 'blocks', shape: 'component' },
    api: { role: 'entry', icon: 'angle-brackets', shape: 'component' },
    rules: { role: 'compute', icon: 'sliders', shape: 'component' },
    repository: { role: 'data', icon: 'cylinder-arrows', shape: 'component' },
    publisher: { role: 'messaging', icon: 'megaphone', shape: 'component' },
    integration: { role: 'component', icon: 'plug', shape: 'component' },
    function: { role: 'compute', icon: 'lightning', shape: 'service' },
    worker: { role: 'compute', icon: 'gear', shape: 'service' },
    auth: { role: 'support', icon: 'padlock', shape: 'box' },
    database: { role: 'data', icon: 'cylinder', shape: 'database' },
    nosql: { role: 'data', icon: 'braces', shape: 'database' },
    warehouse: { role: 'data', icon: 'warehouse', shape: 'database' },
    cache: { role: 'data', icon: 'layers', shape: 'database' },
    files: { role: 'data', icon: 'folder', shape: 'folder' },
    queue: { role: 'messaging', icon: 'pipe', shape: 'queue' },
    streaming: { role: 'messaging', icon: 'waves', shape: 'queue' },
    external: { role: 'external', icon: 'arrow-leaving', shape: 'box' },
    ai: { role: 'support', icon: 'chip', shape: 'box' },
  };

  // A domain groups systems of the Overview. It is not in the lists above, as it is written in another way and nobody chooses it
  // for a box: dsl/domains
  const DOMAIN = { role: 'support', icon: 'layers', shape: 'box' };

  // the other accepted names
  const KIND_ALIASES = { db: 'database' };

  // the types of every cloud, in the order of the clouds: { name, role, icon, shape, fullName, like }
  const PRODUCTS = {};
  CLOUD_LIST.sort((a, b) => a.place - b.place);
  for (const { kinds, aliases } of CLOUD_LIST) {
    Object.assign(PRODUCTS, kinds);
    Object.assign(KIND_ALIASES, aliases);
  }
  Object.assign(KINDS, PRODUCTS);

  // the drawing of each type
  const ICONS = Object.fromEntries(Object.entries(KINDS).map(([kind, { icon }]) => [kind, DRAWINGS[icon]]));
  // the one of a domain is there for who draws it, and not in the list of the types
  Object.defineProperty(ICONS, 'domain', { value: DRAWINGS[DOMAIN.icon] });

  // someone, from outside the company or from inside it
  const isPerson = kind => KINDS[kind]?.role === 'people';

  Object.assign(Arc23, { isPerson, KINDS, DOMAIN, PRODUCTS, KIND_ALIASES, ICONS });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
