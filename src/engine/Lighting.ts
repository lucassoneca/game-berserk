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

interface MistWisp {
  x: number;
  y: number;
  radius: number;
  vx: number;
  alpha: number;
}

export class LightingSystem {
  private wisps: MistWisp[] = [];
  private time = 0;

  constructor(worldW: number, worldH: number) {
    // Drifting perimeter mountain valley mist
    for (let i = 0; i < 24; i++) {
      this.wisps.push({
        x: Math.random() * worldW,
        y: Math.random() * worldH,
        radius: 170 + Math.random() * 220,
        vx: 6 + Math.random() * 14,
        alpha: 0.06 + Math.random() * 0.08,
      });
    }
  }

  update(dt: number, worldW: number): void {
    this.time += dt;
    for (const w of this.wisps) {
      w.x += w.vx * dt;
      if (w.x - w.radius > worldW) {
        w.x = -w.radius;
      }
    }
  }

  /**
   * Draw world-space additive warm glow lights (forge hearth, bone braziers, Erica's lantern, Puck, cannon blasts)
   * and drifting valley mist.
   */
  renderWorldGlow(ctx: CanvasRenderingContext2D, lights: PointLight[]): void {
    ctx.save();
    // Subtle drifting valley mist
    for (const w of this.wisps) {
      const grad = ctx.createRadialGradient(w.x, w.y, 10, w.x, w.y, w.radius);
      grad.addColorStop(0, `rgba(115, 132, 148, ${w.alpha})`);
      grad.addColorStop(1, 'rgba(115, 132, 148, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Additive volumetric point lights
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const flicker =
        light.flickerAmp && light.flickerSpeed
          ? 1 + Math.sin(this.time * light.flickerSpeed + (light.phase ?? 0)) * light.flickerAmp
          : 1;
      const r = light.radius * flicker;
      const alpha = Math.min(0.85, light.intensity * flicker);
      const grad = ctx.createRadialGradient(light.x, light.y, 4, light.x, light.y, r);
      grad.addColorStop(0, light.color.replace('{A}', alpha.toFixed(3)));
      grad.addColorStop(0.45, light.color.replace('{A}', (alpha * 0.42).toFixed(3)));
      grad.addColorStop(1, light.color.replace('{A}', '0'));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draw screen-space grimdark vignette & Berserker Rage crimson edge tint (Path of Exile 2 feel).
   */
  renderScreenAtmosphere(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    rageRatio: number
  ): void {
    const w = camera.viewportW;
    const h = camera.viewportH;
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.hypot(cx, cy) * 1.05;

    ctx.save();
    // Subtle dark atmospheric color grade + heavy grimdark perimeter vignette
    const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.65, 'rgba(8, 10, 14, 0.28)');
    vig.addColorStop(1, 'rgba(4, 5, 8, 0.82)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Crimson Berserker Rage pulse on edges
    if (rageRatio > 0.01) {
      const pulse = 0.22 + Math.sin(this.time * 10) * 0.07;
      const rVig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.22, cx, cy, outerR);
      rVig.addColorStop(0, 'rgba(140, 0, 0, 0)');
      rVig.addColorStop(0.7, `rgba(130, 12, 16, ${(pulse * rageRatio * 0.45).toFixed(3)})`);
      rVig.addColorStop(1, `rgba(170, 10, 18, ${(pulse * rageRatio).toFixed(3)})`);
      ctx.fillStyle = rVig;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
}
