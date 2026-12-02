// A tiny deterministic random generator (mulberry32) so the desert, the track
// decoration and every staged screenshot are the same on every run.

/** Make a generator seeded with `seed`. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an integer in [min, max] from `rng`. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick a float in [min, max) from `rng`. */
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}
