export type GearSlot = 'weapon' | 'armor' | 'cannon' | 'crossbow';
export type GearRarity = 'common' | 'uncommon' | 'rare' | 'epic';
export type AmmoKind = 'cannon_ammo' | 'crossbow_ammo';

export interface GearStats {
  attack?: number;
  defense?: number;
  maxHp?: number;
  critChance?: number; // e.g. 0.05 = +5%
  cannonDamage?: number;
  crossbowDamage?: number;
  moveSpeedPct?: number; // e.g. 0.06 = +6%
}

export interface GearItem {
  uid: string;
  templateId: string;
  name: string;
  slot: GearSlot;
  rarity: GearRarity;
  iconKey: string;
  lore: string;
  stats: GearStats;
  buyPrice: number;
}

export interface AmmoPackDef {
  id: string;
  ammoKind: AmmoKind;
  name: string;
  quantity: number;
  price: number;
  iconKey: string;
  description: string;
}

export const SLOT_LABELS: Record<GearSlot, string> = {
  weapon: 'Espada',
  armor: 'Armadura',
  cannon: 'Braço-Canhão',
  crossbow: 'Besta',
};

export const RARITY_LABELS: Record<GearRarity, string> = {
  common: 'Ferro Comum',
  uncommon: 'Aço Temperado',
  rare: 'Relíquia do Falcão',
  epic: 'Forja do Eclipse',
};

export const RARITY_COLORS: Record<GearRarity, string> = {
  common: '#b5ada1',
  uncommon: '#8fd196',
  rare: '#d8ae62',
  epic: '#df6b75',
};

interface StatRange {
  min: number;
  max: number;
}

interface GearTemplate {
  id: string;
  name: string;
  slot: GearSlot;
  iconKey: string;
  lore: string;
  merchant: 'godo' | 'rickert';
  basePrice: number;
  attack?: StatRange;
  defense?: StatRange;
  maxHp?: StatRange;
  critChance?: StatRange; // integer percent 1..15 -> divided by 100
  cannonDamage?: StatRange;
  crossbowDamage?: StatRange;
  moveSpeedPct?: StatRange; // integer percent
}

