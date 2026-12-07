// Lantern Light: all the painting, in canvas code only (no images). The storm sky, clouds,
// lightning and rain; the sea, the Teeth and the ship Merryweather; the cliff, the striped
// lighthouse and the keeper's cottage with its warm window; the lamp room at the top of the tower
// with the great lens; Wren (yellow oilskin, sou'wester, braid and hand lantern) and Soot the cat;
// the glowing hotspot outlines and name tags; the title and win banners; and the inventory strip's
// item icons and the dialogue box's portrait, which live in index.html's markup.
// Slow-changing layers (sky, land, room) are painted once into offscreen canvases and reused.

import { COLORS as C, FADE_TIME, HEIGHT, ITEMS, LANTERN, TEETH, WIDTH } from './config.js';
import { shipPose } from './world.js';

const TAU = Math.PI * 2;
const SERIF = 'Georgia, "Palatino Linotype", "Book Antiqua", "Times New Roman", serif';
const SANS = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function ellipse(g, cx, cy, rx, ry) {
  g.beginPath();
  g.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
}

function poly(g, pts) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
}

function glow(g, x, y, r, color, alpha) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color.replace('A', String(alpha)));
  gr.addColorStop(1, color.replace('A', '0'));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

function shapePath(g, shape) {
  if (shape.ellipse) ellipse(g, ...shape.ellipse);
  else if (shape.rect) roundRect(g, ...shape.rect);
  else if (shape.arch) {
    const [x, y, w, h] = shape.arch;
    const r = w / 2;
    g.beginPath();
    g.moveTo(x, y + h);
    g.lineTo(x, y + r);
    g.arc(x + r, y + r, r, Math.PI, 0);
    g.lineTo(x + w, y + h);
    g.closePath();
  }
}

// ---------------------------------------------------------------- sky, clouds, sea

function paintSky(g, horizon) {
  const gr = g.createLinearGradient(0, 0, 0, horizon);
  gr.addColorStop(0, C.skyTop);
  gr.addColorStop(0.55, C.skyMid);
  gr.addColorStop(1, C.skyLow);
  g.fillStyle = gr;
  g.fillRect(0, 0, WIDTH, horizon + 2);
  glow(g, 930, 120, 300, 'rgba(150, 170, 215, A)', 0.28);
  const band = g.createLinearGradient(0, horizon - 70, 0, horizon);
  band.addColorStop(0, 'rgba(86, 98, 124, 0)');
  band.addColorStop(1, 'rgba(110, 124, 150, 0.55)');
  g.fillStyle = band;
  g.fillRect(0, horizon - 70, WIDTH, 70);
}

function paintSea(g, top, bottom) {
  const gr = g.createLinearGradient(0, top, 0, bottom);
  gr.addColorStop(0, C.seaTop);
  gr.addColorStop(1, C.seaDeep);
  g.fillStyle = gr;
  g.fillRect(0, top, WIDTH, bottom - top);
  // The moon's glow on the water, under the clouds.
  const streak = g.createLinearGradient(0, top, 0, top + 160);
  streak.addColorStop(0, 'rgba(150, 175, 205, 0.22)');
  streak.addColorStop(1, 'rgba(150, 175, 205, 0)');
  g.fillStyle = streak;
  g.beginPath();
  g.moveTo(900, top);
  g.lineTo(960, top);
  g.lineTo(1040, top + 160);
  g.lineTo(820, top + 160);
  g.closePath();
  g.fill();
}

function makeCloudStrip(seed, width, height, count, dark, light, sizeMin, sizeMax) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const cx = r() * width;
    const cy = 30 + r() * (height - 110);
    const size = sizeMin + r() * (sizeMax - sizeMin);
    const blobs = [];
    const n = 5 + Math.floor(r() * 6);
    for (let k = 0; k < n; k++) blobs.push([cx + (r() - 0.5) * size * 2.6, cy + (r() - 0.3) * size * 0.5, size * (0.45 + r() * 0.6)]);
    for (const dx of [-width, 0, width]) {
      const path = (oy) => {
        g.beginPath();
        for (const [x, y, rad] of blobs) {
          g.moveTo(x + dx + rad, y + oy);
          g.arc(x + dx, y + oy, rad, 0, TAU);
        }
      };
      g.fillStyle = light;
      path(-5);
      g.fill();
      const gr = g.createLinearGradient(0, cy - size, 0, cy + size);
      gr.addColorStop(0, dark[0]);
      gr.addColorStop(1, dark[1]);
      g.fillStyle = gr;
      path(0);
      g.fill();
    }
  }
  return c;
}

function drawWaves(g, t, top, bottom, x0 = 0, x1 = WIDTH) {
  const rows = 24;
  for (let row = 0; row < rows; row++) {
    const k = row / (rows - 1);
    const y = top + (bottom - top) * Math.pow(k, 1.5) + 3;
    const len = 6 + 46 * k;
    const gap = 50 + 130 * k;
    const dir = row % 2 ? 1 : -1;
    const off = ((t * (8 + 26 * k) * dir + row * 71) % gap + gap) % gap;
    g.strokeStyle = `rgba(150, 192, 208, ${0.08 + 0.22 * k})`;
    g.lineWidth = 0.8 + 1.6 * k;
    g.beginPath();
    for (let x = x0 - gap + off; x < x1 + gap; x += gap) {
      const wob = Math.sin(x * 0.03 + t * 1.3 + row) * 3 * k;
      g.moveTo(x, y + wob);
      g.quadraticCurveTo(x + len / 2, y + wob - 2 - 3 * k, x + len, y + wob);
    }
    g.stroke();
  }
}

function drawShip(g, pose, t, lit) {
  const { x, y, scale, dir, rock } = pose;
  g.save();
  g.translate(x, y);
  g.rotate(rock);
  g.scale(scale * dir, scale);
  // Lantern glows first, so the hull sits over them.
  g.globalCompositeOperation = 'lighter';
  glow(g, 58, -26, 34, 'rgba(255, 210, 120, A)', 0.55);
  glow(g, -44, -24, 26, 'rgba(255, 120, 90, A)', 0.4);
  g.globalCompositeOperation = 'source-over';
  // Masts and rigging.
  g.strokeStyle = '#1a1412';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-12, -14);
  g.lineTo(-12, -86);
  g.moveTo(20, -14);
  g.lineTo(20, -98);
  g.stroke();
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(-48, -18);
  g.lineTo(-12, -86);
  g.lineTo(20, -98);
  g.lineTo(66, -22);
  g.stroke();
  // Sails, reefed for the storm, pale in the dark.
  const sail = lit ? '#d9d5c6' : '#9aa3b4';
  g.fillStyle = sail;
  const flap = Math.sin(t * 3) * 2;
  poly(g, [-30, -78, 4, -78, 6 + flap, -50, -32 + flap, -50]);
  g.fill();
  poly(g, [-28, -46, 4, -46, 6 + flap, -24, -30 + flap, -24]);
  g.fill();
  poly(g, [4, -92, 36, -92, 38 + flap, -62, 2 + flap, -62]);
  g.fill();
  poly(g, [24, -58, 60, -26, 24, -26]);
  g.fill();
  g.fillStyle = 'rgba(30, 36, 52, 0.35)';
  poly(g, [-30, -64, 6, -64, 6 + flap, -50, -32 + flap, -50]);
  g.fill();
  // Pennant.
  g.fillStyle = C.towerRed;
  poly(g, [20, -98, 34 + Math.sin(t * 6) * 3, -95, 20, -91]);
  g.fill();
  // Hull.
  g.fillStyle = '#2b1e19';
  g.beginPath();
  g.moveTo(-52, -18);
  g.lineTo(66, -22);
  g.quadraticCurveTo(54, 4, 36, 6);
  g.lineTo(-40, 6);
  g.quadraticCurveTo(-52, 0, -52, -18);
  g.fill();
  g.fillStyle = '#5b3b28';
  poly(g, [-50, -14, 62, -18, 60, -13, -49, -10]);
  g.fill();
  // Cabin windows and lanterns.
  g.fillStyle = C.warm;
  for (const wx of [-38, -28, -18]) g.fillRect(wx, -8, 4, 3);
  g.fillStyle = '#ffe9a8';
  ellipse(g, 58, -26, 3.5, 3.5);
  g.fill();
  g.fillStyle = '#ff8a6a';
  ellipse(g, -44, -24, 3, 3);
  g.fill();
  // Spray at the bow.
  g.fillStyle = 'rgba(210, 228, 236, 0.55)';
  for (let i = 0; i < 5; i++) {
    const a = (t * 1.7 + i * 0.37) % 1;
    ellipse(g, 60 + a * 14, 2 - a * 10, 3 + a * 4, 2 + a * 2);
    g.fill();
  }
  g.restore();
}

function drawTeeth(g, t, cx, cy, s) {
  const rocks = [
    [-60, 0, 30, 46], [-22, 6, 26, 62], [14, 2, 34, 38], [52, 8, 22, 30], [-92, 10, 18, 22],
  ];
  for (const [dx, dy, w, h] of rocks) {
    const x = cx + dx * s;
    const y = cy + dy * s;
    g.fillStyle = '#10151a';
    g.beginPath();
    g.moveTo(x - w * s, y);
    g.lineTo(x - w * 0.4 * s, y - h * s);
    g.lineTo(x - w * 0.1 * s, y - h * 0.8 * s);
    g.lineTo(x + w * 0.3 * s, y - h * 0.95 * s);
    g.lineTo(x + w * s, y);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(120, 140, 160, 0.25)';
    poly(g, [x - w * 0.4 * s, y - h * s, x - w * 0.1 * s, y - h * 0.8 * s, x - w * 0.3 * s, y - h * 0.4 * s]);
    g.fill();
  }
  // Surf breaking white around the rocks.
  for (let i = 0; i < 9; i++) {
    const a = (t * 0.6 + i * 0.29) % 1;
    const x = cx + (i - 4) * 22 * s;
    g.fillStyle = `rgba(214, 232, 240, ${0.5 * (1 - a)})`;
    ellipse(g, x, cy + 2 * s, (12 + a * 26) * s, (3 + a * 5) * s);
    g.fill();
  }
}

