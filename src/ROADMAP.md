# Roadmap

Only what is still to be done. What already exists is in [SPEC.md](SPEC.md).

## Experiments under evaluation

- [ ] **Arrows from the middle of each side.** Turned on with `centerArrows` in `colors.js`. Decide, after some use, if it becomes the only way or leaves

## Version 40

- [ ] **Toolbar by cloud.** A selector with Generic and GCP
- [ ] **Undo and redo in a group of their own**, below the toolbar

## Backlog

- [ ] **Legend in the copies for Excalidraw and draw.io.** Today they take the colors with nothing to explain them. The legend would go as normal shapes, below the drawing, in both
- [ ] **Copy to draw.io in the format of their C4 library.** Native boxes, with name, type, technology and description in separate fields. What has no pair goes as the closest shape
- [ ] **A group of their own for people in Sketch ("People").** Today they are in Entry, with the same color as the applications and the gateway. The color is still to be decided
- [ ] **Authentication in Support.** The kinds `auth` and `identity` leave Entry. `armor` stays in Entry, because the traffic passes through it
- [ ] **Animated demo in the README.** A short GIF, recorded with Playwright, that shows the editor in use: adding components, writing the texts, connecting, aligning and opening a level. It waits until the look is more stable. The script stays in the tests, and does not go into the pipeline
- [ ] **Publishing the Google copy from the pipeline.** With `clasp`, the command line tool of Google, only in the pipeline. It comes after publishing once by hand. To get the credential: turn on the Google Apps Script API in the settings of script.google.com, run `clasp login` on your computer, and save the contents of `.clasprc.json` as a secret on GitHub
- [ ] **Smaller layout file.** Split `src/layout.js`, which decides where the boxes, arrows and texts go, into smaller parts. Nothing changes in the drawings

### Drawing

These change the generated images.

- [ ] **A band for the title of the frame.** A space of its own at the top, only for the title, which stays centered in Sketch. The boxes always start below it
- [ ] **Curved arrows in C4.** An option in `colors.js`, such as `c4Arrows: 'curved'`, for the team to choose between straight and a smooth curve, without the shaky line of Sketch. It is for every drawing, never arrow by arrow, and does not go into the `.arc`. Straight stays the default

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
- [ ] **Changing clouds.** Kinds of AWS and Azure, beside those of GCP, and an action in the editor that changes the whole model to one cloud, such as "Change to AWS"
  - **No new word in the language.** Each kind already belongs to a cloud by its name: `api = cloudrun "API"` is GCP and `queue = sqs "Orders"` is AWS. No model of today changes, and different clouds live in the same drawing with no extra rule
  - No name of a kind can repeat between clouds, and a test checks it. The names of today do not change: where the one of GCP is generic, such as `functions`, the one of the other cloud gets its own, such as `azurefunctions`
  - The change rewrites the kinds in the text, and `Ctrl+Z` undoes everything at once. Titles, connections and positions do not change. The generic kinds stay as they are
  - Each kind points to a neutral concept, and the change goes through it, so that going and coming back work
  - With no direct pair, it uses the closest one. With nothing similar, it uses the generic kind and keeps the old product in the technology
  - After the change, it shows the list of what was approximated or became generic. This mark is only in the list, not in the model
  - The table is in a file of its own. The team can change a line of it in the repository, never box by box
  - When it is done, it replaces decision 13 of [ADRs.md](ADRs.md) ("GCP first, with no cloud frame"). Until then, that decision is still valid

## Outside the code

What depends on testing somewhere else.

- [ ] **Check the `gas/` folder inside Google.** Saving in the browser, copying, downloading, opening a file and going back a level
- [ ] **Run the ready-made pipelines** of `ci/` in a real repository, on GitHub and on GitLab. The pipeline of this repository already runs on GitHub
