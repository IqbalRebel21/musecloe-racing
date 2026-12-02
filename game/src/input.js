// Keyboard and mouse input. Arrows or WASD drive, Space is nitro, R resets a
// beached car to the track, P pauses, M mutes, Enter confirms. Clicks on the canvas
// count as confirm (title and results screens), and the game also listens for the
// on-screen buttons the renderer draws, through their canvas hit areas.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_MUTE = 8;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'nitro',
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let click = null;

  function onKeyDown(event) {
    if (event.repeat) {
      if (KEYMAP[event.code]) event.preventDefault();
      return;
    }
    const mapped = KEYMAP[event.code];
    if (mapped) {
      held.add(mapped);
      event.preventDefault();
    } else if (event.code === 'Enter' || event.code === 'Space') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyR') actions |= ACTION_RESET;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
  }
  function onKeyUp(event) {
    const mapped = KEYMAP[event.code];
    if (mapped) held.delete(mapped);
  }
  function onPointer(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointer);

  return {
    drive() {
      return {
        throttle: held.has('up') ? 1 : 0,
        brake: held.has('down') ? 1 : 0,
        steer: (held.has('left') ? -1 : 0) + (held.has('right') ? 1 : 0),
        nitro: held.has('nitro'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    get anyKey() {
      return held.size > 0;
    },
  };
}
