import {
  GearItem,
  GearSlot,
  RARITY_COLORS,
  RARITY_LABELS,
  SLOT_LABELS,
  formatGearStats,
  getSellPrice,
} from '../data/equipment';
import { AssetManager } from '../engine/AssetManager';
import { Player } from '../gameplay/Player';
import { BRAND_SVG } from './WorldMapModal';

export interface InventoryActions {
  onEquip: (uid: string) => void;
  onUnequip: (slot: GearSlot) => void;
  onSell: (uid: string) => void;
  onClose: () => void;
}

export class InventoryModal {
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

  open(player: Player, actions: InventoryActions): void {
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
    modal.className = 'gothic-modal inventory-modal';

    const coinSrc = this.assets.get('drop_moedas')?.src ?? '';
    const header = document.createElement('div');
    header.className = 'modal-header';
    header.innerHTML = `
      <div class="world-map-title-wrap">
        ${BRAND_SVG}
        <div class="modal-title-group">
          <h2>Inventário & Arsenal</h2>
          <div class="modal-subtitle">Equipamentos com atributos únicos • Venda vale 60% do valor</div>
        </div>
      </div>
      <div class="modal-gold-pill">
        ${coinSrc ? `<img src="${coinSrc}" alt="Ouro" style="width:16px;height:16px;object-fit:contain;" />` : ''}
        <span>${player.gold}</span>
      </div>
    `;

    const body = document.createElement('div');
    body.className = 'modal-body inventory-layout';

    // ================= LEFT COLUMN: STATS + EQUIPPED SLOTS =================
    const leftCol = document.createElement('div');
    leftCol.className = 'inv-left';

    const statsBox = document.createElement('div');
    statsBox.className = 'inv-stats-panel';
    statsBox.innerHTML = `
      <div class="inv-section-label">Atributos de Guts</div>
      <div class="inv-stat-grid">
        <div class="inv-stat"><span>ATQ Espada</span><strong>${player.getSwordDamage()}</strong></div>
        <div class="inv-stat"><span>DEF (${player.getDamageReductionPct()}%)</span><strong>${player.getDefense()}</strong></div>
        <div class="inv-stat"><span>Vida Máx.</span><strong>${player.maxHp}</strong></div>
        <div class="inv-stat"><span>Crítico</span><strong>${Math.round(player.getCritChance() * 100)}%</strong></div>
        <div class="inv-stat"><span>Canhão</span><strong>${player.getCannonDamage()}</strong></div>
        <div class="inv-stat"><span>Besta</span><strong>${player.getCrossbowDamage()} ×${player.getCrossbowVolleyCount()}</strong></div>
        <div class="inv-stat ammo"><span>Balas Canhão</span><strong>${player.cannonAmmo}</strong></div>
        <div class="inv-stat ammo"><span>Flechas / Virotes</span><strong>${player.crossbowAmmo}</strong></div>
      </div>
    `;
    leftCol.appendChild(statsBox);

    const equipLabel = document.createElement('div');
    equipLabel.className = 'inv-section-label';
    equipLabel.textContent = 'Equipado';
    leftCol.appendChild(equipLabel);

    const slotsOrder: GearSlot[] = ['weapon', 'armor', 'cannon', 'crossbow'];
    const equipList = document.createElement('div');
    equipList.className = 'inv-equip-list';

    for (const slot of slotsOrder) {
      const item = player.equipped[slot];
      const row = document.createElement('div');
      row.className = `inv-slot-card ${item ? `rarity-${item.rarity}` : 'empty'}`;

      if (!item) {
        row.innerHTML = `
          <div class="inv-slot-empty">
            <span class="inv-slot-tag">${SLOT_LABELS[slot]}</span>
            <span class="inv-slot-none">Nenhum item equipado</span>
          </div>
        `;
      } else {
        const iconSrc = this.assets.get(item.iconKey)?.src ?? '';
        const pills = formatGearStats(item.stats)
          .map((s) => `<span class="stat-pill">${s}</span>`)
          .join('');
        row.innerHTML = `
          <div class="service-card-head">
            <div class="service-card-icon"><img src="${iconSrc}" alt="${item.name}" /></div>
            <div style="flex:1;min-width:0;">
              <div class="inv-slot-tag">${SLOT_LABELS[slot]} • <span style="color:${RARITY_COLORS[item.rarity]}">${RARITY_LABELS[item.rarity]}</span></div>
              <div class="service-card-title" style="color:${RARITY_COLORS[item.rarity]}">${item.name}</div>
            </div>
          </div>
          <div class="stat-pill-row">${pills}</div>
        `;
        const unequipBtn = document.createElement('button');
        unequipBtn.className = 'gothic-btn compact';
        unequipBtn.textContent = 'Desequipar';
        unequipBtn.onclick = () => {
          actions.onUnequip(slot);
          this.open(player, actions);
        };
        row.appendChild(unequipBtn);
      }
      equipList.appendChild(row);
    }
    leftCol.appendChild(equipList);

    // ================= RIGHT COLUMN: BACKPACK =================
    const rightCol = document.createElement('div');
    rightCol.className = 'inv-right';

    const bagHeader = document.createElement('div');
    bagHeader.className = 'inv-section-label';
    bagHeader.innerHTML = `<span>Mochila (${player.inventory.length} ${player.inventory.length === 1 ? 'item' : 'itens'})</span>`;
    rightCol.appendChild(bagHeader);

    if (player.inventory.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'inv-empty-bag';
      empty.innerHTML = `
        Sua mochila está vazia.<br/>
        <span>Compre espadas e armaduras com <strong>Godo</strong> ou canhões, bestas e munições com <strong>Rickert</strong>, ou abra baús pelo vale.</span>
      `;
      rightCol.appendChild(empty);
    } else {
      const bagGrid = document.createElement('div');
      bagGrid.className = 'inv-bag-grid';
      for (const item of player.inventory) {
        bagGrid.appendChild(this.buildBackpackCard(item, player, actions));
      }
      rightCol.appendChild(bagGrid);
    }

    body.append(leftCol, rightCol);

    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    footer.innerHTML = `<span style="color:#938a7f;font-size:12.5px;">Pressione <strong>I</strong> ou <strong>ESC</strong> para fechar. Cada item possui atributos rolados aleatoriamente.</span>`;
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

  private buildBackpackCard(
    item: GearItem,
    player: Player,
    actions: InventoryActions
  ): HTMLDivElement {
    const card = document.createElement('div');
    card.className = `service-card gear-card rarity-${item.rarity}`;
    const iconSrc = this.assets.get(item.iconKey)?.src ?? '';
    const sellPrice = getSellPrice(item);
    const pills = formatGearStats(item.stats)
      .map((s) => `<span class="stat-pill">${s}</span>`)
      .join('');

    card.innerHTML = `
      <div class="service-card-head">
        <div class="service-card-icon"><img src="${iconSrc}" alt="${item.name}" /></div>
        <div style="flex:1;min-width:0;">
          <div class="inv-slot-tag">${SLOT_LABELS[item.slot]} • <span style="color:${RARITY_COLORS[item.rarity]}">${RARITY_LABELS[item.rarity]}</span></div>
          <div class="service-card-title" style="color:${RARITY_COLORS[item.rarity]}">${item.name}</div>
        </div>
      </div>
      <div class="stat-pill-row">${pills}</div>
      <div class="service-card-lore">“${item.lore}”</div>
    `;

    const btnRow = document.createElement('div');
    btnRow.className = 'gear-btn-row';

    const equipBtn = document.createElement('button');
    equipBtn.className = 'gothic-btn primary compact';
    equipBtn.textContent = 'Equipar';
    equipBtn.onclick = () => {
      actions.onEquip(item.uid);
      this.open(player, actions);
    };

    const sellBtn = document.createElement('button');
    sellBtn.className = 'gothic-btn compact';
    sellBtn.textContent = `Vender (${sellPrice} Ouro)`;
    sellBtn.title = `60% do valor de compra (${item.buyPrice} Ouro)`;
    sellBtn.onclick = () => {
      actions.onSell(item.uid);
      this.open(player, actions);
    };

    btnRow.append(equipBtn, sellBtn);
    card.appendChild(btnRow);
    return card;
  }
}
