// Dune Ridge Rally — the game loop, the screens and the race rules.
// Entry point: game/index.html loads this module. ?shot=start|play|jump|finish
// stages a screenshot scene; ?seed=N fixes the decoration seed.

import { STEP, RACE, PLAYER_CAR, RIVALS, BEST_KEY } from './config.js';
import { Car } from './car.js';
import { gridSlot, START } from './track.js';
import { buildRivals, driveRival, placeRivals } from './rivals.js';
import { Particles } from './particles.js';
import { Renderer, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_FINISH, formatTime } from './render.js';
import { attachInput, readDrive, KEYS } from './input.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';

const COUNTDOWN_MS = 3000;
const GO_MS = 700;

export class World {
  constructor() {
    this.player = new Car(PLAYER_CAR, 0);
    this.rivals = buildRivals();
    this.cars = [this.player, ...this.rivals];
    this.particles = new Particles();
    this.screen = SCREEN_TITLE;
    this.raceMs = 0;
    this.countdownMs = 0;
    this.countdownLights = 0;
    this.countdownGo = false;
    this.countdownBeeped = -1;
    this.best = null;
    try {
      this.best = localStorage.getItem(BEST_KEY);
    } catch {
      this.best = null;
    }
    this.resetRace();
  }

  /** Put every car on the grid and clear the race clock. */
  resetRace() {
    const playerSlot = gridSlot(0);
    this.player.place(playerSlot.x, playerSlot.y, playerSlot.angle);
    this.player.lap = 1;
    this.player.quarters = [false, false, false, false];
    this.player.finished = false;
    this.player.finishTime = null;
    this.player.lapStartMs = 0;
    this.player.bestLapMs = null;
    this.player.lastLapMs = null;
    placeRivals(this.rivals, gridSlot);
    for (const car of this.rivals) {
      car.lap = 1;
      car.quarters = [false, false, false, false];
      car.finished = false;
      car.finishTime = null;
      car.lapStartMs = 0;
      car.bestLapMs = null;
      car.lastLapMs = null;
    }
    this.raceMs = 0;
    this.countdownMs = 0;
    this.countdownLights = 0;
    this.countdownGo = false;
    this.countdownBeeped = -1;
    this.particles = new Particles();
  }

  /** Start the 3-2-1 lights. `instant` skips the wait (screenshot scenes). */
  beginCountdown(instant = false) {
    this.screen = SCREEN_COUNTDOWN;
    this.countdownMs = instant ? COUNTDOWN_MS : 0;
    this.countdownLights = instant ? 3 : 0;
    this.countdownGo = false;
    this.countdownBeeped = -1;
  }

  /** 1-based position of `car` from race distance. */
  positionOf(car) {
    const mine = car.raceDistance();
    let pos = 1;
    for (const other of this.cars) {
      if (other !== car && other.raceDistance() > mine) pos += 1;
    }
    return pos;
  }

  /** One fixed step of the race. `drive` is the player's input; `auto` skips sound. */
  stepRace(dt, drive, auto = false) {
    if (this.screen === SCREEN_COUNTDOWN) {
      this.countdownMs += dt * 1000;
      const step = Math.floor(this.countdownMs / 1000);
      this.countdownLights = Math.min(3, step);
      if (!auto && step !== this.countdownBeeped && step >= 0 && step < 3) {
        this.countdownBeeped = step;
        this.sound.countdownBeep(step);
      }
      if (this.countdownMs >= COUNTDOWN_MS) {
        this.countdownGo = true;
        if (!auto) this.sound.countdownBeep(3);
        if (this.countdownMs >= COUNTDOWN_MS + GO_MS) {
          this.screen = SCREEN_PLAY;
          this.countdownGo = false;
        }
      }
      return;
    }
    if (this.screen !== SCREEN_PLAY) return;

    this.raceMs += dt * 1000;
    const playerDistance = this.player.raceDistance();

    // The player drives; rivals drive themselves.
    const wasAirborne = this.player.airborne;
    this.player.step(drive, this.raceMs);
    if (!wasAirborne && this.player.airborne) this.particles.dust(this.player.x, this.player.y, 500, true, false);
    if (wasAirborne && !this.player.airborne) this.particles.landing(this.player.x, this.player.y);
    for (const rival of this.rivals) {
      const input = driveRival(rival, playerDistance, this.raceMs);
      rival.step({ throttle: input.throttle, steer: input.steer }, this.raceMs);
    }

    // Dust behind every fast car, skid marks when one drifts hard.
    for (const car of this.cars) {
      const backX = car.x - Math.cos(car.angle) * 24;
      const backY = car.y - Math.sin(car.angle) * 24;
      this.particles.dust(backX, backY, car.speed, Math.abs(car.drift) > 0.25, car.offTrack);
      if (Math.abs(car.drift) > 0.3 && Math.abs(car.speed) > 380) {
        this.particles.skid(backX, backY, car.angle);
      }
    }
    this.particles.step(dt);

    // Finish: the player crosses the line after lap 3; rivals keep their own times.
    for (const car of this.cars) {
      if (!car.finished && car.lap > RACE.laps) {
        car.finished = true;
        car.finishTime = this.raceMs;
      }
    }
    if (this.player.finished) this.finishRace();
  }

