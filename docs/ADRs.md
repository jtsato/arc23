# Architecture decisions

One decision per item: the context, what was decided and what it brings. When a decision changes, it is rewritten, and Git keeps the previous one.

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
**Decision:** the editor and the command line use the same core, in `app/src/`.
**Consequence:** every change in the drawing also changes the images already generated.

## 4. Position by relation, not by coordinates

**Context:** the automatic layout does not always please, and coordinates in the text are unreadable and break when the diagram grows.
**Decision:** the position is written as a relation, for example `db below api`. Dragging writes this relation.
**Consequence:** the box goes to the nearest spot, and not to the exact point where it was dropped.

## 5. The C4 label depends on where the box is

**Context:** the same kind can be a container in one place and a component in another. A fixed label per kind gives wrong results.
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

## 8. Everything in English, except the content and the interface in Portuguese

**Context:** mixed languages clash with the technical names, and whatever is only in Portuguese keeps out whoever does not read it.
**Decision:** the language of the model, file names, code, comments, tests, documentation, examples, pipelines, labels and legends are in English. The interface is in English and in Portuguese. In the drawing, what invites to a click is interface, as "Open: 3 parts" in a box with something inside; what is notation, as the terms of C4 and the legends of the images, is in English. Titles and sentences stay in the language of whoever writes them.
**Consequence:** a model is written with English words, whatever the language of the screen. Every text of the screen has to be kept in two languages. The images, the copies and the command line have no invitation to click, so they are the same in both. A style receives the text of the invitation ready, as it does not know the languages (ADR 33).

## 9. Changing owner does not change the kind, unless asked

**Context:** a box that leaves a system could be taken as external.
**Decision:** the kind stays. A database that leaves the system is still a database. The exception is asked for with a key: a system dragged out of the frame of the company with `Ctrl` becomes external, since there the kind is what says who is outside.
**Consequence:** taking the box out and back loses nothing. Whoever wants to mark it as external changes the kind in the panel.

## 10. Changing owner by dragging or by the menu of the box

**Context:** a field in the panel to choose the owner confuses more than it helps. Dragging only reaches what is on the screen.
**Decision:** there is no such field. At the edge of the frame, dragging changes the position of the box. Well outside it, the box leaves the system. In the middle of a system or container, also with nothing inside, the box enters it. For a system or container out of the screen, **Move to…**, in the menu of the right button, lists every one that can take the box. Both use the same rules and make the same change.
**Consequence:** a box goes straight to a distant level without touching the text. The list has only systems and containers: a box still leaves to the Overview by dragging.

## 11. Simple arrows in Excalidraw

**Context:** arrows copied with many points get deformed when someone moves a box.
**Decision:** the copy uses the connectors of Excalidraw itself, attached to the boxes.
**Consequence:** the curve is not identical to the one in the editor, but the arrow follows the box. An arrow that goes around other boxes is an elbow arrow of Excalidraw with its middle segments fixed: without that, Excalidraw would find a way of its own, over the boxes, as soon as one moved.

## 12. The cloud is in the name of the kind, with no frame or mark

**Context:** a cloud frame would have to go around boxes that do not run in it, such as a self-hosted authentication service. AWS, Azure and GCP live side by side, and teams want to take a model from one cloud to another.
**Decision:** every kind of a cloud belongs to it by its name, such as `cloudrun` or `sqs`. There is no word, frame or mark for the cloud. Changing clouds rewrites the kinds in the text, through a neutral concept, with a table that the team can change.
**Consequence:** there are no two ways to say the same kind, and clouds mix in one drawing with no extra rule. Where the box runs shows in the technology text, as in "Keycloak, Cloud Run". A change back may give another kind where the pair is only approximate. A drawing can also leave the clouds, for the generic kinds, and what would not come back is listed.

## 13. The images are generated and committed by the pipeline

**Context:** images made by hand get old.
**Decision:** the pipeline generates the SVGs and commits them to the repository. There are ready-made files for GitHub and GitLab, which always stay in the project.
**Consequence:** the commit needs a permission or a token. Whoever cannot give it uses `--check`.

## 14. Decoupled browser tests

