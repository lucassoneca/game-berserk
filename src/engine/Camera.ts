export class Camera {
  x = 0;
  y = 0;
  zoom = 1.05;
  targetZoom = 1.05;

  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeMagnitude = 0;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;

  viewportW = 1280;
  viewportH = 720;

  constructor(startX: number, startY: number) {
    this.x = startX;
    this.y = startY;
  }

  resize(w: number, h: number): void {
    this.viewportW = w;
    this.viewportH = h;
  }

  shake(magnitude: number, duration = 0.22): void {
    if (magnitude >= this.shakeMagnitude || this.shakeTime <= 0) {
      this.shakeMagnitude = magnitude;
      this.shakeDuration = duration;
      this.shakeTime = duration;
    }
  }

  update(
    dt: number,
    targetX: number,
    targetY: number,
    worldW: number,
    worldH: number,
    desiredZoom = 1.05
  ): void {
    // Path of Exile 2-inspired smooth trailing follow
    const followSmooth = 1 - Math.exp(-6.5 * dt);
    this.x += (targetX - this.x) * followSmooth;
    this.y += (targetY - this.y) * followSmooth;

    this.targetZoom = desiredZoom;
    const zoomSmooth = 1 - Math.exp(-4.0 * dt);
    this.zoom += (this.targetZoom - this.zoom) * zoomSmooth;

    // Soft world clamping so dark fog covers perimeter cleanly without showing empty canvas
    const halfW = this.viewportW / (2 * this.zoom);
    const halfH = this.viewportH / (2 * this.zoom);
    const marginX = Math.min(halfW - 40, worldW * 0.45);
    const marginY = Math.min(halfH - 40, worldH * 0.45);

    this.x = Math.max(marginX, Math.min(worldW - marginX, this.x));
    this.y = Math.max(marginY, Math.min(worldH - marginY, this.y));

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / Math.max(0.001, this.shakeDuration);
      const amp = this.shakeMagnitude * decay * decay;
      this.shakeOffsetX = (Math.random() * 2 - 1) * amp;
      this.shakeOffsetY = (Math.random() * 2 - 1) * amp;
    } else {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      this.shakeMagnitude = 0;
    }
  }

  applyTransform(ctx: CanvasRenderingContext2D): void {
    ctx.translate(
      this.viewportW / 2 + this.shakeOffsetX,
      this.viewportH / 2 + this.shakeOffsetY
    );
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.x), -Math.round(this.y));
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.viewportW / 2) / this.zoom + this.x,
      y: (sy - this.viewportH / 2) / this.zoom + this.y,
    };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: (wx - this.x) * this.zoom + this.viewportW / 2,
      y: (wy - this.y) * this.zoom + this.viewportH / 2,
    };
  }
}
