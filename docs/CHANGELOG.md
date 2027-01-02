# Changelog

What changed for whoever uses it, from the newest version to the oldest.

## 110.3

- A connection between an element and the system or container that has it inside now shows there, as an arrow between the element and the frame. It is also in the list of `G`, and **From** and **To** offer **(whole)**. Before, the arrow disappeared, as when you dragged an element into the one it was connected to
- An element connected to itself, `a -> a`, does not show in the drawing, and now a notice says so, with the number of the line
- **Connect**, inside a system that already has an arrow in detail to the same element: the general connection, which does not show there, stays as it is, and the new one is another connection. Before, the general one turned into the new one
- A slow double click on the buttons of the metadata no longer acts on two rows

## 110.2

- A **domain** is now an element that opens. On the Overview it shows its name, `[Domain]`, its description and how many parts it has, and the arrows of its systems join in one, with `+1`, `+2`. Opened, it shows its systems in a frame, with their neighbors around. The path at the top gains its step
- In the code, a domain is written as the other elements, with its systems in a list: `finance = domain "Finance" "Charges the customer" {`, and `systems: payments, cards` inside. Direction, positions and metadata are optional. The line of before, `domain "Finance": payments, cards`, still opens, and passes to the new form the first time you change that domain on the screen
- **Create domain** puts the selected systems in a new domain, with its name ready to write. To put a system in a domain, use **Move to…** or drop it in the middle of the domain; to take it out, choose **Overview** in **Move to…** or drag it out of the open domain. Deleting a domain deletes only it
- Only systems go in a domain. What an older drawing had in one and is not a system shows on the Overview, and a notice says its name
- The dashed outline around the systems of a domain is gone
- The frame of the Overview says `[Solution]`, and no longer `[Enterprise]`
- In the properties of an element, each change of the title, the description or the technology is undone on its own, however fast you type

## 110.1.1

- A double click no longer gets lost on a slow computer. The editor looks at when you clicked, and not at when the page got to it
- A double click slower than 380 ms also works, when the browser counts it as one, with the time chosen in the system. It is still lost when the panel opens over the spot before the second click

## 110.1

- The line of the frame of a company, system or container no longer cuts the text of an arrow. The text goes to one side, sits beside its arrow or breaks into other lines, always with all its words. Only when this is not enough do the elements outside the frame move a little away from it, and never the ones with a saved position. In the copies to draw.io and Excalidraw, where the letters are larger, a few texts can still touch the line
- It is rarer for the text of an arrow to cover the text of another one
- The letters of the drawing keep their real width at any zoom. Some browsers on Linux rounded them, and a text that fits could pass the line of the frame

## 110

- Inside a system or container, the general arrow of a neighbor is no longer drawn when that neighbor already has an arrow, in the same direction, with an element inside. The connection stays in the code and in the level above

## 109

- **Undo** and **Redo** take the screen to what they change: the level where it happened, with the element in sight. If it already shows, the screen does not move

## 108

- **Auto-arrange** now also works inside a system, container or component with fewer than two elements: it distributes the neighbors around it. When there is nothing to improve, the message only suggests **Clear positions** if that button is enabled. With more than 30 arrows around it, it says that the level has too many connections to arrange

## 107

- Entering a system or a container with nothing inside shows its frame and its name, with **Add the first element** in the middle, instead of looking the same as outside. The sentence leaves with the first element. Images and the copies to draw.io and Excalidraw have the frame, and not the sentence

## 106

- **Create domain**, in the menu of the right button, draws an outline around the selected systems, with its name ready to write. A click on the name or on the line selects the domain, a double click on the name renames it, and `Delete` takes only the domain away: its elements and connections stay. Each is one undo, and all of it works with the keyboard
- Inside a system or a container, the focus on an element with an arrow to the frame keeps everything inside lit. Only the other elements around it fade

## 105