**Context:** testing the real editor needs a tool such as Playwright, which would break decision 2.
**Decision:** these tests are in their own folder, `tests`, outside the tool, with the dependencies only there. The tool does not know the tests.
**Consequence:** whoever uses the diagrams still installs nothing. The tests use the screen and the text, and not internal functions. They run in full in Chromium, and a group with the main actions also runs in Firefox and in WebKit.

## 15. Opening files only from the computer

**Context:** reading the model straight from GitHub or GitLab would need a token and code for each service.
**Decision:** the editor opens an `.arc` file from the local folder.
**Consequence:** whoever edits clones the repository and commits in their own way.

## 16. The name Arc23 and the `.arc` extension

**Context:** C2 was considered, but it is the nickname of the container diagram in C4 and a security term for controlling hacked machines.
**Decision:** Arc23, which matches the `.arc` extension.
**Consequence:** the name is similar to arc42, a template for architecture documentation, and may suggest a link that does not exist.

## 17. Linking to the whole system is a valid choice

**Context:** often the person only wants to say that one system uses the other, without saying which part of it.
**Decision:** the outer box shows as usual, with the arrow at the border of the frame, in the editor and in the images. Nothing asks for details. When the same outer box already has an arrow with something inside, in the same direction, the one to the whole is not drawn in that level: whoever draws the general view first and the details later writes the relation twice, and there it would only be repeated. It is still in the text and in the level above. Taking away the last one in detail brings it back.
**Consequence:** the image shows the same as the editor. Nothing moves when such an arrow goes or comes back: the level is placed with it, and it is taken away at the end. So the room that it had stays, and only an arrow between two outer boxes, which takes what is free, may go another way. It is no connection that the level cannot show, and no message counts it. To edit it, the person goes to the level above or to the text.

## 18. The editor opens with Select, and with the hand on touch

**Context:** the first thing a person does is try to change a box. With the hand, a click on most boxes and on every arrow does nothing, and the editor looks broken. With **Select**, though, one finger on the background draws a rectangle instead of moving the screen.
**Decision:** where the main pointer is a mouse, **Select** is the tool of the start and the one to go back to. Where it is the finger, that tool is the hand. A pointer that changes with the page open does not change the tool in use, only the one to go back to.
**Consequence:** a click on a box with something inside selects it and opens the panel. To enter it, there are the double click and its "Open" text. It is easier to move a box by accident, and one undo brings it back. Whoever only wants to move the screen has the hand, by its button or `H`, the space bar, and the right and middle buttons.

## 19. Copying boxes takes text of the model

**Context:** a format of its own for the clipboard would only be understood by the editor.
**Decision:** what goes to the clipboard is a valid model, as text.
**Consequence:** it can be pasted in another diagram, in the code or in a message. The position of the copied boxes does not go along.

## 20. The theme is separate from the style and only changes colors

**Context:** a dark drawing does not suit light documents or printing, and a light one does not suit a dark page. A style for each case would duplicate the drawing.
**Decision:** the theme is a separate table of colors, and every style, C4 Classic included, has a light and a dark one. The model does not say the theme: whoever generates the image or opens the editor chooses it.
**Consequence:** the same model gives light and dark images with the boxes in the same place. The team colors adjust their tone by themselves.

## 21. The editor keeps a list of drawings

**Context:** with a single saved text, starting another drawing or using two tabs deletes the previous one.
**Decision:** the browser keeps the last ten, and each tab remembers its own. A new tab opens the last one used.
**Consequence:** opening a file replaces nothing. The list does not go to another browser or another person: the safe copy is the file.

## 22. Many small files, with no build step in the folder

**Context:** large files are hard to work with, and the usual modules of JavaScript do not load when the page is opened from the folder, without a server.
**Decision:** each part is a plain script that takes from the global `Arc23` what it uses and puts there what it offers. The page lists the files in order.
**Consequence:** the editor opens with a double-click. In exchange, the loading order is maintained by hand, and a test checks it. The files are in folders by subject (decision 33). This is about the folder that people download: the published site is built (decision 35).

## 23. PNG only in the editor

**Context:** many documents do not take SVG, and Node alone does not turn one into a PNG. Doing it on the command line would take a dependency.
**Decision:** the browser makes the PNG, in the editor. The command line stays with SVG only.
**Consequence:** decision 2 stays whole. A pipeline that needs PNG has to convert the SVG with another tool.

