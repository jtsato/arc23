// Loads the core in Node, in the same order as the script tags in editor.html.
const files = [
  'text',
  'font',
  'icons',
  'kinds',
  'palette',
  'language',
  'format',
  'reference',
  'edit-model',
  'equivalences',
  'view',
  'geometry',
  'shapes',
  'layout-lines',
  'layout-texts',
  'layout-frame',
  'layout-loose',
  'layout-order',
  'layout-hints',
  'layout-arrows',
  'layout-frame-arrows',
  'layout',
  'style-sketch',
  'c4-notation',
  'style-c4-classic',
  'style-c4',
  'legend',
  'compose',
];
for (const file of files) require(`./${file}.js`);

module.exports = require('./namespace.js');
