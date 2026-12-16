export type ItemId =
  | 'dragon_slayer'
  | 'iron_arm'
  | 'behelit'
  | 'elf_dust'
  | 'brand_pendant'
  | 'crossbow_knives'
  | 'whetstone'
  | 'black_cloak';

export interface LoreItemDef {
  id: ItemId;
  name: string;
  englishName: string;
  maxLevel: number;
  baseCost: number;
  iconByLevel: string[]; // asset keys
  lore: string;
  functionText: string;
  provider: 'godo' | 'rickert' | 'puck' | 'chest';
  starterLevel?: number;
}

export const LORE_ITEMS: Record<ItemId, LoreItemDef> = {
  dragon_slayer: {
    id: 'dragon_slayer',
    name: 'Matadora de Dragões',
    englishName: 'Dragon Slayer',
    maxLevel: 3,
    baseCost: 35,
    iconByLevel: ['icon_espada_ferro', 'icon_matadora_dragoes', 'icon_lamina_eclipse'],
    lore: 'Uma lâmina colossal forjada por Godo. Grande demais, grossa demais, pesada demais e rústica demais para ser chamada de espada... era mais como um bloco maciço de ferro bruto.',
    functionText:
      'Aumenta o alcance do arco de corte corpo a corpo em +25% por nível e adiciona +35% de Dano de Impacto bruto. No Nível 3, evolui para a Lâmina do Eclipse com força avassaladora capaz de fender apóstolos.',
    provider: 'godo',
    starterLevel: 1,
  },
  iron_arm: {
    id: 'iron_arm',
    name: 'Braço de Ferro Mecânico',
    englishName: 'Mechanical Iron Arm',
    maxLevel: 3,
    baseCost: 40,
    iconByLevel: ['icon_braco_canhao', 'icon_canhao_duplo', 'icon_canhao_fogo_negro'],
    lore: 'Prótese de ferro criada por Rickert, com um canhão oculto embutido no punho e um cabo magnético de disparo.',
    functionText:
      'Dispara uma bala de canhão explosiva com dano massivo em área (Tecla C / Clique Direito). Upgrades evoluem para Canhão Duplo e Canhão de Fogo Negro, reduzindo o cooldown.',
    provider: 'rickert',
    starterLevel: 1,
  },
  behelit: {
    id: 'behelit',
    name: 'Behelit Carmesim',
    englishName: 'Ovo do Rei',
    maxLevel: 2,
    baseCost: 50,
    iconByLevel: ['drop_behelit', 'icon_behelit_desperto'],
    lore: 'Uma pedra oval de formato grotesco com feições humanas distorcidas. Clama em agonia silenciosa quando o sangue é derramado.',
    functionText:
      'Aumenta a chance de acerto crítico em +15% por nível. Quando desperto, libera uma onda de choque astral que atordoa alvos próximos.',
    provider: 'chest',
  },
  elf_dust: {
    id: 'elf_dust',
    name: 'Pó de Elfo de Puck',
    englishName: 'Elf Dust',
    maxLevel: 3,
    baseCost: 20,
    iconByLevel: ['icon_po_de_elfo', 'icon_po_de_elfo', 'icon_po_de_elfo'],
    lore: 'Pó curativo luminoso das asas de Puck, capaz de cicatrizar feridas mortais e aliviar a dor da fadiga.',
    functionText:
      'Regenera +2 HP por segundo de forma passiva e concede +10% de velocidade de movimento por nível.',
    provider: 'puck',
  },
  brand_pendant: {
    id: 'brand_pendant',
    name: 'Pingente da Marca do Sacrifício',
    englishName: 'Brand of Sacrifice',
    maxLevel: 2,
    baseCost: 45,
    iconByLevel: ['icon_pingente_marca', 'drop_marca_sacrificio'],
    lore: 'O estigma dos marcados pela Eclipse. Atrai espíritos malignos e apóstolos na escuridão, fazendo o portador sangrar sem descanso.',
    functionText:
      'Concede +20% de Dano Geral e +35% de Ouro coletado de baús e carrinhos. Nas futuras fases de combate, atrai inimigos mais perigosos.',
    provider: 'chest',
  },
  crossbow_knives: {
    id: 'crossbow_knives',
    name: 'Besta de Repetição de Rickert',
    englishName: 'Repeating Crossbow & Knives',
    maxLevel: 3,
    baseCost: 30,
    iconByLevel: ['icon_besta_mao', 'icon_besta_repeticao', 'icon_balista_estilhas'],
    lore: 'Mecanismo de disparo rápido e lâminas temperadas desenvolvidos por Rickert na forja de Godo para perfurar alvos à distância.',
    functionText:
      'Dispara rajadas de virotes/lâminas perfurantes (Tecla K) com alta cadência. Evolui até a Balista de Estilhas.',
    provider: 'rickert',
  },
  whetstone: {
    id: 'whetstone',
    name: 'Pedra de Amolar de Godo',
    englishName: "Godo's Whetstone",
    maxLevel: 3,
    baseCost: 25,
    iconByLevel: ['icon_pedra_amolar', 'icon_pedra_amolar', 'icon_pedra_amolar'],
    lore: 'Pedra mineral pesada usada pelo mestre ferreiro Godo para desbastar e afiar aço endurecido sob calor extremo.',
    functionText:
      'Concede +15% de penetração de armadura por nível a todos os ataques físicos da espada e projéteis.',
    provider: 'godo',
  },
  black_cloak: {
    id: 'black_cloak',
    name: 'Capa de Viajante Rasgada',
    englishName: 'Tattered Black Cloak',
    maxLevel: 3,
    baseCost: 25,
    iconByLevel: ['icon_capa_rasgada', 'icon_capa_rasgada', 'icon_capa_rasgada'],
    lore: 'Manto escuro e desgastado que esconde o arsenal de armas e ajuda o guerreiro a se fundir às sombras.',
    functionText:
      '+12% de chance de esquiva (Evasion) e reduz o dano de projéteis recebidos em 15% por nível.',
    provider: 'rickert',
  },
};

export const ITEM_ORDER: ItemId[] = [
  'dragon_slayer',
  'iron_arm',
  'crossbow_knives',
  'whetstone',
  'elf_dust',
  'black_cloak',
  'behelit',
  'brand_pendant',
];

export function getItemIconKey(id: ItemId, level: number): string {
  const def = LORE_ITEMS[id];
  const idx = Math.max(0, Math.min(def.iconByLevel.length - 1, Math.max(1, level) - 1));
  return def.iconByLevel[idx];
}

export function getItemStageName(id: ItemId, level: number): string {
  if (id === 'dragon_slayer') {
    if (level <= 1) return 'Espada de Ferro';
    if (level === 2) return 'Matadora de Dragões';
    return 'Lâmina do Eclipse';
  }
  if (id === 'iron_arm') {
    if (level <= 1) return 'Braço de Canhão';
    if (level === 2) return 'Canhão Duplo de Rickert';
    return 'Canhão de Fogo Negro';
  }
  if (id === 'crossbow_knives') {
    if (level <= 1) return 'Besta de Mão';
    if (level === 2) return 'Besta de Repetição';
    return 'Balista de Estilhas';
  }
  return LORE_ITEMS[id].name;
}
