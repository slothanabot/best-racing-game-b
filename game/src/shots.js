// Staged screenshot scenes behind ?shot=start|play|jump|finish. Each one plays
// the real rules forward from a fresh race, steered by the same autopilot a
// player would use, so every frame is what a short game really looks like and
// the same seed always gives the same frame.

import { STEP, RACE } from './config.js';
import { Car } from './car.js';
import { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_FINISH } from './render.js';

const SAMPLE = STEP;
/** Seconds of simulated racing behind each scene. */
const PLAY_SECONDS = 24;
const FINISH_LIMIT_SECONDS = 300;

/** Drive the player's car toward the racing line, like a decent player would. */
function autopilot(player) {
  const steer = Car.steerToward(player, 34, 0);
  const throttle = Car.throttleFor(player);
  return { throttle, steer };
}

/**
 * Step a whole race forward `seconds` with the autopilot driving the player
 * and the rivals driving themselves. Stops early when `until` returns true.
 */
export function simulate(world, seconds, until) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    world.stepRace(SAMPLE, autopilot(world.player), true);
    if (until && until(world)) return true;
  }
  return Boolean(until && until(world));
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title screen over the grid. play: mid-race, lap 2, the pack close.
 * jump: the player airborne over the riverbed. finish: the results screen.
 */
export function stageShot(name, world) {
  world.resetRace();
  if (name !== 'play' && name !== 'jump' && name !== 'finish') {
    world.screen = SCREEN_TITLE;
    return SCREEN_TITLE;
  }
  world.beginCountdown(true);
  // Run the countdown out instantly: the scenes start with the race going.
  while (world.screen === SCREEN_COUNTDOWN) world.stepRace(SAMPLE, { throttle: 0, steer: 0 }, true);

  if (name === 'play') {
    simulate(world, PLAY_SECONDS);
    world.screen = SCREEN_PLAY;
    return SCREEN_PLAY;
  }
  if (name === 'jump') {
    // Race until the player is flying over the riverbed (or a lap has passed),
    // then hold the frame mid-air, at the top of the jump.
    simulate(world, FINISH_LIMIT_SECONDS, (w) => w.player.airborne || w.player.lap > 1);
    if (world.player.airborne) simulate(world, 0.35);
    world.screen = SCREEN_PLAY;
    return SCREEN_PLAY;
  }
  // finish: race until the player crosses the line after lap 3.
  simulate(world, FINISH_LIMIT_SECONDS, (w) => w.screen === SCREEN_FINISH);
  if (world.screen !== SCREEN_FINISH) {
    // The autopilot was too slow to finish in the cap: force the line.
    world.player.lap = RACE.laps + 1;
    world.finishRace();
  }
  return SCREEN_FINISH;
}
