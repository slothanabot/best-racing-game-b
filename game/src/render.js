// Everything drawn: the desert, the track, the cars, the dust, the HUD and the
// screens. The camera follows the player's car; the HUD is drawn in screen space
// so it stays off the road.

import { WORLD, PALETTE, FONT, RACE, TRACK_HALF_WIDTH } from './config.js';
import {
  CENTRELINE, SAMPLE_COUNT, TRACK_LENGTH, START, JUMP_ZONE, lateralOffset,
} from './track.js';
import { makeRng, randInt, randRange } from './rng.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_FINISH = 'finish';

const VIEW_W = 1280;
const VIEW_H = 720;

/** Format a millisecond time as M:SS.mmm. */
export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** The desert floor, painted once to an offscreen canvas: dunes, speckles, rocks, cacti. */
function paintDesert() {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(777);

  const grad = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  grad.addColorStop(0, PALETTE.sandLight);
  grad.addColorStop(0.5, PALETTE.sand);
  grad.addColorStop(1, PALETTE.sandDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // Long dune ridges: soft shaded bands sweeping across the sand.
  for (let i = 0; i < 26; i += 1) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    const w = 260 + rng() * 420;
    const h = 40 + rng() * 70;
    const rot = (rng() - 0.5) * 0.9;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    const g = ctx.createLinearGradient(0, -h, 0, h);
    g.addColorStop(0, 'rgba(255, 236, 190, 0.20)');
    g.addColorStop(0.55, 'rgba(185, 141, 78, 0.0)');
    g.addColorStop(1, 'rgba(140, 100, 50, 0.22)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Speckle: thousands of tiny grains so the sand is not flat.
  for (let i = 0; i < 5200; i += 1) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(120, 85, 40, 0.10)' : 'rgba(255, 240, 205, 0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Rocks and cacti, kept clear of the road.
  const nearTrack = (x, y) => {
    for (let i = 0; i < SAMPLE_COUNT; i += 8) {
      const p = CENTRELINE[i];
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < TRACK_HALF_WIDTH + 90) return true;
    }
    return false;
  };
  for (let i = 0; i < 90; i += 1) {
    const x = 40 + rng() * (WORLD.width - 80);
    const y = 40 + rng() * (WORLD.height - 80);
    if (nearTrack(x, y)) continue;
    const r = 5 + rng() * 12;
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 205, 0.25)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 46; i += 1) {
    const x = 40 + rng() * (WORLD.width - 80);
    const y = 40 + rng() * (WORLD.height - 80);
    if (nearTrack(x, y)) continue;
    drawCactus(ctx, x, y, 0.8 + rng() * 0.7);
  }
  return canvas;
}

/** One saguaro cactus, drawn in place on the desert canvas. */
function drawCactus(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = PALETTE.cactus;
  ctx.strokeStyle = PALETTE.cactus;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -34);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(-13, -14);
  ctx.lineTo(-13, -26);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(12, -20);
  ctx.lineTo(12, -30);
  ctx.stroke();
  ctx.restore();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.desert = paintDesert();
    this.camera = { x: START.x, y: START.y, zoom: 1 };
    this.rng = makeRng(4242);
  }

  /** Fit the 1280x720 logical view to the real canvas, keeping the aspect. */
  resize(width, height) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.viewScale = Math.min(this.canvas.width / VIEW_W, this.canvas.height / VIEW_H);
    this.dpr = dpr;
  }

  /** Ease the camera toward the player's car. */
  follow(x, y, dt) {
    const k = Math.min(1, dt * 5);
    this.camera.x += (x - this.camera.x) * k;
    this.camera.y += (y - this.camera.y) * k;
  }

  /** Draw the whole frame for `world`. */
  draw(world) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.sandDark;
    ctx.fillRect(0, 0, W, H);

    // World transform: centre the camera, zoom to the view.
    const zoom = this.viewScale * 0.92;
    ctx.setTransform(zoom, 0, 0, zoom, W / 2 - this.camera.x * zoom, H / 2 - this.camera.y * zoom);
    ctx.drawImage(this.desert, 0, 0);
    this.drawTrack(ctx);
    world.particles.drawSkids(ctx);
    for (const car of world.cars) this.drawCarShadow(ctx, car);
    for (const car of world.cars) this.drawCar(ctx, car);
    world.particles.drawDust(ctx);

    // HUD in screen space.
    ctx.setTransform(this.viewScale, 0, 0, this.viewScale, 0, 0);
    if (world.screen === SCREEN_TITLE) this.drawTitle(ctx, world);
    else if (world.screen === SCREEN_COUNTDOWN) this.drawCountdown(ctx, world);
    else if (world.screen === SCREEN_FINISH) this.drawFinish(ctx, world);
    else this.drawHud(ctx, world);
    if (world.screen === SCREEN_PLAY || world.screen === SCREEN_COUNTDOWN) this.drawMinimap(ctx, world);
  }

  /** The road: wide packed-sand band, pale edges, tyre lines, riverbed, start line. */
  drawTrack(ctx) {
    const path = new Path2D();
    CENTRELINE.forEach((p, i) => {
      if (i === 0) path.moveTo(p.x, p.y);
      else path.lineTo(p.x, p.y);
    });
    path.closePath();

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.roadEdge;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 14;
    ctx.stroke(path);
    ctx.strokeStyle = PALETTE.road;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    ctx.stroke(path);

    // Twin tyre lines worn into the road.
    for (const side of [-22, 22]) {
      ctx.strokeStyle = PALETTE.tyre;
      ctx.lineWidth = 7;
      ctx.globalAlpha = 0.5;
      const tyre = new Path2D();
      CENTRELINE.forEach((p, i) => {
        const nx = -Math.sin(p.angle) * side;
        const ny = Math.cos(p.angle) * side;
        if (i === 0) tyre.moveTo(p.x + nx, p.y + ny);
        else tyre.lineTo(p.x + nx, p.y + ny);
      });
      tyre.closePath();
      ctx.stroke(tyre);
      ctx.globalAlpha = 1;
    }

    // The dry riverbed: a pale blue-grey band crossing the road at the jump.
    const jp = CENTRELINE[JUMP_ZONE.centre];
    ctx.save();
    ctx.translate(jp.x, jp.y);
    ctx.rotate(jp.angle);
    ctx.fillStyle = PALETTE.riverbed;
    ctx.fillRect(-34, -TRACK_HALF_WIDTH - 22, 68, (TRACK_HALF_WIDTH + 22) * 2);
    ctx.fillStyle = PALETTE.riverbedDark;
    for (let i = -3; i <= 3; i += 1) ctx.fillRect(-30 + i * 10, -TRACK_HALF_WIDTH - 22, 3, (TRACK_HALF_WIDTH + 22) * 2);
    // Ramp chevrons warning of the jump.
    ctx.fillStyle = '#fff7e8';
    for (let i = 0; i < 3; i += 1) {
      const y = -54 + i * 54;
      ctx.beginPath();
      ctx.moveTo(-46, y - 12);
      ctx.lineTo(-34, y);
      ctx.lineTo(-46, y + 12);
      ctx.lineTo(-40, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Checkered start/finish line across the road.
    ctx.save();
    ctx.translate(START.x, START.y);
    ctx.rotate(START.angle);
    const cell = 13;
    for (let row = -1; row <= 1; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        const y = col * cell - 6 * cell;
        ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.checkLight : PALETTE.checkDark;
        ctx.fillRect(row * 13 - 19, y, 13, cell);
      }
    }
    ctx.restore();
  }

  /** Soft blob shadow under a car; airborne cars get a smaller, offset one. */
  drawCarShadow(ctx, car) {
    const lift = car.airborne ? (1 - car.airTime / 0.75) * 26 : 0;
    ctx.save();
    ctx.translate(car.x + lift * 0.5, car.y + lift * 0.5);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(40, 25, 10, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** One car: body, nose, cabin, stripes and number, leaning into its drift. */
  drawCar(ctx, car) {
    const lift = car.airborne ? Math.sin((1 - car.airTime / 0.75) * Math.PI) * 34 : 0;
    const scale = car.airborne ? 1 + Math.sin((1 - car.airTime / 0.75) * Math.PI) * 0.18 : 1;
    ctx.save();
    ctx.translate(car.x, car.y - lift);
    ctx.rotate(car.angle + car.drift * 0.25);
    ctx.scale(scale, scale);
    const L = car.length;
    const Wd = car.width;
    // Body.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-L / 2, -Wd / 2, L, Wd, 7);
    ctx.fill();
    // Nose and tail.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.roundRect(L / 2 - 10, -Wd / 2 + 3, 8, Wd - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-L / 2, -Wd / 2 + 2, 6, Wd - 4);
    // Cabin and windshield.
    ctx.fillStyle = 'rgba(20, 30, 45, 0.85)';
    ctx.beginPath();
    ctx.roundRect(-6, -Wd / 2 + 4, 16, Wd - 8, 4);
    ctx.fill();
    // Racing stripe.
    ctx.fillStyle = 'rgba(255, 247, 232, 0.85)';
    ctx.fillRect(-L / 2 + 8, -2, L - 18, 4);
    // Wheels.
    ctx.fillStyle = '#1d1a16';
    for (const [wx, wy] of [[-14, -Wd / 2 - 2], [12, -Wd / 2 - 2], [-14, Wd / 2 - 2], [12, Wd / 2 - 2]]) {
      ctx.fillRect(wx, wy, 10, 5);
    }
    // Number on the roof for the rivals; the player gets a star.
    ctx.fillStyle = '#fff7e8';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (car.slot === 0) ctx.fillText('★', 2, 0);
    else ctx.fillText(String(car.slot), 2, 0);
    ctx.restore();

    // Name tag above rivals, so the field is told apart at a glance.
    if (car.slot !== 0) {
      ctx.save();
      ctx.translate(car.x, car.y - 34 - lift);
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(40, 26, 10, 0.75)';
      const w = ctx.measureText(car.name).width + 10;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -9, w, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#fff7e8';
      ctx.fillText(car.name, 0, 1);
      ctx.restore();
    }
  }

  /** Rounded panel helper for the HUD. */
  panel(ctx, x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  /** The race HUD: lap, position, speed, time, last lap. */
  drawHud(ctx, world) {
    const player = world.player;
    const pos = world.positionOf(player);
    ctx.textBaseline = 'alphabetic';

    // Lap counter, top left.
    this.panel(ctx, 16, 14, 190, 64);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('LAP', 30, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px ' + FONT;
    ctx.fillText(`${Math.min(player.lap, RACE.laps)} / ${RACE.laps}`, 30, 66);

    // Position, top centre.
    this.panel(ctx, VIEW_W / 2 - 75, 14, 150, 64);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('POSITION', VIEW_W / 2, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px ' + FONT;
    ctx.fillText(`P${pos}`, VIEW_W / 2, 66);

    // Speed readout, top right.
    this.panel(ctx, VIEW_W - 206, 14, 190, 64);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 13px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText('SPEED', VIEW_W - 30, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px ' + FONT;
    const kmh = Math.round(Math.abs(player.speed) * 0.32);
    ctx.fillText(`${kmh}`, VIEW_W - 72, 66);
    ctx.font = '600 14px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', VIEW_W - 30, 66);

    // Race clock and last lap, bottom left.
    this.panel(ctx, 16, VIEW_H - 76, 250, 56);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 19px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(`TIME ${formatTime(world.raceMs)}`, 30, VIEW_H - 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 13px ' + FONT;
    ctx.fillText(player.lastLapMs ? `LAST LAP ${formatTime(player.lastLapMs)}` : 'LAST LAP --:--.---', 30, VIEW_H - 26);

    // Off-track warning.
    if (player.offTrack && Math.abs(player.speed) > 80) {
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 22px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SAND SLOWS YOU DOWN', VIEW_W / 2, 118);
    }
    // Final lap banner.
    if (player.lap === RACE.laps && world.screen === SCREEN_PLAY && !world.bannerShown) {
      ctx.fillStyle = '#ffd75e';
      ctx.font = 'bold 26px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('FINAL LAP!', VIEW_W / 2, 118);
    }
    // Airborne callout.
    if (player.airborne) {
      ctx.fillStyle = '#9be7ff';
      ctx.font = 'bold 24px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('AIRBORNE!', VIEW_W / 2, 150);
    }
  }

  /** Title screen: the game's name, the grid, and how to drive. */
  drawTitle(ctx, world) {
    ctx.fillStyle = 'rgba(30, 18, 6, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('DUNE RIDGE RALLY', VIEW_W / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 24px ' + FONT;
    ctx.fillText('A sun-baked desert circuit · 3 laps · 5 rivals · one riverbed jump', VIEW_W / 2, 232);
    this.panel(ctx, VIEW_W / 2 - 260, 280, 520, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('HOW TO DRIVE', VIEW_W / 2, 316);
    ctx.font = '17px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('↑ / W — accelerate      ↓ / S — brake & reverse', VIEW_W / 2, 348);
    ctx.fillText('← → / A D — steer      Stay on the road: sand is slow', VIEW_W / 2, 376);
    ctx.fillText('Hit the riverbed ramp fast to fly. First across the line wins.', VIEW_W / 2, 404);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText('Press ENTER or click to race', VIEW_W / 2, 490);
    if (world.best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '600 16px ' + FONT;
      ctx.fillText(`Best finish: ${world.best}`, VIEW_W / 2, 528);
    }
  }

  /** Countdown lights: three reds, then green GO. */
  drawCountdown(ctx, world) {
    this.drawHud(ctx, world);
    const lights = world.countdownLights;
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i += 1) {
      const x = VIEW_W / 2 - 70 + i * 70;
      const y = 250;
      ctx.fillStyle = 'rgba(40, 26, 10, 0.8)';
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i < lights ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    if (world.countdownGo) {
      ctx.fillStyle = '#37e08b';
      ctx.font = 'bold 72px ' + FONT;
      ctx.fillText('GO!', VIEW_W / 2, 380);
    }
  }

  /** Finish screen: position, times, and the field order. */
  drawFinish(ctx, world) {
    ctx.fillStyle = 'rgba(30, 18, 6, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const player = world.player;
    const pos = world.positionOf(player);
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd75e' : PALETTE.text;
    ctx.font = 'bold 56px ' + FONT;
    ctx.fillText(pos === 1 ? 'YOU WIN THE RALLY!' : `FINISHED P${pos} OF ${RACE.cars}`, VIEW_W / 2, 130);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 22px ' + FONT;
    ctx.fillText(`Race time ${formatTime(world.raceMs)}   ·   Best lap ${formatTime(player.bestLapMs)}`, VIEW_W / 2, 172);

    // Results table.
    const ordered = [...world.cars].sort((a, b) => b.raceDistance() - a.raceDistance());
    this.panel(ctx, VIEW_W / 2 - 250, 200, 500, 44 + ordered.length * 34);
    ctx.font = 'bold 18px ' + FONT;
    ctx.textAlign = 'left';
    ordered.forEach((car, i) => {
      const y = 236 + i * 34;
      ctx.fillStyle = car.color;
      ctx.fillRect(VIEW_W / 2 - 232, y - 13, 16, 16);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${i + 1}. ${car.name}`, VIEW_W / 2 - 208, y);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : `LAP ${Math.min(car.lap, RACE.laps)}`, VIEW_W / 2 + 232, y);
      ctx.textAlign = 'left';
    });
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 22px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Press ENTER to race again', VIEW_W / 2, 200 + 44 + ordered.length * 34 + 40);
  }

  /** Minimap: the whole circuit with a dot per car, bottom right. */
  drawMinimap(ctx, world) {
    const w = 210;
    const h = 146;
    const x0 = VIEW_W - w - 16;
    const y0 = VIEW_H - h - 16;
    this.panel(ctx, x0, y0, w, h);
    const sx = (w - 24) / WORLD.width;
    const sy = (h - 24) / WORLD.height;
    const s = Math.min(sx, sy);
    const ox = x0 + 12 + ((w - 24) - WORLD.width * s) / 2;
    const oy = y0 + 12 + ((h - 24) - WORLD.height * s) / 2;
    ctx.strokeStyle = '#f4e3c0';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    CENTRELINE.forEach((p, i) => {
      const px = ox + p.x * s;
      const py = oy + p.y * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    // Start line tick.
    ctx.fillStyle = '#fff7e8';
    ctx.fillRect(ox + START.x * s - 2, oy + START.y * s - 2, 4, 4);
    for (const car of world.cars) {
      ctx.fillStyle = car.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, car.slot === 0 ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
