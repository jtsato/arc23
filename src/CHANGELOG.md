# Changelog

What changed for whoever uses it, from the newest version to the oldest.

## 43

- **Free properties** of a box, such as owner or cost, in a `props` block of the text and in the Properties panel. They do not show in the drawing
- **The model in JSON:** `node cli.js <model> --json`, for pipelines and AIs
- **Manual of the language**, also as a page, in **Menu > Language manual**, and a short version to paste into an AI with a picture of an architecture
- Error messages of the text say what was expected
- **Autocomplete** in the code panel: `Ctrl+Space` or `Alt+Esc` lists what fits, and `sys`, `svc`, `link` or `props` followed by `Tab` writes a block to fill in

If you already use it, your models do not change.

## 42

Fixed after the release: in C4 and C4 Classic, the background behind a long text of an arrow now covers all of it also with the fonts of Linux. The C4 images change in the width of that background.

**Images change** where two connections share an arrow, where a text fell on the border of a frame, and in the legend of an empty level in the editor.

- Kinds of AWS and Azure, grouped by cloud in **More types**, which also finds them by the full name, such as "Amazon S3". The language has no new word
- New kinds: `managedkafka` (GCP), `nosql` and `warehouse`
- **Menu > Change cloud** takes the whole model to GCP, AWS or Azure, with one `Ctrl+Z` to undo and a list of what to check
- The team can change lines of the table of equivalences in `clouds.js`
- The toolbar has AWS and Azure, the same eleven positions in every cloud, and **Client**, with Web and Mobile. Files, Data Warehouse and NoSQL are new in it
- The texts of two connections in one arrow are apart, each one a block
- The text of an arrow no longer falls on the border of the frame when there is a clean spot
- The box of a level with nothing inside counts in the legend
- **The copy for Google Apps Script is gone**, with the `gas/` folder and `gas.js`. A project already published at Google keeps working, but gets no new versions. To build one, use version 41

If you already use it:

- **Your models** do not change, and need no new word
- **Your `colors.js`** is still valid. `clouds.js` is optional

## 41

**The images change.** If your pipeline generates them, all of them come out new once.

- The title of the frame has a band of its own, and no box enters it: at the top in Sketch, at the bottom in C4 Model and C4 Model Classic
- In Sketch, people have a color and a role of their own, **People**. They were in Entry
- In Sketch, `auth` and `identity` are now in **Support**. `armor` stays in Entry, because the traffic passes through it
- The gray of Support has another tone, so that people with color blindness can tell it from the color of people
- `c4Arrows: 'curved'` in `colors.js` gives curved arrows to C4 Model and C4 Model Classic, in every drawing. The default is `'straight'`, as before
- The copies to Excalidraw and draw.io take the legend, below the drawing, in one group
- In a short window, the least used types leave the toolbar first: at 600 px of height, **Service** or **Cloud Run** stays
- **Curved arrows in C4** is also in **Menu > Preferences**, for the screen, the PNG and the copies of that browser
- The box of a level with nothing inside reacts as the other boxes do: it can be selected, edited, connected and deleted, and it has the focus and the pulse
- In C4 Model Classic, the box of a level with nothing inside has its fill
- The line of an arrow no longer shows between the lines of its text
- In the copy to Excalidraw, no text of an arrow covers the title of the frame
- Fixed: a click on the drawing showed an outline around all of it
- Fixed: in Sketch, the title was off center when a box with no connection made the frame wider

If you already use it:

- **Your `colors.js`** is still valid. Without `people`, people are cyan
- **To keep authentication in Entry,** write `roles: { auth: 'entry', identity: 'entry' }`
- **`gray` in your `colors.js`** has the new tone, also in C4

## 40

- The toolbar has the types of a cloud. The selector above the types has **Generic** and **GCP**, and starts with the cloud that has more boxes in the drawing. The choice is kept with each drawing. The generic types are always in **More types**
- The toolbar shows only icons. The name shows beside the button, with the mouse, with the keyboard, or by holding the finger on it
- **Undo** and **Redo** are in a group of their own, below the toolbar
- In a short window, the last types leave the toolbar, one by one, and stay in **More types**. In a very low window, **Undo** and **Redo** go beside the legend
- The options of the Menu have icons, and their shortcuts are at the right
- Every button, icon, list and group on the screen follows the same sizes
- **C4 Model Classic** has an icon of its own
- With **Select**, the hand closes while a box is dragged

If you already use it:

- **Undo and Redo** left the group at the bottom right
- **The names of the tools** are no longer written in the toolbar

The images do not change.

## 39

