# Developing Arc23

For whoever is going to change the tool. To use it, see the [README](https://github.com/jtsato/arc23#readme).

The paths of this page start in `app/`, the folder of the tool.

## Before changing

Read the [SPEC](SPEC.md), which says what the product does, and the [ADRs](ADRs.md), which say why. What is planned for later is in the [ROADMAP](ROADMAP.md).

## Rules

- The tool has no dependencies. Whatever needs one stays outside `app/`.
- No change goes in without the tests passing.
- Every fixed defect gets a test that failed before.
- Every shortcut is a line of the table of `editor/keyboard`, which the help shows. One that the help does not show says why there. A test uses every one of them, and another fails when a file listens to the keyboard without the table knowing it.
- Every text of the screen is in the file of each language, in `src/locales/`, with the same key. It says "element", in Portuguese "elemento", and never "box" or "caixa": a test checks it. The ones that name a style or an example are in the file of the style or of the examples, by language. A new error of the core has a key too, besides the message in English. A test checks both.
- Code, comments, tests and documentation are in English, except for the Portuguese translation of the language manual.
- Each version adds a short entry at the top of the CHANGELOG and updates the ROADMAP, and the zip has the number in its name.

## Tests

```
node --test
```

Inside `app/`. It installs nothing, and finds by itself every `.test.js` of `unit/`. The browser tests are in another folder, `tests`, with the instructions there. Run both.

To run one file: `node --test unit/dsl.test.js`. To run one test, by a part of its name: `node --test --test-name-pattern="metadata"`.

The test of a thing is in the file with the name of its folder in `src/`. When a folder has more than one file of tests, the rest of the name is the part of it:

| File in `unit/` | What it checks |
| --- | --- |
| `dsl` | Reading a model: its words, its errors, and the names of the boxes in their blocks |
| `domains`, `domain-changes` | The domains: the two forms in the text, the element and its level, the arrows that join, the exports and the changes; and what a change of their systems does to their lines, names and positions |
| `dsl-edit-model`, `dsl-metadata`, `dsl-format` | Moving, copying and pasting in the text; metadata; and tidying the text |
| `layout`, `layout-arrows`, `layout-joined`, `layout-repeated`, `layout-frame`, `layout-landscape`, `layout-sides`, `layout-outer-arrows` | The place of the boxes, the paths of the arrows, the connections joined in one arrow, the arrow to the whole of a level that repeats one in detail, the frame with its title, the frame of the Overview, the outer boxes of one side, and the arrows between outer boxes |
| `layout-changes` | What changed between two texts, and the level where undo and redo show it |
| `notations`, `notations-c4`, `notations-sketch` | What holds for every style, with `colors.js` and a new style; and each style, with its legend |
| `clouds`, `clouds-equivalences` | The types of each cloud and a new cloud; and Change cloud, with `clouds.js` |
| `icons`, `exports`, `locales`, `examples` | Each one, its folder |
| `editor`, `editor-code`, `editor-canvas` | The shortcuts, the storage and the icons of the screen; what the editor writes in the text; and what is done in the drawing |
| `command-line` | `cli.js` |
| `manuals` | `manual.js` and the manuals it writes |
| `manuals-pt` | Checks the translation against the English sections, generated tables and syntax, and parses the examples in both languages |
| `picture-to-arc` | The skill of the repository: its frontmatter, and the files and commands it names |
| `random-drawings` | 300 drawings made at random, always the same: no arrow over an element, nothing out of its frame, nothing left out with no message. In one of three, **Auto-arrange** in each level with fewer than two elements inside: never worse, and the middle stays in the center. See below |
| `tool` | What is of the whole tool: the order of the files, what each folder may use, and the decisions cited |

When `random-drawings` fails, it gives the seed, the style, the direction, the level and the whole `.arc`: paste the text in the editor, and choose the same style, direction and arrows to see it. Correct the product, and never the rule. Its lists `KNOWN` and `COUNTED` have only old defects: take off what you fixed, and add or raise nothing to make it pass. If the generator itself changes, every drawing is another one and the lists are made again: say so in the review.

Each file runs in a process of its own, at the same time as the others. What more than one uses is in `unit/helpers.js`: a test writes only in a folder of `newFolder`, which is deleted after it. The folder is not called `test`, because Node would run the helpers as a test.

## Files

| File | What it is |
| --- | --- |
| `editor.html` | The page of the editor |
| `cli.js` | The command line |
| `colors.js` | The team colors |
| `clouds.js` | The team lines of the table of Change cloud. Optional |
| `manual.js` | Writes the lists in all three manuals, the two HTML pages and the examples in the editor. After changing kinds, words, errors or a Menu example, run `node manual.js`. Give each new error a reason in both languages. Never edit the HTML by hand |
| `LANGUAGE.md`, `LANGUAGE.html`, `LANGUAGE-AI.md` | The English reference, its page and the short version for an AI |
| `LANGUAGE-pt.md`, `LANGUAGE-pt.html` | Translate the changed English sections in order, keeping examples, keywords and identifiers. Run `node manual.js` to find stale sections. After checking each translation, run `node manual.js --translated <section-id>` with its English identifier from the comment. If an English heading changed, change that identifier first. Run `node --test unit/manuals*.test.js` to check the result. The tests detect changes in the English text, also in the words of the lists that come from the code, and compare structure and code. A person still has to check the meaning |
| `src/` | The code, one folder for each subject. See below |
| `unit/` | The tests of `node --test`. See [Tests](#tests) |
| `style.fixture.js` | A style that does not exist, which the tests of `unit/` and of the browser add to a copy of the tool |
| `ci/` | Ready-made pipelines, for GitHub and GitLab, for whoever uses the tool |
| `../examples/` | In the repository only. Example models. The pipeline of the repository, in `.github/`, draws the two images of the README from them, in `../docs/` |
| `../docs/` | In the repository only. The documents, this one among them, and the images of the README |
| `../.claude/skills/picture-to-arc/` | In the repository only. The skill for an AI that turns a picture into a `.arc`. The rules of the language stay in `LANGUAGE-AI.md`, which it reads: do not copy them into it |

### The folders of `src/`

A new thing is a new file in its folder. The name of a file does not repeat the one of its folder, except the main file of a folder, which may have the same name.

| Folder | What is in it |
| --- | --- |
| `dsl/` | The `.arc` language: its text, its words and its types |
| `layout/` | What each level shows, and where the boxes and the arrows go |
| `notations/` | A folder for each style, and beside them what the styles share |
| `clouds/` | A file for each cloud, with all that the tool knows about it, and the table of what matches what between them |
| `icons/` | The drawings of the icons of the boxes, a file for each role |
| `exports/` | The copies to other tools and the image |
| `locales/` | The languages of the screen |
| `examples/` | The examples that come with the editor |
| `editor/` | The screen, in `code/`, `canvas/` and `panels/`. Beside them, what is of the whole screen. The look of each part, a `.css`, is beside its code |
| `assets/` | The logo, and the font of Sketch with its license |

Beside the folders are only the files that serve several of them: `text` (escaping, line breaks and font size), `compose` (the way from the model to a complete image), `version` (the version number), `index` (loads the core in Node) and `namespace` (the object where each file puts what it offers).

In the names of the code, `dsl` is the language of the `.arc` files, and `language` is always the one of the screen.

### The core

| File | What it does |
| --- | --- |
| `dsl/parse` | Reads the text of a model |
| `dsl/domains` | Writes, changes and takes off a domain in the text, keeps its list right when a system changes name, kind or place, and passes the line of before to the new form |
| `dsl/edit-model` | Moves, copies and pastes boxes in the text, and writes their metadata and other properties |
| `dsl/format` | Tidies the spaces and blank lines of the text of a model |
| `dsl/reference` | The words, kinds and templates, for the manual and the autocomplete. Their descriptions are in the languages |
| `dsl/kinds` | The generic types, and the list of all of them with the ones of each cloud |
| `layout/view` | Decides what a level shows |
| `layout/changes` | What changed between two models, and the level that shows it, for undo and redo |
| `layout/geometry`, `layout/lines` | Sizes, spots, paths and questions about lines |
| `layout/layout` | Places the boxes and routes the arrows: the entry points and the order of the steps |
| `layout/order`, `layout/hints`, `layout/loose` | Layers and order of the boxes, position hints and the boxes with no connection |
| `layout/sides` | The outer boxes that share a side of the frame: together in its middle, unless the drawing gets worse |
| `layout/arrows`, `layout/frame-arrows`, `layout/texts`, `layout/frame` | Paths of the arrows between boxes and to the frame, texts of the arrows, and lines and place of the title of the frame |
| `layout/outer-arrows` | The arrows between two people or systems outside the frame, and between an element inside and the frame itself: over the finished drawing, around the boxes, the texts and the frame |
| `notations/sketch/style`, `notations/c4/style`, `notations/c4-classic/style` | Each style: all that is its own, and its drawing. C4 Classic starts from C4 and changes its name, its colors and what is in its legend. The fields are in [A style](#a-style) |
| `notations/shapes`, `notations/c4-names`, `notations/palette`, `notations/legend` | What the styles share: shapes, names of the boxes in C4, the colors of `colors.js` and how a legend is drawn |
| `clouds/aws`, `clouds/azure`, `clouds/gcp` | Each cloud: its names, its place in the lists, its toolbar and its types. The fields are in [A cloud](#a-cloud) |
| `clouds/equivalences` | Change cloud: the table of what matches what between the clouds, and the change of kinds in the text |
| `icons/pen` | What the drawings are made of: lines, ellipses, rectangles and arcs |
| `icons/people`, `icons/system`, `icons/entry`, `icons/compute`, `icons/data`, `icons/messaging`, `icons/support`, `icons/components` | The drawings, by the role of who uses them; the ones of external systems are with the components. Each one is named for what it shows, such as `padlock`, and not for a product. One drawing serves every type and every cloud that asks for it by its name |
| `assets/font` | The font of Sketch, inside a script: a page opened from the folder cannot fetch a file |

### The editor

| File | What it does |
| --- | --- |
| `editor/state` | What changes while the editor is in use |
| `editor/storage` | What the browser keeps between visits, each thing with its key. The only file that uses the storage of the browser. The two small scripts in the head of `editor.html` read the theme and the language before any file loads, with the same keys |
| `editor/page`, `editor/files` | The screen and its messages, and the files |
| `editor/keyboard` | The table of every shortcut, with its keys, its text and what it does. The keyboard and the help, `panels/shortcuts`, use this one. The keys that belong to one part of the screen, such as the code, are done in the file of that part, and the table says which |
| `editor/icons` | The icons of the buttons, menus and lists. In `editor.html`, `<ui-icon name="…">` is replaced by its drawing as the page is read. It is the first one to load |
| `editor/start` | Starts the editor. It is the last one to load |
| `editor/code/` | The text: `code`, `complete`, `edit` (writes in the text what is done in the diagram) and `history` (undo) |
| `editor/canvas/` | The drawing: `view` (draws the open level), `camera` (where the screen is over it, and the way to another view), `zoom`, `levels`, `selection`, `show-change` (where the screen goes for undo and redo to show what they change), `pointer` (which gesture it is), `click` (what a click does), `drag` (the box in the air), `drag-link` (the end of a connection in the air), `find-slot` (the place for a box), `drop` (its position in the text), `owner` (who may take it inside, and the change), `domains` (creating a domain: the rest of it is as with any other element), `positions`, `connections`, `clipboard`, `pulse` (the light on the arrows) and `label` (the texts of a box in a small drawing, or with its title or technology cut) |
| `editor/panels/` | Each part of the interface: `panel` (opening and closing the properties, their focus, `Enter` and `Esc`), with `box-fields`, `connection-fields`, `metadata` (its rows, and what is done in them), `metadata-rows` (how they are written in the page) and `metadata-drafts` (the keys that the text cannot have yet, and the notes beside them); `top-bar` (the title, the path of the levels and the buttons of the top), `legend`, `toolbar`, `clouds`, `change-cloud`, `menu`, `recent`, `search`, `linked`, `context` (the menu of the right button), `shortcuts` and `tour` (the welcome and the steps of the first visit, which leave no trace). `list` is the list with a marked option, used by the searches, by the connected boxes and by the autocomplete |
| `editor/base.css` and the other `.css` | The look of the screen. See [The look of the screen](#the-look-of-the-screen) |
| `locales/en`, `locales/pt` | Each language of the screen: its names and all its texts. The fields are in [A language](#a-language) |
| `locales/i18n` | The choice of the language, and the text of a key in it |
| `examples/examples` | The examples of the Menu: their list, written by hand, and their texts, written by `node manual.js` from `../examples/`. Also the model of New |
| `exports/png`, `exports/excalidraw`, `exports/drawio` | The options of Export in the Menu: the image of the level, the copy to Excalidraw and the copy to draw.io. The fields are in [An export](#an-export) |
| `exports/excalidraw/`, `exports/drawio/` | The translation of each style to the other tool, in a file with the name of the style: its colors, shapes and arrows there (decision 26). What a translation says is at the top of the generic one, `GENERIC`, in the file of the copy |

### The look of the screen

Each part has its own file. `editor.html` links them in this order, and a test, in `unit/tool.test.js`, checks it:

| Order | File in `editor/` | What is in it |
| --- | --- | --- |
| 1 | `base.css` | Colors, sizes, buttons, fields, focus, floating groups, icons, and the places of the code and of the drawing |
| 2 | `panels/menu.css` | The top bar, with the levels, the screen modes and the styles, and the Menu |
| 3 | `code/code.css` | The code, its messages, the divider and the autocomplete |
| 4 | `canvas/canvas.css` | The drawing, its cursors, the pulse of the arrows, the label of a box and the zoom |
| 5 | `panels/toolbar.css` | The toolbar, undo and redo, the menus of the cloud and of Client, and the names of the tools |
| 6 | `panels/legend.css` | The legend |
| 7 | `panels/panel.css` | The properties |
| 8 | `panels/lists.css` | Windows, search, shortcuts, connected boxes, More types, Change cloud and the messages over the drawing |
| 9 | `panels/tour.css` | The tour: its card, the cover with its openings and the lines of the code that it lights |

The order matters: between two rules of the same weight for the same element, the last one wins. `base.css` is the first, so that a part can change what is common to all. The parts follow the screen, and the legend comes after the toolbar because it moves undo and redo.

- A new rule goes in the file of the part it changes, after the rules that it changes there. In `base.css` goes only what more than one part uses.
- What is only for a narrow or low screen, for high contrast (`forced-colors`) or for touch goes in the file of its part too, inside its own `@media` or `@container`. The rule for reduced motion is for the whole screen and is in `base.css`; one for a single part goes in the file of the part.
- A rule for the legend and for undo and redo, which share a row on a narrow screen, stays whole in `panels/legend.css`.
- A rule should not depend on another of the same weight in the file of another part. If it must, the order above decides.
- A new file needs its line in `editor.html` and in this table, in the same place. Each one makes the page open a little later: see decision 34.

### What each folder may use

- `dsl`, `layout`, `notations`, `clouds` and `icons` use nothing from `editor`, `exports` or `locales`.
- `exports` uses nothing from `editor`: it receives the drawing from it.

A test, in `unit/tool.test.js`, reads this from the code, and there are no exceptions.

### To include something new

Every new file also needs its line in `editor.html` and, when the command line uses it, in `src/index.js`, in the same place of the order. Its tests go in the file of its folder, in `unit/`: see [Tests](#tests).

- **A cloud:** a file in `clouds/`, with the fields of [A cloud](#a-cloud). Then run `node manual.js`. Its line in `editor.html` and in `src/index.js` goes beside the ones of the other clouds.
- **A style:** a folder in `notations/` with its `style.js`, with the fields of [A style](#a-style). Its line in `editor.html` and in `src/index.js` goes beside the ones of the other styles. No other file names a style, and a test in `unit/notations.test.js` checks it.
- **A language:** a file in `locales/`, with the fields of [A language](#a-language), and its line in `editor.html` before the one of `locales/i18n`. The command line does not use it.
- **An icon:** for a type, a drawing in the file of its role, in `icons/`, and its name in the type. For the screen, a line in `editor/icons`.
- **An example:** the `.arc` in `../examples/`, its line in the list of `examples/examples` and, after both, `node manual.js`, which copies its text there. The line has the `id`, which is the name of the `.arc`; the `icon`, of `editor/icons`; and, by language, its `name` in the Menu and the message when it is `opened`. The Menu follows the order of the list. The first visit uses the model of **New** (`BLANK`), independently of the order of the examples.
- **A copy or an image for another tool:** a file in `exports/`, with the fields of [An export](#an-export), its line in `editor.html` beside the ones of the others, and its texts in each file of `locales/`. The command line does not use it.
- **A message over the drawing:** its text in each file of `locales/`, and a call of `toast` with its type first: `info`, `tip`, `done`, `warning` or `error`, which gives its icon and color. Its key goes in `MESSAGE_TYPES`, in `unit/editor.test.js`: a test fails for a message without a type.
- **A shortcut:** a line in the table of `editor/keyboard`, in its place in the help, and its text in each file of `locales/`. The table says at the top what a line has. Then its proof in `interface/screen.spec.js`, in the browser tests. When a file listens to the keyboard itself, the table says which, in `by`, and `KEY_LISTENERS`, in `unit/editor.test.js`, counts it.

#### A cloud

Copy the file of another cloud. The language, the command line, the toolbar, More types, the panel, the autocomplete and the manual read it from there.

| Field | What it is |
| --- | --- |
| `id` | The name in the code, in `clouds.js` and in what the browser keeps. It never changes |
| `name`, `fullName`, `manualName` | The short name, the one in the list of the toolbar and the title in the manual |
| `place` | Its position in every list of clouds, the lowest first |
| `color`, `glow` | Its color on the screen, each with a `light` and a `dark` one: of its name in the toolbar and of the effect of a change of cloud, and of the light of that effect. `color` needs a contrast of 4.5 with the buttons of the toolbar, also under the mouse. Not blue, which is for what is selected. Optional: without them, the cloud is as neutral as Cloud-agnostic |
| `toolbar` | Its types in the toolbar, in the place of `service`, `database`, `queue`, `gateway`, `files`, `warehouse` and `nosql` |
| `kinds` | Its types. Each has a `name`, a `role` of `colors.js`, an `icon` of `icons/`, a `shape` of `notations/shapes` and, when there is one, the `fullName` of the product. `like` is the type of `dsl/reference` that lends it the description and the example, and nothing else |
| `aliases` | Other names accepted in a model. Optional |

Only these ask for a line in another file, when they are wanted:

- To be in Change cloud: its column in every line of the two tables of `clouds/equivalences`. Without it, that menu does not offer the cloud.
- A drawing that does not exist yet: in the file of its role, in `icons/`.
- A type that is like no other: its example in `dsl/reference`, and its description, `about.` and its name, in every file of `locales/`.
- Another title for its types in More types, when "{name} services" does not read well in a language: `types.` and its `id`, in every file of `locales/`.

#### A style

Copy the file of another style, or start from one of them with `{ ...C4_STYLE, id: … }`, as C4 Classic does. The layout, the menu, the command line, the legend, the image and both copies read it from there.

| Field | What it is |
| --- | --- |
| `id` | The name in `--style` and in what the browser keeps. It never changes |
| `place`, `isDefault` | Its position in the menu and in the command line, the lowest first. One style, and only one, is the default |
| `name` | Its name on the screen, in each language |
| `icon` | Its icon in the menu, of `editor/icons` |
| `themes` | The colors of each theme: `tone`, the position in the colors of `notations/palette`, `background`, `line`, `label` and the ones that only the style uses. The first theme is the default |
| `image` | `font`, `css` (what the image needs to have that font), `minWidth` (the room of the legend) and `title(model, level)` |
| `box` | The outline inside the box, whose size is the same in every style: `inset(kind)`, how far from the sides and from the top and bottom; `sideDrop(kind)`, how far below the middle an arrow enters a side; `behind`, how much a box with parts sticks out. Optional: `cutsTitle(title)`, whether the drawing does not show the whole title: then the label of the box shows it at any zoom. Optional: `cutsTech(tech)`, the same for the technology. Optional: `outlineAt(model, box)`, for a shape narrower than its place, as one with slanted sides: a function that says, for a point from the middle of the box, how many times as far as the outline it is, 1 on it; or nothing, for a box without one. Everything is placed by `inset`, and only then the arrows go on to that outline, with their texts. The copy to draw.io, which has its own shapes, keeps the arrows from `inset` |
| `frame` | `margins` and `emptyMargins`: left, top, right and bottom. `title`: its `side` and `align`; `offset`, from that side to the height it is placed from; and, from there, `clear` (top and bottom of what no arrow crosses), `middle` and `halfHeight`. `width(model, box)` is the room for its text. Optional: `size`, `line` (the height of a line) and `stretch` (how much wider than `emWidth` counts its letters may be) let a long title break into lines, and the band grows for them. Then `scene.titleLines` has the lines, when there is more than the usual one, and `paint` draws them, as `titleSpans` of `notations/legend` does. `isDashed(node)` says whether the frame of that level is dashed, as the one of a domain in C4 Classic; without it, all are as the style draws them |
| `arrows` | `straight`, or curved; `choice`, if a person may curve the straight ones: `id`, `name`, `saved` (the key in the browser) and `curved` (the default). `writesAsync` writes the word in the text. `text`: `size`, `techSize`, `seen` (the part of its width that the letters take) and `slack` (how much two texts may touch) |
| `paint(scene, model, level, interactive)` | Gives the inside of the SVG. Each arrow is a `g` of class `g`, and each box one of class `n`, with the attributes of the other styles. `interactive` is false for the images. On the page it is an object with `open(n)`, which gives the text that invites to open a box with `n` parts, in the language of the screen |
| `paints(model, scene)` | Gives, for the name of a box, its `fill`, `stroke`, `text` and `frame`. A copy with no translation for the style needs it |
| `legend` | `look` on the screen: `icons` or `swatches`. `items(scene, model, tone)` and `parts(…)`, as `notations/legend` explains, and `textWidth(text, size)` in the font of the image. Optional: `keepsClear`, for a drawing that shrinks as much as it needs for the legend not to cover it, also in a low window. Optional: `beside(textWidth, theme)`, the legend without the title of the level, from (0, 0), for the right of the drawing in the image and in the copy to Excalidraw. It gives `parts`, `width` and `height` |
| `shapeOf(model, box)` | The shape of a box, of `notations/shapes`, in a style that starts from C4 |
| `texts`, `byRole` | Optional: other texts of the screen, by language; and whether the colors are the ones of the roles |

Only these ask for another file, when they are wanted:

- To look in Excalidraw or in draw.io as that tool would draw it, and not only as rounded boxes in its colors: a file with its `id` in `exports/excalidraw/` or `exports/drawio/`, with its line in `editor.html` before the one of the copy. A style with outlines like the ones of C4 should have its own translation, since the generic one uses plain rectangles.
- An icon that does not exist yet: a line in `editor/icons`.
- Colors that a team may change: in `notations/palette`, which reads `colors.js`.

#### A language

Copy `locales/en` and translate its texts. The Menu, the choice by the browser, the autocomplete and the search of types read it from there, and the page stays hidden until it is translated.

| Field | What it is |
| --- | --- |
| `id` | The name of its file and of what the browser keeps. It never changes |
| `tag` | The code of the language for the page, the screen readers and the dates, such as `pt-BR` |
| `name` | Its name in the Menu, in the language itself |
| `browser` | The codes of the browser it answers to, in lower case. `pt` also answers to `pt-br` and `pt-pt`, unless another language has that code |
| `place` | Its position in the Menu, the lowest first |
| `texts` | Every text, with the keys of `locales/en`, and `unit/locales.test.js` checks it. `word.`, `about.` and `template.` say what each word, type and template of the models is for |

Only these ask for other files, when they are wanted: the names and texts of the styles, in the file of each one, and the names of the examples, in `examples/examples`. Without them, they show in English.

#### An export

Copy `exports/png` for a file to save, or one of the others for a text to paste. The Menu, the messages and the name of the file read it from there.

| Field | What it is |
| --- | --- |
| `id` | The name in the code |
| `place` | Its position in the Menu, the lowest first. The code of the model, which is in no file of `exports/`, is always the last |
| `name`, `icon` | The key of its name, in `locales/`, and its icon, of `editor/icons` |
| `copy(drawing)` | Gives the text for the clipboard, at once: a browser only lets a page copy inside the click |
| `file(drawing)`, `extension` | In the place of `copy`: gives what to save, which may take a while, and how the name of the file ends |
| `done`, `failed` | The key of the message at the end and, with `file`, of the one when it fails. `{name}` is the name of the file |

Its line in `editor.html` goes before the one of `editor/panels/menu`, and the one of a language before `locales/i18n`: a file that loads later is not seen. A test checks it.

`drawing` has the `scene`, the `model` and the `level` on the screen, up to date with the text, and `curved`, if the person chose curved arrows.

### How the files talk to each other

The editor opens with a double-click, without a server, and browsers do not load modules that way. So each file is a plain script: it takes what it needs from `Arc23`, or from `Arc23.editor`, and puts there what it offers.

- The order matters. `editor.html` loads the files, and `src/index.js` does the same for Node. A test, in `unit/tool.test.js`, checks that both agree and that no file is left out.
- A file takes, on its first lines, what comes from the files before it. What comes from a file after it is called as `editor.name()`, when it is time to use it.
- What changes and is read by more than one file goes in `state`.
- What stays for the next visit goes through `storage`: `save` and `readSaved`, with a name of its list of keys. A key and the format of its value never change: the drawings of people are there. A test, in `unit/editor.test.js`, checks the keys, and that no other file uses the storage.

