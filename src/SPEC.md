# Specification

What the product does. The reasons are in [ADRs.md](ADRs.md).

## Language

The words, kinds and errors of the `.arc` files are in the [manual](LANGUAGE.md), with a [page](LANGUAGE.html) made from it and a [short version for an AI](LANGUAGE-AI.md). **Menu > Language manual** opens the page.

- A name is looked up in the block of the line, then in each outer block up to the top, never in a block beside or inside it. A box of another block is reached by its path, such as `transfers.api`, whose first name is looked up the same way. This holds for arrows and positions. The error says that the name is not in that block and suggests up to three paths that work from the line.
- An error shows the line number. The editor keeps the last valid drawing.
- A box can be called `metadata`, and a box with only metadata is still empty.

## Changing clouds

**Menu > Change the cloud of the drawing** takes every level to **Cloud-agnostic**, **AWS**, **Azure** or **GCP**, rewriting only the kind of each box. One `Ctrl+Z` undoes it. Off with nothing to change or with an error in the text. The toolbar passes to that cloud.

- The change goes through a neutral concept. Exact pairs come back to the same kind. An approximate one may come back as another and is listed, as is a line of the team that does not come back. It is not listed when the box already named that product, by its short or full name.
- The generic `gateway`, `service`, `worker`, `function`, `auth`, `database`, `cache`, `files`, `nosql`, `warehouse`, `queue`, `streaming` and `ai` also change. The others never do.
- In `service`, `worker` and `function`, a written technology is usually the language: the box changes and keeps it. If it is exactly a cloud product of that kind, by short or full name, the name is removed. Another cloud product, such as GKE in a `service`, keeps the box, which is listed. In the other generic kinds, any written technology keeps the box, which is listed, unless it is exactly the name, short or full, of the product of destination: then the box changes.
- Between two clouds, a technology that is exactly the name of the product the box leaves, or of the one it becomes, is removed. A box that becomes generic, for want of a product in that cloud, takes that name.
- To **Cloud-agnostic**, each product becomes the generic type of its concept, and the technology stays. If it is exactly the name of a product, short or full, of any cloud, the box is listed, and **Change anyway** and **Change all** remove that name. The way back is not exact: `eks`, `ec2` and `fargate` become `service`, and `service` becomes `fargate`. The panel says so, and lists each box that would come back as another type, with that type. With none of these, there is only the notice. A box of a cloud outside the table stays.
- A notice says how many boxes changed. With something to check, a panel stays in a corner, without locking the screen: one line per box, with the reason; a click goes to the box. A box held by its technology has **Change anyway**, which removes the technology, and **Keep**. **Change all**, above the list, does it for every box that waits for an answer, in one step of undo. The second click of a double click on these buttons does nothing. **Properties** closes when the panel opens. A drawing fitted to the screen fits to what the panel leaves free, also at another level, and to the whole screen again when it closes; one that the person moved stays, and so does any with less than 80 px free. The panel closes with another drawing, or when the change is undone.

The team changes a line of the table in the optional `clouds.js`, beside `colors.js`. A wrong line warns and is ignored, also in the command line. A file that is not valid JavaScript behaves as a broken `colors.js`.

## Levels

- The **Overview** shows the top of the model. Each box with something inside has its own level, with a frame; outside it are the boxes linked to something inside.
- **System Landscape:** with two or more `system` at the top, the Overview has a frame around the company, named after the title of the diagram. Systems, `staff` and loose boxes are inside; `person` and `external` are outside. Without a title, the frame has no name. Sketch shows only the name; the C4 styles add `[Enterprise]`, in a neutral color, and the title of the level is **System Landscape**. With one system there is no frame, and the level is the System Context. A loose box does not count to reach two.
- **`staff`** is a person who works in the company, whatever the contract. It is drawn like a `person`, and follows the same rules, except for its side of the frame.
- In the editor, an empty box can also be open, except people and external systems. It shows the box and its neighbors. The command line does not generate a separate image of an empty level.
- The title of the frame has its own band, at the top in Sketch and at the bottom in C4. No box enters it. An arrow can cross it, and the title stays clear of arrows. A narrow frame grows to one side to make room, up to three times its width. A name that does not fit breaks into lines, between words, and a word only when it does not fit alone; the band grows with the lines. The title of the drawing in the images breaks in the same way.
- An arrow to the inside of a box also shows in the levels above, linked to the box that contains it. Each connection between the same two visible boxes has its own arrow, sentence and protocol, even when three or more connections share the pair. Arrows run side by side, grouped by direction and in source order within each direction. Changing a protocol or switching between synchronous and asynchronous keeps that order. Each arrow can be selected and edited separately. Images and editable copies keep the separate arrows.
- A text that would fall on the border of the frame goes to one side, outside if there is a clean spot, else inside, else it stays.
- A loose box at the top, not a person, staff, system or external, also shows what it talks to.
- A box with no connection or position takes a free spot without moving the others. The frame only grows when there is no room.
- A connection to the whole system shows inside it with the arrow at the border of the frame, also in images and copies.

