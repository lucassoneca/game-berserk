export type NpcId = 'godo' | 'rickert' | 'erica' | 'puck' | 'casca';

export interface NpcDef {
  id: NpcId;
  name: string;
  role: string;
  spriteKey: string;
  x: number;
  y: number;
  scale: number;
  facingLeft?: boolean;
  greeting: string;
  ambientLines: string[];
  actionLabel: string;
}

export const NPCS: NpcDef[] = [
  {
    id: 'godo',
    name: 'Godo',
    role: 'Mestre Ferreiro da Matadora de Dragões',
    spriteKey: 'npc_godo',
    x: 865,
    y: 985,
    scale: 0.62,
    facingLeft: false,
    greeting:
      '“Voltou fedendo a ferro velho e sangue de novo, Guts... O ódio é um lugar para onde vai quem não suporta a tristeza. Enquanto meu braço ainda aguentar o martelo, traga aço e ouro — vou manter essa laje de ferro afiada, mas vá ver a Casca na Caverna dos Elfos.”',
    ambientLines: [
      'Fagulhas... às vezes são tudo o que resta.',
      'Essa espada já cortou monstros demais.',
      'A Caverna dos Elfos mantém os espíritos longe.',
      'Não deixe o ódio consumir tudo, garoto.',
    ],
    actionLabel: 'Abrir Forja de Godo',
  },
  {
    id: 'rickert',
    name: 'Rickert',
    role: 'Sobrevivente do Bando do Falcão & Armeiro',
    spriteKey: 'npc_rickert',
    x: 1580,
    y: 985,
    scale: 0.64,
    facingLeft: true,
    greeting:
      '“Guts! Montei minha oficina separada aqui ao lado para continuar o trabalho do mestre Godo. Recalibrei o canhão do seu Braço de Ferro, afiei as facas e preparei novos virotes para a Besta de Repetição. Pelos nossos companheiros na Colina das Espadas... vou forjar armas que nunca falhem!”',
    ambientLines: [
      'Mestre Godo me ensinou a temperar aço de verdade.',
      'Ainda visito a Colina das Espadas todo dia...',
      'Teste a Besta de Repetição no boneco ali!',
      'Ajustei a pólvora do seu Braço Canhão!',
    ],
    actionLabel: 'Abrir Oficina do Rickert',
  },
  {
    id: 'erica',
    name: 'Erica',
    role: 'Filha Adotiva de Godo & Guardiã do Abrigo',
    spriteKey: 'npc_erica',
    x: 865,
    y: 1585,
    scale: 0.54,
    facingLeft: false,
    greeting:
      '“Guts! Que alívio ver você voltar para o vale! Eu colhi ervas frescas perto da mina e tenho cuidado da Casca lá na Caverna dos Elfos. O vovô Godo resmunga, mas fica feliz quando você aparece. Descanse um pouco aqui no chalé antes de partir de novo!”',
    ambientLines: [
      'A Casca gosta de ficar perto das flores da caverna.',
      'Colhi ervas frescas na trilha da mina!',
      'Não se machuque tanto lá fora, Guts!',
      'O vovô Godo passou a noite inteira na bigorna.',
    ],
    actionLabel: 'Descansar & Suprimentos',
  },
  {
    id: 'puck',
    name: 'Puck',
    role: 'Elfo de Elfhelm • Estilo Dimensional Élfico',
    spriteKey: 'npc_puck',
    x: 1355,
    y: 740,
    scale: 0.20,
    facingLeft: true,
    greeting:
      '“Ei, grandalhão mal-humorado! Sabia que este vale inteiro — e aquela caverna atrás da mina — era a antiga terra das fadas? Por causa da aura antiga dos elfos que ainda resta aqui, os espíritos malignos não conseguem entrar para incomodar a Casca! Quer Pó de Elfo ou companhia pelo vale?”',
    ambientLines: [
      'Este vale era a antiga terra das fadas!',
      'Ninguém supera o Estilo Dimensional Élfico!',
      'Por aqui os espíritos malignos não entram!',
      'Quer um pouco de Pó de Elfo nas feridas?',
    ],
    actionLabel: 'Conversar com Puck',
  },
  {
    id: 'casca',
    name: 'Casca',
    role: 'Protegida na Caverna dos Elfos',
    spriteKey: 'npc_casca',
    x: 1220,
    y: 535,
    scale: 0.62,
    facingLeft: false,
    greeting:
      '“...Auu? ...” (Casca observa as pequenas flores pálidas junto à entrada da Caverna dos Elfos em silêncio. Apenas vê-la viva e segura, longe dos espíritos da noite, acalma a fúria da Besta das Trevas na mente de Guts.)',
    ambientLines: [
      '...?',
      '(Olha em silêncio para as flores pálidas...)',
      '(Segura o manto junto ao peito com calma.)',
    ],
    actionLabel: 'Aproximar-se de Casca',
  },
];