- The first visit opens with the drawing only, also on a computer. The tour shows the code only in its step, and then goes back to the drawing. Whoever has chosen a screen mode keeps it

## 101

- A skill for Claude Code, `picture-to-arc`, turns a picture of an architecture into an `.arc` file checked by the parser, with a report of what was read, inferred and not readable. It is in `.claude/skills/` of the repository

## 100

- Domains: one line in the code, `domain "Payments": bank, cards`, draws a named outline around systems of the same subject on the Overview. Auto-arrange keeps them together. Drag a system in, out or to another domain, and the line changes with it. Images and the copies to draw.io and Excalidraw have the outline

## 99

- On the Overview, drag a system out of the frame of the company with `Ctrl` (`Command` on a Mac), and it becomes external, with its contents and connections. The screen says so before the drop, and one undo brings it back
- New icons in the top bar for **Code only**, **Side by side** and **Diagram only**, and a house for the Overview
- The first visit starts with a short tour, in a welcome card and four steps. It opens once, changes nothing in the drawing, and **Menu > See how it works** shows it again
- The manual of the language also exists in Brazilian Portuguese. **Menu > Language manual** opens the one of the language of the editor

## 98

- **Menu > Preferences > Transition animations** turns the zoom between levels on or off. Arc23 remembers the choice, and with reduced motion in the system nothing moves
- The help at the top of the examples says **Element** in place of Box. Saved drawings do not change

## 97

- Inside a system, a connection between two people or systems outside its frame shows when both are already there. Its arrow goes around the elements and, when possible, around the frame
- An arrow between two elements outside the frame can be selected, edited, reversed, deleted and moved to another outside element

## 96

- The legend of C4 Classic shows small color squares with the name beside, like the one of C4 Model, on screen, in the images and in the copy to Excalidraw. The copy to draw.io stays the same
- The editor and its manual say **element** in place of box, and **elemento** in Portuguese, in every text. The language of the models does not change
- The messages also show with only the code on the screen, in its top right corner

## 95

- With several boxes selected, **Properties** edits the metadata of all of them. Different values show as **Several values**, and only change when you type

## 94

- In **Properties**, each key of the metadata has two buttons, up and down, which change its order in the panel and in the code
- After a double click on the bin of a key, the focus goes to the next row, and a quick double tap no longer deletes two keys

## 93

- While a key of the metadata is edited, it is no longer bold: it has the same letter as its values

## 92

- In **Properties**, each key of the metadata has a pencil to edit it and a bin to delete it, and a single **Add** is below the list

## 91

- A box taken to a level that is not open no longer disappears: the screen goes with it and highlights it. When only its new system or container shows, that one is highlighted. `Ctrl+Z` brings back the box, the level, the zoom and the place of the screen

## 90

- The legend of **Sketch** always shows the same generic icon for each color, in every level and in any cloud. Look for the color and the name to find the boxes

## 89

- Drop a box in the middle of an empty container to make it the first component there. Its connections and metadata go along, and one undo brings it back. A component still takes no boxes

## 88

- Connections that come from inside a box are now a single arrow in the levels above, with the first text and how many more there are, such as **+2**. If one is written between the two boxes, its text is used. Select the arrow to reach and edit each one. The boxes keep their places in most drawings. One may move a little to make room for the number, or, when placed automatically, take another place, along with the boxes positioned from it. Saved positions keep their side
- In the description of a box, `Shift+Enter` now confirms and closes, as `Enter` does. The field has the exact height of its text, without an empty line at the end
- In the copy of **Sketch** to Excalidraw, the technology of a box has the color of its border too. The description is a text of its own, in gray

## 87

- The right button opens a menu. On a box: open, connect, duplicate, delete, properties and **Move to…**. On the background: back, forward, up a level, auto-arrange, direction and fit. The menu key and `Shift+F10` open the same menu
- **Move to…** lists, with a search, the systems and containers that can take the box, also out of the screen. Its contents and connections go along
- In **Sketch**, the technology of a box has the color of its border, on screen, in images and in the copy to draw.io. The description stays gray

