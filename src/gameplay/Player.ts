import { ITEM_ORDER, ItemId, LORE_ITEMS } from '../data/items';
import { AssetManager } from '../engine/AssetManager';

export type HeroAnimState = 'idle' | 'walk' | 'attack' | 'cannon' | 'rage';

export interface PlayerSaveData {
  gold: number;
  exp: number;
  level: number;
  items: Record<ItemId, number>;
  openedChests: string[];
  puckFollowing: boolean;
}

const SAVE_KEY = 'berserk_25d_forge_save_v1';

export class Player {
  x = 925;
  y = 895;
  readonly radius = 22;

  facingLeft = false;
  aimAngle = 0;

  hp = 140;
  maxHp = 140;
  rage = 65; // Start partially charged so player can test Berserker Rage easily
  maxRage = 100;
  rageActiveTimer = 0;
  readonly rageDuration = 8.0;

  gold = 60; // Starter coins so player can immediately test Godo/Rickert upgrades
  exp = 0;
  level = 1;
  expToNext = 100;

  items: Record<ItemId, number> = {
    dragon_slayer: 1,
    iron_arm: 1,
    behelit: 0,
    elf_dust: 0,
    brand_pendant: 0,
    crossbow_knives: 0,
    whetstone: 0,
    black_cloak: 0,
  };

  openedChests = new Set<string>();
  puckFollowing = true;

  // Animation & Action timers
  animState: HeroAnimState = 'idle';
  animTimer = 0;
  actionLockTimer = 0;
  attackCooldown = 0;
  cannonCooldown = 0;
  crossbowCooldown = 0;

  private regenAcc = 0;
  private moveSpeedBase = 235;
  private isMoving = false;

  constructor() {
    this.loadSave();
  }

  getItemLevel(id: ItemId): number {
    return this.items[id] ?? 0;
  }

  grantItem(id: ItemId): boolean {
    const def = LORE_ITEMS[id];
    const cur = this.items[id] ?? 0;
    if (cur >= def.maxLevel) return false;
    this.items[id] = cur + 1;
    return true;
  }

  getMoveSpeed(): number {
    const elfMult = 1 + this.getItemLevel('elf_dust') * 0.1;
    const rageMult = this.rageActiveTimer > 0 ? 1.42 : 1;
    return this.moveSpeedBase * elfMult * rageMult;
  }

  getSwordDamage(): number {
    const dsLvl = this.getItemLevel('dragon_slayer');
    const brandLvl = this.getItemLevel('brand_pendant');
    const whetLvl = this.getItemLevel('whetstone');
    const base = 36 + (this.level - 1) * 6;
    const dsBonus = 1 + Math.max(0, dsLvl - 1) * 0.35;
    const brandBonus = 1 + brandLvl * 0.2;
    const penBonus = 1 + whetLvl * 0.15;
    const rageBonus = this.rageActiveTimer > 0 ? 2.0 : 1.0;
    return Math.round(base * dsBonus * brandBonus * penBonus * rageBonus);
  }

  getSwordRange(): number {
    const dsLvl = this.getItemLevel('dragon_slayer');
    return 112 * (1 + Math.max(0, dsLvl - 1) * 0.25);
  }

  getCritChance(): number {
    const base = 0.14;
    const behelit = this.getItemLevel('behelit') * 0.15;
    const rage = this.rageActiveTimer > 0 ? 0.2 : 0;
    return Math.min(0.85, base + behelit + rage);
  }

  getCannonCooldownMax(): number {
    const armLvl = this.getItemLevel('iron_arm');
    return Math.max(2.6, 6.0 - Math.max(0, armLvl - 1) * 1.4);
  }

  getCannonDamage(): number {
    const armLvl = this.getItemLevel('iron_arm');
    const brandLvl = this.getItemLevel('brand_pendant');
    const base = 95 + (armLvl - 1) * 55;
    return Math.round(base * (1 + brandLvl * 0.2) * (this.rageActiveTimer > 0 ? 1.5 : 1));
  }