// ---------------------------------------------------------------- the outside: cliff, tower, cottage

function towerHalf(y) {
  return 58 + ((y - 176) * 24) / 392;
}

function paintLand(g, flags) {
  const r = rng(7);
  // Headland far across the bay.
  g.fillStyle = '#141a27';
  g.beginPath();
  g.moveTo(0, 412);
  g.lineTo(0, 386);
  g.quadraticCurveTo(60, 372, 120, 390);
  g.quadraticCurveTo(170, 380, 230, 400);
  g.lineTo(300, 412);
  g.closePath();
  g.fill();
  // Cliff face falling to the sea on the right.
  g.fillStyle = '#12171b';
  poly(g, [770, 552, 830, 556, 872, 584, 902, 626, 926, 676, 944, 720, 860, 720]);
  g.fill();
  g.strokeStyle = 'rgba(90, 105, 115, 0.35)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    const y = 572 + i * 17;
    g.moveTo(820 + i * 8, y);
    g.lineTo(860 + i * 10, y + 6);
    g.stroke();
  }
  // Ground on the cliff top.
  const ground = g.createLinearGradient(0, 548, 0, 720);
  ground.addColorStop(0, '#2b3b2e');
  ground.addColorStop(0.3, '#222d24');
  ground.addColorStop(1, '#121813');
  g.fillStyle = ground;
  g.beginPath();
  g.moveTo(0, 554);
  g.quadraticCurveTo(300, 544, 600, 550);
  g.lineTo(780, 552);
  g.lineTo(834, 562);
  g.lineTo(868, 594);
  g.lineTo(892, 640);
  g.lineTo(910, 720);
  g.lineTo(0, 720);
  g.closePath();
  g.fill();
  // The path in front of the cottage, worn pale, with puddles.
  g.fillStyle = 'rgba(96, 84, 68, 0.55)';
  g.beginPath();
  g.moveTo(110, 574);
  g.quadraticCurveTo(450, 566, 800, 578);
  g.lineTo(840, 600);
  g.quadraticCurveTo(450, 648, 70, 640);
  g.closePath();
  g.fill();
  for (const [px, py, rx] of [[520, 616, 36], [690, 602, 26], [300, 624, 30]]) {
    const pg = g.createLinearGradient(px - rx, py, px + rx, py);
    pg.addColorStop(0, 'rgba(60, 70, 90, 0.7)');
    pg.addColorStop(0.5, 'rgba(150, 140, 120, 0.6)');
    pg.addColorStop(1, 'rgba(60, 70, 90, 0.7)');
    g.fillStyle = pg;
    ellipse(g, px, py, rx, rx * 0.18);
    g.fill();
  }
  // Grass tufts along the cliff top.
  g.strokeStyle = '#36513b';
  g.lineWidth = 1.6;
  g.beginPath();
  for (let i = 0; i < 160; i++) {
    const x = r() * 840;
    const y = 552 + r() * 18 + (x > 760 ? (x - 760) * 0.3 : 0);
    const h = 5 + r() * 9;
    g.moveTo(x, y);
    g.lineTo(x - 3 - r() * 3, y - h);
    g.moveTo(x, y);
    g.lineTo(x + 1, y - h * 0.8);
  }
  g.stroke();
  // Fence posts and a sagging rope at the cliff edge.
  g.fillStyle = '#2a1d16';
  for (const [x, y] of [[752, 552], [796, 556], [838, 568]]) {
    g.fillRect(x - 3, y - 34, 6, 38);
  }
  g.strokeStyle = '#6b5440';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(752, 526);
  g.quadraticCurveTo(774, 536, 796, 528);
  g.quadraticCurveTo(818, 540, 838, 540);
  g.stroke();
  // Lobster pot and a buoy in the foreground.
  g.fillStyle = '#3c2c22';
  roundRect(g, 26, 586, 64, 34, 14);
  g.fill();
  g.strokeStyle = '#6d5643';
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(32 + i * 10, 588);
    g.lineTo(32 + i * 10, 618);
    g.stroke();
  }
  g.fillStyle = '#9a3a2c';
  ellipse(g, 92, 616, 12, 10);
  g.fill();
  g.fillStyle = '#d8d0c0';
  g.fillRect(84, 612, 16, 4);

  paintTower(g, flags, r);
  paintCottage(g, flags, r);
}

function paintTower(g, flags, r) {
  const cx = 220;
  // Stone plinth.
  const st = g.createLinearGradient(126, 0, 314, 0);
  st.addColorStop(0, '#5e5b66');
  st.addColorStop(1, '#2e2c34');
  g.fillStyle = st;
  poly(g, [126, 572, 314, 572, 306, 516, 134, 516]);
  g.fill();
  g.strokeStyle = 'rgba(15, 14, 20, 0.6)';
  g.lineWidth = 1.2;
  for (let row = 0; row < 4; row++) {
    const y = 516 + row * 14;
    g.beginPath();
    g.moveTo(130, y);
    g.lineTo(310, y);
    for (let x = 138 + (row % 2) * 14; x < 306; x += 28) {
      g.moveTo(x, y);
      g.lineTo(x, y + 14);
    }
    g.stroke();
  }
  // Tapered white body with red bands.
  const top = 176;
  const bottom = 518;
  const body = [cx - towerHalf(top), top, cx + towerHalf(top), top, cx + towerHalf(bottom), bottom, cx - towerHalf(bottom), bottom];
  g.save();
  poly(g, body);
  g.clip();
  g.fillStyle = C.towerWhite;
  g.fillRect(100, top, 240, bottom - top);
  g.fillStyle = C.towerRed;
  for (const [y0, y1] of [[196, 240], [304, 348], [412, 456]]) g.fillRect(100, y0, 240, y1 - y0);
  const shade = g.createLinearGradient(cx - 84, 0, cx + 84, 0);
  shade.addColorStop(0, 'rgba(10, 12, 30, 0.5)');
  shade.addColorStop(0.28, 'rgba(255, 255, 255, 0.05)');
  shade.addColorStop(0.6, 'rgba(10, 12, 30, 0.12)');
  shade.addColorStop(1, 'rgba(10, 12, 30, 0.7)');
  g.fillStyle = shade;
  g.fillRect(100, top, 240, bottom - top);
  g.fillStyle = 'rgba(20, 30, 70, 0.22)';
  g.fillRect(100, top, 240, bottom - top);
  // Rain streaks down the paint.
  g.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  g.lineWidth = 1;
  for (let i = 0; i < 30; i++) {
    const x = 150 + r() * 140;
    const y = top + r() * 300;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y + 20 + r() * 40);
    g.stroke();
  }
  g.restore();
  // Little windows up the stair.
  for (const [x, y, lit] of [[214, 270, false], [228, 378, true]]) {
    g.fillStyle = '#20232d';
    roundRect(g, x - 7, y - 12, 14, 24, 6);
    g.fill();
    g.fillStyle = lit ? 'rgba(255, 196, 110, 0.75)' : '#0d1018';
    roundRect(g, x - 5, y - 10, 10, 20, 5);
    g.fill();
  }
  // Gallery deck with corbels.
  g.fillStyle = C.iron;
  g.fillRect(cx - 82, 166, 164, 12);
  for (let x = cx - 74; x <= cx + 74; x += 14) poly(g, [x - 5, 178, x + 5, 178, x, 190]);
  g.fill();
  // Lantern house: iron base, glass, dome.
  g.fillStyle = '#2a2c34';
  g.fillRect(cx - 46, 148, 92, 18);
  g.fillStyle = '#1a2232';
  g.fillRect(cx - 42, 98, 84, 50);
  g.fillStyle = 'rgba(140, 170, 210, 0.18)';
  poly(g, [cx - 36, 146, cx - 20, 100, cx - 10, 100, cx - 26, 146]);
  g.fill();
  g.strokeStyle = '#14151b';
  g.lineWidth = 3;
  g.beginPath();
  for (const dx of [-42, -14, 14, 42]) {
    g.moveTo(cx + dx, 98);
    g.lineTo(cx + dx, 148);
  }
  g.moveTo(cx - 42, 123);
  g.lineTo(cx + 42, 123);
  g.stroke();
  const dome = g.createLinearGradient(cx - 48, 0, cx + 48, 0);
  dome.addColorStop(0, '#4b3436');
  dome.addColorStop(0.35, '#6a4a45');
  dome.addColorStop(1, '#22181c');
  g.fillStyle = dome;
  g.beginPath();
  g.ellipse(cx, 99, 50, 30, 0, Math.PI, TAU);
  g.closePath();
  g.fill();
  g.fillStyle = '#2a1e22';
  ellipse(g, cx, 66, 6, 6);
  g.fill();
  g.strokeStyle = '#2a1e22';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(cx, 62);
  g.lineTo(cx, 44);
  g.moveTo(cx - 12, 50);
  g.lineTo(cx + 12, 50);
  g.stroke();
  poly(g, [cx + 12, 50, cx + 6, 46, cx + 6, 54]);
  g.fillStyle = '#2a1e22';
  g.fill();
  // Railing in front of the lantern house.
  g.strokeStyle = '#15161c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(cx - 80, 146);
  g.lineTo(cx + 80, 146);
  for (let x = cx - 78; x <= cx + 78; x += 9) {
    g.moveTo(x, 146);
    g.lineTo(x, 166);
  }
  g.stroke();

  paintTowerDoor(g, flags);

  // Wall lantern by the door (its glow is drawn live).
  g.strokeStyle = C.iron;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(178, 446);
  g.lineTo(156, 446);
  g.lineTo(156, 452);
  g.stroke();
  g.fillStyle = C.iron;
  poly(g, [148, 456, 164, 456, 156, 450]);
  g.fill();
  g.fillStyle = '#ffd88a';
  g.fillRect(149, 457, 14, 18);
  g.strokeStyle = C.iron;
  g.lineWidth = 1.5;
  g.strokeRect(149, 457, 14, 18);
  g.fillRect(147, 475, 18, 3);

  // Key board and hook, with the brass key while it hangs there.
  g.fillStyle = C.woodLight;
  roundRect(g, 270, 436, 28, 12, 3);
  g.fill();
  g.strokeStyle = C.brass;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(284, 446);
  g.lineTo(284, 452);
  g.arc(288, 452, 4, Math.PI, Math.PI * 0.1, true);
  g.stroke();
  if (!flags.hasKey) paintKey(g, 286, 458, 1.25, false);
}

