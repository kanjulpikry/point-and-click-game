// Lantern Light: mouse and keyboard. Turns pointer and key events into game commands, picks the
// hotspot under the pointer (ellipse, rounded rectangle or arched door shapes, in canvas pixels
// whatever size the page is), and shows the hand cursor over anything you can use.
//
// Mouse: click to walk or use a hotspot, click a satchel slot to hold an item, right-click to put
// it back. Keys: 1-9 select a hotspot (a satchel slot while the satchel is open), Tab cycles,
// Enter uses the selection, Space moves the dialogue on, I opens or closes the satchel, H shows
// every hotspot, Esc puts the held item back, M mutes, R restarts.

import { HEIGHT, WIDTH } from './config.js';

/** Whether canvas point (x, y) is inside a hotspot shape. */
export function hitTest(shape, x, y) {
  if (shape.ellipse) {
    const [cx, cy, rx, ry] = shape.ellipse;
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }
  if (shape.rect) {
    const [rx, ry, w, h] = shape.rect;
    return x >= rx && x <= rx + w && y >= ry && y <= ry + h;
  }
  if (shape.arch) {
    const [ax, ay, w, h] = shape.arch;
    const r = w / 2;
    if (x < ax || x > ax + w || y > ay + h) return false;
    if (y >= ay + r) return true;
    return Math.hypot(x - (ax + r), y - (ay + r)) <= r;
  }
  return false;
}

/**
 * Wire the page's events. `getHotspots` lists the live hotspots, top-most last; `onCommand`
 * receives { kind: 'scene' | 'slot' | 'select' | 'cycle' | 'use' | 'advance' | 'inventory' |
 * 'hint' | 'cancel' | 'mute' | 'restart', ... }. The view's hover and cursor are kept up to date.
 */
export function createInput(dom, view, getHotspots, onCommand) {
  const { canvas, slots, box } = dom;
  let last = null;

  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * WIDTH, y: ((e.clientY - r.top) / r.height) * HEIGHT };
  }

  function pick(x, y) {
    const list = getHotspots();
    for (let i = list.length - 1; i >= 0; i--) if (hitTest(list[i].shape, x, y)) return list[i];
    return null;
  }

  /** Re-pick under the resting pointer: hotspots come and go (and the ship moves) while it is still. */
  function refresh() {
    if (!last) {
      view.hover = null;
      return;
    }
    const h = pick(last.x, last.y);
    view.hover = h ? h.id : null;
    canvas.style.cursor = h ? 'pointer' : 'default';
  }

  canvas.addEventListener('pointermove', (e) => {
    last = toCanvas(e);
    view.cursor = last;
    refresh();
  });
  canvas.addEventListener('pointerleave', () => {
    last = null;
    view.cursor = null;
    view.hover = null;
  });
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    last = toCanvas(e);
    view.cursor = last;
    if (e.button === 2) {
      onCommand({ kind: 'cancel' });
      return;
    }
    if (e.button !== 0) return;
    onCommand({ kind: 'scene', x: last.x, y: last.y, hotspot: pick(last.x, last.y) });
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  slots.forEach((el, index) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      onCommand({ kind: 'slot', index });
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      onCommand({ kind: 'cancel' });
    });
  });
  box.addEventListener('click', () => onCommand({ kind: 'advance' }));

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    let cmd = null;
    if (k >= '1' && k <= '9') cmd = { kind: 'select', index: Number(k) - 1 };
    else if (k === 'Tab') cmd = { kind: 'cycle', dir: e.shiftKey ? -1 : 1 };
    else if (k === 'Enter') cmd = { kind: 'use' };
    else if (k === ' ') cmd = { kind: 'advance' };
    else if (k === 'i' || k === 'I') cmd = { kind: 'inventory' };
    else if (k === 'h' || k === 'H') cmd = { kind: 'hint' };
    else if (k === 'm' || k === 'M') cmd = { kind: 'mute' };
    else if (k === 'r' || k === 'R') cmd = { kind: 'restart' };
    else if (k === 'Escape') cmd = { kind: 'cancel' };
    if (!cmd) return;
    e.preventDefault();
    onCommand(cmd);
  });

  return { refresh, pick };
}
