// Keyboard and mouse input: arrows/WASD to drive, Enter/Space to start,
// R to restart, M to mute. One object the loop reads every step.

export const KEYS = {
  up: false,
  down: false,
  left: false,
  right: false,
  confirm: false,
};

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Enter: 'confirm',
  Space: 'confirm',
};

/** True while any driving key is held, for the "press a key" hint. */
export function anyDriveKey() {
  return KEYS.up || KEYS.down || KEYS.left || KEYS.right;
}

/** Attach listeners to `target` (window). Returns a detach function. */
export function attachInput(target) {
  let muted = false;
  const onDown = (event) => {
    const name = KEYMAP[event.code];
    if (name) {
      KEYS[name] = true;
      event.preventDefault();
    }
    if (event.code === 'KeyM') muted = !muted;
    if (event.code === 'KeyR') KEYS.restart = true;
  };
  const onUp = (event) => {
    const name = KEYMAP[event.code];
    if (name) KEYS[name] = false;
  };
  const onBlur = () => {
    KEYS.up = KEYS.down = KEYS.left = KEYS.right = KEYS.confirm = false;
  };
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);
  return {
    get muted() { return muted; },
    detach() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}

/** Driving input from the key state: throttle -1..1, steer -1..1. */
export function readDrive() {
  const throttle = (KEYS.up ? 1 : 0) + (KEYS.down ? -1 : 0);
  const steer = (KEYS.left ? -1 : 0) + (KEYS.right ? 1 : 0);
  return { throttle, steer };
}
