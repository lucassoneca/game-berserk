export type NpcId = 'godo' | 'rickert' | 'erica' | 'puck';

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
    role: 'Mestre Ferreiro das Montanhas',
    spriteKey: 'npc_godo',
    x: 880,
    y: 785,
    scale: 0.72,
    facingLeft: false,
    greeting:
      '“Então você voltou inteiro, Guts... Essa lâmina enorme ainda range por ferro quente e sangue. Traga ouro ou sucata e eu afiarei esse bloco de aço até partir pedra.”',
    ambientLines: [
      'A bigorna espera aço de verdade...',
      'Ódio não conserta lâmina rachada.',
      'Traga sucata dos carrinhos da mina.',
    ],
    actionLabel: 'Abrir Forja de Godo',
  },
  {
    id: 'rickert',
    name: 'Rickert',
    role: 'Aprendiz & Engenheiro de Arsenal',
    spriteKey: 'npc_rickert',
    x: 1095,
    y: 790,
    scale: 0.69,
    facingLeft: true,
    greeting:
      '“Guts! Eu recalibrei o cabo magnético do seu Braço de Ferro e ajustei a tensão da Besta de Repetição. Dê uma olhada na bancada — podemos melhorar tudo e testar no Boneco de Treino ali no pátio!”',
    ambientLines: [
      'Ajustei as engrenagens do canhão!',
      'Teste seus disparos no boneco ali.',
      'Encontrou os baús no Cemitério?',
    ],
    actionLabel: 'Abrir Oficina do Rickert',
  },
  {
    id: 'erica',
    name: 'Erica',
    role: 'Cuidadora da Casa do Ferreiro',
    spriteKey: 'npc_erica',
    x: 735,
    y: 885,
    scale: 0.67,
    facingLeft: false,
    greeting:
      '“Bem-vindo de volta à Casa do Ferreiro, Guts! A lareira está acesa e a caverna atrás da mina continua protegida. Descanse um pouco junto ao fogo — posso cuidar dos seus ferimentos e guardar seus suprimentos.”',
    ambientLines: [
      'O fogo da forja mantém a névoa longe.',
      'Descanse aqui antes de partir, Guts.',
      'A caverna está segura hoje.',
    ],
    actionLabel: 'Descansar & Suprimentos',
  },
  {
    id: 'puck',
    name: 'Puck',
    role: 'Elfo Companheiro das Asas Curativas',
    spriteKey: 'npc_puck',
    x: 965,
    y: 935,
    scale: 0.68,
    facingLeft: true,
    greeting:
      '“Ei, grandalhão! Finalmente um lugar sem monstros tentando nos devorar! Posso polvilhar Pó de Elfo nas suas feridas ou voar com você enquanto exploramos os baús espalhados pelo vale!”',
    ambientLines: [
      'Ei! Vi um baú lá na Colina das Espadas!',
      'Quer um pouco de Pó de Elfo?',
      'A saída para Midland fica a leste da ponte!',
    ],
    actionLabel: 'Conversar com Puck',
  },
];
