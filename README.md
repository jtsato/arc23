# <img src="src/src/assets/logo.svg" width="32" height="32" alt=""> Arc23

**[Open the editor](https://jtsato.github.io/arc23/)**

![Arc23 editor: a service and a database are placed, named and connected, the service is opened to add a part inside it, and the diagram changes from the hand-drawn style to C4](docs/demo.gif)

Architecture diagrams in levels, from a text file. Draw in the browser, keep the model in Git and generate the images for your documentation with one command.

![Containers of an e-commerce platform in the C4 style](src/example/c4/ecommerce/ecommerce.svg)

- **Text and diagram together.** Drag an element and the text changes. Change the text and the diagram follows.
- **Levels, as in the [C4 model](https://c4model.com).** Context, containers and components come from the same model.
- **Three styles, each one light or dark.** Sketch, C4 Model and C4 Model Classic, without changing the model.
- **Made for Git.** The model is an `.arc` file, easy to review in a pull request.
- **Nothing to install.** The editor is a page. The images only need Node.

The same tool, in the Sketch style:

![Containers of a digital bank in the Sketch style](src/example/sketch/digital-bank/bank.svg)

[Install](#install) · [First steps](#first-steps) · [The model](#the-model) · [The editor](#the-editor) · [Command line](#command-line) · [CI/CD](#cicd) · [Colors](#team-colors)

## Install

1. Download the project and copy the `src` folder wherever you want, with the name `arc23`. To use it in a repository, put it at the root.
2. To generate images from the command line, you need [Node](https://nodejs.org) 18 or newer. Check with `node --version`.

There is no `npm install`, account or server. To update, replace the folder with the new version and keep your `colors.js` and your `clouds.js`.

## First steps

1. Open `arc23/editor.html` in the browser. It starts with an example, and the menu has three others.
2. In the menu, at the top left, choose **New**.
3. Click a type in the toolbar to add an element, and write its name.
4. Click **Connect**, then the source and the target, and complete the sentence.
5. Press `Ctrl+S` to download the model as `architecture.arc`.
6. Generate the images:

```
node arc23/cli.js architecture.arc diagrams --style c4
```

The `diagrams` folder gets one SVG per level: `overview.svg` and one more for each element that has something inside.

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

- **Element:** `name = kind "Title" "Description" "Technology"`. What goes between braces is inside it.
- **Arrow:** `source -> target "Sentence" "Protocol"`. Use `-->` for an asynchronous message.

Write the sentence to be read with the two elements: "API **reads and writes orders in the** Database".

The complete language and the list of kinds are in the manual of the language, in [English](src/LANGUAGE.md) and in [Brazilian Portuguese](src/LANGUAGE-pt.md). To turn a picture of an architecture into a model, paste the [version for an AI](src/LANGUAGE-AI.md) and the picture into an AI.

In Claude Code, the skill [picture-to-arc](.claude/skills/picture-to-arc/SKILL.md) does it and also checks the file and writes a report of what it was not sure of. Open this repository and ask for the picture in `.arc`. To use it elsewhere, copy its folder to your own skills folder, and say where the folder of Arc23 is.

## The editor

| To | Do this |
| --- | --- |
| Move around | Drag the screen with the hand (`H`), with the space bar held or with the right button. On touch, the editor opens with the hand |
| Open a level, and go back | Click the element. `Esc` goes back |
| Edit or move | Turn **Select** on, then click or drag |
| Make a system external | On the Overview, hold `Ctrl` and drag it out of the frame of the company |
| Move an element to another system | Right click, **Move to…** |
| Find an element | `Ctrl+K` |
| Write the model | Choose drawing, drawing and code, or code only in the top bar; `Ctrl+B` switches the code on or off, `Ctrl+Space` lists what fits at the cursor, `Tab` indents (`Esc`, then `Tab`, leaves the code) and `Shift+Alt+F` formats it |
| Take the drawing elsewhere | **Menu > Export**: PNG image, Excalidraw or draw.io |

The `?` key shows every shortcut, and the [SPEC](src/SPEC.md#editor) says all that the editor does. The interface is in English or in Portuguese. The drawings stay only in your browser: download the model to have a safe copy.

## Command line

```
node arc23/cli.js <model or folder of models> <folder> [options]
```

| Option | Values | Default |
| --- | --- | --- |
| `--style` | `sketch`, `c4` or `c4-classic` | `sketch` |
| `--theme` | `light` or `dark` | `light` |
| `--direction` | `auto`, `horizontal` or `vertical` | `auto`, whichever fits better |
| `--check` | Writes nothing. Fails if the images are outdated | off |
| `--json` | Writes the model as data in JSON (format 2, with `metadata`), instead of the images | off |

Examples:

```
# dark sketch
node arc23/cli.js docs/store.arc docs/diagrams --style sketch --theme dark

# C4 in the dark theme
node arc23/cli.js docs/store.arc docs/diagrams --style c4 --theme dark

# every model of a folder, each one in its own folder of images
node arc23/cli.js docs/models docs/diagrams --style c4

# the model as data, in the terminal
node arc23/cli.js docs/store.arc --json

# only checks that the images in the repository are up to date
node arc23/cli.js docs/store.arc docs/diagrams --style c4 --check
```

To have two styles, generate them in different folders. What comes out, and the format of the JSON, are in the [SPEC](src/SPEC.md#command-line).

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

The two ready-made pipelines have not been tested in a real repository.

## Team colors

Change them in `arc23/colors.js`, which the editor, the images and the copies use. The same file chooses straight or curved arrows in the C4 styles. What it accepts is in the [SPEC](src/SPEC.md#colors).

## More

- [SPEC.md](src/SPEC.md): what the product does, in detail
- [CHANGELOG.md](src/CHANGELOG.md): what changed in each version
- [ROADMAP.md](src/ROADMAP.md): what comes next
- [CONTRIBUTING.md](src/CONTRIBUTING.md): how to change Arc23

The browser tests run in full in Chromium. The main actions are also tested in Firefox and in WebKit, the engine of Safari. WebKit on Linux, where the pipeline runs, is close to Safari but not the same.

## License

Comic Relief, the font of the Sketch style, has its own license, in [font-OFL.txt](src/src/assets/font-OFL.txt).
