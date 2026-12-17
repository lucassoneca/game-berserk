import { Camera } from './Camera';
import { VISUAL_CONFIG } from './visualConfig';

export interface PointLight {
  x: number;
  y: number;
  radius: number;
  /** CSS rgba template with `{A}` placeholder for subtle additive glow */
  color: string;
  intensity: number;
  flickerSpeed?: number;
  flickerAmp?: number;
  phase?: number;
  /** Radius (world px) of the warm light pool punched out of the cold darkness lightmap */
  punchRadius?: number;
  /** Strength (0..1.4) of the lightmap cutout; defaults to 0.95 */
  punchStrength?: number;
  /** RGB for the warm/colored light punched into the lightmap (defaults to warm #ffb35c) */
  punchRgb?: [number, number, number];
  /** RGB for the inner luminous core of the lightmap punch (defaults to #ffe3b3) */
  coreRgb?: [number, number, number];
}

/**
 * Lighting & Post-Processing engine for "Sea of Stars Sombrio" (Berserk: Vale de Godo).
 *
 * Etapa 1: Color grading (desaturation + cold multiply + soft-light S-curve), vignette, cached film grain,
 *          and dynamic Rage / low-Sanity visual feedback.
 * Etapa 2: Half-resolution offscreen cold darkness lightmap punched open by flickering warm lights
 *          (forge furnace, lanterns, glowing cottage windows, cave hearth, Puck, Berserker aura) +
 *          restrained additive bloom cores. Zero per-frame allocations!
 */
export class LightingSystem {
  private time = 0;

  // Pre-rendered offscreen film grain tile (created once — zero per-frame allocations)
  private grainCanvas: HTMLCanvasElement;
  private grainPattern: CanvasPattern | null = null;

  // Reusable half-resolution offscreen lightmap (resized only when viewport changes)
  private lightmapCanvas: HTMLCanvasElement;
  private lightmapCtx: CanvasRenderingContext2D | null;

  constructor(_worldW: number, _worldH: number) {
    this.grainCanvas = this.buildGrainTile(VISUAL_CONFIG.filmGrain.tileSize);
    this.lightmapCanvas = document.createElement('canvas');
    this.lightmapCanvas.width = 640;
    this.lightmapCanvas.height = 360;
    this.lightmapCtx = this.lightmapCanvas.getContext('2d');
  }

