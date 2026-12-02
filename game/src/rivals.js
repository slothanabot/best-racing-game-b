// The rival drivers: each follows the racing line with its own handling profile
// and a little rubber-banding, so the field stays close for a whole race.

import { RIVALS } from './config.js';
import { Car } from './car.js';
import { SAMPLE_COUNT, curvatureAhead } from './track.js';

/** Build the five rivals, in grid order behind the player. */
export function buildRivals() {
  return RIVALS.map((profile, i) => new Car(profile, i + 1));
}

/**
 * One step of rival AI for `car`. `leaderDistance` is the race distance of the
 * car ahead of the field, used to rubber-band: a rival far behind gets a nudge,
 * one far ahead eases off, so the pack never strings out.
 */
export function driveRival(car, playerDistance, raceMs) {
  const p = car.profile;
  const myDistance = car.raceDistance();
  const gap = playerDistance - myDistance;
  let band = 1;
  if (gap > 500) band = 1.09;
  else if (gap > 220) band = 1.04;
  else if (gap < -500) band = 0.93;
  else if (gap < -220) band = 0.97;

  // "Late riser" Ember wakes up after the first lap.
  if (p.style === 'late riser' && car.lap >= 2) band *= 1.05;
  car.speedCap = p.topSpeed * band;

  // Look further ahead on straights, closer in the bends.
  const lookahead = 26 + Math.round(Math.abs(car.speed) / 40);
  const steer = Car.steerToward(car, lookahead, p.offset);
  let throttle = Car.throttleFor(car);

  // Cornering speed is the profile's personality: grippy cars carry speed in,
  // drifty ones wash wide and straight-line cars brake earlier.
  const bend = Math.abs(curvatureAhead(car.nearIndex, 46));
  if (bend > 0.3 && Math.abs(car.speed) > p.topSpeed * p.corner * band) throttle = -0.4;

  // Avoid bunching: if the car ahead on the line is close, lift a touch.
  car._throttle = throttle;
  car._steer = steer;
  car._band = band;
  return { throttle, steer, band };
}

/** Place every rival on its grid slot. */
export function placeRivals(rivals, gridFn) {
  rivals.forEach((car, i) => {
    const slot = gridFn(car.slot);
    car.place(slot.x, slot.y, slot.angle);
  });
}

/** The rival directly ahead of the player, for the "chase" readout. */
export function rivalAheadOf(rivals, playerDistance) {
  let best = null;
  let bestGap = Infinity;
  for (const car of rivals) {
    const gap = car.raceDistance() - playerDistance;
    if (gap > 0 && gap < bestGap) { bestGap = gap; best = car; }
  }
  return best === null ? null : { car: best, gap: bestGap };
}

export { SAMPLE_COUNT };
