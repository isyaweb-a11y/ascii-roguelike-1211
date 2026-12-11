// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (walk toward the quest target,
// fight what blocks the way, shove a foe when a hazard is behind it, pick up gear, eat herbs
// when hurt), so every frame is what a real game really looks like and the same seed always
// gives the same frame. The autopilot is deliberately ordinary: it wins some seeds and dies
// on others, like a hurried player.
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

/** Walk the autopilot for at most `limit` turns; stop early when `until(state)` is true. */
function runTurns(world, limit, until) {
  for (let turn = 0; turn < limit; turn += 1) {
    if (world.state.outcome) break;
    if (until && until(world.state)) break;
    world.step(autopilot(world));
  }
}

function foeNear(world, range) {
  const p = world.state.player;
  let best = null;
  let bestD = Infinity;
  for (const foe of world.state.enemies) {
    const d = Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y));
    if (d <= range && d < bestD) { best = foe; bestD = d; }
  }
  return best;
}

/** Where the autopilot is heading: the quest's next objective, in tile coordinates. */
function objective(world) {
  const s = world.state;
  if (s.quest.kind === 'relic') {
    if (!s.quest.done) {
      const relic = s.items.find((i) => i.kind === 'relic');
      if (relic) return { x: relic.x, y: relic.y };
    }
  }
  if (s.quest.kind === 'curse') {
    if (s.quest.stage === 'seek') {
      const idol = s.items.find((i) => i.kind === 'idol');
      if (idol) return { x: idol.x, y: idol.y };
    }
    if (s.quest.stage === 'carry') return { x: s.shrine.x, y: s.shrine.y };
  }
  if (s.quest.kind === 'beast' && !s.quest.done) {
    const boss = s.enemies.find((e) => e.kind === 'warden');
    if (boss) return { x: boss.x, y: boss.y };
  }
  if (s.quest.done) return { x: s.start.x, y: s.start.y };
  return { x: s.start.x, y: s.start.y };
}

/**
 * The first step of a breadth-first walk from the player to (tx, ty), or null when no dry
 * route exists. Chasms count only with a rope; cracked walls never count (breaking one is a
 * detour, not a road). Foes do not block the walk: bumping one is a fight, not a wall.
 */
function nextStep(world, tx, ty) {
  const s = world.state;
  const rope = world.hasGear('rope');
  const start = s.player.y * s.width + s.player.x;
  const goal = ty * s.width + tx;
  if (start === goal) return null;
  const prev = new Map([[start, -1]]);
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === goal) break;
    const cx = cur % s.width;
    const cy = Math.floor(cur / s.width);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= s.width || ny >= s.height) continue;
      const key = ny * s.width + nx;
      if (prev.has(key)) continue;
      const ch = s.tiles[key];
      if (ch === '#' || ch === 'D') continue;
      if (ch === '~' && !rope) continue;
      prev.set(key, cur);
      queue.push(key);
    }
  }
  if (!prev.has(goal)) return null;
  let cur = goal;
  while (prev.get(cur) !== start) cur = prev.get(cur);
  return { dx: Math.sign((cur % s.width) - s.player.x), dy: Math.sign(Math.floor(cur / s.width) - s.player.y) };
}

/** Uncarried gear, nearest first by straight-line distance. */
function gearByDistance(world) {
  const s = world.state;
  return s.items
    .filter((i) => i.kind === 'gear' && !i.carried)
    .map((i) => ({ item: i, d: Math.abs(i.x - s.player.x) + Math.abs(i.y - s.player.y) }))
    .sort((a, b) => a.d - b.d)
    .map((entry) => entry.item);
}

 /** Damage one bump would deal to `foe` with the pilot's current gear. */
function dmgPerHit(world, foe) {
  let dmg = 2 + (world.hasGear('axe') ? 1 : 0);
  if (foe.armour && !world.hasGear('pick')) dmg = Math.max(1, dmg - foe.armour);
  if (foe.kind === 'sprite' && world.hasGear('axe')) dmg += 2;
  return dmg;
}

function hasHazardBehind(world, foe, dx, dy) {
  const ch = world.tileAt(foe.x + dx, foe.y + dy);
  return ch === '~' || ch === '^' || ch === '#' || ch === 'D';
}

/**
 * One autopilot turn. It heals when hurt, picks up what it stands on, shoves a foe when a
 * hazard waits behind it, throws stones at sprites and armoured rock foes instead of
 * trading blows, flees when it is nearly dead, and otherwise walks the shortest road to the
 * quest — detouring for gear first when the road is shut (no rope for the White Rush).
 */
