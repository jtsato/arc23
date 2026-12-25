// Team colors. The page, the pipeline images and the copy to Excalidraw all use this file.
//
// Ready-made names: blue, pink, green, orange, red, purple, cyan, yellow, gray.
// A hexadecimal code also works, such as '#0a7d5c'. If it is hard to read on the background, its tone is adjusted.

const COLORS = {
  // Sketch style: the color says the role of the box. The tone follows the light or dark theme
  sketch: {
    people: 'cyan', // who uses it
    entry: 'blue', // where people arrive
    compute: 'pink', // where the code runs
    data: 'green', // where things are stored
    messaging: 'orange', // queues and events, and the asynchronous arrows
    component: 'purple', // generic component
    external: 'red', // outside the system
    support: 'gray', // authentication, AI, secrets, monitoring, build
  },

  // C4 style: the color says who owns the box
  c4: {
    person: 'green',
    system: 'blue', // the first detailed system
    externals: ['red', 'orange', 'purple', 'cyan', 'pink'], // one for each other system, in order
  },

  // The arrows of C4 Model and C4 Model Classic: 'straight' or 'curved'. On the page, each person can change it in the
  // Preferences, for that browser; the images of the pipeline only follow this file
  c4Arrows: 'straight',

  // Changes the role of a kind in Sketch. Example: auth: 'entry'
  roles: {},

  // Experiments: they may leave in a future version. Change to true to turn one on
  experiments: {
    centerArrows: false, // every arrow of a side leaves and arrives at its middle
  },
};

if (typeof module !== 'undefined') module.exports = COLORS;
