# Roadmap

Only what is still to be done. What already exists is in [SPEC.md](SPEC.md).

## Backlog

- [ ] **Drop on a closed empty container.** Let it take its first component without having to open the container first. Preserve the connections, identifiers and metadata when moving the box

- [ ] **Editor opened from the folder on Linux.** Chromium may hand an empty storage to a page that is loaded again: the tab forgets which drawing it had, and shows the last one used. In rare cases the whole list looks empty until the next load and the editor shows **New**. It reads the list again before writing to it. It does not happen on the site
- [ ] **Two fingers in the middle of something.** With **Connect**, two fingers on a box do not zoom. While a box is being dragged, a pinch leaves the message of the drop on the screen, and a second finger that only taps drops the box there
- [ ] **Titles longer than the drawing.** In a narrow drawing in Sketch or in C4, the title under it and the name of the frame are cut at the edge of the image, with no sign that something is missing. C4 Classic makes the image wider. The preferred solution is to break them into lines
- [ ] **Long titles in Sketch.** The title of a box stays on one line and shrinks to fit, down to less than 8 px, smaller than its own description, as "Amazon Web Services Simple Email Service" in the Internet Banking example. C4 and C4 Classic use up to three lines
- [ ] **Position left out without a word.** In a System Landscape, when two boxes inside are placed by the same outer one and there is also a position between the two, one of them cannot be drawn. The next change of a position there takes its line out of the text, with no message. One `Ctrl+Z` brings it back
- [ ] **Sequence diagrams.** An optional `flow` block, with a name and ordered steps, inside the level it belongs to. A level can have many
  - A step has a source, a target and an optional text, and uses a connection that already exists, between any boxes shown at that level. Without a text, it takes the one of the connection. A step written backwards is the answer
  - Only three groups: `alt`, `opt` and `loop`
  - On screen, a selector lists the flows of the level. Each one shows as a sequence or as the diagram with numbered arrows, step by step with the keyboard
  - A step whose connection is gone is a warning with the line, not an error: the diagram keeps working
  - The pipeline makes one image for each flow. The copies to Excalidraw and draw.io take only the diagram with numbered arrows

## Outside the code

What depends on testing somewhere else.

- [ ] **Run the ready-made pipelines** of `ci/` in a real repository, on GitHub and on GitLab. The checks of this repository, including the published site, cover only its own workflows
