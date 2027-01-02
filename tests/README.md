# Arc23 tests

End-to-end tests, in a real browser. Arc23 does not know this folder and works the same without it. The dependency, Playwright, is only here.

The rules for a change are in [CONTRIBUTING.md](../docs/CONTRIBUTING.md).

## Running

Keep this folder next to the one of the tool, which is `app` in this repository, and to `examples`, whose models some tests open:

```
npm ci
npm run setup     # downloads the browser, only the first time
npm test
```

- A single group, by the name of its file: `npm test -- drag`. It also runs the ones whose name or folder has that word, and `npm test -- drag.spec` runs only the file
- A whole folder: `npm test -- canvas/`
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

`node --test`, inside `app/`, runs every test file of the core in a job of its own. The browser tests run in Chromium in four machines, and Firefox and WebKit each in one more. The last job joins them all in one report, the file `report` of the run. A push to `main` does not repeat the tests that the same commit passed in its pull request.

## What is tested

Each folder of `browser/` follows a folder of the code, in `app/src/`, or a part of the screen, which is in `editor/` there. `interface` is what is beside its folders, and `tool` is what belongs to none.

### `code/`

The panel of the text.

| File | What it checks |
| --- | --- |
| `complete-names` | The list with boxes of the same name in different blocks, and that every option is accepted |
| `complete` | The list of what fits in the code panel, and the templates of `Tab` |
| `cursor` | The cursor in the code after undo, redo and what writes the whole text |
| `edit` | Adding, editing, deleting, undoing, pasting models that are right and wrong |
| `format` | Format code: the button, the shortcut, the message with an error, the cursor and undo |
| `tab` | `Tab` and `Shift+Tab` in the code, leaving it after `Esc`, and the line that says so |
| `timing` | When the drawing and the error come, the red line, and what is done right after typing |

### `canvas/`

The drawing: boxes, arrows, levels, mouse and keyboard over it.

| File | What it checks |
| --- | --- |
| `any-box` | Opening any box with a double click or `Enter`, even with nothing inside |
| `automatic-place` | Dragging a neighbor of an empty box back to its automatic place, with the text and the drawing as before |
| `arrows-in-motion` | The pulse of light along the arrows of the box under the mouse, and the choice in the Preferences |
| `domains` | A domain as an element and as a level, in the three styles: the path, the old form, dragging, **Move to…**, the types that are off, and the copies |
| `domain-names` | Creating, naming and deleting a domain on the screen, with the mouse, the keyboard and touch, each with one undo |
| `arrows` | Connecting, reversing, moving an end, connection to the whole system, also from inside it, arrows between two elements outside the frame, and the notice of an element connected to itself |
| `joined-arrows` | One arrow for the connections from inside a box, and its panel |
| `repeated-arrows` | Inside a level, the arrow to the whole of it that does not repeat one in detail: when it goes and comes back, where it is edited, what Connect does with it, and the copies |
| `box-names` | A new box whose title would take the name of another |
| `center` | The drawing in the middle after each change, Clear positions and what it says, and the zoom menu |
| `organize` | Auto-arrange, also around a level with fewer than two elements inside, its messages, manual positions and undo. Run `node benchmark-organize.js` alone in `tests/` for 30 clicks per size in Chromium at 1440 × 900. Each size must have P95 ≤ 200 ms and maximum ≤ 500 ms |
| `accessible-names` | The name of each box and of the zoom has the text seen in them |
| `box-label` | The label with the texts of a box below 50% of zoom, and at any zoom for a title or a technology that is cut in Sketch: its place, `Esc`, the pointer over it, and when it does not show |
| `empty-level` | How an empty system or container shows its frame, its name and what to do, and an open component only its box, with both themes and every style |
| `pinch` | Two fingers with each tool, on the background and on a box. Only in Chromium, which can send real touches |
| `cursors` | The cursor of each situation over the drawing, with the one of the system in reserve |
| `details` | Opening the inside of a box that has nothing yet |
| `double-click` | What is a double click: when the person clicked, with the page busy, and the count of the browser for a slow one |
| `drag` | Moving boxes, the frame that grows, the empty corners, 96 random drags: the box stops where the outline showed, and boxes on a side that already has others |
| `empty-box` | Positions and direction written inside a box with nothing in it |
| `empty-container` | Dropping a box on a container with nothing inside, with the mouse and with the finger, and the same with **Move to…** |
| `follow-box` | A box that leaves the open level takes the screen along, highlighted, and undo and redo bring back the level, the zoom and the place |
| `focus-wait` | The half second before a box gets the focus, and what cancels it, with the clock of the test |
| `hand` | The button of the hand, opening a box with one click of the hand, without opening it when dragging, and the double click |
| `keyboard` | Going through the boxes and the levels with the keyboard, the focus, which always shows, and its return from the panel |
| `landscape` | The System Landscape: the frame of the Overview, the positions and drags across it, the drag with Ctrl that makes a system external, staff, and the copies |
| `levels` | Entering and leaving a level: the two stages, their speed and what ends them |
| `owner` | Taking boxes out of systems and putting them in, from the frame and from the Overview, with the order of the others kept |
| `paste-names` | Pasting beside a box of the same name |
| `context-menu` | The menu of the right button and of the menu key, and **Move to…** |
| `right-button` | Moving the screen with the right or the middle button, and when each menu opens |
| `selection` | Selecting several boxes, copying, pasting and deleting |
| `start-tool` | The tool that the editor opens with and goes back to, with the mouse and with the finger, and the keys `H` and `V` |
| `trail` | The trail of levels in the bar: its icon, and the menu of the levels beside the open one, which open fitted to the screen |
| `transitions` | Transition animations, in the Preferences: every way to another level, and the follow of a box, with the zoom and without it, reduced motion, and its independence from Animate arrows |
| `undo-shows` | Undo and redo take the screen to what they change, for each kind of change: the level, the zoom and the place, what shows already, an error in the text, only the code on the screen, fast undos and a narrow screen |
| `up-level` | The button that goes up one level: its place, focus, keyboard, what is being typed, and what it does not cover |

