import { AssetManager } from '../engine/AssetManager';

interface MapRegionPin {
  id: string;
  label: string;
  xPct: number;
  yPct: number;
  unlocked: boolean;
  subtitle: string;
}

const MIDLAND_PINS: MapRegionPin[] = [
  {
    id: 'casa_ferreiro',
    label: 'FASE 1: CASA DO FERREIRO (SAFE ZONE)',
    xPct: 21,
    yPct: 86,
    unlocked: true,
    subtitle: 'Santuário de Godo, Rickert, Erica & Puck — Sem inimigos',
  },
  {
    id: 'vale_cavernas',
    label: 'VALE DAS CAVERNAS (EM BREVE)',
    xPct: 14,
    yPct: 62,
    unlocked: false,
    subtitle: 'Dungeon de hordas — Fase 2',
  },
  {
    id: 'cemiterio_espadas',
    label: 'CEMITÉRIO DE ESPADAS (EM BREVE)',
    xPct: 38,
    yPct: 67,
    unlocked: false,
    subtitle: 'Colina dos Caídos — Fase 3',
  },
  {
    id: 'praia_eclipse',
    label: 'PRAIA DO ECLIPSE (EM BREVE)',
    xPct: 88,
    yPct: 73,
    unlocked: false,
    subtitle: 'Chefe Final — Apóstolo da Noite',
  },
];

export class WorldMapModal {
  private el: HTMLDivElement | null = null;

  constructor(private uiRoot: HTMLElement, private assets: AssetManager) {}

  isOpen(): boolean {
    return this.el !== null;
  }

  open(opts: { isInitialEntry: boolean; onEnterForge: () => void; onClose?: () => void }): void {
    this.close();
    const mapAsset = this.assets.get('midland_map');

    const overlay = document.createElement('div');
    overlay.className = 'world-map-overlay';

    const card = document.createElement('div');
    card.className = 'world-map-card';

    const header = document.createElement('div');
    header.className = 'world-map-header';
    header.innerHTML = `
      <div>
        <h1>BERSERK 2.5D — MAPA DE MIDLAND</h1>
        <p>Terras da Condenação • Selecione a <strong>Casa do Ferreiro (Godo)</strong> para entrar na Zona Segura</p>
      </div>
    `;
    if (!opts.isInitialEntry) {
      const closeBtn = document.createElement('button');
      closeBtn.className = 'gothic-btn';
      closeBtn.textContent = 'Voltar à Forja [ESC]';
      closeBtn.onclick = () => {
        this.close();
        opts.onClose?.();
      };
      header.appendChild(closeBtn);
    }

    const stage = document.createElement('div');
    stage.className = 'world-map-stage';

    const imgWrap = document.createElement('div');
    imgWrap.className = 'world-map-img-wrap';
    if (mapAsset) {
      const img = document.createElement('img');
      img.src = mapAsset.src;
      img.alt = 'Mapa de Midland: Terras da Condenação';
      imgWrap.appendChild(img);
    }

    for (const pin of MIDLAND_PINS) {
      const btn = document.createElement('button');
      btn.className = `map-pin ${pin.unlocked ? 'unlocked' : 'locked'}`;
      btn.style.left = `${pin.xPct}%`;
      btn.style.top = `${pin.yPct}%`;
      btn.title = pin.subtitle;
      btn.textContent = pin.unlocked ? `⚔ ${pin.label}` : `🔒 ${pin.label}`;
      if (pin.unlocked) {
        btn.onclick = () => {
          this.close();
          opts.onEnterForge();
        };
      }
      imgWrap.appendChild(btn);
    }

    stage.appendChild(imgWrap);

    const footer = document.createElement('div');
    footer.className = 'world-map-footer';
    footer.innerHTML = `
      <span style="color:#b8ad9b;font-size:14px;">
        <strong>Zona Segura Ativa:</strong> Converse com Godo, Rickert, Erica e Puck, encontre os baús de lore e teste sua lâmina no pátio.
      </span>
    `;
    const enterBtn = document.createElement('button');
    enterBtn.className = 'gothic-btn primary';
    enterBtn.textContent = opts.isInitialEntry
      ? 'Entrar na Casa do Ferreiro (Zona Segura)'
      : 'Continuar na Casa do Ferreiro';
    enterBtn.onclick = () => {
      this.close();
      opts.onEnterForge();
    };
    footer.appendChild(enterBtn);

    card.append(header, stage, footer);
    overlay.appendChild(card);
    this.uiRoot.appendChild(overlay);
    this.el = overlay;
  }

  close(): void {
    if (this.el) {
      this.el.remove();
      this.el = null;
    }
  }
}