export const GEAR_TEMPLATES: GearTemplate[] = [
  // ================= ESPADAS (GODO) =================
  {
    id: 'iron_greatsword',
    name: 'Espada Larga de Ferro',
    slot: 'weapon',
    iconKey: 'icon_espada_ferro',
    lore: 'Lâmina pesada de mercenário, marcada por dezenas de campos de batalha em Midland.',
    merchant: 'godo',
    basePrice: 38,
    attack: { min: 14, max: 24 },
    critChance: { min: 1, max: 4 },
    defense: { min: 1, max: 3 },
  },
  {
    id: 'raider_blade',
    name: 'Montante do Bando do Falcão',
    slot: 'weapon',
    iconKey: 'icon_espada_ferro',
    lore: 'Forjada para partir escudos de cavalaria com um único golpe descendente.',
    merchant: 'godo',
    basePrice: 68,
    attack: { min: 22, max: 34 },
    critChance: { min: 3, max: 7 },
    defense: { min: 2, max: 5 },
  },
  {
    id: 'dragon_slayer',
    name: 'Matadora de Dragões',
    slot: 'weapon',
    iconKey: 'icon_matadora_dragoes',
    lore: 'Grande demais, grossa demais, pesada demais — um bloco colossal de ferro forjado por Godo.',
    merchant: 'godo',
    basePrice: 120,
    attack: { min: 34, max: 52 },
    critChance: { min: 4, max: 9 },
    defense: { min: 3, max: 7 },
    maxHp: { min: 10, max: 24 },
  },
  {
    id: 'eclipse_blade',
    name: 'Lâmina do Eclipse',
    slot: 'weapon',
    iconKey: 'icon_lamina_eclipse',
    lore: 'Aço temperado no sangue de apóstolos — capaz de ferir até criaturas do plano astral.',
    merchant: 'godo',
    basePrice: 185,
    attack: { min: 48, max: 68 },
    critChance: { min: 7, max: 13 },
    defense: { min: 4, max: 9 },
    maxHp: { min: 18, max: 36 },
  },

  // ================= ARMADURAS (GODO & RICKERT) =================
  {
    id: 'mercenary_mail',
    name: 'Cota de Malha Gasta',
    slot: 'armor',
    iconKey: 'icon_capa_rasgada',
    lore: 'Elos de ferro remendados que já seguraram flechas e golpes de machado.',
    merchant: 'godo',
    basePrice: 36,
    defense: { min: 7, max: 13 },
    maxHp: { min: 15, max: 32 },
  },
  {
    id: 'black_cloak_armor',
    name: 'Manto do Espadachim Negro',
    slot: 'armor',
    iconKey: 'icon_capa_rasgada',
    lore: 'Capa espessa com ombreiras ocultas para esquivar rapidamente na escuridão.',
    merchant: 'rickert',
    basePrice: 62,
    defense: { min: 10, max: 17 },
    maxHp: { min: 20, max: 38 },
    moveSpeedPct: { min: 4, max: 10 },
  },
  {
    id: 'godo_iron_plate',
    name: 'Placas Negras de Godo',
    slot: 'armor',
    iconKey: 'drop_braco_ferro',
    lore: 'Peitoral de ferro batido à mão na bigorna da montanha — pesado, escuro e quase impenetrável.',
    merchant: 'godo',
    basePrice: 115,
    defense: { min: 18, max: 28 },
    maxHp: { min: 35, max: 65 },
    attack: { min: 3, max: 8 },
  },
  {
    id: 'falcon_plate',
    name: 'Armadura Temperada do Falcão',
    slot: 'armor',
    iconKey: 'icon_pedra_amolar',
    lore: 'Aço de alta têmpera com equilíbrio notável entre proteção e mobilidade em combate.',
    merchant: 'godo',
    basePrice: 165,
    defense: { min: 24, max: 36 },
    maxHp: { min: 50, max: 85 },
    critChance: { min: 3, max: 7 },
    moveSpeedPct: { min: 3, max: 7 },
  },

  // ================= BRAÇO-CANHÃO (RICKERT) =================
  {
    id: 'iron_arm_cannon',
    name: 'Canhão de Mão de Ferro',
    slot: 'cannon',
    iconKey: 'icon_braco_canhao',
    lore: 'Prótese de ferro com cano embutido e gatilho por cabo magnético.',
    merchant: 'rickert',
    basePrice: 48,
    cannonDamage: { min: 75, max: 105 },
    defense: { min: 2, max: 5 },
  },
  {
    id: 'double_powder_cannon',
    name: 'Canhão de Carga Dupla',
    slot: 'cannon',
    iconKey: 'icon_canhao_duplo',
    lore: 'Câmara reforçada por Rickert para explosões mais violentas a curta distância.',
    merchant: 'rickert',
    basePrice: 98,
    cannonDamage: { min: 115, max: 155 },
    defense: { min: 4, max: 8 },
    critChance: { min: 2, max: 6 },
  },
  {
    id: 'blackfire_cannon',
    name: 'Canhão de Fogo Negro',
    slot: 'cannon',
    iconKey: 'icon_canhao_fogo_negro',
    lore: 'Pólvora negra concentrada capaz de estraçalhar a carapaça de um Apóstolo.',
    merchant: 'rickert',
    basePrice: 160,
    cannonDamage: { min: 160, max: 215 },
    defense: { min: 6, max: 11 },
    attack: { min: 4, max: 9 },
  },

  // ================= BESTAS (RICKERT) =================
  {
    id: 'hand_crossbow',
    name: 'Besta de Mão',
    slot: 'crossbow',
    iconKey: 'icon_besta_mao',
    lore: 'Acoplada diretamente ao antebraço de ferro para disparos rápidos em movimento.',
    merchant: 'rickert',
    basePrice: 42,
    crossbowDamage: { min: 22, max: 34 },
    critChance: { min: 2, max: 5 },
  },
  {
    id: 'repeating_crossbow',
    name: 'Besta de Repetição de Rickert',
    slot: 'crossbow',
    iconKey: 'icon_besta_repeticao',
    lore: 'Engrenagem de manivela com carregador de virotes em rajada contínua.',
    merchant: 'rickert',
    basePrice: 92,
    crossbowDamage: { min: 36, max: 54 },
    critChance: { min: 4, max: 9 },
    moveSpeedPct: { min: 2, max: 5 },
  },
  {
    id: 'shrapnel_ballista',
    name: 'Balista de Estilhas',
    slot: 'crossbow',
    iconKey: 'icon_balista_estilhas',
    lore: 'Arco de aço tensionado que dispara virotes pesados capazes de atravessar armaduras.',
    merchant: 'rickert',
    basePrice: 150,
    crossbowDamage: { min: 56, max: 78 },
    critChance: { min: 6, max: 12 },
    attack: { min: 3, max: 7 },
  },
];