## Position

Boxes arrange themselves, horizontally or vertically, whichever fits better. With position hints, the other boxes make room.

- Arrows leave from the side that faces the other box and go around the ones in the way, never behind a box. One that runs along the border of the frame keeps 12 px from it when there is room.
- In C4 and C4 Classic, the arrow between two aligned boxes is straight, through the middle, and the others of that side spread around it. Several between the same two aligned boxes are straight and parallel.
- A hint never takes a box out of the frame or into it. An outer box that would land on the frame or on another outer box goes to the nearest free place.
- In the landscape, a position between a box inside and one outside keeps the row or the column, and never crosses the frame. An inside box placed by an outer one is read the other way around. The panel says what is drawn, and the text changes only with the next position changed there.
- Two or more outer boxes on the same side of the frame, at the same distance from it, stay together with the normal gap, in the middle of the side, in the order of what they connect to. An outer box and the ones placed beside it by hints move as one. If that adds a crossing, spoils a text or makes the frame grow more than 30 px on a side, they go to the middle of what they connect to, and if that does too, each one goes to its own place. An outer box placed beside an inner one keeps its place, and the others leave it free.
- Contradicting hints give an error with the line numbers.

## Styles

**C4:** white background, straight arrows (or curved with `c4Arrows`), one shape per kind and one color per owner. The label depends on where the box is:

| Where | Label |
| --- | --- |
| Top of the model | `[Software System]` |
| External system, anywhere | `[External System]` |
| Inside a system | `[Container: technology]` |
| Inside a container | `[Component: technology]` |
| Person or staff, anywhere | `[Person]` |
| Frame of the company | `[Enterprise]` |

**Sketch:** handwriting, curved arrows, one icon per kind and one color per role. The title of a box keeps its size and breaks into up to three lines, between words, and a word only when it does not fit alone; one that needs more ends in an ellipsis. Right below the title, a box always shows its technology, in one line that ends in an ellipsis when it does not fit; then up to two lines of the description, only the ones that fit. When space is short, the title comes first, then the technology, then the description. An empty text leaves no line. A box with a title of three lines, a technology and parts inside has a smaller icon. The legend has one 20 px icon per role, in the role's color, chosen from the first kind present in the fixed legend order. Support uses a lifebuoy when its kinds have different icons. A dashed line, **Asynchronous**, appears when there is such an arrow, in its color. The frame has a minimum margin of 36 on each side and repeats a dash of 12 and a gap of 7, all in SVG user units before zoom. Its gray (`#777777`) has at least 3:1 contrast against both backgrounds (4.48:1 on white and 4.18:1 on `#121212`). The draw.io copy uses the same dash and gap. Excalidraw uses its native dashed stroke. Icon colors follow the theme, on screen and in images. Copies use the same light colors as their own boxes, independent of the drawing theme.

**Titles in C4 and C4 Classic:** a title that does not fit in two lines takes the largest letters that show it whole in up to three. The type and at least one line of the description stay. Only a title too long even for the smallest letters, 10 px, ends in an ellipsis. The box keeps its size.

**C4 Classic:** to match older diagrams. The C4 shapes, filled, in blue by level (person, system, container, component) and gray for what is external, except that a container that is a service, or a cloud product that runs one, is a hexagon. Every box has a white outline. The copy to draw.io keeps its own shapes. Its legend, titled **Legend**, is five bands of color with the name inside, always all five at any level: **Person**, **Software System**, **Container**, **Component** and **External System**. The band and its text have the colors of the box; the text is bold and large, for a contrast of at least 3. On screen it is in the language of the editor, never covers a box or a button, and has the bands side by side, at the right of its title, in more than one row only when the width asks for it. In the images and in the copy to Excalidraw it is at the right of the drawing, from its top, with the bands stacked, and the title of the level stays below the drawing. It covers nothing, and the image grows to the side.

