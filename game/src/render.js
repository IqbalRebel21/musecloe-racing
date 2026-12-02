// All drawing: a pre-rendered static world layer (grass, track ribbon, kerbs,
// scenery) plus per-frame cars, skid marks, particles and the HUD. The camera
// follows the player's car with a velocity look-ahead; title and shot scenes use
// a wide zoom so the whole circuit reads in one frame.
import { CARS, COLORS, LAPS, VIEW_H, VIEW_W } from './config.js';
import { formatTime } from './race.js';

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let staticLayer = null;
  let layerTrack = null;

  // Paint the world once: grass patches, runoff sand, the asphalt ribbon with
  // kerbs and centre dashes, the checkered start line, trees and grandstands.
  function buildStatic(track) {
    const b = track.bounds;
    const layer = document.createElement('canvas');
    layer.width = b.maxX - b.minX + 200;
    layer.height = b.maxY - b.minY + 200;
    const g = layer.getContext('2d');
    const ox = -b.minX + 100;
    const oy = -b.minY + 100;
    g.translate(ox, oy);
    const rnd = seededRandom(20261203);
    g.fillStyle = COLORS.grassA;
    g.fillRect(-100, -100, layer.width, layer.height);
    // Mown grass patches.
    for (let i = 0; i < 260; i += 1) {
      g.fillStyle = rnd() > 0.5 ? COLORS.grassB : COLORS.grassA;
      const x = rnd() * layer.width - 100;
      const y = rnd() * layer.height - 100;
      g.fillRect(x, y, 90 + rnd() * 160, 60 + rnd() * 120);
    }
    // Sand runoff outside the fast corners.
    const corners = [4, 6, 9, 12];
    corners.forEach((ci) => {
      const p = track.points[Math.floor(ci * track.points.length / 14)];
      g.fillStyle = COLORS.sand;
      g.beginPath();
      g.arc(p[0], p[1], 210, 0, Math.PI * 2);
      g.fill();
    });
    const path = () => {
      g.beginPath();
      track.points.forEach((p, i) => {
        if (i === 0) g.moveTo(p[0], p[1]);
        else g.lineTo(p[0], p[1]);
      });
      g.closePath();
    };
    // Asphalt ribbon.
    g.lineJoin = 'round';
    g.lineCap = 'round';
    path();
    g.strokeStyle = COLORS.asphaltEdge;
    g.lineWidth = track.halfWidth * 2 + 14;
    g.stroke();
    path();
    g.strokeStyle = COLORS.asphalt;
    g.lineWidth = track.halfWidth * 2;
    g.stroke();
    // Red-white kerbs along both edges.
    const kerb = (side) => {
      const n = track.points.length;
      for (let i = 0; i < n; i += 14) {
        const a = track.points[i];
        const c = track.points[(i + 14) % n];
        const h = track.heading[i];
        const nx = -Math.sin(h) * side;
        const ny = Math.cos(h) * side;
        g.strokeStyle = (Math.floor(i / 14) % 2 === 0) ? COLORS.kerbRed : COLORS.kerbWhite;
        g.lineWidth = 12;
        g.beginPath();
        g.moveTo(a[0] + nx * (track.halfWidth - 2), a[1] + ny * (track.halfWidth - 2));
        g.lineTo(c[0] + nx * (track.halfWidth - 2), c[1] + ny * (track.halfWidth - 2));
        g.stroke();
      }
    };
    kerb(1);
    kerb(-1);
    // Centre dashes.
    g.setLineDash([46, 54]);
    path();
    g.strokeStyle = COLORS.lineWhite;
    g.lineWidth = 5;
    g.globalAlpha = 0.55;
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    // Checkered start/finish line across the ribbon at sample 0.
    const s0 = track.points[0];
    const h0 = track.heading[0];
    const nx = -Math.sin(h0);
    const ny = Math.cos(h0);
    const cell = 14;
    for (let r = -3; r < 3; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const along = (r + 0.5) * cell * 2;
        const across = (c - 4) * (track.halfWidth * 2 / 8);
        g.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f8f8f8';
        g.save();
        g.translate(s0[0] + Math.cos(h0) * along + nx * across, s0[1] + Math.sin(h0) * along + ny * across);
        g.rotate(h0);
        g.fillRect(-cell, -track.halfWidth / 4, cell * 2, track.halfWidth / 4);
        g.restore();
      }
    }
    // Trees: dark green canopies with a lighter top, kept off the asphalt.
    for (let i = 0; i < 110; i += 1) {
      const x = 60 + rnd() * 3300;
      const y = 280 + rnd() * 1950;
      const near = track.nearest(x, y, 0);
      if (near.dist < track.halfWidth + 90) continue;
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath(); g.arc(x + 8, y + 10, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2c6b2a';
      g.beginPath(); g.arc(x, y, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3f8a3a';
      g.beginPath(); g.arc(x - 6, y - 7, 15, 0, Math.PI * 2); g.fill();
    }
    // Grandstand blocks beside the main straight and the hairpin.
    const stands = [
      { x: 1250, y: 1900, w: 420, h: 70 }, { x: 2400, y: 250, w: 380, h: 70 },
    ];
    stands.forEach((s) => {
      g.fillStyle = '#5a6270';
      g.fillRect(s.x, s.y, s.w, s.h);
      g.fillStyle = '#7c8594';
      for (let r = 0; r < 3; r += 1) g.fillRect(s.x + 8, s.y + 8 + r * 20, s.w - 16, 12);
      g.fillStyle = '#ffb03a';
      g.font = 'bold 26px sans-serif';
      g.fillText('EMBERLINE GP', s.x + 14, s.y - 12);
    });
    staticLayer = layer;
    layerTrack = track;
  }

  function ensureStatic(track) {
    if (!staticLayer || layerTrack !== track) buildStatic(track);
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, -26 + 4, -15 + 5, 56, 30, 9);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#141414';
    [[-20, -17], [14, -17], [-20, 11], [14, 11]].forEach(([wx, wy]) => {
      roundRect(ctx, wx, wy, 14, 7, 2);
      ctx.fill();
    });
    // Body.
    ctx.fillStyle = car.spec.color;
    roundRect(ctx, -28, -13, 56, 26, 9);
    ctx.fill();
    ctx.fillStyle = car.spec.dark;
    roundRect(ctx, -28, -13, 12, 26, 9);
    ctx.fill();
    // Nose and cockpit.
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.moveTo(28, -9); ctx.lineTo(38, 0); ctx.lineTo(28, 9); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b2430';
    roundRect(ctx, -6, -8, 18, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#9fd8ff';
    roundRect(ctx, -2, -6, 10, 12, 4);
    ctx.fill();
    // Rear wing + number.
    ctx.fillStyle = car.spec.dark;
    ctx.fillRect(-30, -16, 6, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.spec.player ? '1' : String(CARS.indexOf(car.spec) + 1), -14, 0);
    if (car.nitro) {
      ctx.fillStyle = 'rgba(255, 176, 58, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-34, -8); ctx.lineTo(-46, 0); ctx.lineTo(-34, 8); ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMinimap(state, x, y, w, h) {
    const track = state.track;
    const b = track.bounds;
    const sx = w / (b.maxX - b.minX);
    const sy = h / (b.maxY - b.minY);
    ctx.save();
    ctx.fillStyle = COLORS.hudBg;
    roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 10);
    ctx.fill();
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const px = x + (p[0] - b.minX) * sx;
      const py = y + (p[1] - b.minY) * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 3;
    ctx.stroke();
    state.cars.forEach((car) => {
      ctx.fillStyle = car.spec.color;
      ctx.beginPath();
      ctx.arc(x + (car.x - b.minX) * sx, y + (car.y - b.minY) * sy, car.spec.player ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    ctx.restore();
  }

  function pill(x, y, w, h) {
    ctx.fillStyle = COLORS.hudBg;
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
  }

  function drawHud(state, screen) {
    const player = state.player;
    const kmh = Math.round(player.speed * 0.36);
    ctx.textBaseline = 'alphabetic';
    // Top-left: position and lap.
    pill(18, 16, 218, 92);
    ctx.fillStyle = COLORS.hudAccent;
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`P${player.position || 1}`, 34, 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`/ ${state.cars.length}`, 108, 56);
    ctx.fillStyle = '#cdd6e4';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)} / ${LAPS}`, 34, 92);
    // Top-centre: race time, last and best lap.
    pill(VIEW_W / 2 - 165, 16, 330, 92);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(formatTime(state.raceTime), VIEW_W / 2, 56);
    ctx.fillStyle = '#cdd6e4';
    ctx.font = '16px monospace';
    ctx.fillText(`LAST ${formatTime(player.lastLap)}   BEST ${formatTime(player.bestLap || state.bestLap)}`, VIEW_W / 2, 88);
    // Top-right: speed and nitro.
    pill(VIEW_W - 236, 16, 218, 92);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(String(kmh), VIEW_W - 78, 62);
    ctx.fillStyle = '#cdd6e4';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('km/h', VIEW_W - 34, 58);
    ctx.fillStyle = '#2c3036';
    roundRect(ctx, VIEW_W - 218, 78, 182, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.nitro ? '#ffb03a' : '#ff7a1a';
    roundRect(ctx, VIEW_W - 218, 78, 182 * player.nitroMeter, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#cdd6e4';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('NITRO [SPACE]', VIEW_W - 218, 104);
    drawMinimap(state, VIEW_W - 218, 128, 182, 118);
    // Centre messages.
    if (state.message && state.raceTime < state.messageUntil) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      const tw = ctx.measureText(state.message).width;
      roundRect(ctx, VIEW_W / 2 - tw / 2 - 18, 168, tw + 36, 46, 10);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(state.message, VIEW_W / 2, 200);
    }
    if (player.wrongWay && screen === 'race') {
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillStyle = '#ff5a4a';
      ctx.fillText('⚠ WRONG WAY', VIEW_W / 2, 260);
    }
    // Bottom hint.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '15px sans-serif';
    ctx.fillText('Arrows / WASD drive · SPACE nitro · R reset · P pause · M mute', VIEW_W / 2, VIEW_H - 14);
  }

  function drawCountdown(state) {
    const step = state.countStep;
    ctx.textAlign = 'center';
    const cx = VIEW_W / 2;
    const cy = 250;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2);
      ctx.fillStyle = step > i ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (step >= 3) {
      ctx.fillStyle = '#7dff5e';
      ctx.font = 'bold 84px sans-serif';
      ctx.fillText('GO!', cx, cy + 130);
    }
  }

  function drawTitle(state, bestTotal) {
    ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb03a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('SUNSET RIDGE CIRCUIT  ·  3 LAPS  ·  4 DRIVERS', VIEW_W / 2, 168);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 96px sans-serif';
    ctx.fillText('EMBERLINE GP', VIEW_W / 2, 268);
    ctx.fillStyle = '#dfe6f2';
    ctx.font = '24px sans-serif';
    ctx.fillText('Outrun three rivals around a sunset circuit. Nitro on the straights,', VIEW_W / 2, 318);
    ctx.fillText('brake late for the hairpin — first across the line after 3 laps wins.', VIEW_W / 2, 350);
    // Start button (also clickable).
    ctx.fillStyle = '#ff4b2e';
    roundRect(ctx, VIEW_W / 2 - 150, 396, 300, 64, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('▶  START RACE', VIEW_W / 2, 437);
    ctx.fillStyle = '#cdd6e4';
    ctx.font = '18px sans-serif';
    ctx.fillText('Press ENTER or click · Arrows / WASD to drive · SPACE for nitro', VIEW_W / 2, 496);
    if (bestTotal) {
      ctx.fillStyle = '#ffb03a';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(`BEST RACE  ${formatTime(bestTotal)}`, VIEW_W / 2, 540);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '15px sans-serif';
    ctx.fillText('An original game — art, track and sounds made for this entry.', VIEW_W / 2, VIEW_H - 18);
  }

  function drawFinish(state) {
    const r = state.results;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb03a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('🏁  RACE COMPLETE', VIEW_W / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px sans-serif';
    ctx.fillText(r.position === 1 ? 'YOU WIN!' : `P${r.position} — FINISH`, VIEW_W / 2, 232);
    ctx.font = 'bold 30px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`TOTAL  ${formatTime(r.totalMs)}      BEST LAP  ${formatTime(r.bestLapMs)}`, VIEW_W / 2, 292);
    // Results board.
    pill(VIEW_W / 2 - 260, 330, 520, 44 + r.order.length * 34);
    ctx.font = '20px monospace';
    r.order.forEach((row, i) => {
      const y = 366 + i * 34;
      ctx.textAlign = 'left';
      ctx.fillStyle = row.name === 'EMBER' ? '#ffb03a' : '#ffffff';
      ctx.fillText(`${i + 1}.  ${row.name}`, VIEW_W / 2 - 236, y);
      ctx.textAlign = 'right';
      ctx.fillText(row.finished ? formatTime(row.time) : 'DNF', VIEW_W / 2 + 236, y);
    });
    ctx.fillStyle = '#ff4b2e';
    roundRect(ctx, VIEW_W / 2 - 150, 560, 300, 60, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↻  RACE AGAIN', VIEW_W / 2, 599);
    ctx.fillStyle = '#cdd6e4';
    ctx.font = '17px sans-serif';
    ctx.fillText('Press ENTER or click to race again', VIEW_W / 2, 652);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 12, 20, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.fillStyle = '#cdd6e4';
    ctx.font = '20px sans-serif';
    ctx.fillText('Press P or click to resume', VIEW_W / 2, VIEW_H / 2 + 34);
  }

  return {
    draw(state, screen, bestTotal, camera) {
      ensureStatic(state.track);
      const player = state.player;
      let zoom = camera && camera.zoom ? camera.zoom : 0.85;
      let cx = player.x + player.vx * 0.22;
      let cy = player.y + player.vy * 0.22;
      if (camera && camera.wide) {
        zoom = 0.33;
        cx = 1715;
        cy = 1260;
      }
      if (camera && camera.center) {
        cx = camera.center[0];
        cy = camera.center[1];
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#2c4a26';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.setTransform(zoom, 0, 0, zoom, VIEW_W / 2 - cx * zoom, VIEW_H / 2 - cy * zoom);
      // Grass under everything the camera can see, so no bare fill shows past
      // the pre-rendered layer's edge when the camera follows a car.
      ctx.fillStyle = COLORS.grassA;
      ctx.fillRect(cx - VIEW_W / zoom, cy - VIEW_H / zoom, (VIEW_W / zoom) * 2, (VIEW_H / zoom) * 2);
      const b = state.track.bounds;
      ctx.drawImage(staticLayer, b.minX - 100, b.minY - 100);
      // Skid marks fade with their life.
      state.skids.forEach((s) => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life) * 0.5;
        ctx.strokeStyle = '#1c1c1c';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(s.x - Math.cos(s.heading) * 14, s.y - Math.sin(s.heading) * 14);
        ctx.lineTo(s.x + Math.cos(s.heading) * 14, s.y + Math.sin(s.heading) * 14);
        ctx.stroke();
        ctx.restore();
      });
      // Dust puffs off track.
      state.particles.forEach((pt) => {
        ctx.fillStyle = `rgba(201, 168, 106, ${Math.max(0, pt.life)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 9 + (0.7 - pt.life) * 14, 0, Math.PI * 2);
        ctx.fill();
      });
      // Rivals first, player on top.
      [...state.cars].sort((a, b) => (a.spec.player ? 1 : 0) - (b.spec.player ? 1 : 0))
        .forEach((car) => drawCar(car));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (screen === 'title') drawTitle(state, bestTotal);
      else if (screen === 'countdown') { drawHud(state, screen); drawCountdown(state); }
      else if (screen === 'race') drawHud(state, screen);
      else if (screen === 'paused') { drawHud(state, screen); drawPaused(); }
      else if (screen === 'finish') { drawHud(state, screen); drawFinish(state); }
    },
    buttons: {
      start: { x: VIEW_W / 2 - 150, y: 396, w: 300, h: 64 },
      again: { x: VIEW_W / 2 - 150, y: 560, w: 300, h: 60 },
    },
  };
}
