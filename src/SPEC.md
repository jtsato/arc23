# Specification

What the product does today. The reasons are in [ADRs.md](ADRs.md).

## Language

One element per line, in an `.arc` file.

| Line | Example |
| --- | --- |
| Title of the diagram | `title "Store"` |
| Box | `api = cloudrun "API" "Receives the orders" "Java"` |
| Box with something inside | `store = system "Store" {` up to `}` |
| Direct call | `api -> db "Reads and writes in the" "JDBC"` |
| Asynchronous message | `api --> events "Publishes to"` |
| Direction of the level | `direction horizontal` or `direction vertical` |
| Position hint | `db below api` |
| Comment | `// text` |

- Names have no accents or spaces. Texts go between quotes.
- Description, technology, sentence and protocol are optional.
- To point inside another box, use the path: `store.api`.
- An error shows the line number. The editor keeps the last valid drawing.
- The Portuguese keywords of the first versions, such as `pessoa` and `abaixo-de`, are also accepted. **Menu > Convert keywords to English** converts them, without touching titles or names.

### Kinds

**Generic:** `person`, `system`, `external`, `web`, `mobile`, `gateway`, `service`, `function`, `worker`, `auth`, `database`, `cache`, `files`, `nosql`, `warehouse`, `queue`, `streaming`, `ai`.

**For the inside of a service:** `component`, `api`, `rules`, `repository`, `publisher`, `integration`.

**GCP:** `loadbalancer`, `cdn`, `armor`, `apigee`, `identity`, `cloudrun`, `functions`, `gke`, `vm`, `dataflow`, `cloudsql`, `alloydb`, `spanner`, `firestore`, `bigtable`, `memorystore`, `storage`, `bigquery`, `pubsub`, `eventarc`, `tasks`, `scheduler`, `workflows`, `secrets`, `monitoring`, `build`, `registry`, `agentplatform`, `managedkafka`.

**AWS:** `elb`, `cloudfront`, `awswaf`, `apigateway`, `cognito`, `fargate`, `lambda`, `eks`, `ec2`, `flink`, `rds`, `aurora`, `auroradsql`, `dynamodb`, `elasticache`, `s3`, `redshift`, `sns`, `msk`, `eventbridge`, `sqs`, `eventscheduler`, `stepfunctions`, `secretsmanager`, `cloudwatch`, `codebuild`, `ecr`, `sagemaker`.

**Azure:** `azurelb`, `frontdoor`, `azurewaf`, `apim`, `entra`, `containerapps`, `azurefunctions`, `aks`, `azurevm`, `streamanalytics`, `azuresql`, `cosmosdb`, `azureredis`, `blobstorage`, `synapse`, `servicebus`, `eventhubs`, `eventgrid`, `queuestorage`, `logicapps`, `keyvault`, `azuremonitor`, `azuredevops`, `acr`, `foundry`.

A kind of a cloud already puts the product name in the technology. What you write in the field is added to it. The cloud of a box is in the name of its kind: the language has no word for it, and clouds mix in one drawing. No name repeats between the clouds, the generic kinds and the other accepted names.

### Free properties

```
api = cloudrun "Payments API" {
  props {
    squad: "Payments"
    tags: "pci", "critical"
  }
}
```

- A box can keep information of the team, for other systems to read. The drawing, the images and the copies do not change.
- One block for each box, with one key in each line. A key starts with a letter and has letters, numbers or `_`. A value goes in quotes: one is a text, more than one, separated by commas, are a list. There is no other type.
- `props` followed by `{` is the block. A box can still be called `props`, because it always has `=`. A repeated key, a value without quotes or a second block are errors, with the line.
- A box with only properties is still empty.
- They go with the box when it is copied, pasted, moved or changes of kind. In **Properties**, the section **Custom properties** adds, edits and deletes keys and the values of a list. Deleting the last key takes the block out of the text.

The complete language is in the [manual](LANGUAGE.md), with a [page](LANGUAGE.html) made from it and a [short version for an AI](LANGUAGE-AI.md). The lists of words, kinds and errors in them come from the code: `node manual.js` writes them, and a test fails when they are out of date. **Menu > Language manual** opens the page.

## Changing clouds

