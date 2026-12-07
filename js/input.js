import { clamp, normalize, TAU } from './core/math.js';

/**
 * Ввод: клавиатура, мышь, тач.
 *
 * Система отдаёт только «намерение» (куда плыть и ускоряться ли),
 * а физикой занимается организм. Это разделение пригодится, когда
 * появится ИИ, управляющий такими же существами.
 */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressHandlers = new Map();
    this.enabled = true;

    this.pointer = { x: 0, y: 0, moved: false, down: false, type: 'mouse' };
    this.mode = 'mouse';
    this.onTargetSelect = null;

    // Тач-джойстик (левая половина экрана).
    this.stick = {
      active: false,
      id: -1,
      ox: 0,
      oy: 0,
      x: 0,
      y: 0,
      dx: 0,
      dy: 0,
      mag: 0,
    };
    this.stickRadius = 92;

    // Кнопка ускорения (справа снизу).
    this.boost = { held: false, id: -1, x: 0, y: 0, r: 0, pulse: 0 };
    this.capture = { held: false, id: -1, x: 0, y: 0, r: 0 };

    this.w = window.innerWidth;
    this.h = window.innerHeight;

    this._bind();
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    this.boost.r = Math.max(52, Math.min(78, w * 0.09));
    this.boost.x = w - this.boost.r - 34;
    this.boost.y = h - this.boost.r - 34;
    this.capture.r = Math.max(42, Math.min(58, w * 0.07));
    this.capture.x = w - this.capture.r - 34;
    this.capture.y = h - this.boost.r * 2 - this.capture.r - 58;
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    if (!this.enabled) this.clear();
  }

  clear() {
    this.keys.clear();
    this.pointer.down = false;
    this.stick.active = false;
    this.stick.id = -1;
    this.stick.dx = 0;
    this.stick.dy = 0;
    this.stick.mag = 0;
    this.boost.held = false;
    this.boost.id = -1;
    this.capture.held = false;
    this.capture.id = -1;
  }

  onPress(code, fn) {
    if (!this.pressHandlers.has(code)) this.pressHandlers.set(code, []);
    this.pressHandlers.get(code).push(fn);
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        this.keys.add(e.code);
        const list = this.pressHandlers.get(e.code);
        if (list) for (const fn of list) fn();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => this.clear());

    // pointer-события объединяют мышь, перо и палец.
    window.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch') {
        this.mode = 'touch';
        this._touchDown(e);
      } else {
        this.mode = 'mouse';
        this.pointer.down = true;
        this._movePointer(e);
        if (e.target === this.canvas) this.onTargetSelect?.({ x: e.clientX, y: e.clientY, type: 'mouse' });
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch') {
        this.mode = 'touch';
        this._touchMove(e);
      } else {
        this._movePointer(e);
      }
    });

    const up = (e) => {
      if (e.pointerType === 'touch') {
        this._touchUp(e);
      } else {
        this.pointer.down = false;
      }
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _movePointer(e) {
    this.pointer.type = e.pointerType;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.pointer.moved = true;
  }

  _inBoostButton(x, y) {
    const b = this.boost;
    return Math.hypot(x - b.x, y - b.y) <= b.r * 1.35;
  }

  _touchDown(e) {
    const p = this.pointer;
    p.x = e.clientX;
    p.y = e.clientY;
    p.moved = true;

    if (e.target !== this.canvas) return;
    if (!this.stick.active && e.clientX < this.w * 0.55 && e.clientY > this.h * 0.2) {
      this.stick.active = true;
      this.stick.id = e.pointerId;
      this.stick.ox = e.clientX;
      this.stick.oy = e.clientY;
      this.stick.x = e.clientX;
      this.stick.y = e.clientY;
      return;
    }

    if (this._inBoostButton(e.clientX, e.clientY)) {
      this.boost.held = true;
      this.boost.id = e.pointerId;
      this.boost.pulse = 1;
      return;
    }

    this.onTargetSelect?.({ x: e.clientX, y: e.clientY, type: 'touch' });
  }

  _touchMove(e) {
    const s = this.stick;
    if (s.active && e.pointerId === s.id) {
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      s.x = e.clientX;
      s.y = e.clientY;
      let dx = s.x - s.ox;
      let dy = s.y - s.oy;
      const len = Math.hypot(dx, dy);
      const max = this.stickRadius;
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      s.dx = dx / max;
      s.dy = dy / max;
      s.mag = clamp(Math.hypot(s.dx, s.dy), 0, 1);
      return;
    }
    if (this.capture.held && e.pointerId === this.capture.id) {
      this.capture.held = Math.hypot(e.clientX - this.capture.x, e.clientY - this.capture.y) <= this.capture.r * 1.5;
      return;
    }
    if (this.boost.held && e.pointerId === this.boost.id) {
      this.boost.held = this._inBoostButton(e.clientX, e.clientY);
    }
  }

  _touchUp(e) {
    const s = this.stick;
    if (e.pointerId === s.id) {
      const wasTap = s.mag < 0.12 && Math.hypot(s.x - s.ox, s.y - s.oy) < 12;
      s.active = false;
      s.id = -1;
      if (wasTap) this.onTargetSelect?.({ x: s.x, y: s.y, type: 'touch' });
      s.dx = 0;
      s.dy = 0;
      s.mag = 0;
    }
    if (e.pointerId === this.capture.id) {
      this.capture.held = false;
      this.capture.id = -1;
    }
    if (e.pointerId === this.boost.id) {
      this.boost.held = false;
      this.boost.id = -1;
    }
  }

  get boosting() {
    return this.keys.has('Space') || this.boost.held;
  }

  /**
   * Намерение движения в экранных координатах.
   * Камера не вращается, поэтому экранное направление == мировое.
   */
  intent(playerScreenX, playerScreenY) {
    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');

    const kx = (right ? 1 : 0) - (left ? 1 : 0);
    const ky = (down ? 1 : 0) - (up ? 1 : 0);
    if (kx !== 0 || ky !== 0) {
      const n = normalize(kx, ky);
      return { x: n.x, y: n.y, len: 1, boost: this.boosting, capture: this.pointer.down || this.capture.held };
    }

    const s = this.stick;
    if (s.active && s.mag > 0.12) {
      const n = normalize(s.dx, s.dy);
      return { x: n.x, y: n.y, len: s.mag, boost: this.boosting, capture: this.capture.held };
    }

    if (this.mode === 'mouse' && this.pointer.moved) {
      const dx = this.pointer.x - playerScreenX;
      const dy = this.pointer.y - playerScreenY;
      const dist = Math.hypot(dx, dy);
      if (dist > 16) {
        // Чем дальше курсор, тем увереннее движение; у самой клетки — плавный вход.
        const len = clamp((dist - 16) / 90, 0, 1);
        const n = normalize(dx, dy);
        return { x: n.x, y: n.y, len, boost: this.boosting, capture: this.pointer.down };
      }
      return { x: 0, y: 0, len: 0, boost: this.boosting, capture: this.pointer.down || this.capture.held };
    }

    return { x: 0, y: 0, len: 0, boost: this.boosting, capture: this.capture.held };
  }

  /** Данные для отрисовки тач-интерфейса. */
  touchUi() {
    const s = this.stick;
    return {
      visible: this.mode === 'touch',
      stick: { active: s.active, ox: s.ox, oy: s.oy, dx: s.dx, dy: s.dy, mag: s.mag, r: this.stickRadius },
      boost: { x: this.boost.x, y: this.boost.y, r: this.boost.r, held: this.boost.held },
      capture: { x: this.capture.x, y: this.capture.y, r: this.capture.r, held: this.capture.held },
    };
  }

  /** Плавная пульсация кнопки ускорения во времени. */
  tick(dt) {
    this.boost.pulse = Math.max(0, this.boost.pulse - dt * 2.4);
  }
}