  private buildGrainTile(size: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const img = ctx.createImageData(size, size);
    const data = img.data;
    let seed = 0x51a7b3d9;
    const nextRand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < data.length; i += 4) {
      const n = (nextRand() + nextRand() - 1) * 115;
      const v = Math.max(0, Math.min(255, Math.round(128 + n)));
      data[i] = Math.max(0, v - 3);
      data[i + 1] = v;
      data[i + 2] = Math.min(255, v + 5);
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /**
   * Smooth multi-harmonic fire flicker (organic flame breathing, never robotic strobe).
   */
  private sampleFlicker(light: PointLight): number {
    if (!VISUAL_CONFIG.lighting.flickerEnabled || !light.flickerAmp || !light.flickerSpeed) {
      return 1;
    }
    const t = this.time * light.flickerSpeed;
    const p = light.phase ?? 0;
    const wave =
      Math.sin(t + p) * 0.55 +
      Math.sin(t * 1.73 + p * 1.9 + 1.1) * 0.3 +
      Math.sin(t * 2.91 + p * 0.7 + 2.4) * 0.15;
    return 1 + wave * light.flickerAmp;
  }

  update(dt: number, _worldW: number): void {
    this.time += dt;
  }

  /**
   * Etapa 2 — Half-resolution cold overcast dusk lightmap punched open by warm dynamic point lights.
   * Drawn in screen space using `multiply` so unlit valley areas sit in cool slate shadow (#263140)
   * while hearths, lanterns, and lit cottage windows carve warm golden sanctuaries around them!
   */
  renderLightmap(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    lights: PointLight[],
    hostileRatio = 0
  ): void {
    const cfg = VISUAL_CONFIG.lighting;
    if (!cfg.enabled || !this.lightmapCtx) return;

    const vw = camera.viewportW;
    const vh = camera.viewportH;
    const resScale = Math.max(0.25, Math.min(1, cfg.lightmapResolutionScale));
    const lw = Math.max(1, Math.round(vw * resScale));
    const lh = Math.max(1, Math.round(vh * resScale));

    if (this.lightmapCanvas.width !== lw || this.lightmapCanvas.height !== lh) {
      this.lightmapCanvas.width = lw;
      this.lightmapCanvas.height = lh;
    }

    const lctx = this.lightmapCtx;
    const clampedHostile = Math.max(0, Math.min(1, hostileRatio));
    const darkAlpha = Math.max(
      0,
      Math.min(0.84, cfg.ambientDarknessAlpha + clampedHostile * cfg.outOfSafeZoneExtraDarkness)
    );
    const [cr, cg, cb] = cfg.ambientColdRgb;
    // Ambient multiply base: blending toward white (255) controls darkness cleanly without crushing blacks
    const ar = Math.round(255 * (1 - darkAlpha) + cr * darkAlpha);
    const ag = Math.round(255 * (1 - darkAlpha) + cg * darkAlpha);
    const ab = Math.round(255 * (1 - darkAlpha) + cb * darkAlpha);

    // 1. Fill offscreen lightmap with cold overcast dusk shadow
    lctx.save();
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.globalAlpha = 1;
    lctx.fillStyle = `rgb(${ar}, ${ag}, ${ab})`;
    lctx.fillRect(0, 0, lw, lh);

    // 2. Transform into world space at half-res and punch warm radial pools using 'lighter'
    lctx.scale(resScale, resScale);
    camera.applyTransform(lctx);
    lctx.globalCompositeOperation = 'lighter';

    const punchMult = cfg.lightPunchStrength;
    for (const light of lights) {
      const flicker = this.sampleFlicker(light);
      const r = (light.punchRadius ?? light.radius * 1.65) * (0.94 + flicker * 0.06);
      if (r <= 2) continue;

      const strength = Math.min(1.2, (light.punchStrength ?? 0.92) * punchMult * flicker);
      if (strength <= 0.01) continue;

      const [coreR, coreG, coreB] = light.coreRgb ?? [255, 227, 179]; // #ffe3b3 warm core
      const [midR, midG, midB] = light.punchRgb ?? [255, 179, 92]; // #ffb35c warm amber falloff

      const grad = lctx.createRadialGradient(light.x, light.y, 4, light.x, light.y, r);
      grad.addColorStop(0, `rgba(${coreR}, ${coreG}, ${coreB}, ${Math.min(1, strength).toFixed(3)})`);
      grad.addColorStop(
        0.38,
        `rgba(${midR}, ${midG}, ${midB}, ${Math.min(1, strength * 0.56).toFixed(3)})`
      );
      grad.addColorStop(
        0.74,
        `rgba(${midR}, ${midG}, ${midB}, ${Math.min(1, strength * 0.16).toFixed(3)})`
      );
      grad.addColorStop(1, `rgba(${midR}, ${midG}, ${midB}, 0)`);

      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.restore();

    // 3. Multiply the smooth lightmap across the rendered world scene
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.lightmapCanvas, 0, 0, lw, lh, 0, 0, vw, vh);
    ctx.restore();
  }

  /**
   * Restrained additive luminous cores & warm halos drawn AFTER the lightmap pass
   * so furnace fire, candlelit windows, and lanterns genuinely gleam without washing out sprites.
   */
  renderWorldGlow(ctx: CanvasRenderingContext2D, lights: PointLight[]): void {
    const boost = VISUAL_CONFIG.lighting.warmGlowBoost;
    if (lights.length === 0 || boost <= 0.01) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const flicker = this.sampleFlicker(light);
      const r = light.radius * flicker;
      const alpha = Math.min(0.42, light.intensity * boost * flicker);
      if (alpha <= 0.005) continue;

      const grad = ctx.createRadialGradient(light.x, light.y, 2, light.x, light.y, r);
      grad.addColorStop(0, light.color.replace('{A}', alpha.toFixed(3)));
      grad.addColorStop(0.35, light.color.replace('{A}', (alpha * 0.36).toFixed(3)));
      grad.addColorStop(0.7, light.color.replace('{A}', (alpha * 0.1).toFixed(3)));
      grad.addColorStop(1, light.color.replace('{A}', '0'));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Screen-space post-processing pass (runs after world + lightmap + warm glows, before HUD).
   */
  renderScreenAtmosphere(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    rageRatio: number,
    sanityRatio = 1,
    hostileRatio = 0
  ): void {
    const w = camera.viewportW;
    const h = camera.viewportH;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.06;
    const clampedHostile = Math.max(0, Math.min(1, hostileRatio));
    const clampedSanity = Math.max(0, Math.min(1, sanityRatio));

    // 1. COLOR GRADING — Subtle unifying overcast Berserk tone
    const cg = VISUAL_CONFIG.colorGrading;
    if (cg.enabled) {
      ctx.save();

      if (cg.desaturateAlpha > 0.005) {
        ctx.globalCompositeOperation = 'saturation';
        ctx.globalAlpha = Math.min(0.65, cg.desaturateAlpha + clampedHostile * 0.08);
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
      }

      const coldAlpha = Math.max(
        0,
        Math.min(0.75, cg.coldMultiplyAlpha + clampedHostile * cg.outOfSafeZoneExtraCold)
      );
      if (coldAlpha > 0.005) {
        const [cr, cgCol, cb] = cg.coldTintRgb;
        const mr = Math.round(255 * (1 - coldAlpha) + cr * coldAlpha);
        const mg = Math.round(255 * (1 - coldAlpha) + cgCol * coldAlpha);
        const mb = Math.round(255 * (1 - coldAlpha) + cb * coldAlpha);
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 1;
        ctx.fillStyle = `rgb(${mr}, ${mg}, ${mb})`;
        ctx.fillRect(0, 0, w, h);
      }

      if (cg.contrastOverlayAlpha > 0.005) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = cg.contrastOverlayAlpha;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, VISUAL_CONFIG.palette.mist);
        grad.addColorStop(0.45, '#7e8690');
        grad.addColorStop(1, VISUAL_CONFIG.palette.coldDeep);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
    }

    // 2. VIGNETTE — Cool blue-black edge framing
    const vig = VISUAL_CONFIG.vignette;
    if (vig.enabled) {
      const edgeA = Math.min(0.82, vig.edgeAlpha + clampedHostile * vig.outOfSafeZoneBoost);
      if (edgeA > 0.005) {
        const [vr, vg, vb] = vig.rgb;
        const innerR = Math.min(w, h) * vig.innerRadiusRatio;
        ctx.save();
        const vGrad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
        vGrad.addColorStop(0, `rgba(${vr}, ${vg}, ${vb}, 0)`);
        vGrad.addColorStop(0.62, `rgba(${vr}, ${vg}, ${vb}, ${(edgeA * 0.32).toFixed(3)})`);
        vGrad.addColorStop(1, `rgba(${vr}, ${vg}, ${vb}, ${edgeA.toFixed(3)})`);
        ctx.fillStyle = vGrad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    // 3. BERSERKER RAGE & LOW-SANITY FEEDBACK
    const rageCfg = VISUAL_CONFIG.rageAtmosphere;
    if (rageCfg.enabled && rageRatio > 0.01) {
      ctx.save();
      if (rageCfg.warmShiftAlpha > 0.005) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = Math.min(0.28, rageCfg.warmShiftAlpha * rageRatio);
        ctx.fillStyle = VISUAL_CONFIG.palette.bloodAccent;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      const pulse = 0.78 + Math.sin(this.time * rageCfg.pulseSpeed) * 0.22;
      const peakA = Math.min(0.72, rageCfg.vignetteAlpha * pulse * rageRatio);
      const rVig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, outerR);
      rVig.addColorStop(0, 'rgba(142, 31, 31, 0)');
      rVig.addColorStop(0.68, `rgba(142, 31, 31, ${(peakA * 0.42).toFixed(3)})`);
      rVig.addColorStop(1, `rgba(198, 47, 47, ${peakA.toFixed(3)})`);
      ctx.fillStyle = rVig;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    const sanCfg = VISUAL_CONFIG.lowSanityAtmosphere;
    let lowSanitySeverity = 0;
    if (sanCfg.enabled && clampedSanity < sanCfg.threshold) {
      lowSanitySeverity = (sanCfg.threshold - clampedSanity) / Math.max(0.01, sanCfg.threshold);
      const beatPhase = (this.time * sanCfg.heartbeatHz) % 1;
      const lub = Math.exp(-Math.pow((beatPhase - 0.14) / 0.06, 2));
      const dub = 0.65 * Math.exp(-Math.pow((beatPhase - 0.3) / 0.07, 2));
      const beat = Math.min(1, lub + dub);
      const sanAlpha = lowSanitySeverity * sanCfg.maxPulseAlpha * (0.45 + beat * 0.55);

      if (sanAlpha > 0.008) {
        ctx.save();
        const sVig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, outerR);
        sVig.addColorStop(0, 'rgba(20, 10, 18, 0)');
        sVig.addColorStop(0.72, `rgba(92, 16, 22, ${(sanAlpha * 0.48).toFixed(3)})`);
        sVig.addColorStop(1, `rgba(142, 24, 28, ${sanAlpha.toFixed(3)})`);
        ctx.fillStyle = sVig;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    // 4. FILM GRAIN — Cached offscreen noise tile
    const grainCfg = VISUAL_CONFIG.filmGrain;
    if (grainCfg.enabled) {
      const grainAlpha = Math.min(
        0.16,
        grainCfg.alpha + lowSanitySeverity * grainCfg.lowSanityExtraAlpha
      );
      if (grainAlpha > 0.004) {
        if (!this.grainPattern) {
          this.grainPattern = ctx.createPattern(this.grainCanvas, 'repeat');
        }
        if (this.grainPattern) {
          const tick = Math.floor(this.time * grainCfg.stepHz);
          const ox = (tick * 47) % this.grainCanvas.width;
          const oy = (tick * 83) % this.grainCanvas.height;

          ctx.save();
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = grainAlpha;
          ctx.translate(-ox, -oy);
          ctx.fillStyle = this.grainPattern;
          ctx.fillRect(ox, oy, w + this.grainCanvas.width, h + this.grainCanvas.height);
          ctx.restore();
        }
      }
    }
  }
}