- On screen they are **Sketch**, **C4 Model** and **C4 Model Classic**; in the command line, the address and `colors.js`, `sketch`, `c4` and `c4-classic`. A narrow bar keeps the name of the drawing and the path of the levels, then the style names, then the logo. Without names, the styles show icons, with the name in the tip.
- Each style has a light and a dark theme, and all start light, also in the command line. Only colors change. In the editor the theme is one for the whole tool (code, bars, menus, panels, legend, windows, messages and drawing): the sun or the moon switches it, the browser remembers it for the three styles, and the theme of the system is not followed. High contrast of the system still works. The copy to Excalidraw is the same in both.
- What the tool writes in the drawing is in English, whatever the language of the editor, except what invites to click, as **Open: 3 parts**, which follows the language of the screen. The images, the copies and the command line do not have it. The texts of the model stay as written.
- No information depends only on color, in the drawing or in the editor: it also has a word, an icon or a kind of line.

## Editor

Everything done in the diagram becomes text, and can be undone.

### Tools and selection

- **Select:** how the editor opens, with its button marked in the toolbar. `V` or its button. A click opens the properties, a double click or one click on the text **Open** opens the box, dragging moves it. Adding a box or connection turns it on.
- **Hand:** `H` or its button. Dragging moves the screen, even over a box. One click on a box with something inside opens it (the magnifier shows it); on any other, two clicks. The second click of a double click on such a box is ignored, so it never enters two levels.
- **The tool to go back to:** **Select** or, where the main pointer is the finger, the hand, which is then also how the editor opens. The editor goes back to it on opening another drawing, with `Esc` on the Overview or in **Connect**, and when the active tool is chosen again, by its button or key. Choosing **Select** again keeps the selection. A pointer that changes with the page open does not change the tool in use, only this one.
- **Space bar:** held, gives the hand; released, goes back to the previous tool with the same selection. A tool chosen while it is held stays. While held, a click opens no box. With the focus on a box, it does what `Enter` does.
- **Right or middle button:** dragging moves the screen, with any tool, from any point, changing neither tool nor selection. A click does nothing. On a Mac, `Ctrl` and click is the right button. The browser menu does not open over the drawing, except by the keyboard.
- **Two fingers:** zoom until they lift, with **Hand** or **Select**, on the background or on a box, which stays where it is.
- **Several boxes:** `Shift` and click adds or removes. With **Select**, dragging the background selects the boxes whose center is in the rectangle. `Delete` deletes all. Dragging moves only the box under the pointer.
- **Copy and paste:** `Ctrl+C` copies the selected boxes as model text, with their contents and only the connections between them. `Ctrl+V` pastes in the open level, of this or another diagram. Repeated names get a number. People and external systems go to the Overview. Hints between the copied boxes are left out. In the code, copy and paste are those of the text.
- **Outlines:** solid for selected, double for found by the search or marked in the `G` list, dashed for where a new connection starts. The search mark ends with a selection, a connection started or a click on the drawing.
- **Active tool:** has a bar at the left, or below it on narrow screens.
- **Cursors:** over the drawing, the editor draws the open and closed hand, the **Select** arrow and the magnifier, with those of the system in reserve. They ignore the cursor size and color of the system. All others are those of the system.

### Moving around

- **Search:** `Ctrl+K`, or the magnifier in the top bar, looks in every level by title, name, description and technology, ignoring accents. A result opens its level, highlights the box in the middle and gives it the focus, so `Enter` opens it. From code only, search reveals the drawing alongside the code.
- **Trail:** the diagram title opens the Overview; the following steps show the open path. A level with eligible siblings has a menu to switch between them, in model order. The chosen level opens fitted to the screen, with the same movement as entering by its box, and the focus stays in the small arrow of the trail. The menus and the style selector work with the keyboard.
- **Details:** in the panel of an empty box, opens its level (also a double click or `Enter`). People and external systems do not open. Opening writes nothing. The center box keeps the color, icon and border seen from outside. There is no frame or empty-level message. Each connection reaches the box itself and keeps its direction, sentence, protocol and message style. The box counts in the legend and supports selection, editing, connections, deletion, focus and pulse. It cannot be dragged, and **Position** belongs to the level above. Deleting the box goes up one level. Adding the first child shows the normal frame. Deleting the last child restores the box and keeps the level open.
- **Component contents:** opening a component shows its connections. The drawing editor refuses to create, paste or move boxes into a component. This follows the depth of the box (see [decision 5](ADRs.md)), independently of its kind. The language still accepts deeper nesting. Existing children remain visible and editable. Pasting a group that would put a child in a component leaves the whole drawing unchanged. Moving a group with older, deeper nesting is allowed only when it reduces that depth and the new parent can take children.
- **Esc:** closes what is open, leaves **Connect** or clears the selection; else goes up a level, keeping the tool. On the Overview, goes back to **Select**, or to the hand on touch. Held down, goes up one level only and keeps the tool.
- **Logo:** goes to the Overview (the Back button of the browser undoes it); there, it fits the drawing to the screen. It hides when the name and the path need the room. It is `src/assets/logo.svg`, embedded in the page, in the bar and in the tab icon.
- **Entering and leaving a level:** two stages, 335 and 365 ms, both ways, also through several levels. Any click, key or wheel turn arrives at once. No animation with reduced motion, or to a system not on the screen.
- **Center:** when a change rearranges the boxes, the drawing goes back to the middle of the free area. Editing a field that moves nothing keeps the screen still.
- **Zoom:** the percentage opens zoom in, zoom out, fit to screen, zoom to selection and 100%, with their shortcuts. In code only, `Ctrl` (or `Cmd`) with plus, minus and 0 belongs to the browser, which changes the size of the page, and the screen stays in code only. `Shift+1` and `Shift+2` still reveal the drawing.

