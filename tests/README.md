# Arc23 tests

End-to-end tests, in a real browser. Arc23 does not know this folder and works the same without it. The dependency, Playwright, is only here.

The rules for a change are in [CONTRIBUTING.md](../src/CONTRIBUTING.md).

## Running

Keep this folder next to the one of the tool, which is `src` in this repository:

```
npm ci
npm run setup     # downloads the browser, only the first time
npm test
```

- A single group: `npm test -- drag`
- Watching the browser: `npm test -- arrows --headed`
- Another folder of the tool: `ARC23=../other npm test`
- One of four parts, as in the pipeline of the repository: `npm test -- --shard=1/4`

`npm test` runs in Chromium. `npx playwright test` alone runs in the three browsers, so add `--project=chromium` to it when Firefox and WebKit are not installed.

## Firefox and Safari

The main actions also run in Firefox and in WebKit, the engine of Safari. They are the tests tagged `@browsers`: opening an example, creating, editing, connecting and dragging boxes, levels, keyboard, undo, style and theme, change of cloud, PNG, and the copies to Excalidraw and draw.io.

```
npm run setup:browsers     # downloads the three browsers
npm run test:browsers      # everything in Chromium, and the tagged tests in Firefox and WebKit
npx playwright test --project=firefox --project=webkit     # only the tagged tests
```

- To add a test to the group: `test('...', { tag: '@browsers' }, ...)`.
- Only Chromium lets a test read the clipboard. In the others, the tests read what the page wrote there, with `editor.copied()`: there the test proves what the page writes, not what reaches the system clipboard.
- WebKit on Linux, as in the pipeline, or on Windows is close to Safari but not the same.

## In the pipeline of the repository

`node --test`, inside `src/`, runs every test file of the core in a job of its own. The browser tests run in Chromium in four machines, and Firefox and WebKit each in one more. The last job joins them all in one report, the file `report` of the run.

## What is tested

