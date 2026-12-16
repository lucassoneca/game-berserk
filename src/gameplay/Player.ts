import {
  AmmoPackDef,
  GearItem,
  GearSlot,
  getSellPrice,
  rollGearItem,
} from '../data/equipment';
import { ITEM_ORDER, ItemId, LORE_ITEMS } from '../data/items';
import { MEMORY_FRAGMENTS, MEMORY_MAP, MemoryId } from '../data/memories';
import { AssetManager } from '../engine/AssetManager';

export type HeroAnimState = 'idle' | 'walk' | 'attack' | 'cannon' | 'crossbow' | 'rage' | 'roll';

export interface RollAfterimage {
  x: number;
  y: number;
  hop: number;
  flipX: boolean;
  alpha: number;
  frame: number;
  rage?: boolean;
}

export interface PlayerSaveData {
  gold: number;
  sanity?: number;
  cascaBlessing?: boolean;
  unlockedMemories?: MemoryId[];
  defeatedBosses?: string[];
  items: Record<ItemId, number>;
  equipped?: Record<GearSlot, GearItem | null>;
  inventory?: GearItem[];
  cannonAmmo?: number;
  crossbowAmmo?: number;
  openedChests: string[];
  puckFollowing: boolean;
}

const SAVE_KEY = 'berserk_25d_forge_save_v2';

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

  gold = 120; // Starter gold so player can buy weapons, armor, or ammo right away
  cannonAmmo = 10;
  crossbowAmmo = 25;

  // Equipped gear slots (each item carries its own unique randomized stats)
  equipped: Record<GearSlot, GearItem | null> = {
    weapon: rollGearItem('iron_greatsword', 'common'),
    armor: rollGearItem('mercenary_mail', 'common'),
    cannon: rollGearItem('iron_arm_cannon', 'common'),
    crossbow: rollGearItem('hand_crossbow', 'common'),
  };

  // Player backpack (inventory of unequipped rolled weapons & armor)
  inventory: GearItem[] = [];

  // Passive lore relics (Puck's Elf Dust, Whetstone, Behelit, Brand Pendant, etc.)
  items: Record<ItemId, number> = {
    dragon_slayer: 1,
    iron_arm: 1,
    behelit: 0,
    elf_dust: 0,
    brand_pendant: 0,
    crossbow_knives: 1,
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
  attackDuration = 0.32;
  comboStep: 1 | 2 | 3 | 4 = 1;
  comboWindowTimer = 0;
  private attackLungeVx = 0;
  private attackLungeVy = 0;
  cannonDuration = 0.48;
  crossbowDuration = 0.3;
  private cannonRecoilVx = 0;
  private cannonRecoilVy = 0;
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
    this.recalculateDerivedCaps();
    this.hp = this.maxHp;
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

  private getEquippedGearList(): GearItem[] {
    return Object.values(this.equipped).filter((g): g is GearItem => g !== null);
  }

  getDefense(): number {
    let def = 5; // Base Guts resilience
    for (const g of this.getEquippedGearList()) {
      def += g.stats.defense ?? 0;
    }
    return def;
  }

  getDamageReductionPct(): number {
    const def = this.getDefense();
    return Math.round((def / (def + 45)) * 100);
  }

  getMoveSpeed(): number {
    const elfMult = 1 + this.getItemLevel('elf_dust') * 0.1;
    let gearSpeed = 0;
    for (const g of this.getEquippedGearList()) {
      gearSpeed += g.stats.moveSpeedPct ?? 0;
    }
    const rageMult = this.rageActiveTimer > 0 ? 1.42 : 1;
    return this.moveSpeedBase * (elfMult + gearSpeed) * rageMult;
  }

  getSwordDamage(): number {
    const brandLvl = this.getItemLevel('brand_pendant');
    const whetLvl = this.getItemLevel('whetstone');
    let gearAtk = 0;
    for (const g of this.getEquippedGearList()) {
      gearAtk += g.stats.attack ?? 0;
    }
    const base = 18 + gearAtk;
    const brandBonus = 1 + brandLvl * 0.2;
    const penBonus = 1 + whetLvl * 0.15;
    const rageBonus = this.rageActiveTimer > 0 ? 1.85 : 1.0;
    return Math.round(base * brandBonus * penBonus * rageBonus);
  }

  getSwordRange(): number {
    const weapon = this.equipped.weapon;
    const isColossal =
      weapon?.templateId === 'dragon_slayer' || weapon?.templateId === 'eclipse_blade';
    const isRaider = weapon?.templateId === 'raider_blade';
    return isColossal ? 148 : isRaider ? 128 : 114;
  }

  getCritChance(): number {
    const base = 0.12;
    let gearCrit = 0;
    for (const g of this.getEquippedGearList()) {
      gearCrit += g.stats.critChance ?? 0;
    }
    const behelit = this.getItemLevel('behelit') * 0.15;
    const rage = this.rageActiveTimer > 0 ? 0.2 : 0;
    const mentalClarity = this.getSanityRatio() >= 0.8 ? 0.05 : 0;
    const cascaBonus = this.cascaBlessing ? 0.1 : 0;
    return Math.min(0.9, base + gearCrit + behelit + rage + mentalClarity + cascaBonus);
  }

  getCannonCooldownMax(): number {
    const cannon = this.equipped.cannon;
    if (cannon?.templateId === 'blackfire_cannon') return 2.8;
    if (cannon?.templateId === 'double_powder_cannon') return 3.8;
    return 4.8;
  }

  getCannonDamage(): number {
    const brandLvl = this.getItemLevel('brand_pendant');
    let gearCannon = 0;
    for (const g of this.getEquippedGearList()) {
      gearCannon += g.stats.cannonDamage ?? 0;
    }
    const base = Math.max(45, gearCannon);
    return Math.round(base * (1 + brandLvl * 0.2) * (this.rageActiveTimer > 0 ? 1.45 : 1));
  }

  getCrossbowDamage(): number {
    const brandLvl = this.getItemLevel('brand_pendant');
    let gearCrossbow = 0;
    for (const g of this.getEquippedGearList()) {
      gearCrossbow += g.stats.crossbowDamage ?? 0;
    }
    const base = Math.max(18, gearCrossbow);
    return Math.round(base * (1 + brandLvl * 0.2));
  }

  getCrossbowVolleyCount(): number {
    const cb = this.equipped.crossbow;
    if (!cb) return 0;
    if (cb.templateId === 'shrapnel_ballista') return 3;
    if (cb.templateId === 'repeating_crossbow') return 2;
    return 1;
  }

  getEvasionChance(): number {
    return Math.min(0.55, this.getItemLevel('black_cloak') * 0.12);
  }

  getGoldMultiplier(): number {
    return 1 + this.getItemLevel('brand_pendant') * 0.35;
  }

  addGold(rawAmount: number): number {
    const gained = Math.max(1, Math.round(rawAmount * this.getGoldMultiplier()));
    this.gold += gained;
    return gained;
  }

  // ================= INVENTORY, SHOP & AMMO =================

  addToInventory(item: GearItem): void {
    // Auto-equip if that slot is currently empty; otherwise place into backpack
    if (!this.equipped[item.slot]) {
      this.equipped[item.slot] = item;
      this.recalculateDerivedCaps();
    } else {
      this.inventory.unshift(item);
    }
  }

  buyGearItem(item: GearItem): boolean {
    if (this.gold < item.buyPrice) return false;
    this.gold -= item.buyPrice;
    this.addToInventory(item);
    this.save();
    return true;
  }

  buyAmmoPack(pack: AmmoPackDef): boolean {
    if (this.gold < pack.price) return false;
    this.gold -= pack.price;
    if (pack.ammoKind === 'cannon_ammo') {
      this.cannonAmmo += pack.quantity;
    } else {
      this.crossbowAmmo += pack.quantity;
    }
    this.save();
    return true;
  }

  equipItem(uid: string): boolean {
    const idx = this.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return false;
    const item = this.inventory[idx];
    const previous = this.equipped[item.slot];
    this.inventory.splice(idx, 1);
    if (previous) {
      this.inventory.splice(idx, 0, previous);
    }
    this.equipped[item.slot] = item;
    const prevMaxHp = this.maxHp;
    this.recalculateDerivedCaps();
    if (this.maxHp > prevMaxHp) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp));
    }
    this.save();
    return true;
  }

  unequipSlot(slot: GearSlot): boolean {
    const current = this.equipped[slot];
    if (!current) return false;
    this.equipped[slot] = null;
    this.inventory.unshift(current);
    this.recalculateDerivedCaps();
    this.save();
    return true;
  }

  sellInventoryItem(uid: string): { sold: boolean; goldGained: number; name: string } {
    const idx = this.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return { sold: false, goldGained: 0, name: '' };
    const item = this.inventory[idx];
    const payout = getSellPrice(item);
    this.inventory.splice(idx, 1);
    this.gold += payout;
    this.save();
    return { sold: true, goldGained: payout, name: item.name };
  }

  consumeCannonAmmo(count = 1): boolean {
    if (this.cannonAmmo < count) return false;
    this.cannonAmmo -= count;
    return true;
  }

  consumeCrossbowAmmo(count = 1): boolean {
    if (this.crossbowAmmo < count) return false;
    this.crossbowAmmo -= count;
    return true;
  }

  // ================= SANITY, MEMORIES & RAGE =================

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
    let gearHp = 0;
    for (const g of this.getEquippedGearList()) {
      gearHp += g.stats.maxHp ?? 0;
    }
    this.maxSanity = 100 + memSanity;
    this.maxHp = 140 + memHp + gearHp;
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
    if (progress < 0.2) return 0;
    if (progress < 0.62) return 1;
    if (progress < 0.84) return 2;
    return 3;
  }

  startAttack(angle: number): { started: boolean; comboStep: 1 | 2 | 3 | 4 } {
    if (this.attackCooldown > 0 || this.rollTimer > 0) {
      return { started: false, comboStep: this.comboStep };
    }
    if (this.comboWindowTimer > 0 && this.comboStep < 4) {
      this.comboStep = (this.comboStep + 1) as 1 | 2 | 3 | 4;
    } else {
      this.comboStep = 1;
    }

    this.aimAngle = angle;
    this.facingLeft = Math.cos(angle) < -0.05;
    this.animState = 'attack';
    this.animTimer = 0;
    const speedFactor = this.rageActiveTimer > 0 ? 0.65 : 1.0;

    const durations: Record<1 | 2 | 3 | 4, number> = { 1: 0.3, 2: 0.32, 3: 0.36, 4: 0.44 };
    const cooldowns: Record<1 | 2 | 3 | 4, number> = { 1: 0.34, 2: 0.36, 3: 0.4, 4: 0.5 };
    const lunges: Record<1 | 2 | 3 | 4, number> = { 1: 140, 2: 170, 3: 215, 4: 240 };

    this.attackDuration = durations[this.comboStep] * speedFactor;
    this.actionLockTimer = this.attackDuration;
    this.attackCooldown = cooldowns[this.comboStep] * speedFactor;
    this.comboWindowTimer = this.comboStep === 4 ? 0 : this.attackCooldown + 0.65;

    const lunge = lunges[this.comboStep];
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
    this.actionLockTimer = this.cannonDuration;
    this.cannonCooldown = this.getCannonCooldownMax();
    const recoil = 195;
    this.cannonRecoilVx = -Math.cos(angle) * recoil;
    this.cannonRecoilVy = -Math.sin(angle) * recoil * 0.78;
    return true;
  }

  startCrossbow(angle: number, cooldownSec: number): boolean {
    if (this.crossbowCooldown > 0 || this.rollTimer > 0) return false;
    this.aimAngle = angle;
    this.facingLeft = Math.cos(angle) < -0.05;
    this.animState = 'crossbow';
    this.animTimer = 0;
    this.crossbowDuration = Math.min(0.32, Math.max(0.24, cooldownSec * 0.92));
    this.actionLockTimer = this.crossbowDuration;
    this.crossbowCooldown = cooldownSec;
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

    for (const img of this.rollAfterimages) {
      img.alpha -= dt * 3.4;
    }
    this.rollAfterimages = this.rollAfterimages.filter((i) => i.alpha > 0.02);

    if (this.rageActiveTimer > 0) {
      this.rageActiveTimer = Math.max(0, this.rageActiveTimer - dt);
      const resistMult = 1 - this.getMentalResistance();
      const cascaMult = this.cascaBlessing ? 0.5 : 1.0;
      const drainRate = 5.5 * resistMult * cascaMult;
      this.sanity = Math.max(0, this.sanity - dt * drainRate);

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
      this.rage = Math.min(this.maxRage, this.rage + dt * 3.5);
    }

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
          rage: this.rageActiveTimer > 0,
        });
      }
    } else {
      this.isMoving = Math.hypot(moveX, moveY) > 0.05;
      if (this.animState === 'attack' && this.actionLockTimer > 0) {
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
      } else if (this.animState === 'cannon' && this.actionLockTimer > 0) {
        const recoilProgress = 1 - this.actionLockTimer / Math.max(0.01, this.cannonDuration);
        if (recoilProgress < 0.45) {
          const decay = 1 - recoilProgress / 0.45;
          const resolved = resolvePos(
            this.x + this.cannonRecoilVx * decay * dt,
            this.y + this.cannonRecoilVy * decay * dt,
            this.radius
          );
          this.x = resolved.x;
          this.y = resolved.y;
        }
      } else if (this.isMoving) {
        const slowDuringAction = this.actionLockTimer > 0 ? 0.38 : 1.0;
        const spd = this.getMoveSpeed() * slowDuringAction;
        const resolved = resolvePos(
          this.x + moveX * spd * dt,
          this.y + moveY * spd * 0.78 * dt,
          this.radius
        );
        this.x = resolved.x;
        this.y = resolved.y;

        const speedRatio = spd / this.moveSpeedBase;
        this.runCycleTime += dt * 10.5 * speedRatio;

        if (this.actionLockTimer <= 0 && Math.abs(moveX) > 0.08) {
          this.facingLeft = moveX < 0;
        }
      }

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
    assets.drawBottomCenter(ctx, 'sombra_media', this.x, this.y + 6, {
      scale: 0.78,
      alpha: 0.62,
    });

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

    if (this.rollAfterimages.length > 0) {
      for (const ghost of this.rollAfterimages) {
        const ghostKey = ghost.rage && assets.get('hero_rage_roll') ? 'hero_rage_roll' : 'hero_roll';
        assets.drawBottomCenter(ctx, ghostKey, ghost.x, ghost.y - ghost.hop, {
          frame: ghost.frame,
          scale: 0.72,
          flipX: ghost.flipX,
          alpha: ghost.alpha,
          tint: ghost.rage ? '#2b0910' : '#120c14',
          whiteFlash: 0.65,
        });
      }
    }

    if (this.animState === 'roll' && this.rollTimer > 0) {
      const progress = 1 - this.rollTimer / this.rollDuration;
      const frame = this.getRollFrame(progress);
      const scaleX = frame === 1 ? 0.76 : 0.72;
      const scaleY = frame === 1 ? 0.68 : 0.72;
      const useBerserkerRoll = this.rageActiveTimer > 0 && Boolean(assets.get('hero_rage_roll'));
      assets.drawBottomCenter(ctx, useBerserkerRoll ? 'hero_rage_roll' : 'hero_roll', this.x, this.y + 4, {
        frame,
        scaleX,
        scaleY,
        flipX: this.facingLeft,
        tint: this.rageActiveTimer > 0 ? '#cc1822' : undefined,
        whiteFlash: useBerserkerRoll
          ? 0.06 + Math.sin(time * 12) * 0.04
          : this.rageActiveTimer > 0
            ? 0.18
            : 0,
      });
      return;
    }

    const inRage = this.rageActiveTimer > 0;
    const attackComboKey =
      inRage && assets.get('hero_rage_attack_combo') ? 'hero_rage_attack_combo' : 'hero_attack_combo';
    const attackHeavyKey =
      inRage && assets.get('hero_rage_attack') ? 'hero_rage_attack' : 'hero_attack';
    const cannonKey =
      inRage && assets.get('hero_rage_cannon') ? 'hero_rage_cannon' : 'hero_cannon';
    const crossbowKey =
      inRage && assets.get('hero_rage_crossbow') ? 'hero_rage_crossbow' : 'hero_crossbow';

    let key = inRage ? 'hero_rage' : 'hero_idle';
    let frame = 0;
    let extraScaleX = 1;
    let extraScaleY = 1;

    if (this.animState === 'attack') {
      const t = Math.min(0.999, this.animTimer / Math.max(0.01, this.attackDuration));
      if (this.comboStep === 1) {
        key = attackComboKey;
        frame = t < 0.24 ? 0 : t < 0.6 ? 1 : 2;
      } else if (this.comboStep === 2) {
        key = attackComboKey;
        frame = t < 0.26 ? 3 : t < 0.68 ? 4 : 5;
      } else if (this.comboStep === 3) {
        key = attackHeavyKey;
        frame = t < 0.16 ? 0 : t < 0.32 ? 1 : t < 0.64 ? 2 : 3;
      } else {
        if (t < 0.18) {
          key = attackHeavyKey;
          frame = 1;
        } else if (t < 0.76) {
          key = attackHeavyKey;
          frame = 4;
          extraScaleX = 1.07;
          extraScaleY = 0.96;
        } else {
          key = attackComboKey;
          frame = 5;
        }
      }
    } else if (this.animState === 'cannon') {
      const ct = Math.min(0.999, this.animTimer / Math.max(0.01, this.cannonDuration));
      const isNewWristCannon = (assets.get(cannonKey)?.frameWidth ?? 0) > 180;
      if (isNewWristCannon) {
        key = cannonKey;
        // Canonical 3-frame sequence (04G / 04N): 0 = Aim & Cord Pull -> 1 = Explosive Wrist Blast -> 2 = Smoking Recoil
        if (ct < 0.14) {
          frame = 0;
        } else if (ct < 0.52) {
          frame = 1;
          extraScaleX = 1.05;
          extraScaleY = 0.96;
        } else {
          frame = 2;
          extraScaleX = 1.01;
          extraScaleY = 0.99;
        }
      } else {
        // Render REAL Guts (never the mismatched silver-knight bazooka sprite!) firing his mechanical left wrist cannon
        this.renderGutsWristCannon(ctx, assets, ct, time);
        return;
      }
    } else if (this.animState === 'crossbow') {
      const xt = Math.min(0.999, this.animTimer / Math.max(0.01, this.crossbowDuration));
      key = crossbowKey;
      // 3-frame arm-mounted repeating crossbow sequence (04O / 04P):
      // 0 = Aim & Loaded -> 1 = Rapid Bolt Launch Snap -> 2 = Crank Reload Follow-through
      if (xt < 0.2) {
        frame = 0;
      } else if (xt < 0.62) {
        frame = 1;
        extraScaleX = 1.03;
        extraScaleY = 0.98;
      } else {
        frame = 2;
      }
    } else if (inRage && this.animState === 'rage') {
      key = 'hero_rage';
      frame = Math.floor(time * 7) % 4;
    } else if (this.animState === 'walk') {
      key = inRage && assets.get('hero_rage_run') ? 'hero_rage_run' : 'hero_run';
      frame = Math.floor(this.runCycleTime) % 6;
    } else if (inRage) {
      key = 'hero_rage';
      frame = Math.floor(time * 7) % 4;
    } else {
      key = 'hero_idle';
      if (this.hp < this.maxHp * 0.35) {
        frame = 3;
      } else {
        const seq = [0, 1, 2, 1];
        frame = seq[Math.floor(time * 4.2) % seq.length];
      }
    }

    const isRunning = key === 'hero_run' || key === 'hero_rage_run';
    const isBerserkerSprite = key.startsWith('hero_rage');
    const runSquash = isRunning && (frame === 1 || frame === 4) ? 0.03 : 0;
    const bob = isRunning ? (frame === 2 || frame === 5 ? -3 : 0) : 0;

    assets.drawBottomCenter(ctx, key, this.x, this.y + bob, {
      frame,
      scaleX: 0.72 * (1 + runSquash) * extraScaleX,
      scaleY: 0.72 * (1 - runSquash) * extraScaleY,
      flipX: this.facingLeft,
      tint: inRage ? '#cc1822' : undefined,
      whiteFlash:
        this.animState === 'cannon' && frame === 1
          ? 0.22
          : isBerserkerSprite
            ? 0.06 + Math.sin(time * 12) * 0.04
            : inRage
              ? 0.18 + Math.sin(time * 16) * 0.08
              : 0,
    });
  }

  /**
   * Renders REAL Guts (using his authentic Black Swordsman sprite with tattered black cape & Dragon Slayer)
   * braced in a heavy recoil stance firing the hidden iron cannon in his mechanical left forearm.
   */
  private renderGutsWristCannon(
    ctx: CanvasRenderingContext2D,
    assets: AssetManager,
    ct: number,
    time: number
  ): void {
    const dir = this.facingLeft ? -1 : 1;
    const isBlasting = ct < 0.34;
    const isBlackfire = this.equipped.cannon?.templateId === 'blackfire_cannon';

    // Recoil lean-back & squash on blast
    const kick =
      ct < 0.14
        ? (ct / 0.14) * 1.0
        : Math.max(0, 1 - (ct - 0.14) / 0.65);
    const leanRot = -dir * kick * 0.11;
    const scaleX = 0.72 * (1 + kick * 0.06);
    const scaleY = 0.72 * (1 - kick * 0.05);

    // Draw real Guts body (bloodied frame if HP < 35%, otherwise clean iconic Guts)
    const bodyFrame = this.hp < this.maxHp * 0.35 ? 3 : 0;
    assets.drawBottomCenter(ctx, 'hero_idle', this.x, this.y, {
      frame: bodyFrame,
      scaleX,
      scaleY,
      flipX: this.facingLeft,
      rotation: leanRot,
      tint: this.rageActiveTimer > 0 ? '#cc1822' : isBlasting ? '#ffbb66' : undefined,
      whiteFlash: isBlasting ? 0.18 * (1 - ct / 0.34) : this.rageActiveTimer > 0 ? 0.18 + Math.sin(time * 16) * 0.08 : 0,
    });

    // Anchor mechanical iron forearm cannon at Guts's left shoulder
    const shoulderX = Math.round(this.x + dir * 10 - dir * kick * 4);
    const shoulderY = Math.round(this.y - 68);

    // Clamp visual arm pitch slightly around horizontal facing direction so it always looks natural in 2.5D
    let relAngle = this.aimAngle - (this.facingLeft ? Math.PI : 0);
    while (relAngle > Math.PI) relAngle -= Math.PI * 2;
    while (relAngle < -Math.PI) relAngle += Math.PI * 2;
    const clampedPitch = Math.max(-0.55, Math.min(0.55, relAngle));
    const armAngle = (this.facingLeft ? Math.PI : 0) + clampedPitch - dir * kick * 0.16;

    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(armAngle);
    if (this.facingLeft) {
      ctx.scale(1, -1);
    }

    const barrelLen = 30;
    const recoilShift = -kick * 5;

    // 1) Hinged mechanical iron fist folded downward below the open cannon muzzle (Berserk canon!)
    ctx.fillStyle = '#4b525c';
    ctx.strokeStyle = '#0d0e11';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(barrelLen + recoilShift - 7, 4, 11, 12, 3);
    ctx.fill();
    ctx.stroke();

    // Knuckle ridge lines on hinged iron hand
    ctx.strokeStyle = '#20242b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(barrelLen + recoilShift - 4, 9);
    ctx.lineTo(barrelLen + recoilShift + 2, 9);
    ctx.stroke();

    // 2) Heavy dark cast-iron wrist cannon barrel with metallic shading & black ink outline
    const ironGrad = ctx.createLinearGradient(0, -7, 0, 7);
    ironGrad.addColorStop(0, '#8d96a3');
    ironGrad.addColorStop(0.4, '#4e5560');
    ironGrad.addColorStop(1, '#23272e');
    ctx.fillStyle = ironGrad;
    ctx.strokeStyle = '#0d0e11';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(recoilShift - 2, -7, barrelLen + 4, 13, 3);
    ctx.fill();
    ctx.stroke();

    // Barrel reinforcement bands
    ctx.strokeStyle = '#1b1e24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(recoilShift + 10, -7);
    ctx.lineTo(recoilShift + 10, 6);
    ctx.moveTo(recoilShift + 21, -7);
    ctx.lineTo(recoilShift + 21, 6);
    ctx.stroke();

    // Open muzzle rim & glowing hot bore
    const muzzleX = recoilShift + barrelLen + 2;
    ctx.fillStyle = isBlasting
      ? isBlackfire
        ? '#f2a6ff'
        : '#fff1a6'
      : isBlackfire
        ? '#9d2ec9'
        : '#c94318';
    ctx.strokeStyle = '#0d0e11';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(muzzleX, -0.5, 3.2, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3) Explosive Gunpowder Muzzle Blast & Expanding Comic Smoke Ring during peak firing frames
    if (isBlasting) {
      const bt = ct / 0.34;
      const blastScale = 1.15 - bt * 0.45;
      const alpha = 1 - bt * 0.65;

      // Dark-outlined comic smoke ring around barrel mouth
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      const ringR = 11 + bt * 15;
      ctx.strokeStyle = '#484a50';
      ctx.lineWidth = 6 * (1 - bt * 0.5);
      ctx.beginPath();
      ctx.ellipse(muzzleX + 4, -0.5, ringR * 0.45, ringR, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Fiery jagged gunpowder flame burst
      ctx.save();
      ctx.globalAlpha = alpha;
      const flameLen = (48 + Math.sin(time * 60) * 6) * blastScale;
      const fGrad = ctx.createLinearGradient(muzzleX, 0, muzzleX + flameLen, 0);
      if (isBlackfire) {
        fGrad.addColorStop(0, '#ffffff');
        fGrad.addColorStop(0.3, '#e36eff');
        fGrad.addColorStop(0.75, '#7c12a8');
        fGrad.addColorStop(1, 'rgba(60, 8, 90, 0)');
      } else {
        fGrad.addColorStop(0, '#ffffff');
        fGrad.addColorStop(0.3, '#ffcf48');
        fGrad.addColorStop(0.75, '#e64912');
        fGrad.addColorStop(1, 'rgba(160, 24, 6, 0)');
      }
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(muzzleX, -5);
      ctx.lineTo(muzzleX + flameLen * 0.45, -17 * blastScale);
      ctx.lineTo(muzzleX + flameLen * 0.36, -6 * blastScale);
      ctx.lineTo(muzzleX + flameLen, -0.5);
      ctx.lineTo(muzzleX + flameLen * 0.36, 6 * blastScale);
      ctx.lineTo(muzzleX + flameLen * 0.45, 16 * blastScale);
      ctx.lineTo(muzzleX, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      // 4) Hot curling gray smoke wisp rising from the barrel during recoil recovery
      const st = (ct - 0.34) / 0.66;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - st) * 0.65);
      ctx.strokeStyle = isBlackfire ? '#7a4a8c' : '#8f949c';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(muzzleX + 2, -2);
      ctx.quadraticCurveTo(
        muzzleX + 8 + Math.sin(time * 10) * 3,
        -14 - st * 10,
        muzzleX + 3,
        -24 - st * 14
      );
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  save(): void {
    try {
      const payload: PlayerSaveData = {
        gold: this.gold,
        sanity: Math.round(this.sanity),
        cascaBlessing: this.cascaBlessing,
        unlockedMemories: Array.from(this.unlockedMemories),
        defeatedBosses: Array.from(this.defeatedBosses),
        items: { ...this.items },
        equipped: { ...this.equipped },
        inventory: [...this.inventory],
        cannonAmmo: this.cannonAmmo,
        crossbowAmmo: this.crossbowAmmo,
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
      if (Array.isArray(parsed.unlockedMemories)) {
        this.unlockedMemories = new Set(
          parsed.unlockedMemories.filter((id): id is MemoryId => id in MEMORY_MAP)
        );
      }
      if (Array.isArray(parsed.defeatedBosses)) {
        this.defeatedBosses = new Set(parsed.defeatedBosses);
      }
      if (parsed.equipped) {
        const slots: GearSlot[] = ['weapon', 'armor', 'cannon', 'crossbow'];
        for (const s of slots) {
          if (parsed.equipped[s] !== undefined) {
            this.equipped[s] = parsed.equipped[s] ?? null;
          }
        }
      }
      if (Array.isArray(parsed.inventory)) {
        this.inventory = parsed.inventory;
      }
      if (typeof parsed.cannonAmmo === 'number') this.cannonAmmo = Math.max(0, parsed.cannonAmmo);
      if (typeof parsed.crossbowAmmo === 'number') {
        this.crossbowAmmo = Math.max(0, parsed.crossbowAmmo);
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
      this.recalculateDerivedCaps();
      this.hp = this.maxHp;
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
