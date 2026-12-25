# <img src="src/logo.svg" width="32" height="32" alt=""> Arc23

**[Open the editor](https://jtsato.github.io/arc23/)**

Architecture diagrams in levels, from a text file. Draw in the browser, keep the model in Git and generate the images for your documentation with one command.

![Containers of an e-commerce platform in the C4 style](src/example/c4/ecommerce/ecommerce.svg)

- **Text and diagram together.** Drag a box and the text changes. Change the text and the diagram follows.
- **Levels, as in the [C4 model](https://c4model.com).** Context, containers and components come from the same model.
- **Three styles, each one light or dark.** Sketch, C4 Model and C4 Model Classic, without changing the model.
- **Made for Git.** The model is an `.arc` file, easy to review in a pull request.
- **Nothing to install.** The editor is a page. The images only need Node.

The same tool, in the Sketch style:

![Containers of a digital bank in the Sketch style](src/example/sketch/digital-bank/bank.svg)

[Install](#install) · [First steps](#first-steps) · [The model](#the-model) · [The editor](#the-editor) · [Command line](#command-line) · [CI/CD](#cicd) · [Google Apps Script](#google-apps-script) · [Colors](#team-colors)

## Install

1. Download the project and copy the `src` folder wherever you want, with the name `arc23`. To use it in a repository, put it at the root.
2. To generate images from the command line, you need [Node](https://nodejs.org) 18 or newer. Check with `node --version`.

There is no `npm install`, account or server. To update, replace the folder with the new version and keep your `colors.js` and your `clouds.js`.

## First steps

1. Open `arc23/editor.html` in the browser. It starts with an example, and the menu has another one.
2. In the menu, at the top left, choose **New**.
3. Click a type in the toolbar to add a box, and write its name.
4. Click **Connect**, then the source and the target, and complete the sentence.
5. Press `Ctrl+S` to download the model as `architecture.arc`.
6. Generate the images:

```
node arc23/cli.js architecture.arc diagrams --style c4
```

The `diagrams` folder gets one SVG per level: `overview.svg` and one more for each box that has something inside.

## The model

```
title "Store"

customer = person "Customer" "Buys on the website"

store = system "Store" "Sells online" {
  api = cloudrun "API" "Receives the orders" "Java"
  db = cloudsql "Database" "Orders and customers"
  events = pubsub "Events"

  api -> db "Reads and writes orders in the" "JDBC, port 5432"
  api --> events "Publishes the changes to" "gRPC, port 443"
}

customer -> store.api "Places orders using the" "JSON/HTTPS"
```

- **Box:** `name = kind "Title" "Description" "Technology"`. What goes between braces is inside it.
- **Arrow:** `source -> target "Sentence" "Protocol"`. Use `-->` for an asynchronous message.

Write the sentence to be read with the two boxes: "API **reads and writes orders in the** Database". The complete language and the list of kinds are in the [specification](src/SPEC.md).

## The editor

| To | Do this |
| --- | --- |
| Move around | Drag the screen. The editor opens with the hand, which never changes the drawing |
| Select or move | Turn **Select** on. Click it again to go back to the hand |
| Move the screen with any tool | Drag with the right or the middle button, or hold the space bar |
| Select several | `Shift` and click, or drag the background with **Select** on |
| Copy boxes | `Ctrl+C` and `Ctrl+V`, also between diagrams |
| Edit | With **Select**, click the box or the arrow and use the panel |
| Open a level | With the hand, click the box. With **Select**, or if the box has nothing inside, double-click it |
| Go back a level | `Esc`. The logo at the top goes straight to the Overview |
| Find a box | The magnifier at the top, or `Ctrl+K` |
| Use only the keyboard | `Tab` and the arrow keys go through the boxes, `Enter` opens one, `Ctrl+Enter` shows its properties, and `G` goes to a connected one |
| Move a box | With **Select**, drag it. At the edge of the frame, it opens a new row or column |
| Take a box out of a system, or put it in | Drag it well outside the frame, or to the middle of the system |
| Move the end of an arrow | Click the arrow and drag one of the circles |
| Start the layout over | **Auto-arrange**. It asks first |
| Change the zoom | Click the percentage |
| Go back to another drawing | **Menu > Open recent** keeps the last ten |
| Say what a box is made of | Double-click it, or select it and choose **Details** |
| Use it in Portuguese | It follows the browser. To change it, **Menu > Preferences > Language** |
| Move the model to another cloud | **Menu > Change cloud**, with GCP, AWS or Azure. `Ctrl+Z` undoes it |
| Download an image | **Menu > Export > PNG image** |
| Take it to Excalidraw or draw.io | **Menu > Export > Copy to Excalidraw** or **Copy to draw.io**, and paste it there |

The code is folded on the left. Click the icon at the top left of the diagram, or press `Ctrl+B`, to open it.

The `?` key shows every shortcut.

The drawings stay only in your browser. Download the model to have a safe copy.

## Command line

```
node arc23/cli.js <model or folder of models> <folder> [options]
```

| Option | Values | Default |
| --- | --- | --- |
| `--style` | `sketch`, `c4` or `c4-classic` | `sketch` |
| `--theme` | `light` or `dark` | dark in `sketch`, light in the others |
| `--direction` | `auto`, `horizontal` or `vertical` | `auto`, whichever fits better |
| `--check` | Writes nothing. Fails if the images are outdated | off |

Examples:

```
# light sketch, for documents and printing
node arc23/cli.js docs/store.arc docs/diagrams --style sketch --theme light

# C4 in the dark theme
node arc23/cli.js docs/store.arc docs/diagrams --style c4 --theme dark

# every model of a folder, each one in its own folder of images
node arc23/cli.js docs/models docs/diagrams --style c4

# only checks that the images in the repository are up to date
node arc23/cli.js docs/store.arc docs/diagrams --style c4 --check
```

The command ends with code 0 when it works, and with 1 when the model has an error, with the file and the line. To have two styles, generate them in different folders. It deletes images of levels that no longer exist, and only the ones it made.

## CI/CD

The pipeline generates the images by itself when the model changes. In a pull request or merge request, it checks the model and leaves the images to download. In the main branch, it commits what changed to `docs/diagrams`.

1. Put the `arc23` folder at the root of the repository, and the model in `docs/architecture.arc`.
2. Set up GitHub or GitLab, as below.
3. Use the images in your documentation: `![Store](docs/diagrams/store.svg)`.

The model is in `MODEL`, which can also be a folder. The style and the theme are in `STYLE` and `THEME`, at the beginning of the pipeline file.

**GitHub:** copy `arc23/ci/github-actions.yml` to `.github/workflows/diagrams.yml`. If the main branch is protected, the commit is refused. In that case, use the alternative below.

**GitLab:** include it in the `.gitlab-ci.yml` at the root:

```
include:
  - local: arc23/ci/gitlab-ci.yml
```

If your file defines `stages`, it needs a `test` stage. To commit the images, create a project access token with the `write_repository` scope and a role that can push to the main branch. Save it in **Settings > CI/CD > Variables** as `DIAGRAMS_TOKEN`, masked and protected. Without it, only the commit does not run.

**Another tool, or without giving write access:** generate the images before the commit and let the pipeline only check them. All it takes is an image with Node and this command:

```
node arc23/cli.js docs/architecture.arc docs/diagrams --style c4 --check
```

The two ready-made pipelines have not been tested in a real repository yet.

## Google Apps Script

The `arc23/gas/` folder is a copy of the editor to publish at a Google link:

1. At [script.google.com](https://script.google.com), create a project.
2. Copy `Code.js` to the `Code.gs` file, and create an HTML file called `index` with the contents of `index.html`.
3. In **Project settings**, show `appsscript.json` and copy the one from the folder. With `clasp`, the three files go at once.
4. Deploy it as a web app. The configuration only lets people from the same domain open it.

The copy has not been tested inside Google yet.

## Team colors

Change them in `arc23/colors.js`. The editor, the images and the copies to Excalidraw and draw.io use the same file. The tone adjusts itself to the light or dark theme. If you use the Google copy, run `node arc23/gas.js` after changing the colors.

The same file has `c4Arrows`, for the arrows of the C4 styles: `'straight'`, the default, or `'curved'`. It applies to every drawing. Each person can also change it in **Menu > Preferences > Curved arrows in C4**, only for their browser. The images of the pipeline follow `colors.js`.

## More

- [SPEC.md](src/SPEC.md): what the product does, in detail
- [CHANGELOG.md](src/CHANGELOG.md): what changed in each version
- [ROADMAP.md](src/ROADMAP.md): what comes next
- [CONTRIBUTING.md](src/CONTRIBUTING.md): how to change Arc23

## License

[MIT](src/LICENSE). Comic Relief, the font of the Sketch style, has its own license, in [font-OFL.txt](src/font-OFL.txt).