## 86

- A button beside **Select** goes up one level, with one click. It closes the properties and keeps what was typed

## 85

- **Properties** lists the types of the cloud chosen in the toolbar first, in the same order as **More types**. Changing the cloud keeps the type of the box and what is being typed

## 84

- Messages now show in the top right corner of the drawing, beside the panels, with an icon for each type: information, tip, done, warning and error
- They stay for 8 seconds, wait while the pointer is over them, and have an X to close them

## 83

- **Sketch** always shows the technology of a box, right below its title. The description takes the lines that are left
- A technology too long for its line ends in an ellipsis, and the label of the box shows it whole at any zoom
- Boxes stay where they were. The images and the copies to Excalidraw and draw.io show the same order

## 82

- In **Properties**, `Enter` confirms and closes the panel from any field, and `Esc` cancels what was being typed in that field and closes
- `Shift+Enter` breaks the line while writing the description. The model keeps a space there
- An open list takes the key first, and an error in a metadata key keeps the panel open

## 81

- **C4 Model Classic** draws a service, and the cloud products that run one, as a hexagon, with small round corners, as in draw.io, its text inside and the arrows on its outline. Boxes stay where they were
- In the same style, components no longer have a dark outline. It is white, as in the other boxes
- The copy for draw.io does not change

## 80

- **Auto-arrange** scores layouts and routes arrows faster while keeping manual positions and the same choice of arrangement
- Open an empty box to see its connections. The box keeps its appearance until its first child turns it into a frame
- The drawing editor prevents adding boxes inside components. Existing models with deeper nesting still open with their contents

## 79

- **New** starts with web and mobile clients, an API gateway, a BFF, two services with their own databases and an external system. The editor starts with this drawing when there is no saved work. The shop remains in **Menu > Examples**

## 78

- After each publication, GitHub opens the site and checks the version in the Menu and the first drawing in both themes with every cloud. The **Deploy Static Site** run shows the result and keeps evidence of any failure

## 77

- **Auto-arrange** keeps the direction on screen and writes it in the text. It tries more arrangements to find a clearer flow with fewer crossings
- **Direction** turns every position in the open level, including those set by hand. Two clicks bring the boxes back to their original positions

## 75

- The short manual for an AI (`LANGUAGE-AI.md`) says what to do with frames of a cloud, a network or a subnet, services of other companies, dashed lines, arrows with two heads and pictures without a title. A picture with nested cloud frames now becomes one drawing, and not boxes inside boxes

## 74

- A drawing fitted to the screen takes more of its room, with a small margin
- Moving the divider of the code or resizing the window keeps the zoom you set and what is in the middle. A drawing that was fitted is fitted again, also beside the panel of the cloud

## 73

- While a box is dragged, a gray dashed outline marks the place it left. Dropping it back there changes nothing: not the text, not the saved drawing, not the undo history
- With the code open or on a small screen, **Auto-arrange** is an icon, so the legend and the toolbar keep their room

## 72

- **Auto-arrange** positions the loose boxes of the open level without removing your manual positions. **Clear positions** removes positions and direction as before. One undo reverses either command

## 71

- Connections between the same boxes now have separate arrows. Each keeps its own sentence, protocol and direction on screen, in images and in editable copies

## 70

- Sketch frames have equal space on the left and right, shorter dashes and the same medium gray in both themes

## 69

- Boxes on the same side of a frame stay together, with the normal gap, in the middle of that side, instead of one in each corner. It holds for two or more boxes, on the four sides, in every style, and after dragging a box beside another
- When the middle would make arrows cross or spoil a text, the boxes stay together near what they connect to, or as before. A position in the text is always respected

## 67

- Inside an empty box, a neighbor that was dragged to the other side can be dragged back to its place. Dropping it there removes the position from the text, and the drawing is again as it was