  getEvasionChance(): number {
    return Math.min(0.55, this.getItemLevel('black_cloak') * 0.12);
  }

  addExp(amount: number): boolean {
    const brandMult = 1 + this.getItemLevel('brand_pendant') * 0.4;
    this.exp += Math.round(amount * brandMult);
    let leveled = false;
    while (this.exp >= this.expToNext) {
      this.exp -= this.expToNext;
      this.level++;
      this.expToNext = Math.round(this.expToNext * 1.35);
      this.maxHp += 15;
      this.hp = this.maxHp;
      leveled = true;
    }
    return leveled;
  }

  addRage(amount: number): void {
    if (this.rageActiveTimer > 0) return;
    this.rage = Math.min(this.maxRage, this.rage + amount);
  }

  activateRage(): boolean {
    if (this.rageActiveTimer > 0 || this.rage < 30) return false;
    this.rageActiveTimer = this.rageDuration;
    this.rage = 0;
    return true;
  }

  startAttack(angle: number): boolean {
    if (this.attackCooldown > 0) return false;
    this.aimAngle = angle;
    this.facingLeft = Math.cos(angle) < -0.05;
    this.animState = 'attack';
    this.animTimer = 0;
    const speedFactor = this.rageActiveTimer > 0 ? 0.62 : 1.0;
    this.actionLockTimer = 0.34 * speedFactor;
    this.attackCooldown = 0.44 * speedFactor;
    return true;
  }

  startCannon(angle: number): boolean {
    if (this.cannonCooldown > 0) return false;
    this.aimAngle = angle;
    this.facingLeft = Math.cos(angle) < -0.05;
    this.animState = 'cannon';
    this.animTimer = 0;
    this.actionLockTimer = 0.36;
    this.cannonCooldown = this.getCannonCooldownMax();
    return true;
  }

  update(
    dt: number,
    moveX: number,
    moveY: number,
    resolvePos: (x: number, y: number, r: number) => { x: number; y: number },
    onElfRegen?: (amount: number) => void
  ): void {
    this.animTimer += dt;
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.cannonCooldown > 0) this.cannonCooldown = Math.max(0, this.cannonCooldown - dt);
    if (this.crossbowCooldown > 0) this.crossbowCooldown = Math.max(0, this.crossbowCooldown - dt);
    if (this.actionLockTimer > 0) this.actionLockTimer = Math.max(0, this.actionLockTimer - dt);

    if (this.rageActiveTimer > 0) {
      this.rageActiveTimer = Math.max(0, this.rageActiveTimer - dt);
    } else {
      // Gentle passive rage charge in Safe Zone so player can showcase Berserker Rage anytime
      this.rage = Math.min(this.maxRage, this.rage + dt * 3.5);
    }

    // Passive Elf Dust regeneration
    const elfLvl = this.getItemLevel('elf_dust');
    if (elfLvl > 0 && this.hp < this.maxHp) {
      this.regenAcc += dt;
      if (this.regenAcc >= 1.0) {
        this.regenAcc = 0;
        const heal = elfLvl * 2;
        this.hp = Math.min(this.maxHp, this.hp + heal);
        onElfRegen?.(heal);
      }
    }

    // Movement (isometric 2.5D vertical movement slightly compressed ~0.78 for natural perspective)
    this.isMoving = Math.hypot(moveX, moveY) > 0.05;
    if (this.isMoving) {
      const slowDuringAction = this.actionLockTimer > 0 ? 0.45 : 1.0;
      const spd = this.getMoveSpeed() * slowDuringAction;
      const resolved = resolvePos(this.x + moveX * spd * dt, this.y + moveY * spd * 0.78 * dt, this.radius);
      this.x = resolved.x;
      this.y = resolved.y;

      if (this.actionLockTimer <= 0 && Math.abs(moveX) > 0.08) {
        this.facingLeft = moveX < 0;
      }
    }