**Menu > Change cloud** takes the whole model, in every level, to **GCP**, **AWS** or **Azure**. It only rewrites the kind of each box in the text. Names, titles, descriptions, connections, positions and comments stay, and one `Ctrl+Z` undoes it all. The option is off when there is nothing to change or the text has an error. The toolbar passes to the chosen cloud.

- The change goes through a neutral concept, never straight from one cloud to another. Pairs that are exact come back to the same kind. An approximate one may come back as another, and is listed. So is a line of the team that does not come back.
- The generic kinds `gateway`, `service`, `worker`, `function`, `auth`, `database`, `cache`, `files`, `nosql`, `warehouse`, `queue`, `streaming` and `ai` are also changed, one way only. The others never change.
- In `service`, `worker` and `function`, a written technology is usually the language: the box changes and keeps it. If it is exactly a cloud product of that kind, by the short or full name, the name is removed. If it is another cloud product, such as GKE in a `service`, the box stays and is listed. In the other generic kinds, any written technology keeps the box as it is, and it is listed.
- A technology that is exactly the name of the old product is removed. A box that becomes generic, for want of a product in that cloud, takes the old name.
- After the change, a short notice says how many boxes changed. With something to check, a small panel stays in a corner, without locking the screen: one line per box, with the reason. A click goes to the box. A box held by its technology has **Change anyway**, which changes it and removes the technology, and **Keep**. The panel only exists on the screen. It closes with another drawing, or when the change is undone.

The team can change a line of the table in `clouds.js`, beside `colors.js`. The file is optional. A wrong line warns and is ignored, also in the command line. A file that is not valid JavaScript behaves as a broken `colors.js`.

## Levels

- The **Overview** shows what is at the top of the model.
- Each box with something inside has its own level, with a frame around it. Outside the frame are the boxes linked to something inside.
- In the editor, a box with nothing inside can also be open, except people and external systems. It shows an empty frame and who connects to it. It does not become an image.
- The title of the frame has a band of its own, at the top in Sketch and at the bottom in C4. No box enters it. An arrow can cross it, and the title stays where no arrow goes over it. In a narrow frame, the frame grows to one side to make room.
- An arrow to the inside of a box also shows in the levels above, linked to the box that contains it. Arrows between the same two boxes, in the same direction and of the same type, become one. Each text of two connections is a block of its own. A technology shared by all shows once, at the end; if not, each text has its own. With three or more texts, the first one shows, and "+N". In a vertical drawing the boxes move apart when the two blocks need it.
- A text of an arrow that would fall on the border of the frame goes to one side of it, outside if there is a clean spot, else inside. With no clean spot, it stays.
- A loose box at the top, which is not a person, a system or external, also shows what it talks to.
- A box with no connection and no hint takes a free spot, without moving the others. The frame only grows when there is no room.
- A connection to the whole system, without saying which part uses it, shows inside it with the arrow at the border of the frame. This applies to the editor, the images and the copy to Excalidraw.

## Position

Boxes arrange themselves, horizontally or vertically, whichever fits better. Hints change the place of a box in relation to another:

| Hint | Effect |
| --- | --- |
| `db below api` | Below `api`, aligned with it. Also `above`, `right-of` and `left-of` |
| `db below api, cache` | Aligned with `api` and below both |
| `db below cache own-column` | Below `cache`, in its own column. Sideways, `own-row` |

- The hint applies to the level where it is written. The other boxes make room.
- Arrows leave from the side that faces the other box and go around the ones in the way.
- In C4 and C4 Classic, the arrow between two aligned boxes is straight and goes through the middle, and the others of the same side spread around it. Several arrows between the same two aligned boxes are straight and parallel.
- A hint does not take a box out of the frame or put one inside it. If an outer box would land on the frame or on another outer box, it goes to the nearest free place.
- Hints that contradict each other give an error, with the line numbers.

## Styles

**C4:** white background, straight arrows, or curved with `c4Arrows`, one shape per kind and one color per owner. The label depends on where the box is:

| Where | Label |
| --- | --- |
| Top of the model | `[Software System]` |
| External system, anywhere | `[External System]` |
| Inside a system | `[Container: technology]` |
| Inside a container | `[Component: technology]` |
| Person, anywhere | `[Person]` |

**Sketch:** handwriting, curved arrows, one icon per kind and one color per role. The box shows up to two lines below the title. If the description takes both, the technology does not show. The legend has, for each role in the drawing, its color and the icons of its kinds, up to three. It also has a dashed line, **Asynchronous**, when there is an asynchronous arrow.

