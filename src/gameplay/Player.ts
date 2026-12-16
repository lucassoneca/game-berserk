import { ITEM_ORDER, ItemId, LORE_ITEMS } from '../data/items';
import { MEMORY_FRAGMENTS, MEMORY_MAP, MemoryId } from '../data/memories';
import { AssetManager } from '../engine/AssetManager';

export type HeroAnimState = 'idle' | 'walk' | 'attack' | 'cannon' | 'rage' | 'roll';

export interface RollAfterimage {
  x: number;
  y: number;
  hop: number;
  flipX: boolean;
  alpha: number;
  frame: number;
}

export interface PlayerSaveData {
  gold: number;
  exp: number;
  level: number;
  sanity?: number;
  cascaBlessing?: boolean;
  unlockedMemories?: MemoryId[];
  defeatedBosses?: string[];
  items: Record<ItemId, number>;
  openedChests: string[];
  puckFollowing: boolean;
}

const SAVE_KEY = 'berserk_25d_forge_save_v1';

export class Player {
  x = 1220;
  y = 1140;
  readonly radius = 22;

  facingLeft = false;
  aimAngle = 0;

  hp = 140;
  maxHp = 140;
  sanity = 75;
  maxSanity = 100;
  cascaBlessing = false;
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
  unlockedMemories = new Set<MemoryId>();
  defeatedBosses = new Set<string>();
  puckFollowing = true;

  // Animation & Action timers
  animState: HeroAnimState = 'idle';
  animTimer = 0;
  actionLockTimer = 0;
  attackCooldown = 0;
  attackDuration = 0.34;
  comboStep: 1 | 2 = 1;
  comboWindowTimer = 0;
  private attackLungeVx = 0;
  private attackLungeVy = 0;
  private runCycleTime = 0;
  cannonCooldown = 0;
  crossbowCooldown = 0;

  // Dodge Roll (Spacebar)
  rollTimer = 0;
  readonly rollDuration = 0.36;
  rollCooldown = 0;
  rollDirX = 1;
  rollDirY = 0;
  rollAfterimages: RollAfterimage[] = [];
  private afterimageAcc = 0;

