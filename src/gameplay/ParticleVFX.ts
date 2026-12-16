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

    // Render active projectiles (cannonballs, crossbow bolts, eclipse waves)
    for (const pr of this.projectiles) {
      ctx.save();
      ctx.translate(Math.round(pr.x), Math.round(pr.y - 26));
      ctx.rotate(pr.rotation);
      const asset = assets.get(pr.spriteKey);
      if (asset) {
        const w = asset.width * pr.scale;
        const h = asset.height * pr.scale;
        ctx.drawImage(asset.image, -w / 2, -h / 2, w, h);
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
}