- **Copy to draw.io** is in **Menu > Export** for everybody, with nothing to turn on
- In the copy to draw.io, C4 Classic has the colors of their C4 library, and the arrows of Sketch are curved, as in the editor
- On screen, the styles C4 and C4 Classic are now called **C4 Model** and **C4 Model Classic**. When the bar has no room, the styles show only their icons, with the name in the tip
- Over the drawing, the open hand, the closed hand, the arrow of **Select** and the magnifier have their own drawing
- A held `Esc` goes up one level only. To go up another, release it and press it again
- The digital bank example shows the outbox as in the Transactional Outbox pattern

If you already use it:

- **`drawio` in `colors.js`** has no effect anymore, and can be deleted. A file that still has it is valid
- **The command line, the address and `colors.js`** keep the names `c4` and `c4-classic`

The images do not change, except those of the digital bank example.

## 38

- A double click, with the hand or with **Select**, and `Enter` open any box, even with nothing inside, as **Details** does. Only a person or an external system with nothing inside does not open
- A level with nothing inside shows in its frame what the box shows from outside: icon, name, description and technology
- `Esc` goes up a level at once, also with **Select** on, and **Select** stays on. On the Overview, it still goes back to the hand
- The logo in the top bar goes to the Overview from any level. On the Overview, it fits the drawing to the screen. The tab of the browser has the icon too
- The panel of one box no longer says "Box" below the title
- Fixed: after a search in another level, going back with the browser showed the ring of the box, but the rest never faded

If you already use it:

- **With the hand, two clicks on a box with nothing inside** open it, where before they did nothing. One click is as before
- **With Select, one `Esc` in a level** goes up, where before the first one only went back to the hand

The images do not change.

## 37

- The focus on a box, which fades the rest and runs the pulse on its arrows, waits until the mouse stays half a second on it. Crossing a box changes nothing. With the keyboard it waits too, and the ring still shows at once
- Moving the screen, zooming, dragging a box, connecting, changing the text or changing level ends the focus. It only comes back after the mouse moves again
- Holding the right or the middle button and dragging moves the screen with any tool, and changes neither the tool nor the selection. A click with them does nothing

If you already use it:

- **The menu of the browser** no longer opens with the right button over the drawing. In the code and in the fields, it is as before
- **`Ctrl` and click** is the right button only on a Mac. On Windows and Linux, it is a normal click

The images do not change.

## 36

- A pulse of light runs along the arrows of the box under the mouse or in focus, from the origin to the tip, in place of the dots
- With the hand, one click anywhere on a box with something inside opens it. The magnifier shows over the whole box. A double click still enters only one level
- Entering and leaving a level is an animation of 0.7 second both ways. Any click or key ends it at once
- The arrow keys go to the closest box on that side, linked or not
- `G` lists the boxes connected to the one in focus, to go to one of them
- In **More types**, the first result is marked, the arrow keys go through the results, and `Enter` adds the marked one
- The panel is always called **Properties**, with what is selected below

If you already use it:

- **`Enter` on a box** now opens it. Its properties are in `Ctrl+Enter`. The space bar does the same as `Enter`
- **With the hand, a click on a box** opens it, where before only a double click did. With **Select**, nothing changes

The images do not change.

## 35

What the color says now also shows as a word, an icon or a line.

In the images:

- In C4 and C4 Classic, an external system says `[External System]` instead of `[Software System]`
- In Sketch, the legend shows the icons of each color, up to three
- In Sketch, the legend has a dashed line, **Asynchronous**, when the drawing has an asynchronous arrow. **Messaging** only shows when there are boxes of that kind

In the editor:

- In the code, a line with an error has a `!` beside its number, and the selected line has a bar at the left. The message below has an icon when it is an error or a warning
- The tool in use has a bar at the left, or below it on narrow screens. So does the marked result of the search
- Around a box, a solid outline means selected, a double one means found by the search, and a dashed one is where the new connection starts

If you already use it:

- **Images in every style:** the texts above change, and the boxes and arrows stay where they were. Generate all the images again and commit them. Until then, a pipeline that runs with `--check` fails

## 34

- The editor is also in Portuguese. The first time, it follows the language of the browser: Portuguese if the browser is in Portuguese, and English in all the other cases. **Menu > Preferences > Language** changes it at once, and the browser keeps the choice
- With the editor in Portuguese, the search in **More types** finds a type by its name in Portuguese, in English or in the code
- In the list of shortcuts, the keys no longer leave their column when the text takes two lines

Only the screen changes. The language of the model, the command line and the images, with their legend, stay in English.

## 33

- Dropping a box in a large level is fast. With 60 boxes in the level it took up to half a minute, and now takes less than half a second. With 100, it takes up to about 2 seconds
- Opening a large level is faster too: with 100 boxes, less than a second

The positions, the text and the images are the same as before.

## 32

