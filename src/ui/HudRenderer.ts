import { ITEM_ORDER, LORE_ITEMS, getItemIconKey, getItemStageName } from '../data/items';
import { AssetManager } from '../engine/AssetManager';
import { VirtualStickState } from '../engine/Input';
import { PassiveNpcEntity } from '../gameplay/PassiveNPC';
import { Player } from '../gameplay/Player';
import { ForgeMap, ZoneLabel } from '../world/ForgeMap';
import { WorldInteractables } from '../world/Interactables';

export interface HudCallbacks {
  onOpenWorldMap: () => void;
  onOpenInventory: () => void;
  onToggleMute: () => boolean;
  onTriggerRoll: () => void;
  onTriggerSlash: () => void;
  onTriggerCannon: () => void;
  onTriggerCrossbow: () => void;
  onTriggerRage: () => void;
  onTriggerInteract: () => void;
}

const FONT_DISPLAY = 'Marcellus, Georgia, serif';
const FONT_UI = 'Inter, "Segoe UI", Arial, sans-serif';

/**
 * Draw an octagonal forged-iron chamfered rectangle path.
 */
function traceChamferRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: number
): void {
  const c = Math.min(cut, w * 0.4, h * 0.4);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

/**
 * Draw a forged-iron plate with subtle metallic sheen, crimson top accent trim, and corner rivets.
 */
function drawForgedPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut = 8,
  crimsonAccent = true
): void {
  ctx.save();
  traceChamferRect(ctx, x, y, w, h, cut);
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, 'rgba(26, 23, 30, 0.94)');
  bg.addColorStop(1, 'rgba(11, 10, 14, 0.96)');
  ctx.fillStyle = bg;
  ctx.fill();

  // Outer forged iron border
  ctx.strokeStyle = '#6d5c49';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Subtle inner recessed hairline
  traceChamferRect(ctx, x + 2.5, y + 2.5, w - 5, h - 5, Math.max(2, cut - 2));
  ctx.strokeStyle = 'rgba(201, 157, 87, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Thin dried-blood crimson blade accent along the top edge
  if (crimsonAccent) {
    ctx.strokeStyle = 'rgba(217, 43, 53, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + cut + 4, y + 1.2);
    ctx.lineTo(x + w - cut - 4, y + 1.2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw a blade-tapered gauge bar (angled Dragon Slayer tip on right side).
 */
function drawBladeBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  topColor: string,
  botColor: string,
  borderColor = 'rgba(125, 106, 84, 0.55)'
): void {
  const slant = Math.min(6, h * 0.6);
  const clamped = Math.max(0, Math.min(1, ratio));

  const traceTrack = (bw: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + bw, y);
    ctx.lineTo(x + Math.max(0, bw - slant), y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  };

  ctx.save();
  // Recessed dark track
  traceTrack(w);
  ctx.fillStyle = '#0c0b0f';
  ctx.fill();

  if (clamped > 0.005) {
    const fillW = Math.max(slant + 2, w * clamped);
    ctx.save();
    traceTrack(w);
    ctx.clip();
    traceTrack(fillW);
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, botColor);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle top forged sheen highlight
    ctx.fillStyle = 'rgba(255, 245, 228, 0.16)';
    ctx.fillRect(x, y, fillW, Math.max(1.5, h * 0.28));
    ctx.restore();
  }

  traceTrack(w);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw an etched Brand of Sacrifice emblem directly on the canvas HUD.
 */
function drawBrandCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  glowAlpha = 0
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  if (glowAlpha > 0) {
    ctx.shadowColor = `rgba(217, 43, 53, ${glowAlpha.toFixed(2)})`;
    ctx.shadowBlur = 10;
  }
  ctx.beginPath();
  // Spine
  ctx.moveTo(0, -24);
  ctx.lineTo(0, 24);
  // Upper horns
  ctx.moveTo(-10, -14);
  ctx.lineTo(0, -4);
  ctx.lineTo(10, -14);
  // Central diamond
  ctx.moveTo(-12, 2);
  ctx.lineTo(0, -10);
  ctx.lineTo(12, 2);
  ctx.lineTo(0, 15);
  ctx.closePath();
  // Lower fork
  ctx.moveTo(-8, 18);
  ctx.lineTo(0, 11);
  ctx.lineTo(8, 18);
  ctx.stroke();
  ctx.restore();
}

