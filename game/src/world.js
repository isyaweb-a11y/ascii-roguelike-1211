// The game's rules and state, with no drawing and no browser in it: a seeded pass of nine
// connected regions, one @ adventurer, the seed's one quest, gear that gates danger, foes
// that fight back, and a pass that changes when you turn back through it. step() takes one
// player action and advances one turn, returning what happened as bit flags, so the caller
// (the browser loop, the screenshot autopilot, or a Node playtest) can react without the
// world knowing about screens. Nothing here allocates after createWorld returns, apart from
// the message log's strings.
import { COLD_TURNS, DARK_REGION, DARK_SIGHT, FOES, GEAR_HOME, MAP, PLAYER, REGIONS, REGION_FOES, WAKE_SIGHT_PENALTY } from './config.js';
import { createRandom, pick, roll, shuffle } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_PICKUP = 4;
export const EVENT_QUEST = 8;
export const EVENT_WIN = 16;
export const EVENT_OVER = 32;
export const EVENT_CLUE = 64;
export const EVENT_WAKE = 128;
export const EVENT_SHOVE = 256;

/** Pass order along the snake: region number -> [grid col, grid row]. */
const ORDER = [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1], [0, 2], [1, 2], [2, 2]];
const COL_W = MAP.width / 3;
const ROW_H = MAP.height / 3;

const QUESTS = {
  relic: { name: 'Recover the Sunken Bell', target: 9, verb: 'Find the Sunken Bell on the Summit, then walk home to the Trailhead.' },
  curse: { name: 'Break the Curse of the White Elk', target: 6, verb: 'Find the Cursed Idol in the Narrows, carry it to the shrine in the Old Shrine, then walk home.' },
  beast: { name: 'Drive Out the Mountain Warden', target: 9, verb: 'Slay the Mountain Warden on the Summit, then walk home to the Trailhead.' },
};

function regionAt(x, y) {
  const col = Math.min(2, Math.floor(x / COL_W));
  const row = Math.min(2, Math.floor(y / ROW_H));
  for (let n = 0; n < 9; n += 1) if (ORDER[n][0] === col && ORDER[n][1] === row) return n + 1;
  return 1;
}