| File | What it checks |
| --- | --- |
| `details` | Opening the inside of a box that has nothing yet |
| `edit` | Adding, editing, deleting, undoing, pasting models that are right and wrong |
| `arrows` | Connecting, reversing, moving an end, connection to the whole system |
| `arrows-in-motion` | The pulse of light along the arrows of the box under the mouse, and the choice in the Preferences |
| `focus-wait` | The half second before a box gets the focus, and what cancels it, with the clock of the test |
| `drag` | Moving boxes, the frame that grows, the empty corners, and 96 random drags: the box stops where the outline showed |
| `owner` | Taking boxes out of systems and putting them in, from the frame and from the Overview, with the order of the others kept |
| `screen` | Hand, screen modes, trail, legend, direction, dark theme and every shortcut in the list |
| `open` | The page opens with no JavaScript error, at the first visit and at the next ones |
| `page` | Levels, styles, zoom, opening, downloading, saving, phone and the language of the screen |
| `language` | The editor in English and in Portuguese, the choice in the Preferences, and no text left in English |
| `marks` | What does not depend only on color: the outlines, the code, the tool in use, the search and the legend |
| `menu` | The Menu and its submenus, with the mouse, with the keyboard and on a small or touch screen |
| `logo` | The logo of the bar, the icon of the tab and the room they take |
| `keyboard` | Going through the boxes and the levels with the keyboard, and the focus, which always shows |
| `linked` | The list of connected boxes, with `G` |
| `levels` | Entering and leaving a level: the two stages, their speed and what ends them |
| `hand` | Opening a box with one click of the hand, without opening it when dragging, and the double click |
| `any-box` | Opening any box with a double click or `Enter`, even with nothing inside |
| `right-button` | Moving the screen with the right or the middle button, and the menu of the browser |
| `types` | The marked result in More types |
| `selection` | Selecting several boxes, copying, pasting and deleting |
| `search` | Finding a box and going to it |
| `center` | The drawing in the middle after each change, the Auto-arrange question and the zoom menu |
| `recent` | The list of drawings and the drawing of each tab |
| `theme` | One theme for the whole tool in the three styles, with the system light or dark, the contrast of every text, and the command line |
| `new-cloud`, `new-style`, `new-language`, `new-example`, `new-export` | An invented one, added to a copy of the tool with its own file and its line, appears in every place it should |
| `interface-icons` | The icons of the screen are there from the first moment |
| `storage` | What is saved in the browser: the same keys and values, with a full or blocked storage, and what version 50 saved |
| `style-names` | The names of the styles in both languages, and only their icons when the bar has no room |
| `clouds` | The types of each cloud in the toolbar, its selector, and the room on the screen |
| `sizes` | The sizes of the buttons, icons, lists and groups of the screen |
| `tip` | The name of each button of the toolbar, with the mouse, the keyboard and touch |
| `temp-folders` | The temporary folders of the tests are deleted, even when a test fails, with a warning when one cannot be |
| `cursors` | The cursor of each situation over the drawing, with the one of the system in reserve |
| `gathered-texts` | The texts of two connections in one arrow, on the screen and in the copies |
| `frame-texts` | The text of an arrow that would fall on the border of the frame |
| `level-legend` | The box of an empty level in the legend |
| `change-cloud` | The menu, the panel and the undo of Change cloud |
| `classic` | The colors of C4 Classic |
| `curved` | Curved arrows in C4, by `colors.js` and by the Preferences |
| `arrow-text` | The space behind the text of an arrow, where its line never shows |
| `excalidraw` | The copied content. Pasting in the site is still checked by hand |
| `legend-copy` | The legend in the copies to Excalidraw and draw.io |
| `drawio` | The copy to draw.io: boxes, arrows and colors. Pasting there is still checked by hand |
| `png` | The image of the open level, made by the browser |
| `pipeline` | The pipeline of the repository points to files that exist, runs every part of the tests, and the images and the site wait for them |
| `metadata` | Metadata in the text and compact panel, and nothing in the drawing |
| `complete` | The list of what fits in the code panel, and the templates of `Tab` |
| `scope-completion-new` | The list with boxes of the same name in different blocks, and that every option is accepted |
| `paste-scope-new` | Pasting beside a box of the same name |
| `rename-atomic-new` | A new box whose title would take the name of another |
| `tab` | `Tab` and `Shift+Tab` in the code, leaving it after `Esc`, and the line that says so |
| `format` | Format code: the button, the shortcut, the message with an error, the cursor and undo |
| `cursor` | The cursor in the code after undo, redo and what writes the whole text |
| `timing` | When the drawing and the error come, the red line, and what is done right after typing |
| `export-timing` | Images, copies, clicks and drags right after typing |
| `classic-legend` | The five bands of the legend of C4 Classic |
| `sketch-legend`, `sketch-legend-png` | The icons of the legend of Sketch, on screen and in the image |
| `review-46`, `review-46-arrow` | Defects found in the review of version 46 |
| `json` | The output of the command line in JSON |
| `images` | The models in every style and direction, the reference images and the command line |

The tests use the screen, the text of the model and the generated images, and not the internal functions of the tool.

## When the drawing changes on purpose

The reference image test will fail. Run `npm run reference` and review the difference of the SVGs in the commit. The reference images do not include the font of Sketch.

## The animation of the README

`npm run gif` records it again, in `docs/demo.gif`: a script in `gif.js` uses the editor as a person does and draws the mouse pointer, which Playwright does not show. Run it after the screen changes, and watch the result before committing it. It is not a test: `npm test` and the pipeline do not run it. To record somewhere else: `npm run gif -- ../other.gif`.

## Limits

`limits.json` says how many defects are accepted today in random models, such as arrows that cross. The numbers can only go down: if a change improves them, lower the limit in the same commit.

## A new test

- A new model in `models/` is already part of every image test.
- For a screen script, see the examples in `tests/` and the ready-made actions in `helpers.js`.

## Pipelines

The pipeline of this repository is in `.github/workflows/`, in three files. `continuous-integration.yml` runs the tests. When they pass in the main branch, two others start by themselves: `diagrams-generation.yml` draws the examples again, and `deploy-static-site.yml` publishes the editor in GitHub Pages, if Pages is on. In `ci/` there is a ready-made file for GitHub and another for GitLab, only with the tests, to use in another repository. They expect the folders to be called `arc23` and `arc23-tests`. None of them has run in a real repository.