export function autopilot(world) {
  const s = world.state;
  const p = s.player;
  const carried = world.inventory();
  const herbSlot = carried.findIndex((i) => i.kind === 'herb');
  if (p.hp <= 7 && herbSlot >= 0) return { t: 'use', slot: herbSlot };
  const here = s.items.find((i) => i.x === p.x && i.y === p.y && !i.carried && i.kind !== 'gold');
  if (here) return { t: 'pickup' };
  const foe = foeNear(world, 1);
  if (foe) {
    const dx = Math.sign(foe.x - p.x);
    const dy = Math.sign(foe.y - p.y);
    if (p.hp <= 4 && herbSlot < 0) {
      // Nearly dead and nothing to eat: step away from the foe instead of trading blows.
      // If the way out is shut, wait instead — a blocked step spends no turn at all.
      const ch = world.tileAt(p.x - dx, p.y - dy);
      if (ch === '#' || ch === 'D' || (ch === '~' && !world.hasGear('rope'))) return { t: 'wait' };
      return { t: 'move', dx: -dx, dy: -dy };
    }
    if (hasHazardBehind(world, foe, dx, dy)) return { t: 'shove', dx, dy };
    const hits = Math.ceil(foe.hp / dmgPerHit(world, foe));
    if (hits > 3) {
      if (p.stones > 0) return { t: 'throw', dx, dy };
      const ch = world.tileAt(p.x - dx, p.y - dy);
      if (ch !== '#' && ch !== 'D' && !(ch === '~' && !world.hasGear('rope'))) return { t: 'move', dx: -dx, dy: -dy };
      // Cornered with no better answer: fight anyway. Waiting to be hit is worse.
      return { t: 'move', dx, dy };
    }
    if (p.stones > 0 && (foe.kind === 'sprite' || foe.kind === 'rock')) return { t: 'throw', dx, dy };
    return { t: 'move', dx, dy };
  }
  const far = foeNear(world, 3);
  if (far && p.hp <= 5 && p.stones > 0) {
    return { t: 'throw', dx: Math.sign(far.x - p.x), dy: Math.sign(far.y - p.y) };
  }
  for (const gear of gearByDistance(world)) {
    const d = Math.abs(gear.x - p.x) + Math.abs(gear.y - p.y);
    if (d > 25) break;
    const detour = nextStep(world, gear.x, gear.y);
    if (detour !== null) return { t: 'move', dx: detour.dx, dy: detour.dy };
  }
  const target = objective(world);
  let step = nextStep(world, target.x, target.y);
  if (step === null) {
    // The road is shut: fetch gear, nearest reachable first (the rope, usually) and try again.
    for (const gear of gearByDistance(world)) {
      step = nextStep(world, gear.x, gear.y);
      if (step !== null) break;
    }
  }
  if (step === null) return { t: 'wait' };
  // On a relic run the Warden is a guard, not the target: step around it instead of
  // trading blows for a fight the quest does not need.
  const stepFoe = world.enemyAt(p.x + step.dx, p.y + step.dy);
  if (stepFoe && stepFoe.kind === 'warden' && s.quest.kind !== 'beast') {
    let alt = null;
    let altD = Infinity;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (world.enemyAt(nx, ny)) continue;
      const ch = world.tileAt(nx, ny);
      if (ch === '#' || ch === 'D' || (ch === '~' && !world.hasGear('rope'))) continue;
      const d = Math.max(Math.abs(target.x - nx), Math.abs(target.y - ny));
      if (d < altD) { alt = { dx, dy }; altD = d; }
    }
    if (alt !== null) step = alt;
  }
  return { t: 'move', dx: step.dx, dy: step.dy };
}

/**
 * Set `world` to the named scene (start, play, return or end) and return the screen to draw
 * over it and the best score to show. `seed` picks the world; the end scene plays until the
 * run ends (win or death) and shows whichever outcome the autopilot earned.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    // The title shows the whole pass at a glance: lift the fog for this frame only.
    world.state.explored.fill(1);
    world.state.visible.fill(1);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // A mid-run ordinary encounter: deep enough to hold gear and a foe beside the player.
    runTurns(world, 140, (s) => {
      const foe = foeNear(world, 1);
      return s.turns > 40 && foe !== null && s.items.some((i) => i.carried);
    });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'return') {
    // The quest is done and the player is walking home through the changed pass.
    runTurns(world, 2500, (s) => s.quest.done);
    runTurns(world, 60, (s) => s.changed && s.region <= 6);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // The end: play the whole run out, win or death, and show its outcome.
  runTurns(world, 4000, null);
  const over = world.state.outcome === 'dead';
  return { screen: over ? SCREEN_OVER : SCREEN_WON, best: world.state.turns };
}