### `panels/`

The other parts of the interface: Menu, panel, lists and toolbar.

| File | What it checks |
| --- | --- |
| `description` | The description in the properties is as tall as its text, when typing and when opening, also with the scroll bars showing |
| `enter-and-esc` | Enter, Esc and Shift+Enter in every field of the properties |
| `linked` | The list of connected boxes, with `G`, and editing a connection from it |
| `menu` | The Menu and its submenus, with the mouse, with the keyboard and on a small or touch screen, and the manual in the language of the editor |
| `metadata` | Metadata in the text and compact panel, and nothing in the drawing |
| `metadata-several` | The metadata of several boxes at once: equal, different and missing values, conflicts, order and undo |
| `narrow-panel` | The panel on a phone: the drawing goes up with it, and comes back when it closes |
| `recent` | The list of drawings and the drawing of each tab |
| `search` | Finding a box and going to it |
| `tip` | The name of each button of the toolbar, with the mouse, the keyboard and touch |
| `fingers` | The messages, the gestures of the help and the legend, where the pointer is the finger |
| `toolbar` | The toolbar as a single stop of `Tab`, the arrow keys inside it, and `A` for More types |
| `types` | The marked result in More types, the same order of types in Properties, and what stays in the panel when the cloud of the toolbar changes |

### `interface/`

What is of the whole screen.

| File | What it checks |
| --- | --- |
| `interface-icons` | The icons of the screen are there from the first moment |
| `logo` | The logo of the bar, the icon of the tab and the room they take |
| `marks` | What does not depend only on color: the outlines, the code, the tool in use, the search and the legend |
| `messages` | The messages over the drawing, or over the code when it is alone: place, look, icon and time, the X, and what is under them |
| `open` | The page opens with no JavaScript error, at the first visit and at the next ones |
| `page` | Levels, styles, zoom, opening, downloading, saving, phone and the language of the screen |
| `opening` | The drawing is made once on opening, on a computer and on a phone, however the page opens |
| `screen` | Hand, screen modes, trail, legend, direction, dark theme and every shortcut in the list |
| `sizes` | The sizes of the buttons, icons, lists and groups of the screen |
| `storage` | The first visit starts with New unless a drawing is saved. What is saved in the browser: the same keys and values, with a full or blocked storage, a list that cannot be read, two tabs with one drawing, a text with an error, leaving right after an edit, and what version 50 saved |
| `theme` | One theme for the whole tool in the three styles, with the system light or dark, the contrast of every text, and the command line |
| `tour` | The tour of the first visit: when it opens by itself, its steps with the mouse, the keyboard and touch, the ones skipped, and that everything is as before when it ends |