export const AMMO_PACKS: AmmoPackDef[] = [
  {
    id: 'pack_cannon_5',
    ammoKind: 'cannon_ammo',
    name: 'Munição de Canhão (×5)',
    quantity: 5,
    price: 18,
    iconKey: 'vfx_bola_fogo',
    description: '5 balas de ferro e cargas de pólvora negra para o Braço-Canhão [C / Clique Direito].',
  },
  {
    id: 'pack_cannon_12',
    ammoKind: 'cannon_ammo',
    name: 'Caixa de Pólvora & Balas (×12)',
    quantity: 12,
    price: 38,
    iconKey: 'vfx_bola_fogo',
    description: '12 cargas completas de pólvora reforçada preparadas na oficina do Rickert.',
  },
  {
    id: 'pack_bolts_15',
    ammoKind: 'crossbow_ammo',
    name: 'Aljava de Flechas / Virotes (×15)',
    quantity: 15,
    price: 14,
    iconKey: 'vfx_virote_besta',
    description: '15 virotes de aço afiados para a Besta de Repetição [K].',
  },
  {
    id: 'pack_bolts_40',
    ammoKind: 'crossbow_ammo',
    name: 'Fardo de Virotes de Guerra (×40)',
    quantity: 40,
    price: 32,
    iconKey: 'vfx_virote_besta',
    description: '40 flechas/virotes temperados para longas expedições fora do vale.',
  },
];

