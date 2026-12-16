export type MemoryId =
  | 'campfire_of_dreams'
  | 'waterfall_embrace'
  | 'hill_of_swords'
  | 'eclipse_scar';

export interface MemoryFragmentDef {
  id: MemoryId;
  title: string;
  era: string;
  quote: string;
  unlockHint: string;
  bonusText: string;
  maxSanityBonus: number;
  maxHpBonus: number;
  mentalResistBonus: number; // fraction of sanity drain reduction, e.g. 0.1 = 10%
  safeRageBonusSec: number;
  isEligible: (ctx: {
    openedChests: Set<string>;
    cascaBlessing: boolean;
    defeatedBosses: Set<string>;
    totalChests: number;
  }) => boolean;
}

export const MEMORY_FRAGMENTS: MemoryFragmentDef[] = [
  {
    id: 'campfire_of_dreams',
    title: 'A Fogueira dos Sonhos',
    era: 'Era de Ouro • Acampamento do Falcão',
    quote:
      '“Cada pequena chama lá embaixo pertence a alguém que confiou seu sonho a esta fogueira... e eu não deixarei a sua se apagar.”',
    unlockHint: 'Explore o vale e abra pelo menos 2 baús.',
    bonusText: '+15 Sanidade Máx. • +10% Resistência Mental',
    maxSanityBonus: 15,
    maxHpBonus: 0,
    mentalResistBonus: 0.1,
    safeRageBonusSec: 0,
    isEligible: ({ openedChests }) => openedChests.size >= 2,
  },
  {
    id: 'waterfall_embrace',
    title: 'A Promessa na Cachoeira',
    era: 'Era de Ouro • Memória de Casca',
    quote:
      '“Pela primeira vez, o peso da espada pareceu desaparecer quando ela segurou minhas mãos feridas.”',
    unlockHint: 'Jure a Promessa da Caverna com Casca ou abra pelo menos 1 baú no vale.',
    bonusText: '+15 Sanidade Máx. • +15 Vida Máx.',
    maxSanityBonus: 15,
    maxHpBonus: 15,
    mentalResistBonus: 0,
    safeRageBonusSec: 0,
    isEligible: ({ openedChests, cascaBlessing }) => cascaBlessing || openedChests.size >= 1,
  },
  {
    id: 'hill_of_swords',
    title: 'Lâminas na Colina das Espadas',
    era: 'Arco da Convicção • Memorial do Bando',
    quote:
      '“Judeau, Pippin, Corkus, Gaston... Nenhum deles será esquecido enquanto ainda restar aço na minha mão.”',
    unlockHint: 'Encontre o baú oculto na Colina das Espadas.',
    bonusText: '+20 Sanidade Máx. • +15% Resistência Mental',
    maxSanityBonus: 20,
    maxHpBonus: 0,
    mentalResistBonus: 0.15,
    safeRageBonusSec: 0,
    isEligible: ({ openedChests }) => openedChests.has('chest_memorial'),
  },
  {
    id: 'eclipse_scar',
    title: 'Sobrevivente do Eclipse',
    era: 'Midland • Cicatriz da Marca',
    quote:
      '“Mesmo no fundo do abismo, uma única razão me manteve de pé: continuar lutando para trazê-la de volta.”',
    unlockHint: 'Derrote um Apóstolo em Midland ou descubra todos os baús do vale.',
    bonusText: '+25 Sanidade Máx. • +20% Resist. Mental • +1.5s Fúria Segura',
    maxSanityBonus: 25,
    maxHpBonus: 0,
    mentalResistBonus: 0.2,
    safeRageBonusSec: 1.5,
    isEligible: ({ openedChests, defeatedBosses, totalChests }) =>
      defeatedBosses.size >= 1 || openedChests.size >= totalChests,
  },
];

export const MEMORY_MAP: Record<MemoryId, MemoryFragmentDef> = Object.fromEntries(
  MEMORY_FRAGMENTS.map((m) => [m.id, m])
) as Record<MemoryId, MemoryFragmentDef>;