export class HudManager {
  private equipBar: HTMLDivElement;
  private topRight: HTMLDivElement;
  private bottomControls: HTMLDivElement;
  private toastStack: HTMLDivElement;
  private tooltip: HTMLDivElement;
  private muteBtn: HTMLButtonElement;
  private invBtn: HTMLButtonElement;
  private cannonLabelEl: HTMLSpanElement | null = null;
  private crossbowLabelEl: HTMLSpanElement | null = null;

  private lastEquipSignature = '';
  private lastAmmoSignature = '';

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

    this.invBtn = document.createElement('button');
    this.invBtn.className = 'hud-pill-btn';
    this.invBtn.textContent = '✦ Inventário [I]';
    this.invBtn.onclick = () => this.callbacks.onOpenInventory();

    const mapBtn = document.createElement('button');
    mapBtn.className = 'hud-pill-btn';
    mapBtn.textContent = '✦ Mapa [M]';
    mapBtn.onclick = () => this.callbacks.onOpenWorldMap();

    this.muteBtn = document.createElement('button');
    this.muteBtn.className = 'hud-pill-btn';
    this.muteBtn.textContent = 'Som: ON';
    this.muteBtn.onclick = () => {
      const muted = this.callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? 'Som: OFF' : 'Som: ON';
    };
    this.topRight.append(this.invBtn, mapBtn, this.muteBtn);
    this.uiRoot.appendChild(this.topRight);

    // Bottom-right Skill & Control Buttons (clickable + keyboard hints + live ammo counts)
    this.bottomControls = document.createElement('div');
    this.bottomControls.className = 'hud-bottom-controls';
    const bar = document.createElement('div');
    bar.className = 'controls-bar';

