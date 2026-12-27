# Developing Arc23

For whoever is going to change the tool. To use it, see the [README](https://github.com/jtsato/arc23#readme).

## Before changing

Read the [SPEC](SPEC.md), which says what the product does, and the [ADRs](ADRs.md), which say why. What is planned for later is in the [ROADMAP](ROADMAP.md).

## Rules

- The tool has no dependencies. Whatever needs one stays outside this folder.
- No change goes in without the tests passing.
- Every fixed defect gets a test that failed before.
- Every new shortcut goes in the list of shortcuts of the editor.
- Every text of the screen is in `texts-en.js` and in `texts-pt.js`, with the same key. A new error of the core has a key too, besides the message in English. A test checks both.
- Code, comments, tests and documentation are in English.
- Each version adds a short entry at the top of the CHANGELOG and updates the ROADMAP, and the zip has the number in its name.

## Tests

```
node --test
```

This test installs nothing. The browser tests are in another folder, `tests`, with the instructions there. Run both.

## Files

| File | What it is |
| --- | --- |
| `editor.html` | The page of the editor |
| `cli.js` | The command line |
| `colors.js` | The team colors |
| `clouds.js` | The team lines of the table of Change cloud. Optional |
| `manual.js` | Writes the lists of `LANGUAGE.md` and `LANGUAGE-AI.md`, and `LANGUAGE.html` from the first. After changing kinds, words or errors, run `node manual.js`. A new error also needs its reason there. Never edit the `.html` |
| `LANGUAGE.md`, `LANGUAGE.html`, `LANGUAGE-AI.md` | The manual of the language, its page and the short version for an AI |
| `src/` | The core: reads the model, places the boxes and draws |
| `src/editor/` | The editor: one file for each part of the page |
| `ci/` | Ready-made pipelines, for GitHub and GitLab, for whoever uses the tool |
| `example/` | Example models and the generated images. The pipeline of the repository, in `.github/`, draws them again |

### The core, in `src/`

| File | What it does |
| --- | --- |
| `language` | Reads the text of a model |
| `edit-model` | Moves, copies and pastes boxes in the text, and writes their metadata and other properties |
| `format` | Tidies the spaces and blank lines of the text of a model |
| `reference` | The words, kinds and templates, with their descriptions, for the manual and the autocomplete |
| `kinds`, `icons`, `palette`, `text`, `font` | Kinds of box, icons, colors, texts and the font of Sketch |
| `view` | Decides what a level shows |
| `equivalences` | The table of what matches what between the clouds, and the change of kinds in the text |
| `geometry`, `layout-lines` | Sizes, spots, paths and questions about lines |
| `layout` | Places the boxes and routes the arrows: the entry points and the order of the steps |
| `layout-order`, `layout-hints`, `layout-loose` | Layers and order of the boxes, position hints and the boxes with no connection |
| `layout-arrows`, `layout-frame-arrows`, `layout-texts`, `layout-frame` | Paths of the arrows between boxes and to the frame, texts of the arrows and title of the frame |
| `shapes`, `c4-notation`, `style-*` | Draws each style |
| `legend`, `compose` | The legends, and the way from the model to a complete image |

### The editor, in `src/editor/`

| File | What it does |
| --- | --- |
| `state` | What changes while the editor is in use |
| `texts-en`, `texts-pt`, `i18n` | The texts of the screen in each language, and the choice of the language |
| `page`, `view`, `levels`, `selection` | Screen, zoom, levels and what is selected |
| `code`, `edit`, `connections`, `positions`, `drop` | Writes in the text what is done in the diagram |
| `panel`, `toolbar`, `clouds`, `change-cloud`, `complete`, `menu`, `zoom`, `search`, `linked`, `shortcuts` | Each part of the interface |
| `list` | The list with a marked option, used by the searches, by the connected boxes and by the autocomplete |
| `pulse` | The pulse of light on the arrows |
| `pointer`, `keyboard`, `clipboard` | Mouse, touch and keys |
| `recent`, `examples`, `files`, `history` | Drawings in the browser, the examples, files and undo |
| `excalidraw`, `png`, `drawio` | The copy to Excalidraw, the image of the level and the copy to draw.io. The colors, shapes and arrows of the other tool stay in the file of its copy (decision 26) |
| `start` | Starts the editor. It is the last one to load |

### How the files talk to each other

The editor opens with a double-click, without a server, and browsers do not load modules that way. So each file is a plain script: it takes what it needs from `Arc23`, or from `Arc23.editor`, and puts there what it offers.

- The order matters. `editor.html` loads the files, and `src/index.js` does the same for Node. A test checks that both agree and that no file is left out.
- A file takes, on its first lines, what comes from the files before it. What comes from a file after it is called as `editor.name()`, when it is time to use it.
- What changes and is read by more than one file goes in `state`.

