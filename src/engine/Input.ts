export interface VirtualStickState {
  active: boolean;
  originX: number;
  originY: number;
  currX: number;
  currY: number;
  dx: number;
  dy: number;
}

export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();

  mouseX = 0;
  mouseY = 0;
  mouseDownLeft = false;
  mouseJustClickedLeft = false;
  mouseJustClickedRight = false;
  pointerWorldX = 0;
  pointerWorldY = 0;

  stick: VirtualStickState = {
    active: false,
    originX: 0,
    originY: 0,
    currX: 0,
    currY: 0,
    dx: 0,
    dy: 0,
  };

  private touchId: number | null = null;
  private canvas: HTMLCanvasElement;
  uiBlocksInput = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (code === 'Tab') {
        e.preventDefault();
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        if (!this.uiBlocksInput) e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this.justPressed.add(code);
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.resetStick();
    });

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
    });

    canvas.addEventListener('mousedown', (e) => {
      if (this.uiBlocksInput) return;
      const rect = canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
      if (e.button === 0) {
        this.mouseDownLeft = true;
        this.mouseJustClickedLeft = true;
      } else if (e.button === 2) {
        this.mouseJustClickedRight = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDownLeft = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Touch virtual joystick on left half of screen
    canvas.addEventListener(
      'touchstart',
      (e) => {
        if (this.uiBlocksInput) return;
        for (const touch of Array.from(e.changedTouches)) {
          if (this.touchId === null && touch.clientX < window.innerWidth * 0.55) {
            this.touchId = touch.identifier;
            this.stick.active = true;
            this.stick.originX = touch.clientX;
            this.stick.originY = touch.clientY;
            this.stick.currX = touch.clientX;
            this.stick.currY = touch.clientY;
            this.stick.dx = 0;
            this.stick.dy = 0;
          }
        }
      },
      { passive: true }
    );

    canvas.addEventListener(
      'touchmove',
      (e) => {
        if (this.touchId === null) return;
        for (const touch of Array.from(e.changedTouches)) {
          if (touch.identifier === this.touchId) {
            const maxR = 54;
            const rawDx = touch.clientX - this.stick.originX;
            const rawDy = touch.clientY - this.stick.originY;
            const dist = Math.hypot(rawDx, rawDy);
            const clamped = Math.min(dist, maxR);
            const angle = Math.atan2(rawDy, rawDx);
            this.stick.currX = this.stick.originX + Math.cos(angle) * clamped;
            this.stick.currY = this.stick.originY + Math.sin(angle) * clamped;
            this.stick.dx = dist > 6 ? (Math.cos(angle) * clamped) / maxR : 0;
            this.stick.dy = dist > 6 ? (Math.sin(angle) * clamped) / maxR : 0;
          }
        }
      },
      { passive: true }
    );

    const endTouch = (e: TouchEvent) => {
      for (const touch of Array.from(e.changedTouches)) {
        if (touch.identifier === this.touchId) {
          this.resetStick();
        }
      }
    };
    canvas.addEventListener('touchend', endTouch, { passive: true });
    canvas.addEventListener('touchcancel', endTouch, { passive: true });
  }

  private resetStick(): void {
    this.touchId = null;
    this.stick.active = false;
    this.stick.dx = 0;
    this.stick.dy = 0;
  }

  isDown(code: string): boolean {
    if (this.uiBlocksInput) return false;
    return this.keys.has(code);
  }

  wasPressed(code: string, ignoreUiBlock = false): boolean {
    if (this.uiBlocksInput && !ignoreUiBlock) return false;
    return this.justPressed.has(code);
  }

  getMoveVector(): { x: number; y: number } {
    if (this.uiBlocksInput) return { x: 0, y: 0 };
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;

    if (this.stick.active && (Math.abs(this.stick.dx) > 0.05 || Math.abs(this.stick.dy) > 0.05)) {
      x = this.stick.dx;
      y = this.stick.dy;
    }

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  endFrame(): void {
    this.justPressed.clear();
    this.mouseJustClickedLeft = false;
    this.mouseJustClickedRight = false;
  }
}