## 66

- In Sketch, an integration shows as **Component** in the legend, with the color of Component, and no longer as External. Its box keeps the plug icon

## 65

- In Sketch, a long title of a box breaks into up to three lines, between words, and its letters no longer get smaller. The copies to Excalidraw and draw.io do the same
- A title that needs more than three lines ends in an ellipsis. The whole title shows with the mouse over the box or with the keyboard on it, at any zoom, and by touch in **Properties**

## 64

- A long title of the drawing or name of the frame breaks into lines, between words, instead of being cut. The frame grows to show them all, on the screen, in the images and in the copies to Excalidraw and draw.io
- **Your drawing is safer.** The shop example no longer takes the place of a drawing: not with an error in the text, not with another tab open, and not when the browser fails to read the saved list
- With the same drawing changed in two tabs, both versions are kept in **Open recent**, with a notice
- The last edit is saved when the page is closed or loaded again right after it
- When the browser refuses to save, a notice says so, and it asks before leaving with something not saved
- Load again any tab opened before this version: it still saves in the old way

## 63

- **Change cloud**: going to another level with the panel open, the whole drawing shows beside the panel, and no longer partly under its list

## 62

- **System Landscape**: with two or more systems at the top, the Overview has a frame around the company, named after the title of the diagram. Systems and loose boxes are inside; people and external systems stay outside. With one system, nothing changes
- New type **Staff** (`staff`): someone who works in the company, drawn like a person and inside the frame

## 61

- **Copy to draw.io** in C4 Model Classic: the drawing now looks made with the C4 library of draw.io, with its shapes, sizes, colors, arrows, title and legend table. The other styles copy as before
- C4 Model Classic: the legend is at the right of the drawing in the images and in the copy to Excalidraw, as in C4-PlantUML, and a long title is no longer cut in the image
- In the toolbar, **Select** comes first and **Hand** second, also with the arrow keys

## 60

- The Internet Banking example of the C4 model, by Simon Brown (CC BY 4.0), is in **Menu > Examples**, with the texts of the site and its three levels
- The clouds are in the order AWS, Azure and GCP, everywhere
- **Generic** is now **Cloud-agnostic**, and **Change the cloud of the drawing** can take a drawing to it. The panel lists what would not come back as it was

## 59

- The editor opens with **Select**, and goes back to it. On touch, it is still the hand. `H` turns the hand on
- In Sketch, the frame of a level is dashed, black or white by the theme, and systems have a color of their own, navy, with the role **System** in the legend and in `colors.js`. The copies to Excalidraw and draw.io follow. In the legend, the sample of **Asynchronous** has the color of the arrow
- With **Select**, a double click on **Open** no longer reaches the next level, and dragging right after the click that opens a level no longer takes a box of the level left behind
- `Esc` or the Back button with the mouse button held on a box no longer gives errors

## 58

- In a small drawing, below 50% of zoom, resting on a box shows its texts in a size that can be read
- Changing the cloud asks less: a technology that is already the name of the new product is not asked about, and **Change all** answers the rest at once. A drawing fitted to the screen stays clear of the panel
- The editor makes the drawing once on opening, and not three times

## 57

- **Auto-arrange** acts at once, with no question, and says what it removed. One undo brings it back
- The model and the image are saved with the title of the drawing in their names
- An empty level says what to do in it, also in **Diagram only**
- With the finger, the messages say to use Undo and not `Ctrl+Z`, and the help explains the gestures. On a narrow screen, the legend fades where there is more to see
- With **Select**, two fingers zoom until they lift, and the box under them stays where it is
- The button of the cloud says that it changes the types of the toolbar, and the Menu says that it changes the cloud of the drawing
- In Portuguese, a box with something inside says "Abrir: 3 partes". The images stay in English
- Undo and redo take away the message of the change that they undo
- **Menu > Examples** has a third example, the always-on agent, and the help at the top of the examples is aligned with dots
- Screen readers and voice control: the name of each box has all the text seen in it, and the zoom button says its percentage
- The Menu shows the date and the time of the version
- The MIT license was removed. The font of Sketch keeps its own