- In C4 and C4 Classic, the arrow between two aligned boxes is straight, even when several arrows share the side. The others spread around it
- The Menu is shorter, with submenus: **Open recent**, **Examples**, **Export** and **Preferences**
- The search has a magnifier in the top bar, besides `Ctrl+K`
- The dots along the arrows only show with the mouse or the keyboard, and stop while something is selected or being dragged. **Menu > Preferences > Animate arrows** turns them on or off
- The keyboard goes through the diagram: `Tab` goes through the boxes, the arrow keys go to the linked ones, and `Enter` opens the panel
- The focus always shows, in the buttons, the boxes and the panel

If you already use it:

- **Images in C4 and C4 Classic:** some arrows change place. The boxes do not. Generate the images again and commit them. Until then, a pipeline that runs with `--check` fails. Sketch does not change
- **New names in the Menu:** **Start a new one** is now **New**, **Recent** is **Open recent**, **Download model** is **Save model**, and **Download as PNG** is **Export > PNG image**. The two copies, to Excalidraw and of the model code, are also in **Export**

## 31.2

- The two examples of the Menu have new positions for the boxes
- Whoever had opened one of the examples of version 31 and changed nothing no longer keeps the old one in **Recent**
- The README is at the root of the repository, with the link to the editor

If you already use it:

- **Pipelines on GitHub:** `ci/github-actions.yml` has each step pinned to an exact version. The one you already copied still works. To have the new one, copy it again

## 31.1

- The pipeline of the repository runs with the folders as they are there, `src` and `tests`. Nothing changes in the editor or in the images

## 31

- **Details** takes the place of **Detail its contents**. It opens the inside of the box empty, and nothing shows up there by itself. Before, it created a component, which came back every time after being deleted
- No arrow goes over the title of the frame anymore, in any direction
- When you point to a box, or select it, little dots run along its arrows and show the direction of each connection
- **Download as PNG**, in the Menu, saves the open level as an image
- Two examples in the Menu: an e-commerce platform and a digital bank
- The command line takes a folder of models, and draws all of them at once
- The images say in words what they show, for screen readers
- New tones for the ready-made colors. People with color blindness can tell apart the ones that show side by side. Blue is still blue, and green is still green
- Experiment: **Copy to draw.io**, in the Menu. It comes off. To turn it on, change `drawio` to `true` in `colors.js`
- The repository has its own pipeline, in `.github/`, which runs the tests, draws the examples and, with GitHub Pages turned on, publishes the editor

If you already use it:

- **Every image changes**, because of the new tones and of the text for screen readers. Generate them again and commit. A pipeline with `--check` fails until then
- **Pipelines on GitHub:** copy `ci/github-actions.yml` again. GitHub no longer runs the old versions of the steps it used
- A color of your own, written as a code such as `#0a7d5c`, stays as it is
- To try the experiments, copy the `experiments` block from the new `colors.js` to yours

## 30

- Experiment: every arrow of a side leaves and arrives at its middle, like a tree, and a box right below another gets a straight arrow. Boxes that were almost aligned become aligned. It comes off. To turn it on, change `centerArrows` to `true` in `colors.js`

If you already use it: nothing changes in the images. To try the experiment, copy the `experiments` block from the new `colors.js` to yours.

## 29

- The editor starts with the code folded, and the diagram takes the whole screen. The icon on the left, or `Ctrl+B`, opens it. If the text has an error, it opens by itself
- New example: an e-commerce platform, with a storefront, an API gateway, IAM and a data warehouse
- The message of an error in the text no longer goes away when the screen changes size

If you already use it: the example you never changed gives way to the new one. Your own drawings stay as they are.

## 28

- Everything is in English now: file names, code, tests, documentation, examples and pipelines. Old models, also with the Portuguese keywords, open as before
- Moving an outer box next to another outer box no longer pushes the inner boxes out of the frame
- A box can be dropped on any empty corner of a level. Before, the outline did not show in a spot with no neighbors
- With **Select** on, holding the space bar gives the hand. With the hand, the space bar no longer opens the properties of the clicked box
- Moving the screen or zooming while a level opens no longer interrupts the opening
- After deleting the last box inside another, the address of the page also goes back to the level above
- The code is split into small files, in `src/`. The editor still opens with a double-click

If you already use it:

- Replace the whole folder and keep your `colors.js`. The page now needs the `src/` folder next to it
- **Pipelines:** the images now go to `docs/diagrams`, and the GitLab token is called `DIAGRAMS_TOKEN`. Before, they were `docs/diagramas` and `DIAGRAMAS_TOKEN`. Rename the folder and the variable, or keep the old names in your copy of the file. On GitHub, delete the old `diagramas.yml` when you add the new one
- The images do not change, except where outer boxes were over the frame

## 27

