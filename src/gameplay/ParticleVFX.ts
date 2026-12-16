import { AssetManager } from '../engine/AssetManager';

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  glow?: boolean;
}

export interface SpriteEffect {
  spriteKey: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  flipX: boolean;
  age: number;
  duration: number;
  frames: number;
  additive?: boolean;
}

export interface Projectile {
  kind: 'cannon' | 'bolt';
  spriteKey: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  scale: number;
  damage: number;
  isCrit: boolean;
  radius: number;
  aoeRadius: number;
  life: number;
  age?: number;
  isBlackfire?: boolean;
  hitIds: Set<string>;
}

export interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  duration: number;
  isCrit?: boolean;
}

export class ParticleVFXSystem {
  particles: Particle[] = [];
  effects: SpriteEffect[] = [];
  projectiles: Projectile[] = [];
  texts: FloatingText[] = [];

  private emberAcc = 0;

  spawnEmber(x: number, y: number, color = '#ff8a34'): void {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 32,
      y: y + (Math.random() - 0.5) * 14,
      z: 6 + Math.random() * 14,
      vx: (Math.random() - 0.5) * 20,
      vy: -8 - Math.random() * 12,
      vz: 34 + Math.random() * 44,
      size: 2 + Math.random() * 2.5,
      color,
      alpha: 0.95,
      life: 0,
      maxLife: 1.0 + Math.random() * 0.9,
      gravity: -4,
      glow: true,
    });
  }

  spawnSparkBurst(x: number, y: number, count = 14, color = '#ffb85c'): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 150;
      this.particles.push({
        x,
        y,
        z: 18 + Math.random() * 24,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.55,
        vz: 70 + Math.random() * 120,
        size: 2 + Math.random() * 2.4,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.3,
        gravity: 340,
        glow: true,
      });
    }
  }

  spawnCannonSmoke(x: number, y: number, vx = 0, vy = 0, isBlackfire = false): void {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 8,
      z: 22 + Math.random() * 8,
      vx: vx + (Math.random() - 0.5) * 28,
      vy: vy + (Math.random() - 0.5) * 18,
      vz: 14 + Math.random() * 20,
      size: 5 + Math.random() * 5,
      color: isBlackfire ? '#2c1830' : '#4a4e54',
      alpha: 0.65,
      life: 0,
      maxLife: 0.38 + Math.random() * 0.25,
      gravity: -8,
      glow: false,
    });
  }

  spawnElfDust(x: number, y: number, count = 4): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 14,
        z: 36 + Math.random() * 28,
        vx: (Math.random() - 0.5) * 26,
        vy: (Math.random() - 0.5) * 18,
        vz: 14 + Math.random() * 24,
        size: 2.2 + Math.random() * 2.2,
        color: Math.random() > 0.35 ? '#7ce8ff' : '#d6fbff',
        alpha: 0.95,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.5,
        gravity: -6,
        glow: true,
      });
    }
  }

  spawnSpriteEffect(opts: Omit<SpriteEffect, 'age'>): void {
    this.effects.push({ ...opts, age: 0 });
  }

  spawnFloatingText(
    text: string,
    x: number,
    y: number,
    color = '#f5efe2',
    size = 18,
    isCrit = false
  ): void {
    this.texts.push({
      text,
      x: x + (Math.random() - 0.5) * 24,
      y,
      vy: isCrit ? -62 : -44,
      color,
      size,
      age: 0,
      duration: isCrit ? 1.1 : 0.85,
      isCrit,
    });
  }

  update(dt: number): void {
    // Continuous warm forge hearth embers
    this.emberAcc += dt;
    if (this.emberAcc >= 0.09) {
      this.emberAcc = 0;
      this.spawnEmber(776, 738, Math.random() > 0.3 ? '#ff7c2b' : '#ffd166');
      if (Math.random() < 0.45) {
        this.spawnEmber(980, 755, '#ffa640');
      }
    }

    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.vz -= p.gravity * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);

    for (const e of this.effects) {
      e.age += dt;
    }
    this.effects = this.effects.filter((e) => e.age < e.duration);

    for (const t of this.texts) {
      t.age += dt;
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.25, dt);
    }
    this.texts = this.texts.filter((t) => t.age < t.duration);
  }

  renderWorld(ctx: CanvasRenderingContext2D, assets: AssetManager): void {
    // Render sprite effects (blood slash arcs, explosions, splatters)
    for (const e of this.effects) {
      const progress = Math.min(0.999, e.age / e.duration);
      const frame = Math.floor(progress * e.frames);
      const fade = progress > 0.7 ? 1 - (progress - 0.7) / 0.3 : 1;
      ctx.save();
      if (e.additive) ctx.globalCompositeOperation = 'lighter';
      assets.drawBottomCenter(ctx, e.spriteKey, e.x, e.y, {
        frame,
        scale: e.scale,
        flipX: e.flipX,
        rotation: e.rotation,
        alpha: fade,
      });
      ctx.restore();
    }

    // Render active projectiles (cast-iron hand-cannonballs & crossbow bolts)
    for (const pr of this.projectiles) {
      const age = pr.age ?? 0;
      ctx.save();
      ctx.translate(Math.round(pr.x), Math.round(pr.y - 26));
      ctx.rotate(pr.rotation);

      if (pr.kind === 'cannon') {
        const ballAsset = assets.get('vfx_bala_canhao');
        if (ballAsset) {
          const frames = ballAsset.frames ?? 1;
          const fw = ballAsset.frameWidth ?? ballAsset.width;
          const fh = ballAsset.frameHeight ?? ballAsset.height;
          const fIdx = Math.floor(age * 16) % frames;
          const drawW = fw * pr.scale;
          const drawH = fh * pr.scale;

          if (pr.isBlackfire) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const glow = ctx.createRadialGradient(-4, 0, 2, -4, 0, drawW * 0.45);
            glow.addColorStop(0, 'rgba(205, 52, 255, 0.55)');
            glow.addColorStop(1, 'rgba(130, 14, 180, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(-4, 0, drawW * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          ctx.drawImage(
            ballAsset.image,
            fIdx * fw,
            0,
            fw,
            fh,
            -drawW * 0.68,
            -drawH / 2,
            drawW,
            drawH
          );
        } else {
          // Crisp fallback 2.5D hand-drawn cast-iron cannonball (never a campfire square!)
          this.drawProceduralCannonball(ctx, pr.scale, age, !!pr.isBlackfire);
        }
      } else {
        const asset = assets.get(pr.spriteKey);
        if (asset) {
          const w = asset.width * pr.scale;
          const h = asset.height * pr.scale;
          ctx.drawImage(asset.image, -w / 2, -h / 2, w, h);
        }
      }
      ctx.restore();
    }

    // Render particles
    ctx.save();
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      const a = p.alpha * (1 - t);
      if (a <= 0.01) continue;
      ctx.globalCompositeOperation = p.glow ? 'lighter' : 'source-over';
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.z, p.size * (1 - t * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderFloatingTexts(ctx: CanvasRenderingContext2D, assets: AssetManager): void {
    ctx.save();
    ctx.textAlign = 'center';
    for (const ft of this.texts) {
      const progress = ft.age / ft.duration;
      const alpha = progress > 0.65 ? 1 - (progress - 0.65) / 0.35 : 1;
      const pop = progress < 0.14 ? 0.75 + (progress / 0.14) * 0.4 : 1.0;

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(Math.round(ft.x), Math.round(ft.y));
      ctx.scale(pop, pop);

      if (ft.isCrit) {
        const critSprite = assets.get('hud_critical');
        if (critSprite) {
          ctx.drawImage(critSprite.image, -36, -54, 72, 42);
        }
      }

      ctx.font = ft.isCrit
        ? `400 ${ft.size}px Marcellus, Georgia, serif`
        : `700 ${ft.size}px Inter, "Segoe UI", Arial, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawProceduralCannonball(
    ctx: CanvasRenderingContext2D,
    scale: number,
    age: number,
    isBlackfire: boolean
  ): void {
    const r = 13 * Math.max(0.75, scale * 1.35);
    const flicker = 1 + Math.sin(age * 45) * 0.14;

    // 1) Billowing gunpowder smoke wake behind the ball
    ctx.fillStyle = isBlackfire ? 'rgba(42, 22, 54, 0.72)' : 'rgba(54, 56, 62, 0.68)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.85);
    ctx.quadraticCurveTo(-r * 2.2 * flicker, -r * 0.95, -r * 3.3 * flicker, 0);
    ctx.quadraticCurveTo(-r * 2.2 * flicker, r * 0.95, -r * 0.3, r * 0.85);
    ctx.closePath();
    ctx.fill();

    // 2) Fiery gunpowder flame cone behind the iron sphere
    const flameGrad = ctx.createLinearGradient(0, 0, -r * 2.7 * flicker, 0);
    if (isBlackfire) {
      flameGrad.addColorStop(0, '#ffe3ff');
      flameGrad.addColorStop(0.35, '#d63aff');
      flameGrad.addColorStop(0.75, '#7a129e');
      flameGrad.addColorStop(1, 'rgba(60, 8, 90, 0)');
    } else {
      flameGrad.addColorStop(0, '#fff4b8');
      flameGrad.addColorStop(0.35, '#ff8e24');
      flameGrad.addColorStop(0.75, '#cf3214');
      flameGrad.addColorStop(1, 'rgba(140, 22, 8, 0)');
    }
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, -r * 0.78);
    ctx.lineTo(-r * 1.55 * flicker, -r * 0.45);
    ctx.lineTo(-r * 1.15, -r * 0.22);
    ctx.lineTo(-r * 2.65 * flicker, 0);
    ctx.lineTo(-r * 1.15, r * 0.22);
    ctx.lineTo(-r * 1.55 * flicker, r * 0.45);
    ctx.lineTo(-r * 0.1, r * 0.78);
    ctx.closePath();
    ctx.fill();

    // 3) Heavy pitted cast-iron hand-cannonball sphere with metallic shading & thick ink outline
    const ironGrad = ctx.createRadialGradient(-r * 0.22, -r * 0.3, r * 0.12, 0, 0, r);
    ironGrad.addColorStop(0, '#969da6');
    ironGrad.addColorStop(0.45, '#4b5058');
    ironGrad.addColorStop(0.85, '#202227');
    ironGrad.addColorStop(1, '#111216');
    ctx.fillStyle = ironGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Superheated orange/violet rim on trailing edge
    ctx.strokeStyle = isBlackfire ? '#e46eff' : '#ff7b24';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 1.2, Math.PI * 0.62, Math.PI * 1.38);
    ctx.stroke();

    // Subtle cast-iron surface pits rotating slightly with flight time
    const spin = age * 9;
    ctx.fillStyle = 'rgba(14, 15, 18, 0.55)';
    for (let i = 0; i < 3; i++) {
      const a = spin + i * 2.1;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.38, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp thick Berserk dark ink outline
    ctx.strokeStyle = '#0d0e11';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}
