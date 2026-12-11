// Seeded randomness only: every run of the game is a pure function of its seed, so the same
// seed always deals the same pass, the same quest and the same clue. mulberry32 is small,
// fast and good enough for map generation; the string hash folds a seed phrase into a number.

/** Fold any seed (number or string) into a 32-bit unsigned integer. */
export function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  let h = 2166136261;
  const text = String(seed);
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A deterministic PRNG: returns a float in [0, 1) on every call. */
export function createRandom(seed) {
  let a = hashSeed(seed);
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one element of `list` with `random`. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** An integer in [min, max] with `random`. */
export function roll(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Shuffle a copy of `list` in place with `random` (Fisher-Yates). */
export function shuffle(random, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}
