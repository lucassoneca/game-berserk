import { ItemId, LORE_ITEMS, getItemIconKey, getItemStageName } from '../data/items';
import { MEMORY_FRAGMENTS, MemoryId } from '../data/memories';
import { NPCS, NpcId } from '../data/npcs';
import { AssetManager } from '../engine/AssetManager';
import { Player } from '../gameplay/Player';
import { LoreChest } from '../world/Interactables';

export interface ModalActions {
  onUpgradeItem: (id: ItemId, cost: number) => void;
  onRestAndHeal: () => void;
  onTogglePuckFollow: () => void;
  onSaveGame: () => void;
  onCalmWithCasca: () => void;
  onReceiveCascaBlessing: () => void;
  onUnlockMemory: (id: MemoryId) => void;
  onClose: () => void;
}

export class NpcDialogModal {
  private el: HTMLDivElement | null = null;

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

  openNpc(npcId: NpcId, player: Player, actions: ModalActions, totalChests: number): void {
    const def = NPCS.find((n) => n.id === npcId);
    if (!def) return;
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

    const header = document.createElement('div');
    header.className = 'modal-header';
    header.innerHTML = `
      <div class="modal-portrait"><img src="${portraitSrc}" alt="${def.name}" /></div>
      <div class="modal-title-group">
        <h2>${def.name}</h2>
        <div class="modal-subtitle">${def.role}</div>
      </div>
      <div style="text-align:right;font-family:Cinzel,serif;color:#f3cd70;font-size:14px;">
        Ouro: <strong>${player.gold}</strong>
      </div>
    `;

    const body = document.createElement('div');
    body.className = 'modal-body';

    const quote = document.createElement('blockquote');
    quote.className = 'dialogue-quote';
    quote.textContent = def.greeting;
    body.appendChild(quote);

    const grid = document.createElement('div');
    grid.className = 'service-grid';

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
        ? 'Forjado ao Máximo'
        : curLvl === 0
          ? `Forjar / Obter (${cost} Ouro)`
          : `Aprimorar (${cost} Ouro)`;
      btn.onclick = () => {
        actions.onUpgradeItem(itemId, cost);
        this.openNpc(npcId, player, actions, totalChests);
      };
      card.appendChild(btn);
      return card;
    };

