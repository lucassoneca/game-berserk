import './styles.css';
import {
  AmmoPackDef,
  GearItem,
  RARITY_LABELS,
  generateMerchantStock,
  rollRandomLootGear,
} from './data/equipment';
import { ItemId, getItemStageName } from './data/items';
import { MEMORY_MAP, MemoryId } from './data/memories';
import { AssetManager } from './engine/AssetManager';
import { AudioSynth } from './engine/AudioSynth';
import { Camera } from './engine/Camera';
import { InputManager } from './engine/Input';
import { LightingSystem, PointLight } from './engine/Lighting';
import { ParticleVFXSystem } from './gameplay/ParticleVFX';
import { PassiveNpcEntity, createPassiveNpcs } from './gameplay/PassiveNPC';
import { Player } from './gameplay/Player';
import { HudManager } from './ui/HudRenderer';
import { InventoryModal } from './ui/InventoryModal';
import { MerchantStockState, NpcDialogModal } from './ui/NpcDialogModal';
import { BRAND_SVG, WorldMapModal } from './ui/WorldMapModal';
import { ForgeMap } from './world/ForgeMap';
import { WorldInteractables } from './world/Interactables';

interface Renderable {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

type FocusTarget =
  | { kind: 'npc'; npc: PassiveNpcEntity; prompt: string; dist: number }
  | { kind: 'chest'; chestIdx: number; prompt: string; dist: number }
  | { kind: 'shrine'; shrineId: 'altar' | 'midland_exit'; prompt: string; dist: number };

class BerserkSafeZoneGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private uiRoot: HTMLElement;

  private assets = new AssetManager();
  private audio = new AudioSynth();
  private input: InputManager;
  private camera!: Camera;
  private lighting!: LightingSystem;
  private map!: ForgeMap;
  private interactables!: WorldInteractables;
  private vfx = new ParticleVFXSystem();
  private player = new Player();
  private npcs: PassiveNpcEntity[] = [];

  private hud!: HudManager;
  private worldMapModal!: WorldMapModal;
  private dialogModal!: NpcDialogModal;
  private inventoryModal!: InventoryModal;
  private merchantStock: MerchantStockState = {
    godo: generateMerchantStock('godo'),
    rickert: generateMerchantStock('rickert'),
  };

  private time = 0;
  private lastFrameMs = 0;
  private started = false;
  private activeFocus: FocusTarget | null = null;
  private muzzleFlashLight: { x: number; y: number; timer: number } | null = null;

  constructor() {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
    const uiRoot = document.getElementById('ui-root');
    if (!canvas || !uiRoot) throw new Error('Missing #game-canvas or #ui-root');
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.input = new InputManager(this.canvas);
  }

  async boot(): Promise<void> {
    const loader = document.createElement('div');
    loader.className = 'loading-screen';
    loader.innerHTML = `
      <div class="loading-sigil">${BRAND_SVG.replace('width="26" height="36"', 'width="54" height="72"')}</div>
      <div class="loading-title">BERSERK</div>
      <div class="loading-sub">Vale da Mina de Godo • Antiga Terra das Fadas</div>
      <div class="loading-bar-wrap"><div class="loading-bar-fill" id="load-fill"></div></div>
      <div id="load-text" class="loading-status">Acendendo a forja de Godo...</div>
    `;
    this.uiRoot.appendChild(loader);

    const fillEl = loader.querySelector('#load-fill') as HTMLDivElement;
    const textEl = loader.querySelector('#load-text') as HTMLDivElement;

    await this.assets.loadAll((loaded, total) => {
      const pct = Math.round((loaded / total) * 100);
      fillEl.style.width = `${pct}%`;
      textEl.textContent = `Carregando sprites limpos (${loaded}/${total})...`;
    });

    this.map = new ForgeMap(this.assets);
    this.interactables = new WorldInteractables();
    // Restore previously opened chests from localStorage save
    for (const c of this.interactables.chests) {
      if (this.player.openedChests.has(c.id)) {
        c.state = 'opened';
      }
    }

    this.npcs = createPassiveNpcs();
    this.camera = new Camera(this.player.x, this.player.y);
    this.lighting = new LightingSystem(this.map.width, this.map.height);

    this.hud = new HudManager(this.uiRoot, this.assets, {
      onOpenWorldMap: () => this.openMidlandMap(false),
      onOpenInventory: () => this.toggleInventory(),
      onToggleMute: () => {
        this.audio.unlock();
        return this.audio.toggleMute();
      },
      onTriggerRoll: () => this.performDodgeRoll(),
      onTriggerSlash: () => this.performSwordSlash(),
      onTriggerCannon: () => this.performCannonShot(),
      onTriggerCrossbow: () => this.performCrossbowShot(),
      onTriggerRage: () => this.performBerserkerRage(),
      onTriggerInteract: () => this.performInteract(),
    });
    this.hud.setVisible(false);

    this.worldMapModal = new WorldMapModal(this.uiRoot, this.assets);
    this.dialogModal = new NpcDialogModal(this.uiRoot, this.assets);
    this.inventoryModal = new InventoryModal(this.uiRoot, this.assets);

    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());

    loader.remove();

    // Open interactive Midland World Map as the atmospheric entry screen
    this.openMidlandMap(true);