## 24. The colors are chosen for color blindness

**Context:** some pairs, such as red and green, look almost the same to color-blind people, and in C4 the color says who owns the box.
**Decision:** the ten tones are picked together, with a minimum difference in the three kinds of color blindness and enough contrast for text. A test keeps both.
**Consequence:** changing one tone alone may bring it close to another, and the test fails.

## 25. Convention before flexibility

**Context:** each new option lets two people draw the same system in different ways, and gives everyone one more thing to decide.
**Decision:** the person says what exists and how it connects, and the tool decides the place, the color and the role. Before creating an option, see if a better default solves it. The rule of the roles: if the client's request passes through the box, it is Entry. If the box only helps the others, it is Support.
**Consequence:** every drawing comes out coherent. There will be no field to choose the role of each box. There will be no views declared in the code either: the levels come from the model by themselves, so no drawing gets out of date because someone forgot to include a box.

## 26. Each copy speaks the language of the target tool

**Context:** the copies go to tools with their own colors, shapes and arrows. Bringing those into the styles of Arc23, to make a copy look right, would change every drawing because of another tool.
**Decision:** the translation of colors, shapes and arrows stays in the folder of that export, one file for each style, as in an *anti-corruption layer*. A style without its own translation uses a generic one. The model and the styles of Arc23 do not change because of another tool. This applies to draw.io, Excalidraw and the next ones.
**Consequence:** a copy can look different from the editor, such as C4 Classic in draw.io, which has the colors of their C4 library. When the other tool changes, only the files of its export change.

## 27. Straight or curved arrows in C4 is a choice of the team

**Context:** some teams prefer curved arrows in C4, and there is no better default for everybody.
**Decision:** `c4Arrows`, in `colors.js`, applies to every drawing, and is what the pipeline follows. Each person can change it in the Preferences, only for their browser. There is no choice for each arrow, and nothing goes into the `.arc`.
**Consequence:** the drawings of a team stay alike, and the same model can look different in two teams.

## 28. Metadata uses texts and lists, with free keys

**Context:** teams want to keep information of their own in a box, such as owner or cost, for other systems to read.
**Decision:** a `metadata` block inside the box, with any key that follows the rule of names. A value is a text or a list of texts, and there is no other type. The drawing, the images and the copies ignore them. The command line gives them in JSON.
**Consequence:** there is no rule of number, date or unit to learn or to check: whoever reads them decides what they mean. Free keys do not break the rule of convention over configuration, because they change nothing in the drawing.

## 29. No compatibility while there are no users from outside

**Context:** reading old formats and keeping old words costs code, tests and documentation.
**Decision:** while the tool has no users from outside, a change may break models and settings, with no conversion and no warning.
**Consequence:** whoever keeps a model or a `colors.js` of their own adjusts it by hand. Git keeps the previous versions.

## 30. A name is looked up only outward

**Context:** a name not found in its block or in the outer ones was looked for in the whole file. Deleting a box then moved its arrows, without any error, to another box with the same name.
**Decision:** a name is looked up in its block and in each outer block, and stops there. Another block needs the path. The parser, the list of the code and the editor use the same search.
**Consequence:** some models need a path where a short name did, and the error says which. A box never changes of arrow by itself.

## 31. One theme for the whole tool, light at first

**Context:** the sun and the moon changed only the drawing, and the rest followed the system, so a screen could be half light and half dark, with no way to change it.
**Decision:** one theme for everything, chosen in the editor, light for every style until chosen, also in the command line. The theme of the system is not followed; its high contrast is.
**Consequence:** whoever wants dark asks once in the editor, and with `--theme dark` in the command line. The language manual is a page apart, with no button, and follows the system.

## 32. C4 Classic keeps its colors, below the usual contrast

**Context:** the white text of two boxes of C4 Classic has less than the 4.5 of contrast asked of common text: 4.1 on the gray of what is external and 3.5 on the blue of the container. They are the colors of C4-PlantUML.
**Decision:** an exception to the contrast rule. The colors of the boxes stay: the style exists to match older C4 diagrams.
**Consequence:** only these two colors of this style are accepted below 4.5 (for the copy to draw.io, see decision 36), and at least 3 is still asked, which the test of the theme checks. Who needs more contrast has the Sketch and the C4 Model.

