# Architecture decisions

One decision per item: the context, what was decided and what it brings. When a decision changes, write another one and mark the old one as replaced.

## 1. The text is the source of the diagram

**Context:** visual tools are easy to use but hard to review in Git. Text tools are the opposite.
**Decision:** the model is a text file. Everything done in the diagram is written in it.
**Consequence:** the same file gives the editor, the images and the copy to Excalidraw. What does not fit in the text does not exist in the diagram.

## 2. No dependencies

**Context:** similar tools bring many libraries, and their security flaws become work for whoever uses them.
**Decision:** the tool uses only the browser and Node, installing nothing.
**Consequence:** the layout and the drawing are our own code, which has to be maintained and tested here.

## 3. A single drawing code

**Context:** if the editor and the pipeline drew each in its own way, the published image could be different from the one the person saw.
**Decision:** the editor and the command line use the same core, in `src/`.
**Consequence:** every change in the drawing also changes the images already generated.

## 4. Position by relation, not by coordinates

**Context:** the automatic layout does not always please, and coordinates in the text are unreadable and break when the diagram grows.
**Decision:** the position is written as a relation, for example `db below api`. Dragging writes this relation.
**Consequence:** the box goes to the nearest spot, and not to the exact point where it was dropped.

## 5. The C4 label depends on where the box is

**Context:** the same kind can be a container in one place and a component in another. A fixed label per kind gave wrong results.
**Decision:** at the top it is a system, inside a system it is a container, and inside a container it is a component.
**Consequence:** moving the box changes the label by itself.

## 6. In C4, the color says the owner. In Sketch, it says the role

**Context:** the two styles answer different questions: whose it is, and what it is for.
**Decision:** in C4, people, the detailed system and each outer system have their own color. In Sketch, the color follows the role, such as data or messages.
**Consequence:** inside a system, in C4, every box has the same color.

## 7. The colors are in a file of the team

**Context:** choosing colors in the page would make each diagram come out in its own way.
**Decision:** the colors are in `colors.js` and cannot be changed in the editor.
**Consequence:** changing a color applies to every diagram, after generating the images again.

## 8. Everything in English, except the content

**Extended by 26.**

**Context:** the language started in Portuguese, and mixed languages with the technical names.
**Decision:** language, interface, messages, labels and legends are in English. Titles and sentences stay in the language of whoever writes them.
**Consequence:** the old Portuguese keywords are still accepted.

## 9. Changing owner does not change the kind

**Context:** when a box left a system, it could become external automatically.
**Decision:** the kind stays. A database that leaves the system is still a database.
**Consequence:** taking the box out and back loses nothing. Whoever wants to mark it as external changes the kind in the panel.

## 10. Changing owner only by dragging

**Context:** the panel had a field to choose the owner, which confused more than it helped.
**Decision:** the field is gone. At the edge of the frame, the box changes position. Well outside it, it leaves the system.
**Consequence:** to go straight to a distant level, the line has to be moved in the text.

## 11. The pending box shows only in the editor

**Replaced by 19.**

**Context:** a box linked to the whole system disappeared when the system was opened, and it could only be linked to a component in the text.
**Decision:** it shows faded, waiting to be linked. It is not in the images, because it is a reminder for whoever edits.
**Consequence:** the editor shows something that the published image does not have.

## 12. Simple arrows in Excalidraw

**Context:** arrows copied with many points got deformed when someone moved a box.
**Decision:** the copy uses the connectors of Excalidraw itself, attached to the boxes.
**Consequence:** the curve is not identical to the one in the editor, but the arrow follows the box.

## 13. GCP first, with no cloud frame

*AWS and Azure came in later: see decision 33. The rule of no frame and no cloud mark stands.*

**Context:** the cloud frame had to go around boxes that do not run in it, such as a self-hosted authentication service.
**Decision:** the GCP kinds stay, with no frame or cloud mark. AWS and Azure are left out for now.
**Consequence:** where the box runs shows in the technology text, as in "Keycloak, Cloud Run".

## 14. The images are generated and committed by the pipeline

**Context:** images made by hand get old.
**Decision:** the pipeline generates the SVGs and commits them to the repository. There are ready-made files for GitHub and GitLab, which always stay in the project.
**Consequence:** the commit needs a permission or a token. Whoever cannot give it uses `--check`.

## 15. Decoupled browser tests

