import { ITEM_ORDER, LORE_ITEMS, getItemIconKey, getItemStageName } from '../data/items';
import { AssetManager } from '../engine/AssetManager';
import { VirtualStickState } from '../engine/Input';
import { PassiveNpcEntity } from '../gameplay/PassiveNPC';
import { Player } from '../gameplay/Player';
import { ForgeMap, ZoneLabel } from '../world/ForgeMap';
import { WorldInteractables } from '../world/Interactables';

export interface HudCallbacks {
  onOpenWorldMap: () => void;
  onToggleMute: () => boolean;
  onTriggerRoll: () => void;
  onTriggerSlash: () => void;
  onTriggerCannon: () => void;
  onTriggerCrossbow: () => void;
  onTriggerRage: () => void;
  onTriggerInteract: () => void;
}

export class HudManager {
  private equipBar: HTMLDivElement;
  private topRight: HTMLDivElement;
  private bottomControls: HTMLDivElement;
  private toastStack: HTMLDivElement;
  private tooltip: HTMLDivElement;
  private muteBtn: HTMLButtonElement;

  private lastEquipSignature = '';

  constructor(
    private uiRoot: HTMLElement,
    private assets: AssetManager,
    private callbacks: HudCallbacks
  ) {
    // Top Equipment Slots Bar
    this.equipBar = document.createElement('div');
    this.equipBar.className = 'hud-equip-bar';
    this.uiRoot.appendChild(this.equipBar);

    // Top-right Utility Pills
    this.topRight = document.createElement('div');
    this.topRight.className = 'hud-top-right';
    const mapBtn = document.createElement('button');
    mapBtn.className = 'hud-pill-btn';
    mapBtn.textContent = 'Mapa de Midland [M]';
    mapBtn.onclick = () => this.callbacks.onOpenWorldMap();

    this.muteBtn = document.createElement('button');
    this.muteBtn.className = 'hud-pill-btn';
    this.muteBtn.textContent = 'Som: ON';
    this.muteBtn.onclick = () => {
      const muted = this.callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? 'Som: OFF' : 'Som: ON';
    };
    this.topRight.append(mapBtn, this.muteBtn);
    this.uiRoot.appendChild(this.topRight);

    // Bottom-right Skill & Control Buttons (clickable + keyboard hints)
    this.bottomControls = document.createElement('div');
    this.bottomControls.className = 'hud-bottom-controls';
    const bar = document.createElement('div');
    bar.className = 'controls-bar';

    const buttons: Array<[string, string, () => void]> = [
      ['E', 'Interagir', () => this.callbacks.onTriggerInteract()],
      ['Espaço', 'Rolar', () => this.callbacks.onTriggerRoll()],
      ['J / Click', 'Corte', () => this.callbacks.onTriggerSlash()],
      ['C / Dir', 'Canhão', () => this.callbacks.onTriggerCannon()],
      ['K', 'Besta', () => this.callbacks.onTriggerCrossbow()],
      ['Q', 'Fúria', () => this.callbacks.onTriggerRage()],
    ];
    for (const [keyLabel, name, handler] of buttons) {
      const b = document.createElement('button');
      b.className = 'skill-btn';
      b.innerHTML = `<kbd>${keyLabel}</kbd><span>${name}</span>`;
      b.onclick = (e) => {
        e.stopPropagation();
        handler();
      };
      bar.appendChild(b);
    }
    this.bottomControls.appendChild(bar);
    this.uiRoot.appendChild(this.bottomControls);

    // Toast Notification Stack
    this.toastStack = document.createElement('div');
    this.toastStack.className = 'toast-stack';
    this.uiRoot.appendChild(this.toastStack);

    // Hover Tooltip
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'equip-tooltip';
    this.tooltip.style.display = 'none';
    this.uiRoot.appendChild(this.tooltip);
  }

  setVisible(visible: boolean): void {
    const val = visible ? '' : 'none';
    this.equipBar.style.display = val;
    this.topRight.style.display = val;
    this.bottomControls.style.display = val;
    if (!visible) this.tooltip.style.display = 'none';
  }

