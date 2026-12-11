// Keyboard and pointer input. Held keys steer; one-shot presses (confirm, wait, help, pick
// up, shove, throw, use, new run) are queued as actions and taken once by the loop, so a
// press between two frames is never lost and never counted twice. After a shove or throw
// press, the next direction key aims that action instead of moving.

export const ACTION_CONFIRM = 1;
export const ACTION_WAIT = 2;
export const ACTION_HELP = 4;
export const ACTION_NEW = 8;
export const ACTION_SAME = 16;
export const ACTION_PICKUP = 32;
export const ACTION_SHOVE = 64;
export const ACTION_THROW = 128;

const UP = new Set(['ArrowUp', 'KeyW', 'KeyK']);
const DOWN = new Set(['ArrowDown', 'KeyS', 'KeyJ']);
const LEFT = new Set(['ArrowLeft', 'KeyA', 'KeyH']);
const RIGHT = new Set(['ArrowRight', 'KeyD', 'KeyL']);
const WAIT = new Set(['Period', 'Space']);
const CONFIRM = new Set(['Enter']);
const HELP = new Set(['Slash']); // the ? key
const NEW = new Set(['KeyN']);
const SAME = new Set(['KeyR']);
const PICKUP = new Set(['KeyG']);
const SHOVE = new Set(['KeyX']);
const THROW = new Set(['KeyT']);
const USE = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6']);

export function createInput(target) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  let useSlot = -1;
  let aim = null; // 'shove' | 'throw' while the next direction key aims that action

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (WAIT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_WAIT;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (HELP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_HELP;
    } else if (NEW.has(event.code)) {
      if (!event.repeat) actions |= ACTION_NEW;
    } else if (SAME.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SAME;
    } else if (PICKUP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PICKUP;
    } else if (SHOVE.has(event.code)) {
      if (!event.repeat) { actions |= ACTION_SHOVE; aim = 'shove'; }
    } else if (THROW.has(event.code)) {
      if (!event.repeat) { actions |= ACTION_THROW; aim = 'throw'; }
    } else if (USE.has(event.code)) {
      if (!event.repeat) useSlot = Number(event.code.slice(5)) - 1;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  window.addEventListener('blur', () => {
    up = false; down = false; left = false; right = false;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1/0/1 for each axis from the held movement keys. */
    direction() {
      return { dx: (right ? 1 : 0) - (left ? 1 : 0), dy: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** One-shot presses since the last call: flags, a use-slot (-1 or 0-5), and the aim mode. */
    takeActions() {
      const taken = actions;
      actions = 0;
      const slot = useSlot;
      useSlot = -1;
      const mode = aim;
      aim = null;
      return { actions: taken, useSlot: slot, aim: mode };
    },
  };
}