**Context:** testing the real editor needs a tool such as Playwright, which would break decision 2.
**Decision:** these tests are in their own folder, `tests`, outside the tool, with the dependencies only there. The tool does not know the tests.
**Consequence:** whoever uses the diagrams still installs nothing. The tests use the screen and the text, and not internal functions.

## 16. Opening files only from the computer

**Context:** reading the model straight from GitHub or GitLab would need a token and code for each service.
**Decision:** the editor opens an `.arc` file from the local folder.
**Consequence:** whoever edits clones the repository and commits in their own way.

## 17. The name Arc23 and the `.arc` extension

**Context:** the provisional name was `niveis`. C2 was considered, but it is the nickname of the container diagram in C4 and a security term for controlling hacked machines.
**Decision:** Arc23, which matches the `.arc` extension.
**Consequence:** the name is similar to arc42, a template for architecture documentation, and may suggest a link that does not exist.

## 18. The copy for Apps Script is generated

Replaced by decision 34.

**Context:** Apps Script needs the page in a single file and treats `//` inside some texts as a comment, which breaks the code.
**Decision:** a command builds the copy from the editor and replaces what Google would break. Nobody edits the copy.
**Consequence:** after changing the editor or the colors, the command has to be run. A test warns when the copy is left behind.

## 19. Linking to the whole system is a valid choice

**Context:** decision 11 treated this connection as a reminder, and the editor asked for details. Often the person only wants to say that one system uses the other.
**Decision:** the outer box shows as usual, with the arrow at the border of the frame, in the editor and in the images. Nothing asks for details.
**Consequence:** the image shows the same as the editor again. Images of levels with this case change the first time they are generated.

## 20. The editor opens with the hand

**Context:** with the selection always on, it was easy to move a box by accident while navigating, and the panel opened at every click.
**Decision:** the default only navigates. Selecting and moving need **Select** on.
**Consequence:** editing costs one more click or key. Whoever does not know it may find it strange that a click does not select, and we chose not to show a message. Since version 36, a click with the hand opens a box with something inside, which is also navigating.

## 21. Experiments come in isolated and off

**Context:** some ideas can only be judged by using them, and removing one that did not please cannot cost a refactoring.
**Decision:** an experiment comes off, and a line in `colors.js` turns it on. The code is in a marked block, with as few calls as possible. Its tests and reference images are in their own files.
**Consequence:** to remove it, delete the block, the calls and its tests. After some use, it becomes part of the product or goes away.

## 22. Copying boxes takes text of the model

**Context:** copying could use its own format, which only the editor understands.
**Decision:** what goes to the clipboard is a valid model, as text.
**Consequence:** it can be pasted in another diagram, in the code or in a message. The position of the copied boxes does not go along.

## 23. The theme is separate from the style and only changes colors

**Context:** Sketch was always dark, which does not suit light documents or printing. Creating another style would duplicate the drawing.
**Decision:** the theme is a separate table of colors. The model does not say the theme: whoever generates the image or opens the editor chooses it.
**Consequence:** the same model gives light and dark images with the boxes in the same place. The team colors adjust their tone by themselves. Dark C4 is an experiment, because it is uncommon.

## 24. The editor keeps a list of drawings

**Context:** a single text was saved. Starting another drawing, or using two tabs, deleted the previous one.
**Decision:** the browser keeps the last ten, and each tab remembers its own. A new tab opens the last one used.
**Consequence:** opening a file no longer replaces anything. The list does not go to another browser or another person: the safe copy is still the file.

## 25. C4 Classic and dark C4 are part of the product

**Context:** both came in as experiments, by decision 21, and pleased in use.
**Decision:** they are on for everyone, and Classic also has the two themes.
**Consequence:** the `experiments` block leaves `colors.js`. An old file that still has it is still valid.

## 26. Code, tests and documentation in English

**Context:** the interface was in English, and everything around it was in Portuguese. That kept out whoever does not read Portuguese.
**Decision:** file names, code, comments, tests, documentation, examples and pipelines are in English. Only the old keywords of the language stay in Portuguese, so that old models still open.
**Consequence:** the names used in the pipelines changed, and whoever already has one has to adjust it once.

## 27. Many small files, with no build step

**Context:** the drawing was in one file and the editor in another, with hundreds of lines each. The usual modules of JavaScript do not load when the page is opened from the folder, without a server.
**Decision:** each part is a plain script that takes from the global `Arc23` what it uses and puts there what it offers. The page lists the files in order. The Google copy, while it existed (decision 18), was a single file, put together by a command.
**Consequence:** the editor still opens with a double-click. In exchange, the loading order is maintained by hand, and a test checks it.

