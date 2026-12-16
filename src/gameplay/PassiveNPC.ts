import { NPCS, NpcDef, NpcId } from '../data/npcs';
import { AssetManager } from '../engine/AssetManager';
import { ParticleVFXSystem } from './ParticleVFX';

export class PassiveNpcEntity {
  readonly def: NpcDef;
  x: number;
  y: number;
  facingLeft: boolean;
  private barkText = '';
  private barkTimer = 0;
  private barkCooldown = 2 + Math.random() * 4;
  private anvilSparkTimer = 1.4;
  private elfSparkTimer = 0.2;

  constructor(def: NpcDef) {
    this.def = def;
    this.x = def.x;
    this.y = def.y;
    this.facingLeft = !!def.facingLeft;
  }

  get id(): NpcId {
    return this.def.id;
  }

  update(
    dt: number,
    time: number,
    playerX: number,
    playerY: number,
    puckFollowing: boolean,
    vfx: ParticleVFXSystem
  ): void {
    const dist = Math.hypot(playerX - this.x, playerY - this.y);

    // Puck gently follows Guts around the Safe Zone when follow mode is active!
    if (this.def.id === 'puck') {
      const targetX = puckFollowing ? playerX + Math.cos(time * 1.4) * 58 : this.def.x;
      const targetY = puckFollowing ? playerY - 22 + Math.sin(time * 1.8) * 28 : this.def.y;
      const followRate = 1 - Math.exp(-3.4 * dt);
      const dx = targetX - this.x;
      this.x += dx * followRate;
      this.y += (targetY - this.y) * followRate;
      if (Math.abs(dx) > 1.5) this.facingLeft = dx < 0;

      this.elfSparkTimer -= dt;
      if (this.elfSparkTimer <= 0) {
        this.elfSparkTimer = 0.24;
        vfx.spawnElfDust(this.x, this.y, 1);
      }
    } else if (dist < 220) {
      // Stationary NPCs turn naturally to face Guts when he walks near
      this.facingLeft = playerX < this.x;
    }

    // Godo occasionally generates hot anvil sparks next to his forge anvil
    if (this.def.id === 'godo') {
      this.anvilSparkTimer -= dt;
      if (this.anvilSparkTimer <= 0) {
        this.anvilSparkTimer = 2.6 + Math.random() * 2.2;
        vfx.spawnSparkBurst(this.x - 42, this.y - 88, 6, '#ff9d3b');
      }
    }

    // Ambient speech bubbles when player approaches
    if (this.barkTimer > 0) {
      this.barkTimer = Math.max(0, this.barkTimer - dt);
    } else {
      this.barkCooldown -= dt;
      if (this.barkCooldown <= 0 && dist < 210 && dist > 60) {
        const lines = this.def.ambientLines;
        this.barkText = lines[Math.floor(Math.random() * lines.length)];
        this.barkTimer = 3.8;
        this.barkCooldown = 9 + Math.random() * 7;
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    assets: AssetManager,
    time: number,
    isHighlighted: boolean
  ): void {
    const isPuck = this.def.id === 'puck';
    const hoverY = isPuck ? -28 + Math.sin(time * 4.4) * 8 : 0;
    const breatheY = isPuck ? 1 : 1 + Math.sin(time * 2.6 + this.x * 0.01) * 0.016;

    // Ground contact shadow
    assets.drawBottomCenter(ctx, isPuck ? 'sombra_pequena' : 'sombra_media', this.x, this.y + 5, {
      scale: isPuck ? 0.55 : 0.72,
      alpha: isPuck ? 0.38 : 0.58,
    });

    // Subtle golden selection ring on the ground when player is in interaction range
    if (isHighlighted) {
      ctx.save();
      ctx.translate(this.x, this.y + 2);
      ctx.scale(1, 0.5);
      ctx.strokeStyle = isPuck ? 'rgba(124, 232, 255, 0.85)' : 'rgba(214, 173, 96, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 34 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const spriteInfo = assets.get(this.def.spriteKey);
    const drawnH = (spriteInfo?.height ?? 160) * this.def.scale;

    assets.drawBottomCenter(ctx, this.def.spriteKey, this.x, this.y + hoverY, {
      scaleX: this.def.scale,
      scaleY: this.def.scale * breatheY,
      flipX: this.facingLeft,
    });

    // Subtle Berserk dark-fantasy nameplate & speech ribbon above NPC head
    const headY = this.y + hoverY - drawnH - 12;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '400 13px Marcellus, Georgia, serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(6, 5, 8, 0.94)';
    const isCasca = this.def.id === 'casca';
    const labelColor = isPuck
      ? '#94e4f2'
      : isCasca
        ? isHighlighted
          ? '#ffe5f4'
          : '#e6c9dc'
        : isHighlighted
          ? '#f5dfb2'
          : '#dcd1be';
    ctx.strokeText(this.def.name.toUpperCase(), this.x, headY);
    ctx.fillStyle = labelColor;
    ctx.fillText(this.def.name.toUpperCase(), this.x, headY);

    // Ambient speech ribbon
    if (this.barkTimer > 0 && !isHighlighted) {
      ctx.font = 'italic 12px Inter, "Segoe UI", Arial, sans-serif';
      const padX = 12;
      const tw = ctx.measureText(this.barkText).width + padX * 2;
      const bx = this.x - tw / 2;
      const by = headY - 35;
      ctx.globalAlpha = Math.min(1, this.barkTimer * 1.4);
      ctx.fillStyle = 'rgba(14, 13, 18, 0.92)';
      ctx.strokeStyle = '#6d5c49';
      ctx.lineWidth = 1;
      ctx.fillRect(bx, by, tw, 23);
      ctx.strokeRect(bx, by, tw, 23);
      // Thin crimson accent bar on left edge of speech ribbon
      ctx.fillStyle = isPuck ? '#7fd4e6' : isCasca ? '#b694dc' : '#b5202a';
      ctx.fillRect(bx, by, 2.5, 23);
      ctx.fillStyle = '#efe5d4';
      ctx.fillText(this.barkText, this.x, by + 15.5);
    }
    ctx.restore();
  }
}

export function createPassiveNpcs(): PassiveNpcEntity[] {
  return NPCS.map((def) => new PassiveNpcEntity(def));
}