## 33. A new thing is a new file in its folder

**Context:** the files were side by side, and a new cloud, style, language, example or copy meant changing many of them, with the risk of breaking what already worked.
**Decision:** one folder for each subject, and what is new enters as a new file in its folder. The language, the layout, the styles, the clouds and the icons do not know the editor, the copies or the languages of the screen.
**Consequence:** each file adds itself to the list of its subject, and the Menu, the toolbar, the command line and the help read those lists. A test checks who uses whom, and others add an invented cloud, style, language, example and export to a copy of the tool. The tests follow the same folders. The page loads more files, so it opens some thousandths of a second later. What people copy and call, such as `cli.js`, `editor.html` and `colors.js`, stays where it was.

## 34. Each part of the screen has its own CSS file

**Context:** the look of the whole screen was one file of 1,800 lines, and the rules of a part for a narrow screen or high contrast were far from the others of the same part.
**Decision:** a `base.css` with what is common, and one file for each part of the screen, beside its code. The page links the eight, with no step that joins them. The limit of the time to open rises from 15 to 30 ms over version 48, only because of this. Version 106 divided the larger files of the editor by subject, 14 files more, and the limit went to 40 ms: opened from a folder, it takes about 32 ms more than version 48. The site is one file, and did not change.
**Consequence:** each part is found and changed in its own file. The order of the files matters: it is in CONTRIBUTING, and a test checks it. The page opens later, as below, and 40 boxes are drawn in the same time.

Medians over version 48, in ms, in Chromium on one Windows machine, with the versions opened in turns. Version 48 loads in about 190 and shows the first box at about 168.

| | Load | First box | First paint |
| --- | --- | --- | --- |
| Version 52, one file | 10 to 12 | 10 to 11 | 4 to 8 |
| 2 files | 15 | 12 to 15 | 12 to 14 |
| 3 files | 14 to 18 | 14 to 17 | 16 to 20 |
| 4 files | 19 to 21 | 20 | 18 to 24 |
| 8 files, as they are now | 23 to 29 | 21 to 28 | 36 to 52 |

The likely cause: the browser asks for the CSS and the scripts together, and each CSS file ends about 4 ms after the one before. Until the last one, nothing is painted and the scripts of the page wait. Version 52 and the eight files were measured together at the end; the others before, when version 52 gave 12 to 16.

## 35. The site is built, the folder is not

**Context:** the browser made 93 requests to open the editor in the site, and each new file added one. In the folder, the separate files are what lets anyone open and change the tool without installing anything.
**Decision:** the pipeline builds the site, in the folder `site/`, outside the tool: one `index.html`, with the CSS and the JavaScript inside, joined in the order of `editor.html` and minified by esbuild. Before it is published, a browser opens it and checks it. What is built never enters the repository.
**Consequence:** dividing a file no longer delays the site. The folder still opens with a double-click, with no build and no dependency, and the tests run on it. The site gains one dependency, esbuild, with an exact version. Both show the same screen, compared pixel by pixel in the three styles, two themes and two languages.

| | Version 48 | Version 53, separate files | Version 53, one file |
| --- | --- | --- | --- |
| Requests to open | 68 | 93 | 1 |
| Size | 705 KB | 733 KB | 420 KB |
| Size with gzip | 245 KB | 263 KB | 161 KB |
| Load, from the disk | 105 to 134 ms | 131 to 155 ms | 93 to 125 ms |
| First box, from the disk | 89 to 111 ms | 115 to 132 ms | 86 to 103 ms |
| First paint, from the disk | 32 ms | 68 ms | 112 to 132 ms |
| First box, network of 10 Mbps and 40 ms | 1018 ms | 1291 ms | 480 ms |
| First paint, network of 10 Mbps and 40 ms | 276 ms | 244 ms | 96 ms |

Medians in Chromium on one Windows machine, with the versions opened in turns: 40 times in each of four rounds from the disk, and 10 times over a simulated network. From the disk, the one file paints later because the whole page arrives at once and its script runs before the first paint. Over a network, which is how the site is used, it paints first.

## 36. The copy of C4 Classic to draw.io is made with the templates of its library

