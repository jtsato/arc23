# Roadmap

Only what is still to be done. What already exists is in [SPEC.md](SPEC.md).

## Experiments under evaluation

- [ ] **Arrows from the middle of each side.** Turned on with `centerArrows` in `colors.js`. Decide, after some use, if it becomes the only way or leaves

## Backlog

- [ ] **Copy to draw.io in the format of their C4 library.** Native boxes, with name, type, technology and description in separate fields. What has no pair goes as the closest shape
- [ ] **Animated demo in the README.** A short GIF, recorded with Playwright, that shows the editor in use: adding components, writing the texts, connecting, aligning and opening a level. It waits until the look is more stable. The script stays in the tests, and does not go into the pipeline
- [ ] **Smaller layout file.** Split `src/layout.js`, which decides where the boxes, arrows and texts go, into smaller parts. Nothing changes in the drawings

### Language and integration

These are large changes.

- [ ] **Manual of the language.** A `LANGUAGE.md` with each word, each kind with an example, and the error messages with what to do. The lists come from the code, so that they do not get out of date
- [ ] **Autocomplete in the code panel.** `Ctrl+Space` shows the kinds and the words, and `Tab` completes templates: `sys`, for example, becomes a whole system to fill in. It uses the same source as the manual
- [ ] **Free properties and output in JSON.** Each box can have free keys, with one text or a list of texts. They stay in the `.arc` and do not show in the drawing or in the images. The Properties panel adds, edits and deletes them. The command line gets an output in JSON, with boxes, connections and properties, for pipelines and AIs
  - The syntax is a `props` block inside the box. The texts go in quotes, as in the rest of the language, and a list is more than one text separated by commas:

    ```
    api = cloudrun "Payments API" {
      props {
        squad: "Pagamentos"
        cost: "R$ 1.000.000"
        tags: "pci", "critical"
      }
    }
    ```

  - `props` followed by `{` is the block. A box can still be called `props`, because it always has `=`
  - A box with only `props` is still empty: it does not get "Open: N parts"

- [ ] **Text of gathered connections.** In rare crowded vertical drawings, the arrow head of a gathered arrow is partly covered, or its text leans on a neighbor arrow to leave the head free. In the copy to Excalidraw, part of the head may be hidden
- [ ] **Text off the frame in the copies.** In the copies, a text moved off the border of the frame may still cross it, lie over a box, a text or an arrow head, or sit loose beside its arrow. In draw.io it stays on the border when the straight parts of the arrow have no clean spot. The drawing on screen and in the images is not affected

## Outside the code

What depends on testing somewhere else.

- [ ] **Run the ready-made pipelines** of `ci/` in a real repository, on GitHub and on GitLab. The pipeline of this repository already runs on GitHub
