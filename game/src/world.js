// Lantern Light: the game's state and every rule of the story. What Wren carries, what she has
// done, where she stands and walks, which hotspots are live, the puzzle (take the rusted key, oil
// it, unlock the lamp-room door, light the great lamp with the tinderbox), every dialogue line,
// and Soot's memory: the cat keeps a record of what you tried (rattling the locked door, forcing
// the rusty key, waving the oil can at him) and his lines change with it. Nothing here draws or
// listens; the world reports what happened as events ('pickup', 'creak', ...) for sound and screen.

import { ENTRANCES, FADE_TIME, GROUND, HOTSPOTS, ITEMS, LIT_CUTSCENE, TEXT_SPEED, WALK_SPEED } from './config.js';

const GENERIC = ["That won't help.", "I don't think those go together.", 'No. Think, Wren. The ship!'];
const OPENERS = ['Soot, any ideas?', 'What do you think, Soot?', 'Soot? Help me out here.', 'Psst. Soot.'];

const EXAMINE = {
  key: (f) => f.keyOiled ? 'The brass key, slick with oil. It turns freely now.' : "The brass key. Rusted stiff. It'd never turn in a lock like this.",
  oil: () => 'Machine oil. Grandad swore by it for anything that sticks.',
  tinderbox: () => 'Flint, steel and dry char-cloth. Enough for one good spark.',
};
const MISSING = {
  key: "The lamp-room key. It always hangs on Grandad's hook, right by the tower door.",
  oil: 'Grandad kept an oil can for the hinges somewhere. On the shelf under the eaves, I think.',
  tinderbox: "I'll need a flame up there. Grandad kept a tinderbox somewhere dry, out of the rain.",
};

function freshState() {
  const start = ENTRANCES.start;
  return {
    time: 0,
    scene: start.scene,
    flags: { hasKey: false, keyOiled: false, hasOil: false, hasTinder: false, drawerOpen: false, doorOpen: false, lampLit: false },
    // Soot's memory: what Wren has tried, and which of it he has already brought up.
    memory: {
      talks: 0, stageTalks: 0, lastStage: '', triedLocked: false, triedRustyKey: 0, oiledDoor: false,
      oiledSoot: false, burnedSoot: false, wentUpEmpty: false, tinderEarly: false, sawLampRoom: false, mentioned: {},
    },
    wren: { x: start.x, y: start.y, tx: start.x, ty: start.y, face: start.face, walking: false, phase: 0, pending: null },
    held: null,
    dialogue: { lines: [], index: 0, chars: 0, idle: 0 },
    fade: null,
    litT: -1,
    won: false,
    wonT: 0,
    cues: {},
    ship: 0.1,
    shipTurn: 0,
    shipAway: 0,
    flash: 0,
    nextFlash: 7,
    seed: 12345,
    generic: 0,
    events: [],
  };
}

/** The Merryweather's pose in a scene: where she floats, how big, which way she faces (-1 left, 1 right). */
export function shipPose(s, scene = s.scene) {
  const p = s.ship;
  const turn = Math.cos(s.shipTurn * Math.PI);
  let dir = -turn;
  if (Math.abs(dir) < 0.16) dir = dir < 0 ? -0.16 : 0.16;
  const bob = Math.sin(s.time * 1.4) * 2;
  const rock = Math.sin(s.time * 1.1) * 0.06;
  if (scene === 'lamp') {
    const scale = 0.5 + 0.42 * p;
    return { x: 1150 - 170 * p + 200 * s.shipAway, y: 356 + 40 * p + bob, scale, dir, rock };
  }
  const away = s.shipAway;
  const scale = (0.6 + 0.5 * p) * (1 - 0.5 * away);
  return { x: 1214 - 176 * p + 160 * away, y: 432 + 46 * p - 26 * away + bob, scale, dir, rock };
}

