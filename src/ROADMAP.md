# Roadmap

Only what is still to be done. What already exists is in [SPEC.md](SPEC.md).

## Backlog

- [ ] **Text of gathered connections.** In very crowded drawings with no free spot, the text of a gathered arrow may still lean on another arrow or on a head. In the copies, a few texts larger than their room may still cross the frame or a box
- [ ] **Editor opened from the folder on Linux.** Chromium may hand an empty storage to a page that is loaded again: the tab forgets which drawing it had, and shows the last one used. Very rarely, the list of drawings also looks empty until the next load. It does not happen on the site
- [ ] **Two fingers in the middle of something.** With **Connect**, two fingers on a box do not zoom. While a box is being dragged, a pinch leaves the message of the drop on the screen, and a second finger that only taps drops the box there
- [ ] **Changing level beside the panel of the cloud.** With the list of boxes to check open, changing level or resizing the window fits the drawing to the whole screen, partly under the list
- [ ] **Titles longer than the drawing.** In a narrow drawing, the title under it and the name of the frame are cut at the edge of the image, with no sign that something is missing. The preferred solution is to break them into lines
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