### `clouds/`

The clouds.

| File | What it checks |
| --- | --- |
| `change-cloud` | The menu, the panel, Change all, the fit beside the panel and the undo of Change cloud |
| `clouds` | The types of each cloud in the toolbar, its selector, and the room on the screen |
| `new-cloud` | An invented cloud, added to a copy of the tool with its own file and its line, appears in every place it should |

### `notations/`

The styles, with their legends and options.

| File | What it checks |
| --- | --- |
| `box-titles` | The long titles of the boxes of Sketch, in lines of the normal size, and the technology under them, on the screen, in the images and in the copies |
| `classic-legend` | The five squares of the legend of C4 Classic, at the right in the images, and the six rows in draw.io, and the height of the code beside it |
| `classic` | The colors of C4 Classic, and the hexagon of a service |
| `curved` | Curved arrows in C4, by `colors.js` and by the Preferences |
| `level-legend` | The legend of an empty level |
| `new-style` | An invented style, added to a copy of the tool with its own file and its line, appears in every place it should |
| `sketch-legend-png` | The same icons, in the PNG |
| `sketch-legend` | The legend of Sketch, on screen and in the image: its icons, the role of the systems and the color of the asynchronous sample; and the frame and the systems in the copies |
| `style-names` | The names of the styles in both languages, and only their icons when the bar has no room |

### `layout/`

Where the texts of the arrows go.

| File | What it checks |
| --- | --- |
| `arrow-text` | The space behind the text of an arrow, where its line never shows |
| `frame-texts` | The text of an arrow that would fall on the border of the frame |
| `gathered-texts` | The texts of parallel and joined arrows, on screen and in copies |
| `long-titles` | A long title of the drawing or name of the frame, in lines, on the screen, in the images and in the copies |

### `exports/`

The image and the copies to other tools.

| File | What it checks |
| --- | --- |
| `code-only-exports` | With only the code on the screen, the image and the copies are the same as with the drawing beside it |
| `drawio` | The copy to draw.io: boxes, arrows and colors. Pasting there is still checked by hand |
| `drawio-library` | The copy of C4 Classic to draw.io against its C4 library, `c4.drawio`: styles, sizes and labels, the shape of each type, and no text outside its shape or arrow over a box |
| `excalidraw` | The copied content. Pasting in the site is still checked by hand |
| `export-timing` | Images, copies, clicks and drags right after typing |
| `legend-copy` | The legend in the copies to Excalidraw and draw.io |
| `new-export` | Two invented exports, added to a copy of the tool with their files and their lines, appear in every place they should |
| `png` | The image of the open level, made by the browser |
| `file-names` | The names of the model and of the image, from the title |

### `locales/`

The languages of the screen.

| File | What it checks |
| --- | --- |
| `language` | The editor in English and in Portuguese, the choice in the Preferences, and no text left in English |
| `new-language` | An invented language, added to a copy of the tool with its own file and its line, appears in every place it should |

### `examples/`

The examples of the Menu.

| File | What it checks |
| --- | --- |
| `new-example` | An invented example, added to a copy of the tool with its own file and its line, appears in every place it should |
| `always-on-agent` | The example in the Menu, and its levels whole on the screen |
| `internet-banking` | The example in the Menu, its levels and long titles whole on the screen, and its images by the command line |

### `tool/`

The reference images, the command line, the pipeline and the tests themselves.

| File | What it checks |
| --- | --- |
| `images` | The models in every style and direction, the reference images and the command line |
| `json` | The output of the command line in JSON |
| `pipeline` | The pipeline of the repository points to files that exist, runs every part of the tests, and the images and the site wait for them. The site is built with every file of the editor, and checked before it is sent |
| `smoke` | The check of the published site: what it accepts and refuses, its attempts, the evidence of a failure, and that the pipeline runs it |
| `temp-folders` | The temporary folders of the tests are deleted, even when a test fails, with a warning when one cannot be |