/** A brass key hanging bow-up from (x, y); rusty unless oiled. */
function paintKey(g, x, y, s, oiled) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const metal = oiled ? '#e3b94e' : '#a35a2a';
  const dark = oiled ? '#8e6a1e' : '#5e2e14';
  g.strokeStyle = metal;
  g.lineWidth = 3.4;
  ellipse(g, 0, 7, 6.5, 6.5);
  g.stroke();
  g.fillStyle = metal;
  g.fillRect(-1.8, 13, 3.6, 22);
  g.fillRect(1.8, 26, 6, 3.2);
  g.fillRect(1.8, 31, 5, 3.2);
  g.fillStyle = dark;
  if (!oiled) {
    for (const [fx, fy] of [[-1, 17], [0.5, 22], [-0.8, 29], [3, 27], [4, 7]]) g.fillRect(fx, fy, 1.6, 1.6);
  } else {
    g.fillStyle = 'rgba(255, 250, 220, 0.8)';
    g.fillRect(-1, 14, 1, 18);
  }
  g.restore();
}

function paintTowerDoor(g, flags) {
  const [x, y, w, h] = [190, 462, 64, 106];
  // Stone surround.
  g.fillStyle = C.stoneLight;
  shapePath(g, { arch: [x - 8, y - 8, w + 16, h + 8] });
  g.fill();
  g.strokeStyle = 'rgba(20, 18, 26, 0.6)';
  g.lineWidth = 1.2;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    g.beginPath();
    g.moveTo(x + w / 2 + Math.cos(a) * 32, y + 32 + Math.sin(a) * 32);
    g.lineTo(x + w / 2 + Math.cos(a) * 40, y + 32 + Math.sin(a) * 40);
    g.stroke();
  }
  if (flags.doorOpen) {
    const inner = g.createLinearGradient(0, y, 0, y + h);
    inner.addColorStop(0, '#2a1d14');
    inner.addColorStop(1, '#0b0a0e');
    g.fillStyle = inner;
    shapePath(g, { arch: [x, y, w, h] });
    g.fill();
    // Spiral stair steps catching warm light from above.
    for (let i = 0; i < 5; i++) {
      const sy = y + h - 10 - i * 16;
      g.fillStyle = `rgba(150, 110, 70, ${0.55 - i * 0.09})`;
      poly(g, [x + 18 + i * 3, sy, x + w - 4, sy - 6, x + w - 4, sy, x + 22 + i * 3, sy + 6]);
      g.fill();
    }
    glow(g, x + w / 2 + 10, y + 30, 40, 'rgba(255, 180, 90, A)', 0.25);
    // The door leaf, swung back inside.
    g.fillStyle = '#3b281b';
    poly(g, [x, y + h, x + 14, y + h - 4, x + 14, y + 22, x, y + 30]);
    g.fill();
  } else {
    const wood = g.createLinearGradient(x, 0, x + w, 0);
    wood.addColorStop(0, '#5a3b26');
    wood.addColorStop(1, '#3a2618');
    g.fillStyle = wood;
    shapePath(g, { arch: [x, y, w, h] });
    g.fill();
    g.save();
    shapePath(g, { arch: [x, y, w, h] });
    g.clip();
    g.strokeStyle = 'rgba(15, 10, 6, 0.6)';
    g.lineWidth = 1.5;
    for (let px = x + 12; px < x + w; px += 13) {
      g.beginPath();
      g.moveTo(px, y);
      g.lineTo(px, y + h);
      g.stroke();
    }
    g.fillStyle = C.iron;
    g.fillRect(x, y + 50, w, 6);
    g.fillRect(x, y + 86, w, 6);
    g.restore();
    g.fillStyle = '#7a7a84';
    for (let px = x + 6; px < x + w; px += 12) {
      g.fillRect(px, y + 52, 2, 2);
      g.fillRect(px, y + 88, 2, 2);
    }
    g.strokeStyle = C.iron;
    g.lineWidth = 2.5;
    ellipse(g, x + w - 13, y + 64, 5, 5);
    g.stroke();
    g.fillStyle = C.brass;
    roundRect(g, x + w - 17, y + 72, 9, 13, 2);
    g.fill();
    g.fillStyle = '#0a0a0a';
    ellipse(g, x + w - 12.5, y + 76, 1.6, 1.6);
    g.fill();
    g.fillRect(x + w - 13.2, y + 76, 1.4, 5);
  }
  g.fillStyle = '#65626d';
  g.fillRect(x - 10, y + h - 4, w + 20, 9);
}

