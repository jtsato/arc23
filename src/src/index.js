// Loads the core in Node, in the same order as the script tags in editor.html.
const files = [
  'text',
  'font',
  'icons',
  'kinds',
  'palette',
  'language',
  'reference',
  'edit-model',
  'equivalences',
  'view',
  'geometry',
  'shapes',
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