The tests use the screen, the text of the model and the generated images, and not the internal functions of the tool.

## When the drawing changes on purpose

The reference image test will fail. Run `npm run reference` and review the difference of the SVGs in the commit. The reference images do not include the font of Sketch.

## The animation of the README

`npm run gif` records it again, in `docs/demo.gif`: a script in `gif.js` uses the editor as a person does and draws the mouse pointer, which Playwright does not show. Run it after the screen changes, and watch the result before committing it. It is not a test: `npm test` and the pipeline do not run it. To record somewhere else: `npm run gif -- ../other.gif`.

## Limits

`limits.json` says how many defects are accepted today in random models, such as arrows that cross. The numbers can only go down: if a change improves them, lower the limit in the same commit.

## A new test

- A new model in `models/` is already part of every image test.
- For a screen script, put it in the file of its subject, or in a new one in the folder of that part. The name says the subject. See the other tests and the ready-made actions in `helpers.js`. The tour of the first visit counts as seen in every test. To open the page with it, use `test.use({ tourSeen: false })`; in a context made by the test itself, `skipTour` marks it as seen.

## Pipelines

The pipeline of this repository is in `.github/workflows/`, in five files. `continuous-integration.yml` runs the tests. When they pass in the main branch, two others start by themselves: `diagrams-generation.yml` draws the two images of the README again, and `deploy-static-site.yml` builds the site and publishes it in GitHub Pages, if Pages is on. After that, it calls `smoke-test.yml`, which opens the published site. Apart from them, `windows-suite.yml` runs every test on Windows at 23:47 in Brasília, when there is a new version, or by hand. In `ci/` there is a ready-made file for GitHub and another for GitLab, only with the tests, to use in another repository. They expect the folders to be called `arc23` and `arc23-tests`, with `examples` beside them. None of them has run in a real repository.

### The site

The published editor is one file, with the CSS and the JavaScript inside. The folder `site/`, next to this one, builds it from the tested commit: `build.js` follows the order of `editor.html`, so a new file there enters by itself, and `check.js` opens the result in Chromium, with the Playwright of this folder. It checks that there is no error, that the boxes of the first drawing and the version show, that the browser asks for no other file, that the Menu opens the Language manual, and that the manuals and the license of the font are there. If anything fails, nothing is published, and the site stays as it was.

To build and check it on your machine, before a push, with `npm ci` and `npm run setup` already run in this folder:

```
cd ../site
npm ci --ignore-scripts
npm run build     # builds and checks
```

The result is in `site/dist/`, which Git ignores. To use the editor from the folder, none of this is needed.

After each publication, the job **check the published site**, which is in `smoke-test.yml`, opens the public address, with `smoke.js`. It marks the tour of the first visit as seen. It checks that the page loads with no error, that the Menu has the new version, and that every box of the first drawing is visible, with at least one title and one arrow, in both themes and with each cloud of the toolbar. GitHub Pages can go on serving the old version for some minutes, so it tries again for up to 5 minutes. If a newer version is already there, it says so and passes, because that publication has its own check. A publication with the same version number as the one before cannot be told from it, so the check may be looking at the old page. It does not take the site back: a failure is a warning for whoever published.

The result is in GitHub, in Actions > Deploy Static Site, in the summary of the run. A failure also has the address, the expected version, the one found and the number of attempts, and the file `smoke-result`, with the screenshot, the page and the errors. A page that hangs leaves only the errors, `failures.txt`, and the page as it was served, `served.html`.

To run it by hand in GitHub: Actions > Smoke Test > Run workflow, with the address and the commit that was published. The result is in the summary of that run.

To run it on your machine, with the same preparation of `tests/` as above. It expects the version of your folder, so be in the commit that was published:

```
cd ../site
npm run smoke                                          # the public site
npm run smoke -- http://127.0.0.1:8080/arc23/ 0        # another address, and for how many seconds to try again
npm run smoke -- http://127.0.0.1:8080/arc23/ 0 ../out # and another folder for the evidence
```

The evidence of a failure is in `site/smoke-result/`, which Git ignores, or in the folder of the third argument. There, each run deletes only the evidence of the one before, and leaves any other file.