### Keyboard

`Tab` goes through the boxes of the level. The focus always shows.

- An arrow key goes to the closest box on that side, linked or not, aligned ones first. A diagonal one counts from half a box height ahead. In a tie, the higher, then the more to the left. With none, the focus stays.
- `Enter` opens the box and focuses the first box inside, or the box of the level while empty. On an empty person or external system, it only says so. `Esc` goes back, focusing the box left. With **Connect**, `Enter` chooses both ends.
- `Ctrl+Enter` opens the properties. Closing the panel with the focus in it, by `Esc` or its button, puts the focus on its box: for a new box, that box; for an arrow, its source, or the other end when it leaves from the whole system; for several boxes, the last one chosen. On a narrow screen the drawing comes back, still showing that box.
- **In a field of the properties:** `Enter` confirms and closes the panel. `Esc` brings the field back to what it had when the person got to it, in the text, the drawing and the undo steps, and closes. What was finished in other fields stays, and so does a choice already made in a list or in the checkbox. An open list takes the key first. `Shift+Enter` breaks the line in the description until the panel is made again, as when it closes or the type changes: the text keeps a space. Composing a letter or holding the key does neither.
- `G` lists the boxes connected to it in this level, where its connections go first, then where they come from, without those of the system frame. `Enter` goes to the marked one, `Ctrl+Enter` or the button under the list edits its connection, `Esc` closes. Closing the properties goes back to the box of the list. When the row has more than one arrow, the panel offers the connections of all of them.
- `A` opens **More types**, ready to search, and `Esc` gives the focus back.
- The help icon, or `?`, lists the shortcuts, in one to three columns, by the width of the window. Where the main pointer is the finger, it starts with the gestures (tap, double tap, hold, drag and pinch), and the messages name **Undo** instead of the keys. Both follow the pointer while the page is open.

**Names for voice and screen readers:** the name of a box is its whole title, a comma and the other texts seen in it, in their order. The name of the zoom button has its percentage.

### Focus and arrows in motion

- **Focus on a box:** 500 ms of the mouse or the keyboard ring on a box fades what is not connected to it and runs the pulse on its arrows, until it leaves. Moving or zooming the screen, dragging, connecting, changing level or redrawing (as when typing) cancel it, and the wait restarts when the mouse moves. A box chosen in the search, or that gets the focus back from the panel, does not get it by itself. The `G` list does not wait.
- **Texts of a small drawing:** below 50% of zoom, and at any zoom for a title or a technology that is cut in Sketch, the focus on a box also shows a label in normal size with its title, technology and description. The pointer can go over it, `Esc` closes it and does nothing else, and it never leaves the canvas. The wheel over it zooms the drawing; over a text taller than the label it only scrolls the text, and zooms with `Ctrl`. It does not show on touch, with a list open or with something selected, and a screen reader does not hear it, as the name of the box has its texts.
- **Arrows in motion:** a pulse of light runs from origin to tip along all arrows of the box in focus. It stops while something is selected or dragged, and touch does not start it. **Menu > Preferences > Animate arrows** turns it on or off, remembered in the browser; before that, it follows the animation setting of the system. It is not in the images or in high contrast mode.

### Changing the diagram

