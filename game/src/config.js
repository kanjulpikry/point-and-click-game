// Lantern Light: every fixed number the game uses, in one place. The canvas size and timing, the
// palette the painter uses, the ground Wren can walk on in each scene, the three things that fit
// in her satchel, and each scene's hotspots: the shape the mouse picks and the glow outlines, where
// the label sits, where Wren stands to use it and which way she faces. Which hotspots are live at
// a given moment (the key is gone once taken) is the world's business, through each `when` test.

export const GAME_NAME = 'Lantern Light';
export const WIDTH = 1280;
export const HEIGHT = 720;
/** The world advances in fixed steps of 1/60 s. */
export const STEP = 1 / 60;
/** Letters per second the dialogue box types at. */
export const TEXT_SPEED = 60;
/** Wren's walking speed in canvas pixels per second. */
export const WALK_SPEED = 260;
/** Seconds for each half (out, then in) of a scene change. */
export const FADE_TIME = 0.45;
/** Seconds the lamp-room glows before the view cuts outside to the win. */
export const LIT_CUTSCENE = 2.6;
/** The bottom band covered by the inventory strip (index.html #inventory). */
export const STRIP_HEIGHT = 84;

export const COLORS = {
  skyTop: '#070a1c',
  skyMid: '#1a2142',
  skyLow: '#3b4566',
  horizonGlow: '#56627c',
  seaTop: '#1d3a48',
  seaDeep: '#06141b',
  foam: '#cfe3ea',
  cloudLight: '#4d5878',
  cloudDark: '#161b31',
  rain: 'rgba(170, 196, 228, 0.32)',
  warm: '#ffd27a',
  warmDeep: '#ff9e3d',
  towerWhite: '#c6cad6',
  towerRed: '#8b2c31',
  stone: '#4d4b55',
  stoneLight: '#6a6773',
  wood: '#4a3222',
  woodLight: '#6d4a30',
  iron: '#23252c',
  brass: '#c9a24a',
  rust: '#9a4a22',
  grass: '#273a2c',
  rock: '#1b2024',
  // Wren
  coat: '#f2b632',
  coatShade: '#bf8417',
  scarf: '#c8412d',
  hair: '#4a2818',
  skin: '#f0c49c',
  trousers: '#2c3546',
  boots: '#241b17',
  // Soot
  cat: '#111018',
  catRim: '#ffcf7a',
  catEye: '#d6ec62',
  // hotspots and UI
  glow: '#ffdc7c',
  label: 'rgba(16, 14, 26, 0.88)',
  labelText: '#fff1cc',
  badge: '#c9a24a',
};

/** Where Wren's feet may go in each scene (the strip covers everything below maxY). */
export const GROUND = {
  base: { minX: 96, maxX: 800, minY: 586, maxY: 626 },
  lamp: { minX: 262, maxX: 1150, minY: 592, maxY: 626 },
};

/** Where Wren appears when she enters each scene, and which way she faces. */
export const ENTRANCES = {
  start: { scene: 'base', x: 600, y: 606, face: -1 },
  baseFromLamp: { scene: 'base', x: 246, y: 600, face: 1 },
  lampFromBase: { scene: 'lamp', x: 300, y: 610, face: 1 },
  win: { scene: 'base', x: 560, y: 608, face: 1 },
};

/** The satchel, in slot order: the slot number is the key that picks it in inventory mode. */
export const ITEMS = [
  { id: 'key', name: 'Brass key' },
  { id: 'tinderbox', name: 'Tinderbox' },
  { id: 'oil', name: 'Oil can' },
];

/** Where the lighthouse's great lamp sits in the outside view, for the glow and the beam. */
export const LANTERN = { x: 220, y: 134 };
/** The Teeth: the rocks the Merryweather is drifting toward, outside. */
export const TEETH = { x: 1090, y: 528 };

// Shapes: { ellipse: [cx, cy, rx, ry] }, { rect: [x, y, w, h, radius] }, { arch: [x, y, w, h] }
// (a door: a rectangle whose top is a half circle), or { ship: true } (follows the ship's pose).
// `label` is the centre of the name tag; `walk` is where Wren stands; `face` is 1 (right) or -1.
export const HOTSPOTS = {
  base: [
    {
      id: 'key', name: 'Brass key', verb: 'Take',
      shape: { ellipse: [284, 470, 20, 32] }, label: [284, 420], walk: [304, 600], face: -1,
      when: (s) => !s.flags.hasKey,
    },
    {
      id: 'oil', name: 'Oil can', verb: 'Take',
      shape: { ellipse: [420, 418, 30, 24] }, label: [420, 378], walk: [424, 600], face: -1,
      when: (s) => !s.flags.hasOil,
    },
    {
      id: 'door', name: 'Lamp-room door', verb: 'Open',
      shape: { arch: [190, 462, 64, 106] }, label: [222, 448], walk: [232, 596], face: -1,
      when: () => true,
    },
    {
      id: 'drawer', name: 'Workbench drawer', verb: 'Open',
      shape: { rect: [370, 506, 92, 32, 6] }, label: [416, 552], walk: [430, 600], face: -1,
      when: (s) => !s.flags.hasTinder,
    },
    {
      id: 'soot', name: 'Soot the cat', verb: 'Talk to',
      shape: { ellipse: [128, 548, 30, 34] }, label: [128, 500], walk: [176, 604], face: -1,
      when: () => true,
    },
    {
      id: 'window', name: 'Cottage window', verb: 'Look at',
      shape: { rect: [552, 406, 102, 88, 8] }, label: [603, 512], walk: [600, 600], face: -1,
      when: () => true,
    },
    {
      id: 'lantern', name: 'Great lamp', verb: 'Look at',
      shape: { rect: [168, 66, 104, 110, 10] }, label: [220, 196], walk: [300, 604], face: -1,
      when: (s) => s.flags.lampLit,
    },
    {
      id: 'ship', name: 'The Merryweather', verb: 'Look at',
      shape: { ship: true }, label: [0, 0], walk: [760, 604], face: 1,
      when: () => true,
    },
  ],
  lamp: [
    {
      id: 'lamp', name: 'Great lamp', verb: 'Light',
      shape: { ellipse: [640, 316, 132, 172] }, label: [640, 126], walk: [520, 612], face: 1,
      when: (s) => !s.flags.lampLit,
    },
    {
      id: 'ship', name: 'The Merryweather', verb: 'Look at',
      shape: { ship: true }, label: [0, 0], walk: [900, 612], face: 1,
      when: () => true,
    },
    {
      id: 'stairs', name: 'Stairs down', verb: 'Go down',
      shape: { ellipse: [158, 590, 96, 38] }, label: [158, 538], walk: [278, 610], face: -1,
      when: () => true,
    },
    {
      id: 'logbook', name: "Keeper's logbook", verb: 'Read',
      shape: { rect: [1000, 492, 116, 44, 6] }, label: [1058, 474], walk: [1000, 612], face: 1,
      when: () => true,
    },
  ],
};