export function createWorld() {
  const state = freshState();

  const f = () => state.flags;
  const m = () => state.memory;
  const emit = (name) => state.events.push(name);

  function say(lines) {
    state.dialogue = { lines: lines.map(([who, text]) => ({ who, text })), index: 0, chars: 0, idle: 0 };
  }

  function nextRandom() {
    state.seed = (state.seed * 1103515245 + 12345) % 2147483648;
    return state.seed / 2147483648;
  }

  function owns(id) {
    const fl = f();
    return id === 'key' ? fl.hasKey : id === 'oil' ? fl.hasOil : id === 'tinderbox' ? fl.hasTinder : false;
  }

  function itemName(id) {
    return ITEMS.find((it) => it.id === id)?.name ?? id;
  }

  function itemStatus(id) {
    if (!owns(id)) return 'Not found yet';
    if (id === 'key') return f().keyOiled ? 'Oiled: turns freely' : 'Rusted stiff';
    if (id === 'oil') return 'Machine oil';
    return 'Flint & char-cloth';
  }

  function verbOf(h) {
    if (h.id === 'door') return f().doorOpen ? 'Climb to' : 'Open';
    if (h.id === 'lamp') return f().hasTinder ? 'Light' : 'Examine';
    return h.verb;
  }

  /** The hotspots live right now in the current scene, the ship's shape following her pose. */
  function activeHotspots() {
    const list = [];
    for (const def of HOTSPOTS[state.scene]) {
      if (!def.when(state)) continue;
      let shape = def.shape;
      let label = def.label;
      if (shape.ship) {
        const p = shipPose(state);
        shape = { ellipse: [p.x, p.y - 24 * p.scale, 66 * p.scale, 42 * p.scale] };
        label = [p.x, p.y - 84 * p.scale];
      }
      list.push({ ...def, shape, label, verb: verbOf(def) });
    }
    return list;
  }

  function actionText(h) {
    if (!h) return state.held ? `Use ${itemName(state.held)} on ...` : '';
    return state.held ? `Use ${itemName(state.held)} on ${h.name}` : `${h.verb} ${h.name}`;
  }

  function busy() {
    return state.fade !== null || (state.litT >= 0 && !state.won);
  }

  /** Whether the dialogue box still has something to show before a click goes to the scene. */
  function dialoguePending() {
    const d = state.dialogue;
    const line = d.lines[d.index];
    if (!line) return false;
    return d.chars < line.text.length || d.index < d.lines.length - 1;
  }

  /** Finish the line being typed, or move to the next one. True when the click was spent on it. */
  function advanceDialogue() {
    const d = state.dialogue;
    const line = d.lines[d.index];
    if (!line) return false;
    if (d.chars < line.text.length) {
      d.chars = line.text.length;
      return true;
    }
    if (d.index < d.lines.length - 1) {
      d.index += 1;
      d.chars = 0;
      d.idle = 0;
      return true;
    }
    return false;
  }

  function goScene(entranceName) {
    state.fade = { half: 'out', t: 0, to: entranceName };
    state.wren.walking = false;
    state.wren.pending = null;
  }

  function enter(entranceName) {
    const e = ENTRANCES[entranceName];
    state.scene = e.scene;
    Object.assign(state.wren, { x: e.x, y: e.y, tx: e.x, ty: e.y, face: e.face, walking: false, pending: null });
    emit('scene');
    if (entranceName === 'lampFromBase' && !m().sawLampRoom) {
      m().sawLampRoom = true;
      say([['wren', "The lamp room. The wind's screaming round the glass... and the great lamp is cold."]]);
    }
    if (entranceName === 'win') {
      state.won = true;
      state.wonT = 0;
      state.held = null;
      emit('won');
      say([['wren', 'Turn, Merryweather... please, turn...']]);
    }
  }

  function walkTo(x, y, pending) {
    const g = GROUND[state.scene];
    const w = state.wren;
    w.tx = Math.min(g.maxX, Math.max(g.minX, x));
    w.ty = Math.min(g.maxY, Math.max(g.minY, y));
    w.pending = pending;
    w.walking = true;
  }

  /** A click in the scene (hotspot already picked by input), or Enter on a selected hotspot. */
  function clickScene(x, y, hotspot) {
    if (busy()) return;
    if (advanceDialogue()) return;
    if (hotspot) walkTo(hotspot.walk[0], hotspot.walk[1], { id: hotspot.id, item: state.held, face: hotspot.face });
    else walkTo(x, y, null);
  }

  function perform(pending) {
    state.wren.face = pending.face;
    const item = pending.item;
    if (item && owns(item)) {
      state.held = null;
      useItemOn(item, pending.id);
    } else interact(pending.id);
  }

  function generic() {
    state.generic = (state.generic + 1) % GENERIC.length;
    say([['wren', GENERIC[state.generic]]]);
  }

  function interact(id) {
    const fl = f();
    const mem = m();
    switch (id) {
      case 'key':
        fl.hasKey = true;
        emit('pickup');
        say([['wren', "The lamp-room key. Ugh, it's rusted stiff, all orange flakes. It'll never turn like this."]]);
        return;
      case 'oil':
        fl.hasOil = true;
        emit('pickup');
        say([['wren', "Grandad's oil can. Still a good few drops of machine oil sloshing about inside."]]);
        return;
      case 'drawer':
        fl.drawerOpen = true;
        fl.hasTinder = true;
        if (!fl.doorOpen) mem.tinderEarly = true;
        emit('drawer');
        emit('pickup');
        say([['wren', "The drawer sticks in the damp... got it! Grandad's tinderbox: flint, steel and dry char-cloth."]]);
        return;
      case 'door':
        if (state.won) say([['wren', "I'll go back up and trim the wick once she's safely past."]]);
        else if (fl.doorOpen) {
          emit('steps');
          goScene('lampFromBase');
        } else if (!fl.hasKey) {
          mem.triedLocked = true;
          emit('clunk');
          say([['wren', "Locked tight. The lamp-room key always hangs right by the door, on Grandad's hook."]]);
        } else useItemOn('key', 'door');
        return;
      case 'soot':
        sootTalk();
        return;
      case 'window':
        say([['wren', state.won ? "Mum's waving from the window. Cocoa, then bed." : "Mum's lamp in the cottage window. Warm in there... but the great lamp comes first."]]);
        return;
      case 'ship':
        if (state.scene === 'lamp') say([['wren', "From up here I can see her plain: the Merryweather, drifting straight for the Teeth. They can't see the rocks in the dark."]]);
        else if (state.won) say([['wren', state.shipTurn < 1 ? 'Come on... turn... turn!' : "She's clear of the Teeth and heading for open water. Safe."]]);
        else if (state.ship < 0.5) say([['wren', 'The Merryweather, the supply ship from Port Callow. Her lanterns are heading straight for the Teeth!']]);
        else say([['wren', "She's closer. I can hear her bell over the wind. Hurry, Wren!"]]);
        return;
      case 'lantern':
        say([['wren', 'The great lamp, sweeping the sea. Every ship for miles can see the Teeth now.']]);
        return;
      case 'lamp':
        if (fl.hasTinder) useItemOn('tinderbox', 'lamp');
        else {
          mem.wentUpEmpty = true;
          say([['wren', "The wick's trimmed and the reservoir's full... but I've nothing to strike a flame with."]]);
        }
        return;
      case 'stairs':
        emit('steps');
        goScene('baseFromLamp');
        return;
      case 'logbook':
        say([['wren', "Grandad's log. Last entry: 'Lamp lit at dusk. Wind sou'west. All well.' Tonight it's my turn."]]);
        return;
      default:
        generic();
    }
  }

  function useItemOn(item, target) {
    const fl = f();
    const mem = m();
    if (item === 'key' && target === 'door') {
      if (fl.doorOpen) say([['wren', "It's already open. Up the stairs!"]]);
      else if (fl.keyOiled) {
        fl.doorOpen = true;
        emit('unlock');
        emit('creak');
        say([['wren', 'Click! The lock gives, and the old door groans open. Up to the lamp!']]);
      } else {
        mem.triedRustyKey += 1;
        emit('clunk');
        say([['wren', mem.triedRustyKey === 1 ? "It slides in, but it won't turn. The rust has it stiff as a gull's leg." : "Still won't budge. I need to loosen that rust somehow."]]);
      }
    } else if (item === 'tinderbox' && target === 'lamp') {
      fl.lampLit = true;
      state.litT = 0;
      emit('ignite');
      say([['wren', 'Flint... steel... come on, catch... There!']]);
    } else if (item === 'oil' && target === 'door') {
      mem.oiledDoor = true;
      emit('oil');
      say([['wren', fl.hasKey ? "Oil on the hinges... but it's the key that's stuck, not the door." : 'Oil on the hinges. They squeak less, but the lock is still shut. It needs the key.']]);
    } else if (item === 'oil' && target === 'key') {
      say([['wren', "Easier to oil it in my hand. I'll take it down first."]]);
    } else if (item === 'oil' && target === 'soot') {
      mem.oiledSoot = true;
      emit('meow');
      say([['wren', 'Soot gives me a look that could curdle milk. Fine. No oil for the cat.']]);
    } else if (item === 'tinderbox' && target === 'soot') {
      mem.burnedSoot = true;
      emit('meow');
      say([['wren', 'Soot puffs up to twice his size. Right. Sorry. Not the cat.']]);
    } else if (item === 'key' && target === 'soot') {
      emit('meow');
      say([['wren', 'Soot sniffs the key and sneezes. Rust.']]);
    } else if (target === 'lamp') {
      say([['wren', item === 'oil' ? "The reservoir's already full; Grandad filled it at dusk. It needs a flame." : "The lamp doesn't need a key. It needs a flame."]]);
    } else if (item === 'tinderbox' && target === 'door') {
      say([['wren', "Burn the door down? It'd take all night. There's a key for a reason."]]);
    } else if (target === 'window') {
      say([['wren', "Not through Mum's window."]]);
    } else if (target === 'ship') {
      say([['wren', item === 'tinderbox' ? "A tiny spark won't reach them out there. They need the great lamp." : "They're much too far away for that."]]);
    } else if (target === 'drawer') {
      say([['wren', "The drawer isn't locked, just swollen with damp. A good tug will do."]]);
    } else generic();
  }

  function combine(a, b) {
    const pair = [a, b].sort().join('+');
    if (pair === 'key+oil') {
      if (f().keyOiled) say([['wren', "It's oiled already. Any more and it'll slip right out of my fingers."]]);
      else {
        f().keyOiled = true;
        emit('oil');
        say([['wren', 'A few drops of oil, a good wiggle... the rust flakes away. The key turns freely now!']]);
      }
    } else if (pair === 'oil+tinderbox') say([['wren', 'Oil and sparks, in a gale? Grandad would have my hide.']]);
    else if (pair === 'key+tinderbox') say([['wren', 'They clink together. That is all they do.']]);
    else generic();
  }

  /** Click on (or number key for) satchel slot i: hold an item, put it back, or use the held one on it. */
  function slot(i) {
    if (busy() || !ITEMS[i]) return;
    const id = ITEMS[i].id;
    emit('click');
    if (!owns(id)) {
      say([['wren', MISSING[id]]]);
      return;
    }
    if (state.held === id) {
      state.held = null;
      return;
    }
    if (state.held) {
      const a = state.held;
      state.held = null;
      combine(a, id);
      return;
    }
    state.held = id;
    say([['wren', EXAMINE[id](f())]]);
  }

  function dropHeld() {
    state.held = null;
  }

  function sootStage() {
    const fl = f();
    if (state.won) return 'won';
    if (fl.doorOpen) return fl.hasTinder ? 'ready' : 'upNoTinder';
    if (fl.keyOiled) return 'oiled';
    if (fl.hasKey && fl.hasOil) return 'rustyWithOil';
    if (fl.hasKey) return m().triedRustyKey > 0 ? 'rustyNoOil' : 'rustyUntried';
    if (fl.hasOil) return 'oilNoKey';
    return 'noKey';
  }

  /** Soot's lines: what he remembers you did first (each only once), then his advice for where you are. */
  function sootTalk() {
    const mem = m();
    const stage = sootStage();
    if (stage === mem.lastStage) mem.stageTalks += 1;
    else {
      mem.stageTalks = 0;
      mem.lastStage = stage;
    }
    mem.talks += 1;
    emit('meow');
    const again = mem.stageTalks > 0;
    const lines = [['wren', OPENERS[(mem.talks - 1) % OPENERS.length]]];
    const remember = (key, text) => {
      if (mem[key] && !mem.mentioned[key]) {
        mem.mentioned[key] = true;
        lines.push(['soot', text]);
      }
    };
    remember('oiledSoot', 'Before you ask: no, I have not forgiven you for the oil can.');
    remember('burnedSoot', 'And keep that tinderbox away from my tail.');
    if (!state.flags.doorOpen) remember('oiledDoor', 'Oiling the door hinges was sweet. Useless, but sweet.');
    let line;
    switch (stage) {
      case 'won':
        line = again ? 'Now. About my supper.' : 'I never doubted you. Well. Once. Briefly.';
        break;
      case 'noKey':
        if (again) line = "Still here? The hook. By the door. I'd fetch it myself, but... paws.";
        else if (mem.triedLocked) line = 'I heard you rattle that door. Locked, of course. The key hangs where it always hangs: on the hook, right beside it.';
        else line = 'Mrrp. The Merryweather is out past the Teeth and the great lamp is dark. The lamp-room key hangs where it always hangs, Wren. By the door.';
        if (state.flags.hasTinder && !again) lines.push(['soot', 'A tinderbox already? Planning ahead. But first, that key.']);
        break;
      case 'oilNoKey':
        line = again ? 'Rusty things, Wren. What rusty thing hangs by the door?' : "Oil can, is it? Clever. Now, what in this lighthouse is rusty... and hangs on a hook by the door...";
        break;
      case 'rustyUntried':
        line = again ? 'Go on, try the door. I like a show.' : "That key's been on its hook since your grandad's day. More rust than brass. Try it if you like. I'll watch.";
        break;
      case 'rustyNoOil':
        line = again ? 'The shelf, keeper. The oil can. Not me.' : "I heard it grind. Rust, wasn't it? Your grandad oiled everything off that shelf: the hinges, the lamp gears, his boots. Me, once. Don't.";
        break;
      case 'rustyWithOil':
        if (again) line = 'Open your satchel, pick the oil, use it on the key. Do I have to do everything?';
        else if (mem.triedRustyKey > 0) line = "Still grinding? You've got a rusty key and an oil can. Put the one on the other. I'm a cat, and even I can see it.";
        else line = 'A rusty key and an oil can in the same satchel. Funny, that. Almost as if they belong together.';
        break;
      case 'oiled':
        line = again ? 'The door, Wren. The ship.' : 'Smells like the machine shed. Good. Now the door, before the Merryweather finds the Teeth.';
        break;
      case 'upNoTinder':
        if (mem.wentUpEmpty) line = 'Back down already? No flame, I would guess. The workbench drawer, Wren. You always forget the drawer.';
        else line = again ? 'A lamp does not light itself, you know.' : "Up you go. But mind: a lamp doesn't light itself. You'll want a flame up there.";
        break;
      default:
        line = mem.tinderEarly && !again ? 'Tinderbox before you even needed it. Your grandad would be proud. Now, up!' : 'Key, oil, tinderbox. You look like a proper keeper now. Go, up those stairs!';
    }
    lines.push(['soot', line]);
    say(lines);
  }

  function stepWren(dt) {
    const w = state.wren;
    if (!w.walking) return;
    const dx = w.tx - w.x;
    const dy = w.ty - w.y;
    const dist = Math.hypot(dx, dy);
    const move = WALK_SPEED * dt;
    if (Math.abs(dx) > 1) w.face = dx > 0 ? 1 : -1;
    if (dist <= move) {
      w.x = w.tx;
      w.y = w.ty;
      w.walking = false;
      const pending = w.pending;
      w.pending = null;
      if (pending) perform(pending);
    } else {
      w.x += (dx / dist) * move;
      w.y += (dy / dist) * move;
      w.phase += move / 26;
    }
  }

  function stepCues(dt) {
    if (!state.won) return;
    state.wonT += dt;
    const t = state.wonT;
    state.shipTurn = Math.min(1, Math.max(0, (t - 1.2) / 4));
    state.shipAway = Math.min(1, Math.max(0, (t - 5.2) / 18));
    if (t > 3.2 && !state.cues.horn) {
      state.cues.horn = true;
      emit('horn');
    }
    if (t > 4.4 && !state.cues.turned) {
      state.cues.turned = true;
      say([['wren', "She's turning! She's turning away from the Teeth!"], ['soot', "Told you you'd manage it. Mostly."]]);
    }
  }

  function step(dt) {
    state.time += dt;
    const d = state.dialogue;
    const line = d.lines[d.index];
    if (line) {
      if (d.chars < line.text.length) d.chars = Math.min(line.text.length, d.chars + TEXT_SPEED * dt);
      else d.idle += dt;
    }
    if (state.fade) {
      state.fade.t += dt;
      if (state.fade.t >= FADE_TIME) {
        if (state.fade.half === 'out') {
          enter(state.fade.to);
          state.fade = { half: 'in', t: 0, to: state.fade.to };
        } else state.fade = null;
      }
    } else stepWren(dt);
    if (state.litT >= 0) {
      state.litT += dt;
      if (state.litT >= LIT_CUTSCENE && !state.won && !state.fade) goScene('win');
    }
    stepCues(dt);
    // The Merryweather drifts closer as the night goes on: each step of the puzzle is a little later.
    const fl = state.flags;
    const done = [fl.hasKey, fl.hasOil, fl.keyOiled, fl.hasTinder, fl.doorOpen, m().sawLampRoom].filter(Boolean).length;
    const target = Math.min(0.92, 0.1 + done * 0.13 + Math.min(0.06, state.time / 1200));
    state.ship += (target - state.ship) * Math.min(1, dt * 0.4);
    // Lightning, now and then, far out to sea.
    state.flash = Math.max(0, state.flash - dt * 2.2);
    state.nextFlash -= dt;
    if (state.nextFlash <= 0) {
      state.flash = 1;
      state.nextFlash = 8 + nextRandom() * 10;
      emit('thunder');
    }
  }

  function takeEvents() {
    const list = state.events;
    state.events = [];
    return list;
  }

  function reset() {
    const fresh = freshState();
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, fresh);
  }

  return {
    state, reset, step, say, owns, itemName, itemStatus, activeHotspots, actionText, busy, dialoguePending,
    advanceDialogue, clickScene, slot, dropHeld, takeEvents, enter, combine, useItemOn, interact,
  };
}