- **Toolbar:** icons only, **Select**, **Hand** and **Connect** first. It is a single stop of `Tab`, at the last button used; the arrow keys, `Home` and `End` go through the buttons. A type that leaves for lack of room gives its focus to **More types**. Mouse or keyboard focus shows the name and shortcut beside the button; on touch, holding shows the name and adds nothing. `Esc` closes the name and still does its usual action.
- **Cloud:** the selector, named "Toolbar types: AWS", switches the toolbar types to **AWS**, **Azure** or **GCP**, each in the place of the generic type it matches. Its button has the name and the border in the color of the cloud, or a simple cloud with a gray border in **Cloud-agnostic**. It opens the clouds side by side, under the title "Types for new boxes", each with its short name and color; the active one has a thicker border, and the full name is in the tip. All four arrows, `Home` and `End` go through the row, `Enter` chooses, and `Esc` goes back to the button. The eleven type buttons keep their positions in the four options: Person, System, Client, Service, Database, Queue, API Gateway, Files, Data Warehouse, NoSQL, External. **Client** opens a row with **Web** and **App**, each with its icon and its name. None is marked, as it keeps no last choice. It starts with the cloud most used in the drawing, or **Cloud-agnostic**, and does not change while drawing. A choice stays with that drawing in the browser, outside the model and the undo history. **More types** has every type, the chosen cloud first. With `A` pressed in an open menu, `Esc` goes back to the button of that menu. When the person changes to another cloud, here or in the Menu, a band of light goes along the types in 620 ms. As it passes, each old icon goes 16 px down and out in 150 ms, and the new one comes from 16 px above in 420 ms, larger and in the color of the cloud for a moment. Up to four stars show on the way, and it all takes 1.02 s. The buttons are those of the new cloud from the start, and at the end every icon has its normal color. With reduced motion nothing moves: the new icons show in the color of the cloud and go back to normal in 700 ms. In high contrast there is no light, star or color. Opening a drawing, changing the language or choosing the same cloud moves nothing.
- **Box type:** in **Properties**, the groups of types follow the order of **More types**, with the cloud chosen in the toolbar first. With **Cloud-agnostic**, the generic types come first. Changing the cloud reorders the open list without changing the type, the code or what is being typed in the other fields.
- **Room on screen:** in a low window, types move to **More types** one by one, from **NoSQL** up to **Client**, then **System**, **Person** and last **External**. On a narrow screen, **NoSQL** up to **Queue** leave first, then **External**, **Client**, **Person**, **System**, **Database** and last **Service**. Where up to 14 px of height are missing in a wide window, the spacing of the toolbar shrinks first and no type leaves. **Hand**, **Select**, **Connect**, the cloud, **More types**, **Undo** and **Redo** never leave. In a very low or narrow window, **Undo** and **Redo** are in the row of the legend.
- **Sizes:** buttons of 40 px and icons of 20 px on a grid of 8, set at the top of `base.css`.
- **Undo and Redo:** a group below the toolbar. They take away the message of the change before.
- **Messages:** in the top right corner of the drawing, at the left of **Properties** and of the panel of Change cloud, or below the toolbar on a narrow screen. Each has the icon of its type: information, tip, done, warning or error. It takes one line, and more only when it would cover the toolbar. It leaves after 8 seconds, waits with the pointer or the focus on it, and its X closes it at once. The ones of **Connect** stay until it ends. During a drag there is no X, and the message does not take the pointer.
- **Adding:** from the toolbar. In **More types**, the first search result is marked, arrows change it and `Enter` adds it. People and external systems go to the Overview. A new or retitled box takes the next free code name when its own would hide or take an arrow or a position.
- **Names the editor writes:** connecting, moving, renaming, pasting and placing write the path of a box of another block. An arrow that can no longer be written in its block goes to the top of the model; when a connection or a position could not name its box, the change is refused and says which names to change.
- **Connecting:** with **Connect**, click the two boxes or drag from one to the other. If a synchronous connection with no sentence already goes from one to the other, Connect selects it, with the cursor in the sentence, and writes nothing.
- **Moving:** by dragging. An outline shows the destination, and the editor writes the hint. A gray dashed outline marks the place that the box left; dropping it with its middle inside the outline writes nothing and adds no undo step. Only an outer box more than 30 units off still goes to a slot that is clearly nearer. A box goes beside another or to an empty spot where a row crosses a column. The others keep their order; if one hint is not enough, it writes as few others as possible. The room left may close. **Position** in the panel does the same. In the level of an empty box, the automatic place of an outer box is a destination too: dropping there removes its hint, and `direction` stays if removing it would turn the drawing.
- **New row or column:** drag to the edge of the frame, which grows on all four sides.
- **Changing owner:** drag well outside the frame, or from outside to inside. Dropping in the middle of a system, or of a box with something inside, also puts the box in it, which turns orange before the drop. Contents and connections go along, and the boxes that stay keep their order. People do not enter systems. In the landscape, a person or an external system dropped in the frame goes back, with a message, and a box dragged out of the frame stays inside, and the frame grows.
- **Detailing a connection to the whole system:** connect a part to the same target, and the existing connection names the part, keeping sentence and protocol. Or drag the arrow end from the frame to the inner box, or use **Connected to** in the panel. In **From** and **To**, the option with **(whole)** goes back.
- **Moving the end of an arrow:** drag one of the circles, or use **From** and **To**. Inside a system, one end has to be inside. After changing **From** or **To**, the focus stays in that field, and `Esc` goes back to the box.
- **Direction:** switches the open level between horizontal and vertical and turns all its positions, including manual ones. It swaps `below` with `right-of`, `above` with `left-of` and `own-column` with `own-row`. Two clicks restore the positions and direction. If the level had no `direction` line, it keeps the new line. In a box with nothing inside, the first position or direction writes its block. One undo reverses one click.
- **Auto-arrange:** positions loose boxes in the open level in the direction shown on screen and writes that direction in the text. It keeps manual positions and comments. Horizontally it favors a straight flow from left to right, with people on the left and asynchronous destinations below. Vertically the flow runs from top to bottom, with people above and asynchronous destinations on the right. In both directions it favors short connections with few crossings. The same input gives the same result. One undo restores the previous text.
- **Clear positions:** removes the hints and the direction of the open level at once, and says how many positions it removed and if the direction went too. One undo brings all back. A block left empty goes away. With 960 px or less for the drawing, Auto-arrange is an icon. Clear positions is one at any width where its name would make the legend taller or leave no room for undo and redo. Both keep their names for the voice and in the tip.
- **Properties on a narrow screen:** the panel is at the bottom, and the drawing moves with it, with the same zoom, only as much as needed to show what is being edited: the box, the arrow (its text, if it does not fit whole) or, of several boxes that do not fit, the last one chosen. Closing the panel brings the drawing back, unless the person moved or zoomed the screen meanwhile. If the tool fitted the drawing again meanwhile, it comes back to that fit. **Undo** and the zoom stay covered while the panel is open. Where less than a box is left, its top shows.
- **Metadata:** this section of **Properties** lists keys and values in compact rows. Open one row to edit its key or values, add a value or delete the key; add a row for a new key. Accents and spaces of a key are corrected, with a message. A key that cannot be corrected, or that already exists, is not written: it waits in its field with the error under it, also with the row closed, until it is right or another drawing is opened. `Enter` and `Esc` follow the rule of the properties, but `Enter` leaves the panel open when the key has an error, was just corrected or is missing. Deleting the last key removes the block. Metadata goes with the box when copied, pasted, moved or changed of kind.

