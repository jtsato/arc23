# Developing Arc23

For whoever is going to change the tool. To use it, see the [README](https://github.com/jtsato/arc23#readme).

## Before changing

Read the [SPEC](SPEC.md), which says what the product does, and the [ADRs](ADRs.md), which say why. What is planned for later is in the [ROADMAP](ROADMAP.md).

## Rules

- The tool has no dependencies. Whatever needs one stays outside this folder.
- No change goes in without the tests passing.
- Every fixed defect gets a test that failed before.
- Every new shortcut goes in the list of shortcuts of the editor.
- Every text of the screen is in `src/locales/en.js` and in `src/locales/pt.js`, with the same key. A new error of the core has a key too, besides the message in English. A test checks both.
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
| `src/` | The code, one folder for each subject. See below |
| `ci/` | Ready-made pipelines, for GitHub and GitLab, for whoever uses the tool |
| `example/` | Example models and the generated images. The pipeline of the repository, in `.github/`, draws them again |

### The folders of `src/`

A new thing is a new file in its folder. The name of a file does not repeat the one of its folder, except the main file of a folder, which may have the same name.

| Folder | What is in it |
| --- | --- |
| `dsl/` | The `.arc` language: its text, its words and its types |
| `layout/` | What each level shows, and where the boxes and the arrows go |
| `notations/` | A folder for each style, and beside them what the styles share |
| `clouds/` | What matches what between the clouds |
| `icons/` | The icons of the boxes |
| `exports/` | The copies to other tools and the image |
| `locales/` | The languages of the screen |
| `examples/` | The examples that come with the editor |
| `editor/` | The screen, in `code/`, `canvas/` and `panels/`. Beside them, what is of the whole screen |
| `assets/` | The logo, and the font of Sketch with its license |

Beside the folders are only the files that serve several of them: `text` (escaping, line breaks and font size), `compose` (the way from the model to a complete image, and the version number), `index` (loads the core in Node) and `namespace` (the object where each file puts what it offers).

In the names of the code, `dsl` is the language of the `.arc` files, and `language` is always the one of the screen.

### The core

| File | What it does |
| --- | --- |
| `dsl/parse` | Reads the text of a model |
| `dsl/edit-model` | Moves, copies and pastes boxes in the text, and writes their metadata and other properties |
| `dsl/format` | Tidies the spaces and blank lines of the text of a model |
| `dsl/reference` | The words, kinds and templates, with their descriptions, for the manual and the autocomplete |
| `dsl/kinds` | The types that can be written in a model, generic and of each cloud |
| `layout/view` | Decides what a level shows |
| `layout/geometry`, `layout/lines` | Sizes, spots, paths and questions about lines |
| `layout/layout` | Places the boxes and routes the arrows: the entry points and the order of the steps |
| `layout/order`, `layout/hints`, `layout/loose` | Layers and order of the boxes, position hints and the boxes with no connection |
| `layout/arrows`, `layout/frame-arrows`, `layout/texts`, `layout/frame` | Paths of the arrows between boxes and to the frame, texts of the arrows and title of the frame |
| `notations/sketch/style`, `notations/c4/style`, `notations/c4-classic/style` | Draws each style. The one of C4 Classic has only its colors |
| `notations/shapes`, `notations/c4-names`, `notations/palette`, `notations/legend` | What the styles share: shapes, names of the boxes in C4, colors and legends |
| `clouds/equivalences` | The table of what matches what between the clouds, and the change of kinds in the text |
| `icons/icons` | The icon of each type |
| `assets/font` | The font of Sketch, inside a script: a page opened from the folder cannot fetch a file |

### The editor

| File | What it does |
| --- | --- |
| `editor/state` | What changes while the editor is in use |
| `editor/page`, `editor/files`, `editor/keyboard` | The screen and its messages, files and the keys |
| `editor/start` | Starts the editor. It is the last one to load |
| `editor/code/` | The text: `code`, `complete`, `edit` (writes in the text what is done in the diagram) and `history` (undo) |
| `editor/canvas/` | The drawing: `view`, `zoom`, `levels`, `selection`, `pointer`, `drop`, `positions`, `connections`, `clipboard` and `pulse` (the light on the arrows) |
| `editor/panels/` | Each part of the interface: `panel`, `toolbar`, `clouds`, `change-cloud`, `menu`, `recent`, `search`, `linked` and `shortcuts`. `list` is the list with a marked option, used by the searches, by the connected boxes and by the autocomplete |
| `locales/en`, `locales/pt`, `locales/i18n` | The texts of the screen in each language, and the choice of the language |
| `examples/examples` | The examples |
| `exports/excalidraw`, `exports/png`, `exports/drawio` | The copy to Excalidraw, the image of the level and the copy to draw.io. The colors, shapes and arrows of the other tool stay in the file of its copy (decision 26) |

### What each folder may use

- `dsl`, `layout`, `notations`, `clouds` and `icons` use nothing from `editor`, `exports` or `locales`.
- `exports` does not use `editor`, except what it receives from it.

A test reads this from the code. The files that still break the rule are in its list, `KNOWN_EXCEPTIONS`, with the names they use. The test also fails when one of them is no longer used, so the list only gets shorter.

### To include something new

Every new file also needs its line in `editor.html` and, when the command line uses it, in `src/index.js`, in the same place of the order.

- **A cloud:** its types in `dsl/kinds`, their descriptions in `dsl/reference`, new drawings in `icons/icons`, what matches the other clouds in `clouds/equivalences`, and its option in `editor/panels/clouds`. Then run `node manual.js`.
- **A style:** a folder in `notations/`, its colors in `notations/palette`, its legend in `notations/legend`, its name in `STYLES` of `compose`, its option in the menu, and its translation in each copy of `exports/`.
- **A language:** a file in `locales/` with every text, its choice in `locales/i18n`, its option in the menu, and its descriptions in `dsl/reference`.
- **An example:** the `.arc` in `example/`, the same text in `examples/examples`, and its option in the menu.
- **A copy or an image for another tool:** a file in `exports/`, its option in the menu, and its texts in each file of `locales/`.

### How the files talk to each other

The editor opens with a double-click, without a server, and browsers do not load modules that way. So each file is a plain script: it takes what it needs from `Arc23`, or from `Arc23.editor`, and puts there what it offers.

- The order matters. `editor.html` loads the files, and `src/index.js` does the same for Node. A test checks that both agree and that no file is left out.
- A file takes, on its first lines, what comes from the files before it. What comes from a file after it is called as `editor.name()`, when it is time to use it.
- What changes and is read by more than one file goes in `state`.