## 56

- The button of the cloud has the color of its cloud, and opens the clouds side by side. A light and small stars go along the toolbar when the cloud changes
- **Client** opens **Web** and **App** side by side. In the toolbar, Mobile is now App
- In C4 Model and C4 Model Classic, a long title shows whole in its box, in up to three lines, instead of losing its end. In the copy to draw.io, a very long title no longer leaves its shape
- In crowded drawings, the text of a gathered arrow leaves more arrow heads to be seen. In the copies to Excalidraw and draw.io, the texts keep off the frame, the boxes and one another
- **Connect** no longer leaves repeated connections with no sentence: it goes to the one there is
- Changing level by the menu of the trail fits the drawing to the screen
- The focus stays in **From** or **To** after moving an end of an arrow in the panel, and `Esc` after `A` goes back to the button of the menu that was open

## 55

- Changing the cloud changes the icons of the toolbar one after the other, to show that the types are others. With reduced motion, they only fade in

## 54

- **Hand** has a button in the toolbar, marked when it is the tool in use. On a phone, the types that stay longest are Service, Database and System
- The toolbar is a single stop of `Tab`, with the arrow keys, `Home` and `End` inside it, and `A` opens **More types**
- Closing the properties returns the focus to its box, `Enter` opens the box found by the search, and the list of `G` edits a connection, with `Ctrl+Enter` or a button
- On a phone, the properties no longer cover the box being edited: the drawing goes up, and comes back when they close
- No arrow passes behind another box in C4, nor runs along the border of the system in Sketch. In the copy to Excalidraw, the arrows that go around boxes keep their way
- In the metadata, accents and spaces of a key are corrected, and a key that cannot be corrected waits in its field with the error
- Positions and direction can be written inside a box with nothing in it
- The legend of C4 Classic keeps its bands side by side, and no longer takes types off the toolbar
- The list of shortcuts uses the width of the window. In code only, `Ctrl` with plus, minus and 0 changes the size of the page
- The site is one file: it opens with one request instead of 93

## 53

- Nothing changes on the screen. The CSS of the editor is now one file for each part of the screen, beside its code. Opened from the folder, the editor takes about 15 thousandths of a second more

## 52

- Nothing changes for whoever uses it. The tests of the tool are now in files by subject, in `src/unit/`, and still run with `node --test`. Whoever copied the tool to another repository: delete the old `test.js` and copy the pipeline of `tests/ci` again

## 51

- Nothing changes for whoever uses it. In the code, each cloud, style, language, example and export is in a file of its own, and a new one enters without changing the others. The recipes are in `CONTRIBUTING.md`

## 50

- Nothing changes for whoever uses it. The code was reorganized: each file is now in the folder of its subject. The logo and the license of the Sketch font are in `src/assets/`

## 48

- **A box of another block now needs its path,** such as `transfers.api`. A name is looked up in its block and then outward, never in a block beside or inside it, so deleting a box no longer moves an arrow to another with the same name. The error suggests the path. The list of `Ctrl+Space` shows and writes it, and after a position it offers only the boxes that fit
- **One theme for the whole tool:** the sun or the moon changes code, menus, panels and drawing together. Every style starts light, whatever the system says
- **Sketch is light by default, also in the command line.** For dark images, use `--theme dark`
- **C4 Model Classic has a new legend,** five bands of color with the name inside. Its images have to be generated again
- **Code:** `Tab` and `Shift+Tab` indent; `Esc` and then `Tab` leaves the field. **Format code** has a button and `Shift+Alt+F`. Undo and redo keep the cursor
- The drawing follows the text a quarter of a second after the last key. An error waits half a second without typing, and the line with the cursor is not red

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