    // State transitions
    if (this.actionLockTimer <= 0) {
      if (this.rageActiveTimer > 0 && !this.isMoving) {
        this.animState = 'rage';
      } else if (this.isMoving) {
        this.animState = 'walk';
      } else {
        this.animState = 'idle';
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, assets: AssetManager, time: number): void {
    // Contact shadow
    assets.drawBottomCenter(ctx, 'sombra_media', this.x, this.y + 6, {
      scale: 0.78,
      alpha: 0.62,
    });

    // Berserker Rage ground crimson aura ring
    if (this.rageActiveTimer > 0) {
      const pulse = 0.72 + Math.sin(time * 12) * 0.08;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      assets.drawBottomCenter(ctx, 'vfx_aura_espinhos', this.x, this.y + 18, {
        scale: 0.56 * pulse,
        alpha: 0.7,
      });
      ctx.restore();
    }

    let key = 'hero_idle';
    let frame = 0;

    if (this.animState === 'attack') {
      key = 'hero_attack';
      const dur = this.rageActiveTimer > 0 ? 0.21 : 0.34;
      frame = Math.min(4, Math.floor((this.animTimer / dur) * 5));
    } else if (this.animState === 'cannon') {
      key = 'hero_cannon';
      frame = Math.min(2, Math.floor((this.animTimer / 0.36) * 3));
    } else if (this.rageActiveTimer > 0 && this.animState === 'rage') {
      key = 'hero_rage';
      frame = Math.floor(time * 7) % 4;
    } else if (this.animState === 'walk') {
      key = 'hero_walk';
      const fast = this.rageActiveTimer > 0 || this.getItemLevel('elf_dust') >= 2;
      if (fast) {
        // Sprint leaning frames 3..5
        frame = 3 + (Math.floor(time * 11) % 3);
      } else {
        // Clean upright march frames 0..2
        frame = Math.floor(time * 8.5) % 3;
      }
    } else {
      key = 'hero_idle';
      if (this.hp < this.maxHp * 0.35) {
        frame = 3; // Bloodied wounded idle frame
      } else {
        const seq = [0, 1, 2, 1];
        frame = seq[Math.floor(time * 4.2) % seq.length];
      }
    }

    // Subtle breathing / stride bobbing
    const bob = this.animState === 'walk' ? Math.abs(Math.sin(time * 11)) * -3 : 0;

    assets.drawBottomCenter(ctx, key, this.x, this.y + bob, {
      frame,
      scale: 0.72,
      flipX: this.facingLeft,
      tint: this.rageActiveTimer > 0 ? '#cc1822' : undefined,
      whiteFlash: this.rageActiveTimer > 0 ? 0.18 + Math.sin(time * 16) * 0.08 : 0,
    });
  }

  save(): void {
    try {
      const payload: PlayerSaveData = {
        gold: this.gold,
        exp: this.exp,
        level: this.level,
        items: { ...this.items },
        openedChests: Array.from(this.openedChests),
        puckFollowing: this.puckFollowing,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }

  loadSave(): void {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
      if (typeof parsed.gold === 'number') this.gold = parsed.gold;
      if (typeof parsed.exp === 'number') this.exp = parsed.exp;
      if (typeof parsed.level === 'number') {
        this.level = Math.max(1, parsed.level);
        this.maxHp = 140 + (this.level - 1) * 15;
        this.hp = this.maxHp;
      }
      if (parsed.items) {
        for (const id of ITEM_ORDER) {
          if (typeof parsed.items[id] === 'number') {
            this.items[id] = Math.min(LORE_ITEMS[id].maxLevel, Math.max(0, parsed.items[id]));
          }
        }
      }
      if (Array.isArray(parsed.openedChests)) {
        this.openedChests = new Set(parsed.openedChests);
      }
      if (typeof parsed.puckFollowing === 'boolean') {
        this.puckFollowing = parsed.puckFollowing;
      }
    } catch {
      // ignore corrupted save
    }
  }
}
