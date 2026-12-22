// DOM HUD: lap/position dials, item slot, minimap, menus and results.
import { ITEMS, fmtTime } from './config.js';

const $ = (id) => document.getElementById(id);
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];

export class Hud {
  constructor(track) {
    this.track = track;
    this.el = {
      hud: $('hud'), lap: $('lap'), pos: $('position'), speed: $('speed'),
      clock: $('clock'), best: $('best-lap'), message: $('message'),
      countdown: $('countdown'), itemSlot: $('item-slot'),
      itemIcon: $('item-icon'), itemName: $('item-name'), itemHint: $('item-hint'),
      standings: $('standings'), menu: $('menu'), results: $('results'),
      resultsTitle: $('results-title'), resultsTable: $('results-table'),
      pause: $('pause'), boostFx: $('boost-fx'), minimap: $('minimap'),
      muteBtn: $('mute-btn'),
    };
    this.messageUntil = 0;
    this.lastItem = undefined;
    this.drawMinimapBase();
  }

  showMenu(show) { this.el.menu.classList.toggle('hidden', !show); }
  showHud(show) { this.el.hud.classList.toggle('hidden', !show); }
  showPause(show) { this.el.pause.classList.toggle('hidden', !show); }
  showResults(show) {
    this.el.results.classList.toggle('hidden', !show);
    this.el.itemSlot.classList.toggle('hidden', show);
    this.el.standings.classList.toggle('hidden', show);
  }

  setCountdown(text) {
    this.el.countdown.textContent = text;
    this.el.countdown.classList.toggle('hidden', !text);
    if (text) {
      this.el.countdown.classList.remove('pop');
      void this.el.countdown.offsetWidth;      // restart the pop animation
      this.el.countdown.classList.add('pop');
    }
  }

  message(text, seconds = 2.2) {
    this.el.message.textContent = text;
    this.el.message.classList.remove('hidden');
    this.messageUntil = performance.now() / 1000 + seconds;
  }

  update(state) {
    const { player, racers, raceTime, boosting } = state;
    this.el.lap.innerHTML = `LAP <b>${player.lap}</b><span>/3</span>`;
    this.el.pos.innerHTML = `<b>${ORDINALS[player.position - 1]}</b><span> / 5</span>`;
    this.el.pos.classList.toggle('leading', player.position === 1);
    this.el.speed.innerHTML = `<b>${Math.round(Math.abs(player.speed) * 3.6)}</b><span> km/h</span>`;
    this.el.clock.textContent = fmtTime(raceTime);
    this.el.best.textContent = player.bestLap ? `Best ${fmtTime(player.bestLap)}` : '';
    this.el.boostFx.classList.toggle('on', boosting);
    if (performance.now() / 1000 > this.messageUntil) this.el.message.classList.add('hidden');

    if (player.item !== this.lastItem) {
      this.lastItem = player.item;
      if (player.item) {
        const item = ITEMS[player.item];
        this.el.itemIcon.textContent = item.icon;
        this.el.itemName.textContent = item.name;
        this.el.itemHint.textContent = 'E / Shift / click to use';
        this.el.itemSlot.classList.add('filled');
        this.el.itemSlot.style.setProperty('--item-color', item.color);
        this.el.itemSlot.classList.remove('pop');
        void this.el.itemSlot.offsetWidth;
        this.el.itemSlot.classList.add('pop');
      } else {
        this.el.itemIcon.textContent = '?';
        this.el.itemName.textContent = 'No item';
        this.el.itemHint.textContent = 'Drive through a ? box';
        this.el.itemSlot.classList.remove('filled');
      }
    }
    // Live standings strip, leader first.
    const ordered = [...racers].sort((a, b) => a.position - b.position);
    this.el.standings.innerHTML = ordered.map((r) => `
      <div class="standing ${r.isPlayer ? 'me' : ''}">
        <span class="dot" style="background:#${r.colors.body.toString(16).padStart(6, '0')}"></span>
        <span class="sname">${r.name}</span>
        <span class="sitem">${r.item ? ITEMS[r.item].icon : ''}</span>
      </div>`).join('');
    this.drawMinimap(racers);
  }

  drawMinimapBase() {
    const canvas = this.el.minimap;
    const g = canvas.getContext('2d');
    const pts = this.track.frames.filter((_, i) => i % 6 === 0).map((f) => f.pos);
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    this.mapBounds = {
      minX: Math.min(...xs), maxX: Math.max(...xs),
      minZ: Math.min(...zs), maxZ: Math.max(...zs),
    };
    this.mapPoints = pts;
    g.clearRect(0, 0, canvas.width, canvas.height);
  }

  mapXY(pos) {
    const { minX, maxX, minZ, maxZ } = this.mapBounds;
    const w = this.el.minimap.width, h = this.el.minimap.height, pad = 14;
    const scale = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
    return [
      pad + (pos.x - minX) * scale + (w - pad * 2 - (maxX - minX) * scale) / 2,
      pad + (pos.z - minZ) * scale + (h - pad * 2 - (maxZ - minZ) * scale) / 2,
    ];
  }

  drawMinimap(racers) {
    const canvas = this.el.minimap;
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.beginPath();
    this.mapPoints.forEach((p, i) => {
      const [x, y] = this.mapXY(p);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    g.closePath();
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(10,10,24,0.75)'; g.lineWidth = 9; g.stroke();
    g.strokeStyle = '#f8f9fa'; g.lineWidth = 4.5; g.stroke();
    // Start/finish tick.
    const [sx, sy] = this.mapXY(this.track.frames[0].pos);
    g.fillStyle = '#111'; g.fillRect(sx - 5, sy - 2, 10, 4);
    for (const racer of racers) {
      const [x, y] = this.mapXY(racer.worldPos);
      g.beginPath();
      g.arc(x, y, racer.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
      g.fillStyle = `#${racer.colors.body.toString(16).padStart(6, '0')}`;
      g.fill();
      g.lineWidth = 2; g.strokeStyle = racer.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.55)';
      g.stroke();
    }
  }

  showFinalResults(racers, playerPosition) {
    const titles = ['🏆 You win!', '🥈 So close — 2nd!', '🥉 Podium finish!', '🏁 Finished 4th', '🏁 Finished 5th'];
    this.el.resultsTitle.textContent = titles[playerPosition - 1];
    const ordered = [...racers].sort((a, b) => a.position - b.position);
    this.el.resultsTable.innerHTML = ordered.map((r) => `
      <tr class="${r.isPlayer ? 'me' : ''}">
        <td>${ORDINALS[r.position - 1]}</td>
        <td><span class="dot" style="background:#${r.colors.body.toString(16).padStart(6, '0')}"></span>${r.name}</td>
        <td>${r.finishTime ? fmtTime(r.finishTime) : 'DNF'}</td>
        <td>${r.bestLap ? fmtTime(r.bestLap) : '—'}</td>
      </tr>`).join('');
    this.showResults(true);
  }
}