**Context:** who opens the copy should see a drawing made in draw.io. Its C4 library uses white letters, with a contrast of 2.9 on Container, 2.1 on Component and 3.6 on an external system, and gray ones for descriptions, which have less.
**Decision:** each object starts from the template of the library, kept in one file. `tests/c4.drawio` is the library, and a test compares every object with it. Whatever differs has its reason in the code. A contrast below 4.5 is accepted only in this copy.
**Consequence:** the rule of contrast still holds on the screen, in the images and in the other copies. When the library changes, a new `c4.drawio` shows what to update. Who needs more contrast copies in C4 Model or in Sketch.

## 37. The frame of the company appears by itself

**Context:** a company with more than one system wants to see them together, with who works in it and what is outside. In C4 this is the system landscape, a view of its own.
**Decision:** two or more systems at the top make the Overview a System Landscape, with a frame around what belongs to the company. There is no new level and nothing to write. The kind says who is inside: `staff` in, `person` and `external` out. Without a key, dragging out of the frame never changes who is inside: the frame grows. With `Ctrl`, a system leaves it and becomes `external`.
**Consequence:** a second system rearranges the Overview at once, and removing it brings the old drawing back. What is inside a system that left, and its connections, stay in the text, so changing the kind back brings the same system back. The images show only the landscape, without the context of each system.

## 38. A domain is an outline written in one line, and not a level

**Replaced by decision 40.**

**Context:** a company with many systems wants to see which ones are of the same subject. Groups with a frame written in the model were a discarded idea, because a frame is a level: one more kind of frame would be one more place to enter, with paths of its own.
**Decision:** a domain is only an outline of the Overview, in one line at the top: `domain "Payments": bank, cards`. The systems stay where they are in the text, so no name, path or connection changes, and a model without the line is drawn as before. A system is in one domain only. The outline always wins over a position: two outlines never meet, and none has a box of others inside. Dragging a box in or out writes the line.
**Consequence:** a drawing with domains is placed in rows and columns, where whole domains can be kept apart. A position between boxes of two domains may not be followed to the letter. In the copies, the boundary of a system of C4 takes the word `[Domain]`, as it takes `[Enterprise]` for the company.

## 39. The tool is one folder, and the rest of the repository is beside it

**Context:** the folder `src` had another `src` inside, and `tests` another `tests`. The documents, the examples and their images were inside the tool, so who copied it took them too.
**Decision:** `app` is the whole tool, and the only folder to copy. Beside it are `docs`, `examples`, `site` and `tests`. The manuals of the language stay in `app`, because the editor opens them, and so does `ci`, with what is ready for whoever copies the tool. Of the images of the examples, only the two of the README are kept, in `docs`.
**Consequence:** a copy of `app` opens the editor and runs the command line. Its tests that need what is beside it are skipped there, and all of them run in the repository. The other images are generated from the models when they are wanted.

## 40. A domain is an element that opens, as a level

**Context:** the outline of decision 38 was a second drawing inside the same level, with rules of its own, and the arrows went over it. Everything else in Arc23 works as an element that opens.
**Decision:** a domain is declared as an element, with a title and a description, and its block only names its systems, in `systems:`. The systems stay declared outside. It is one element on the Overview, where the arrows of its systems join, and a level when it is opened. Only systems go in it, each in one domain. The line of before is still read, and passes to the new form at the first change of that domain on the screen. The frame of the Overview says `[Solution]`, and not `[Enterprise]`: each drawing is the architecture of a solution.
**Consequence:** no name, path, connection or saved address of a system changes, and the trail gains a step. The code of the outlines left. A position between systems of two domains stays in the text, and counts nowhere. The Overview shows less at once: to see the systems of a domain, it has to be opened.

## Discarded ideas

- **Moving several boxes together.** The automatic layout already keeps them in order, and the position is a relation between boxes.
- **A miniature of the diagram.** Each level is small, and it would help little.
- **Domains inside other domains.** One more level between the Overview and the systems is enough.
- **A navigable page with every level**, generated by the pipeline.
- **A separate field for where the box runs.** The technology field is enough.
- **Every arrow leaving from the middle of the side.** The ends join, and an arrow that only goes seems to go and come back.