**C4 Classic:** to match older diagrams. The shapes are those of C4, filled, with blue by level (person, system, container and component) and gray for what is external.

**Names on screen:** the editor calls them **Sketch**, **C4 Model** and **C4 Model Classic**. In the command line, in the address and in `colors.js` they are `sketch`, `c4` and `c4-classic`. When the bar has no room, the name of the drawing and the path of the levels come first, then the names of the styles and then the logo. Without their names, the styles show only the icons, with the name in the tip.

**Theme:** the three styles have light and dark. Sketch starts dark, and the others start light. Changing the theme only changes colors, and positions stay the same. The sun or the moon in the editor switches it, and the choice stays in the browser. The copy to Excalidraw is the same in both.

The labels, titles and legends that the tool writes in the drawing are in English in every style, whatever the language of the editor. The texts of the model stay as you wrote them.

No information depends only on color, in the drawing or in the editor: it also has a word, an icon or a kind of line.

## Editor

Everything done in the diagram becomes text, and everything can be undone.

- **Hand:** how the editor opens. Dragging moves the screen, even over a box. One click anywhere on a box with something inside opens its level, and the magnifier shows it. On any other box, one click does nothing, and two open it. The second click of a double click on a box with something inside is ignored, so it never enters two levels.
- **Select:** when it is on, a click opens the properties, a double click opens the box and dragging moves it. Clicking the button again, or `V`, goes back to the hand. Adding a box or a connection turns **Select** on.
- **Space bar:** holding it gives the hand, and releasing it goes back to the previous tool with the same selection. While it is held, a click never opens a box. With the focus on a box, it does the same as `Enter`.
- **Right button:** holding it and dragging moves the screen, with any tool and from any point of the drawing, and changes neither the tool nor the selection. The middle button does the same. A click with either does nothing. On a Mac, `Ctrl` and click is the right button. The menu of the browser does not open over the drawing, except by the keyboard.
- **Several boxes:** `Shift` and click adds or removes. With **Select**, dragging the background draws a rectangle, and the boxes whose center is inside it are selected. `Delete` deletes all of them. Dragging only moves the box under the pointer.
- **Copy and paste:** `Ctrl+C` copies the selected boxes as text of the model, with their contents and only the connections between them. `Ctrl+V` pastes them in the open level, of this or another diagram. Repeated names get a number. People and external systems go to the Overview. Position hints between the copied boxes are left out. In the code, copy and paste are those of the text.
- **Search:** `Ctrl+K`, or the magnifier in the top bar, looks in every level by title, name, description and technology, ignoring accents. Choosing a result opens the level and highlights the box in the middle.
- **Outlines:** solid for a selected box, double for the one found by the search or marked in the list of `G`, and dashed for the one where the new connection starts. The search mark ends when something is selected, a connection starts or the drawing is clicked.
- **Active tool:** has a bar at the left, or below it on narrow screens.
- **Details:** in the panel of a box with nothing inside, opens its level, still empty. A double click and `Enter` do the same. People and external systems with nothing inside do not open. Nothing is written until you add something, and the level stays open after its last box is deleted. While there is nothing inside, the box counts in the legend as the others, and the frame shows what the box shows from outside, always with the technology, and reacts as a box: it can be selected, edited, connected and deleted, and it has the focus and the pulse. Its panel has no **Position**, which is about the level above. It cannot be dragged, and a new box dropped on it goes inside. Deleting it goes up a level. When the first box enters, it is a normal frame again.
- **Cursors:** over the drawing, the open hand, the closed hand, the arrow of **Select** and the magnifier are drawn by the editor, with those of the system in reserve. They do not follow the size and the color of the cursor chosen in the system. The cross of **Connect**, the finger of the buttons and everything outside the drawing are those of the system.
- **Esc:** closes what is open, leaves **Connect** or clears the selection. With none of these, it goes up a level, and the tool stays. On the Overview, it goes back to the hand. Held down, it goes up one level only, and does not turn **Select** off.
- **Logo:** in the top bar, goes to the Overview from any level, and the Back button of the browser undoes it. On the Overview, it fits the drawing to the screen. It hides when there is no room for the name of the drawing and the path of the levels. The drawing is `src/logo.svg`, and the page has it embedded in the bar and in the icon of the tab.
- **Keyboard:** `Tab` goes through the boxes of the level. The focus always shows, in the buttons, the boxes and the panel.
  - An arrow key goes to the closest box on that side, linked or not. The ones aligned with it come first. A diagonal one counts from half the height of a box ahead. With a tie, the higher goes first, and then the one more to the left. With none, the focus stays.
  - `Enter` opens the box, and the focus goes to the first box inside, or to the box of the level while there is nothing inside. On a person or an external system with nothing inside, it only says so. `Esc` goes back, with the focus on the box left. With **Connect**, `Enter` chooses the two ends.
  - `Ctrl+Enter` opens the properties, and closing the panel gives the focus back to the box.
  - `G` opens a list of the boxes connected to it in this level: first where its connections go, then where they come from. `Enter` goes to the marked one, and `Esc` closes the list. The connections of the system frame are not in it.