    if (npcId === 'godo') {
      grid.append(buildUpgradeCard('dragon_slayer'), buildUpgradeCard('whetstone'));
    } else if (npcId === 'rickert') {
      grid.append(
        buildUpgradeCard('iron_arm'),
        buildUpgradeCard('crossbow_knives'),
        buildUpgradeCard('black_cloak')
      );
    } else if (npcId === 'erica') {
      const elixirSrc = this.assets.get('drop_elixir')?.src ?? '';
      const restCard = document.createElement('div');
      restCard.className = 'service-card';
      restCard.innerHTML = `
        <div class="service-card-head">
          <div class="service-card-icon"><img src="${elixirSrc}" alt="Descanso" /></div>
          <div>
            <div class="service-card-title">Descansar junto à Forja</div>
            <div class="service-card-lvl">Gratuito • Zona Segura</div>
          </div>
        </div>
        <div class="service-card-effect">Restaura 100% de Vida, enche a barra de Fúria Berserker para treino e oferece um Elixir de Vida fresco.</div>
      `;
      const restBtn = document.createElement('button');
      restBtn.className = 'gothic-btn primary';
      restBtn.textContent = 'Descansar e Curar';
      restBtn.onclick = () => {
        actions.onRestAndHeal();
        this.openNpc(npcId, player, actions, totalChests);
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
        <div class="service-card-effect">Salva seu ouro, nível, baús abertos e todas as melhorias feitas no Vilarejo das Fadas.</div>
      `;
      const saveBtn = document.createElement('button');
      saveBtn.className = 'gothic-btn';
      saveBtn.textContent = 'Salvar Progresso';
      saveBtn.onclick = () => actions.onSaveGame();
      saveCard.appendChild(saveBtn);

      grid.append(restCard, saveCard);
    } else if (npcId === 'puck') {
      grid.appendChild(buildUpgradeCard('elf_dust'));

      const compCard = document.createElement('div');
      compCard.className = 'service-card';
      compCard.innerHTML = `
        <div class="service-card-head">
          <div class="service-card-icon"><img src="${portraitSrc}" alt="Puck" /></div>
          <div>
            <div class="service-card-title">Companheiro de Exploração</div>
            <div class="service-card-lvl">${player.puckFollowing ? 'Seguindo Guts' : 'Aguardando no Santuário'}</div>
          </div>
        </div>
        <div class="service-card-effect">
          Baús descobertos no vale: <strong>${player.openedChests.size} / ${totalChests}</strong>.<br/>
          Dica: Quebre os carrinhos de guerra na mina e na estrada para juntar ouro extra!
        </div>
      `;
      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'gothic-btn primary';
      toggleBtn.textContent = player.puckFollowing ? 'Aguardar no Santuário' : 'Seguir Guts pelo Vale';
      toggleBtn.onclick = () => {
        actions.onTogglePuckFollow();
        this.openNpc(npcId, player, actions, totalChests);
      };
      compCard.appendChild(toggleBtn);
      grid.appendChild(compCard);
    } else if (npcId === 'casca') {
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
        this.openNpc(npcId, player, actions, totalChests);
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
        this.openNpc(npcId, player, actions, totalChests);
      };
      blessCard.appendChild(blessBtn);

      grid.append(calmCard, blessCard);
    }

    body.appendChild(grid);

    // Fragmentos de Memória do Bando do Falcão (Casca exclusive progression)
    if (npcId === 'casca') {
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
            level: player.level,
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
          this.openNpc(npcId, player, actions, totalChests);
        };
        mCard.appendChild(mBtn);
        memGrid.appendChild(mCard);
      }
      body.appendChild(memGrid);
    }

    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    footer.innerHTML = `<span style="color:#9e9688;font-size:13px;">Pressione <strong>ESC</strong> para encerrar a conversa.</span>`;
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

  openChestReward(chest: LoreChest, player: Player, onClose: () => void): void {
    this.close();
    const item = LORE_ITEMS[chest.rewardItem];
    const lvl = Math.max(1, player.getItemLevel(chest.rewardItem));
    const iconSrc = this.assets.get(getItemIconKey(chest.rewardItem, lvl))?.src ?? '';
    const bannerSrc = this.assets.get('hud_level_up')?.src ?? '';

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const modal = document.createElement('div');
    modal.className = 'gothic-modal';
    modal.style.maxWidth = '560px';

    modal.innerHTML = `
      <div class="modal-header">
        <div class="modal-portrait"><img src="${iconSrc}" alt="${item.name}" /></div>
        <div class="modal-title-group">
          <div class="modal-subtitle">Baú Descoberto • ${chest.locationName}</div>
          <h2>${getItemStageName(chest.rewardItem, lvl)}</h2>
        </div>
        ${bannerSrc ? `<img src="${bannerSrc}" alt="Relíquia" style="height:44px;object-fit:contain;" />` : ''}
      </div>
      <div class="modal-body">
        <blockquote class="dialogue-quote">“${item.lore}”</blockquote>
        <div style="font-size:16px;color:#f2e7d3;line-height:1.45;">
          ${item.functionText}
        </div>
        <div style="color:#f3cd70;font-family:Cinzel,serif;font-size:14px;">
          + ${chest.rewardGold} Moedas de Ouro encontradas no baú!
        </div>
      </div>
    `;

    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    footer.innerHTML = `<span style="color:#9e9688;font-size:13px;">Equipado automaticamente no seu arsenal.</span>`;
    const btn = document.createElement('button');
    btn.className = 'gothic-btn primary';
    btn.textContent = 'Equipar Relíquia [ESC]';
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
          “A Marca pulsa em silêncio diante das velas antigas... Enquanto a forja de Godo arder nestas montanhas, os espíritos da noite hesitam em cruzar o vale.”
        </blockquote>
        <div style="font-size:15px;color:#b8ad9b;">
          Em futuras fases de combate, altares como este poderão invocar provações de elite em troca de grandes recompensas. Por ora, a Casa do Ferreiro permanece uma Zona Segura.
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
