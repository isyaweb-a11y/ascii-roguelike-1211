// Drawing only: the world's state and the current screen in, pixels out. The screen is a
// fixed 80x45 grid of 16 px monospace cells (1280x720), scaled to fit the window. The map
// reads at a glance: one glyph per thing, a bright @, enemies in their own colours, explored
// ground dimmed where the player can no longer see it, and a side panel that always names
// the seed, the region (1 to 9), the quest, the clue and the gear. Nothing here changes the
// world; the log's last lines and a tactics hint sit under the map.
import { FONT, FOES, GEAR, GRID, LOG, MAP, PALETTE, PANEL, REGIONS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_HELP = 'help';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const TILE_STYLE = {
  '#': { ch: '#', color: PALETTE.wall },
  '.': { ch: '.', color: PALETTE.floor },
  ',': { ch: ',', color: PALETTE.floorAlt },
  T: { ch: 'T', color: PALETTE.decor },
  '*': { ch: '*', color: PALETTE.decor },
  ':': { ch: ':', color: PALETTE.ice },
  '"': { ch: '"', color: PALETTE.dim },
  '~': { ch: '~', color: PALETTE.chasm },
  '^': { ch: '^', color: PALETTE.trap },
  D: { ch: 'D', color: PALETTE.cracked },
  '%': { ch: '%', color: PALETTE.shrine },
  '?': { ch: '?', color: PALETTE.clue },
};

const ITEM_STYLE = {
  gear: { rope: 'o', axe: '/', pick: 'P', torch: '!', cloak: 'C' },
  herb: '+',
  stones: '*',
  gold: '$',
  relic: '&',
  idol: '&',
};

/** Wrap `text` to lines of at most `width` characters, on word boundaries. */
function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line.length + word.length + 1 > width && line.length > 0) {
      lines.push(line);
      line = word;
    } else line = line.length === 0 ? word : `${line} ${word}`;
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const cell = GRID.cell;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / (GRID.cols * cell), canvas.height / (GRID.rows * cell));
    view.x = (canvas.width - GRID.cols * cell * view.scale) / 2;
    view.y = (canvas.height - GRID.rows * cell * view.scale) / 2;
  }

  function text(value, col, row, color, align = 'left', bold = false) {
    context.font = `${bold ? 'bold ' : ''}${cell}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'top';
    const x = align === 'center' ? (col + 0.5) * cell : col * cell;
    context.fillText(value, x, row * cell);
  }

  function cellBg(col, row, color) {
    context.fillStyle = color;
    context.fillRect(col * cell, row * cell, cell, cell);
  }

  function drawTile(state, x, y) {
    const col = MAP.x + x;
    const row = MAP.y + y;
    const i = y * state.width + x;
    if (!state.explored[i]) return;
    const seen = state.visible[i] === 1;
    const ch = state.tiles[i];
    const style = TILE_STYLE[ch] || TILE_STYLE['.'];
    const color = seen ? style.color : PALETTE.dim;
    text(style.ch, col, row, color);
  }

  function drawItems(state) {
    for (const item of state.items) {
      if (item.carried) continue;
      const i = item.y * state.width + item.x;
      if (!state.visible[i]) continue;
      let glyph = '?';
      if (item.kind === 'gear') glyph = ITEM_STYLE.gear[item.gear] || '?';
      else glyph = ITEM_STYLE[item.kind] || '?';
      const color = item.kind === 'relic' || item.kind === 'idol' ? PALETTE.gold : PALETTE.item;
      text(glyph, MAP.x + item.x, MAP.y + item.y, color, 'left', item.kind === 'relic' || item.kind === 'idol');
    }
  }

  function drawFoes(state) {
    for (const foe of state.enemies) {
      const i = foe.y * state.width + foe.x;
      if (!state.visible[i]) continue;
      if (foe.roused) cellBg(MAP.x + foe.x, MAP.y + foe.y, '#3a1414');
      const base = FOES[foe.kind];
      text(base.glyph, MAP.x + foe.x, MAP.y + foe.y, PALETTE[foe.kind] || PALETTE.text, 'left', true);
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.frozen > 0) cellBg(MAP.x + p.x, MAP.y + p.y, '#1c2f4a');
    text('@', MAP.x + p.x, MAP.y + p.y, PALETTE.player, 'left', true);
  }

  function drawTopBar(state) {
    const region = REGIONS[state.region - 1];
    const p = state.player;
    const hpColor = p.hp <= 5 ? PALETTE.hp : PALETTE.hpOk;
    text('WHEN THE MOUNTAIN CALLS', 0, 0, PALETTE.bright, 'left', true);
    text(`Seed ${state.seed}`, 24, 0, PALETTE.muted);
    text(`Region ${state.region}/9 — ${region.name}`, 38, 0, PALETTE.text, 'left', true);
    if (state.changed) text('THE MOUNTAIN WAKES', 62, 0, PALETTE.wake, 'left', true);
    const filled = Math.max(0, Math.ceil((p.hp / p.maxHp) * 10));
    const hpBar = `[${'#'.repeat(filled)}${'-'.repeat(10 - filled)}]`;
    text(`HP ${p.hp}/${p.maxHp} ${hpBar}`, 0, 1, hpColor);
    text(`Quest: ${state.quest.name}${state.quest.done ? ' — DONE, go home!' : ''}`, 24, 1, state.quest.done ? PALETTE.bright : PALETTE.text);
    text(`Turn ${state.turns}  Gold ${state.gold}`, 66, 1, PALETTE.muted);
  }

  function drawLog(state) {
    const lines = state.log.slice(-LOG.lines);
    for (let i = 0; i < lines.length; i += 1) {
      // The log lives under the map only: never let a long line spill into the side panel.
      text(`> ${lines[i]}`.slice(0, MAP.width), 0, LOG.y + i, PALETTE.log);
    }
  }

  function drawPanel(state) {
    const x = PANEL.x;
    const w = PANEL.width;
    // Panel frame.
    context.fillStyle = PALETTE.panel;
    context.fillRect(x * cell, 0, w * cell, GRID.rows * cell);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(x * cell, 0, 1, GRID.rows * cell);
    let row = 0;
    text('— QUEST —', x + 1, row, PALETTE.bright, 'left', true); row += 1;
    for (const line of wrap(state.quest.name, w - 2)) { text(line, x + 1, row, PALETTE.text, 'left', true); row += 1; }
    for (const line of wrap(state.quest.verb, w - 2)) { text(line, x + 1, row, PALETTE.muted); row += 1; }
    text('— CLUE —', x + 1, row, PALETTE.bright, 'left', true); row += 1;
    if (state.clue.found) {
      for (const line of wrap(state.clue.text, w - 2)) { text(line, x + 1, row, PALETTE.clue); row += 1; }
    } else {
      for (const line of wrap('Not found. Find the carved stone (?) — it tells the truth.', w - 2)) { text(line, x + 1, row, PALETTE.muted); row += 1; }
    }
    text('— GEAR —', x + 1, row, PALETTE.bright, 'left', true); row += 1;
    const carried = state.items.filter((i) => i.carried);
    if (carried.length === 0) { text('(empty — explore!)', x + 1, row, PALETTE.muted); row += 1; }
    carried.forEach((item, i) => {
      const name = item.kind === 'gear' ? GEAR[item.gear].name : (item.kind === 'herb' ? `Healing herbs x${item.count || 1}` : item.name);
      const key = item.kind === 'herb' ? `[${i + 1}] use` : '';
      text(`${i + 1}. ${name} ${key}`.slice(0, w - 2), x + 1, row, PALETTE.text);
      row += 1;
    });
    if (state.player.stones > 0) { text(`Stones: ${state.player.stones} (t + dir to throw)`, x + 1, row, PALETTE.text); row += 1; }
    text('— THE PASS —', x + 1, row, PALETTE.bright, 'left', true); row += 1;
    text(`Region ${state.region}/9: ${REGIONS[state.region - 1].name}`, x + 1, row, PALETTE.text); row += 1;
    for (const line of wrap(state.changed ? 'Changed: rockfalls fell, new cracks opened, roused foes stir.' : 'Unchanged — for now.', w - 2)) { text(line, x + 1, row, state.changed ? PALETTE.wake : PALETTE.muted); row += 1; }
    text(`Foes slain: ${state.kills}`, x + 1, row, PALETTE.muted); row += 1;
    text('— TACTICS —', x + 1, row, PALETTE.bright, 'left', true); row += 1;
    const p = state.player;
    const near = state.enemies.find((e) => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) === 1);
    if (near) {
      for (const line of wrap(`Beside you: ${FOES[near.kind].name}. Bump to fight — or X + direction to shove it into a chasm, spikes or a wall.`, w - 2)) { text(line, x + 1, row, PALETTE.gold); row += 1; }
    } else {
      for (const line of wrap('Bump to fight. X + dir shoves: chasm, spikes, wall.', w - 2)) { text(line, x + 1, row, PALETTE.muted); row += 1; }
    }
    text('— KEYS —', x + 1, row, PALETTE.bright, 'left', true); row += 1;
    const keys = ['Arrows/WASD/HJKL move', '. wait   g pick up', 'x shove  t throw stone', '1-6 use herbs  ? help', 'r same seed  n new seed'];
    for (const line of keys) { text(line, x + 1, row, PALETTE.muted); row += 1; }
    // Credits, always on screen where the screenshots can show it.
    text('All art: original ASCII.', x + 1, GRID.rows - 2, PALETTE.dim);
    text('No external assets.', x + 1, GRID.rows - 1, PALETTE.dim);
  }

  function drawMap(state) {
    for (let y = 0; y < state.height; y += 1) {
      for (let x = 0; x < state.width; x += 1) drawTile(state, x, y);
    }
    drawItems(state);
    drawFoes(state);
    drawPlayer(state);
  }

  function drawCenterPanel(title, lines, prompt, accent = PALETTE.bright) {
    // Centred on the map area (columns 0-57) so the panel never covers the side panel,
    // with long lines wrapped to the panel's width instead of spilling over its edges.
    const width = 54;
    const wrapped = [];
    for (const line of lines) {
      if (line.length === 0) { wrapped.push(''); continue; }
      wrapped.push(...wrap(line, width - 4));
    }
    const height = wrapped.length + 6;
    const x0 = Math.floor((MAP.width - width) / 2);
    const centre = Math.floor(MAP.width / 2);
    const y0 = Math.floor((GRID.rows - height) / 2);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x0 * cell, y0 * cell, width * cell, height * cell);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x0 * cell, y0 * cell, width * cell, height * cell);
    text(title, centre, y0 + 1, accent, 'center', true);
    wrapped.forEach((line, i) => text(line, centre, y0 + 3 + i, PALETTE.text, 'center'));
    text(prompt, centre, y0 + height - 2, PALETTE.gold, 'center');
  }

  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawMap(state);
      drawTopBar(state);
      drawPanel(state);
      const lines = [
        'An ASCII roguelike in nine regions.',
        `Seed ${state.seed} — one quest: ${state.quest.name}.`,
        state.quest.verb,
        '',
        'Move with arrows, WASD or HJKL. Bump foes to fight;',
        'X + direction shoves them — into a chasm, spikes or a wall.',
        'Find gear: rope, torch, axe, pick, cloak. Death ends the run.',
      ];
      drawCenterPanel('WHEN THE MOUNTAIN CALLS', lines, 'Press Enter or click to begin  •  ? for help');
      return;
    }
    drawMap(state);
    drawTopBar(state);
    drawLog(state);
    drawPanel(state);
    if (screen === SCREEN_HELP) {
      const lines = [
        'MOVE  arrows / WASD / HJKL — one turn per step',
        'WAIT  . or Space — let the mountain come to you',
        'FIGHT bump a foe — attack is your attack + axe',
        'SHOVE X then a direction — into a chasm it falls,',
        '      into a wall it staggers, onto spikes it bleeds',
        'THROW T then a direction — a stone flies 5 tiles',
        'PICK UP g — gear, herbs, the relic, the idol',
        'USE 1-6 — eat healing herbs',
        'GOATS charge in a straight line — step aside!',
        'BATS fear a lit torch. ROCK foes wear armour —',
        'a pick pierces it. SPRITES freeze you. The cold',
        'of the Snowfield bites without a warm cloak.',
        'Finish the quest, then walk home to the Trailhead.',
        'The mountain wakes behind you: rockfalls, new',
        'cracks, roused foes. Death ends the run.',
      ];
      drawCenterPanel('HOW TO CLIMB', lines, 'Press ? or Enter to return');
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `You died — ${state.deathCause || 'the mountain claimed you'}.`,
        '',
        `Quest: ${state.quest.name} — ${state.quest.done ? 'completed' : 'unfinished'}.`,
        `Reached region ${state.region}/9 (${REGIONS[state.region - 1].name}).`,
        `Turns ${state.turns} · Foes slain ${state.kills} · Gold ${state.gold}.`,
        `Best run: ${best} turn${best === 1 ? '' : 's'} survived.`,
        '',
        'Death ends the run. The pass forgets you.',
      ];
      drawCenterPanel('THE MOUNTAIN KEEPS YOU', lines, 'R — same seed again   •   N — a new mountain');
    } else if (screen === SCREEN_WON) {
      const lines = [
        'Quest complete — and you walked home alive.',
        '',
        `Quest: ${state.quest.name}.`,
        `Turns ${state.turns} · Foes slain ${state.kills} · Gold ${state.gold} · Shoves ${state.shoves}.`,
        `Seed ${state.seed} — the pass is yours.`,
        '',
        'The mountain releases you. Until it calls again.',
      ];
      drawCenterPanel('THE MOUNTAIN RELEASES YOU', lines, 'N — climb a new mountain   •   R — same seed again', PALETTE.hpOk);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
