// One race car: arcade top-down physics, lap counting along the centreline,
// the riverbed jump, and the dust it kicks up. The player and the rivals share
// this class; only the steering input differs.

import { STEP, TRACK_HALF_WIDTH, JUMP } from './config.js';
import {
  CENTRELINE, SAMPLE_COUNT, TRACK_LENGTH, nearestIndex, lateralOffset,
  inJumpZone, curvatureAhead,
} from './track.js';

/** Wrap an angle difference to [-PI, PI]. */
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Clamp `v` into [min, max]. */
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class Car {
  constructor(profile, slot) {
    this.name = profile.name;
    this.color = profile.color;
    this.profile = profile;
    this.length = 46;
    this.width = 24;
    // Race progress: unwrapped centreline distance, so lap = floor(progress / TRACK_LENGTH).
    this.progress = 0;
    this.lap = 1;
    this.quarters = [false, false, false, false];
    this.finished = false;
    this.finishTime = null;
    this.speed = 0;
    this.angle = 0;
    this.x = 0;
    this.y = 0;
    this.steerVisual = 0;
    this.drift = 0;
    this.airTime = 0;
    this.airborne = false;
    this.offTrack = false;
    this.hint = 0;
    this.nearIndex = 0;
    this.slot = slot;
    this.bestLapMs = null;
    this.lapStartMs = 0;
    this.lastLapMs = null;
    this.spin = 0;
  }

  /** Place the car on its grid slot. */
  place(x, y, angle) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.hint = 0;
    const near = nearestIndex(x, y, 0);
    this.nearIndex = near.index;
    this.hint = near.index;
    // Progress starts just behind the line so crossing it counts lap 1's start, not a lap.
    this.progress = -TRACK_LENGTH * 0.004;
  }

  /** One fixed step. `drive` is { throttle: -1..1, steer: -1..1 }. */
  step(drive, raceMs) {
    const p = this.profile;
    const near = nearestIndex(this.x, this.y, this.hint);
    this.nearIndex = near.index;
    this.hint = near.index;
    this.offTrack = near.dist > TRACK_HALF_WIDTH;
    const onRoad = !this.offTrack;

    // Longitudinal: throttle, brake, reverse; sand caps speed and dulls acceleration.
    // Rivals carry a rubber-band cap in speedCap; the player has none.
    const cap = this.speedCap ?? p.topSpeed;
    const top = onRoad ? cap : Math.min(cap, 330);
    const accel = onRoad ? p.accel : 200;
    if (drive.throttle > 0) {
      this.speed += accel * drive.throttle * STEP;
    } else if (drive.throttle < 0) {
      if (this.speed > 30) this.speed -= 760 * STEP;
      else this.speed += accel * 0.55 * drive.throttle * STEP;
    } else {
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 140 * STEP);
    }
    if (this.speed > top) this.speed = Math.max(top, this.speed - 500 * STEP);
    if (this.speed < -190) this.speed = -190;
    if (Math.abs(this.speed) < 4 && drive.throttle === 0) this.speed = 0;

    // Steering: sharper at speed, weaker in the sand, locked while airborne.
    const speedFactor = clamp(Math.abs(this.speed) / 200, 0, 1);
    const steerAuthority = this.airborne ? 0.25 : 1;
    const turn = drive.steer * 2.9 * speedFactor * steerAuthority * (this.speed >= 0 ? 1 : -1);
    this.angle += turn * STEP;
    this.steerVisual += (drive.steer - this.steerVisual) * Math.min(1, STEP * 10);

    // Drift: hard steering at speed slides the car sideways a touch and reads on screen.
    const wantDrift = Math.abs(drive.steer) > 0.7 && Math.abs(this.speed) > 380 ? drive.steer * 0.35 : 0;
    this.drift += (wantDrift - this.drift) * Math.min(1, STEP * 6);

    // Move along the heading, with the drift as a sideways slip.
    const slip = this.drift * (1 - p.grip);
    const moveAngle = this.angle + slip * 0.4;
    this.x += Math.cos(moveAngle) * this.speed * STEP;
    this.y += Math.sin(moveAngle) * this.speed * STEP;

    // The riverbed jump: fast over the ramp and the car flies for a beat.
    if (!this.airborne && inJumpZone(this.nearIndex) && this.speed > JUMP.minSpeed) {
      this.airborne = true;
      this.airTime = JUMP.airTime;
    }
    if (this.airborne) {
      this.airTime -= STEP;
      if (this.airTime <= 0) this.airborne = false;
    }

    this.updateProgress(raceMs);
  }

  /** Advance the unwrapped progress and count laps once all four quadrants were visited. */
  updateProgress(raceMs) {
    const idx = this.nearIndex;
    const prev = this.lastIndex ?? idx;
    let delta = idx - prev;
    if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
    if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
    this.lastIndex = idx;
    const stepDist = (delta / SAMPLE_COUNT) * TRACK_LENGTH;
    // Ignore teleports: a single step never covers more than a car's length of track.
    if (Math.abs(stepDist) < 120) this.progress += stepDist;

    const quarter = Math.floor((idx / SAMPLE_COUNT) * 4) % 4;
    this.quarters[quarter] = true;
    const lapFloat = this.progress / TRACK_LENGTH;
    const newLap = Math.floor(lapFloat) + 1;
    if (newLap > this.lap && this.quarters.every(Boolean)) {
      this.lap = newLap;
      this.quarters = [false, false, false, false];
      if (raceMs !== null) {
        this.lastLapMs = raceMs - this.lapStartMs;
        if (this.bestLapMs === null || this.lastLapMs < this.bestLapMs) this.bestLapMs = this.lastLapMs;
        this.lapStartMs = raceMs;
      }
    }
  }

  /** Total race distance, for positions: laps completed plus progress this lap. */
  raceDistance() {
    return (this.lap - 1) * TRACK_LENGTH + Math.max(0, this.progress);
  }

  /** Steering toward a lookahead point on the centreline — the shared autopilot. */
  static steerToward(car, lookaheadSamples, lateral = 0) {
    const targetIdx = (car.nearIndex + lookaheadSamples) % SAMPLE_COUNT;
    const p = CENTRELINE[targetIdx];
    const nx = -Math.sin(p.angle) * lateral;
    const ny = Math.cos(p.angle) * lateral;
    const tx = p.x + nx - car.x;
    const ty = p.y + ny - car.y;
    const want = Math.atan2(ty, tx);
    return clamp(angleDiff(want, car.angle) * 2.4, -1, 1);
  }

  /** Throttle for the autopilot: full gas, braking for a sharp bend ahead. */
  static throttleFor(car) {
    const bend = Math.abs(curvatureAhead(car.nearIndex, 46));
    const speed = Math.abs(car.speed);
    if (bend > 0.55 && speed > 430) return -0.6;
    if (bend > 0.35 && speed > 540) return -0.3;
    if (bend > 0.2 && speed > 600) return 0.2;
    return 1;
  }
}