  showToast(message: string): void {
    const el = document.createElement('div');
    el.className = 'toast-msg';
    el.textContent = message;
    this.toastStack.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 0.35s ease';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 360);
    }, 2600);
  }

  syncDom(player: Player): void {
    const sig = ITEM_ORDER.map((id) => `${id}:${player.getItemLevel(id)}`).join('|');
    if (sig === this.lastEquipSignature) return;
    this.lastEquipSignature = sig;

    this.equipBar.innerHTML = '';
    for (const id of ITEM_ORDER) {
      const lvl = player.getItemLevel(id);
      const def = LORE_ITEMS[id];
      const iconKey = getItemIconKey(id, Math.max(1, lvl));
      const asset = this.assets.get(iconKey);

      const slot = document.createElement('div');
      slot.className = `equip-slot ${lvl > 0 ? 'owned' : 'locked'}`;
      if (asset) {
        const img = document.createElement('img');
        img.src = asset.src;
        img.alt = def.name;
        slot.appendChild(img);
      }
      if (lvl > 0) {
        const badge = document.createElement('span');
        badge.className = 'equip-lvl';
        badge.textContent = `N${lvl}`;
        slot.appendChild(badge);
      }

      slot.addEventListener('mouseenter', (ev) => {
        const stageName = lvl > 0 ? getItemStageName(id, lvl) : `${def.name} (Não obtido)`;
        this.tooltip.innerHTML = `
          <h4>${stageName}${lvl > 0 ? ` — Nv.${lvl}/${def.maxLevel}` : ''}</h4>
          <div class="tt-lore">“${def.lore}”</div>
          <div class="tt-eff">${def.functionText}</div>
        `;
        this.tooltip.style.display = 'block';
        const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
        this.tooltip.style.left = `${Math.min(window.innerWidth - 315, Math.max(12, rect.left - 80))}px`;
        this.tooltip.style.top = `${rect.bottom + 8}px`;
      });
      slot.addEventListener('mouseleave', () => {
        this.tooltip.style.display = 'none';
      });
      this.equipBar.appendChild(slot);
    }
  }

  renderCanvasHud(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    player: Player,
    zone: ZoneLabel,
    map: ForgeMap,
    npcs: PassiveNpcEntity[],
    interactables: WorldInteractables,
    activePrompt: string | null,
    stick: VirtualStickState,
    nowSec: number
  ): void {
    ctx.save();

    // 1. TOP-LEFT: Path of Exile / Berserk Gothic Health, Rage & Gold Panel
    const px = 16;
    const py = 14;
    const hpRatio = Math.max(0, Math.min(1, player.hp / player.maxHp));
    const rageRatio =
      player.rageActiveTimer > 0
        ? Math.min(1, player.rageActiveTimer / player.getEffectiveRageDuration())
        : player.rage / player.maxRage;

    // Dark iron backdrop (expanded slightly to include Sanity readout)
    ctx.fillStyle = 'rgba(11, 11, 15, 0.84)';
    ctx.strokeStyle = '#6b563e';
    ctx.lineWidth = 1.5;
    ctx.fillRect(px, py, 286, 104);
    ctx.strokeRect(px, py, 286, 104);

    // Draw restored Skull Crest & Bars Frame scaled cleanly, with live bar fill overlays
    const barAsset = this.assets.get('hud_barra_vida');
    if (barAsset) {
      ctx.drawImage(barAsset.image, px + 8, py + 8, 178, 72);
    }

    // Dynamic HP fill over the upper bar track
    const hpTrackX = px + 60;
    const hpTrackY = py + 24;
    const hpTrackW = 114;
    const hpTrackH = 14;
    ctx.fillStyle = '#180c0d';
    ctx.fillRect(hpTrackX, hpTrackY, hpTrackW, hpTrackH);
    const hpGrad = ctx.createLinearGradient(hpTrackX, hpTrackY, hpTrackX, hpTrackY + hpTrackH);
    hpGrad.addColorStop(0, '#d92b35');
    hpGrad.addColorStop(1, '#750e15');
    ctx.fillStyle = hpGrad;
    ctx.fillRect(hpTrackX, hpTrackY, Math.round(hpTrackW * hpRatio), hpTrackH);

    // Dynamic Berserker Rage fill over lower bar track
    const rTrackX = px + 60;
    const rTrackY = py + 47;
    const rTrackW = 94;
    const rTrackH = 10;
    ctx.fillStyle = '#16110e';
    ctx.fillRect(rTrackX, rTrackY, rTrackW, rTrackH);
    ctx.fillStyle = player.rageActiveTimer > 0 ? '#ff3c3c' : '#e09a2b';
    ctx.fillRect(rTrackX, rTrackY, Math.round(rTrackW * rageRatio), rTrackH);

    // Sanity bar cleanly tucked under the skull crest frame
    const sanRatio = Math.max(0, Math.min(1, player.getSanityRatio()));
    const sanCritical = sanRatio < 0.25;
    const sTrackX = px + 14;
    const sTrackY = py + 84;
    const sTrackW = 166;
    const sTrackH = 9;
    ctx.fillStyle = '#12131c';
    ctx.fillRect(sTrackX, sTrackY, sTrackW, sTrackH);
    ctx.fillStyle = sanCritical
      ? Math.sin(nowSec * 10) > 0
        ? '#e03142'
        : '#7d1824'
      : player.cascaBlessing
        ? '#c9a4e6'
        : '#7ba6cc';
    ctx.fillRect(sTrackX, sTrackY, Math.round(sTrackW * sanRatio), sTrackH);
    ctx.strokeStyle = sanCritical ? 'rgba(224, 56, 72, 0.85)' : 'rgba(130, 108, 80, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sTrackX, sTrackY, sTrackW, sTrackH);

    // Numeric HP / Level / Sanity / Gold stats on right side of panel
    ctx.font = '700 12px Cinzel, Georgia, serif';
    ctx.fillStyle = '#f2e6cf';
    ctx.textAlign = 'left';
    ctx.fillText(`NV. ${player.level}`, px + 194, py + 23);

    ctx.font = '600 12px "Crimson Text", Georgia, serif';
    ctx.fillStyle = '#f0a6a6';
    ctx.fillText(`HP ${Math.round(player.hp)}/${player.maxHp}`, px + 194, py + 39);

    ctx.fillStyle = player.rageActiveTimer > 0 ? '#ff6969' : '#e5b967';
    ctx.fillText(
      player.rageActiveTimer > 0
        ? `FÚRIA ${player.rageActiveTimer.toFixed(1)}s`
        : `FÚRIA ${Math.round(player.rage)}%`,
      px + 194,
      py + 55
    );

    ctx.fillStyle = sanCritical ? '#ff5468' : player.cascaBlessing ? '#dfbeff' : '#9cc3e6';
    ctx.fillText(
      sanCritical
        ? `SAN ${Math.round(player.sanity)}! BESTA`
        : `SAN ${Math.round(player.sanity)}/${player.maxSanity}${player.cascaBlessing ? ' ★' : ''}`,
      px + 194,
      py + 71
    );

    // Gold coin icon + count
    const coinAsset = this.assets.get('drop_moedas');
    if (coinAsset) {
      ctx.drawImage(coinAsset.image, px + 192, py + 79, 17, 17);
    }
    ctx.font = '700 13px Cinzel, Georgia, serif';
    ctx.fillStyle = '#f3cd70';
    ctx.fillText(`${player.gold}`, px + 213, py + 92);

    // Active status emblems beside HP panel (Behelit / Brand of Sacrifice)
    let badgeX = px + 294;
    if (player.getItemLevel('brand_pendant') > 0) {
      const b = this.assets.get('hud_sangramento');
      if (b) {
        ctx.drawImage(b.image, badgeX, py + 8, 34, 38);
        badgeX += 40;
      }
    }
    if (player.getItemLevel('behelit') > 0) {
      const bh = this.assets.get('hud_behelit');
      if (bh) {
        ctx.drawImage(bh.image, badgeX, py + 8, 32, 38);
      }
    }

    // 2. ZONE BANNER (Below HP panel)
    ctx.fillStyle = 'rgba(11, 11, 15, 0.72)';
    ctx.fillRect(px, py + 110, 286, 38);
    ctx.strokeStyle = 'rgba(130, 102, 68, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py + 110, 286, 38);
    ctx.font = '700 11px Cinzel, Georgia, serif';
    ctx.fillStyle = '#d6ad60';
    ctx.fillText(zone.name, px + 10, py + 126);
    ctx.font = '600 11px "Crimson Text", Georgia, serif';
    ctx.fillStyle = '#a59c8d';
    ctx.fillText(zone.subtitle, px + 10, py + 141);

    // 3. TRAINING DUMMY LIVE DPS READOUT (appears cleanly if player is testing near yard)
    const dummyDps = interactables.getDummyDps(nowSec);
    if (dummyDps > 0 || interactables.dummy.maxCrit > 0) {
      const distDummy = Math.hypot(
        player.x - interactables.dummy.x,
        player.y - interactables.dummy.y
      );
      if (distDummy < 420) {
        const dx = viewportW - 210;
        const dy = 56;
        ctx.fillStyle = 'rgba(12, 12, 16, 0.82)';
        ctx.strokeStyle = '#6b563e';
        ctx.fillRect(dx, dy, 194, 52);
        ctx.strokeRect(dx, dy, 194, 52);
        ctx.font = '700 11px Cinzel, Georgia, serif';
        ctx.fillStyle = '#d6ad60';
        ctx.fillText('PÁTIO DE TREINO', dx + 10, dy + 17);
        ctx.font = '600 13px "Crimson Text", Georgia, serif';
        ctx.fillStyle = '#f2e8d5';
        ctx.fillText(
          `DPS: ${dummyDps}   |   Crít. Máx: ${interactables.dummy.maxCrit}`,
          dx + 10,
          dy + 38
        );
      }
    }

    // 4. BOTTOM-LEFT: Compact Safe Zone Minimap
    const mmW = 168;
    const mmH = 118;
    const mmX = 16;
    const mmY = viewportH - mmH - 22;
    ctx.fillStyle = 'rgba(9, 10, 14, 0.86)';
    ctx.strokeStyle = '#735c42';
    ctx.lineWidth = 1.5;
    ctx.fillRect(mmX, mmY, mmW, mmH);
    ctx.strokeRect(mmX, mmY, mmW, mmH);

    const sx = mmW / map.width;
    const sy = mmH / map.height;

    // Stream line on minimap (dynamic from ForgeMap)
    ctx.strokeStyle = 'rgba(54, 98, 122, 0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mmX + map.getStreamCenterX(0) * sx, mmY);
    ctx.lineTo(mmX + map.getStreamCenterX(map.height) * sx, mmY + mmH);
    ctx.stroke();

    // Unopened chests (amber diamonds)
    for (const c of interactables.chests) {
      if (c.state === 'opened') continue;
      ctx.fillStyle = '#f5b942';
      ctx.fillRect(mmX + c.x * sx - 2.5, mmY + c.y * sy - 2.5, 5, 5);
    }

    // Midland Exit portal (crimson dot — dynamic from shrine)
    const midlandShrine = interactables.shrines.find((s) => s.id === 'midland_exit');
    if (midlandShrine) {
      ctx.fillStyle = '#df2c35';
      ctx.beginPath();
      ctx.arc(mmX + midlandShrine.x * sx, mmY + midlandShrine.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Passive Helper NPCs (emerald/cyan/rose dots + gold ring on Casca when a Memory is ready)
    const readyMemories = player.getReadyMemoryCount(interactables.chests.length);
    for (const n of npcs) {
      ctx.fillStyle = n.id === 'puck' ? '#7ce8ff' : n.id === 'casca' ? '#e8a8d0' : '#7ae393';
      ctx.beginPath();
      ctx.arc(mmX + n.x * sx, mmY + n.y * sy, 3, 0, Math.PI * 2);
      ctx.fill();
      if (n.id === 'casca' && readyMemories > 0) {
        ctx.strokeStyle = '#ffd97a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(mmX + n.x * sx, mmY + n.y * sy, 5.2 + Math.sin(nowSec * 5) * 1.1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Guts player dot (bright white with red ring)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mmX + player.x * sx, mmY + player.y * sy, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0323a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '700 9px Cinzel, Georgia, serif';
    ctx.fillStyle = '#b9ab94';
    ctx.fillText('VALE DE GODO', mmX + 6, mmY + 12);

    // 5. CONTEXTUAL INTERACTION PROMPT (Bottom Center)
    if (activePrompt) {
      ctx.font = '700 14px Cinzel, Georgia, serif';
      const tw = ctx.measureText(activePrompt).width + 34;
      const bx = viewportW / 2 - tw / 2;
      const by = viewportH - 70;
      ctx.fillStyle = 'rgba(13, 12, 16, 0.92)';
      ctx.strokeStyle = '#d6ad60';
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, tw, 34);
      ctx.strokeRect(bx, by, tw, 34);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffefd0';
      ctx.fillText(activePrompt, viewportW / 2, by + 22);
      ctx.textAlign = 'left';
    }

    // 6. BOTTOM FULL-WIDTH GLOWING PURPLE EXP BAR
    const expH = 8;
    const expY = viewportH - expH;
    const expRatio = Math.max(0, Math.min(1, player.exp / player.expToNext));
    ctx.fillStyle = '#120e17';
    ctx.fillRect(0, expY, viewportW, expH);
    const expGrad = ctx.createLinearGradient(0, expY, viewportW * expRatio, expY);
    expGrad.addColorStop(0, '#5a1e8c');
    expGrad.addColorStop(1, '#b64eff');
    ctx.fillStyle = expGrad;
    ctx.fillRect(0, expY, Math.round(viewportW * expRatio), expH);
    ctx.fillStyle = 'rgba(220, 175, 255, 0.45)';
    ctx.fillRect(0, expY, Math.round(viewportW * expRatio), 2);

    // 7. VIRTUAL TOUCH JOYSTICK (when active on touch screens)
    if (stick.active) {
      ctx.strokeStyle = 'rgba(214, 173, 96, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(stick.originX, stick.originY, 54, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(214, 173, 96, 0.45)';
      ctx.beginPath();
      ctx.arc(stick.currX, stick.currY, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