  private regenAcc = 0;
  private beastDrainAcc = 0;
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
    const mentalClarity = this.getSanityRatio() >= 0.8 ? 0.05 : 0;
    const cascaBonus = this.cascaBlessing ? 0.1 : 0;
    return Math.min(0.88, base + behelit + rage + mentalClarity + cascaBonus);
  }

  getSanityRatio(): number {
    return this.maxSanity > 0 ? this.sanity / this.maxSanity : 1;
  }

  getMentalResistance(): number {
    let resist = 0;
    for (const id of this.unlockedMemories) {
      resist += MEMORY_MAP[id]?.mentalResistBonus ?? 0;
    }
    return Math.min(0.75, resist);
  }

  getEffectiveRageDuration(): number {
    let bonus = this.cascaBlessing ? 2.5 : 0;
    for (const id of this.unlockedMemories) {
      bonus += MEMORY_MAP[id]?.safeRageBonusSec ?? 0;
    }
    return this.rageDuration + bonus;
  }

  isBeastUnleashed(): boolean {
    return this.rageActiveTimer > 0 && this.getSanityRatio() < 0.25;
  }

  recalculateDerivedCaps(): void {
    let memSanity = 0;
    let memHp = 0;
    for (const id of this.unlockedMemories) {
      const def = MEMORY_MAP[id];
      if (!def) continue;
      memSanity += def.maxSanityBonus;
      memHp += def.maxHpBonus;
    }
    this.maxSanity = 100 + memSanity;
    this.maxHp = 140 + (this.level - 1) * 15 + memHp;
    this.sanity = Math.min(this.sanity, this.maxSanity);
    this.hp = Math.min(this.hp, this.maxHp);
  }

  unlockMemory(id: MemoryId): boolean {
    if (this.unlockedMemories.has(id)) return false;
    const def = MEMORY_MAP[id];
    if (!def) return false;
    this.unlockedMemories.add(id);
    this.recalculateDerivedCaps();
    if (def.maxHpBonus > 0) {
      this.hp = Math.min(this.maxHp, this.hp + def.maxHpBonus);
    }
    this.sanity = this.maxSanity;
    return true;
  }

  getReadyMemoryCount(totalChests: number): number {
    let ready = 0;
    for (const m of MEMORY_FRAGMENTS) {
      if (this.unlockedMemories.has(m.id)) continue;
      if (
        m.isEligible({
          level: this.level,
          openedChests: this.openedChests,
          cascaBlessing: this.cascaBlessing,
          defeatedBosses: this.defeatedBosses,
          totalChests,
        })
      ) {
        ready++;
      }
    }
    return ready;
  }

  restoreSanityWithCasca(grantBlessing = false): void {
    this.sanity = this.maxSanity;
    this.beastDrainAcc = 0;
    if (grantBlessing) {
      this.cascaBlessing = true;
    }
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
      this.recalculateDerivedCaps();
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
    this.rageActiveTimer = this.getEffectiveRageDuration();
    this.rage = 0;
    this.beastDrainAcc = 0;
    return true;
  }

  getRollCooldownMax(): number {
    const cloakBonus = this.getItemLevel('black_cloak') * 0.1;
    return Math.max(0.45, 0.82 - cloakBonus);
  }

  isRolling(): boolean {
    return this.rollTimer > 0;
  }

  isInvulnerable(): boolean {
    return this.rollTimer > 0.06;
  }

  startRoll(dirX: number, dirY: number): boolean {
    if (this.rollTimer > 0 || this.rollCooldown > 0) return false;
    let dx = dirX;
    let dy = dirY;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) {
      dx = this.facingLeft ? -1 : 1;
      dy = 0;
    } else {
      dx /= len;
      dy /= len;
    }
    this.rollDirX = dx;
    this.rollDirY = dy;
    if (Math.abs(dx) > 0.05) {
      this.facingLeft = dx < 0;
    }
    this.rollTimer = this.rollDuration;
    this.rollCooldown = this.getRollCooldownMax();
    this.animState = 'roll';
    this.animTimer = 0;
    this.actionLockTimer = this.rollDuration;
    this.afterimageAcc = 0;
    return true;
  }

  private getRollFrame(progress: number): number {
    // 100% grounded roll pacing (zero vertical jump — glued to the ground plane):
    // 0: Low shoulder dive (0..20%), 1: Compact grounded somersault ball (20..62%),
    // 2: Low knee/hand push-off slide (62..84%), 3: Grounded combat stance recovery (84..100%)
    if (progress < 0.2) return 0;
    if (progress < 0.62) return 1;
    if (progress < 0.84) return 2;
    return 3;
  }

  startAttack(angle: number): { started: boolean; comboStep: 1 | 2 } {
    if (this.attackCooldown > 0 || this.rollTimer > 0) {
      return { started: false, comboStep: this.comboStep };
    }
    // Alternate between Hit 1 (Heavy Overhead Cleave) and Hit 2 (Brutal Upward Reverse Slash)
    if (this.comboWindowTimer > 0 && this.comboStep === 1) {
      this.comboStep = 2;
    } else {
      this.comboStep = 1;
    }

    this.aimAngle = angle;
    this.facingLeft = Math.cos(angle) < -0.05;
    this.animState = 'attack';
    this.animTimer = 0;
    const speedFactor = this.rageActiveTimer > 0 ? 0.65 : 1.0;
    this.attackDuration = (this.comboStep === 2 ? 0.36 : 0.32) * speedFactor;
    this.actionLockTimer = this.attackDuration;
    this.attackCooldown = (this.comboStep === 2 ? 0.42 : 0.36) * speedFactor;
    this.comboWindowTimer = this.attackCooldown + 0.55;

    // Subtle heavy forward step-in lunge during sword swing
    const lunge = this.comboStep === 2 ? 185 : 145;
    this.attackLungeVx = Math.cos(angle) * lunge;
    this.attackLungeVy = Math.sin(angle) * lunge * 0.78;
    return { started: true, comboStep: this.comboStep };
  }

  startCannon(angle: number): boolean {
    if (this.cannonCooldown > 0 || this.rollTimer > 0) return false;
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
    onElfRegen?: (amount: number) => void,
    onBeastDamage?: (amount: number) => void
  ): void {
    this.animTimer += dt;
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.comboWindowTimer > 0) this.comboWindowTimer = Math.max(0, this.comboWindowTimer - dt);
    if (this.cannonCooldown > 0) this.cannonCooldown = Math.max(0, this.cannonCooldown - dt);
    if (this.crossbowCooldown > 0) this.crossbowCooldown = Math.max(0, this.crossbowCooldown - dt);
    if (this.rollCooldown > 0) this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    if (this.actionLockTimer > 0) this.actionLockTimer = Math.max(0, this.actionLockTimer - dt);

    // Decay roll cloak afterimages
    for (const img of this.rollAfterimages) {
      img.alpha -= dt * 3.4;
    }
    this.rollAfterimages = this.rollAfterimages.filter((i) => i.alpha > 0.02);

    if (this.rageActiveTimer > 0) {
      this.rageActiveTimer = Math.max(0, this.rageActiveTimer - dt);
      // Berserker Rage wears down Guts' mental sanity (reduced by Mental Resistance & Casca's blessing)
      const resistMult = 1 - this.getMentalResistance();
      const cascaMult = this.cascaBlessing ? 0.5 : 1.0;
      const drainRate = 5.5 * resistMult * cascaMult;
      this.sanity = Math.max(0, this.sanity - dt * drainRate);

      // Beast of Darkness backlash: when Sanity drops below 25%, Rage consumes Guts' own HP!
      if (this.getSanityRatio() < 0.25) {
        this.beastDrainAcc += dt;
        if (this.beastDrainAcc >= 1.0) {
          this.beastDrainAcc -= 1.0;
          const selfDmg = 6;
          if (this.hp > 1) {
            const actual = Math.min(selfDmg, this.hp - 1);
            this.hp = Math.max(1, this.hp - actual);
            onBeastDamage?.(actual);
          }
        }
      } else {
        this.beastDrainAcc = 0;
      }
    } else {
      this.beastDrainAcc = 0;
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

    // Active Dodge Roll movement (smooth ease-out burst with collision)
    if (this.rollTimer > 0) {
      const prevRoll = this.rollTimer;
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      const progress = 1 - this.rollTimer / this.rollDuration;
      const burstFactor = Math.sin((1 - progress) * Math.PI * 0.5) * 1.15 + 0.35;
      const rollSpeed = this.getMoveSpeed() * 1.85 * burstFactor;

      const resolved = resolvePos(
        this.x + this.rollDirX * rollSpeed * dt,
        this.y + this.rollDirY * rollSpeed * 0.78 * dt,
        this.radius
      );
      this.x = resolved.x;
      this.y = resolved.y;
      this.animState = 'roll';

      // Spawn dark cloak afterimage silhouettes grounded on the floor
      this.afterimageAcc += dt;
      if (this.afterimageAcc >= 0.055 && prevRoll > 0.04) {
        this.afterimageAcc = 0;
        const frame = this.getRollFrame(progress);
        this.rollAfterimages.push({
          x: this.x,
          y: this.y,
          hop: 0,
          flipX: this.facingLeft,
          alpha: 0.42,
          frame,
        });
      }
    } else {
      // Normal movement (isometric 2.5D vertical movement slightly compressed ~0.78 for natural perspective)
      this.isMoving = Math.hypot(moveX, moveY) > 0.05;
      if (this.animState === 'attack' && this.actionLockTimer > 0) {
        // Apply damped forward step-in lunge during early cleave frames
        const lungeProgress = 1 - this.actionLockTimer / Math.max(0.01, this.attackDuration);
        if (lungeProgress < 0.55) {
          const decay = 1 - lungeProgress / 0.55;
          const resolved = resolvePos(
            this.x + this.attackLungeVx * decay * dt,
            this.y + this.attackLungeVy * decay * dt,
            this.radius
          );
          this.x = resolved.x;
          this.y = resolved.y;
        }
      } else if (this.isMoving) {
        const slowDuringAction = this.actionLockTimer > 0 ? 0.38 : 1.0;
        const spd = this.getMoveSpeed() * slowDuringAction;
        const resolved = resolvePos(this.x + moveX * spd * dt, this.y + moveY * spd * 0.78 * dt, this.radius);
        this.x = resolved.x;
        this.y = resolved.y;

        // Advance smooth run cycle proportional to actual movement speed
        const speedRatio = spd / this.moveSpeedBase;
        this.runCycleTime += dt * 10.5 * speedRatio;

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

    // Render dark cloak shadow afterimages during/right after dodge roll
    if (this.rollAfterimages.length > 0) {
      for (const ghost of this.rollAfterimages) {
        assets.drawBottomCenter(ctx, 'hero_roll', ghost.x, ghost.y - ghost.hop, {
          frame: ghost.frame,
          scale: 0.72,
          flipX: ghost.flipX,
          alpha: ghost.alpha,
          tint: '#120c14',
          whiteFlash: 0.65,
        });
      }
    }

    // Dedicated 4-frame GROUNDED Dodge Roll animation (zero hop — always touching the floor!)
    if (this.animState === 'roll' && this.rollTimer > 0) {
      const progress = 1 - this.rollTimer / this.rollDuration;
      const frame = this.getRollFrame(progress);
      // Slight ground-hugging squash during the compact ball frame for extra weight
      const scaleX = frame === 1 ? 0.76 : 0.72;
      const scaleY = frame === 1 ? 0.68 : 0.72;
      assets.drawBottomCenter(ctx, 'hero_roll', this.x, this.y + 4, {
        frame,
        scaleX,
        scaleY,
        flipX: this.facingLeft,
        tint: this.rageActiveTimer > 0 ? '#cc1822' : undefined,
        whiteFlash: this.rageActiveTimer > 0 ? 0.18 : 0,
      });
      return;
    }

    let key = 'hero_idle';
    let frame = 0;

    if (this.animState === 'attack') {
      key = 'hero_attack_combo';
      const t = Math.min(0.999, this.animTimer / Math.max(0.01, this.attackDuration));
      if (this.comboStep === 1) {
        // Hit 1 (Overhead Cleave): 0 (windup 0..24%), 1 (explosive mid-slash 24..60%), 2 (deep follow-through 60..100%)
        frame = t < 0.24 ? 0 : t < 0.6 ? 1 : 2;
      } else {
        // Hit 2 (Upward Reverse Uppercut): 3 (low reverse coil 0..26%), 4 (roaring upward slash 26..68%), 5 (planted recovery 68..100%)
        frame = t < 0.26 ? 3 : t < 0.68 ? 4 : 5;
      }
    } else if (this.animState === 'cannon') {
      key = 'hero_cannon';
      frame = Math.min(2, Math.floor((this.animTimer / 0.36) * 3));
    } else if (this.rageActiveTimer > 0 && this.animState === 'rage') {
      key = 'hero_rage';
      frame = Math.floor(time * 7) % 4;
    } else if (this.animState === 'walk') {
      key = 'hero_run';
      frame = Math.floor(this.runCycleTime) % 6;
    } else {
      key = 'hero_idle';
      if (this.hp < this.maxHp * 0.35) {
        frame = 3; // Bloodied wounded idle frame
      } else {
        const seq = [0, 1, 2, 1];
        frame = seq[Math.floor(time * 4.2) % seq.length];
      }
    }

    // Subtle ground stride compression on run passing frames (frames 1 & 4)
    const runSquash = key === 'hero_run' && (frame === 1 || frame === 4) ? 0.03 : 0;
    const bob = key === 'hero_run' ? (frame === 2 || frame === 5 ? -3 : 0) : 0;

    assets.drawBottomCenter(ctx, key, this.x, this.y + bob, {
      frame,
      scaleX: 0.72 * (1 + runSquash),
      scaleY: 0.72 * (1 - runSquash),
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
        sanity: Math.round(this.sanity),
        cascaBlessing: this.cascaBlessing,
        unlockedMemories: Array.from(this.unlockedMemories),
        defeatedBosses: Array.from(this.defeatedBosses),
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
      }
      if (Array.isArray(parsed.unlockedMemories)) {
        this.unlockedMemories = new Set(
          parsed.unlockedMemories.filter((id): id is MemoryId => id in MEMORY_MAP)
        );
      }
      if (Array.isArray(parsed.defeatedBosses)) {
        this.defeatedBosses = new Set(parsed.defeatedBosses);
      }
      this.recalculateDerivedCaps();
      this.hp = this.maxHp;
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
      if (typeof parsed.sanity === 'number') {
        this.sanity = Math.max(0, Math.min(this.maxSanity, parsed.sanity));
      }
      if (typeof parsed.cascaBlessing === 'boolean') {
        this.cascaBlessing = parsed.cascaBlessing;
      }
    } catch {
      // ignore corrupted save
    }
  }
}