- **Entering and leaving a level:** two stages, of 335 and 365 ms, both ways, also when going through several levels at once. Any click, key or turn of the wheel arrives at once. There is no animation with reduced motion, or when going to a system that is not on the screen.
- **Focus on a box:** after the mouse, or the ring of the keyboard, stays 500 ms on the same box, what is not connected to it fades and the pulse runs on its arrows. Leaving the box ends it at once. Moving the screen, zooming, dragging, connecting, changing level and drawing again, as when typing in the code, cancel it and the wait, which only starts again when the mouse moves. A box chosen in the search does not get it by itself. The list of `G` does not wait.
- **Arrows in motion:** a pulse of light runs along the arrows of the box in focus, from the origin to the tip of each one, all at the same time. It stops while something is selected or being dragged, and a touch does not start it. **Menu > Preferences > Animate arrows** turns it on or off, and the choice stays in the browser. Until someone chooses, it follows the animation setting of the system. It is not in the images, and does not show in the high contrast mode of the system.
- **Toolbar:** only icons, with **Select** and **Connect** first. The name of each button, and its shortcut if it has one, shows beside it with the mouse or the focus of the keyboard. On a touch screen, holding the finger shows the name and adds nothing. `Esc` closes the name and still does its usual action.
- **Cloud:** the selector of the toolbar changes its types to those of one cloud, **GCP**, **AWS** or **Azure**, each one in the place of the generic type it matches. The eleven buttons of types are in the same positions in the four options: Person, System, Client, Service, Database, Queue, API Gateway, Files, Data Warehouse, NoSQL and External. **Client** opens a small menu with **Web** and **Mobile**, and keeps no last choice. It starts with the cloud that has more boxes in the drawing, or **Generic** if there is none, and does not change while you draw. Once you choose, the choice stays with that drawing, in the browser. It changes neither the model nor the undo history. **More types** always has every type, with those of the chosen cloud first.
- **Room on screen:** when the height is not enough, types leave the toolbar one by one, from the bottom up, from **NoSQL** to **Client**, and stay in **More types**. **System** and **Person** only leave a window too low for them, in this order. **External**, **Select**, **Connect**, the cloud, **More types**, **Undo** and **Redo** always show. In a very low window, and on narrow screens, **Undo** and **Redo** are in the row of the legend.
- **Sizes:** buttons of 40 px and icons of 20 px, on a grid of 8. They are variables at the top of `editor.css`.
- **Undo and Redo:** a group of their own, below the toolbar.
- **Adding:** from the toolbar. In **More types**, the first result of the search is marked, the arrow keys change it, and `Enter` adds it. People and external systems always go to the Overview.
- **Connecting:** with **Connect**, by clicking the two boxes or dragging from one to the other.
- **Moving:** by dragging. An outline shows where the box will be, and the editor writes the hint. A box can go beside another one or to any empty spot where a row crosses a column. The other boxes keep their order. When a single hint is not enough for that, it writes others, as few as possible. The room that the box left may close. The panel does the same in **Position**.
- **New row or column:** by dragging to the edge of the frame, which grows on all four sides.
- **Changing owner:** by dragging well outside the frame, or from outside to the inside. Dropping in the middle of a system, or of a box with something inside, also puts the box in it. The destination turns orange before the drop. The contents and the connections go along, and the boxes that stay keep their order. People do not enter systems.
- **Detailing a connection to the whole system:** by connecting a part to the same target. The existing connection now names the part, with its sentence and protocol. Also by dragging the end of the arrow from the frame to the inner box, or in **Connected to** in the panel. In **From** and **To**, the option with **(whole)** goes back to the whole system.
- **Moving the end of an arrow:** by dragging one of the circles, or in **From** and **To** in the panel. Inside a system, one of the ends has to be inside.
- **Center:** when a change rearranges the boxes, the drawing goes back to the middle of the free area. Editing a field without moving anything keeps the screen still.
- **Zoom:** the percentage opens the options: zoom in, zoom out, fit to screen, zoom to the selection and back to 100%, each one with its shortcut.
- **Direction:** a button switches the open level between horizontal and vertical. It writes the `direction` line.
- **Auto-arrange:** removes the hints and the direction of the open level. It asks first, and says what will be removed.
- **Code:** the icon at the top of the panel, or `Ctrl+B`, folds the code into a strip on the left, or opens it. The editor always starts with it folded. If the text has an error, the code opens by itself, because that is where the message is. The line has a `!` beside its number, and the message has an icon. The line of the selected box or connection has a bar at the left.
- **Menu:** **Open recent**, **Examples**, **Export** and **Preferences** open a submenu to the side. On narrow or touch screens, it opens in the same place, with a button to go back. The arrow keys, `Home`, `End` and `Esc` work in it. Each option has an icon, and its shortcut, if it has one, is at the right. A text that does not fit goes on in a second line.
- **Language:** the interface is in English or in Portuguese of Brazil. The first time, it follows the browser: any Portuguese gives Portuguese, and the rest gives English. **Menu > Preferences > Language** changes it at once, without losing the drawing or the undo history, and the choice stays in the browser. It covers the buttons, menus, messages, tips, shortcuts, the legend on the screen and the errors of the code. The drawing, the images, the exports, the language of the model and the command line stay in English.
- **Shortcuts:** the help icon, or the `?` key, shows the list. Every new shortcut goes in it.
- **Saving:** the drawings, the style and the theme stay in the browser. **Menu > Save model**, or **Ctrl+S**, downloads the model, with the name of the open file.
- **Image:** **Menu > Export > PNG image** saves the open level, with the style, the theme and the direction on the screen, at twice the size. The longest side goes up to 8,000 points.
- **Examples:** **Menu > Examples** has two, an e-commerce platform and a digital bank. Each one opens as a new drawing.
- **Recent drawings:** **Menu > Open recent** shows the last ten, with the open one on top. A new tab opens the last one used. Each tab remembers its own after a reload. With the same drawing in two tabs, the last change wins. An example that nobody changed does not stay in the list. Before removing the oldest, the editor asks. Undo starts over when the drawing changes.
- **Opening:** an `.arc` or `.txt` file from the computer, with **Ctrl+O**. It goes into the list as a new drawing, and the current one is still kept.