let uidCounter = 1;
function nextUid(): string {
  return `gear_${Date.now().toString(36)}_${(uidCounter++).toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function randInt(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min + 1));
}

function rollRarity(minRarity?: GearRarity): GearRarity {
  const order: GearRarity[] = ['common', 'uncommon', 'rare', 'epic'];
  const r = Math.random();
  let rolled: GearRarity =
    r < 0.48 ? 'common' : r < 0.78 ? 'uncommon' : r < 0.94 ? 'rare' : 'epic';
  if (minRarity && order.indexOf(rolled) < order.indexOf(minRarity)) {
    rolled = minRarity;
  }
  return rolled;
}

const RARITY_MULT: Record<GearRarity, number> = {
  common: 1.0,
  uncommon: 1.15,
  rare: 1.32,
  epic: 1.52,
};

const RARITY_PRICE_MULT: Record<GearRarity, number> = {
  common: 1.0,
  uncommon: 1.25,
  rare: 1.58,
  epic: 2.0,
};

/**
 * Roll a unique equipment item instance with randomized stats!
 * Two items generated from the exact same template will have different attack/defense/HP/crit rolls.
 */
export function rollGearItem(templateId: string, forcedRarity?: GearRarity): GearItem {
  const tpl = GEAR_TEMPLATES.find((t) => t.id === templateId) ?? GEAR_TEMPLATES[0];
  const rarity = forcedRarity ?? rollRarity();
  const mult = RARITY_MULT[rarity];
  const stats: GearStats = {};

  if (tpl.attack) {
    stats.attack = Math.max(1, Math.round(randInt(tpl.attack.min, tpl.attack.max) * mult));
  }
  if (tpl.defense) {
    stats.defense = Math.max(1, Math.round(randInt(tpl.defense.min, tpl.defense.max) * mult));
  }
  if (tpl.maxHp) {
    stats.maxHp = Math.max(5, Math.round(randInt(tpl.maxHp.min, tpl.maxHp.max) * mult));
  }
  if (tpl.critChance) {
    const pct = Math.max(1, Math.round(randInt(tpl.critChance.min, tpl.critChance.max) * mult));
    stats.critChance = Number((pct / 100).toFixed(2));
  }
  if (tpl.cannonDamage) {
    stats.cannonDamage = Math.max(
      10,
      Math.round(randInt(tpl.cannonDamage.min, tpl.cannonDamage.max) * mult)
    );
  }
  if (tpl.crossbowDamage) {
    stats.crossbowDamage = Math.max(
      5,
      Math.round(randInt(tpl.crossbowDamage.min, tpl.crossbowDamage.max) * mult)
    );
  }
  if (tpl.moveSpeedPct) {
    const pct = Math.max(1, Math.round(randInt(tpl.moveSpeedPct.min, tpl.moveSpeedPct.max) * mult));
    stats.moveSpeedPct = Number((pct / 100).toFixed(2));
  }

  // Bonus random secondary roll on Rare/Epic gear so duplicates feel even more distinct!
  if (rarity === 'rare' || rarity === 'epic') {
    const bonusRoll = Math.random();
    if (bonusRoll < 0.34) {
      stats.attack = (stats.attack ?? 0) + randInt(3, rarity === 'epic' ? 10 : 6);
    } else if (bonusRoll < 0.68) {
      stats.defense = (stats.defense ?? 0) + randInt(2, rarity === 'epic' ? 8 : 5);
    } else {
      stats.maxHp = (stats.maxHp ?? 0) + randInt(12, rarity === 'epic' ? 32 : 20);
    }
  }

  // Subtle +/- 8% price variance proportional to rolled quality
  const variance = 0.94 + Math.random() * 0.14;
  const buyPrice = Math.max(10, Math.round(tpl.basePrice * RARITY_PRICE_MULT[rarity] * variance));

  return {
    uid: nextUid(),
    templateId: tpl.id,
    name: tpl.name,
    slot: tpl.slot,
    rarity,
    iconKey: tpl.iconKey,
    lore: tpl.lore,
    stats,
    buyPrice,
  };
}

/**
 * Exact 60% resale value rule requested by the player.
 */
export function getSellPrice(item: GearItem): number {
  return Math.max(1, Math.round(item.buyPrice * 0.6));
}

/**
 * Generate randomized merchant inventory stock for Godo or Rickert.
 */
export function generateMerchantStock(merchant: 'godo' | 'rickert'): GearItem[] {
  const pool = GEAR_TEMPLATES.filter((t) => t.merchant === merchant);
  // Pick 6 rolled offers (guaranteed variety + occasional duplicate with different stats!)
  const stock: GearItem[] = [];
  for (const tpl of pool) {
    stock.push(rollGearItem(tpl.id));
  }
  // Ensure at least 6 items by rolling an extra random piece from the merchant's specialties
  while (stock.length < 6 && pool.length > 0) {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    stock.push(rollGearItem(pick.id));
  }
  return stock.slice(0, 6);
}

/**
 * Roll a random loot drop (from chests or broken war carts).
 */
export function rollRandomLootGear(minRarity?: GearRarity): GearItem {
  const tpl = GEAR_TEMPLATES[Math.floor(Math.random() * GEAR_TEMPLATES.length)];
  return rollGearItem(tpl.id, minRarity ? rollRarity(minRarity) : undefined);
}

/**
 * Format a GearItem's rolled attributes as readable pill strings.
 */
export function formatGearStats(stats: GearStats): string[] {
  const pills: string[] = [];
  if (stats.attack) pills.push(`+${stats.attack} ATQ`);
  if (stats.defense) pills.push(`+${stats.defense} DEF`);
  if (stats.maxHp) pills.push(`+${stats.maxHp} HP`);
  if (stats.critChance) pills.push(`+${Math.round(stats.critChance * 100)}% CRÍT`);
  if (stats.cannonDamage) pills.push(`+${stats.cannonDamage} CANHÃO`);
  if (stats.crossbowDamage) pills.push(`+${stats.crossbowDamage} BESTA`);
  if (stats.moveSpeedPct) pills.push(`+${Math.round(stats.moveSpeedPct * 100)}% VEL`);
  return pills;
}
