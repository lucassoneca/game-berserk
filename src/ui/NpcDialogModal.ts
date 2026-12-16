import {
  AMMO_PACKS,
  AmmoPackDef,
  GearItem,
  RARITY_COLORS,
  RARITY_LABELS,
  SLOT_LABELS,
  formatGearStats,
  getSellPrice,
} from '../data/equipment';
import { ItemId, LORE_ITEMS, getItemIconKey, getItemStageName } from '../data/items';
import { MEMORY_FRAGMENTS, MemoryId } from '../data/memories';
import { NPCS, NpcId } from '../data/npcs';
import { AssetManager } from '../engine/AssetManager';
import { Player } from '../gameplay/Player';
import { LoreChest } from '../world/Interactables';

export interface MerchantStockState {
  godo: GearItem[];
  rickert: GearItem[];
}

export interface ModalActions {
  onUpgradeItem: (id: ItemId, cost: number) => void;
  onBuyGear: (merchant: 'godo' | 'rickert', item: GearItem) => void;
  onBuyAmmo: (pack: AmmoPackDef) => void;
  onSellGear: (uid: string) => void;
  onRestockMerchant: (merchant: 'godo' | 'rickert', cost: number) => void;
  onRestAndHeal: () => void;
  onTogglePuckFollow: () => void;
  onSaveGame: () => void;
  onCalmWithCasca: () => void;
  onReceiveCascaBlessing: () => void;
  onUnlockMemory: (id: MemoryId) => void;
  onClose: () => void;
}

type ShopTab = 'buy' | 'ammo' | 'sell';

export class NpcDialogModal {
  private el: HTMLDivElement | null = null;
  private activeTab: ShopTab = 'buy';

  constructor(private uiRoot: HTMLElement, private assets: AssetManager) {}

  isOpen(): boolean {
    return this.el !== null;
  }

  close(): void {
    if (this.el) {
      this.el.remove();
      this.el = null;
    }
  }