### Code panel

The top bar offers drawing only, drawing and code, and code only. On first opening, wide screens start with drawing and code, and narrow screens with drawing only. An explicit choice is remembered. In the split view the code initially takes 40% of the width, up to 800 px; dragging the divider changes it and remembers the width. When the divider or the window changes the room of the drawing, a fitted drawing is fitted again, and one that the person moved or zoomed keeps its zoom and what is in the middle. A fitted drawing leaves 8 px around it, more where the ring of the focus needs it and less when it is seen from far, and goes up to 150%; it has no smallest zoom, as the whole level always shows. On narrow screens the panes stack. `Ctrl+B` switches between drawing only and drawing with code. The drawing follows the text 250 ms after the last key. An error shows after 500 ms without typing: the message below the code, and the line in red. The line with the cursor is not red, and turns red as soon as the cursor leaves it, if it is still wrong. The mark of another line stays while typing and follows its line; when the first error moves, mark and message change together, after the pause. A screen reader hears an error once. In drawing-only mode an error opens drawing and code, after the same pause; in code-only mode it keeps code-only. What is done with a text just typed (a click, a drag, a copy, an image, the change of cloud) draws it first; with an error in the text, copies and images have the last valid drawing. The error has a `!` beside the line number and an icon on the message. The line of the selected box or connection has a bar.

- **Autocomplete:** `Ctrl+Space` (or `Alt+Esc`, where the system takes `Ctrl+Space`) lists what fits at the cursor: kinds after `=`, box names after an arrow or a position, words at the start of a line. It filters while typing and never opens by itself. Arrows move, `Enter` or `Tab` choose, `Esc` closes.
- **Names in the list:** every box, with its title; a box in reach by its short name, another by its path, as it will be written. After a position, only the boxes that the position accepts.
- **Templates:** `sys`, `svc`, `link` or `metadata` alone in a line and `Tab` writes the block with the first text selected; each `Tab` goes to the next text.
- **Indenting:** anywhere else, `Tab` indents by two spaces, at the cursor or on every selected line, keeping the selection, and `Shift+Tab` takes up to two from the start of each. `Esc` and then `Tab` or `Shift+Tab` leaves the field; that `Esc` counts for the next key only. With the focus in the code, and not on touch, the line below the code says it instead of its usual message.
- **Format code:** the button at the top of the code, or `Shift+Alt+F` from the code or the drawing, never by itself. It sets two spaces of indentation per level, takes out spaces at the end of lines and repeated spaces outside quotes, puts one space around `=` and arrows and before `{`, and leaves one of several empty lines. Line order, quoted texts, words and comments stay, and the drawing does not change. With an error nothing changes, and a message says the line. With nothing to change, there is no undo step.
- Each choice, block, indent or formatting is one `Ctrl+Z`. After undo and redo with the focus in the code, the cursor is at the end of what changed, scrolled into view; from the drawing, it stays at the same point of the text.

