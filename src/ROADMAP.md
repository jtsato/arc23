# Roadmap

Only what is still to be done. What already exists is in [SPEC.md](SPEC.md).

## Experiments under evaluation

- [ ] **Arrows from the middle of each side.** Turned on with `centerArrows` in `colors.js`. Decide, after some use, if it becomes the only way or leaves
- [ ] **Copy to draw.io.** Turned on with `drawio` in `colors.js`. The drawing was checked in the draw.io viewer. Still to be checked by hand: pasting it in the draw.io editor

## Backlog

- [ ] **Legend in the copy for Excalidraw.** Today the copy takes the colors with nothing to explain them. The legend would go as normal shapes, below the drawing
- [ ] **A group of their own for people in Sketch ("People").** Today they are in Entry, with the same color as the applications and the gateway. The color is still to be decided
- [ ] **Authentication in Support.** The kinds `auth` and `identity` leave Entry. `armor` stays in Entry, because the traffic passes through it
- [ ] **Animated demo in the README.** A short GIF, recorded with Playwright, that shows the editor in use: adding components, writing the texts, connecting, aligning and opening a level. It waits until the look is more stable. The script stays in the tests, and does not go into the pipeline
- [ ] **Publishing the Google copy from the pipeline.** With `clasp`, the command line tool of Google, only in the pipeline. It comes after publishing once by hand. To get the credential: turn on the Google Apps Script API in the settings of script.google.com, run `clasp login` on your computer, and save the contents of `.clasprc.json` as a secret on GitHub
- [ ] **Smaller layout file.** Split `src/layout.js`, which decides where the boxes, arrows and texts go, into smaller parts. Nothing changes in the drawings

## Outside the code

What depends on testing somewhere else.

- [ ] **Check the `gas/` folder inside Google.** Saving in the browser, copying, downloading, opening a file and going back a level
- [ ] **Run the ready-made pipelines** of `ci/` in a real repository, on GitHub and on GitLab. The pipeline of this repository already runs on GitHub
