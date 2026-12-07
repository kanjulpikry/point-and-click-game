// Lantern Light: the ?shot= staging used for the entry's screenshots. Each scene sets the world
// and the view to one moment of the game, with the clock frozen so every render is identical:
//   start     the title scene: Wren on the cliff path, every hotspot outlined and named, her first
//             line in the dialogue box, the satchel strip showing what she must find
//   play      mid-puzzle: rusted key and oil can in the satchel, the oil can held, pointing at the
//             lamp-room door
//   dialogue  talking to Soot, who remembers that the rusty key would not turn
//   end       the great lamp lit, its beam sweeping the sea, the Merryweather turned safely away

export const SHOT_NAMES = ['start', 'play', 'dialogue', 'end'];

function finishLine(state) {
  const d = state.dialogue;
  const line = d.lines[d.index];
  if (line) d.chars = line.text.length;
}

/** Stage shot `name`; returns the screen to show ('title', 'play' or 'won'). */
export function stageShot(name, world, view) {
  world.reset();
  const s = world.state;
  s.time = 12.4;
  s.flash = 0;
  s.nextFlash = 1e9;
  view.paintCursor = true;
  view.hint = true;
  view.selected = -1;
  let screen = 'play';
  const f = s.flags;
  switch (name) {
    case 'play': {
      f.hasKey = true;
      f.hasOil = true;
      s.memory.triedRustyKey = 1;
      s.ship = 0.42;
      Object.assign(s.wren, { x: 318, y: 604, tx: 318, ty: 604, face: -1 });
      s.held = 'oil';
      world.say([['wren', 'Machine oil. Grandad swore by it for anything that sticks... like a rusted key?']]);
      view.hover = 'door';
      view.cursor = { x: 230, y: 520 };
      break;
    }
    case 'dialogue': {
      f.hasKey = true;
      f.hasTinder = true;
      f.drawerOpen = true;
      s.memory.triedRustyKey = 1;
      s.ship = 0.5;
      Object.assign(s.wren, { x: 196, y: 606, tx: 196, ty: 606, face: -1 });
      world.interact('soot');
      s.dialogue.index = s.dialogue.lines.length - 1;
      view.hover = 'soot';
      view.cursor = { x: 136, y: 548 };
      break;
    }
    case 'end': {
      Object.assign(f, { hasKey: true, keyOiled: true, hasOil: true, hasTinder: true, drawerOpen: true, doorOpen: true, lampLit: true });
      world.enter('win');
      s.time = 63.5;
      s.litT = 10;
      s.wonT = 9;
      s.ship = 0.86;
      s.shipTurn = 1;
      s.shipAway = 0.12;
      s.cues = { horn: true, turned: true };
      world.say([['wren', "She's turning! She's turning away from the Teeth!"], ['soot', "Told you you'd manage it. Mostly."]]);
      s.dialogue.index = 1;
      view.hover = null;
      view.cursor = null;
      screen = 'won';
      break;
    }
    default: {
      screen = 'title';
      world.say([['wren', "The Merryweather's lanterns, out past the Teeth... and the great lamp is dark! I have to get up there and light it."]]);
      view.hover = 'key';
      view.cursor = { x: 290, y: 474 };
    }
  }
  finishLine(s);
  world.takeEvents();
  return screen;
}