### Menu and files

- **Menu:** **Open recent**, **Examples**, **Export** and **Preferences** open a submenu to the side; on narrow or touch screens, in place, with a back button. Arrows, `Home`, `End` and `Esc` work in it. Options have an icon and their shortcut. A long text takes a second line.
- **Language:** English or Portuguese of Brazil, first by the browser (any Portuguese gives Portuguese, the rest English). **Menu > Preferences > Language** changes it at once, keeping drawing and undo, remembered in the browser. It covers buttons, menus, messages, tips, shortcuts, the legend on screen and code errors. Images, exports, model language and command line stay in English, and so does the drawing, but for its invitation to click.
- **Saving:** drawings, style and theme stay in the browser. **Menu > Save model**, or `Ctrl+S`, downloads the model. The name of the file is the title in lower case, with no accents and with hyphens, up to 60 characters, while nobody gave the drawing another name; with no letter or number in the title, it is `architecture`. A file opened from the computer keeps its name, unless it is `architecture`.
- **Opening:** `Ctrl+O` opens an `.arc` or `.txt` file as a new drawing, keeping the current one.
- **Recent drawings:** **Menu > Open recent** shows the last ten, the open one on top. Each other drawing can be deleted after confirmation, without closing the list. A new tab opens the last used, and each tab remembers its own after a reload; with one drawing in two tabs, the tab with the older text, when it is edited, goes on as a separate drawing, with a notice. With no saved drawing, the editor opens the same model as **New**. After another drawing opens, the list does not keep an unchanged starter or example. Before removing the oldest, the editor asks; a drawing separated from another tab may pass the ten until the next New. A text with an error opens with its last valid drawing behind the message, or with none. The last edit is saved when the page closes. When the browser refuses to save, a notice says so once, and the browser asks before leaving with something not saved. A list that cannot be read is kept aside before anything is written. Undo starts over when the drawing changes.
- **New:** The starter has a user, a system and an external system. Web and mobile clients send requests through an API gateway to a backend for frontend (BFF). The BFF calls two services, each with its own database. One service also sends data to the external system.
- **Examples:** **Menu > Examples** has an e-commerce platform, a digital bank, an always-on agent and the Internet Banking example of the C4 model, each opening as a new drawing.
- **Image:** **Menu > Export > PNG image** saves the open level, in a file whose name starts as that of the model, with the style, theme and direction on screen, at twice the size, the longest side up to 8,000 points.

## Copies to other tools

- **Excalidraw:** **Menu > Export > Copy to Excalidraw** copies the open level, with editable shapes and arrows attached to the boxes. The arrows that go around other boxes keep that way when pasted and when a box moves. Text beside an arrow, or that would cover the frame title in the middle of it, is loose and does not follow moved boxes. Lying over its arrow, it has a background grouped with it.
- **draw.io:** **Menu > Export > Copy to draw.io** copies the open level, with editable shapes, attached arrows and the boxes inside the frame, which moves them along. Always in light colors; there is no way back. Sketch and C4 have the colors of the editor. In C4 and C4 Classic, boxes, arrows and the frame are objects of the C4 library of draw.io, and a double click edits their fields: name, type, technology and description. In C4, services, functions, workers and gateways are the Container of the library; APIs, rules, repositories and other parts are its Component; the frame is its system or container boundary, with a technology field of our own when there is one; an external system keeps the type "External System" in C4. A box without technology has no technology field. Each connection has its own editable arrow. To stay whole inside its box, a long name or description gets smaller letters, down to 6 px for a description, or 5 in C4 Classic. Sketch arrows are curved, the straight ones straight; dragging a box there draws them again, and only a long arrow, or one around a box, keeps its middle. C4 and C4 Classic arrows are straight, or curved with `c4Arrows`.
- **Texts of the arrows:** a text that would be over the frame, a box, the title, another text or an arrow head goes to the nearest clean spot, on its arrow or beside it, and never where another arrow is nearer than its own. With none, it goes to the one that disturbs the reading least.
- **draw.io in C4 Classic:** the copy looks made with the C4 library of draw.io: each object has its style, label and size, and the drawing is 240/204 larger than on the screen. A service is its hexagon, a worker its console, a database, cache or warehouse its cylinder, a queue its lying cylinder, files its folder and object storage its bucket. A browser and a phone have their own shapes, and any other container is the rectangle. A cloud product takes the shape of the generic type it matches in **Change the cloud of the drawing**. The parts of a service are its Component. An external system is a [Software System] in gray. The level has the title object of the library, with its description, and arrows are solid. The frame of the company is the system boundary of the library, with the word Enterprise. With `c4Arrows`, their curves are written point by point, so they do not draw again when a box is dragged there. The white letters of the library are kept, below the usual contrast.
- **Legend:** both take the legend of the images, in English, in the same place as in them, editable and in one group. In draw.io with C4 Classic, it is the table **Legend** of the library, with its six rows, External Person included, below the drawing and at the right of the title.

