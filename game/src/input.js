// input.js — keyboard (WASD/arrows + action keys), click-to-walk on the canvas,
// and the on-screen D-pad. It reports intent; game-state decides what it means.

const KEY_DIRS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export class InputController {
  /**
   * @param canvas game canvas (clicks become tile picks via geometryFor)
   * @param handlers { onTileClick(tile), onAction(name), onFirstGesture() }
   * @param geometryFor () => ({tile, ox, oy, cols, rows}) current maze geometry
   */
  constructor(canvas, handlers, geometryFor) {
    this.handlers = handlers;
    this.geometryFor = geometryFor;
    this.held = new Set();
    this.gestureSeen = false;

    window.addEventListener('keydown', (event) => {
      this.noteGesture();
      const dir = KEY_DIRS[event.code];
      if (dir) {
        this.held.add(dir);
        event.preventDefault();
        return;
      }
      if (event.repeat) return;
      const actions = {
        KeyP: 'pause', Escape: 'pause', KeyH: 'help',
        KeyR: 'restart', KeyM: 'mute', Enter: 'advance', Space: 'advance',
      };
      const action = actions[event.code];
      if (action) {
        event.preventDefault();
        this.handlers.onAction(action);
      }
    });
    window.addEventListener('keyup', (event) => {
      const dir = KEY_DIRS[event.code];
      if (dir) this.held.delete(dir);
    });
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('pointerdown', (event) => {
      this.noteGesture();
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const cx = (event.clientX - rect.left) * scaleX;
      const cy = (event.clientY - rect.top) * scaleY;
      const geo = this.geometryFor();
      const tile = {
        x: Math.floor((cx - geo.ox) / geo.tile),
        y: Math.floor((cy - geo.oy) / geo.tile),
      };
      if (tile.x >= 0 && tile.y >= 0 && tile.x < geo.cols && tile.y < geo.rows) {
        this.handlers.onTileClick(tile);
      }
    });

    for (const button of document.querySelectorAll('.dpad button')) {
      const dir = button.dataset.dir;
      const press = (event) => {
        event.preventDefault();
        this.noteGesture();
        this.held.add(dir);
      };
      const release = () => this.held.delete(dir);
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointerleave', release);
      button.addEventListener('pointercancel', release);
    }
  }

  noteGesture() {
    if (!this.gestureSeen) {
      this.gestureSeen = true;
      this.handlers.onFirstGesture?.();
    } else {
      this.handlers.onGesture?.();
    }
  }

  /** Current walk direction from held keys; diagonals are normalised by the run. */
  direction() {
    return {
      x: (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0),
      y: (this.held.has('down') ? 1 : 0) - (this.held.has('up') ? 1 : 0),
    };
  }

  clear() {
    this.held.clear();
  }
}