## 28. PNG only in the editor

**Context:** many documents do not take SVG, and Node alone does not turn one into a PNG. Doing it on the command line would take a dependency.
**Decision:** the browser makes the PNG, in the editor. The command line stays with SVG only.
**Consequence:** decision 2 stays whole. A pipeline that needs PNG has to convert the SVG with another tool.

## 29. The colors are chosen for color blindness

**Context:** some pairs, such as red and green, looked almost the same to color-blind people, and in C4 the color says who owns the box.
**Decision:** the nine tones were picked together, as close as possible to the old ones, with a minimum difference in the three kinds of color blindness and enough contrast for text. A test keeps both.
**Consequence:** changing one tone alone may bring it close to another, and the test fails. When people got the cyan, the gray of Support had to change, because some people could not tell them apart.

## 30. Convention before flexibility

**Context:** each new option lets two people draw the same system in different ways, and gives everyone one more thing to decide.
**Decision:** the person says what exists and how it connects, and the tool decides the place, the color and the role. Before creating an option, see if a better default solves it. The rule of the roles: if the client's request passes through the box, it is Entry. If the box only helps the others, it is Support.
**Consequence:** every drawing comes out coherent. There will be no field to choose the role of each box. There will be no views declared in the code either: the levels come from the model by themselves, so no drawing gets out of date because someone forgot to include a box.

## 31. Each copy speaks the language of the target tool

**Context:** the copies go to tools with their own colors, shapes and arrows. Bringing those into the styles of Arc23, to make a copy look right, would change every drawing because of another tool.
**Decision:** the translation of colors, shapes and arrows stays in the file of that export, as in an *anti-corruption layer*. The model and the styles of Arc23 do not change because of another tool. This applies to draw.io, Excalidraw and the next ones.
**Consequence:** a copy can look different from the editor, such as C4 Classic in draw.io, which has the colors of their C4 library. When the other tool changes, only the file of its export changes.

## 32. Straight or curved arrows in C4 is a choice of the team

**Context:** some teams prefer curved arrows in C4, and there is no better default for everybody.
**Decision:** `c4Arrows`, in `colors.js`, applies to every drawing, and is what the pipeline follows. Each person can change it in the Preferences, only for their browser. There is no choice for each arrow, and nothing goes into the `.arc`.
**Consequence:** the drawings of a team stay alike, and the same model can look different in two teams.

## 33. The cloud is in the name of the kind, not in a word of the language

**Context:** AWS and Azure had to live beside GCP, and teams want to take a model from one cloud to another.
**Decision:** every kind belongs to a cloud by its name, such as `cloudrun` or `sqs`. There is no word, frame or mark for the cloud. It replaces decision 13 in the part that left AWS and Azure out. Changing clouds rewrites the kinds in the text, through a neutral concept, with a table that the team can change.
**Consequence:** there are no two ways to say the same kind, no model of before changes, and clouds mix in one drawing with no extra rule. A change back may give another kind where the pair is only approximate.

## 34. There is no copy for Apps Script

**Context:** the copy of decision 18 had to be generated and checked at every change, and was never tested inside Google.
**Decision:** the copy and the command that built it leave the project. Git keeps them.
**Consequence:** one thing less to keep. To publish at a Google link again, take them from version 41.

## 35. Free properties are texts and lists, with free keys

**Context:** teams want to keep information of their own in a box, such as owner or cost, for other systems to read.
**Decision:** a `props` block inside the box, with any key that follows the rule of names. A value is a text or a list of texts, and there is no other type. The drawing, the images and the copies ignore them. The command line gives them in JSON.
**Consequence:** there is no rule of number, date or unit to learn or to check: whoever reads them decides what they mean. Free keys do not break the rule of convention over configuration, because they change nothing in the drawing.

## Discarded ideas

- **Moving several boxes together.** The automatic layout already keeps them in order, and the position is a relation between boxes.
- **A miniature of the diagram.** Each level is small, and it would help little.

- **Groups with a frame written in the model**, as in the C4 system landscape.
- **A navigable page with every level**, generated by the pipeline.
- **A separate field for where the box runs.** The technology field is enough.
- **A code-only mode in the editor.** Hardly anyone would work without seeing the diagram.
