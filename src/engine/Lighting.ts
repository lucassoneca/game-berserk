import { Camera } from './Camera';

export interface PointLight {
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity: number;
  flickerSpeed?: number;
  flickerAmp?: number;
  phase?: number;
}

/**
 * Clean, lightweight lighting pass for the Safe Zone:
 * - No drifting fog/mist overlays
 * - No heavy dark edge vignette creating artificial depth
 * - Only very subtle localized hearth warmth + Berserker Rage edge feedback
 */
export class LightingSystem {
  private time = 0;

  constructor(_worldW: number, _worldH: number) {}

  update(dt: number, _worldW: number): void {
    this.time += dt;
  }

  renderWorldGlow(ctx: CanvasRenderingContext2D, lights: PointLight[]): void {
    if (lights.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const flicker =
        light.flickerAmp && light.flickerSpeed
          ? 1 + Math.sin(this.time * light.flickerSpeed + (light.phase ?? 0)) * light.flickerAmp
          : 1;
      const r = light.radius * flicker;
      const alpha = Math.min(0.28, light.intensity * flicker);
      const grad = ctx.createRadialGradient(light.x, light.y, 4, light.x, light.y, r);
      grad.addColorStop(0, light.color.replace('{A}', alpha.toFixed(3)));
      grad.addColorStop(0.45, light.color.replace('{A}', (alpha * 0.28).toFixed(3)));
      grad.addColorStop(1, light.color.replace('{A}', '0'));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderScreenAtmosphere(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    rageRatio: number
  ): void {
    if (rageRatio <= 0.01) return;

    const w = camera.viewportW;
    const h = camera.viewportH;
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.hypot(cx, cy) * 1.05;

    ctx.save();
    // Crimson Berserker Rage pulse on screen edges only when Rage is active
    const pulse = 0.2 + Math.sin(this.time * 10) * 0.06;
    const rVig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, outerR);
    rVig.addColorStop(0, 'rgba(140, 0, 0, 0)');
    rVig.addColorStop(0.7, `rgba(130, 12, 16, ${(pulse * rageRatio * 0.42).toFixed(3)})`);
    rVig.addColorStop(1, `rgba(170, 10, 18, ${(pulse * rageRatio * 0.85).toFixed(3)})`);
    ctx.fillStyle = rVig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