- The drawing stays in the middle when a change rearranges the boxes. Before, reversing an arrow could leave everything off the screen
- **Recent**, in the Menu, keeps the last ten drawings. Starting another one or opening a file does not delete the current one, and two tabs no longer overwrite each other
- A new box takes a free spot, without moving the others or widening the frame for no reason
- Connecting a part that was already linked through the whole system completes the existing connection, instead of leaving both in the text
- In C4, the arrow that links a person is now straight
- **Auto-arrange** asks first
- The zoom percentage opens five options, with their shortcuts
- **C4 Classic** and dark C4 are part of the product, and Classic also has a dark theme
- Fewer arrow texts over each other
- The **Reverse** button always has its own step in Undo
- Opening files no longer offers the old extension
- README rewritten for whoever uses it, and the development part in `CONTRIBUTING.md`
- The pipelines accept the theme, in `THEME`

If you already use it: C4 images with people change the first time they are generated. The `experiments` block of `colors.js` can go.

## 26

- Light theme in the Sketch style, for light documents and printing. In the editor, the sun or the moon switches it. On the command line, `--theme light`
- Experiment: C4 in the dark theme. It comes off. Turn it on in `colors.js`

If you already use it: nothing changes in the images already generated. Sketch stays dark if you do not choose.

## 25

- Selecting several boxes, with `Shift` and click or by drawing a rectangle with **Select** on
- Copying and pasting boxes with `Ctrl+C` and `Ctrl+V`, with their contents and the connections between them, also from one diagram to another
- Finding a box in any level, with `Ctrl+K`
- Experiment: **C4 Classic** style, with the blues of older C4 diagrams. It comes off. Turn it on in `colors.js`
- The name of the legend no longer touches the first color when the colors take two lines

If you already use it: with **Select** on, dragging the background now selects boxes. To move the screen, go back to the hand. Your `colors.js` is still valid without changes. To turn an experiment on, copy the `experiments` block from the new one.

## 24

- The editor opens with the hand, which only moves the screen. To select or move boxes, turn **Select** on
- Putting a box in a system from the Overview, by dropping it in the middle. Before, that only changed the position
- A connection to the whole system shows inside it, with the arrow at the border of the frame, and also in the images. The message that asked for details is gone
- Button to switch the level between horizontal and vertical
- List of shortcuts, in the help icon or with the `?` key
- The code folds to the left, with the icon or with `Ctrl+B`
- Menu in an icon on the left, path of levels that looks like links, and icons in **Sketch** and **C4**
- The legend is always open, below the toolbar, with the name **Legend**
- **Mobile** in the toolbar, which is shorter on laptop screens
- The dialogs are readable in the dark theme. Before, light letters were on a white background

If you already use it: images of levels with a connection to the whole system change the first time they are generated.

## 23

- Browser tests, in the separate `arc23-tests` folder
- A very long arrow text no longer touches the boxes or leaves the image

## 22

- New name: Arc23, in the folder, the page, the pipelines and the documentation
- Dragging became precise: the box stops where the outline showed, and taking a box out of the system does not change the order of the others
- Opening an `.arc` file from the computer
- `gas/` folder, with the editor ready for Google Apps Script
- In the legend of Sketch, "Messages and events" became "Messaging"
- Copying also works when the page is inside another site

If you already use it: the folder changed from `niveis` to `arc23`. Adjust the paths in your pipeline and keep your `colors.js`. Old images are updated by themselves.

## 21

- Moving the end of an arrow, by dragging or in the panel
- Documentation split into README, SPEC, ADRs, ROADMAP and CHANGELOG
- MIT license

## 20

- A box linked only to the whole system shows faded inside it, to be linked to the right component

## 19

- The technology field is called Technology in every box, and the GCP product is not repeated

## 18

- The frame grows when a box is dragged to the edge, on all four sides
- Auto-arrange puts a level back in the automatic layout
- Moving a box no longer takes along the ones that depended on it
- When a box leaves the system, whatever is linked to it still shows
- Interface in English
- `.arc` extension
- Sketch with a frame without background and a white title in the center
- The owner field left the panel

## 17

- Changing the owner of a box, with its connections and contents
- Straight boxes in Sketch
- Texts of arrows that go both ways are no longer over each other

## 16

- Labels, title and legend of C4 in English

## 15

- Language in English. The Portuguese keywords are still accepted

## 14

- Dragging boxes, with arrows that change side
- Fewer crossings between arrows
- Ctrl+S downloads the model
- The GCP frame is gone

## 13

- Team colors in a file, with a legend

## Before 13

- Text model with navigable levels
- Editor with toolbar, panel, undo and redo
- Colored C4 style and Sketch style
- Generic kinds and 28 GCP services
- Copy to Excalidraw
- Command line and pipelines for GitHub and GitLab
