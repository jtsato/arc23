# Changelog

What changed for whoever uses it, from the newest version to the oldest.

## 47

- **Sketch legend:** one role-colored icon per role, with a lifebuoy for mixed Support icons. Screen colors follow the panel theme; images follow the drawing, and copies match their own boxes.
- **Breaking metadata rename:** replace `props {` with `metadata {` in existing `.arc` files and drawings saved in the browser. The JSON field `props` is now `metadata`, and `format` is 2. There is no automatic conversion. `--check` will ask you to regenerate Sketch images and JSON files.

## 46

- **Top bar:** choose the style from one menu, switch between drawing, drawing and code, or code only, and navigate the diagram and its sibling levels from the trail
- **Recent drawings:** delete an individual drawing after confirmation, without leaving the list
- **Auto-arrange:** available from the drawing toolbar instead of the properties panel

## 45

- **Copy to draw.io**, in C4 Model and C4 Model Classic: boxes, arrows and the frame are now the objects of the C4 library of draw.io. A double click edits name, type, technology and description, each in its own field. Sketch copies as before
- **`--json`:** a model without connections now has `"links": []`. Its saved `.json` changes once, and `--check` asks you to generate it again and commit
- Animation of the editor at the start of the README

## 44

- Architecture diagrams in levels, from an `.arc` text file, with components of GCP, AWS and Azure
- Three styles, **Sketch**, **C4 Model** and **C4 Model Classic**, each one light or dark
- An editor that opens in the browser with nothing to install: what is done in the diagram is written in the text, and the other way around
- Automatic layout, with position hints written by dragging
- Change the whole model to another cloud, and keep properties of your own in each box
- Command line with one SVG per level, a check of outdated images, the model as JSON and pipelines for GitHub and GitLab
- PNG image and copies to Excalidraw and draw.io, with the legend
- Interface in English and in Portuguese of Brazil, and a manual of the language, also in a short version for an AI
