# Roadmap

Only what is still to be done. What already exists is in [SPEC.md](SPEC.md).

## Experiments under evaluation

- [ ] **Arrows from the middle of each side.** Turned on with `centerArrows` in `colors.js`. Decide, after some use, if it becomes the only way or leaves

## Backlog

- [ ] **Copy to draw.io in the format of their C4 library.** Native boxes, with name, type, technology and description in separate fields. What has no pair goes as the closest shape
- [ ] **Animated demo in the README.** A short GIF, recorded with Playwright, that shows the editor in use: adding components, writing the texts, connecting, aligning and opening a level. It waits until the look is more stable. The script stays in the tests, and does not go into the pipeline
- [ ] **Smaller layout file.** Split `src/layout.js`, which decides where the boxes, arrows and texts go, into smaller parts. Nothing changes in the drawings
- [ ] **Text of gathered connections.** In rare crowded vertical drawings, the arrow head of a gathered arrow is partly covered, or its text leans on a neighbor arrow to leave the head free. In the copy to Excalidraw, part of the head may be hidden
- [ ] **Text off the frame in the copies.** In the copies, a text moved off the border of the frame may still cross it, lie over a box, a text or an arrow head, or sit loose beside its arrow. In draw.io it stays on the border when the straight parts of the arrow have no clean spot. The drawing on screen and in the images is not affected
- [ ] **Official C4 example.** The banking example of c4model.com as an example of Arc23, with the same titles, descriptions, technologies and arrow texts, in its three levels, to compare the two drawings. Positions are adjusted by hand in the editor. It carries a credit to the site, whose license (CC BY 4.0) asks for it. Colors and legend are ours
- [ ] **System Landscape.** With one system of yours, the Overview is still the System Context. With two or more, its title becomes System Landscape, and a frame appears by itself around what belongs to the company, named after the title of the diagram. A new kind, `staff`, is a person who works inside, whatever the contract, and stays inside the frame; `person` and `external` stay outside. No views to write and no new level. The images of the pipeline show only the landscape, without the context of each system
- [ ] **Sequence diagrams.** An optional `flow` block, with a name and ordered steps, inside the level it belongs to. A level can have many
  - A step has a source, a target and an optional text, and uses a connection that already exists, between any boxes shown at that level. Without a text, it takes the one of the connection. A step written backwards is the answer
  - Only three groups: `alt`, `opt` and `loop`
  - On screen, a selector lists the flows of the level. Each one shows as a sequence or as the diagram with numbered arrows, step by step with the keyboard
  - A step whose connection is gone is a warning with the line, not an error: the diagram keeps working
  - The pipeline makes one image for each flow. The copies to Excalidraw and draw.io take only the diagram with numbered arrows

## Outside the code

What depends on testing somewhere else.

- [ ] **Run the ready-made pipelines** of `ci/` in a real repository, on GitHub and on GitLab. The pipeline of this repository already runs on GitHub
