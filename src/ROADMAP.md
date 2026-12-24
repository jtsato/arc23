# Roadmap

Only what is still to be done. What already exists is in [SPEC.md](SPEC.md).

## Experiments under evaluation

- [ ] **Arrows from the middle of each side.** Turned on with `centerArrows` in `colors.js`. Decide, after some use, if it becomes the only way or leaves
- [ ] **Copy to draw.io.** Turned on with `drawio` in `colors.js`. The drawing was checked in the draw.io viewer. Still to be checked by hand: pasting it in the draw.io editor

## Backlog

- [ ] **Animated demo in the README.** A short GIF, recorded with Playwright, that shows the editor in use: adding components, writing the texts, connecting, aligning and opening a level. It waits until the look is more stable. The script stays in the tests, and does not go into the pipeline
- [ ] **Publishing the Google copy from the pipeline.** With `clasp`, the command line tool of Google, only in the pipeline. It comes after publishing once by hand. To get the credential: turn on the Google Apps Script API in the settings of script.google.com, run `clasp login` on your computer, and save the contents of `.clasprc.json` as a secret on GitHub
- [ ] **Large diagrams.** Measured in version 32, with the numbers in the known limits of the [SPEC](SPEC.md). Improve, in this order: dropping a box, which redraws the level many times, and then the layout itself, which slows down opening and typing above 60 boxes
- [ ] **Interface in more than one language.** English as the default and Portuguese as the second option, following the browser, with a choice in the Menu. The language of the model stays in English only. Whether the legend and the labels of the images also change is still to be decided
- [ ] **Smaller layout file.** Split `src/layout.js`, which decides where the boxes, arrows and texts go, into smaller parts. Nothing changes in the drawings

### Accessibility

- [ ] **Not relying only on color.** Check every place where the color says something, and add an icon, a pattern or a word where it is missing

## Outside the code

What depends on testing somewhere else.

- [ ] **Check the `gas/` folder inside Google.** Saving in the browser, copying, downloading, opening a file and going back a level
- [ ] **Run the ready-made pipelines** of `ci/` in a real repository, on GitHub and on GitLab. The pipeline of this repository already runs on GitHub
