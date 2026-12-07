// Lantern Light: boot, the game loop and the flow between screens. The page shows one of three
// screens: the title (the scene live behind the name, every hotspot outlined), play, and won (the
// lamp lit, the beam sweeping, the Merryweather turning away). Input arrives as commands; the world
// advances in fixed 1/60 s steps; the world's events become sounds; the renderer paints the frame.
//
// ?shot=start|play|dialogue|end stages that moment instead (see shots.js), paints it a few frames
// with the clock frozen and then sets window.__shotReady = true for the screenshot tool.

import { GAME_NAME, HEIGHT, ITEMS, STEP, WIDTH } from './config.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const TITLE_LINE = [['wren', "The Merryweather's lanterns, out past the Teeth... and the great lamp is dark! I have to get up there and light it."]];
const INTRO = [
  ['wren', "The Merryweather's heading straight for the Teeth, and the great lamp is dark!"],
  ['wren', "The lamp room's at the top of the tower. I need the key, and something to make a flame."],
  ['soot', 'Mrrrp. Talk to me if you get stuck, keeper. I notice things.'],
];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const canvas = $('game');
const status = $('status');
const slotEls = [...document.querySelectorAll('#inventory .slot')];
const dom = {
  strip: $('inventory'),
  box: $('dialogue'),
  speaker: $('speaker'),
  text: $('line'),
  more: $('more'),
  portrait: $('portrait'),
  action: $('action'),
  slots: slotEls.map((el) => ({ root: el, canvas: el.querySelector('canvas'), status: el.querySelector('.status') })),
};

const world = createWorld();
const renderer = createRenderer(canvas, dom);
const view = {
  screen: 'title',
  hover: null,
  selected: -1,
  hint: true,
  invMode: false,
  invSel: 0,
  cursor: null,
  paintCursor: false,
  hotspots: [],
  actionFor: (h) => world.actionText(h),
};

/** Scale the 1280x720 stage to the window, letterboxed, and paint at the screen's real resolution. */
function fit() {
  const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  const x = (window.innerWidth - WIDTH * scale) / 2;
  const y = (window.innerHeight - HEIGHT * scale) / 2;
  stage.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  renderer.resize(Math.min(2, Math.max(1, scale * (window.devicePixelRatio || 1))));
}

function runShot(name) {
  view.screen = stageShot(name, world, view);
  let painted = 0;
  function paint() {
    view.hotspots = world.activeHotspots();
    renderer.draw(world.state, world, view);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  const ready = document.fonts ? document.fonts.ready : Promise.resolve();
  ready.then(() => requestAnimationFrame(paint));
}

function runGame() {
  const audio = createAudio();
  let accumulator = 0;
  let last = performance.now();
  let lastScene = world.state.scene;
  let lastSpoken = '';

  world.say(TITLE_LINE);

  function startPlay() {
    view.screen = 'play';
    view.hint = false;
    world.say(INTRO);
    audio.play('click');
  }

  function restart() {
    world.reset();
    Object.assign(view, { screen: 'title', hover: null, selected: -1, hint: true, invMode: false, invSel: 0 });
    world.say(TITLE_LINE);
    accumulator = 0;
  }

  function command(cmd) {
    audio.unlock();
    if (cmd.kind === 'restart') return restart();
    if (cmd.kind === 'mute') return void audio.toggleMute();
    if (cmd.kind === 'hint') {
      view.hint = !view.hint;
      return;
    }
    if (view.screen === 'title') {
      if (['scene', 'use', 'advance', 'slot'].includes(cmd.kind)) startPlay();
      return;
    }
    const list = view.hotspots;
    switch (cmd.kind) {
      case 'scene':
        world.clickScene(cmd.x, cmd.y, cmd.hotspot);
        break;
      case 'slot':
        world.slot(cmd.index);
        break;
      case 'advance':
        world.advanceDialogue();
        break;
      case 'cancel':
        world.dropHeld();
        view.invMode = false;
        break;
      case 'inventory':
        view.invMode = !view.invMode;
        audio.play('click');
        break;
      case 'select':
        if (view.invMode) {
          if (cmd.index < ITEMS.length) view.invSel = cmd.index;
        } else if (cmd.index < list.length) view.selected = cmd.index;
        audio.play('click');
        break;
      case 'cycle':
        if (view.invMode) view.invSel = (view.invSel + cmd.dir + ITEMS.length) % ITEMS.length;
        else if (list.length > 0) view.selected = view.selected < 0 ? (cmd.dir > 0 ? 0 : list.length - 1) : (view.selected + cmd.dir + list.length) % list.length;
        break;
      case 'use':
        if (view.invMode) world.slot(view.invSel);
        else if (world.dialoguePending()) world.advanceDialogue();
        else if (view.selected >= 0 && list[view.selected]) {
          const h = list[view.selected];
          world.clickScene(h.walk[0], h.walk[1], h);
        }
        break;
      default:
    }
  }

  const input = createInput({ canvas, slots: slotEls, box: dom.box }, view, () => view.hotspots, command);

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP) {
      world.step(STEP);
      accumulator -= STEP;
    }
    for (const e of world.takeEvents()) audio.play(e);
    const s = world.state;
    if (s.won && view.screen === 'play') view.screen = 'won';
    if (s.scene !== lastScene) {
      lastScene = s.scene;
      view.selected = -1;
    }
    view.hotspots = world.activeHotspots();
    if (view.selected >= view.hotspots.length) view.selected = -1;
    input.refresh();
    renderer.draw(s, world, view);
    // Screen readers hear each new dialogue line.
    const line = s.dialogue.lines[s.dialogue.index];
    const spoken = line ? `${line.who === 'soot' ? 'Soot' : 'Wren'}: ${line.text}` : '';
    if (spoken !== lastSpoken) {
      lastSpoken = spoken;
      status.textContent = spoken;
    }
  }

  // A test handle: the world and view, and the same command entry point the keys and mouse use.
  window.__lantern = { world, view, command };
  requestAnimationFrame(frame);
}

document.title = GAME_NAME;
window.addEventListener('resize', fit);
fit();
if (shot) runShot(shot);
else runGame();
