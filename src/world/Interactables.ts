import { ItemId } from '../data/items';

export interface LoreChest {
  id: string;
  x: number;
  y: number;
  locationName: string;
  rewardItem: ItemId;
  rewardGold: number;
  state: 'closed' | 'opening' | 'opened';
  animTimer: number;
}

export interface BreakableCart {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  flashTimer: number;
  shakeTimer: number;
  broken: boolean;
  lootDropped: boolean;
}

export interface TrainingDummy {
  x: number;
  y: number;
  wobbleAngle: number;
  wobbleVel: number;
  flashTimer: number;
  totalHits: number;
  recentDamage: Array<{ time: number; amount: number }>;
  maxCrit: number;
}

export interface WorldDrop {
  id: number;
  kind: 'gold' | 'elixir' | 'cannon_ammo' | 'crossbow_ammo';
  spriteKey: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  value: number;
  age: number;
  collected: boolean;
}

export interface SpecialShrine {
  id: 'altar' | 'midland_exit';
  name: string;
  prompt: string;
  spriteKey: string;
  x: number;
  y: number;
  scale: number;
}

export class WorldInteractables {
  chests: LoreChest[] = [];
  carts: BreakableCart[] = [];
  dummy: TrainingDummy;
  drops: WorldDrop[] = [];
  shrines: SpecialShrine[] = [];

  private nextDropId = 1;

  constructor() {
    this.dummy = {
      x: 1935,
      y: 1090,
      wobbleAngle: 0,
      wobbleVel: 0,
      flashTimer: 0,
      totalHits: 0,
      recentDamage: [],
      maxCrit: 0,
    };

    // 4 Lore-accurate Cursed/Iron-bound Chests scattered across the key POIs
    this.chests = [
      {
        id: 'chest_forge',
        x: 560,
        y: 1210,
        locationName: 'Vale de Godo',
        rewardItem: 'whetstone',
        rewardGold: 25,
        state: 'closed',
        animTimer: 0,
      },
      {
        id: 'chest_cave',
        x: 1465,
        y: 470,
        locationName: 'Caverna dos Elfos',
        rewardItem: 'black_cloak',
        rewardGold: 35,
        state: 'closed',
        animTimer: 0,
      },
      {
        id: 'chest_memorial',
        x: 825,
        y: 1850,
        locationName: 'Colina das Espadas',
        rewardItem: 'behelit',
        rewardGold: 45,
        state: 'closed',
        animTimer: 0,
      },
      {
        id: 'chest_forest',
        x: 2475,
        y: 1350,
        locationName: 'Estrada de Midland',
        rewardItem: 'brand_pendant',
        rewardGold: 45,
        state: 'closed',
        animTimer: 0,
      },
    ];

    // Destructible War/Mine Carts scattering gold & EXP crystals for forging upgrades
    const cartPositions: Array<[number, number]> = [
      [960, 560],
      [1520, 610],
      [1945, 910],
      [1245, 1610],
      [1925, 1345],
      [2420, 995],
    ];
    this.carts = cartPositions.map(([x, y], i) => ({
      id: `cart_${i}`,
      x,
      y,
      hp: 60,
      maxHp: 60,
      flashTimer: 0,
      shakeTimer: 0,
      broken: false,
      lootDropped: false,
    }));

    // Special interactive shrines / Midland exit portal
    this.shrines = [
      {
        id: 'altar',
        name: 'Altar de Sacrifício',
        prompt: '[E] Inspecionar Altar de Sacrifício',
        spriteKey: 'prop_altar',
        x: 2480,
        y: 540,
        scale: 0.8,
      },
      {
        id: 'midland_exit',
        name: 'Barreira Demoníaca — Saída para Midland',
        prompt: '[E] Abrir Mapa de Midland',
        spriteKey: 'vfx_fogo_marca',
        x: 2660,
        y: 1140,
        scale: 0.92,
      },
    ];
  }

