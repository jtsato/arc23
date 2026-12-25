// The toolbar by cloud: the selector, the types of each cloud and the choice of each drawing. A first try, apart from the
// rest, to be easy to change or to remove.
(Arc23 => {
  const { editor, GCP, AWS, AZURE, escapeXml, parse } = Arc23;

  const { state, $, source, t, onLanguage, showTypes, GENERIC, popupMenu, readRecent } = editor;

  // One entry for each cloud, and all that there is about it in the toolbar. Each type takes the position of the generic
  // one most like it
  const cloudEntry = (id, short, name, products, types) => ({
    id,
    short,
    name,
    products,
    toolbar: ['person', 'system', 'client', ...types, 'external'],
  });
  // prettier-ignore
  const CLOUDS = [
    cloudEntry('gcp', 'GCP', 'Google Cloud (GCP)', GCP,
      ['cloudrun', 'cloudsql', 'pubsub', 'apigee', 'storage', 'bigquery', 'firestore']),
    cloudEntry('aws', 'AWS', 'Amazon Web Services (AWS)', AWS,
      ['fargate', 'rds', 'sqs', 'apigateway', 's3', 'redshift', 'dynamodb']),
    cloudEntry('azure', 'Azure', 'Microsoft Azure', AZURE,
      ['containerapps', 'azuresql', 'servicebus', 'apim', 'blobstorage', 'synapse', 'cosmosdb']),
  ];

  const GENERIC_ICON =
    '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="M12 3l4.5 7.5h-9zM4 14h6.5v6.5H4z"/><circle cx="17" cy="17.2" r="3.4"/></svg>';

  // the choices, by drawing; in memory where the browser keeps nothing
  let memory = {};

  const readChoices = () => {
    try {
      return JSON.parse(localStorage.getItem('clouds-v1')) || memory;
    } catch {
      return memory;
    }
  };

  const keepChoice = id => {
    // only of the drawings that are still there
    const kept = [state.currentId, ...readRecent().map(d => d.i)];
    memory = Object.fromEntries(Object.entries({ ...readChoices(), [state.currentId]: id }).filter(([d]) => kept.includes(d)));
    try {
      localStorage.setItem('clouds-v1', JSON.stringify(memory));
    } catch {}
  };

  // the cloud with the most boxes in the text of the drawing; with none, a tie, or an error in it, Generic. The model on
  // the screen is not asked: with an error, it is of another drawing
  const cloudOfText = () => {
    let kinds;
    try {
      kinds = [...parse(source.value).nodes.values()].map(n => n.kind);
    } catch {
      return '';
    }
    const counts = CLOUDS.map(c => [kinds.filter(k => c.products[k]).length, c.id]).sort((a, b) => b[0] - a[0]);
    return counts[0][0] && counts[0][0] !== counts[1]?.[0] ? counts[0][1] : '';
  };

  let chosen = '',
    drawingShown;

  const selector = document.createElement('button');
  selector.type = 'button';
  selector.id = 'cloud';
  $('toolbar').querySelector('hr').after(selector);
  const { list, close } = popupMenu(selector, 'clouds');

  const cloud = () => CLOUDS.find(c => c.id === chosen);

  const label = () => {
    selector.innerHTML = cloud()?.short || GENERIC_ICON;
    selector.setAttribute('aria-label', t('cloud.selector', { name: cloud()?.short || t('cloud.generic') }));
    list.setAttribute('aria-label', t('cloud.list'));
    list.innerHTML = [{ id: '', name: t('cloud.generic') }, ...CLOUDS]
      .map(
        c =>
          `<button type="button" role="menuitemradio" tabindex="-1" data-cloud="${c.id}" aria-checked="${c.id === chosen}">${escapeXml(c.name)}</button>`,
      )
      .join('');
  };

  const choose = id => {
    chosen = id;
    label();
    showTypes(cloud() || GENERIC);
  };

  // puts the toolbar in a cloud, or in Generic with '', and keeps that choice for the drawing
  const setCloud = id => {
    keepChoice(id);
    choose(id);
  };

  // when a drawing opens, and only then, the toolbar takes its cloud
  const showCloud = () => {
    if (state.currentId === drawingShown) return;
    drawingShown = state.currentId;
    const kept = readChoices()[state.currentId];
    choose(kept === '' || CLOUDS.some(c => c.id === kept) ? kept : cloudOfText());
  };

  // in More types, the types of the chosen cloud come first
  const typeGroups = groups => [...groups].sort((a, b) => (b[2] === chosen) - (a[2] === chosen));

  list.addEventListener('click', e => {
    const b = e.target.closest('[data-cloud]');
    if (!b) return;
    setCloud(b.dataset.cloud);
    close();
  });

  onLanguage(label);
  label();

  Object.assign(editor, { showCloud, setCloud, typeGroups });
})(globalThis.Arc23);
