// Keyboard and mouse: the pilot's hands.
// Keyboard is primary: arrows or WASD pitch and roll, Shift/Ctrl throttle,
// G gear, F flaps, B brake, X drop a crate, C camera, P pause, R reset,
// 1/2/3 pick a mission, Enter start. The mouse steers too: hold the left
// button and the plane banks toward the pointer, so a mouse-only pilot can
// still fly the valley.
export function createInput() {
  const keys = new Set();
  const mouse = { down: false, x: 0, y: 0, steerX: 0, steerY: 0 };
  let onKey = null;
  let onClick = null;

  function keyName(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    const k = keyName(e);
    if (!e.repeat && onKey) onKey(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  window.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    mouse.down = true;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
    mouse.steerX = 0;
    mouse.steerY = 0;
  });
  window.addEventListener('mousemove', (e) => {
    if (!mouse.down) return;
    const dx = (e.clientX - window.innerWidth / 2) / (window.innerWidth / 2);
    const dy = (e.clientY - window.innerHeight / 2) / (window.innerHeight / 2);
    mouse.steerX = Math.max(-1, Math.min(1, dx));
    mouse.steerY = Math.max(-1, Math.min(1, dy));
  });
  window.addEventListener('click', (e) => {
    if (onClick) onClick(e);
  });

  function held(...names) {
    return names.some((n) => keys.has(n));
  }

  return {
    // Continuous flight axes, -1..1. Mouse adds to the keyboard input.
    axes() {
      const pitchIn = (held('ArrowDown', 's') ? 1 : 0) - (held('ArrowUp', 'w') ? 1 : 0);
      const rollIn = (held('ArrowRight', 'd') ? 1 : 0) - (held('ArrowLeft', 'a') ? 1 : 0);
      return {
        pitch: Math.max(-1, Math.min(1, pitchIn + mouse.steerY * 0.8)),
        roll: Math.max(-1, Math.min(1, rollIn + mouse.steerX * 0.9)),
        throttleDelta:
          (held('Shift') ? 1 : 0) - (held('Control', 'c') ? 1 : 0),
        brake: held('b'),
        flaps: held('f'),
        mouseDown: mouse.down,
      };
    },
    setKeyHandler(fn) { onKey = fn; },
    setClickHandler(fn) { onClick = fn; },
  };
}
