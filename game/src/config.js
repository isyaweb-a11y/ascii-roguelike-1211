// Every tuning number, colour, name and tile glyph in one place. The screen is a fixed
// 80x45 cell grid of 16 px monospace cells (1280x720): the map is columns 0-57, rows 2-41;
// the top bar is rows 0-1, the side panel is columns 58-79, the message log is rows 42-44.
// No rule below depends on the window size: the renderer scales the same grid to fit.

export const GRID = { cols: 80, rows: 45, cell: 16 };
export const MAP = { x: 0, y: 2, width: 58, height: 40 };
export const PANEL = { x: 58, width: 22 };
export const LOG = { y: 42, lines: 3 };

/** The nine regions, in pass order: region 1 is the trailhead, region 9 the summit. */
export const REGIONS = [
  { name: 'Trailhead', floor: '.', decor: ',', theme: 'trail' },
  { name: 'Pinewood', floor: '.', decor: 'T', theme: 'pines' },
  { name: 'Scree Slope', floor: ',', decor: '*', theme: 'scree' },
  { name: 'Old Shrine', floor: '.', decor: '%', theme: 'shrine' },
  { name: 'Icefall', floor: ',', decor: ':', theme: 'ice' },
  { name: 'The Narrows', floor: '.', decor: '~', theme: 'narrows' },
  { name: 'Wind Cave', floor: '.', decor: '"', theme: 'cave' },
  { name: 'Snowfield', floor: ',', decor: '*', theme: 'snow' },
  { name: 'The Summit', floor: '.', decor: '^', theme: 'summit' },
];

export const PLAYER = { hp: 24, atk: 2, sight: 8 };

/** Enemy kinds: glyph, name, hp, attack, and how they move. */
export const FOES = {
  goat: { glyph: 'g', name: 'mountain goat', hp: 4, atk: 2, move: 'charge' },
  wolf: { glyph: 'w', name: 'grey wolf', hp: 3, atk: 2, move: 'hunt' },
  bat: { glyph: 'b', name: 'cave bat', hp: 2, atk: 1, move: 'dart' },
  rock: { glyph: 'E', name: 'rock elemental', hp: 6, atk: 2, move: 'shamble', armour: 2 },
  sprite: { glyph: 'i', name: 'ice sprite', hp: 3, atk: 1, move: 'drift', freezes: true },
  warden: { glyph: 'W', name: 'Mountain Warden', hp: 14, atk: 4, move: 'hunt', boss: true },
};

/** Which foes live in each region (by region number, 1-9). */
export const REGION_FOES = {
  1: [],
  2: ['wolf', 'wolf', 'goat'],
  3: ['goat', 'goat', 'wolf'],
  4: ['bat', 'bat', 'wolf'],
  5: ['sprite', 'rock'],
  6: ['rock', 'goat'],
  7: ['bat', 'bat', 'bat', 'sprite'],
  8: ['wolf', 'wolf', 'sprite', 'sprite'],
  9: ['warden', 'rock', 'sprite'],
};

/** Gear: the tools the pass hands out. `slot` is its inventory key (1-6). */
export const GEAR = {
  rope: { glyph: 'o', name: 'Climbing rope', blurb: 'Cross chasms (~).' },
  axe: { glyph: '/', name: 'Ice axe', blurb: '+1 attack; melts sprites.' },
  pick: { glyph: 'P', name: 'Miner\u2019s pick', blurb: 'Break cracked walls (D); pierces rock armour.' },
  torch: { glyph: '!', name: 'Storm torch', blurb: 'Light in the dark; bats keep off.' },
  cloak: { glyph: 'C', name: 'Warm cloak', blurb: 'No cold on the Snowfield.' },
  herbs: { glyph: '+', name: 'Healing herbs', blurb: 'Use (key): restore 6 HP.' },
  stones: { glyph: '*', name: 'Throwing stones', blurb: 'Throw (t + direction): 2 damage at range.' },
};

/** Where each piece of gating gear is guaranteed to be found (region number). */
export const GEAR_HOME = { rope: 3, torch: 2, axe: 4, pick: 5, cloak: 7 };

export const COLD_TURNS = 3; // turns between cold bites on the Snowfield without a cloak
export const DARK_REGION = 7; // Wind Cave is dark without a torch
export const DARK_SIGHT = 4;
export const WAKE_SIGHT_PENALTY = 1;

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#141821',
  panelEdge: '#2a3040',
  text: '#e8e4d8',
  bright: '#ffd75e',
  muted: '#8b93a3',
  dim: '#565d6d',
  hp: '#e5534b',
  hpOk: '#7ec850',
  wall: '#6b7280',
  floor: '#3a4152',
  floorAlt: '#333a4a',
  decor: '#4a6b4f',
  ice: '#7fc4d8',
  chasm: '#1c2f4a',
  trap: '#c96a2e',
  cracked: '#a08050',
  shrine: '#d8b25e',
  clue: '#e8c85e',
  player: '#ffd75e',
  goat: '#c9a86a',
  wolf: '#9aa3b2',
  bat: '#b48ec9',
  rock: '#8d8578',
  sprite: '#8fd8e8',
  warden: '#e5534b',
  item: '#7ec850',
  gold: '#f2c94c',
  log: '#b9bec9',
  wake: '#e5534b',
};

export const FONT = '"DejaVu Sans Mono", "Courier New", monospace';
export const BEST_KEY = 'mountain-calls.best';
