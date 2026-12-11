// Boot and the one loop: input is read every animation frame, the world advances one turn
// per player action (this is a turn-based roguelike, not a real-time game), and the renderer
// paints what is there. The game moves between five screens: title, play, help, game over
// and victory.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './world.js';
import {
  ACTION_CONFIRM, ACTION_HELP, ACTION_NEW, ACTION_PICKUP, ACTION_SAME, ACTION_SHOVE,
  ACTION_THROW, ACTION_WAIT, createInput,
} from './input.js';
import { createRenderer, SCREEN_HELP, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let aiming = null; // 'shove' | 'throw': the next direction key aims it

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.quest.name}.`);
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_OVER;
    if (world.state.turns > best) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(won
      ? `Victory! ${world.state.quest.name}, in ${world.state.turns} turns.`
      : `You died in region ${world.state.region}. ${world.state.deathCause}`);
  }

  function handleActions() {
    const taken = input.takeActions();
    const actions = taken.actions;
    if (taken.useSlot >= 0 && screen === SCREEN_PLAY) {
      world.step({ t: 'use', slot: taken.useSlot });
      return;
    }
    if (actions & ACTION_HELP) {
      if (screen === SCREEN_PLAY) screen = SCREEN_HELP;
      else if (screen === SCREEN_HELP) screen = SCREEN_PLAY;
      return;
    }
    if (actions & ACTION_NEW) {
      const next = Math.floor(Math.random() * 4294967296);
      world = createWorld(createRandom(next), next);
      screen = SCREEN_TITLE;
      announce('A new mountain. Press Enter to begin.');
      return;
    }
    if (actions & ACTION_SAME) {
      world = createWorld(createRandom(seed), seed);
      screen = SCREEN_TITLE;
      announce('The same mountain, again. Press Enter to begin.');
      return;
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_SHOVE) { aiming = 'shove'; return; }
    if (actions & ACTION_THROW) { aiming = 'throw'; return; }
    if (actions & ACTION_PICKUP) {
      const events = world.step({ t: 'pickup' });
      if (events & EVENT_WIN) endGame(true);
      else if (events & EVENT_OVER) endGame(false);
      return;
    }
    if (actions & ACTION_WAIT) {
      const events = world.step({ t: 'wait' });
      if (events & EVENT_WIN) endGame(true);
      else if (events & EVENT_OVER) endGame(false);
      return;
    }
    const dir = input.direction();
    if (dir.dx !== 0 || dir.dy !== 0) {
      const dx = Math.sign(dir.dx);
      const dy = Math.sign(dir.dy);
      let events = 0;
      if (aiming === 'shove') events = world.step({ t: 'shove', dx, dy });
      else if (aiming === 'throw') events = world.step({ t: 'throw', dx, dy });
      else events = world.step({ t: 'move', dx, dy });
      aiming = null;
      if (events & EVENT_WIN) endGame(true);
      else if (events & EVENT_OVER) endGame(false);
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab costs nothing: a turn-based game waits for you.
  announce('When the Mountain Calls. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