### Autocomplete in the code panel

- In the code panel, `Ctrl+Space` (or `Alt+Esc`, where `Ctrl+Space` belongs to the system) lists what fits at the cursor: kinds after `=`, names of boxes after an arrow or a position, and words at the start of a line. It filters while typing and never opens by itself. The arrows move, `Enter` or `Tab` choose, and `Esc` closes.
- Typing `sys`, `svc`, `link` or `props` alone in a line and pressing `Tab` writes the whole block, with the first text selected. The next `Tab` goes to the next text. Anywhere else, `Tab` leaves the field.
- Each choice or block is one `Ctrl+Z`.

## Excalidraw

**Menu > Export > Copy to Excalidraw** copies the open level, with editable shapes and arrows attached to the boxes. Text that sits beside an arrow, or that would cover the title of the frame in the middle of it, is loose and does not follow when you move the boxes. When it lies over its arrow, it has a background grouped with it.

## draw.io

**Menu > Export > Copy to draw.io** copies the open level, with editable shapes, arrows attached to the boxes and the boxes inside the frame, which moves them along. It is always in light colors, and there is no way back to Arc23.

- In C4 Classic, the boxes have the colors of the C4 library of draw.io. In Sketch and C4, they have those of the editor.
- In Sketch, the arrows are curved, and the straight ones stay straight. Dragging a box there draws them again. Only a long arrow, or one that goes around a box, keeps its middle where it was. In C4 and C4 Classic, they are straight, or curved with `c4Arrows`.

## Legend in the copies