  spawnLootBurst(x: number, y: number, goldCount: number, withAmmo = true, withElixir = false): void {
    const pushDrop = (kind: WorldDrop['kind'], spriteKey: string, value: number) => {
      const ang = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 95;
      this.drops.push({
        id: this.nextDropId++,
        kind,
        spriteKey,
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.65,
        z: 16,
        vz: 150 + Math.random() * 80,
        value,
        age: 0,
        collected: false,
      });
    };

    for (let i = 0; i < goldCount; i++) {
      pushDrop('gold', 'drop_moedas', 10 + Math.floor(Math.random() * 9));
    }
    if (withAmmo) {
      if (Math.random() < 0.5) {
        pushDrop('cannon_ammo', 'vfx_bola_fogo', 2);
      } else {
        pushDrop('crossbow_ammo', 'vfx_virote_besta', 6);
      }
    }
    if (withElixir) pushDrop('elixir', 'drop_elixir', 35);
  }

  hitDummy(damage: number, isCrit: boolean, dirX: number, nowSec: number): void {
    this.dummy.wobbleVel += (dirX >= 0 ? 1 : -1) * (isCrit ? 11.5 : 7.5);
    this.dummy.flashTimer = 0.14;
    this.dummy.totalHits++;
    this.dummy.recentDamage.push({ time: nowSec, amount: damage });
    if (isCrit && damage > this.dummy.maxCrit) {
      this.dummy.maxCrit = damage;
    }
  }

  getDummyDps(nowSec: number): number {
    this.dummy.recentDamage = this.dummy.recentDamage.filter((d) => nowSec - d.time <= 4.0);
    if (this.dummy.recentDamage.length === 0) return 0;
    const sum = this.dummy.recentDamage.reduce((acc, d) => acc + d.amount, 0);
    return Math.round(sum / 4.0);
  }

  update(
    dt: number,
    playerX: number,
    playerY: number,
    onCollect: (drop: WorldDrop) => void
  ): void {
    // Update opening chests
    for (const c of this.chests) {
      if (c.state === 'opening') {
        c.animTimer += dt;
        if (c.animTimer >= 0.45) {
          c.state = 'opened';
        }
      }
    }

    // Update carts
    for (const cart of this.carts) {
      if (cart.flashTimer > 0) cart.flashTimer = Math.max(0, cart.flashTimer - dt);
      if (cart.shakeTimer > 0) cart.shakeTimer = Math.max(0, cart.shakeTimer - dt);
    }

    // Spring physics on Training Dummy
    const stiffness = 62;
    const damping = 5.4;
    const acc = -stiffness * this.dummy.wobbleAngle - damping * this.dummy.wobbleVel;
    this.dummy.wobbleVel += acc * dt;
    this.dummy.wobbleAngle += this.dummy.wobbleVel * dt;
    if (this.dummy.flashTimer > 0) this.dummy.flashTimer = Math.max(0, this.dummy.flashTimer - dt);

    // Update world drops (bounce physics + magnetic pickup near Guts)
    for (const d of this.drops) {
      if (d.collected) continue;
      d.age += dt;
      if (d.z > 0 || d.vz > 0) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.vz -= 520 * dt;
        if (d.z <= 0) {
          d.z = 0;
          d.vz *= -0.35;
          if (Math.abs(d.vz) < 25) d.vz = 0;
          d.vx *= 0.45;
          d.vy *= 0.45;
        }
      }

      if (d.age > 0.25) {
        const dx = playerX - d.x;
        const dy = playerY - d.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 135) {
          const pull = (1 - dist / 135) * 440 + 130;
          d.x += (dx / Math.max(1, dist)) * pull * dt;
          d.y += (dy / Math.max(1, dist)) * pull * dt;
        }
        if (dist < 28) {
          d.collected = true;
          onCollect(d);
        }
      }
    }
    this.drops = this.drops.filter((d) => !d.collected);
  }
}