    const buttons: Array<[string, string, () => void, string?]> = [
      ['E', 'Interagir', () => this.callbacks.onTriggerInteract()],
      ['I', 'Mochila', () => this.callbacks.onOpenInventory()],
      ['Espaço', 'Rolar', () => this.callbacks.onTriggerRoll()],
      ['Click', 'Combo', () => this.callbacks.onTriggerSlash()],
      ['C', 'Canhão', () => this.callbacks.onTriggerCannon(), 'cannon'],
      ['K', 'Besta', () => this.callbacks.onTriggerCrossbow(), 'crossbow'],
      ['Q', 'Fúria', () => this.callbacks.onTriggerRage()],
    ];
    for (const [keyLabel, name, handler, tag] of buttons) {
      const b = document.createElement('button');
      b.className = 'skill-btn';
      b.innerHTML = `<kbd>${keyLabel}</kbd><span>${name}</span>`;
      const span = b.querySelector('span');
      if (tag === 'cannon') this.cannonLabelEl = span;
      if (tag === 'crossbow') this.crossbowLabelEl = span;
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
    // Sync live ammo counts & backpack badge
    const ammoSig = `${player.cannonAmmo}|${player.crossbowAmmo}|${player.inventory.length}`;
    if (ammoSig !== this.lastAmmoSignature) {
      this.lastAmmoSignature = ammoSig;
      if (this.cannonLabelEl) {
        this.cannonLabelEl.textContent = `Canhão (${player.cannonAmmo})`;
      }
      if (this.crossbowLabelEl) {
        this.crossbowLabelEl.textContent = `Besta (${player.crossbowAmmo})`;
      }
      this.invBtn.textContent =
        player.inventory.length > 0
          ? `✦ Inventário [I] (${player.inventory.length})`
          : '✦ Inventário [I]';
    }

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
        this.tooltip.style.left = `${Math.min(window.innerWidth - 325, Math.max(12, rect.left - 80))}px`;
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

    // =========================================================================
    // 1. TOP-LEFT: FORGED IRON & BRAND OF SACRIFICE STATUS PLATE
    // =========================================================================
    const px = 16;
    const py = 14;
    const pw = 312;
    const ph = 104;
    const hpRatio = Math.max(0, Math.min(1, player.hp / player.maxHp));
    const rageRatio =
      player.rageActiveTimer > 0
        ? Math.min(1, player.rageActiveTimer / player.getEffectiveRageDuration())
        : player.rage / player.maxRage;
    const sanRatio = Math.max(0, Math.min(1, player.getSanityRatio()));
    const sanCritical = sanRatio < 0.25;

    drawForgedPlate(ctx, px, py, pw, ph, 10, true);

    // Left Brand Medallion Socket
    const crestX = px + 34;
    const crestY = py + 44;
    traceChamferRect(ctx, px + 11, py + 12, 46, 62, 6);
    const crestBg = ctx.createRadialGradient(crestX, crestY, 2, crestX, crestY, 34);
    crestBg.addColorStop(
      0,
      player.rageActiveTimer > 0 ? 'rgba(156, 22, 30, 0.55)' : 'rgba(62, 16, 20, 0.36)'
    );
    crestBg.addColorStop(1, 'rgba(10, 9, 13, 0.95)');
    ctx.fillStyle = crestBg;
    ctx.fill();
    ctx.strokeStyle = player.rageActiveTimer > 0 ? '#d92b35' : '#5e5042';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Etched Brand of Sacrifice sigil (pulses when Rage or critical Sanity)
    const brandColor =
      player.rageActiveTimer > 0 || sanCritical
        ? '#e83845'
        : '#a8222a';
    const brandGlow =
      player.rageActiveTimer > 0 ? 0.75 + Math.sin(nowSec * 12) * 0.2 : sanCritical ? 0.6 : 0.2;
    drawBrandCrest(ctx, crestX, crestY - 1, 0.88, brandColor, brandGlow);

    // Combat ATQ/DEF readout tucked neatly below the Brand socket (XP/Level removed)
    ctx.textAlign = 'center';
    ctx.font = `600 9.5px ${FONT_UI}`;
    ctx.fillStyle = '#e8cfa0';
    ctx.fillText(`D${player.getDefense()}`, crestX, py + 91);

    // Right side: 3 Blade-Tapered Gauges (HP, FÚRIA, SAN) + Gold readout
    const barX = px + 68;
    const barW = 148;
    const statX = barX + barW + 8;

    // -- HP Bar --
    drawBladeBar(ctx, barX, py + 14, barW, 14, hpRatio, '#d92b35', '#6e0e16');
    ctx.textAlign = 'left';
    ctx.font = `600 11px ${FONT_UI}`;
    ctx.fillStyle = '#f2c2c2';
    ctx.fillText(`HP ${Math.round(player.hp)}/${player.maxHp}`, statX, py + 25);

    // -- Berserker Rage Bar --
    const rageActive = player.rageActiveTimer > 0;
    drawBladeBar(
      ctx,
      barX,
      py + 36,
      barW,
      11,
      rageRatio,
      rageActive ? '#ff424c' : '#d68c32',
      rageActive ? '#800f18' : '#6e3410',
      rageActive ? 'rgba(255, 76, 86, 0.8)' : 'rgba(125, 106, 84, 0.55)'
    );
    ctx.fillStyle = rageActive ? '#ff7078' : '#e6be78';
    ctx.fillText(
      rageActive ? `FÚRIA ${player.rageActiveTimer.toFixed(1)}s` : `FÚRIA ${Math.round(player.rage)}%`,
      statX,
      py + 45
    );

    // -- Mental Sanity Bar --
    const sanTop = sanCritical
      ? Math.sin(nowSec * 10) > 0
        ? '#e03142'
        : '#7d1824'
      : player.cascaBlessing
        ? '#c7a4ea'
        : '#7fa7cf';
    const sanBot = sanCritical ? '#4f0c14' : player.cascaBlessing ? '#5c3c82' : '#314c69';
    drawBladeBar(
      ctx,
      barX,
      py + 55,
      barW,
      10,
      sanRatio,
      sanTop,
      sanBot,
      sanCritical ? 'rgba(232, 56, 69, 0.85)' : 'rgba(125, 106, 84, 0.55)'
    );
    ctx.fillStyle = sanCritical ? '#ff5969' : player.cascaBlessing ? '#dfbeff' : '#a7c8e8';
    ctx.fillText(
      sanCritical
        ? `SAN ${Math.round(player.sanity)}!`
        : `SAN ${Math.round(player.sanity)}/${player.maxSanity}${player.cascaBlessing ? ' ★' : ''}`,
      statX,
      py + 64
    );

    // Bottom Divider & Gold + Combo Status
    ctx.strokeStyle = 'rgba(125, 106, 84, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(barX, py + 74);
    ctx.lineTo(px + pw - 12, py + 74);
    ctx.stroke();

    const coinAsset = this.assets.get('drop_moedas');
    if (coinAsset) {
      ctx.drawImage(coinAsset.image, barX, py + 79, 16, 16);
    }
    ctx.font = `400 13px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#e8cfa0';
    ctx.fillText(`${player.gold} OURO`, barX + 22, py + 92);

    // Active Beast / Combat Power status tag on bottom-right of HUD plate
    ctx.textAlign = 'right';
    ctx.font = `600 10px ${FONT_UI}`;
    if (sanCritical) {
      ctx.fillStyle = '#ff5464';
      ctx.fillText('BESTA DESPERTA', px + pw - 12, py + 91);
    } else {
      ctx.fillStyle = '#c8bfb2';
      ctx.fillText(`ATQ ${player.getSwordDamage()}  •  DEF ${player.getDefense()}`, px + pw - 12, py + 91);
    }
    ctx.textAlign = 'left';

    // Active Relic Emblems beside plate (Brand Pendant / Behelit)
    let badgeX = px + pw + 8;
    if (player.getItemLevel('brand_pendant') > 0) {
      const b = this.assets.get('hud_sangramento');
      if (b) {
        drawForgedPlate(ctx, badgeX, py + 4, 38, 42, 5, false);
        ctx.drawImage(b.image, badgeX + 4, py + 7, 30, 34);
        badgeX += 44;
      }
    }
    if (player.getItemLevel('behelit') > 0) {
      const bh = this.assets.get('hud_behelit');
      if (bh) {
        drawForgedPlate(ctx, badgeX, py + 4, 38, 42, 5, false);
        ctx.drawImage(bh.image, badgeX + 5, py + 7, 28, 34);
      }
    }

    // =========================================================================
    // 2. ZONE RIBBON BANNER (Below Status Plate)
    // =========================================================================
    const zy = py + ph + 8;
    drawForgedPlate(ctx, px, zy, pw, 40, 6, false);
    // Crimson vertical slash bar on left
    ctx.fillStyle = '#b5202a';
    ctx.fillRect(px + 2, zy + 7, 3, 26);

    ctx.font = `400 12px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ebe2d3';
    ctx.fillText(zone.name, px + 14, zy + 17);
    ctx.font = `500 10.5px ${FONT_UI}`;
    ctx.fillStyle = '#9c9286';
    ctx.fillText(zone.subtitle, px + 14, zy + 32);

    // =========================================================================
    // 3. TRAINING YARD LIVE DPS PLATE
    // =========================================================================
    const dummyDps = interactables.getDummyDps(nowSec);
    if (dummyDps > 0 || interactables.dummy.maxCrit > 0) {
      const distDummy = Math.hypot(
        player.x - interactables.dummy.x,
        player.y - interactables.dummy.y
      );
      if (distDummy < 420) {
        const dx = viewportW - 224;
        const dy = 58;
        drawForgedPlate(ctx, dx, dy, 208, 54, 7, true);
        ctx.font = `400 11px ${FONT_DISPLAY}`;
        ctx.fillStyle = '#e8cfa0';
        ctx.fillText('PÁTIO DE TREINO', dx + 12, dy + 20);
        ctx.font = `600 12.5px ${FONT_UI}`;
        ctx.fillStyle = '#ebe2d3';
        ctx.fillText(`DPS ${dummyDps}`, dx + 12, dy + 40);
        ctx.fillStyle = '#e85a62';
        ctx.fillText(`CRÍT. ${interactables.dummy.maxCrit}`, dx + 106, dy + 40);
      }
    }

    // =========================================================================
    // 4. BOTTOM-LEFT: FORGED COMPASS MINIMAP
    // =========================================================================
    const mmW = 184;
    const mmH = 128;
    const mmX = 16;
    const mmY = viewportH - mmH - 22;

    drawForgedPlate(ctx, mmX, mmY, mmW, mmH, 10, true);

    const innerX = mmX + 6;
    const innerY = mmY + 20;
    const innerW = mmW - 12;
    const innerH = mmH - 26;

    // Recessed dark topographic map bed
    ctx.fillStyle = '#121512';
    ctx.fillRect(innerX, innerY, innerW, innerH);
    ctx.strokeStyle = 'rgba(109, 92, 73, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(innerX, innerY, innerW, innerH);

    // Subtle compass header
    ctx.font = `400 10px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#d9bf8e';
    ctx.fillText('VALE DE GODO', mmX + 12, mmY + 14);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8b8176';
    ctx.fillText('N', mmX + mmW - 12, mmY + 14);
    ctx.textAlign = 'left';

    const sx = innerW / map.width;
    const sy = innerH / map.height;

    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX, innerY, innerW, innerH);
    ctx.clip();

    // Subtle grid hairlines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(innerX + (innerW / 4) * i, innerY);
      ctx.lineTo(innerX + (innerW / 4) * i, innerY + innerH);
      ctx.stroke();
    }

    // Mountain stream line
    ctx.strokeStyle = 'rgba(66, 118, 140, 0.8)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(innerX + map.getStreamCenterX(0) * sx, innerY);
    ctx.lineTo(innerX + map.getStreamCenterX(map.height) * sx, innerY + innerH);
    ctx.stroke();

    // Unopened chests (rotated antique-gold diamonds)
    for (const c of interactables.chests) {
      if (c.state === 'opened') continue;
      const cx = innerX + c.x * sx;
      const cy = innerY + c.y * sy;
      ctx.fillStyle = '#e6b85c';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 3.2);
      ctx.lineTo(cx + 3.2, cy);
      ctx.lineTo(cx, cy + 3.2);
      ctx.lineTo(cx - 3.2, cy);
      ctx.closePath();
      ctx.fill();
    }

    // Midland Exit seal (crimson beacon)
    const midlandShrine = interactables.shrines.find((s) => s.id === 'midland_exit');
    if (midlandShrine) {
      const mx = innerX + midlandShrine.x * sx;
      const my = innerY + midlandShrine.y * sy;
      ctx.fillStyle = '#d92b35';
      ctx.beginPath();
      ctx.arc(mx, my, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 207, 160, 0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // NPCs (emerald / cyan / rose + pulsing gold ring on Casca when a Memory is ready)
    const readyMemories = player.getReadyMemoryCount(interactables.chests.length);
    for (const n of npcs) {
      const nx = innerX + n.x * sx;
      const ny = innerY + n.y * sy;
      ctx.fillStyle = n.id === 'puck' ? '#7fd4e6' : n.id === 'casca' ? '#df9ed0' : '#85cf96';
      ctx.beginPath();
      ctx.arc(nx, ny, 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (n.id === 'casca' && readyMemories > 0) {
        ctx.strokeStyle = '#e8cfa0';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(nx, ny, 5 + Math.sin(nowSec * 5) * 1.1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Guts player marker (crisp bone-white dot with blood-crimson halo)
    const gx = innerX + player.x * sx;
    const gy = innerY + player.y * sy;
    ctx.fillStyle = '#fff8ee';
    ctx.beginPath();
    ctx.arc(gx, gy, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d92b35';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // =========================================================================
    // 5. CONTEXTUAL INTERACTION PROMPT (FORGED RIBBON, BOTTOM CENTER)
    // =========================================================================
    if (activePrompt) {
      const cleanLabel = activePrompt.replace(/^\[E\]\s*/i, '');
      ctx.font = `400 13.5px ${FONT_DISPLAY}`;
      const labelW = ctx.measureText(cleanLabel).width;
      const keyW = 26;
      const totalW = keyW + labelW + 36;
      const bx = Math.round(viewportW / 2 - totalW / 2);
      const by = viewportH - 76;
      const bh = 36;

      drawForgedPlate(ctx, bx, by, totalW, bh, 8, true);

      // Recessed [E] forged keycap badge
      traceChamferRect(ctx, bx + 10, by + 7, keyW, 22, 4);
      ctx.fillStyle = '#2e1116';
      ctx.fill();
      ctx.strokeStyle = '#c99d57';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 11.5px ${FONT_UI}`;
      ctx.fillStyle = '#f5dfb6';
      ctx.fillText('E', bx + 10 + keyW / 2, by + 22);

      ctx.textAlign = 'left';
      ctx.font = `400 13.5px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#f5ecdc';
      ctx.fillText(cleanLabel, bx + 10 + keyW + 10, by + 23);
    }

    // =========================================================================
    // 6. VIRTUAL TOUCH JOYSTICK (XP bar removed per request)
    // =========================================================================
    if (stick.active) {
      ctx.strokeStyle = 'rgba(201, 157, 87, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(stick.originX, stick.originY, 54, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(156, 26, 34, 0.55)';
      ctx.beginPath();
      ctx.arc(stick.currX, stick.currY, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