export function createWorld(random, seed) {
  let rng = random;
  const width = MAP.width;
  const height = MAP.height;
  const tiles = new Array(width * height).fill('#');
  const regionOf = new Array(width * height).fill(1);
  const explored = new Uint8Array(width * height);
  const visible = new Uint8Array(width * height);
  const state = {
    seed, width, height, tiles, regionOf, explored, visible,
    player: { x: 0, y: 0, hp: PLAYER.hp, maxHp: PLAYER.hp, stones: 3, frozen: 0 },
    enemies: [], items: [], gold: 0, turns: 0, kills: 0, shoves: 0,
    quest: null, clue: { found: false, text: '' },
    changed: false, outcome: null, deathCause: '', log: [],
    region: 1, coldCounter: 0, started: false,
  };

  const idx = (x, y) => y * width + x;
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const tileAt = (x, y) => (inBounds(x, y) ? tiles[idx(x, y)] : '#');
  const setTile = (x, y, ch) => { if (inBounds(x, y)) tiles[idx(x, y)] = ch; };
  const enemyAt = (x, y) => state.enemies.find((e) => e.x === x && e.y === y) || null;
  const itemAt = (x, y) => state.items.find((i) => i.x === x && i.y === y) || null;

  function log(message) {
    state.log.push(message);
    if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
  }

  function carveRoom(cx, cy, w, h) {
    const x0 = Math.max(1, cx - Math.floor(w / 2));
    const y0 = Math.max(1, cy - Math.floor(h / 2));
    for (let y = y0; y < Math.min(height - 1, y0 + h); y += 1) {
      for (let x = x0; x < Math.min(width - 1, x0 + w); x += 1) setTile(x, y, '.');
    }
    return { x0, y0, w, h };
  }

  function carveCorridor(x0, y0, x1, y1) {
    let x = x0;
    let y = y0;
    while (x !== x1) { setTile(x, y, '.'); x += Math.sign(x1 - x); }
    while (y !== y1) { setTile(x, y, '.'); y += Math.sign(y1 - y); }
    setTile(x1, y1, '.');
  }

  function randomFloorIn(region) {
    for (let tries = 0; tries < 200; tries += 1) {
      const x = roll(rng, 1, width - 2);
      const y = roll(rng, 1, height - 2);
      if (regionOf[idx(x, y)] === region && tileAt(x, y) === '.' && !enemyAt(x, y) && !itemAt(x, y)) return { x, y };
    }
    return null;
  }

  function generate() {
    // A fresh mountain every time: clear the last run's tiles, foes, gear and counters,
    // or a second run would inherit the first run's map on top of its own.
    tiles.fill('#');
    explored.fill(0);
    visible.fill(0);
    state.enemies = [];
    state.items = [];
    state.gold = 0;
    state.turns = 0;
    state.kills = 0;
    state.shoves = 0;
    state.changed = false;
    state.outcome = null;
    state.deathCause = '';
    state.coldCounter = 0;
    state.clue = { found: false, text: '' };
    state.player.hp = PLAYER.hp;
    state.player.maxHp = PLAYER.hp;
    state.player.stones = 3;
    state.player.frozen = 0;
    state.started = false;
    // Rooms on the 3x3 lattice, in pass order along the snake.
    const centers = [];
    for (let n = 0; n < 9; n += 1) {
      const col = ORDER[n][0];
      const row = ORDER[n][1];
      const cx = Math.floor(col * COL_W + COL_W / 2) + roll(rng, -2, 2);
      const cy = Math.floor(row * ROW_H + ROW_H / 2) + roll(rng, -2, 2);
      centers.push({ x: cx, y: cy });
      carveRoom(cx, cy, roll(rng, 9, 15), roll(rng, 6, 9));
    }
    // The pass: region n connects to n+1, plus two loops so the map is never a dead line.
    for (let n = 0; n < 8; n += 1) carveCorridor(centers[n].x, centers[n].y, centers[n + 1].x, centers[n + 1].y);
    carveCorridor(centers[1].x, centers[1].y, centers[4].x, centers[4].y);
    carveCorridor(centers[3].x, centers[3].y, centers[6].x, centers[6].y);
    // Every tile knows its region.
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) regionOf[idx(x, y)] = regionAt(x, y);
    // Decor: each region wears its own floor and speckle, cosmetic only, always walkable.
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (tileAt(x, y) !== '.') continue;
        const region = regionOf[idx(x, y)];
        const theme = REGIONS[region - 1];
        if (rng() < 0.16) setTile(x, y, theme.decor);
        else if (rng() < 0.1) setTile(x, y, theme.floor);
      }
    }
    // The White Rush: a meltwater chasm two rows deep across the whole width of the pass,
    // where the middle regions meet the bottom row. Both ways down (region 6 -> 7 and the
    // 4 -> 7 link) must cross it, so the rope gates the summit; nothing that lives here can
    // cross it either. A few stray pools in the Narrows make good shove hazards too.
    const rushY = Math.floor(2 * ROW_H);
    for (let y = rushY; y <= rushY + 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const ch = tileAt(x, y);
        if (ch === '.' || ch === ',' || ch === 'T' || ch === '*' || ch === ':' || ch === '"') setTile(x, y, '~');
      }
    }
    for (let n = 0; n < 4; n += 1) {
      const pool = randomFloorIn(6);
      if (pool) setTile(pool.x, pool.y, '~');
    }
    // Spikes: a few sharp places to be shoved onto, or to step on carelessly.
    for (let n = 0; n < 7; n += 1) {
      const spot = randomFloorIn(pick(rng, [3, 6, 8, 9]));
      if (spot) setTile(spot.x, spot.y, '^');
    }
    // Cracked walls: a wall tile with floor on both sides. A pick breaks one open into a shortcut.
    const cracked = [];
    for (let y = 1; y < height - 1 && cracked.length < 4; y += 1) {
      for (let x = 1; x < width - 1 && cracked.length < 4; x += 1) {
        if (tileAt(x, y) !== '#') continue;
        const horizontal = tileAt(x - 1, y) !== '#' && tileAt(x - 1, y) !== '~' && tileAt(x + 1, y) !== '#' && tileAt(x + 1, y) !== '~';
        const vertical = tileAt(x, y - 1) !== '#' && tileAt(x, y - 1) !== '~' && tileAt(x, y + 1) !== '#' && tileAt(x, y + 1) !== '~';
        if ((horizontal || vertical) && rng() < 0.25) { setTile(x, y, 'D'); cracked.push({ x, y }); }
      }
    }
    state.cracked = cracked;
    // The shrine in the Old Shrine, the clue stone early in the pass.
    const shrine = randomFloorIn(4) || { x: centers[3].x, y: centers[3].y };
    setTile(shrine.x, shrine.y, '%');
    state.shrine = shrine;
    const clueSpot = randomFloorIn(pick(rng, [2, 3])) || { x: centers[1].x, y: centers[1].y };
    setTile(clueSpot.x, clueSpot.y, '?');
    // The quest: one per seed, never two.
    const kind = pick(rng, ['relic', 'curse', 'beast']);
    const quest = { kind, ...QUESTS[kind], done: false, stage: 'seek' };
    state.quest = quest;
    if (kind === 'relic') {
      const spot = randomFloorIn(9) || centers[8];
      state.items.push({ kind: 'relic', name: 'the Sunken Bell', x: spot.x, y: spot.y });
    } else if (kind === 'curse') {
      const spot = randomFloorIn(6) || centers[5];
      state.items.push({ kind: 'idol', name: 'the Cursed Idol', x: spot.x, y: spot.y });
    }
    state.clue.text = clueText(kind);
    // Gear: every gate's key is planted before its gate, never after it.
    for (const [gear, home] of Object.entries(GEAR_HOME)) {
      const spot = randomFloorIn(home) || centers[home - 1];
      state.items.push({ kind: 'gear', gear, x: spot.x, y: spot.y });
    }
    for (let n = 0; n < 6; n += 1) {
      const spot = randomFloorIn(roll(rng, 1, 7));
      if (spot) state.items.push({ kind: 'herb', name: 'healing herbs', x: spot.x, y: spot.y });
    }
    for (let n = 0; n < 3; n += 1) {
      const spot = randomFloorIn(roll(rng, 2, 6));
      if (spot) state.items.push({ kind: 'stones', name: 'throwing stones', x: spot.x, y: spot.y });
    }
    for (let n = 0; n < 5; n += 1) {
      const spot = randomFloorIn(roll(rng, 1, 9));
      if (spot) state.items.push({ kind: 'gold', name: 'a gold cache', x: spot.x, y: spot.y });
    }
    // Foes, one region at a time, never on top of the trailhead.
    let id = 0;
    for (let region = 2; region <= 9; region += 1) {
      for (const kindName of REGION_FOES[region] || []) {
        const spot = randomFloorIn(region);
        if (!spot) continue;
        const base = FOES[kindName];
        state.enemies.push({ id: id += 1, kind: kindName, ...base, x: spot.x, y: spot.y, hp: base.hp, maxHp: base.hp, stun: 0, slow: false, roused: false });
      }
    }
    // The adventurer starts on the trailhead, region 1.
    state.player.x = centers[0].x;
    state.player.y = centers[0].y;
    state.region = 1;
    state.start = { x: centers[0].x, y: centers[0].y };
  }

  function clueText(kind) {
    if (kind === 'relic') return 'The Sunken Bell rests on THE SUMMIT, where the wind is born. Bring it home.';
    if (kind === 'curse') return 'The Cursed Idol sleeps in THE NARROWS. Carry it to the shrine in the OLD SHRINE and break it there.';
    return 'The Mountain Warden nests on THE SUMMIT. Only a steady hand and a full quiver will drive it out.';
  }

  function hasGear(name) {
    return state.items.some((i) => i.kind === 'gear' && i.gear === name && i.carried);
  }

  function inventory() {
    return state.items.filter((i) => i.carried);
  }

  function sightRadius() {
    let radius = PLAYER.sight;
    if (state.region === DARK_REGION && !hasGear('torch')) radius = Math.min(radius, DARK_SIGHT);
    if (state.changed) radius -= WAKE_SIGHT_PENALTY;
    return Math.max(3, radius);
  }

  /** Recompute what the player can see (walls block sight) and what they have explored. */
  function computeSight() {
    visible.fill(0);
    const radius = sightRadius();
    const px = state.player.x;
    const py = state.player.y;
    for (let y = Math.max(0, py - radius); y <= Math.min(height - 1, py + radius); y += 1) {
      for (let x = Math.max(0, px - radius); x <= Math.min(width - 1, px + radius); x += 1) {
        const dx = x - px;
        const dy = y - py;
        if (dx * dx + dy * dy > radius * radius) continue;
        // Bresenham: a wall anywhere on the line hides what is behind it.
        let blocked = false;
        let cx = px;
        let cy = py;
        const steps = Math.max(Math.abs(dx), Math.abs(dy));
        for (let s = 1; s < steps; s += 1) {
          cx = px + Math.round((dx * s) / steps);
          cy = py + Math.round((dy * s) / steps);
          if (tileAt(cx, cy) === '#') { blocked = true; break; }
        }
        if (!blocked) {
          visible[idx(x, y)] = 1;
          explored[idx(x, y)] = 1;
        }
      }
    }
  }

  /** Can the player still walk home to region 1 from where they stand? */
  function wayHomeOpen() {
    const rope = hasGear('rope');
    const seen = new Set();
    const stack = [[state.player.x, state.player.y]];
    while (stack.length > 0) {
      const [x, y] = stack.pop();
      const key = y * width + x;
      if (seen.has(key)) continue;
      seen.add(key);
      if (regionOf[key] === 1) return true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inBounds(nx, ny)) continue;
        const ch = tileAt(nx, ny);
        if (ch === '#' || ch === 'D') continue;
        if (ch === '~' && !rope) continue;
        stack.push([nx, ny]);
      }
    }
    return false;
  }

  /** The mountain wakes: the pass changes behind you on the way home. */
  function wakeTheMountain() {
    state.changed = true;
    // Rockfalls: corridor tiles cave in and seal the old trail — never the way home itself.
    let falls = 0;
    let guard = 0;
    while (falls < 8 && guard < 500) {
      guard += 1;
      const x = roll(rng, 1, width - 2);
      const y = roll(rng, 1, height - 2);
      const ch = tileAt(x, y);
      if (ch !== '.' && ch !== ',') continue;
      if (Math.abs(x - state.player.x) + Math.abs(y - state.player.y) < 4) continue;
      if (enemyAt(x, y) || itemAt(x, y)) continue;
      setTile(x, y, '#');
      if (!wayHomeOpen()) { setTile(x, y, ch); continue; }
      falls += 1;
    }
    // The quake cracks two sealed walls open into new shortcuts.
    const cracked = state.cracked || [];
    shuffle(rng, cracked);
    let opened = 0;
    for (const spot of cracked) {
      if (opened >= 2) break;
      if (tileAt(spot.x, spot.y) === 'D') { setTile(spot.x, spot.y, '.'); opened += 1; }
    }
    // Roused foes wake in the regions behind you, stronger than before.
    const kinds = ['wolf', 'goat', 'bat', 'sprite', 'rock'];
    for (let n = 0; n < 6; n += 1) {
      const region = roll(rng, 2, 8);
      const spot = randomFloorIn(region);
      if (!spot) continue;
      const kindName = pick(rng, kinds);
      const base = FOES[kindName];
      state.enemies.push({
        id: 1000 + n, kind: kindName, ...base, x: spot.x, y: spot.y,
        hp: base.hp + 2, maxHp: base.hp + 2, atk: base.atk + 1, stun: 0, slow: false, roused: true,
      });
    }
    log('The mountain wakes! Rockfalls fall, cracks open, foes stir.');
  }

  function completeQuest(how) {
    state.quest.done = true;
    log(how);
    wakeTheMountain();
  }

  function damagePlayer(amount, cause) {
    state.player.hp -= amount;
    if (state.player.hp <= 0) {
      state.player.hp = 0;
      state.outcome = 'dead';
      state.deathCause = cause;
      log(`You die — ${cause}. The mountain keeps you.`);
      return EVENT_OVER;
    }
    return 0;
  }

  /** A foe dies, however it died: count it, and settle the beast quest if it was the Warden. */
  function foeDies(foe) {
    state.enemies.splice(state.enemies.indexOf(foe), 1);
    state.kills += 1;
    log(`The ${foe.name} falls.`);
    if (foe.kind === 'warden' && state.quest.kind === 'beast' && !state.quest.done) {
      completeQuest('The Mountain Warden is driven out! The pass is yours — now walk home.');
    }
  }

  function attackFoe(foe, damage) {
    let dealt = damage;
    if (foe.armour && !hasGear('pick')) dealt = Math.max(1, damage - foe.armour);
    if (foe.kind === 'sprite' && hasGear('axe')) dealt += 2;
    foe.hp -= dealt;
    log(`You strike the ${foe.name} for ${dealt}. (${Math.max(0, foe.hp)}/${foe.maxHp})`);
    if (foe.hp <= 0) {
      state.enemies.splice(state.enemies.indexOf(foe), 1);
      state.kills += 1;
      log(`The ${foe.name} falls.`);
      if (foe.kind === 'warden' && state.quest.kind === 'beast') {
        completeQuest('The Mountain Warden is driven out! The pass is yours — now walk home.');
      }
      // A fallen foe sometimes leaves something behind — never on top of another item.
      if (rng() < 0.25 && !itemAt(foe.x, foe.y)) {
        const kind = rng() < 0.5 ? 'herb' : 'gold';
        state.items.push({ kind, name: kind === 'herb' ? 'healing herbs' : 'a gold cache', x: foe.x, y: foe.y });
      }
      return EVENT_KILL;
    }
    return 0;
  }

  function foeAttack(foe) {
    const player = state.player;
    if (foe.kind === 'sprite' && rng() < 0.5) {
      player.frozen = 1;
      log(`The ice sprite's chill freezes you stiff! (next turn lost)`);
    }
    let dmg = foe.atk;
    if (foe.kind === 'warden' && foe.hp < 7) dmg += 1; // enraged below half health
    log(`The ${foe.name} hits you for ${dmg}. (${Math.max(0, player.hp - dmg)}/${player.maxHp})`);
    return damagePlayer(dmg, `slain by a ${foe.name} in region ${state.region}`);
  }

  function stepToward(foe, tx, ty) {
    const options = [];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (const [dx, dy] of dirs) {
      const nx = foe.x + dx;
      const ny = foe.y + dy;
      if (!inBounds(nx, ny)) continue;
      const ch = tileAt(nx, ny);
      if (ch === '#' || ch === 'D' || ch === '~') continue;
      if (enemyAt(nx, ny)) continue;
      if (nx === state.player.x && ny === state.player.y) continue;
      options.push({ dx, dy, d: Math.max(Math.abs(tx - nx), Math.abs(ty - ny)) });
    }
    if (options.length === 0) return;
    options.sort((a, b) => a.d - b.d);
    const best = options[0];
    foe.x += best.dx;
    foe.y += best.dy;
  }

  function foeAct(foe) {
    if (state.outcome) return 0;
    if (foe.stun > 0) { foe.stun -= 1; return 0; }
    if (foe.slow) { foe.slow = false; return 0; } // rock elementals move every other turn
    if (foe.kind === 'rock') foe.slow = true;
    const player = state.player;
    const dx = player.x - foe.x;
    const dy = player.y - foe.y;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    const adjacent = dist === 1;
    let events = 0;
    if (foe.kind === 'bat' && hasGear('torch')) {
      // Bats keep off a lit torch: they dart away instead of closing in.
      if (dist <= 4) stepToward(foe, foe.x + (foe.x - player.x), foe.y + (foe.y - player.y));
      return 0;
    }
    if (adjacent) return foeAttack(foe);
    if (foe.kind === 'goat') {
      // A goat charges in a straight line. Step aside and it slams into the rock.
      if ((dx === 0 || dy === 0) && dist <= 6) {
        const stepX = Math.sign(dx);
        const stepY = Math.sign(dy);
        const nx = foe.x + stepX;
        const ny = foe.y + stepY;
        const nx2 = nx + stepX;
        const ny2 = ny + stepY;
        if (tileAt(nx, ny) === '#' || tileAt(nx, ny) === 'D') {
          foe.stun = 1;
          foe.hp -= 1;
          log('The mountain goat slams into the rock and staggers!');
          if (foe.hp <= 0) { state.enemies.splice(state.enemies.indexOf(foe), 1); state.kills += 1; return EVENT_KILL; }
          return 0;
        }
        if (!enemyAt(nx, ny) && tileAt(nx, ny) !== '~' && !(nx === player.x && ny === player.y)) {
          foe.x = nx; foe.y = ny;
          if (!enemyAt(nx2, ny2) && tileAt(nx2, ny2) !== '#' && tileAt(nx2, ny2) !== 'D' && tileAt(nx2, ny2) !== '~' && !(nx2 === player.x && ny2 === player.y)) {
            foe.x = nx2; foe.y = ny2;
          }
        }
        return 0;
      }
      if (dist <= 5) stepToward(foe, player.x, player.y);
      return 0;
    }
    if (foe.kind === 'bat') {
      // Bats dart about; they only close in when they smell you near.
      if (dist <= 5) {
        if (rng() < 0.6) stepToward(foe, player.x, player.y);
        else {
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          const [rx, ry] = pick(rng, dirs);
          const nx = foe.x + rx;
          const ny = foe.y + ry;
          if (tileAt(nx, ny) !== '#' && tileAt(nx, ny) !== 'D' && tileAt(nx, ny) !== '~' && !enemyAt(nx, ny)) { foe.x = nx; foe.y = ny; }
        }
      }
      return 0;
    }
    if (dist <= 7) stepToward(foe, player.x, player.y);
    return events;
  }

  function endTurn(events) {
    state.turns += 1;
    if (state.turns % 15 === 0 && state.player.hp > 0 && state.player.hp < state.player.maxHp) {
      state.player.hp += 1;
      log('You catch your breath. (+1 HP)');
    }
    // The cold of the Snowfield bites without a cloak.
    if (state.region === 8 && !hasGear('cloak')) {
      state.coldCounter += 1;
      if (state.coldCounter >= COLD_TURNS) {
        state.coldCounter = 0;
        log('The cold of the Snowfield bites through you. (-1 HP)');
        events |= damagePlayer(1, 'frozen on the Snowfield without a warm cloak');
      }
    }
    for (const foe of [...state.enemies]) events |= foeAct(foe);
    state.region = regionAt(state.player.x, state.player.y);
    computeSight();
    if (state.quest.done && state.region === 1 && !state.outcome) {
      state.outcome = 'won';
      log('You reach the Trailhead. The mountain releases you.');
      events |= EVENT_WIN;
    }
    return events;
  }

  function doMove(dx, dy) {
    const player = state.player;
    if (player.frozen > 0) {
      player.frozen -= 1;
      log('You shake off the ice and lose the turn.');
      return endTurn(0);
    }
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (!inBounds(nx, ny)) return 0;
    const foe = enemyAt(nx, ny);
    if (foe) {
      let events = attackFoe(foe, PLAYER.atk + (hasGear('axe') ? 1 : 0));
      if (!state.outcome) events |= endTurn(events);
      return events;
    }
    const ch = tileAt(nx, ny);
    if (ch === '#') { log('Solid mountain. No way through.'); return 0; }
    if (ch === 'D') {
      if (hasGear('pick')) {
        setTile(nx, ny, '.');
        log('Your pick shatters the cracked rock — a shortcut opens!');
        return endTurn(0);
      }
      log('Cracked rock. A miner\u2019s pick could break it.');
      return 0;
    }
    if (ch === '~') {
      if (!hasGear('rope')) { log('A chasm yawns below. A climbing rope could carry you across.'); return 0; }
      log('Your rope holds as you cross the chasm.');
    }
    player.x = nx;
    player.y = ny;
    state.region = regionAt(nx, ny);
    if (ch === '^') {
      log('Spikes! (-1 HP)');
      const over = damagePlayer(1, 'bled out on the spikes of the pass');
      if (over) return EVENT_OVER;
    }
    if (ch === '?') {
      state.clue.found = true;
      log(`Carved stone: ${state.clue.text}`);
      setTile(nx, ny, '.');
      return endTurn(EVENT_CLUE);
    }
    if (ch === '%') {
      if (state.quest.kind === 'curse' && state.quest.stage === 'carry') {
        state.quest.stage = 'done';
        completeQuest('The Cursed Idol shatters on the shrine. The curse breaks — walk home!');
        return endTurn(EVENT_QUEST | EVENT_WAKE);
      }
      log('An old shrine, cold and patient.');
    }
    const item = itemAt(nx, ny);
    if (item && item.kind === 'gold') {
      state.items.splice(state.items.indexOf(item), 1);
      state.gold += 5;
      log('You pocket a gold cache. (+5 gold)');
    }
    return endTurn(0);
  }

  function doPickup() {
    const player = state.player;
    // The first item here that is not already carried: a dropped herb can share a tile
    // with one already gathered, and the carried one must not shadow it.
    const item = state.items.find((i) => i.x === player.x && i.y === player.y && !i.carried);
    if (!item || item.kind === 'gold') { log('Nothing here to pick up.'); return 0; }
    if (item.kind === 'relic') {
      state.items.splice(state.items.indexOf(item), 1);
      completeQuest('You lift the Sunken Bell. It is heavier than a mountain — and yours. Now walk home.');
      return endTurn(EVENT_PICKUP | EVENT_QUEST | EVENT_WAKE);
    }
    if (item.kind === 'idol') {
      state.items.splice(state.items.indexOf(item), 1);
      state.quest.stage = 'carry';
      log('You take the Cursed Idol. It whispers. Carry it to the shrine in the Old Shrine.');
      return endTurn(EVENT_PICKUP);
    }
    if (item.kind === 'gear') {
      item.carried = true;
      log(`You take the ${item.gear}.`);
      return endTurn(EVENT_PICKUP);
    }
    if (item.kind === 'stones') {
      item.carried = true;
      state.player.stones += 3;
      log('You gather throwing stones. (+3)');
      return endTurn(EVENT_PICKUP);
    }
    if (item.kind === 'herb') {
      // Herbs stack into one inventory slot: a second bunch joins the first.
      const stack = state.items.find((i) => i.kind === 'herb' && i.carried);
      if (stack) {
        stack.count = (stack.count || 1) + 1;
        state.items.splice(state.items.indexOf(item), 1);
      } else {
        item.carried = true;
        item.count = 1;
      }
      log('You gather healing herbs.');
      return endTurn(EVENT_PICKUP);
    }
    return 0;
  }

  function doUse(slot) {
    const carried = inventory();
    const item = carried[slot];
    if (!item) { log('No gear in that slot.'); return 0; }
    if (item.kind === 'herb') {
      if (state.player.hp >= state.player.maxHp) { log('You are already hale. Save the herbs.'); return 0; }
      item.count = (item.count || 1) - 1;
      if (item.count <= 0) state.items.splice(state.items.indexOf(item), 1);
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 8);
      log(`You chew the healing herbs. (+8 HP, now ${state.player.hp}/${state.player.maxHp})`);
      return endTurn(0);
    }
    log(`The ${item.gear} is already doing its work — it is gear, not a potion.`);
    return 0;
  }

  function doShove(dx, dy) {
    const player = state.player;
    if (player.frozen > 0) {
      player.frozen -= 1;
      log('You shake off the ice and lose the turn.');
      return endTurn(0);
    }
    const foe = enemyAt(player.x + dx, player.y + dy);
    if (!foe) { log('Nothing there to shove.'); return 0; }
    const tx = foe.x + dx;
    const ty = foe.y + dy;
    state.shoves += 1;
    const ch = tileAt(tx, ty);
    if (ch === '~') {
      log(`You shove the ${foe.name} into the chasm. It does not come back.`);
      foeDies(foe);
      return endTurn(EVENT_SHOVE | EVENT_KILL);
    }
    if (ch === '#' || ch === 'D') {
      foe.hp -= 2;
      foe.stun = 2;
      log(`You slam the ${foe.name} into the rock! (stunned, -2 HP)`);
      if (foe.hp <= 0) {
        foeDies(foe);
        return endTurn(EVENT_SHOVE | EVENT_KILL);
      }
      return endTurn(EVENT_SHOVE);
    }
    if (ch === '^') {
      foe.hp -= 3;
      foe.x = tx; foe.y = ty;
      log(`You shove the ${foe.name} onto the spikes! (-3 HP)`);
      if (foe.hp <= 0) {
        foeDies(foe);
        return endTurn(EVENT_SHOVE | EVENT_KILL);
      }
      return endTurn(EVENT_SHOVE);
    }
    if (enemyAt(tx, ty) || (tx === player.x && ty === player.y)) {
      log('No room to shove it there.');
      return 0;
    }
    foe.x = tx;
    foe.y = ty;
    log(`You shove the ${foe.name} back a step.`);
    return endTurn(EVENT_SHOVE);
  }

  function doThrow(dx, dy) {
    const player = state.player;
    if (player.stones <= 0) { log('No throwing stones left.'); return 0; }
    player.stones -= 1;
    let x = player.x;
    let y = player.y;
    for (let step = 0; step < 5; step += 1) {
      x += dx;
      y += dy;
      if (tileAt(x, y) === '#' || tileAt(x, y) === 'D') { log('The stone clatters off the rock.'); return endTurn(0); }
      const foe = enemyAt(x, y);
      if (foe) {
        const events = attackFoe(foe, 2);
        return endTurn(events);
      }
    }
    log('The stone sails away into the dark.');
    return endTurn(0);
  }

  function reset() {
    rng = createRandom(seed);
    generate();
    state.log.length = 0;
    log(`Seed ${seed}. Quest: ${state.quest.name}.`);
    log(state.quest.verb);
    log('Find the carved stone — it tells the truth about where to go.');
    computeSight();
  }

  function step(action) {
    if (state.outcome) return 0;
    state.started = true;
    if (!action) return 0;
    if (action.t === 'move') return doMove(action.dx, action.dy);
    if (action.t === 'wait') {
      if (state.player.frozen > 0) {
        state.player.frozen -= 1;
        log('You shake off the ice and lose the turn.');
      } else log('You wait, listening to the mountain.');
      return endTurn(0);
    }
    if (action.t === 'pickup') return doPickup();
    if (action.t === 'use') return doUse(action.slot);
    if (action.t === 'shove') return doShove(action.dx, action.dy);
    if (action.t === 'throw') return doThrow(action.dx, action.dy);
    return 0;
  }

  generate();
  log(`Seed ${seed}. Quest: ${state.quest.name}.`);
  log(state.quest.verb);
  log('Find the carved stone — it tells the truth about where to go.');
  computeSight();

  return {
    state, reset, step, tileAt, enemyAt, itemAt, regionAt,
    hasGear, inventory, sightRadius, computeSight,
    EVENT_HIT, EVENT_KILL, EVENT_PICKUP, EVENT_QUEST, EVENT_WIN, EVENT_OVER, EVENT_CLUE, EVENT_WAKE, EVENT_SHOVE,
  };
}
