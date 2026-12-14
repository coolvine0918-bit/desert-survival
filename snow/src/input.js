/**
 * 설원 멀티터치 가상 조이스틱 + 키보드(WASD/방향키/Shift/Q/R/Space) 입력 관리자
 */
export class InputManager {
  constructor({ joystickZone, joystickBase, joystickKnob, onInteract, onEat, onHeat, onDash }) {
    this.zone = joystickZone;
    this.base = joystickBase;
    this.knob = joystickKnob;
    this.onInteract = onInteract;
    this.onEat = onEat;
    this.onHeat = onHeat;
    this.onDash = onDash;

    this.moveX = 0;
    this.moveY = 0;
    this.keys = new Set();

    this.activeTouchId = null;
    this.mouseDragging = false;
    this.maxRadius = 44;

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === ' ' || k === 'e') {
        e.preventDefault();
        this.onInteract?.();
      } else if (k === 'q' || k === '1') {
        this.onEat?.();
      } else if (k === 'r' || k === '2') {
        this.onHeat?.();
      } else if (k === 'shift') {
        this.onDash?.();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    this.zone.addEventListener('touchstart', (e) => {
      if (this.activeTouchId !== null) return;
      const touch = e.changedTouches[0];
      this.activeTouchId = touch.identifier;
      this._updateJoystickFromPoint(touch.clientX, touch.clientY);
      e.preventDefault();
    }, { passive: false });

    window.addEventListener('touchmove', (e) => {
      if (this.activeTouchId === null) return;
      for (const touch of e.changedTouches) {
        if (touch.identifier === this.activeTouchId) {
          this._updateJoystickFromPoint(touch.clientX, touch.clientY);
          break;
        }
      }
    }, { passive: false });

    const endTouch = (e) => {
      if (this.activeTouchId === null) return;
      for (const touch of e.changedTouches) {
        if (touch.identifier === this.activeTouchId) {
          this._resetJoystick();
          break;
        }
      }
    };
    window.addEventListener('touchend', endTouch);
    window.addEventListener('touchcancel', endTouch);

    this.zone.addEventListener('mousedown', (e) => {
      this.mouseDragging = true;
      this._updateJoystickFromPoint(e.clientX, e.clientY);
    });
    window.addEventListener('mousemove', (e) => {
      if (this.mouseDragging) {
        this._updateJoystickFromPoint(e.clientX, e.clientY);
      }
    });
    window.addEventListener('mouseup', () => {
      if (this.mouseDragging) {
        this.mouseDragging = false;
        this._resetJoystick();
      }
    });
  }

  _updateJoystickFromPoint(clientX, clientY) {
    const rect = this.base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > this.maxRadius) {
      dx = (dx / dist) * this.maxRadius;
      dy = (dy / dist) * this.maxRadius;
    }

    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.moveX = dx / this.maxRadius;
    this.moveY = dy / this.maxRadius;
  }

  _resetJoystick() {
    this.activeTouchId = null;
    this.moveX = 0;
    this.moveY = 0;
    this.knob.style.transform = 'translate(0px, 0px)';
  }

  getVector() {
    let vx = this.moveX;
    let vy = this.moveY;

    if (this.keys.has('w') || this.keys.has('arrowup')) vy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) vy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) vx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) vx += 1;

    const len = Math.hypot(vx, vy);
    if (len > 1) {
      vx /= len;
      vy /= len;
    }
    return { x: vx, y: vy };
  }
}