function paintCottage(g, flags, r) {
  // Stone wall.
  g.fillStyle = '#1d1b22';
  g.fillRect(296, 388, 418, 182);
  for (let row = 0; row < 12; row++) {
    const y = 390 + row * 15;
    let x = 296 - r() * 20;
    while (x < 714) {
      const w = 20 + r() * 22;
      const shade = 58 + Math.floor(r() * 26);
      g.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade + 6})`;
      roundRect(g, Math.max(298, x + 1), y + 1, Math.min(w - 2, 712 - Math.max(298, x + 1)), 13, 3);
      g.fill();
      x += w;
    }
  }
  const wallShade = g.createLinearGradient(0, 388, 0, 570);
  wallShade.addColorStop(0, 'rgba(8, 8, 20, 0.62)');
  wallShade.addColorStop(0.35, 'rgba(8, 8, 20, 0.28)');
  wallShade.addColorStop(1, 'rgba(8, 8, 20, 0.42)');
  g.fillStyle = wallShade;
  g.fillRect(296, 388, 418, 182);
  // Roof of slate.
  const roof = [282, 398, 330, 312, 694, 312, 732, 398];
  g.fillStyle = '#272c3b';
  poly(g, roof);
  g.fill();
  g.save();
  poly(g, roof);
  g.clip();
  g.strokeStyle = 'rgba(10, 12, 20, 0.7)';
  g.lineWidth = 1;
  for (let y = 320, row = 0; y < 400; y += 10, row++) {
    g.beginPath();
    g.moveTo(270, y);
    g.lineTo(740, y);
    for (let x = 280 + (row % 2) * 9; x < 740; x += 18) {
      g.moveTo(x, y);
      g.lineTo(x, y + 10);
    }
    g.stroke();
  }
  const sheen = g.createLinearGradient(0, 312, 0, 398);
  sheen.addColorStop(0, 'rgba(160, 180, 220, 0.22)');
  sheen.addColorStop(1, 'rgba(160, 180, 220, 0)');
  g.fillStyle = sheen;
  g.fillRect(270, 312, 470, 90);
  g.restore();
  g.fillStyle = '#15161d';
  g.fillRect(328, 308, 368, 6);
  g.fillStyle = '#2b1f18';
  poly(g, [280, 396, 734, 396, 734, 404, 280, 404]);
  g.fill();
  // Chimney.
  g.fillStyle = '#45424c';
  g.fillRect(624, 260, 34, 54);
  g.fillStyle = '#2c2a31';
  g.fillRect(618, 254, 46, 8);
  g.fillStyle = '#6e3a2a';
  g.fillRect(634, 244, 14, 10);
  // The warm window: the scene's beating heart.
  g.fillStyle = '#21160f';
  g.fillRect(550, 406, 106, 90);
  const pane = g.createRadialGradient(603, 448, 6, 603, 450, 60);
  pane.addColorStop(0, '#fff0b8');
  pane.addColorStop(0.55, '#ffc865');
  pane.addColorStop(1, '#d9772a');
  g.fillStyle = pane;
  g.fillRect(558, 414, 90, 74);
  g.fillStyle = '#8e2a26';
  poly(g, [558, 414, 576, 414, 570, 460, 558, 488]);
  g.fill();
  poly(g, [648, 414, 630, 414, 636, 460, 648, 488]);
  g.fill();
  g.fillStyle = '#3a2416';
  roundRect(g, 586, 470, 16, 16, 3);
  g.fill();
  g.fillStyle = '#2f4a2c';
  for (const [lx, ly, lr] of [[590, 462, 7], [598, 458, 8], [594, 452, 6]]) {
    ellipse(g, lx, ly, lr, lr * 0.7);
    g.fill();
  }
  g.fillStyle = '#21160f';
  g.fillRect(600, 414, 5, 74);
  g.fillRect(558, 448, 90, 5);
  g.fillStyle = '#4a3324';
  g.fillRect(546, 494, 114, 7);
  // Shelf under the eaves: jars, rope and Grandad's oil can.
  g.fillStyle = C.woodLight;
  g.fillRect(350, 438, 130, 8);
  g.fillStyle = C.wood;
  poly(g, [360, 446, 372, 446, 360, 460]);
  g.fill();
  poly(g, [470, 446, 458, 446, 470, 460]);
  g.fill();
  g.fillStyle = 'rgba(130, 170, 140, 0.75)';
  roundRect(g, 356, 418, 16, 20, 3);
  g.fill();
  g.fillStyle = 'rgba(200, 140, 60, 0.75)';
  roundRect(g, 376, 424, 12, 14, 3);
  g.fill();
  g.strokeStyle = '#8a7350';
  g.lineWidth = 3;
  ellipse(g, 462, 430, 11, 7);
  g.stroke();
  ellipse(g, 462, 430, 6, 3.5);
  g.stroke();
  if (!flags.hasOil) paintOilCan(g, 420, 438, 1.1);
  // Workbench and its drawer.
  g.fillStyle = C.wood;
  g.fillRect(350, 506, 132, 34);
  g.fillRect(352, 538, 9, 32);
  g.fillRect(471, 538, 9, 32);
  g.fillStyle = C.woodLight;
  g.fillRect(342, 496, 148, 11);
  g.fillStyle = '#2e2018';
  g.fillRect(452, 486, 32, 4);
  g.fillStyle = '#5a5560';
  g.fillRect(476, 480, 12, 12);
  g.fillStyle = '#6a4a2e';
  g.fillRect(356, 484, 22, 12);
  if (flags.drawerOpen) {
    g.fillStyle = '#0e0a08';
    g.fillRect(376, 510, 80, 24);
    g.fillStyle = '#3a2618';
    poly(g, [372, 516, 460, 516, 466, 524, 366, 524]);
    g.fill();
    g.fillStyle = '#7a5434';
    g.fillRect(366, 524, 100, 22);
    g.fillStyle = C.brass;
    ellipse(g, 416, 535, 3.5, 3.5);
    g.fill();
  } else {
    g.fillStyle = '#76502f';
    g.fillRect(376, 510, 80, 24);
    g.strokeStyle = 'rgba(20, 12, 6, 0.6)';
    g.lineWidth = 1.2;
    g.strokeRect(376.5, 510.5, 79, 23);
    g.fillStyle = C.brass;
    ellipse(g, 416, 522, 3.5, 3.5);
    g.fill();
  }
  // Rain barrel.
  g.fillStyle = '#4a3020';
  roundRect(g, 668, 514, 40, 56, 6);
  g.fill();
  g.fillStyle = '#1b1f2b';
  ellipse(g, 688, 516, 20, 5);
  g.fill();
  g.fillStyle = C.iron;
  g.fillRect(668, 528, 40, 3);
  g.fillRect(668, 554, 40, 3);
}

/** Grandad's green oil can, its base centred at (x, y). */
function paintOilCan(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.strokeStyle = C.brass;
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(-8, -20);
  g.lineTo(-28, -36);
  g.stroke();
  g.strokeStyle = '#1a2a1e';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(13, -15, 7, -Math.PI / 2, Math.PI / 2);
  g.stroke();
  const body = g.createLinearGradient(-14, 0, 14, 0);
  body.addColorStop(0, '#2a4a34');
  body.addColorStop(0.4, '#4f8a5e');
  body.addColorStop(1, '#1e3426');
  g.fillStyle = body;
  poly(g, [-14, 0, 14, 0, 10, -26, -10, -26]);
  g.fill();
  g.fillStyle = C.brass;
  g.fillRect(-6, -31, 12, 5);
  g.fillStyle = '#b8a066';
  g.fillRect(-12, -14, 24, 4);
  g.restore();
}

/** The tinderbox: a tin box, its lid ajar, with a C-shaped steel striker. */
function paintTinderbox(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const tin = g.createLinearGradient(-16, 0, 16, 0);
  tin.addColorStop(0, '#6f6a62');
  tin.addColorStop(0.5, '#b7b0a0');
  tin.addColorStop(1, '#55504a');
  g.fillStyle = tin;
  roundRect(g, -16, -14, 32, 18, 4);
  g.fill();
  g.fillStyle = '#8b8577';
  poly(g, [-17, -14, 15, -14, 19, -24, -13, -24]);
  g.fill();
  g.fillStyle = '#2a2420';
  g.fillRect(-12, -14, 24, 3);
  g.strokeStyle = '#3a3a44';
  g.lineWidth = 3.4;
  g.beginPath();
  g.arc(10, 8, 9, Math.PI * 0.15, Math.PI * 1.85);
  g.stroke();
  g.fillStyle = '#d7d2c6';
  poly(g, [-20, 10, -10, 4, -6, 12, -16, 16]);
  g.fill();
  g.fillStyle = '#ffd36b';
  for (const [sx, sy] of [[2, -2], [6, -6], [-2, -8]]) {
    ellipse(g, sx, sy - 22, 1.6, 1.6);
    g.fill();
  }
  g.restore();
}

// ---------------------------------------------------------------- the lamp room

function paintRoom(g) {
  // Ceiling and the brass ring of the lantern.
  g.fillStyle = '#121019';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(WIDTH, 0);
  g.lineTo(WIDTH, 40);
  g.ellipse(640, -420, 900, 492, 0, 0.12, Math.PI - 0.12);
  g.lineTo(0, 40);
  g.closePath();
  g.fill();
  g.strokeStyle = C.brass;
  g.lineWidth = 5;
  g.beginPath();
  g.ellipse(640, -420, 900, 492, 0, 0.12, Math.PI - 0.12);
  g.stroke();
  // Glazing bars, leaning in toward the dome.
  for (const xb of [30, 330, 950, 1250]) {
    const xt = 640 + (xb - 640) * 0.9;
    const bar = g.createLinearGradient(xb - 10, 0, xb + 10, 0);
    bar.addColorStop(0, '#0c0d12');
    bar.addColorStop(0.5, '#3a3c46');
    bar.addColorStop(1, '#0c0d12');
    g.fillStyle = bar;
    poly(g, [xb - 9, 446, xb + 9, 446, xt + 7, 40, xt - 7, 40]);
    g.fill();
  }
  g.fillStyle = '#16171e';
  g.fillRect(0, 248, WIDTH, 6);
  // Lower wall of riveted iron with a brass sill.
  const wall = g.createLinearGradient(0, 440, 0, 534);
  wall.addColorStop(0, '#2c3632');
  wall.addColorStop(1, '#151b19');
  g.fillStyle = wall;
  g.fillRect(0, 440, WIDTH, 96);
  g.fillStyle = C.brass;
  g.fillRect(0, 436, WIDTH, 7);
  g.fillStyle = 'rgba(200, 200, 190, 0.35)';
  for (let x = 20; x < WIDTH; x += 40) {
    ellipse(g, x, 456, 2, 2);
    g.fill();
    ellipse(g, x, 520, 2, 2);
    g.fill();
  }
  // Wooden floor in perspective.
  const floor = g.createLinearGradient(0, 534, 0, 720);
  floor.addColorStop(0, '#3d2c1f');
  floor.addColorStop(1, '#1a120c');
  g.fillStyle = floor;
  g.fillRect(0, 534, WIDTH, 186);
  g.strokeStyle = 'rgba(10, 6, 3, 0.55)';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let x = -600; x <= 1880; x += 80) {
    const k = (534 - 250) / (720 - 250);
    g.moveTo(640 + (x - 640) * k, 534);
    g.lineTo(x, 720);
  }
  for (const y of [556, 590, 640, 706]) {
    g.moveTo(0, y);
    g.lineTo(WIDTH, y);
  }
  g.stroke();
  // Stair hatch, front left.
  const hole = g.createRadialGradient(158, 600, 10, 158, 596, 100);
  hole.addColorStop(0, '#000');
  hole.addColorStop(1, '#120c08');
  g.fillStyle = '#5a3f2a';
  ellipse(g, 158, 592, 104, 40);
  g.fill();
  g.fillStyle = hole;
  ellipse(g, 158, 594, 94, 33);
  g.fill();
  for (let i = 0; i < 4; i++) {
    g.fillStyle = `rgba(120, 86, 56, ${0.7 - i * 0.15})`;
    poly(g, [110 + i * 20, 572 + i * 9, 200, 588 + i * 6, 200, 594 + i * 6, 104 + i * 20, 580 + i * 9]);
    g.fill();
  }
  g.strokeStyle = C.brass;
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(158, 560, 100, 26, 0, Math.PI * 1.05, Math.PI * 1.95);
  for (const px of [70, 112, 158, 204, 246]) {
    const py = 560 + Math.abs(px - 158) * 0.12 - 24;
    g.moveTo(px, py + 4);
    g.lineTo(px, py + 40);
  }
  g.stroke();
  // Desk with the keeper's logbook, right front.
  g.fillStyle = '#4a3222';
  g.fillRect(990, 532, 140, 10);
  g.fillStyle = '#2f2016';
  g.fillRect(996, 542, 8, 60);
  g.fillRect(1116, 542, 8, 60);
  g.fillStyle = '#5a2f22';
  poly(g, [1000, 534, 1116, 534, 1112, 528, 1004, 528]);
  g.fill();
  g.fillStyle = '#d9ccb0';
  poly(g, [1006, 528, 1056, 530, 1058, 506, 1012, 502]);
  g.fill();
  poly(g, [1058, 530, 1110, 528, 1104, 502, 1060, 506]);
  g.fill();
  g.strokeStyle = 'rgba(60, 50, 40, 0.6)';
  g.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(1016, 510 + i * 4);
    g.lineTo(1050, 512 + i * 4);
    g.moveTo(1064, 512 + i * 4);
    g.lineTo(1098, 510 + i * 4);
    g.stroke();
  }
  g.fillStyle = '#14141c';
  roundRect(g, 1116, 518, 10, 12, 3);
  g.fill();
  g.strokeStyle = '#e8e2d2';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(1120, 520);
  g.quadraticCurveTo(1132, 500, 1142, 490);
  g.stroke();
  // Great lamp: pedestal, clockwork, and the beehive lens.
  g.fillStyle = '#1d1f26';
  poly(g, [586, 602, 694, 602, 670, 582, 610, 582]);
  g.fill();
  poly(g, [622, 584, 658, 584, 654, 474, 626, 474]);
  g.fill();
  g.fillStyle = '#3b3220';
  roundRect(g, 606, 520, 68, 40, 4);
  g.fill();
  g.strokeStyle = C.brass;
  g.lineWidth = 2;
  g.strokeRect(606, 520, 68, 40);
  ellipse(g, 640, 540, 11, 11);
  g.stroke();
  g.fillStyle = C.brass;
  g.fillRect(612, 470, 56, 6);
  g.fillRect(596, 580, 88, 4);
  paintLens(g);
}

function lensHalf(y) {
  const k = (y - 316) / 172;
  return 30 + 98 * Math.sqrt(Math.max(0, 1 - k * k));
}

function paintLens(g) {
  for (let y = 150; y < 474; y += 14) {
    const w = lensHalf(y + 7);
    const gr = g.createLinearGradient(640 - w, 0, 640 + w, 0);
    gr.addColorStop(0, '#13262b');
    gr.addColorStop(0.22, '#6b9ea2');
    gr.addColorStop(0.4, '#244448');
    gr.addColorStop(0.62, '#8bbfc0');
    gr.addColorStop(0.8, '#2a4c50');
    gr.addColorStop(1, '#0f1e22');
    g.fillStyle = gr;
    roundRect(g, 640 - w, y, w * 2, 12, 5);
    g.fill();
    g.fillStyle = '#7a5d26';
    g.fillRect(640 - w, y + 12, w * 2, 2);
  }
  // Bull's-eye panel.
  g.fillStyle = '#1b3236';
  ellipse(g, 640, 316, 50, 50);
  g.fill();
  g.strokeStyle = 'rgba(170, 215, 215, 0.7)';
  g.lineWidth = 2;
  for (const rr of [12, 22, 32, 42, 50]) {
    ellipse(g, 640, 316, rr, rr);
    g.stroke();
  }
  // Brass frame bars following the lens.
  g.strokeStyle = C.brass;
  g.lineWidth = 3;
  for (const k of [-0.62, 0.62]) {
    g.beginPath();
    for (let y = 150; y <= 474; y += 6) {
      const x = 640 + lensHalf(y) * k;
      if (y === 150) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.fillStyle = C.brass;
  g.fillRect(604, 140, 72, 10);
  ellipse(g, 640, 134, 12, 8);
  g.fill();
}

// ---------------------------------------------------------------- Wren and Soot

/** Wren, feet at (x, y), about 150 px tall at scale 1, facing 1 (right) or -1 (left). */
export function drawWren(g, x, y, scale, face, phase, walking, t) {
  const swing = walking ? Math.sin(phase) : 0;
  const bob = walking ? Math.abs(Math.cos(phase)) * 3 : Math.sin(t * 2) * 0.7;
  g.save();
  g.translate(x, y);
  g.scale(scale * face, scale);
  g.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ellipse(g, 0, 0, 28, 6);
  g.fill();
  g.translate(0, -bob);
  // Legs and boots.
  const leg = (a, color) => {
    const hx = a > 0 ? 4 : -4;
    const fx = hx + Math.sin(a) * 48;
    const fy = -54 + Math.cos(a) * 50;
    g.strokeStyle = color;
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(hx, -56);
    g.lineTo(fx, fy - 8);
    g.stroke();
    g.fillStyle = C.boots;
    roundRect(g, fx - 6, fy - 14, 13, 14, 4);
    g.fill();
    roundRect(g, fx - 6, fy - 6, 18, 7, 3);
    g.fill();
  };
  leg(-swing * 0.5, '#1f2633');
  // Braid, behind everything above the waist.
  const sway = Math.sin(t * 2.2) * 2 + swing * 3;
  g.fillStyle = C.hair;
  for (let i = 0; i < 5; i++) {
    ellipse(g, -12 - i * 1.5 + sway * (i / 5), -124 + i * 6, 4.4, 4);
    g.fill();
  }
  g.fillStyle = C.scarf;
  poly(g, [-18 + sway, -96, -12 + sway, -98, -14 + sway, -90, -20 + sway, -90]);
  g.fill();
  // Back arm.
  g.strokeStyle = C.coatShade;
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-8, -108);
  g.lineTo(-14 - swing * 7, -72);
  g.stroke();
  // Oilskin coat.
  const hem = swing * 3;
  const coat = g.createLinearGradient(-28, 0, 28, 0);
  coat.addColorStop(0, C.coatShade);
  coat.addColorStop(0.55, C.coat);
  coat.addColorStop(1, '#ffd36a');
  g.fillStyle = coat;
  g.beginPath();
  g.moveTo(-14, -114);
  g.lineTo(14, -114);
  g.quadraticCurveTo(20, -90, 28 + hem, -48);
  g.quadraticCurveTo(0, -42, -27 + hem, -48);
  g.quadraticCurveTo(-20, -90, -14, -114);
  g.fill();
  g.strokeStyle = 'rgba(80, 50, 10, 0.55)';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = '#5a3a10';
  for (const by of [-100, -86, -72]) {
    ellipse(g, 7, by, 1.8, 1.8);
    g.fill();
  }
  g.strokeStyle = 'rgba(120, 80, 14, 0.7)';
  g.beginPath();
  g.moveTo(4, -112);
  g.quadraticCurveTo(8, -80, 6, -46);
  g.moveTo(-18, -70);
  g.lineTo(-6, -70);
  g.stroke();
  leg(swing * 0.5, C.trousers);
  // Scarf, its tail streaming in the wind.
  g.fillStyle = C.scarf;
  roundRect(g, -13, -120, 26, 9, 4);
  g.fill();
  const flut = Math.sin(t * 7) * 3;
  g.beginPath();
  g.moveTo(-10, -116);
  g.quadraticCurveTo(-24, -114 + flut, -34, -108 - flut);
  g.lineTo(-32, -102 - flut);
  g.quadraticCurveTo(-22, -108, -8, -111);
  g.fill();
  // Head.
  g.fillStyle = C.skin;
  ellipse(g, 3, -131, 12.5, 13);
  g.fill();
  g.fillStyle = C.hair;
  g.beginPath();
  g.ellipse(-2, -133, 11, 11, 0, Math.PI * 0.55, Math.PI * 1.45);
  g.fill();
  g.fillStyle = '#2a1a12';
  ellipse(g, 10, -132, 1.8, 2.2);
  g.fill();
  g.fillStyle = 'rgba(230, 110, 100, 0.5)';
  ellipse(g, 8, -125, 3.2, 2.2);
  g.fill();
  g.fillStyle = C.skin;
  ellipse(g, 15.5, -129, 2.2, 2.2);
  g.fill();
  g.strokeStyle = '#7a4030';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(9, -122);
  g.lineTo(13, -122.5);
  g.stroke();
  // Sou'wester hat: dome, brim, and the long back brim.
  g.fillStyle = C.coatShade;
  g.beginPath();
  g.moveTo(-10, -138);
  g.quadraticCurveTo(-26, -134, -30, -122);
  g.quadraticCurveTo(-20, -126, -8, -130);
  g.fill();
  g.fillStyle = C.coat;
  g.beginPath();
  g.ellipse(2, -138, 15, 12, 0, Math.PI, TAU);
  g.fill();
  g.fillStyle = '#e3a52a';
  g.beginPath();
  g.ellipse(2, -137, 23, 5, -0.08, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(80, 50, 10, 0.5)';
  g.lineWidth = 1.2;
  g.stroke();
  // Front arm and the hand lantern.
  const lanternSwing = Math.sin(t * 3) * 0.08 + swing * 0.2;
  g.strokeStyle = C.coat;
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(8, -106);
  g.quadraticCurveTo(18, -92, 22, -78);
  g.stroke();
  g.fillStyle = C.skin;
  ellipse(g, 22, -76, 4.5, 4.5);
  g.fill();
  g.save();
  g.translate(22, -74);
  g.rotate(lanternSwing);
  g.strokeStyle = C.iron;
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(0, 4, 6, Math.PI, 0);
  g.stroke();
  g.fillStyle = C.iron;
  poly(g, [-8, 6, 8, 6, 0, 1]);
  g.fill();
  g.fillStyle = '#ffe2a0';
  g.fillRect(-6, 7, 12, 15);
  g.fillStyle = '#fff6d6';
  ellipse(g, 0, 15, 2.4, 4);
  g.fill();
  g.strokeStyle = C.iron;
  g.lineWidth = 1.4;
  g.strokeRect(-6, 7, 12, 15);
  g.fillStyle = C.iron;
  g.fillRect(-8, 22, 16, 3);
  g.restore();
  g.restore();
}

/** Where Wren's hand lantern hangs, for its glow. */
function wrenLanternAt(w, scale) {
  return { x: w.x + 22 * scale * w.face, y: w.y - 60 * scale };
}

/** Soot, feet at (x, y), a black cat about 56 px tall at scale 1, lit from the upper right. */
export function drawSoot(g, x, y, scale, t, face = 1) {
  g.save();
  g.translate(x, y);
  g.scale(scale * face, scale);
  g.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ellipse(g, 0, 0, 24, 5);
  g.fill();
  const tailFlick = Math.sin(t * 1.7) * 4;
  const body = (ox, oy) => {
    g.beginPath();
    g.moveTo(-15 + ox, oy);
    g.bezierCurveTo(-20 + ox, -18 + oy, -14 + ox, -34 + oy, -2 + ox, -36 + oy);
    g.bezierCurveTo(10 + ox, -36 + oy, 18 + ox, -18 + oy, 15 + ox, oy);
    g.closePath();
    g.moveTo(12 + ox, -42 + oy);
    g.arc(0 + ox, -42 + oy, 12, 0, TAU);
    g.moveTo(-11 + ox, -46 + oy);
    g.lineTo(-10 + ox, -60 + oy);
    g.lineTo(-2 + ox, -52 + oy);
    g.closePath();
    g.moveTo(3 + ox, -52 + oy);
    g.lineTo(10 + ox, -60 + oy);
    g.lineTo(11 + ox, -46 + oy);
    g.closePath();
  };
  const tail = (ox, oy) => {
    g.beginPath();
    g.moveTo(12 + ox, -4 + oy);
    g.quadraticCurveTo(30 + ox, -2 + oy, 24 + ox, -16 + oy + tailFlick * 0.3);
    g.quadraticCurveTo(22 + ox, -24 + oy, 28 + ox + tailFlick, -30 + oy);
  };
  // Rim light first, offset toward the lamp, then the black cat over it.
  g.fillStyle = C.catRim;
  body(1.6, -1.2);
  g.fill();
  g.lineCap = 'round';
  g.strokeStyle = C.catRim;
  g.lineWidth = 7;
  tail(1.4, -1);
  g.stroke();
  g.fillStyle = C.cat;
  body(0, 0);
  g.fill();
  g.strokeStyle = C.cat;
  g.lineWidth = 6;
  tail(0, 0);
  g.stroke();
  // Eyes: glowing, slit pupils, a slow blink now and then.
  const blink = t % 4.6 < 0.14 ? 0.15 : 1;
  for (const ex of [-5, 5]) {
    g.fillStyle = C.catEye;
    g.beginPath();
    g.ellipse(ex, -43, 3.6, 2.6 * blink, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#0a0a0a';
    g.fillRect(ex - 0.7, -43 - 2.2 * blink, 1.4, 4.4 * blink);
  }
  g.fillStyle = '#d88a9a';
  poly(g, [-1.6, -38, 1.6, -38, 0, -36]);
  g.fill();
  g.strokeStyle = 'rgba(220, 220, 230, 0.5)';
  g.lineWidth = 0.8;
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(s * 3, -37);
    g.lineTo(s * 16, -39);
    g.moveTo(s * 3, -36);
    g.lineTo(s * 16, -34);
  }
  g.stroke();
  g.restore();
}

// ---------------------------------------------------------------- hotspots, labels, banners, cursor

function drawHotspot(g, h, mode, t, i) {
  // mode: 'hot' (hovered or selected), 'hint' (every hotspot shown), or 'idle' (a soft twinkle only).
  if (mode === 'idle') {
    const c = shapeCentre(h.shape);
    const a = 0.35 + 0.35 * Math.sin(t * 3 + i * 1.7);
    g.save();
    g.globalCompositeOperation = 'lighter';
    glow(g, c[0], c[1], 14, 'rgba(255, 220, 130, A)', a * 0.6);
    g.fillStyle = `rgba(255, 238, 190, ${a})`;
    poly(g, [c[0], c[1] - 6, c[0] + 1.5, c[1] - 1.5, c[0] + 6, c[1], c[0] + 1.5, c[1] + 1.5, c[0], c[1] + 6, c[0] - 1.5, c[1] + 1.5, c[0] - 6, c[1], c[0] - 1.5, c[1] - 1.5]);
    g.fill();
    g.restore();
    return;
  }
  const hot = mode === 'hot';
  const pulse = 0.75 + 0.25 * Math.sin(t * 4);
  g.save();
  shapePath(g, h.shape);
  if (hot) {
    g.fillStyle = 'rgba(255, 220, 124, 0.12)';
    g.fill();
  }
  g.shadowColor = C.glow;
  g.shadowBlur = hot ? 18 : 10;
  g.lineWidth = hot ? 3 : 2;
  g.strokeStyle = hot ? `rgba(255, 232, 150, ${pulse})` : 'rgba(255, 220, 124, 0.75)';
  if (!hot) {
    g.setLineDash([9, 6]);
    g.lineDashOffset = -t * 18;
  }
  g.stroke();
  g.restore();
}

function shapeCentre(shape) {
  if (shape.ellipse) return [shape.ellipse[0], shape.ellipse[1]];
  const [x, y, w, h] = shape.rect ?? shape.arch;
  return [x + w / 2, y + h / 2];
}

function drawLabel(g, text, number, x, y, strong) {
  g.save();
  g.font = `${strong ? 700 : 600} ${strong ? 18 : 16}px ${SANS}`;
  const tw = g.measureText(text).width;
  const badge = number ? 24 : 0;
  const w = tw + 22 + badge;
  const h = strong ? 32 : 28;
  const lx = Math.min(WIDTH - w / 2 - 8, Math.max(w / 2 + 8, x));
  const ly = Math.min(620, Math.max(h / 2 + 6, y));
  roundRect(g, lx - w / 2, ly - h / 2, w, h, h / 2);
  g.fillStyle = C.label;
  g.shadowColor = 'rgba(0, 0, 0, 0.6)';
  g.shadowBlur = 8;
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = strong ? 2 : 1.2;
  g.strokeStyle = strong ? C.glow : 'rgba(201, 162, 74, 0.7)';
  g.stroke();
  if (number) {
    g.fillStyle = C.badge;
    ellipse(g, lx - w / 2 + 16, ly, 10, 10);
    g.fill();
    g.fillStyle = '#1a1208';
    g.font = `700 13px ${SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(number), lx - w / 2 + 16, ly + 0.5);
  }
  g.fillStyle = C.labelText;
  g.font = `${strong ? 700 : 600} ${strong ? 18 : 16}px ${SANS}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, lx - w / 2 + 11 + badge, ly + 1);
  g.restore();
}

function drawBanner(g, title, lines, alpha, cy) {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha = alpha;
  const cx = 830;
  roundRect(g, cx - 310, cy - 92, 620, 184, 18);
  g.fillStyle = 'rgba(9, 9, 22, 0.74)';
  g.fill();
  g.strokeStyle = C.brass;
  g.lineWidth = 2;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const big = title.length > 16 ? 38 : 66;
  g.font = `italic 700 ${big}px ${SERIF}`;
  const tg = g.createLinearGradient(0, cy - 70, 0, cy - 10);
  tg.addColorStop(0, '#fff3c4');
  tg.addColorStop(1, '#f0a83a');
  g.shadowColor = 'rgba(255, 170, 60, 0.85)';
  g.shadowBlur = 22;
  g.fillStyle = tg;
  g.fillText(title, cx, cy - 36);
  g.shadowBlur = 0;
  g.font = `500 18px ${SANS}`;
  g.fillStyle = '#efe3c6';
  lines.forEach((line, i) => g.fillText(line, cx, cy + 16 + i * 26));
  g.restore();
}

function drawHand(g, x, y) {
  g.save();
  g.translate(x - 7, y - 1);
  g.fillStyle = '#fffaf0';
  g.strokeStyle = '#1a1208';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(4, 14);
  g.lineTo(4, 3);
  g.quadraticCurveTo(7, -1, 10, 3);
  g.lineTo(10, 12);
  g.quadraticCurveTo(13, 9, 16, 12);
  g.quadraticCurveTo(19, 10, 21, 13);
  g.quadraticCurveTo(24, 11, 26, 15);
  g.lineTo(26, 24);
  g.quadraticCurveTo(25, 32, 18, 33);
  g.lineTo(10, 33);
  g.quadraticCurveTo(4, 30, 0, 22);
  g.lineTo(-2, 17);
  g.quadraticCurveTo(0, 13, 4, 17);
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(16, 12);
  g.lineTo(16, 18);
  g.moveTo(21, 13);
  g.lineTo(21, 19);
  g.stroke();
  g.restore();
}

function paintItemIcon(g, id, size, owned, oiled) {
  g.save();
  g.clearRect(0, 0, size, size);
  const s = size / 64;
  g.scale(s, s);
  if (!owned) {
    g.globalAlpha = 0.3;
    g.filter = 'grayscale(1)';
  }
  if (id === 'key') {
    g.translate(30, 10);
    g.rotate(0.6);
    paintKey(g, 0, 0, 1.4, oiled);
    if (oiled && owned) {
      g.fillStyle = 'rgba(255, 245, 200, 0.9)';
      ellipse(g, 8, 4, 2, 3);
      g.fill();
    }
  } else if (id === 'oil') paintOilCan(g, 36, 54, 1.25);
  else paintTinderbox(g, 32, 40, 1.15);
  g.restore();
}

function paintPortrait(g, who, size, t) {
  g.save();
  g.clearRect(0, 0, size, size);
  const bg = g.createRadialGradient(size / 2, size * 0.4, 4, size / 2, size / 2, size * 0.7);
  if (who === 'soot') {
    bg.addColorStop(0, '#4a4060');
    bg.addColorStop(1, '#14121e');
  } else {
    bg.addColorStop(0, '#ffcf7a');
    bg.addColorStop(1, '#5a3418');
  }
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);
  const k = size / 88;
  if (who === 'soot') drawSoot(g, size / 2, size * 0.5 + 44 * 1.9 * k, 1.9 * k, t);
  else drawWren(g, size / 2 - 6 * k, size * 0.5 + 132 * 1.75 * k, 1.75 * k, 1, 0, false, 1);
  g.restore();
}

// ---------------------------------------------------------------- the renderer

export function createRenderer(canvas, dom) {
  const ctx = canvas.getContext('2d');
  let ratio = 1;
  const layers = new Map();
  let farClouds = null;
  let nearClouds = null;
  const rain = [];
  const r = rng(99);
  for (let i = 0; i < 300; i++) rain.push({ x: r() * 1500, y: r() * HEIGHT, s: 600 + r() * 500, l: 10 + r() * 16, near: r() < 0.25 });
  const drops = [];
  for (let i = 0; i < 46; i++) drops.push({ x: r() * WIDTH, y: r(), s: 8 + r() * 30, rad: 1.5 + r() * 2.5 });
  const lastDom = { slots: [], speaker: '', text: '', more: null, dim: null, action: '', inv: null, portraitWho: '' };

  function layer(key, paint) {
    let c = layers.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.round(WIDTH * ratio);
      c.height = Math.round(HEIGHT * ratio);
      const g = c.getContext('2d');
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint(g);
      layers.set(key, c);
    }
    return c;
  }

  function resize(newRatio) {
    ratio = newRatio;
    canvas.width = Math.round(WIDTH * ratio);
    canvas.height = Math.round(HEIGHT * ratio);
    layers.clear();
    const cr = Math.min(ratio, 1.5);
    farClouds = { c: makeCloudStrip(3, Math.round(1600 * cr), Math.round(300 * cr), 14, ['#3a4566', '#1d2340'], 'rgba(110, 125, 160, 0.55)', 26 * cr, 46 * cr), k: cr };
    nearClouds = { c: makeCloudStrip(11, Math.round(1600 * cr), Math.round(240 * cr), 10, ['#232a46', '#0d1124'], 'rgba(90, 104, 140, 0.6)', 40 * cr, 64 * cr), k: cr };
  }

  function drawClouds(g, t, yOff, alpha) {
    for (const [strip, speed, y, a] of [[farClouds, 7, 10, 0.85], [nearClouds, 16, -20, 0.95]]) {
      const w = strip.c.width / strip.k;
      const h = strip.c.height / strip.k;
      const off = (t * speed) % w;
      g.globalAlpha = a * alpha;
      g.drawImage(strip.c, -off, y + yOff, w, h);
      g.drawImage(strip.c, -off + w, y + yOff, w, h);
    }
    g.globalAlpha = 1;
  }

  function drawLightning(g, s, horizon) {
    if (s.flash <= 0) return;
    g.fillStyle = `rgba(190, 205, 255, ${s.flash * 0.28})`;
    g.fillRect(0, 0, WIDTH, horizon);
    if (s.flash > 0.55) {
      const rr = rng(Math.floor(s.nextFlash * 1000));
      let x = 760 + rr() * 380;
      let y = 40;
      g.strokeStyle = `rgba(235, 240, 255, ${s.flash})`;
      g.lineWidth = 2.2;
      g.shadowColor = '#cfd8ff';
      g.shadowBlur = 14;
      g.beginPath();
      g.moveTo(x, y);
      while (y < horizon - 10) {
        x += (rr() - 0.5) * 40;
        y += 18 + rr() * 22;
        g.lineTo(x, Math.min(y, horizon - 10));
      }
      g.stroke();
      g.shadowBlur = 0;
    }
  }

  function drawRain(g, t, alpha) {
    g.lineCap = 'round';
    for (const near of [false, true]) {
      g.strokeStyle = near ? 'rgba(200, 220, 245, 0.42)' : C.rain;
      g.lineWidth = near ? 1.8 : 1.1;
      g.globalAlpha = alpha;
      g.beginPath();
      for (const d of rain) {
        if (d.near !== near) continue;
        const sp = near ? d.s * 1.4 : d.s;
        const y = (d.y + t * sp) % (HEIGHT + 40) - 20;
        const x = ((d.x - t * sp * 0.28) % 1500 + 1500) % 1500 - 110;
        const l = near ? d.l * 1.8 : d.l;
        g.moveTo(x, y);
        g.lineTo(x - l * 0.28, y + l);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  function drawSplashes(g, t) {
    const bucket = Math.floor(t * 12);
    const rr = rng(bucket);
    g.strokeStyle = 'rgba(200, 220, 240, 0.4)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i < 26; i++) {
      const x = rr() * 860;
      const y = 560 + rr() * 80;
      g.moveTo(x - 3, y - 2);
      g.lineTo(x, y);
      g.lineTo(x + 3, y - 2);
    }
    g.stroke();
  }

  function drawBeam(g, t) {
    const L = LANTERN;
    const phase = t * 0.8;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [sign, power] of [[-1, 0.45], [1, 1]]) {
      const c = Math.cos(phase) * sign;
      const len = 1500 * c;
      const bright = (0.22 + 0.5 * Math.abs(c)) * power;
      const spread = 30 + 46 * Math.abs(c);
      const gr = g.createLinearGradient(L.x, L.y, L.x + len, L.y + 40);
      gr.addColorStop(0, `rgba(255, 246, 205, ${bright})`);
      gr.addColorStop(0.6, `rgba(255, 228, 160, ${bright * 0.35})`);
      gr.addColorStop(1, 'rgba(255, 220, 150, 0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(L.x, L.y - 9);
      g.lineTo(L.x + len, L.y + 40 - spread);
      g.lineTo(L.x + len, L.y + 40 + spread);
      g.lineTo(L.x, L.y + 9);
      g.closePath();
      g.fill();
      if (sign === 1 && c > 0.2) {
        // Where the beam crosses the sea, the water lights up.
        const sx = L.x + len * 0.62;
        g.fillStyle = 'rgba(0,0,0,0)';
        const sg = g.createRadialGradient(sx, 470, 0, sx, 470, 220);
        sg.addColorStop(0, `rgba(255, 230, 170, ${0.22 * c})`);
        sg.addColorStop(1, 'rgba(255, 230, 170, 0)');
        g.fillStyle = sg;
        g.save();
        g.translate(sx, 470);
        g.scale(1, 0.22);
        g.translate(-sx, -470);
        g.fillRect(sx - 220, 250, 440, 440);
        g.restore();
      }
    }
    const face = Math.abs(Math.sin(phase));
    glow(g, L.x, L.y, 70 + 110 * face, 'rgba(255, 240, 190, A)', 0.55 + 0.35 * face);
    g.restore();
  }

  function drawBaseScene(g, s, view) {
    const fl = s.flags;
    g.drawImage(layer('sky-base', (lg) => {
      paintSky(lg, 412);
      paintSea(lg, 412, HEIGHT);
    }), 0, 0, WIDTH, HEIGHT);
    drawClouds(g, s.time, 0, 1);
    drawLightning(g, s, 412);
    drawWaves(g, s.time, 412, HEIGHT, 0, WIDTH);
    drawShip(g, shipPose(s, 'base'), s.time, fl.lampLit);
    drawTeeth(g, s.time, TEETH.x, TEETH.y, 1);
    const landKey = `land-${fl.hasKey}-${fl.hasOil}-${fl.drawerOpen}-${fl.doorOpen}`;
    g.drawImage(layer(landKey, (lg) => paintLand(lg, fl)), 0, 0, WIDTH, HEIGHT);
    // Live light: the window, the door lantern, chimney smoke, the great lamp.
    const t = s.time;
    const flicker = 0.88 + 0.12 * Math.sin(t * 7.3) * Math.sin(t * 3.1);
    g.save();
    g.globalCompositeOperation = 'lighter';
    glow(g, 603, 452, 200, 'rgba(255, 180, 80, A)', 0.26 * flicker);
    glow(g, 156, 466, 110, 'rgba(255, 190, 100, A)', 0.32 * flicker);
    g.save();
    g.translate(603, 596);
    g.scale(1, 0.2);
    glow(g, 0, 0, 170, 'rgba(255, 190, 100, A)', 0.28 * flicker);
    g.restore();
    g.save();
    g.translate(150, 578);
    g.scale(1, 0.22);
    glow(g, 0, 0, 90, 'rgba(255, 190, 100, A)', 0.3 * flicker);
    g.restore();
    g.restore();
    for (let i = 0; i < 8; i++) {
      const a = (t * 0.35 + i / 8) % 1;
      g.fillStyle = `rgba(120, 124, 146, ${0.28 * (1 - a)})`;
      ellipse(g, 641 - a * 170, 250 - a * 80 + Math.sin(a * 6 + i) * 4, 7 + a * 26, 6 + a * 18);
      g.fill();
    }
    if (fl.lampLit) {
      const gg = g.createRadialGradient(220, 124, 4, 220, 124, 60);
      gg.addColorStop(0, '#fffbe8');
      gg.addColorStop(1, '#ffc75a');
      g.fillStyle = gg;
      g.fillRect(180, 99, 80, 48);
      g.strokeStyle = '#3a2a1a';
      g.lineWidth = 2.5;
      g.beginPath();
      for (const dx of [-14, 14]) {
        g.moveTo(220 + dx, 99);
        g.lineTo(220 + dx, 147);
      }
      g.stroke();
    }
    // Soot and Wren, the nearer drawn last.
    const actors = [
      { y: 574, draw: () => drawSoot(g, 130, 574, 1.05, t, 1) },
      { y: s.wren.y, draw: () => drawWrenLit(g, s, 0.92 + (s.wren.y - 586) * 0.003) },
    ].sort((a, b) => a.y - b.y);
    for (const a of actors) a.draw();
    if (fl.lampLit) drawBeam(g, t);
    drawSplashes(g, t);
    drawRain(g, t, 1);
  }

  function drawWrenLit(g, s, scale) {
    const w = s.wren;
    const lan = wrenLanternAt(w, scale);
    g.save();
    g.globalCompositeOperation = 'lighter';
    glow(g, lan.x, lan.y, 70, 'rgba(255, 200, 110, A)', 0.35);
    g.restore();
    drawWren(g, w.x, w.y, scale, w.face, w.phase, w.walking, s.time);
  }

  function drawLampScene(g, s) {
    const fl = s.flags;
    const t = s.time;
    g.drawImage(layer('sky-lamp', (lg) => {
      paintSky(lg, 330);
      paintSea(lg, 330, 540);
    }), 0, 0, WIDTH, HEIGHT);
    drawClouds(g, t * 1.2, -10, 1);
    drawLightning(g, s, 330);
    drawWaves(g, t, 330, 450, 0, WIDTH);
    drawShip(g, shipPose(s, 'lamp'), t, fl.lampLit);
    drawTeeth(g, t, 960, 404, 0.6);
    drawRain(g, t * 0.8, 0.5);
    // Raindrops running down the glass.
    g.fillStyle = 'rgba(200, 220, 240, 0.28)';
    for (const d of drops) {
      const y = 50 + ((d.y * 390 + t * d.s) % 390);
      ellipse(g, d.x, y, d.rad * 0.7, d.rad);
      g.fill();
      g.fillRect(d.x - 0.5, y - d.rad * 4, 1, d.rad * 4);
    }
    g.drawImage(layer('room', (lg) => paintRoom(lg)), 0, 0, WIDTH, HEIGHT);
    const scale = 1.06 + (s.wren.y - 592) * 0.003;
    if (fl.lampLit) {
      const k = Math.min(1, s.litT / 0.8);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = k;
      g.beginPath();
      for (let y = 150; y <= 474; y += 6) g.lineTo(640 + lensHalf(y), y);
      for (let y = 474; y >= 150; y -= 6) g.lineTo(640 - lensHalf(y), y);
      g.closePath();
      const lg = g.createRadialGradient(640, 316, 10, 640, 316, 170);
      lg.addColorStop(0, 'rgba(255, 252, 230, 1)');
      lg.addColorStop(0.5, 'rgba(255, 210, 120, 0.7)');
      lg.addColorStop(1, 'rgba(255, 160, 60, 0.35)');
      g.fillStyle = lg;
      g.fill();
      glow(g, 640, 316, 560, 'rgba(255, 196, 110, A)', 0.4);
      g.strokeStyle = 'rgba(255, 236, 180, 0.12)';
      g.lineWidth = 26;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = t * 0.3 + (i * TAU) / 10;
        g.moveTo(640 + Math.cos(a) * 70, 316 + Math.sin(a) * 70);
        g.lineTo(640 + Math.cos(a) * 700, 316 + Math.sin(a) * 700);
      }
      g.stroke();
      g.restore();
      drawWren(g, s.wren.x, s.wren.y, scale, s.wren.face, s.wren.phase, s.wren.walking, t);
    } else {
      drawWrenLit(g, s, scale);
      // The room is dark but for Wren's hand lantern.
      const lan = wrenLanternAt(s.wren, scale);
      const dark = g.createRadialGradient(lan.x, lan.y, 30, lan.x, lan.y, 560);
      dark.addColorStop(0, 'rgba(4, 5, 14, 0)');
      dark.addColorStop(1, 'rgba(4, 5, 14, 0.5)');
      g.fillStyle = dark;
      g.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  function drawHotspots(g, s, view, hotspots) {
    const strong = new Set();
    if (view.hover) strong.add(view.hover);
    if (view.selected >= 0 && hotspots[view.selected]) strong.add(hotspots[view.selected].id);
    hotspots.forEach((h, i) => {
      const mode = strong.has(h.id) ? 'hot' : view.hint ? 'hint' : 'idle';
      drawHotspot(g, h, mode, s.time, i);
    });
    hotspots.forEach((h, i) => {
      if (strong.has(h.id)) return;
      if (view.hint) drawLabel(g, h.name, i + 1, h.label[0], h.label[1], false);
    });
    hotspots.forEach((h, i) => {
      if (!strong.has(h.id)) return;
      drawLabel(g, view.actionFor(h), i + 1, h.label[0], h.label[1], true);
    });
  }

  function updateDom(s, world, view) {
    ITEMS.forEach((it, i) => {
      const slot = dom.slots[i];
      const owned = world.owns(it.id);
      const status = world.itemStatus(it.id);
      const sig = `${owned}|${s.held === it.id}|${view.invMode && view.invSel === i}|${status}|${ratio}`;
      if (lastDom.slots[i] === sig) return;
      lastDom.slots[i] = sig;
      slot.root.classList.toggle('owned', owned);
      slot.root.classList.toggle('held', s.held === it.id);
      slot.root.classList.toggle('picked', view.invMode && view.invSel === i);
      slot.status.textContent = status;
      const size = slot.canvas.width;
      paintItemIcon(slot.canvas.getContext('2d'), it.id, size, owned, s.flags.keyOiled);
    });
    if (lastDom.inv !== view.invMode) {
      lastDom.inv = view.invMode;
      dom.strip.classList.toggle('open', view.invMode);
    }
    const d = s.dialogue;
    const line = d.lines[d.index];
    const who = line ? line.who : 'wren';
    const text = line ? line.text.slice(0, Math.floor(d.chars)) : '';
    if (who !== lastDom.speaker) {
      lastDom.speaker = who;
      dom.speaker.textContent = who === 'soot' ? 'Soot' : 'Wren';
      dom.box.classList.toggle('soot', who === 'soot');
      paintPortrait(dom.portrait.getContext('2d'), who, dom.portrait.width, 0);
    }
    if (text !== lastDom.text) {
      lastDom.text = text;
      dom.text.textContent = text;
    }
    const more = line ? d.chars >= line.text.length && d.index < d.lines.length - 1 : false;
    if (more !== lastDom.more) {
      lastDom.more = more;
      dom.more.hidden = !more;
    }
    const dim = !line || d.idle > 7;
    if (dim !== lastDom.dim) {
      lastDom.dim = dim;
      dom.box.classList.toggle('dim', dim);
    }
    const hotspots = view.hotspots;
    const target = hotspots.find((h) => h.id === view.hover) ?? (view.selected >= 0 ? hotspots[view.selected] : null);
    const action = view.actionFor(target ?? null) || (view.invMode ? 'Satchel open: 1-3 pick an item, Enter to hold or use it, I to close' : 'Click to walk. Hover the glowing spots.');
    if (action !== lastDom.action) {
      lastDom.action = action;
      dom.action.textContent = action;
    }
  }

  /** Paint one frame: the scene, the hotspots, the banners and the cursor, then the strip and dialogue. */
  function draw(s, world, view) {
    const g = ctx;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (s.scene === 'lamp') drawLampScene(g, s);
    else drawBaseScene(g, s, view);
    const vig = g.createRadialGradient(640, 380, 360, 640, 380, 860);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    g.fillStyle = vig;
    g.fillRect(0, 0, WIDTH, HEIGHT);
    const hotspots = view.hotspots;
    if (view.screen !== 'won' || s.wonT > 0.5) drawHotspots(g, s, view, hotspots);
    if (view.screen === 'title') {
      drawBanner(g, 'Lantern Light', ['Light the great lamp before the Merryweather finds the rocks.', 'Click or press Enter to begin'], 1, 238);
    } else if (view.screen === 'won') {
      const a = Math.min(1, Math.max(0, (s.wonT - 4.6) / 1.2));
      drawBanner(g, 'The Merryweather turns safely away', ['The great lamp burns over the Teeth. Well kept, Wren.', 'Thanks for playing Lantern Light. Press R to play again.'], a, 238);
    }
    if (s.fade) {
      const k = Math.min(1, s.fade.t / FADE_TIME);
      g.fillStyle = `rgba(0, 0, 0, ${s.fade.half === 'out' ? k : 1 - k})`;
      g.fillRect(0, 0, WIDTH, HEIGHT);
    }
    if (view.cursor) {
      const { x, y } = view.cursor;
      if (s.held) {
        g.save();
        g.translate(x + 10, y + 14);
        g.scale(0.55, 0.55);
        if (s.held === 'key') {
          g.rotate(0.6);
          paintKey(g, 10, -6, 1.3, s.flags.keyOiled);
        } else if (s.held === 'oil') paintOilCan(g, 30, 52, 1.1);
        else paintTinderbox(g, 30, 40, 1.1);
        g.restore();
      }
      if (view.paintCursor && view.hover) drawHand(g, x, y);
    }
    if (dom) updateDom(s, world, view);
  }

  return { draw, resize };
}
