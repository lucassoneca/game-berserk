import { AssetManager } from '../engine/AssetManager';

export const BRAND_SVG = `<svg class="brand-sigil" viewBox="0 0 64 96" width="26" height="36" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
  <path d="M32 6 L32 90" />
  <path d="M16 20 L32 36 L48 20" />
  <path d="M12 46 L32 26 L52 46 L32 68 Z" />
  <path d="M20 76 L32 64 L44 76" />
</svg>`;

interface MapRegionPin {
  id: string;
  label: string;
  xPct: number;
  yPct: number;
  unlocked: boolean;
  subtitle: string;
  lore: string;
}

const MIDLAND_PINS: MapRegionPin[] = [
  {
    id: 'casa_ferreiro',
    label: 'VALE DE GODO • ZONA SEGURA',
    xPct: 21,
    yPct: 86,
    unlocked: true,
    subtitle: 'Ato I — Antiga Terra das Fadas (Santuário)',
    lore: 'Refúgio nas montanhas onde vivem Godo, Rickert e Erica, e onde Casca repousa protegida na Caverna dos Elfos.',
  },
  {
    id: 'vale_cavernas',
    label: 'FLORESTA DOS ESPÍRITOS',
    xPct: 14,
    yPct: 62,
    unlocked: false,
    subtitle: 'Ato II — Em Breve',
    lore: 'Trilhas infestadas por espectros atraídos pela Marca do Sacrifício ao cair da noite.',
  },
  {
    id: 'cemiterio_espadas',
    label: 'TORRE DA CONVICÇÃO',
    xPct: 38,
    yPct: 67,
    unlocked: false,
    subtitle: 'Ato III — Em Breve',
    lore: 'Ruínas amaldiçoadas onde hereges, inquisidores e apóstolos se reúnem sob o eclipse.',
  },
  {
    id: 'praia_eclipse',
    label: 'MAR DO ECLIPSE',
    xPct: 88,
    yPct: 73,
    unlocked: false,
    subtitle: 'Ato IV — Em Breve',
    lore: 'Fronteira sangrenta dominada por um Apóstolo da Mão de Deus.',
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
      <div class="world-map-title-wrap">
        ${BRAND_SVG}
        <div>
          <h1>Mapa de Midland — Terras da Condenação</h1>
          <p>Escolha seu destino • O <strong>Vale de Godo</strong> permanece protegido pela aura antiga dos elfos</p>
        </div>
      </div>
    `;
    if (!opts.isInitialEntry) {
      const closeBtn = document.createElement('button');
      closeBtn.className = 'gothic-btn';
      closeBtn.textContent = 'Voltar ao Vale [ESC]';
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

    const footer = document.createElement('div');
    footer.className = 'world-map-footer';
    const brief = document.createElement('div');
    brief.className = 'map-region-brief';
    const setBrief = (pin: MapRegionPin) => {
      brief.innerHTML = `
        <div class="map-region-brief-title">${pin.subtitle}</div>
        <div class="map-region-brief-desc">${pin.lore}</div>
      `;
    };
    setBrief(MIDLAND_PINS[0]);

    for (const pin of MIDLAND_PINS) {
      const btn = document.createElement('button');
      btn.className = `map-pin ${pin.unlocked ? 'unlocked' : 'locked'}`;
      btn.style.left = `${pin.xPct}%`;
      btn.style.top = `${pin.yPct}%`;
      btn.title = pin.subtitle;
      btn.textContent = pin.unlocked ? `✦ ${pin.label}` : `◆ ${pin.label} (BLOQUEADO)`;
      btn.onmouseenter = () => setBrief(pin);
      if (pin.unlocked) {
        btn.onclick = () => {
          this.close();
          opts.onEnterForge();
        };
      }
      imgWrap.appendChild(btn);
    }

    stage.appendChild(imgWrap);

    const enterBtn = document.createElement('button');
    enterBtn.className = 'gothic-btn primary';
    enterBtn.textContent = opts.isInitialEntry
      ? 'Entrar no Vale de Godo'
      : 'Continuar no Vale de Godo';
    enterBtn.onclick = () => {
      this.close();
      opts.onEnterForge();
    };
    footer.append(brief, enterBtn);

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