## Command line

The options are in the [README](../README.md#command-line).

- One SVG per level: `overview.svg`, `store.svg`, `store-orders.svg`, each with the title or level name, the legend and, in Sketch, the embedded font.
- A folder converts every `.arc` in it and below, each into its own folder: `team/store.arc` goes to `<folder>/team/store/`. An error in one model writes nothing, and all errors show at once. Images of a model that is gone stay, with a note.
- A `direction` in the model wins over `--direction`.
- Each image says in words what it shows, for screen readers: the boxes, and each arrow as read in the model. In a page, `<img>` still needs its own `alt`.
- Only SVG: PNG is made in the editor. The images are still, with no links between them.
- Exit code 0 on success, 1 for an error: in the model, with file and line; in the colors, with the file.
- Images of levels that no longer exist are deleted, only the ones the tool made.

### JSON

`--json` gives the model as data, for a pipeline or an AI that does not know the language: in the terminal (`node cli.js <model> --json`), or one `.json` for each model.

```json
{
  "format": 2,
  "title": "Payments",
  "boxes": [{ "id": "pay.api", "parent": "pay", "type": "cloudrun", "title": "Payments API", "technology": "Cloud Run", "metadata": { "squad": "Payments" } }],
  "links": [{ "from": "pay.api", "to": "pay.db", "label": "Reads and writes the", "protocol": "JDBC", "async": false }]
}
```

- The whole model, with no positions or colors. `id`, `parent`, `from` and `to` are full names, `type` the English kind. A box can also have `description`.
- Empty fields do not show, except `boxes` and `links`, which are always there: `links` is `[]` in a model without connections. The order is that of the text, and the same model gives the same file.
- `format` changes only for a change that breaks who reads it, not for new fields.
- A model with an error writes nothing. A `.json` that the tool did not make is never overwritten.

## Colors

`colors.js` takes `blue`, `pink`, `green`, `orange`, `red`, `purple`, `cyan`, `yellow`, `gray`, `navy` or a code such as `#0a7d5c`. A code hard to read on the background has its tone adjusted. The ready-made tones shown side by side can be told apart with any color blindness, which a test measures. C4 Classic keeps the C4 blues. A code of the team is not checked.

- `sketch`: the color of each role: `people`, `system`, `entry`, `compute`, `data`, `messaging`, `component`, `external`, `support`.
- `c4`: the color of people, of the first detailed system, and an ordered list for the others.
- `roles`: changes the role of a kind in Sketch.
- `c4Arrows`: `'straight'` (default) or `'curved'`, for C4 and C4 Classic in every drawing, image and copy. Arrows between aligned boxes stay straight, and those around a box still go around it. **Menu > Preferences > Curved arrows in C4** changes it for the drawings, PNG and copies of that browser. Pipeline images follow only `colors.js`.

## Published site

After GitHub Pages publishes the editor, a fresh browser checks the version in the Menu and compares the visible boxes and arrow count with the first drawing of the published commit. It checks both themes and each cloud. A stale page gets another visit with a new address for the cache. A failure leaves a report and the available page and screenshot in GitHub Actions. See [the browser tests](../tests/README.md#the-site) for the manual check.

## Known limits

- A box dropped in a taken place pushes its neighbors, and sometimes two swap order.
- In very crowded diagrams, the text of an arrow may cover another.
- Very large levels are slower, mostly in dropping a box: under half a second with 60 boxes in the level, half a second to 2 seconds with 100, by the number of arrows. Opening takes under a second with 100. Measured in Chromium, on one computer.