The copies to Excalidraw and draw.io take the legend of the images, in English, below the drawing. Its shapes and texts can be edited, and are in one group. In draw.io with C4 Classic, it has the colors of their library.

## Command line

```
node cli.js <model or folder of models> <folder> [--style sketch|c4|c4-classic] [--theme light|dark] [--direction auto|horizontal|vertical] [--check]
node cli.js <model> --json
node cli.js <model or folder of models> <folder> --json [--check]
```

With `--json`, the model comes out as data, for a pipeline or an AI that does not know the language: in the terminal, or one `.json` for each model.

```json
{
  "format": 1,
  "title": "Payments",
  "boxes": [{ "id": "pay.api", "parent": "pay", "type": "cloudrun", "title": "Payments API", "technology": "Cloud Run", "props": { "squad": "Payments" } }],
  "links": [{ "from": "pay.api", "to": "pay.db", "label": "Reads and writes the", "protocol": "JDBC", "async": false }]
}
```

- It has the whole model, with no positions or colors. `id`, `parent`, `from` and `to` are full names. `type` is the English name of the kind. A box can also have `description`.
- Empty fields do not show. The order is that of the text, and the same model always gives the same file.
- `format` is the version of the format: new fields do not change it, and a change that breaks who reads it does.
- A model with an error writes nothing and ends with code 1. A `.json` that the tool did not make is never overwritten.

| Option | What it does |
| --- | --- |
| `--style` | Chooses the look. The default is `sketch`. To have two, generate them in different folders |
| `--theme` | Chooses the theme. The default is dark in `sketch` and light in the others |
| `--direction` | Fixes the direction. A `direction` written in the model wins |
| `--check` | Writes nothing. Fails if the images are outdated |

- One SVG per level comes out: `overview.svg`, `store.svg`, `store-orders.svg`. Each one has the title or the name of the level, the legend and, in Sketch, the embedded font.
- With a folder, every `.arc` inside it, and in the folders inside it, is converted. Each model has its own folder: `team/store.arc` goes to `<folder>/team/store/`. An error in one model writes nothing, and all the errors are shown at once. The images of a model that is gone stay, with a note.
- Each image says in words what it shows, for screen readers: the boxes, and each arrow as it is read in the model. In a page, `<img>` still needs its own `alt`.
- The command line only makes SVG. PNG is made in the editor, by the browser.
- The images are still, with no links between them.
- An error in the model or in the colors ends with code 1, which stops the pipeline.
- Images of levels that no longer exist are deleted, but only the ones the tool made.

## Colors

`colors.js` accepts `blue`, `pink`, `green`, `orange`, `red`, `purple`, `cyan`, `yellow`, `gray` or a code such as `#0a7d5c`. A code that is hard to read on the background has its tone adjusted.

The ready-made tones were picked together: the ones that show side by side can be told apart by people with any kind of color blindness. A test measures it. C4 Classic keeps the usual blues of C4. A code of your own is not checked for this.

- `sketch`: the color of each role, which are `people`, `entry`, `compute`, `data`, `messaging`, `component`, `external` and `support`.
- `c4`: the color of people, of the first detailed system, and a list for the others, in order.
- `roles`: changes the role of a kind in Sketch.
- `c4Arrows`: `'straight'`, the default, or `'curved'`, for the arrows of C4 and C4 Classic in every drawing, image and copy. The arrows between aligned boxes stay straight, and those that go around a box still go around it. **Menu > Preferences > Curved arrows in C4** changes it for the drawings, the PNG and the copies of that browser. The images of the pipeline only follow `colors.js`, so that they come out the same for everybody.

### Experiments

`experiments` turns on what is still being evaluated and may leave in another version.

- `centerArrows`: every arrow of a side leaves and arrives at its middle. The arrows between the same two boxes stay apart. The automatic layout aligns the boxes that are almost aligned, and the texts move away from the end that several arrows share. In a crowded side, a click near that end may select a neighbor arrow: click farther along it.

## Known limits

- When a box is dropped in a taken place, its neighbors are pushed, and sometimes two of them swap order.
- In very crowded diagrams, the text of an arrow may cover another one.
- Very large levels are slower. The slowest step is dropping a box: with 60 boxes in the level it takes less than half a second, and with 100, from half a second to 2 seconds, depending on how many arrows there are. Opening takes less than a second with 100. Measured in version 33, in Chromium, on one computer.