  openNpc(
    npcId: NpcId,
    player: Player,
    actions: ModalActions,
    totalChests: number,
    stock: MerchantStockState,
    preserveTab = false
  ): void {
    const def = NPCS.find((n) => n.id === npcId);
    if (!def) return;
    if (!preserveTab) this.activeTab = 'buy';
    this.close();

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        this.close();
        actions.onClose();
      }
    };

    const modal = document.createElement('div');
    modal.className = 'gothic-modal';

    const portraitSrc = this.assets.get(def.spriteKey)?.src ?? '';
    const coinSrc = this.assets.get('drop_moedas')?.src ?? '';

    const header = document.createElement('div');
    header.className = 'modal-header';
    header.innerHTML = `
      <div class="modal-portrait"><img src="${portraitSrc}" alt="${def.name}" /></div>
      <div class="modal-title-group">
        <h2>${def.name}</h2>
        <div class="modal-subtitle">${def.role}</div>
      </div>
      <div class="modal-gold-pill">
        ${coinSrc ? `<img src="${coinSrc}" alt="Ouro" style="width:16px;height:16px;object-fit:contain;" />` : ''}
        <span>${player.gold}</span>
      </div>
    `;

    const body = document.createElement('div');
    body.className = 'modal-body';

    const quote = document.createElement('blockquote');
    quote.className = 'dialogue-quote';
    quote.textContent = def.greeting;
    body.appendChild(quote);

    const reopen = () => this.openNpc(npcId, player, actions, totalChests, stock, true);

    const buildUpgradeCard = (itemId: ItemId) => {
      const item = LORE_ITEMS[itemId];
      const curLvl = player.getItemLevel(itemId);
      const isMax = curLvl >= item.maxLevel;
      const nextLvl = Math.min(item.maxLevel, curLvl + 1);
      const cost = item.baseCost * nextLvl;
      const canAfford = player.gold >= cost;
      const iconSrc = this.assets.get(getItemIconKey(itemId, nextLvl))?.src ?? '';
      const stageName = getItemStageName(itemId, nextLvl);

      const card = document.createElement('div');
      card.className = 'service-card';
      card.innerHTML = `
        <div class="service-card-head">
          <div class="service-card-icon"><img src="${iconSrc}" alt="${stageName}" /></div>
          <div>
            <div class="service-card-title">${stageName}</div>
            <div class="service-card-lvl">${
              isMax ? 'Nível Máximo Atingido' : `Nível ${curLvl} → ${nextLvl} / ${item.maxLevel}`
            }</div>
          </div>
        </div>
        <div class="service-card-lore">“${item.lore}”</div>
        <div class="service-card-effect">${item.functionText}</div>
      `;

      const btn = document.createElement('button');
      btn.className = `gothic-btn ${!isMax && canAfford ? 'primary' : ''}`;
      btn.disabled = isMax || !canAfford;
      btn.textContent = isMax
        ? 'Aprimorado ao Máximo'
        : curLvl === 0
          ? `Obter (${cost} Ouro)`
          : `Aprimorar (${cost} Ouro)`;
      btn.onclick = () => {
        actions.onUpgradeItem(itemId, cost);
        reopen();
      };
      card.appendChild(btn);
      return card;
    };

    const buildSellSection = () => {
      const grid = document.createElement('div');
      grid.className = 'service-grid';
      if (player.inventory.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'inv-empty-bag';
        empty.innerHTML = `Nenhum item solto na mochila para vender.<br/><span>Desequipe um item no <strong>Inventário [I]</strong> ou colete novos equipamentos. Todos os itens rendem <strong>60%</strong> do preço de compra.</span>`;
        body.appendChild(empty);
        return;
      }

      for (const item of player.inventory) {
        const sellPrice = getSellPrice(item);
        const iconSrc = this.assets.get(item.iconKey)?.src ?? '';
        const pills = formatGearStats(item.stats)
          .map((s) => `<span class="stat-pill">${s}</span>`)
          .join('');
        const card = document.createElement('div');
        card.className = `service-card gear-card rarity-${item.rarity}`;
        card.innerHTML = `
          <div class="service-card-head">
            <div class="service-card-icon"><img src="${iconSrc}" alt="${item.name}" /></div>
            <div>
              <div class="inv-slot-tag">${SLOT_LABELS[item.slot]} • <span style="color:${RARITY_COLORS[item.rarity]}">${RARITY_LABELS[item.rarity]}</span></div>
              <div class="service-card-title" style="color:${RARITY_COLORS[item.rarity]}">${item.name}</div>
            </div>
          </div>
          <div class="stat-pill-row">${pills}</div>
          <div class="service-card-effect">Compra: ${item.buyPrice} Ouro • Venda (60%): <strong>${sellPrice} Ouro</strong></div>
        `;
        const btn = document.createElement('button');
        btn.className = 'gothic-btn primary';
        btn.textContent = `Vender (+${sellPrice} Ouro)`;
        btn.onclick = () => {
          actions.onSellGear(item.uid);
          reopen();
        };
        card.appendChild(btn);
        grid.appendChild(card);
      }
      body.appendChild(grid);
    };

    if (npcId === 'godo' || npcId === 'rickert') {
      const merchant = npcId;
      const tabBar = document.createElement('div');
      tabBar.className = 'shop-tabs';

      const tabs: Array<{ id: ShopTab; label: string }> =
        merchant === 'godo'
          ? [
              { id: 'buy', label: 'Espadas & Armaduras' },
              { id: 'sell', label: `Vender Itens • 60% (${player.inventory.length})` },
            ]
          : [
              { id: 'buy', label: 'Canhões, Bestas & Mantos' },
              {
                id: 'ammo',
                label: `Munições (Canhão: ${player.cannonAmmo} | Flechas: ${player.crossbowAmmo})`,
              },
              { id: 'sell', label: `Vender Itens • 60% (${player.inventory.length})` },
            ];

      if (!tabs.some((t) => t.id === this.activeTab)) {
        this.activeTab = 'buy';
      }

      for (const t of tabs) {
        const b = document.createElement('button');
        b.className = `shop-tab-btn ${this.activeTab === t.id ? 'active' : ''}`;
        b.textContent = t.label;
        b.onclick = () => {
          this.activeTab = t.id;
          reopen();
        };
        tabBar.appendChild(b);
      }

      if (this.activeTab === 'buy') {
        const restockCost = 10;
        const restockBtn = document.createElement('button');
        restockBtn.className = 'gothic-btn compact';
        restockBtn.style.marginLeft = 'auto';
        restockBtn.disabled = player.gold < restockCost;
        restockBtn.textContent = `Forjar Novo Estoque (${restockCost} Ouro)`;
        restockBtn.title = 'Gera novos itens com atributos aleatórios diferentes';
        restockBtn.onclick = () => {
          actions.onRestockMerchant(merchant, restockCost);
          reopen();
        };
        tabBar.appendChild(restockBtn);
      }
      body.appendChild(tabBar);

      if (this.activeTab === 'buy') {
        const grid = document.createElement('div');
        grid.className = 'service-grid';
        const itemsForSale = stock[merchant];

        for (const item of itemsForSale) {
          const canAfford = player.gold >= item.buyPrice;
          const iconSrc = this.assets.get(item.iconKey)?.src ?? '';
          const pills = formatGearStats(item.stats)
            .map((s) => `<span class="stat-pill">${s}</span>`)
            .join('');

          const card = document.createElement('div');
          card.className = `service-card gear-card rarity-${item.rarity}`;
          card.innerHTML = `
            <div class="service-card-head">
              <div class="service-card-icon"><img src="${iconSrc}" alt="${item.name}" /></div>
              <div>
                <div class="inv-slot-tag">${SLOT_LABELS[item.slot]} • <span style="color:${RARITY_COLORS[item.rarity]}">${RARITY_LABELS[item.rarity]}</span></div>
                <div class="service-card-title" style="color:${RARITY_COLORS[item.rarity]}">${item.name}</div>
              </div>
            </div>
            <div class="stat-pill-row">${pills}</div>
            <div class="service-card-lore">“${item.lore}”</div>
          `;

          const btn = document.createElement('button');
          btn.className = `gothic-btn ${canAfford ? 'primary' : ''}`;
          btn.disabled = !canAfford;
          btn.textContent = `Comprar (${item.buyPrice} Ouro)`;
          btn.onclick = () => {
            actions.onBuyGear(merchant, item);
            reopen();
          };
          card.appendChild(btn);
          grid.appendChild(card);
        }

        // Also offer Godo's Whetstone sharpening upgrade at the end of his stock
        if (merchant === 'godo') {
          grid.appendChild(buildUpgradeCard('whetstone'));
        }
        body.appendChild(grid);
      } else if (this.activeTab === 'ammo') {
        const grid = document.createElement('div');
        grid.className = 'service-grid';
        for (const pack of AMMO_PACKS) {
          const canAfford = player.gold >= pack.price;
          const iconSrc = this.assets.get(pack.iconKey)?.src ?? '';
          const curCount =
            pack.ammoKind === 'cannon_ammo' ? player.cannonAmmo : player.crossbowAmmo;
          const card = document.createElement('div');
          card.className = 'service-card';
          card.innerHTML = `
            <div class="service-card-head">
              <div class="service-card-icon"><img src="${iconSrc}" alt="${pack.name}" /></div>
              <div>
                <div class="service-card-title">${pack.name}</div>
                <div class="service-card-lvl">No inventário: ${curCount}</div>
              </div>
            </div>
            <div class="service-card-effect">${pack.description}</div>
          `;
          const btn = document.createElement('button');
          btn.className = `gothic-btn ${canAfford ? 'primary' : ''}`;
          btn.disabled = !canAfford;
          btn.textContent = `Comprar (${pack.price} Ouro)`;
          btn.onclick = () => {
            actions.onBuyAmmo(pack);
            reopen();
          };
          card.appendChild(btn);
          grid.appendChild(card);
        }
        body.appendChild(grid);
      } else {
        buildSellSection();
      }
    } else if (npcId === 'erica') {
      const grid = document.createElement('div');
      grid.className = 'service-grid';
      const elixirSrc = this.assets.get('drop_elixir')?.src ?? '';
      const restCard = document.createElement('div');
      restCard.className = 'service-card';
      restCard.innerHTML = `
        <div class="service-card-head">
          <div class="service-card-icon"><img src="${elixirSrc}" alt="Descanso" /></div>
          <div>
            <div class="service-card-title">Descansar no Chalé</div>
            <div class="service-card-lvl">Gratuito • Zona Segura</div>
          </div>
        </div>
        <div class="service-card-effect">Restaura 100% da Vida e prepara sua Fúria Berserker antes de partir do vale.</div>
      `;
      const restBtn = document.createElement('button');
      restBtn.className = 'gothic-btn primary';
      restBtn.textContent = 'Descansar e Curar';
      restBtn.onclick = () => {
        actions.onRestAndHeal();
        reopen();
      };
      restCard.appendChild(restBtn);

      const saveCard = document.createElement('div');
      saveCard.className = 'service-card';
      saveCard.innerHTML = `
        <div class="service-card-head">
          <div class="service-card-icon"><img src="${this.assets.get('poi_chale_erica')?.src ?? ''}" alt="Salvar" /></div>
          <div>
            <div class="service-card-title">Guardar Equipamentos</div>
            <div class="service-card-lvl">Progresso Local</div>
          </div>
        </div>
        <div class="service-card-effect">Salva seu ouro, inventário, munições, baús abertos e memórias desbloqueadas no Vale de Godo.</div>
      `;
      const saveBtn = document.createElement('button');
      saveBtn.className = 'gothic-btn';
      saveBtn.textContent = 'Salvar Progresso';
      saveBtn.onclick = () => actions.onSaveGame();
      saveCard.appendChild(saveBtn);

      grid.append(restCard, saveCard);
      body.appendChild(grid);
    } else if (npcId === 'puck') {
      const grid = document.createElement('div');
      grid.className = 'service-grid';
      grid.appendChild(buildUpgradeCard('elf_dust'));

      const compCard = document.createElement('div');
      compCard.className = 'service-card';
      compCard.innerHTML = `
        <div class="service-card-head">
          <div class="service-card-icon"><img src="${portraitSrc}" alt="Puck" /></div>
          <div>
            <div class="service-card-title">Companheiro de Exploração</div>
            <div class="service-card-lvl">${player.puckFollowing ? 'Seguindo Guts' : 'Aguardando na Trilha'}</div>
          </div>
        </div>
        <div class="service-card-effect">
          Baús descobertos no vale: <strong>${player.openedChests.size} / ${totalChests}</strong>.<br/>
          Dica: Quebre os carrinhos da mina para juntar ouro e munição extra!
        </div>
      `;
      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'gothic-btn primary';
      toggleBtn.textContent = player.puckFollowing ? 'Aguardar na Trilha' : 'Seguir Guts pelo Vale';
      toggleBtn.onclick = () => {
        actions.onTogglePuckFollow();
        reopen();
      };
      compCard.appendChild(toggleBtn);
      grid.appendChild(compCard);
      body.appendChild(grid);
    } else if (npcId === 'casca') {
      const grid = document.createElement('div');
      grid.className = 'service-grid';
      const caveSrc = this.assets.get('poi_entrada_caverna')?.src ?? portraitSrc;
      const sanPct = Math.round(player.getSanityRatio() * 100);
      const resistPct = Math.round(player.getMentalResistance() * 100);
      const safeRageSec = player.getEffectiveRageDuration().toFixed(1);

      const calmCard = document.createElement('div');
      calmCard.className = 'service-card';
      calmCard.innerHTML = `
        <div class="service-card-head">
          <div class="service-card-icon"><img src="${portraitSrc}" alt="Sanidade" /></div>
          <div>
            <div class="service-card-title">Âncora contra a Besta das Trevas</div>
            <div class="service-card-lvl">Sanidade: ${Math.round(player.sanity)} / ${player.maxSanity} (${sanPct}%)${sanPct < 25 ? ' • RISCO DE AUTO-DANO!' : ''}</div>
          </div>
        </div>
        <div class="service-card-lore">“Enquanto ela estiver viva e segura nesta caverna, a Besta das Trevas não vai devorar minha mente.”</div>
        <div class="service-card-effect">Restaura <strong>100% da Sanidade</strong>. Se a Sanidade cair abaixo de <strong>25%</strong>, a Fúria Berserker passa a drenar <strong>6 HP/s</strong> do próprio Guts. Com Sanidade ≥ 80%, Guts ganha +5% de Crítico.</div>
      `;
      const calmBtn = document.createElement('button');
      calmBtn.className = `gothic-btn ${player.sanity < player.maxSanity ? 'primary' : ''}`;
      calmBtn.textContent =
        player.sanity >= player.maxSanity ? 'Mente Serena (100%)' : 'Acalmar a Besta ao Lado de Casca';
      calmBtn.disabled = player.sanity >= player.maxSanity;
      calmBtn.onclick = () => {
        actions.onCalmWithCasca();
        reopen();
      };
      calmCard.appendChild(calmBtn);

      const blessCard = document.createElement('div');
      blessCard.className = 'service-card';
      blessCard.innerHTML = `
        <div class="service-card-head">
          <div class="service-card-icon"><img src="${caveSrc}" alt="Promessa da Caverna" /></div>
          <div>
            <div class="service-card-title">Promessa da Caverna</div>
            <div class="service-card-lvl">${player.cascaBlessing ? `Ativa • Fúria Segura: ${safeRageSec}s • Resist. Mental: ${resistPct}%` : `Vínculo Mental • Fúria Atual: ${safeRageSec}s`}</div>
          </div>
        </div>
        <div class="service-card-lore">“Esta caverna foi o antigo lar das fadas — aqui a Marca se cala, e Guts recupera o controle da Armadura.”</div>
        <div class="service-card-effect">Aumenta a duração segura da Fúria Berserker em <strong>+2.5s</strong>, reduz em <strong>50% a perda de Sanidade</strong> e concede <strong>+10% de Chance Crítica</strong>.</div>
      `;
      const blessBtn = document.createElement('button');
      blessBtn.className = `gothic-btn ${!player.cascaBlessing ? 'primary' : ''}`;
      blessBtn.textContent = player.cascaBlessing ? 'Promessa Renovada' : 'Jurar Protegê-la';
      blessBtn.disabled = player.cascaBlessing;
      blessBtn.onclick = () => {
        actions.onReceiveCascaBlessing();
        reopen();
      };
      blessCard.appendChild(blessBtn);

      grid.append(calmCard, blessCard);
      body.appendChild(grid);

      const memHeader = document.createElement('div');
      memHeader.className = 'memory-section-title';
      memHeader.innerHTML = `<span>Fragmentos de Memória</span><span class="memory-count">${player.unlockedMemories.size} / ${MEMORY_FRAGMENTS.length} Relembrados</span>`;
      body.appendChild(memHeader);

      const memGrid = document.createElement('div');
      memGrid.className = 'memory-grid';

      for (const mem of MEMORY_FRAGMENTS) {
        const unlocked = player.unlockedMemories.has(mem.id);
        const eligible =
          !unlocked &&
          mem.isEligible({
            openedChests: player.openedChests,
            cascaBlessing: player.cascaBlessing,
            defeatedBosses: player.defeatedBosses,
            totalChests,
          });

        const mCard = document.createElement('div');
        mCard.className = `memory-card ${unlocked ? 'unlocked' : eligible ? 'ready' : 'locked'}`;
        mCard.innerHTML = `
          <div class="memory-card-top">
            <div class="memory-card-title">${mem.title}</div>
            <div class="memory-card-era">${mem.era}</div>
          </div>
          <div class="service-card-lore">${unlocked || eligible ? mem.quote : `Requisito: ${mem.unlockHint}`}</div>
          <div class="service-card-effect">${mem.bonusText}</div>
        `;

        const mBtn = document.createElement('button');
        mBtn.className = `gothic-btn ${eligible ? 'primary' : ''}`;
        mBtn.disabled = !eligible;
        mBtn.textContent = unlocked
          ? 'Memória Relembrada'
          : eligible
            ? 'Relembrar com Casca'
            : 'Memória Adormecida';
        mBtn.onclick = () => {
          actions.onUnlockMemory(mem.id);
          reopen();
        };
        mCard.appendChild(mBtn);
        memGrid.appendChild(mCard);
      }
      body.appendChild(memGrid);
    }

    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    footer.innerHTML = `<span style="color:#938a7f;font-size:12.5px;">Pressione <strong>ESC</strong> para encerrar • <strong>I</strong> abre o Inventário.</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'gothic-btn';
    closeBtn.textContent = 'Fechar';
    closeBtn.onclick = () => {
      this.close();
      actions.onClose();
    };
    footer.appendChild(closeBtn);

    modal.append(header, body, footer);
    backdrop.appendChild(modal);
    this.uiRoot.appendChild(backdrop);
    this.el = backdrop;
  }

  openChestReward(
    chest: LoreChest,
    player: Player,
    bonusGear: GearItem,
    goldGained: number,
    onClose: () => void
  ): void {
    this.close();
    const item = LORE_ITEMS[chest.rewardItem];
    const lvl = Math.max(1, player.getItemLevel(chest.rewardItem));
    const iconSrc = this.assets.get(getItemIconKey(chest.rewardItem, lvl))?.src ?? '';
    const gearIconSrc = this.assets.get(bonusGear.iconKey)?.src ?? '';
    const gearPills = formatGearStats(bonusGear.stats)
      .map((s) => `<span class="stat-pill">${s}</span>`)
      .join('');

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const modal = document.createElement('div');
    modal.className = 'gothic-modal';
    modal.style.maxWidth = '600px';

    modal.innerHTML = `
      <div class="modal-header">
        <div class="modal-portrait"><img src="${iconSrc}" alt="${item.name}" /></div>
        <div class="modal-title-group">
          <div class="modal-subtitle">Baú Descoberto • ${chest.locationName}</div>
          <h2>${getItemStageName(chest.rewardItem, lvl)}</h2>
        </div>
      </div>
      <div class="modal-body">
        <blockquote class="dialogue-quote">“${item.lore}”</blockquote>
        <div style="font-size:14px;color:#ebe2d3;line-height:1.45;">
          ${item.functionText}
        </div>
        <div class="service-card gear-card rarity-${bonusGear.rarity}">
          <div class="service-card-head">
            <div class="service-card-icon"><img src="${gearIconSrc}" alt="${bonusGear.name}" /></div>
            <div>
              <div class="inv-slot-tag">Equipamento Encontrado (${SLOT_LABELS[bonusGear.slot]}) • <span style="color:${RARITY_COLORS[bonusGear.rarity]}">${RARITY_LABELS[bonusGear.rarity]}</span></div>
              <div class="service-card-title" style="color:${RARITY_COLORS[bonusGear.rarity]}">${bonusGear.name}</div>
            </div>
          </div>
          <div class="stat-pill-row">${gearPills}</div>
          <div class="service-card-effect">Enviado para o seu <strong>Inventário [I]</strong> (valor de venda: ${getSellPrice(bonusGear)} Ouro).</div>
        </div>
        <div style="color:#e8cfa0;font-family:var(--font-display);letter-spacing:0.8px;font-size:14px;">
          + ${goldGained} Moedas de Ouro encontradas no baú
        </div>
      </div>
    `;

    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    footer.innerHTML = `<span style="color:#938a7f;font-size:12.5px;">Abra o Inventário [I] para equipar ou vender.</span>`;
    const btn = document.createElement('button');
    btn.className = 'gothic-btn primary';
    btn.textContent = 'Coletar Saque [ESC]';
    btn.onclick = () => {
      this.close();
      onClose();
    };
    footer.appendChild(btn);
    modal.appendChild(footer);

    backdrop.appendChild(modal);
    this.uiRoot.appendChild(backdrop);
    this.el = backdrop;
  }

  openAltarLore(onClose: () => void): void {
    this.close();
    const altarSrc = this.assets.get('prop_altar')?.src ?? '';
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const modal = document.createElement('div');
    modal.className = 'gothic-modal';
    modal.style.maxWidth = '540px';
    modal.innerHTML = `
      <div class="modal-header">
        <div class="modal-portrait"><img src="${altarSrc}" alt="Altar" /></div>
        <div class="modal-title-group">
          <div class="modal-subtitle">Relíquia Antiga da Floresta</div>
          <h2>Altar de Sacrifício</h2>
        </div>
      </div>
      <div class="modal-body">
        <blockquote class="dialogue-quote">
          “A Marca pulsa em silêncio diante das velas antigas... Enquanto a aura dos elfos proteger este vale, os espíritos da noite hesitam em cruzar o riacho.”
        </blockquote>
        <div style="font-size:14px;color:#b8ad9b;line-height:1.45;">
          Em futuras fases de combate, altares como este poderão invocar provações de elite em troca de equipamentos raros. Por ora, o Vale de Godo permanece uma Zona Segura.
        </div>
      </div>
    `;
    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    const btn = document.createElement('button');
    btn.className = 'gothic-btn';
    btn.textContent = 'Afastar-se [ESC]';
    btn.onclick = () => {
      this.close();
      onClose();
    };
    footer.appendChild(btn);
    modal.appendChild(footer);
    backdrop.appendChild(modal);
    this.uiRoot.appendChild(backdrop);
    this.el = backdrop;
  }
}
