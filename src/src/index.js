// Loads the core in Node, in the same order as the script tags in editor.html.
const files = [
  'text',
  'assets/font',
  'icons/icons',
  'dsl/kinds',
  'notations/palette',
  'dsl/parse',
  'dsl/format',
  'dsl/reference',
  'dsl/edit-model',
  'clouds/equivalences',
  'layout/view',
  'layout/geometry',
  'notations/shapes',
  'layout/lines',
  'layout/texts',
  'layout/frame',
  'layout/loose',
  'layout/order',
  'layout/hints',
  'layout/arrows',
  'layout/frame-arrows',
  'layout/layout',
  'notations/sketch/style',
  'notations/c4-names',
  'notations/c4-classic/style',
  'notations/c4/style',
  'notations/legend',
  'compose',
];
for (const file of files) require(`./${file}.js`);

module.exports = require('./namespace.js');