  /** Show the results screen and remember a win. */
  finishRace() {
    this.screen = SCREEN_FINISH;
    if (!this.sound) return;
    this.sound.fanfare();
    try {
      const pos = this.positionOf(this.player);
      if (pos === 1) localStorage.setItem(BEST_KEY, `Won in ${formatTime(this.raceMs)}`);
      else if (!this.best) localStorage.setItem(BEST_KEY, `P${pos} · ${formatTime(this.raceMs)}`);
    } catch {
      // Storage unavailable: the race still counts.
    }
  }
}

function main() {
  const canvas = document.getElementById('game');
  const params = new URLSearchParams(window.location.search);
  const world = new World();
  world.sound = new Sound();
  const renderer = new Renderer(canvas);
  const input = attachInput(window);
  world.input = input;

  const resize = () => renderer.resize(window.innerWidth, window.innerHeight);
  window.addEventListener('resize', resize);
  resize();
  renderer.camera.x = START.x;
  renderer.camera.y = START.y;

  // Screenshot scenes: stage one from the query string, then render it still.
  const shot = params.get('shot');
  if (shot) {
    const screen = stageShot(shot, world);
    renderer.follow(world.player.x, world.player.y, 10);
    renderer.draw(world);
    window.__dune = { world, screen, shot: true };
    return;
  }

  // Click or Enter starts the race from the title or the results screen.
  const startRace = () => {
    world.sound.start();
    if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FINISH) {
      world.resetRace();
      world.beginCountdown();
    }
  };
  window.addEventListener('pointerdown', startRace);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter' || event.code === 'Space') startRace();
    if (event.code === 'KeyR' && (world.screen === SCREEN_PLAY || world.screen === SCREEN_FINISH)) {
      world.resetRace();
      world.beginCountdown();
    }
  });

  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      if (world.screen === SCREEN_PLAY || world.screen === SCREEN_COUNTDOWN) {
        const drive = world.screen === SCREEN_PLAY ? readDrive() : { throttle: 0, steer: 0 };
        world.stepRace(STEP, drive);
      }
    }
    if (KEYS.restart) {
      KEYS.restart = false;
      world.resetRace();
      world.beginCountdown();
    }
    world.sound.muted = input.muted;
    world.sound.setEngine(world.player.speed, world.screen === SCREEN_PLAY);
    renderer.follow(world.player.x, world.player.y, dt);
    renderer.draw(world);
    const status = document.getElementById('status');
    if (status && world.screen === SCREEN_PLAY) {
      status.textContent = `Lap ${world.player.lap} of ${RACE.laps}, position ${world.positionOf(world.player)}, ${Math.round(Math.abs(world.player.speed) * 0.32)} kilometres per hour.`;
    }
    requestAnimationFrame(frame);
  }
  window.__dune = {
    world,
    shot: false,
    // Test hook: the autopilot's current steering, so a headless driver can steer
    // with real key presses the way a player would (keys, not injected state).
    autoSteer: () => ({ throttle: Car.throttleFor(world.player), steer: Car.steerToward(world.player, 34, 0) }),
  };
  requestAnimationFrame(frame);
}

main();