    this.lastFrameMs = performance.now();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  private handleResize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera?.resize(w, h);
  }

  private openMidlandMap(isInitialEntry: boolean): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.dialogModal.close();
    this.inventoryModal.close();
    this.input.uiBlocksInput = true;
    this.worldMapModal.open({
      isInitialEntry,
      onEnterForge: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.started = true;
        this.hud.setVisible(true);
        this.input.uiBlocksInput = false;
        if (isInitialEntry) {
          this.hud.showToast('Bem-vindo ao Vale de Godo — Pressione [I] para abrir o Inventário');
        }
      },
      onClose: () => {
        this.input.uiBlocksInput = false;
      },
    });
  }

  private toggleInventory(): void {
    if (!this.started) return;
    this.audio.unlock();
    this.audio.playUiClick();
    if (this.inventoryModal.isOpen()) {
      this.inventoryModal.close();
      this.input.uiBlocksInput = false;
      return;
    }
    this.dialogModal.close();
    this.worldMapModal.close();
    this.input.uiBlocksInput = true;
    this.inventoryModal.open(this.player, {
      onEquip: (uid) => {
        if (this.player.equipItem(uid)) {
          this.audio.playAnvilHammer();
          this.hud.showToast('Equipamento atualizado!');
        }
      },
      onUnequip: (slot) => {
        if (this.player.unequipSlot(slot)) {
          this.audio.playUiClick();
        }
      },
      onSell: (uid) => {
        const res = this.player.sellInventoryItem(uid);
        if (res.sold) {
          this.audio.playChestOpen();
          this.hud.showToast(`Vendido ${res.name} por +${res.goldGained} Ouro (60%)`);
        }
      },
      onClose: () => {
        this.input.uiBlocksInput = false;
      },
    });
  }

  private getAimAngle(): number {
    const worldPtr = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
    if (this.input.mouseX > 0 || this.input.mouseY > 0) {
      return Math.atan2(worldPtr.y - this.player.y, worldPtr.x - this.player.x);
    }
    return this.player.facingLeft ? Math.PI : 0;
  }

  private performDodgeRoll(): void {
    this.audio.unlock();
    const move = this.input.getMoveVector();
    let dx = move.x;
    let dy = move.y;
    if (Math.hypot(dx, dy) < 0.05) {
      const ang = this.getAimAngle();
      dx = Math.cos(ang);
      dy = Math.sin(ang);
    }
    if (!this.player.startRoll(dx, dy)) return;

    this.audio.playDodgeRoll();
    // Kick up dark mountain dust at takeoff
    this.vfx.spawnSparkBurst(this.player.x, this.player.y, 10, '#8d8373');
  }

  private performSwordSlash(): void {
    this.audio.unlock();
    const angle = this.getAimAngle();
    const attack = this.player.startAttack(angle);
    if (!attack.started) return;

    const step = attack.comboStep;
    const isFinisher = step === 4;
    const dsLvl = this.player.getItemLevel('dragon_slayer');
    this.audio.playSwordSwing(dsLvl >= 2 || step >= 2);

    const shakes: Record<1 | 2 | 3 | 4, [number, number]> = {
      1: [dsLvl >= 2 ? 4.0 : 2.6, 0.13],
      2: [5.0, 0.15],
      3: [6.5, 0.18],
      4: [8.8, 0.24],
    };
    const [shakeAmt, shakeDur] = shakes[step];
    this.camera.shake(shakeAmt, shakeDur);

    const rangeMults: Record<1 | 2 | 3 | 4, number> = { 1: 1.0, 2: 1.08, 3: 1.18, 4: 1.32 };
    const dmgMults: Record<1 | 2 | 3 | 4, number> = { 1: 1.0, 2: 1.15, 3: 1.32, 4: 1.65 };
    const arcLimits: Record<1 | 2 | 3 | 4, number> = { 1: 1.95, 2: 2.1, 3: 2.35, 4: Math.PI };

    const range = this.player.getSwordRange() * rangeMults[step];
    const slashX = this.player.x + Math.cos(angle) * (range * 0.55);
    const slashY = this.player.y + Math.sin(angle) * (range * 0.35);

    // Clean metallic steel wind-slash sparks on swing (pure melee — no projectiles, no blood unless hitting an enemy mob)
    if (isFinisher) {
      // 360° whirlwind steel-wind burst around Guts on the 4th combo finisher
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        this.vfx.spawnSparkBurst(
          this.player.x + Math.cos(a) * 48,
          this.player.y - 24 + Math.sin(a) * 26,
          3,
          '#e2e8f2'
        );
      }
    } else {
      this.vfx.spawnSparkBurst(slashX, slashY - 18, 4 + step * 2, '#d4dde8');
    }

    // Apply combo arc damage (4th hit cleaves 360° with +20% bonus crit!)
    this.applyMeleeArcDamage(angle, range, dmgMults[step], arcLimits[step], isFinisher ? 0.2 : 0);
  }

  /**
   * Dedicated blood impact VFX — ONLY invoked when hitting a living enemy mob (never on air swings, dummy, or carts).
   */
  protected spawnEnemyBloodHit(x: number, y: number, angle: number, isCrit: boolean): void {
    this.vfx.spawnSpriteEffect({
      spriteKey: 'vfx_corte_sangue',
      x,
      y: y - 16,
      rotation: angle * 0.25,
      scale: isCrit ? 0.95 : 0.72,
      flipX: Math.cos(angle) < 0,
      duration: 0.26,
      frames: 4,
    });
    this.vfx.spawnSpriteEffect({
      spriteKey: 'vfx_respingo_sangue',
      x,
      y: y - 20,
      rotation: Math.random() * 0.6 - 0.3,
      scale: isCrit ? 0.95 : 0.68,
      flipX: Math.cos(angle) < 0,
      duration: 0.28,
      frames: 1,
    });
    this.vfx.spawnSparkBurst(x, y - 26, isCrit ? 16 : 9, '#b81824');
  }

  private isInMeleeArc(
    targetX: number,
    targetY: number,
    aimAngle: number,
    maxRange: number,
    halfArcRad = 1.95
  ): boolean {
    const dx = targetX - this.player.x;
    const dy = targetY - this.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRange) return false;
    if (halfArcRad >= Math.PI - 0.01 || dist < 54) return true; // 360° finisher or point-blank cleave
    const toTarget = Math.atan2(dy, dx);
    let diff = toTarget - aimAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) <= halfArcRad;
  }

  private applyMeleeArcDamage(
    angle: number,
    range: number,
    comboMult = 1.0,
    halfArcRad = 1.95,
    bonusCrit = 0
  ): void {
    const baseDmg = this.player.getSwordDamage() * comboMult;
    const isCrit = Math.random() < Math.min(0.95, this.player.getCritChance() + bonusCrit);
    const dmg = Math.round(baseDmg * (isCrit ? 1.85 : 0.92 + Math.random() * 0.16));

    // Check Training Dummy (wooden/straw target — sparks & wood/straw chips, NEVER blood!)
    const dummy = this.interactables.dummy;
    if (this.isInMeleeArc(dummy.x, dummy.y, angle, range + 34, halfArcRad)) {
      this.interactables.hitDummy(dmg, isCrit, Math.cos(angle), this.time);
      this.player.addRage(isCrit ? 14 : 8);
      this.audio.playHitClang(isCrit);
      this.camera.shake(isCrit ? 7.5 : 4, 0.18);
      this.vfx.spawnSparkBurst(dummy.x, dummy.y - 36, isCrit ? 16 : 9, isCrit ? '#ffd166' : '#d6b274');
      this.vfx.spawnFloatingText(
        isCrit ? `${dmg}!` : `${dmg}`,
        dummy.x,
        dummy.y - 95,
        isCrit ? '#ffd166' : '#f7f1e1',
        isCrit ? 24 : 18,
        isCrit
      );
    }

    // Check Destructible Carts (wooden/iron props — sparks & splinters, NEVER blood!)
    for (const cart of this.interactables.carts) {
      if (cart.broken) continue;
      if (this.isInMeleeArc(cart.x, cart.y, angle, range + 38, halfArcRad)) {
        this.damageCart(cart, dmg, isCrit);
      }
    }
  }

  private damageCart(
    cart: WorldInteractables['carts'][number],
    dmg: number,
    isCrit: boolean
  ): void {
    cart.hp -= dmg;
    cart.flashTimer = 0.14;
    cart.shakeTimer = 0.22;
    this.audio.playHitClang(false);
    this.vfx.spawnSparkBurst(cart.x, cart.y - 18, 9, '#d6a465');
    this.vfx.spawnFloatingText(
      `${dmg}`,
      cart.x,
      cart.y - 52,
      isCrit ? '#ff4a4a' : '#f2e8d2',
      isCrit ? 21 : 16,
      isCrit
    );

    if (cart.hp <= 0 && !cart.broken) {
      cart.broken = true;
      cart.hp = 0;
      if (!cart.lootDropped) {
        cart.lootDropped = true;
        this.interactables.spawnLootBurst(cart.x, cart.y, 5, true, Math.random() < 0.3);
        // 40% chance of finding a randomly-rolled weapon or armor piece in broken war carts!
        if (Math.random() < 0.4) {
          const loot = rollRandomLootGear();
          this.player.addToInventory(loot);
          this.player.save();
          this.hud.showToast(`Saque encontrado: ${loot.name} (${RARITY_LABELS[loot.rarity]}) → Inventário [I]`);
        }
        this.vfx.spawnSparkBurst(cart.x, cart.y - 14, 18, '#f5c65c');
        this.camera.shake(6, 0.2);
      }
    }
  }

  private performCannonShot(): void {
    this.audio.unlock();
    if (!this.player.equipped.cannon) {
      this.hud.showToast('Nenhum Braço-Canhão equipado! Equipe no Inventário [I] ou compre com Rickert.');
      return;
    }
    if (this.player.cannonCooldown > 0 || this.player.isRolling()) return;
    if (!this.player.consumeCannonAmmo(1)) {
      this.hud.showToast('Sem munição de canhão! Compre balas & pólvora na Oficina do Rickert.');
      return;
    }

    const angle = this.getAimAngle();
    if (!this.player.startCannon(angle)) return;

    this.audio.playCannonBlast();
    this.camera.shake(10, 0.28);

    // Align blast & projectile with the actual iron-arm barrel mouth on Frame 2
    const facingDir = this.player.facingLeft ? -1 : 1;
    const muzzleX = this.player.x + facingDir * 36 + Math.cos(angle) * 14;
    const muzzleY = this.player.y - 26 + Math.sin(angle) * 14;
    this.muzzleFlashLight = { x: muzzleX, y: muzzleY - 6, timer: 0.15 };
    this.vfx.spawnSparkBurst(muzzleX, muzzleY, 16, '#ff983c');
    this.vfx.spawnSparkBurst(muzzleX - Math.cos(angle) * 6, muzzleY, 10, '#8d949e');

    const cannonId = this.player.equipped.cannon.templateId;
    const isBlackfire = cannonId === 'blackfire_cannon';
    const isCrit = Math.random() < this.player.getCritChance();
    const dmg = Math.round(this.player.getCannonDamage() * (isCrit ? 1.7 : 1));
    const shots = cannonId === 'double_powder_cannon' || isBlackfire ? 2 : 1;

    for (let i = 0; i < shots; i++) {
      const spread = shots === 2 ? (i === 0 ? -0.1 : 0.1) : 0;
      const a = angle + spread;
      this.vfx.projectiles.push({
        kind: 'cannon',
        spriteKey: 'vfx_bala_canhao',
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * 610,
        vy: Math.sin(a) * 475,
        rotation: a,
        scale: isBlackfire ? 0.84 : 0.72,
        damage: dmg,
        isCrit,
        radius: 24,
        aoeRadius: 118,
        life: 0.95,
        age: 0,
        isBlackfire,
        hitIds: new Set(),
      });
    }
    this.player.save();
  }

  private performCrossbowShot(): void {
    this.audio.unlock();
    if (!this.player.equipped.crossbow) {
      this.hud.showToast('Nenhuma Besta equipada! Equipe no Inventário [I] ou compre com Rickert.');
      return;
    }
    if (this.player.crossbowCooldown > 0 || this.player.isRolling()) return;
    if (!this.player.consumeCrossbowAmmo(1)) {
      this.hud.showToast('Sem flechas/virotes! Compre munição na Oficina do Rickert.');
      return;
    }

    const bolts = this.player.getCrossbowVolleyCount();
    const cooldown = Math.max(0.28, 0.55 - (bolts - 1) * 0.1);
    const angle = this.getAimAngle();
    if (!this.player.startCrossbow(angle, cooldown)) return;
    this.audio.playCrossbowShot();

    const facingDir = this.player.facingLeft ? -1 : 1;
    const muzzleX = this.player.x + facingDir * 32 + Math.cos(angle) * 10;
    const muzzleY = this.player.y - 44 + Math.sin(angle) * 8;
    this.vfx.spawnSparkBurst(muzzleX, muzzleY, 5, '#dbe6f2');

    const baseDmg = this.player.getCrossbowDamage();
    for (let i = 0; i < bolts; i++) {
      const offset = (i - (bolts - 1) / 2) * 0.11;
      const a = angle + offset;
      const isCrit = Math.random() < this.player.getCritChance();
      this.vfx.projectiles.push({
        kind: 'bolt',
        spriteKey: 'vfx_virote_besta',
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * 680,
        vy: Math.sin(a) * 530,
        rotation: a,
        scale: 0.34,
        damage: Math.round(baseDmg * (isCrit ? 1.7 : 1)),
        isCrit,
        radius: 16,
        aoeRadius: 0,
        life: 0.9,
        hitIds: new Set(),
      });
    }
    this.player.save();
  }

  private performBerserkerRage(): void {
    this.audio.unlock();
    if (!this.player.activateRage()) {
      this.hud.showToast('Carregue pelo menos 30% de Fúria (ataque o Boneco ou descanse com Erica)');
      return;
    }
    this.audio.playRageRoar();
    this.camera.shake(12, 0.35);
    this.vfx.spawnSpriteEffect({
      spriteKey: 'vfx_explosao_astral',
      x: this.player.x,
      y: this.player.y + 10,
      rotation: 0,
      scale: 0.95,
      flipX: false,
      duration: 0.42,
      frames: 1,
      additive: true,
    });
    this.vfx.spawnSparkBurst(this.player.x, this.player.y - 24, 24, '#e02832');
    this.hud.showToast('FÚRIA BERSERKER ATIVADA — Dano & Velocidade Duplicados (8s)');
  }

  private performInteract(): void {
    if (!this.activeFocus) return;
    this.audio.unlock();
    this.audio.playUiClick();

    if (this.activeFocus.kind === 'npc') {
      const npc = this.activeFocus.npc;
      this.input.uiBlocksInput = true;
      this.dialogModal.openNpc(
        npc.id,
        this.player,
        {
          onUpgradeItem: (id: ItemId, cost: number) => {
            if (this.player.gold < cost) return;
            this.player.gold -= cost;
            this.player.grantItem(id);
            this.player.save();
            this.audio.playAnvilHammer();
            this.vfx.spawnSparkBurst(npc.x, npc.y - 28, 20, '#ffae42');
            this.hud.showToast(`Aprimorado: ${getItemStageName(id, this.player.getItemLevel(id))}!`);
          },
          onBuyGear: (merchant: 'godo' | 'rickert', item: GearItem) => {
            if (!this.player.buyGearItem(item)) return;
            // Remove purchased item from merchant shelf & roll a fresh replacement with different stats!
            const idx = this.merchantStock[merchant].findIndex((i) => i.uid === item.uid);
            if (idx >= 0) {
              this.merchantStock[merchant].splice(idx, 1);
            }
            this.audio.playAnvilHammer();
            this.vfx.spawnSparkBurst(npc.x, npc.y - 28, 18, '#e8cfa0');
            this.hud.showToast(`Comprado: ${item.name} (${RARITY_LABELS[item.rarity]}) → Inventário [I]`);
          },
          onBuyAmmo: (pack: AmmoPackDef) => {
            if (!this.player.buyAmmoPack(pack)) return;
            this.audio.playChestOpen();
            this.hud.showToast(`Adquirido: ${pack.name}`);
          },
          onSellGear: (uid: string) => {
            const res = this.player.sellInventoryItem(uid);
            if (!res.sold) return;
            this.audio.playChestOpen();
            this.hud.showToast(`Vendido ${res.name} por +${res.goldGained} Ouro (60%)`);
          },
          onRestockMerchant: (merchant: 'godo' | 'rickert', cost: number) => {
            if (this.player.gold < cost) return;
            this.player.gold -= cost;
            this.merchantStock[merchant] = generateMerchantStock(merchant);
            this.player.save();
            this.audio.playAnvilHammer();
            this.hud.showToast('Novo estoque forjado com atributos aleatórios!');
          },
          onRestAndHeal: () => {
            this.player.hp = this.player.maxHp;
            this.player.rage = this.player.maxRage;
            this.player.save();
            this.audio.playHealShimmer();
            this.vfx.spawnElfDust(this.player.x, this.player.y, 18);
            this.hud.showToast('Vida e Fúria restauradas junto à forja de Godo!');
          },
          onTogglePuckFollow: () => {
            this.player.puckFollowing = !this.player.puckFollowing;
            this.player.save();
            this.audio.playHealShimmer();
            this.hud.showToast(
              this.player.puckFollowing ? 'Puck agora está seguindo você!' : 'Puck aguardará na Forja.'
            );
          },
          onSaveGame: () => {
            this.player.save();
            this.audio.playChestOpen();
            this.hud.showToast('Progresso salvo no Vale de Godo!');
          },
          onCalmWithCasca: () => {
            this.player.restoreSanityWithCasca(false);
            this.player.save();
            this.audio.playHealShimmer();
            this.vfx.spawnElfDust(this.player.x, this.player.y - 30, 14);
            this.hud.showToast('Sanidade restaurada a 100% ao lado de Casca.');
          },
          onReceiveCascaBlessing: () => {
            this.player.restoreSanityWithCasca(true);
            this.player.save();
            this.audio.playHealShimmer();
            this.vfx.spawnElfDust(this.player.x, this.player.y - 30, 18);
            this.hud.showToast('Promessa da Caverna: +2.5s Fúria Segura, +10% Crítico e -50% perda de Sanidade!');
          },
          onUnlockMemory: (id: MemoryId) => {
            if (!this.player.unlockMemory(id)) return;
            const mem = MEMORY_MAP[id];
            this.player.save();
            this.audio.playHealShimmer();
            this.vfx.spawnElfDust(this.player.x, this.player.y - 35, 22);
            this.hud.showToast(`Memória Relembrada: ${mem.title} (${mem.bonusText})`);
          },
          onClose: () => {
            this.input.uiBlocksInput = false;
          },
        },
        this.interactables.chests.length,
        this.merchantStock
      );
    } else if (this.activeFocus.kind === 'chest') {
      const chest = this.interactables.chests[this.activeFocus.chestIdx];
      if (chest.state !== 'closed') return;
      chest.state = 'opening';
      chest.animTimer = 0;
      this.audio.playChestOpen();
      this.vfx.spawnSparkBurst(chest.x, chest.y - 22, 22, '#ffd166');

      this.player.openedChests.add(chest.id);
      const goldGained = this.player.addGold(chest.rewardGold);
      this.player.grantItem(chest.rewardItem);
      const bonusGear = rollRandomLootGear('rare');
      this.player.addToInventory(bonusGear);
      this.player.save();

      this.input.uiBlocksInput = true;
      this.dialogModal.openChestReward(chest, this.player, bonusGear, goldGained, () => {
        this.input.uiBlocksInput = false;
      });
    } else if (this.activeFocus.kind === 'shrine') {
      if (this.activeFocus.shrineId === 'midland_exit') {
        this.openMidlandMap(false);
      } else {
        this.input.uiBlocksInput = true;
        this.dialogModal.openAltarLore(() => {
          this.input.uiBlocksInput = false;
        });
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const dummy = this.interactables.dummy;
    for (const pr of this.vfx.projectiles) {
      pr.life -= dt;
      pr.age = (pr.age ?? 0) + dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // Heavy gunpowder smoke & burning ember wake behind the iron hand-cannonball
      if (pr.kind === 'cannon') {
        if (Math.random() < 0.82) {
          this.vfx.spawnCannonSmoke(pr.x, pr.y, -pr.vx * 0.1, -pr.vy * 0.1, !!pr.isBlackfire);
        }
        if (Math.random() < 0.7) {
          this.vfx.spawnEmber(
            pr.x,
            pr.y - 16,
            pr.isBlackfire ? '#c94aff' : Math.random() > 0.4 ? '#ff8b2b' : '#ffd166'
          );
        }
      }

      // Check collision with Training Dummy
      if (!pr.hitIds.has('dummy')) {
        const d = Math.hypot(pr.x - dummy.x, pr.y - dummy.y);
        if (d <= pr.radius + 32) {
          pr.hitIds.add('dummy');
          this.interactables.hitDummy(pr.damage, pr.isCrit, pr.vx, this.time);
          this.player.addRage(pr.kind === 'cannon' ? 20 : 6);
          this.vfx.spawnFloatingText(
            pr.isCrit ? `${pr.damage}!` : `${pr.damage}`,
            dummy.x,
            dummy.y - 98,
            pr.isCrit ? '#ff3842' : '#ffdf9e',
            pr.isCrit ? 24 : 18,
            pr.isCrit
          );
          if (pr.kind === 'cannon') {
            this.explodeCannon(pr.x, pr.y, pr.aoeRadius, pr.damage);
            pr.life = 0;
          } else {
            this.audio.playHitClang(pr.isCrit);
            this.vfx.spawnSparkBurst(dummy.x, dummy.y - 32, 8, '#ffd485');
          }
        }
      }

      // Check collision with Breakable Carts
      for (const cart of this.interactables.carts) {
        if (cart.broken || pr.hitIds.has(cart.id)) continue;
        const d = Math.hypot(pr.x - cart.x, pr.y - cart.y);
        if (d <= pr.radius + 34) {
          pr.hitIds.add(cart.id);
          if (pr.kind === 'cannon') {
            this.explodeCannon(pr.x, pr.y, pr.aoeRadius, pr.damage);
            pr.life = 0;
          } else {
            this.damageCart(cart, pr.damage, pr.isCrit);
          }
        }
      }

      // Cannon explodes at end of travel
      if (pr.kind === 'cannon' && pr.life <= 0) {
        this.explodeCannon(pr.x, pr.y, pr.aoeRadius, pr.damage);
      }
    }
    this.vfx.projectiles = this.vfx.projectiles.filter((p) => p.life > 0);
  }

  private explodeCannon(x: number, y: number, aoeRadius: number, dmg: number): void {
    this.camera.shake(11, 0.28);
    this.vfx.spawnSpriteEffect({
      spriteKey: 'vfx_explosao_astral',
      x,
      y: y + 14,
      rotation: 0,
      scale: 0.85,
      flipX: false,
      duration: 0.36,
      frames: 1,
      additive: true,
    });
    this.vfx.spawnSparkBurst(x, y - 16, 22, '#ff7d2e');
    this.muzzleFlashLight = { x, y: y - 12, timer: 0.22 };

    for (const cart of this.interactables.carts) {
      if (cart.broken) continue;
      if (Math.hypot(cart.x - x, cart.y - y) <= aoeRadius) {
        this.damageCart(cart, dmg, true);
      }
    }
  }

  private findNearestFocus(): FocusTarget | null {
    let best: FocusTarget | null = null;
    const consider = (candidate: FocusTarget) => {
      if (!best || candidate.dist < best.dist) best = candidate;
    };

    for (const npc of this.npcs) {
      const dist = Math.hypot(npc.x - this.player.x, npc.y - this.player.y);
      if (dist <= 118) {
        consider({ kind: 'npc', npc, prompt: `[E] ${npc.def.actionLabel}`, dist });
      }
    }

    this.interactables.chests.forEach((chest, idx) => {
      if (chest.state !== 'closed') return;
      const dist = Math.hypot(chest.x - this.player.x, chest.y - this.player.y);
      if (dist <= 95) {
        consider({ kind: 'chest', chestIdx: idx, prompt: `[E] Abrir Baú (${chest.locationName})`, dist });
      }
    });

    for (const s of this.interactables.shrines) {
      const dist = Math.hypot(s.x - this.player.x, s.y - this.player.y);
      if (dist <= 115) {
        consider({ kind: 'shrine', shrineId: s.id, prompt: s.prompt, dist });
      }
    }

    return best;
  }

  private update(dt: number): void {
    this.time += dt;

    // Handle Escape, Inventory & Map hotkeys even when modal is open
    if (this.input.wasPressed('Escape', true)) {
      if (this.dialogModal.isOpen()) {
        this.dialogModal.close();
        this.input.uiBlocksInput = false;
      } else if (this.inventoryModal.isOpen()) {
        this.inventoryModal.close();
        this.input.uiBlocksInput = false;
      } else if (this.worldMapModal.isOpen() && this.started) {
        this.worldMapModal.close();
        this.input.uiBlocksInput = false;
      }
    }

    if (this.started && (this.input.wasPressed('KeyI', true) || this.input.wasPressed('Tab', true))) {
      if (!this.worldMapModal.isOpen()) {
        this.toggleInventory();
      }
    }

    if (this.started && this.input.wasPressed('KeyM', false)) {
      this.openMidlandMap(false);
    }

    if (!this.input.uiBlocksInput && this.started) {
      const move = this.input.getMoveVector();
      const wasRolling = this.player.isRolling();
      this.player.update(
        dt,
        move.x,
        move.y,
        (x, y, r) => this.map.resolveMovement(x, y, r),
        (heal) => {
          this.vfx.spawnElfDust(this.player.x, this.player.y, 6);
          this.vfx.spawnFloatingText(`+${heal} HP`, this.player.x, this.player.y - 84, '#7ce8ff', 15);
        },
        (selfDmg) => {
          this.camera.shake(3.5, 0.14);
          this.vfx.spawnSparkBurst(this.player.x, this.player.y - 34, 8, '#c91c2b');
          this.vfx.spawnFloatingText(
            `-${selfDmg} HP (Besta!)`,
            this.player.x,
            this.player.y - 96,
            '#ff4252',
            15,
            true
          );
        }
      );
      // Kick up continuous dirt/dust puffs along the ground while rolling or sprinting
      if (this.player.isRolling() && Math.random() < 0.65) {
        this.vfx.spawnSparkBurst(this.player.x, this.player.y + 2, 2, '#7d7365');
      } else if (wasRolling && !this.player.isRolling()) {
        this.vfx.spawnSparkBurst(this.player.x, this.player.y + 2, 7, '#8d8373');
      } else if (this.player.animState === 'walk' && Math.random() < 0.18) {
        this.vfx.spawnSparkBurst(this.player.x, this.player.y + 2, 1, '#6f675b');
      }

      // Actions
      if (this.input.wasPressed('KeyE')) this.performInteract();
      if (this.input.wasPressed('Space')) this.performDodgeRoll();
      if (this.input.wasPressed('KeyJ') || this.input.mouseJustClickedLeft) {
        // Check if player directly clicked on a nearby NPC or chest first
        const wp = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
        const clickedNpc = this.npcs.find(
          (n) => Math.hypot(n.x - wp.x, n.y - 50 - wp.y) < 58 && Math.hypot(n.x - this.player.x, n.y - this.player.y) < 165
        );
        if (this.input.mouseJustClickedLeft && clickedNpc) {
          this.activeFocus = {
            kind: 'npc',
            npc: clickedNpc,
            prompt: `[E] ${clickedNpc.def.actionLabel}`,
            dist: 0,
          };
          this.performInteract();
        } else {
          this.performSwordSlash();
        }
      }
      if (this.input.wasPressed('KeyC') || this.input.mouseJustClickedRight) {
        this.performCannonShot();
      }
      if (this.input.wasPressed('KeyK')) this.performCrossbowShot();
      if (this.input.wasPressed('KeyQ')) this.performBerserkerRage();
    }

    this.map.update(dt);
    this.lighting.update(dt, this.map.width);
    this.vfx.update(dt);
    this.updateProjectiles(dt);

    if (this.muzzleFlashLight) {
      this.muzzleFlashLight.timer -= dt;
      if (this.muzzleFlashLight.timer <= 0) this.muzzleFlashLight = null;
    }

    for (const npc of this.npcs) {
      npc.update(dt, this.time, this.player.x, this.player.y, this.player.puckFollowing, this.vfx);
    }

    this.interactables.update(dt, this.player.x, this.player.y, (drop) => {
      this.audio.playUiClick();
      if (drop.kind === 'gold') {
        const gained = this.player.addGold(drop.value);
        this.vfx.spawnFloatingText(`+${gained} Ouro`, drop.x, drop.y - 24, '#e8cfa0', 15);
      } else if (drop.kind === 'cannon_ammo') {
        this.player.cannonAmmo += drop.value;
        this.vfx.spawnFloatingText(`+${drop.value} Canhão`, drop.x, drop.y - 24, '#ffae54', 14);
      } else if (drop.kind === 'crossbow_ammo') {
        this.player.crossbowAmmo += drop.value;
        this.vfx.spawnFloatingText(`+${drop.value} Virotes`, drop.x, drop.y - 24, '#c8d6e5', 14);
      } else if (drop.kind === 'elixir') {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + drop.value);
        this.audio.playHealShimmer();
        this.vfx.spawnFloatingText(`+${drop.value} HP`, drop.x, drop.y - 24, '#79f29c', 15);
      }
      this.player.save();
    });

    this.activeFocus = this.input.uiBlocksInput ? null : this.findNearestFocus();

    // Smooth PoE2 camera zoom: subtly zooms in when talking with an NPC, slightly out during Berserker Rage
    const desiredZoom = this.dialogModal.isOpen()
      ? 1.18
      : this.player.rageActiveTimer > 0
        ? 0.98
        : 1.06;
    this.camera.update(dt, this.player.x, this.player.y - 24, this.map.width, this.map.height, desiredZoom);

    if (this.started) {
      this.hud.syncDom(this.player);
    }

    this.input.endFrame();
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.camera.viewportW, this.camera.viewportH);

    // 1. WORLD SPACE PASS
    ctx.save();
    this.camera.applyTransform(ctx);

    this.map.renderGround(ctx);

    // Collect every 2.5D object for strict bottom-center Y-Sorting
    const renderList: Renderable[] = [];

    // Static Map Props & Architectural POIs
    for (const p of this.map.props) {
      renderList.push({
        sortY: p.y + (p.sortOffsetY ?? 0),
        draw: (c) => {
          if (p.shadowKey) {
            this.assets.drawBottomCenter(c, p.shadowKey, p.x, p.y + 8, {
              scale: p.shadowScale ?? p.scale,
              alpha: 0.55,
            });
          }
          this.assets.drawBottomCenter(c, p.spriteKey, p.x, p.y, {
            frame: p.frame,
            scale: p.scale,
            flipX: p.flipX,
          });
        },
      });
    }

    // Lore Chests (3 clean states: closed / opening / opened)
    this.interactables.chests.forEach((chest, idx) => {
      const isFocused = this.activeFocus?.kind === 'chest' && this.activeFocus.chestIdx === idx;
      const frame = chest.state === 'closed' ? 0 : chest.state === 'opening' ? 1 : 2;
      renderList.push({
        sortY: chest.y,
        draw: (c) => {
          this.assets.drawBottomCenter(c, 'sombra_pequena', chest.x, chest.y + 5, {
            scale: 0.95,
            alpha: 0.55,
          });
          if (chest.state === 'closed') {
            c.save();
            c.translate(chest.x, chest.y);
            c.scale(1, 0.5);
            c.strokeStyle = isFocused
              ? 'rgba(255, 224, 130, 0.92)'
              : `rgba(214, 165, 76, ${(0.35 + Math.sin(this.time * 4) * 0.2).toFixed(2)})`;
            c.lineWidth = isFocused ? 3 : 2;
            c.beginPath();
            c.arc(0, 0, 32, 0, Math.PI * 2);
            c.stroke();
            c.restore();
          }
          this.assets.drawBottomCenter(c, 'prop_bau', chest.x, chest.y, {
            frame,
            scale: 0.65,
          });
        },
      });
    });

    // Destructible War/Mine Carts (3 damage states)
    for (const cart of this.interactables.carts) {
      const frame = cart.broken ? 2 : cart.hp < cart.maxHp * 0.6 ? 1 : 0;
      const shakeX = cart.shakeTimer > 0 ? (Math.random() - 0.5) * 6 : 0;
      renderList.push({
        sortY: cart.y,
        draw: (c) => {
          this.assets.drawBottomCenter(c, 'sombra_media', cart.x, cart.y + 6, {
            scale: 0.72,
            alpha: 0.5,
          });
          this.assets.drawBottomCenter(c, 'prop_carrinho', cart.x + shakeX, cart.y, {
            frame,
            scale: 0.85,
            whiteFlash: cart.flashTimer > 0 ? 0.95 : 0,
          });
        },
      });
    }

    // Special Shrines (Altar of Sacrifice & Pulsing Crimson Midland Exit Barrier)
    for (const s of this.interactables.shrines) {
      const isFocused = this.activeFocus?.kind === 'shrine' && this.activeFocus.shrineId === s.id;
      renderList.push({
        sortY: s.y,
        draw: (c) => {
          if (s.id === 'midland_exit') {
            // Glowing demonic Brand barrier sealing the valley exit
            const pulse = 0.88 + Math.sin(this.time * 4.5) * 0.1;
            c.save();
            c.globalCompositeOperation = 'lighter';
            this.assets.drawBottomCenter(c, 'vfx_aura_espinhos', s.x, s.y + 18, {
              scale: 0.7 * pulse,
              alpha: 0.36,
            });
            this.assets.drawBottomCenter(c, s.spriteKey, s.x, s.y - 6, {
              scale: s.scale * pulse,
              alpha: 0.68,
            });
            c.restore();
            c.save();
            c.textAlign = 'center';
            c.font = '400 12px Marcellus, Georgia, serif';
            c.fillStyle = isFocused ? '#ffdf9a' : '#e66c72';
            c.strokeStyle = '#000';
            c.lineWidth = 3;
            c.strokeText('SAÍDA PARA MIDLAND', s.x, s.y - 126);
            c.fillText('SAÍDA PARA MIDLAND', s.x, s.y - 126);
            c.restore();
          } else {
            this.assets.drawBottomCenter(c, 'sombra_media', s.x, s.y + 6, {
              scale: 0.95,
              alpha: 0.55,
            });
            this.assets.drawBottomCenter(c, s.spriteKey, s.x, s.y, {
              scale: s.scale,
            });
          }
        },
      });
    }

    // Training Dummy in the Forge Yard
    const dummy = this.interactables.dummy;
    renderList.push({
      sortY: dummy.y,
      draw: (c) => {
        this.assets.drawBottomCenter(c, 'sombra_pequena', dummy.x, dummy.y + 4, {
          scale: 0.8,
          alpha: 0.55,
        });
        this.assets.drawBottomCenter(c, 'prop_boneco_treino', dummy.x, dummy.y, {
          scale: 0.72,
          rotation: dummy.wobbleAngle * 0.08,
          whiteFlash: dummy.flashTimer > 0 ? 0.95 : 0,
        });
        c.save();
        c.textAlign = 'center';
        c.font = '400 11px Marcellus, Georgia, serif';
        c.strokeStyle = 'rgba(0,0,0,0.88)';
        c.lineWidth = 3;
        c.strokeText('Boneco de Treino', dummy.x, dummy.y - 132);
        c.fillStyle = '#c8baa0';
        c.fillText('Boneco de Treino', dummy.x, dummy.y - 132);
        c.restore();
      },
    });

    // World Collectible Drops
    for (const d of this.interactables.drops) {
      const hover = Math.sin(this.time * 6 + d.id) * 3;
      renderList.push({
        sortY: d.y,
        draw: (c) => {
          this.assets.drawBottomCenter(c, 'sombra_pequena', d.x, d.y + 3, {
            scale: 0.35,
            alpha: 0.45,
          });
          this.assets.drawBottomCenter(c, d.spriteKey, d.x, d.y - d.z + hover, {
            scale: 0.42,
          });
        },
      });
    }

    // Passive Helper NPCs (Godo, Rickert, Erica, Puck)
    for (const npc of this.npcs) {
      const isFocused = this.activeFocus?.kind === 'npc' && this.activeFocus.npc.id === npc.id;
      renderList.push({
        sortY: npc.id === 'puck' ? npc.y + 16 : npc.y,
        draw: (c) => npc.render(c, this.assets, this.time, isFocused),
      });
    }

    // Protagonist: O Espadachim Negro (Guts)
    renderList.push({
      sortY: this.player.y,
      draw: (c) => this.player.render(c, this.assets, this.time),
    });

    // Strict Y-Sort by bottom-center foot pivot
    renderList.sort((a, b) => a.sortY - b.sortY);
    for (const item of renderList) {
      item.draw(ctx);
    }

    // VFX & Particles pass
    this.vfx.renderWorld(ctx, this.assets);

    // Dynamic Point Lights (Forge Hearth, Braziers, Erica's Lantern, Midland Barrier, Muzzle Flash)
    const dynamicLights: PointLight[] = [...this.map.staticLights];
    // Midland barrier crimson glow (minimal)
    dynamicLights.push({
      x: 2660,
      y: 1105,
      radius: 105,
      color: 'rgba(225, 34, 48, {A})',
      intensity: 0.1,
      flickerSpeed: 4.2,
      flickerAmp: 0.1,
    });
    // Altar glow (minimal)
    dynamicLights.push({
      x: 2480,
      y: 505,
      radius: 85,
      color: 'rgba(210, 42, 42, {A})',
      intensity: 0.08,
      flickerSpeed: 5.0,
      flickerAmp: 0.08,
    });
    if (this.muzzleFlashLight) {
      dynamicLights.push({
        x: this.muzzleFlashLight.x,
        y: this.muzzleFlashLight.y,
        radius: 135,
        color: 'rgba(255, 165, 62, {A})',
        intensity: 0.22,
      });
    }

    this.lighting.renderWorldGlow(ctx, dynamicLights);
    this.vfx.renderFloatingTexts(ctx, this.assets);

    ctx.restore();

    // 2. SCREEN SPACE ATMOSPHERE & HUD PASS
    const baseRageRatio =
      this.player.rageActiveTimer > 0 ? Math.min(1, this.player.rageActiveTimer / 1.5) : 0;
    const rageRatio = this.player.isBeastUnleashed()
      ? Math.min(1.25, baseRageRatio * 1.25)
      : baseRageRatio;
    this.lighting.renderScreenAtmosphere(ctx, this.camera, rageRatio);

    if (this.started) {
      const zone = this.map.getActiveZone(this.player.x, this.player.y);
      this.hud.renderCanvasHud(
        ctx,
        this.camera.viewportW,
        this.camera.viewportH,
        this.player,
        zone,
        this.map,
        this.npcs,
        this.interactables,
        this.activeFocus?.prompt ?? null,
        this.input.stick,
        this.time
      );
    }
  }

  private loop(nowMs: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    this.update(dt);
    this.render();
    requestAnimationFrame((ts) => this.loop(ts));
  }
}

const game = new BerserkSafeZoneGame();
game.boot().catch((err) => {
  console.error('Failed to boot Berserk 2.5D:', err);
});
