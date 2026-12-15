import { ItemId, LORE_ITEMS, getItemIconKey, getItemStageName } from '../data/items';
import { NPCS, NpcId } from '../data/npcs';
import { AssetManager } from '../engine/AssetManager';
import { Player } from '../gameplay/Player';
import { LoreChest } from '../world/Interactables';

export interface ModalActions {
  onUpgradeItem: (id: ItemId, cost: number) => void;
  onRestAndHeal: () => void;
  onTogglePuckFollow: () => void;
  onSaveGame: () => void;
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
          <div class="service-card-icon"><img src="${this.assets.get('poi_casa_forja_godo')?.src ?? ''}" alt="Salvar" /></div>
          <div>
            <div class="service-card-title">Guardar Equipamentos</div>
            <div class="service-card-lvl">Progresso Local</div>
          </div>
        </div>
        <div class="service-card-effect">Salva seu ouro, nível, baús abertos e todas as melhorias feitas na Casa do Ferreiro.</div>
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
            <div class="service-card-lvl">${player.puckFollowing ? 'Seguindo Guts' : 'Aguardando na Forja'}</div>
          </div>
        </div>
        <div class="service-card-effect">
          Baús descobertos no vale: <strong>${player.openedChests.size} / ${totalChests}</strong>.<br/>
          Dica: Quebre os carrinhos de guerra na mina e na estrada para juntar ouro extra!
        </div>
      `;
      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'gothic-btn primary';
      toggleBtn.textContent = player.puckFollowing ? 'Aguardar na Forja' : 'Seguir Guts pelo Vale';
      toggleBtn.onclick = () => {
        actions.onTogglePuckFollow();
        this.openNpc(npcId, player, actions, totalChests);
      };
      compCard.appendChild(toggleBtn);
      grid.appendChild(compCard);
    }

    body.appendChild(grid);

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
