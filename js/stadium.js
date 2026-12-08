(function (g) {
  'use strict';

  const DEFAULT_W = 960;
  const DEFAULT_H = 540;
  const CACHE_MAX = 64;
  const cache = new Map();

  function loadStadiums() {
    if (g.DATA && Array.isArray(g.DATA.stadiums) && g.DATA.stadiums.length) {
      return g.DATA.stadiums;
    }
    if (typeof require === 'function') {
      try {
        const mod = require('../data/stadiums');
        if (Array.isArray(mod) && mod.length) return mod;
      } catch (_) { /* ignore */ }
    }
    return [];
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOut(t) {
    const u = clamp(t, 0, 1);
    return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  }

  function hashStr(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function seeded(seed) {
    let s = (typeof seed === 'number' ? (seed >>> 0) : hashStr(seed)) || 1337;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    if (!hex || typeof hex !== 'string') return [128, 128, 128];
    let h = hex.replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h.slice(0, 6), 16);
    if (!Number.isFinite(n)) return [128, 128, 128];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, gr, b) {
    const to = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return '#' + to(r) + to(gr) + to(b);
  }

  function mixHex(a, b, t) {
    const ca = hexToRgb(a);
    const cb = hexToRgb(b);
    return rgbToHex(lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t));
  }

  function rgba(hex, alpha) {
    const [r, gr, b] = hexToRgb(hex);
    return `rgba(${r},${gr},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  function tintForDaypart(hex, daypart, role) {
    if (daypart === 'day') {
      if (role === 'grass') return mixHex(hex, '#d8ff72', 0.28);
      if (role === 'dirt') return mixHex(hex, '#ffe4b8', 0.26);
      if (role === 'stand') return mixHex(hex, '#dcebf9', 0.34);
      if (role === 'wall') return mixHex(hex, '#ffffff', 0.24);
      return hex;
    }
    if (daypart === 'dusk') {
      if (role === 'grass') return mixHex(hex, '#df7938', 0.26);
      if (role === 'dirt') return mixHex(hex, '#e87e3c', 0.25);
      if (role === 'stand') return mixHex(hex, '#5c2d5c', 0.26);
      if (role === 'wall') return mixHex(hex, '#7d3448', 0.20);
      return mixHex(hex, '#ff9d5c', 0.16);
    }
    // night
    if (role === 'grass') return mixHex(hex, '#091f30', 0.26);
    if (role === 'dirt') return mixHex(hex, '#182034', 0.24);
    if (role === 'stand') return mixHex(hex, '#060d1c', 0.44);
    if (role === 'wall') return mixHex(hex, '#081224', 0.30);
    return hex;
  }

  function computeHrFactor(fence, wallH) {
    const f = fence || { lf: 100, lcf: 113, cf: 121, rcf: 113, rf: 100 };
    const h = Number.isFinite(wallH) ? wallH : 3.2;
    const weighted = f.lf * 0.16 + f.lcf * 0.22 + f.cf * 0.24 + f.rcf * 0.22 + f.rf * 0.16;
    const raw = 1 + (111.0 - weighted) * 0.0115 - (h - 3.2) * 0.016;
    return Math.round(clamp(raw, 0.90, 1.10) * 1000) / 1000;
  }

  function list() {
    return loadStadiums().slice();
  }

  function get(teamIdOrId) {
    const all = loadStadiums();
    if (!all.length) return null;
    if (teamIdOrId && typeof teamIdOrId === 'object' && teamIdOrId.fence && teamIdOrId.palette) {
      return teamIdOrId;
    }
    if (typeof teamIdOrId === 'string' && teamIdOrId.trim()) {
      const key = teamIdOrId.trim().toLowerCase();
      const found = all.find(s => s.id === key || (s.teamId && s.teamId === key));
      if (found) return found;
    }
    return all.find(s => s.id === 'allstar') || all[0];
  }

  const cheerPatterns = {
    star: [0, .26, .49], knight: [0, .22, .64], wolf: [0, .36, .72],
    gull: [0, .15, .30, .67], rocket: [0, .17, .39, .65],
    thunder: [0, .39, .53], forest: [0, .33, .66, .85],
    flame: [0, .20, .40, .78], wave: [0, .32, .52, .74], iron: [0, .24, .48, .72],
    allstar: [0, .30, .60]
  };

  function cheerPattern(stadiumOrId) {
    const id = get(stadiumOrId)?.id || 'allstar';
    return { beats: cheerPatterns[id] || cheerPatterns.allstar, drum: 82 + hashStr(id) % 29 };
  }

  function daypart(seedOrHour) {
    if (seedOrHour === 'day' || seedOrHour === 'dusk' || seedOrHour === 'night') {
      return seedOrHour;
    }
    if (typeof seedOrHour === 'number' && Number.isFinite(seedOrHour)) {
      if (seedOrHour >= 0 && seedOrHour <= 24) {
        if (seedOrHour >= 6 && seedOrHour < 17) return 'day';
        if (seedOrHour >= 17 && seedOrHour < 20) return 'dusk';
        return 'night';
      }
      const n = Math.imul((seedOrHour | 0) ^ 0x9e3779b1, 0x85ebca6b) >>> 0;
      const r = (n % 1000) / 1000;
      return r < 0.30 ? 'day' : r < 0.52 ? 'dusk' : 'night';
    }
    if (typeof seedOrHour === 'string' && seedOrHour.length) {
      const r = (hashStr(seedOrHour) % 1000) / 1000;
      return r < 0.30 ? 'day' : r < 0.52 ? 'dusk' : 'night';
    }
    return 'night';
  }

  function hrFactor(idOrStadium) {
    const s = get(idOrStadium);
    if (!s) return 1.0;
    if (Number.isFinite(s.hrFactor)) return clamp(s.hrFactor, 0.90, 1.10);
    return computeHrFactor(s.fence, s.wallH);
  }

  function fenceDistance(idOrStadium, angleDeg) {
    const s = get(idOrStadium);
    if (!s || !s.fence) return 110;
    const f = s.fence;
    const a = clamp(Number(angleDeg) || 0, -45, 45);
    const knots = [
      [-45, f.lf],
      [-22.5, f.lcf],
      [0, f.cf],
      [22.5, f.rcf],
      [45, f.rf]
    ];
    for (let i = 0; i < knots.length - 1; i++) {
      const [a0, d0] = knots[i];
      const [a1, d1] = knots[i + 1];
      if (a >= a0 && a <= a1) {
        const u = (a - a0) / (a1 - a0);
        // Smoothstep slightly for rounded parks, linear for angular hex park
        const blend = s.landmark === 'hex_roof' ? u : u * u * (3 - 2 * u);
        return lerp(d0, d1, blend);
      }
    }
    return f.cf;
  }

  function environment(id, seed, { night = false, postseason = false } = {}) {
    const stadium = get(id);
    if (!stadium) return null;
    const roll = hashStr(stadium.id + ':' + seed);
    return { stadium, daypart: night ? 'night' : daypart('game:' + seed),
      rain: stadium.roof !== 'dome' && roll % 23 === 0,
      attendance: Math.round(stadium.capacity * (postseason ? .95 + (roll % 6) / 100 : .58 + (roll % 37) / 100)) };
  }

  function clearCache() {
    cache.clear();
  }

  function cacheSize() {
    return cache.size;
  }

  function makeOffscreen(w, h) {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    return null;
  }

  function getCached(key, w, h, paintFn) {
    const existing = cache.get(key);
    if (existing) {
      // Refresh LRU order
      cache.delete(key);
      cache.set(key, existing);
      return existing;
    }
    const off = makeOffscreen(w, h);
    if (!off) return null;
    const octx = off.getContext('2d');
    if (!octx) return null;
    paintFn(octx);
    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value;
      cache.delete(oldest);
    }
    cache.set(key, off);
    return off;
  }

  // ---- Drawing primitives ----

  function poly(ctx, pts, fill, stroke, lineWidth) {
    if (!pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.5;
      ctx.stroke();
    }
  }

  function line(ctx, pts, stroke, lineWidth) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth || 2;
    ctx.stroke();
  }

  function circle(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1.5;
      ctx.stroke();
    }
  }

  function drawStar(ctx, cx, cy, outerR, innerR, points, fill, stroke, lw) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / points - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1.5;
      ctx.stroke();
    }
  }

  function drawGear(ctx, cx, cy, rOuter, rInner, teeth, angle, fill, stroke, hubFill) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.34;
      const a3 = a0 + step * 0.66;
      const a4 = a0 + step * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rInner, Math.sin(a0) * rInner);
      ctx.lineTo(Math.cos(a1) * rInner, Math.sin(a1) * rInner);
      ctx.lineTo(Math.cos(a2) * rOuter, Math.sin(a2) * rOuter);
      ctx.lineTo(Math.cos(a3) * rOuter, Math.sin(a3) * rOuter);
      ctx.lineTo(Math.cos(a4) * rInner, Math.sin(a4) * rInner);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    circle(ctx, 0, 0, rInner * 0.44, hubFill || '#111827', stroke, 1.8);
    circle(ctx, 0, 0, rInner * 0.18, stroke || '#f97316');
    ctx.restore();
  }

  function drawCloud(ctx, x, y, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.arc(22, -6, 26, 0, Math.PI * 2);
    ctx.arc(48, 0, 20, 0, Math.PI * 2);
    ctx.arc(-20, 4, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSky(ctx, w, h, horizonY, dp, stadium, lowSpec) {
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    if (stadium.roof === 'dome') {
      if (dp === 'day') {
        sky.addColorStop(0, '#466ca6');
        sky.addColorStop(0.55, '#78a2da');
        sky.addColorStop(1, '#b8d4f2');
      } else if (dp === 'dusk') {
        sky.addColorStop(0, '#2e1b4a');
        sky.addColorStop(0.55, '#753966');
        sky.addColorStop(1, '#c46f6e');
      } else {
        sky.addColorStop(0, '#09061a');
        sky.addColorStop(0.55, '#160f36');
        sky.addColorStop(1, '#2b1e56');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 10);
      return;
    }

    if (dp === 'day') {
      sky.addColorStop(0, '#36a2f8');
      sky.addColorStop(0.42, '#7fd2ff');
      sky.addColorStop(0.80, '#ccecff');
      sky.addColorStop(1, '#f0f9ff');
    } else if (dp === 'dusk') {
      sky.addColorStop(0, '#2b1c5a');
      sky.addColorStop(0.30, '#8d3666');
      sky.addColorStop(0.62, '#ea6b3e');
      sky.addColorStop(0.86, '#ffb152');
      sky.addColorStop(1, '#ffe699');
    } else {
      sky.addColorStop(0, '#040917');
      sky.addColorStop(0.50, '#0a1a38');
      sky.addColorStop(1, '#143058');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY + 10);

    const rng = seeded(stadium.id + dp);
    if (dp === 'night') {
      const count = lowSpec ? 26 : 68;
      for (let i = 0; i < count; i++) {
        const sx = rng() * w;
        const sy = rng() * (horizonY * 0.68);
        const sr = rng() > 0.85 ? 1.8 : 1.0;
        circle(ctx, sx, sy, sr, rgba('#e6f7ff', 0.35 + rng() * 0.55));
      }
      // Soft crescent moon positioned cleanly away from light towers
      const mx = stadium.landmark === 'forest_silhouette' ? w * 0.64 : w * 0.11;
      const my = horizonY * 0.22;
      circle(ctx, mx, my, 16, rgba('#fff7d6', 0.88));
      circle(ctx, mx + 6, my - 4, 14, '#07122b');
    } else if (dp === 'day') {
      // Bright daytime sun disc + warm sunlit corona
      const sx = w * 0.83;
      const sy = horizonY * 0.17;
      const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 165);
      glow.addColorStop(0, 'rgba(255,254,234,0.96)');
      glow.addColorStop(0.22, 'rgba(255,248,205,0.58)');
      glow.addColorStop(0.55, 'rgba(255,248,214,0.18)');
      glow.addColorStop(1, 'rgba(255,248,214,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 165, 0, 330, Math.min(horizonY, sy + 165));
      circle(ctx, sx, sy, 16, 'rgba(255,254,235,0.95)');
      const cCount = lowSpec ? 3 : 6;
      for (let i = 0; i < cCount; i++) {
        const cx = w * (0.07 + i * 0.16) + (rng() - 0.5) * 32;
        const cy = horizonY * (0.14 + rng() * 0.28);
        const cs = 0.78 + rng() * 0.5;
        drawCloud(ctx, cx, cy + 4, cs, 'rgba(186,226,255,0.55)');
        drawCloud(ctx, cx, cy, cs, 'rgba(255,255,255,0.93)');
      }
    } else {
      // Dusk sunset sun + warm golden-coral clouds
      const sx = w * 0.5;
      const sy = horizonY * 0.68;
      const sun = ctx.createRadialGradient(sx, sy, 12, sx, sy, 270);
      sun.addColorStop(0, 'rgba(255,242,184,0.92)');
      sun.addColorStop(0.28, 'rgba(255,176,94,0.56)');
      sun.addColorStop(0.62, 'rgba(234,107,62,0.22)');
      sun.addColorStop(1, 'rgba(234,107,62,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, horizonY);
      circle(ctx, sx, sy, 22, 'rgba(255,238,170,0.85)');
      const cCount = lowSpec ? 3 : 6;
      for (let i = 0; i < cCount; i++) {
        const cx = w * (0.08 + i * 0.17);
        const cy = horizonY * (0.18 + rng() * 0.28);
        const cs = 0.8 + rng() * 0.45;
        drawCloud(ctx, cx, cy + 4, cs, 'rgba(148,56,92,0.42)');
        drawCloud(ctx, cx, cy, cs, 'rgba(255,198,138,0.72)');
      }
    }
  }

  // ---- Rear View (Behind Home Plate, 960x540 space) ----

  function drawRearLightTower(ctx, x, topY, baseY, dp, accent, isFlame) {
    ctx.save();
    // Lattice mast
    ctx.strokeStyle = dp === 'day' ? '#64748b' : '#435a78';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x - 10, baseY);
    ctx.lineTo(x - 5, topY + 26);
    ctx.moveTo(x + 10, baseY);
    ctx.lineTo(x + 5, topY + 26);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    for (let y = topY + 34; y < baseY - 6; y += 18) {
      const frac = (y - topY) / (baseY - topY);
      const hw = lerp(5, 10, frac);
      line(ctx, [[x - hw, y], [x + hw, y + 10]], dp === 'day' ? '#94a3b8' : '#587596', 1.4);
      line(ctx, [[x + hw, y], [x - hw, y + 10]], dp === 'day' ? '#94a3b8' : '#587596', 1.4);
    }

    if (isFlame) {
      // Sculpted flame-shaped head for Gwangju Phoenix
      ctx.beginPath();
      ctx.moveTo(x - 24, topY + 30);
      ctx.quadraticCurveTo(x - 30, topY + 6, x - 12, topY - 4);
      ctx.quadraticCurveTo(x - 6, topY - 24, x, topY - 30);
      ctx.quadraticCurveTo(x + 10, topY - 14, x + 15, topY - 2);
      ctx.quadraticCurveTo(x + 30, topY + 8, x + 24, topY + 30);
      ctx.closePath();
      ctx.fillStyle = dp === 'day' ? '#b91c1c' : '#991b1b';
      ctx.fill();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Inner flame core
      ctx.beginPath();
      ctx.moveTo(x - 14, topY + 24);
      ctx.quadraticCurveTo(x - 15, topY + 4, x, topY - 16);
      ctx.quadraticCurveTo(x + 15, topY + 4, x + 14, topY + 24);
      ctx.closePath();
      ctx.fillStyle = dp === 'day' ? '#fbbf24' : '#fff3b0';
      ctx.fill();
    } else {
      // Standard rectangular floodlight bank (unlit metallic housings in day, warm in dusk, blazing at night)
      ctx.fillStyle = dp === 'day' ? '#475569' : '#1b2c47';
      ctx.strokeStyle = dp === 'day' ? '#cbd5e1' : (accent || '#cbd5e1');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 32, topY, 64, 30, 5);
      ctx.fill();
      ctx.stroke();
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 6; c++) {
          const lx = x - 24 + c * 9.6;
          const ly = topY + 9 + r * 12;
          if (dp === 'day') {
            circle(ctx, lx, ly, 3.0, '#64748b', '#334155', 0.8);
            circle(ctx, lx - 0.8, ly - 0.8, 0.9, '#cbd5e1');
          } else {
            circle(ctx, lx, ly, 3.3, dp === 'dusk' ? '#fde68a' : '#f8feff');
          }
        }
      }
    }
    ctx.restore();
  }

  function drawScoreboard(ctx, x, y, bw, bh, stadium, dp, label) {
    const p = stadium.palette;
    ctx.save();
    // Outer frame
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = p.wallTrim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, y, bw, bh, 7);
    ctx.fill();
    ctx.stroke();
    // Screen inset
    ctx.fillStyle = dp === 'day' ? '#162845' : '#091529';
    ctx.fillRect(x - bw / 2 + 6, y + 6, bw - 12, bh - 12);
    // Colorful broadcast bars mimicking v7-desktop-batting scoreboard
    const innerX = x - bw / 2 + 12;
    const innerW = bw - 24;
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(innerX, y + 10, innerW * 0.56, 6);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(innerX + innerW * 0.68, y + 10, innerW * 0.30, 6);

    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(innerX, y + 21, innerW * 0.24, 5.5);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(innerX + innerW * 0.28, y + 21, innerW * 0.42, 5.5);
    ctx.fillStyle = p.wallTrim;
    ctx.fillRect(innerX + innerW * 0.74, y + 21, innerW * 0.24, 21);

    for (let row = 0; row < 3; row++) {
      ctx.fillStyle = row === 0 ? '#4ade80' : row === 1 ? '#fde047' : '#fb923c';
      ctx.fillRect(innerX, y + 31 + row * 7.5, innerW * (0.28 + (row % 2) * 0.14), 4.5);
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(innerX + innerW * 0.46, y + 36, innerW * 0.22, 5);
    if (label) {
      ctx.fillStyle = 'rgba(7, 14, 28, 0.88)';
      ctx.fillRect(x - bw / 2 + 6, y + bh - 20, bw - 12, 14);
      ctx.font = '800 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff7d6';
      ctx.fillText(label, x, y + bh - 9);
    }
    ctx.restore();
  }

  function drawRearLandmarkBack(ctx, stadium, dp, lowSpec) {
    const p = stadium.palette;
    const lm = stadium.landmark;
    ctx.save();

    if (lm === 'dome_ring') {
      // Enclosed futuristic violet dome ceiling ribs + glowing ring halo
      const roofCol = tintForDaypart(p.roof, dp, 'stand');
      for (let i = -5; i <= 5; i++) {
        const bx = 480 + i * 115;
        line(ctx, [[480, -35], [bx, 185]], rgba('#c084fc', dp === 'day' ? 0.45 : 0.32), 4);
      }
      // Translucent oculus windows letting day/night tint show
      for (let i = -3; i <= 3; i++) {
        ctx.fillStyle = dp === 'day' ? 'rgba(186,230,253,0.22)' : dp === 'dusk' ? 'rgba(251,146,60,0.18)' : 'rgba(139,92,246,0.16)';
        ctx.beginPath();
        ctx.ellipse(480 + i * 128, 36 + Math.abs(i) * 14, 48, 16, i * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      // Giant signature dome ring
      ctx.strokeStyle = '#d8b4fe';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(480, 62, 395, 62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(480, 62, 384, 54, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Suspended dome roof fascia on left/right corners
      poly(ctx, [[0, 0], [180, 0], [95, 110], [0, 125]], roofCol);
      poly(ctx, [[960, 0], [780, 0], [865, 110], [960, 125]], roofCol);
      // Twin side-by-side scoreboards!
      drawScoreboard(ctx, 322, 92, 178, 78, stadium, dp, '유니콘 돔');
      drawScoreboard(ctx, 638, 92, 178, 78, stadium, dp, 'LIVE');
      // Center unicorn star crest between twin boards
      drawStar(ctx, 480, 124, 24, 11, 5, '#f472b6', '#faf5ff', 2.5);
    } else if (lm === 'castle_wall') {
      // Medieval stone fortress battlements + twin knight turrets with fluttering pennants
      const stone = dp === 'day' ? '#cbd5e1' : dp === 'dusk' ? '#a89cb0' : '#64748b';
      const stoneDark = dp === 'day' ? '#94a3b8' : dp === 'dusk' ? '#6d5e7a' : '#334155';
      // Main castle curtain wall across outfield crown
      poly(ctx, [[120, 112], [840, 112], [860, 185], [100, 185]], stone, '#0f172a', 2);
      // Crenellations / merlons
      for (let x = 128; x < 832; x += 28) {
        ctx.fillStyle = stone;
        ctx.fillRect(x, 96, 16, 18);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, 96, 16, 18);
      }
      // Twin knight watchtowers
      for (const tx of [215, 745]) {
        ctx.fillStyle = stoneDark;
        ctx.fillRect(tx - 34, 58, 68, 125);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx - 34, 58, 68, 125);
        // Turret crown merlons
        for (let k = -2; k <= 2; k++) {
          ctx.fillStyle = stone;
          ctx.fillRect(tx + k * 14 - 5, 46, 10, 14);
        }
        // Pointed royal blue spire roof
        poly(ctx, [[tx - 38, 56], [tx, 16], [tx + 38, 56]], '#1e3a8a', '#f8fafc', 2);
        // Fluttering pennant
        line(ctx, [[tx, 16], [tx, 2]], '#f8fafc', 2);
        poly(ctx, [[tx, 3], [tx + 28, 9], [tx, 15]], '#3b82f6');
        // Arched embrasure window
        ctx.fillStyle = dp === 'night' ? '#fde047' : '#0f172a';
        ctx.beginPath();
        ctx.roundRect(tx - 8, 80, 16, 28, [8, 8, 0, 0]);
        ctx.fill();
      }
      // Center castle gatehouse scoreboard
      drawScoreboard(ctx, 480, 82, 210, 82, stadium, dp, '나이츠 시타델');
    } else if (lm === 'forest_silhouette') {
      // Distant misty mountain range
      const mtnCol = dp === 'day' ? '#3d6e62' : dp === 'dusk' ? '#4a2b4a' : '#132a40';
      poly(ctx, [
        [0, 170], [115, 86], [240, 134], [380, 72], [520, 126],
        [670, 68], [820, 122], [960, 82], [960, 210], [0, 210]
      ], mtnCol);
      // Two dense layers of evergreen pine tree silhouettes behind outfield
      const backPine = dp === 'day' ? '#1c5c39' : dp === 'dusk' ? '#2c1d38' : '#0c2429';
      const frontPine = dp === 'day' ? '#14452b' : dp === 'dusk' ? '#1f142b' : '#081b20';
      const rng = seeded('wolf-trees');
      for (let layer = 0; layer < 2; layer++) {
        const col = layer === 0 ? backPine : frontPine;
        const count = lowSpec ? 16 : 28;
        for (let i = 0; i < count; i++) {
          const tx = (i / (count - 1)) * 980 - 10 + (rng() - 0.5) * 18;
          const th = (layer === 0 ? 78 : 64) + rng() * 44;
          const ty = (layer === 0 ? 182 : 196) - th;
          const tw = 18 + rng() * 14;
          poly(ctx, [[tx, ty], [tx - tw * 0.7, ty + th * 0.45], [tx + tw * 0.7, ty + th * 0.45]], col);
          poly(ctx, [[tx, ty + th * 0.25], [tx - tw, ty + th * 0.78], [tx + tw, ty + th * 0.78]], col);
          poly(ctx, [[tx, ty + th * 0.5], [tx - tw * 1.15, ty + th + 12], [tx + tw * 1.15, ty + th + 12]], col);
        }
      }
      // Subtle timber-framed center scoreboard nestled among the pines
      drawScoreboard(ctx, 480, 102, 178, 70, stadium, dp, '울브스 포레스트');
    } else if (lm === 'lighthouse') {
      // Distant coastal harbor water band visible above low outfield bleachers!
      const seaTop = 166;
      const sea = ctx.createLinearGradient(0, seaTop, 0, 224);
      if (dp === 'day') {
        sea.addColorStop(0, '#0ea5e9');
        sea.addColorStop(1, '#0284c7');
      } else if (dp === 'dusk') {
        sea.addColorStop(0, '#9a435a');
        sea.addColorStop(1, '#263a5e');
      } else {
        sea.addColorStop(0, '#0c3559');
        sea.addColorStop(1, '#071c36');
      }
      ctx.fillStyle = sea;
      ctx.fillRect(0, seaTop, 960, 62);
      // Harbor breakwater & tiny distant sailboat silhouette
      poly(ctx, [[0, 174], [270, 174], [290, 186], [0, 186]], dp === 'day' ? '#64748b' : '#1e293b');
      poly(ctx, [[590, 176], [960, 176], [960, 190], [570, 190]], dp === 'day' ? '#64748b' : '#1e293b');
      poly(ctx, [[512, 170], [526, 170], [517, 150]], '#f8fafc');
      poly(ctx, [[508, 171], [530, 171], [526, 176], [512, 176]], '#0f172a');
      // Prominent red-and-white striped Lighthouse on right-center (clear of light tower)
      const lx = 682;
      const baseY = 198;
      const topY = 50;
      // Base body white trapezoid
      poly(ctx, [[lx - 26, baseY], [lx - 15, topY + 26], [lx + 15, topY + 26], [lx + 26, baseY]], '#f8fafc', '#0f172a', 2.2);
      // Red stripes clipped
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(lx - 26, baseY);
      ctx.lineTo(lx - 15, topY + 26);
      ctx.lineTo(lx + 15, topY + 26);
      ctx.lineTo(lx + 26, baseY);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(lx - 30, topY + 46, 60, 24);
      ctx.fillRect(lx - 30, topY + 94, 60, 26);
      ctx.restore();
      // Gallery deck & lantern room
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(lx - 20, topY + 20, 40, 7);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(lx - 12, topY + 4, 24, 17);
      ctx.strokeStyle = '#0f172a';
      ctx.strokeRect(lx - 12, topY + 4, 24, 17);
      // Red dome roof & lightning rod
      poly(ctx, [[lx - 16, topY + 5], [lx, topY - 14], [lx + 16, topY + 5]], '#dc2626', '#0f172a', 1.8);
      // Compact harbor scoreboard left of center
      drawScoreboard(ctx, 355, 114, 170, 68, stadium, dp, '시걸스 하버');
    } else if (lm === 'rocket_tower') {
      // Launch gantry & towering retro-futuristic Rocket Sculpture behind right-center!
      const rx = 685;
      const baseY = 205;
      // Red steel launch gantry tower beside rocket
      const gx = rx + 52;
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      line(ctx, [[gx - 12, baseY], [gx - 10, 48]], '#dc2626', 3.5);
      line(ctx, [[gx + 12, baseY], [gx + 10, 48]], '#dc2626', 3.5);
      for (let gy = 56; gy < baseY; gy += 20) {
        line(ctx, [[gx - 11, gy], [gx + 11, gy]], '#ef4444', 2);
        line(ctx, [[gx - 11, gy], [gx + 11, gy + 20]], '#991b1b', 1.5);
      }
      // Umbilical arm connecting gantry to rocket
      line(ctx, [[gx - 10, 92], [rx + 18, 92]], '#f87171', 3);
      line(ctx, [[gx - 10, 134], [rx + 22, 134]], '#f87171', 3);
      // Rocket tail fins
      poly(ctx, [[rx - 22, 152], [rx - 44, 198], [rx - 18, 186]], '#dc2626', '#09090b', 2);
      poly(ctx, [[rx + 22, 152], [rx + 44, 198], [rx + 18, 186]], '#dc2626', '#09090b', 2);
      // Rocket fuselage (sleek white + carbon + red nosecone)
      ctx.fillStyle = '#f4f4f5';
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(rx, 24);
      ctx.quadraticCurveTo(rx + 28, 72, rx + 24, 188);
      ctx.lineTo(rx - 24, 188);
      ctx.quadraticCurveTo(rx - 28, 72, rx, 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Red nose cone
      ctx.beginPath();
      ctx.moveTo(rx, 24);
      ctx.quadraticCurveTo(rx + 16, 48, rx + 19, 68);
      ctx.lineTo(rx - 19, 68);
      ctx.quadraticCurveTo(rx - 16, 48, rx, 24);
      ctx.closePath();
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      // Carbon stripe + porthole window
      ctx.fillStyle = '#18181b';
      ctx.fillRect(rx - 23, 146, 46, 16);
      circle(ctx, rx, 102, 11, '#38bdf8', '#18181b', 3);
      circle(ctx, rx - 3, 99, 3.5, '#e0f2fe');
      // Exhaust nozzle glow
      poly(ctx, [[rx - 14, 188], [rx - 19, 204], [rx + 19, 204], [rx + 14, 188]], '#3f3f46', '#09090b', 1.5);
      // Scoreboard left-center
      drawScoreboard(ctx, 415, 92, 195, 78, stadium, dp, '로켓츠 패드');
    } else if (lm === 'hawk_wall') {
      // Distant skyline + open sky behind right, plus massive left-field scoreboard & hawk crest tower
      const cityCol = dp === 'day' ? '#64748b' : dp === 'dusk' ? '#47304f' : '#122138';
      for (let i = 0; i < 9; i++) {
        const bx = 520 + i * 52;
        const bh = 30 + ((i * 37) % 52);
        ctx.fillStyle = cityCol;
        ctx.fillRect(bx, 185 - bh, 38, bh + 15);
      }
      // Hawk wing pylon behind right-center scoreboard
      drawScoreboard(ctx, 635, 94, 186, 76, stadium, dp, '호크스 아레나');
      // Iconic towering yellow-trimmed sign perched above left-field 「호크 월」
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(145, 92, 180, 44, 6);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.fillText('호크 월 · 95m', 235, 121);
    } else if (lm === 'hex_roof') {
      // Iconic Hexagonal faceted roof canopy arching over both upper decks + giant Hexagonal Scoreboard!
      const roofMain = tintForDaypart(p.roof, dp, 'stand');
      const roofEdge = '#f59e0b';
      // Left & right angular hexagonal canopy wings
      poly(ctx, [[0, 12], [135, 12], [295, 78], [260, 118], [110, 62], [0, 74]], roofMain, roofEdge, 3);
      poly(ctx, [[960, 12], [825, 12], [665, 78], [700, 118], [850, 62], [960, 74]], roofMain, roofEdge, 3);
      // Facet truss lines
      line(ctx, [[135, 12], [110, 62]], roofEdge, 2);
      line(ctx, [[825, 12], [850, 62]], roofEdge, 2);
      // Hexagonal center arch & scoreboard!
      const hx = 480;
      const hy = 114;
      const hr = 66;
      const hexPts = [];
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        hexPts.push([hx + Math.cos(a) * hr * 1.45, hy + Math.sin(a) * hr * 0.85]);
      }
      poly(ctx, hexPts, '#143321', '#f59e0b', 4);
      const innerHex = hexPts.map(([px, py]) => [lerp(hx, px, 0.86), lerp(hy, py, 0.86)]);
      poly(ctx, innerHex, '#091810', '#4ade80', 1.5);
      // Hex scoreboard bars
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(hx - 54, hy - 22, 72, 8);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(hx + 24, hy - 22, 30, 8);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(hx - 54, hy - 6, 48, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(hx, hy - 6, 54, 8);
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef3c7';
      ctx.fillText('헥사 파크', hx, hy + 24);
    } else if (lm === 'flame_towers') {
      // Phoenix wing arch spanning behind center scoreboard + dramatic ember glow!
      const archGrad = ctx.createLinearGradient(280, 60, 680, 180);
      archGrad.addColorStop(0, '#e8452c');
      archGrad.addColorStop(0.5, '#ffd23f');
      archGrad.addColorStop(1, '#e8452c');
      // Sweeping phoenix wing silhouette left & right of center
      poly(ctx, [[480, 145], [370, 96], [285, 62], [335, 114], [250, 96], [330, 146], [480, 165]], rgba('#e8452c', 0.85), '#ffd23f', 2);
      poly(ctx, [[480, 145], [590, 96], [675, 62], [625, 114], [710, 96], [630, 146], [480, 165]], rgba('#e8452c', 0.85), '#ffd23f', 2);
      drawScoreboard(ctx, 480, 94, 200, 78, stadium, dp, '피닉스 플레임');
    } else if (lm === 'ocean_gulls') {
      // Panoramic sparkling ocean bay visible above outfield wall + distant coastal bridge + seagulls!
      const seaY = 148;
      const sea = ctx.createLinearGradient(0, seaY, 0, 232);
      if (dp === 'day') {
        sea.addColorStop(0, '#0284c7');
        sea.addColorStop(0.5, '#0ea5e9');
        sea.addColorStop(1, '#38bdf8');
      } else if (dp === 'dusk') {
        sea.addColorStop(0, '#4f3a6e');
        sea.addColorStop(0.45, '#c95c5a');
        sea.addColorStop(1, '#1d4d75');
      } else {
        sea.addColorStop(0, '#06203d');
        sea.addColorStop(0.55, '#0a3a66');
        sea.addColorStop(1, '#0e4d7a');
      }
      ctx.fillStyle = sea;
      ctx.fillRect(0, seaY, 960, 86);
      // Distant suspension bridge silhouette on left horizon
      const brCol = dp === 'day' ? '#e0f2fe' : dp === 'dusk' ? '#fda4af' : '#38bdf8';
      line(ctx, [[75, 152], [360, 152]], rgba(brCol, 0.55), 2.5);
      for (const px of [145, 290]) {
        line(ctx, [[px, 152], [px, 114]], rgba(brCol, 0.65), 3);
      }
      ctx.strokeStyle = rgba(brCol, 0.5);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(75, 152);
      ctx.quadraticCurveTo(110, 134, 145, 116);
      ctx.quadraticCurveTo(217, 150, 290, 116);
      ctx.quadraticCurveTo(325, 134, 360, 152);
      ctx.stroke();
      // Shimmering wave highlights
      const waveCol = dp === 'dusk' ? 'rgba(255,214,153,0.45)' : 'rgba(186,230,253,0.42)';
      for (let i = 0; i < 16; i++) {
        const wx = 40 + ((i * 97) % 880);
        const wy = 158 + (i % 4) * 14;
        line(ctx, [[wx, wy], [wx + 24 + (i % 3) * 12, wy]], waveCol, 2);
      }
      // Static soaring seagull silhouettes (dynamic layer adds gliding gulls too)
      const gullCol = dp === 'night' ? '#e0f2fe' : '#ffffff';
      for (const [gx, gy, gs] of [[190, 84, 1.0], [248, 66, 0.8], [670, 72, 1.1], [742, 92, 0.85], [810, 62, 0.75]]) {
        ctx.strokeStyle = gullCol;
        ctx.lineWidth = 2.4 * gs;
        ctx.beginPath();
        ctx.moveTo(gx - 14 * gs, gy + 3 * gs);
        ctx.quadraticCurveTo(gx - 6 * gs, gy - 7 * gs, gx, gy);
        ctx.quadraticCurveTo(gx + 6 * gs, gy - 7 * gs, gx + 14 * gs, gy + 3 * gs);
        ctx.stroke();
      }
      // Compact marine scoreboard in center
      drawScoreboard(ctx, 480, 102, 174, 68, stadium, dp, '마린 스타디움');
    } else if (lm === 'gear_board') {
      // Industrial steel girder wings + giant interlocking cogwheels framing the center scoreboard!
      const steel = dp === 'day' ? '#64748b' : '#334155';
      // Industrial roof girders on left & right
      poly(ctx, [[0, 26], [240, 82], [230, 96], [0, 48]], steel, '#f97316', 2);
      poly(ctx, [[960, 26], [720, 82], [730, 96], [960, 48]], steel, '#f97316', 2);
      // Giant static gears flanking center board (dynamic pass adds animated teeth highlight)
      drawGear(ctx, 336, 118, 52, 41, 12, 0.2, '#475569', '#f97316', '#1e293b');
      drawGear(ctx, 624, 118, 52, 41, 12, -0.2, '#475569', '#f97316', '#1e293b');
      drawGear(ctx, 405, 76, 30, 23, 9, 0.5, '#f97316', '#0f172a', '#334155');
      drawGear(ctx, 555, 76, 30, 23, 9, -0.5, '#f97316', '#0f172a', '#334155');
      drawScoreboard(ctx, 480, 86, 206, 84, stadium, dp, '골렘즈 기어');
    } else if (lm === 'star_arch') {
      // Grand golden star-studded ceremonial arch spanning center field (fully inside frame!)
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(480, 224, 196, Math.PI * 1.07, Math.PI * 1.93);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(480, 224, 186, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      // Glowing stars mounted along the arch
      const starAngles = [-0.64, -0.32, 0, 0.32, 0.64];
      for (const a of starAngles) {
        const sx = 480 + Math.sin(a) * 196;
        const sy = 224 - Math.cos(a) * 196;
        const big = a === 0;
        drawStar(ctx, sx, sy, big ? 20 : 13, big ? 9 : 6, 5, '#fde047', '#1e2959', 2);
      }
      // Festival pennants along upper wings
      const buntingCols = ['#f43f5e', '#fbbf24', '#38bdf8', '#4ade80', '#a855f7'];
      for (let i = 0; i < 10; i++) {
        const bx = 55 + i * 24;
        poly(ctx, [[bx, 118 + i * 3], [bx + 20, 122 + i * 3], [bx + 10, 138 + i * 3]], buntingCols[i % 5]);
        const rx = 905 - i * 24;
        poly(ctx, [[rx, 118 + i * 3], [rx - 20, 122 + i * 3], [rx - 10, 138 + i * 3]], buntingCols[(i + 2) % 5]);
      }
      ctx.restore();
      drawScoreboard(ctx, 480, 94, 204, 80, stadium, dp, 'ALL-STAR');
    }

    ctx.restore();
  }

  function paintRearStatic(ctx, w, h, stadium, dp, lowSpec) {
    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    const p = stadium.palette;
    const lm = stadium.landmark;
    const isLowOutfield = lm === 'lighthouse' || lm === 'ocean_gulls';
    const standTopCenter = isLowOutfield ? 212 : 178;
    const standTopEdge = isLowOutfield ? 168 : 118;
    const wallBaseY = 278;
    const wallPx = clamp(24 + (stadium.wallH - 2.2) * 7.5, 22, 54);
    const wallTopY = wallBaseY - wallPx;

    // 1. Sky
    drawSky(ctx, DEFAULT_W, DEFAULT_H, wallBaseY + 6, dp, stadium, lowSpec);

    // 2. Light towers (behind stands, positioned cleanly away from signature landmarks)
    const isFlame = lm === 'flame_towers';
    if (stadium.roof !== 'dome') {
      const towerXs = isFlame
        ? [155, 315, 645, 805]
        : lm === 'castle_wall'
          ? [122, 838]
          : lm === 'lighthouse'
            ? [195, 825]
            : [205, 755];
      for (const tx of towerXs) {
        const ty = isFlame ? (tx === 315 || tx === 645 ? 52 : 34) : 26;
        drawRearLightTower(ctx, tx, ty, standTopEdge + 50, dp, p.wallTrim, isFlame);
      }
    }

    // 3. Signature Landmark behind/above stands
    drawRearLandmarkBack(ctx, stadium, dp, lowSpec);

    // 4. Upper deck wings with seating rows, crowd & railings (dome & partial roof parks only)
    const standA = tintForDaypart(p.standA, dp, 'stand');
    const standB = tintForDaypart(p.standB, dp, 'stand');
    const crowdPalette = [
      p.wallTrim,
      mixHex(p.standB, '#ffffff', 0.35),
      '#f8fafc',
      '#fbbf24',
      '#fb7185',
      '#38bdf8'
    ];
    if (stadium.roof !== 'open') {
      for (const side of [-1, 1]) {
        const xOuter = side < 0 ? 0 : 960;
        const xInner = side < 0 ? 196 : 764;
        const pts = [[xOuter, 62], [xInner, 112], [xInner, 166], [xOuter, 136]];
        poly(ctx, pts, standA, '#0f172a', 1.8);
        // Upper deck seating rows + mini fans
        for (let r = 0; r < 3; r++) {
          const yO = 76 + r * 17;
          const yI = 122 + r * 13;
          line(ctx, [[xOuter, yO], [xInner, yI]], standB, 2);
          const steps = lowSpec ? 10 : 18;
          for (let c = 1; c < steps; c++) {
            const u = c / steps;
            const cx = lerp(xOuter, xInner, u);
            const cy = lerp(yO, yI, u) - 2;
            circle(ctx, cx, cy, 1.9, crowdPalette[(c * 11 + r * 7 + (side > 0 ? 3 : 0)) % crowdPalette.length]);
          }
        }
        // Balcony fascia & railing trim
        line(ctx, [[xOuter, 136], [xInner, 166]], p.wallTrim, 3);
        line(ctx, [[xOuter, 62], [xInner, 112]], mixHex(p.wallTrim, '#ffffff', 0.25), 2.5);
      }
    }

    // 5. Main Outfield Stands Bowl + Crowd
    poly(ctx, [
      [0, standTopEdge],
      [220, standTopCenter - 12],
      [480, standTopCenter],
      [740, standTopCenter - 12],
      [960, standTopEdge],
      [960, wallBaseY],
      [0, wallBaseY]
    ], standA, '#0e1726', 2);

    // Tier stripes & crowd
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, standTopEdge);
    ctx.lineTo(220, standTopCenter - 12);
    ctx.lineTo(480, standTopCenter);
    ctx.lineTo(740, standTopCenter - 12);
    ctx.lineTo(960, standTopEdge);
    ctx.lineTo(960, wallTopY + 4);
    ctx.lineTo(0, wallTopY + 4);
    ctx.closePath();
    ctx.clip();

    const rows = lowSpec ? 5 : 8;
    const cols = lowSpec ? 58 : 104;
    for (let r = 0; r < rows; r++) {
      const ry = standTopEdge + 12 + r * ((wallTopY - standTopEdge) / rows);
      line(ctx, [[0, ry + 5], [480, ry + 34], [960, ry + 5]], standB, 2);
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * (960 / cols) + (r % 2) * 3;
        const arch = Math.sin((cx / 960) * Math.PI) * (standTopCenter - standTopEdge);
        const cy = standTopEdge + arch + 6 + r * 12.5;
        if (cy > wallTopY + 2) continue;
        const pick = (c * 13 + r * 29) % 11;
        const col = crowdPalette[pick % crowdPalette.length];
        circle(ctx, cx, cy, 2.3, col);
        ctx.fillStyle = pick % 3 === 0 ? p.wall : standB;
        ctx.fillRect(cx - 2.2, cy + 2, 4.4, 4);
      }
    }
    ctx.restore();

    // 6. Outfield Wall (reflects wallH & Daejeon's tall left 「호크 월」!)
    const wallCol = tintForDaypart(p.wall, dp, 'wall');
    const wallDark = mixHex(wallCol, '#050b16', 0.35);

    if (lm === 'hawk_wall') {
      // Standard right-to-center wall
      const rightTopY = wallBaseY - 26;
      poly(ctx, [[415, rightTopY], [960, rightTopY], [960, wallBaseY], [415, wallBaseY]], wallCol);
      line(ctx, [[415, rightTopY], [960, rightTopY]], p.wallTrim, 3.5);
      // Towering Left-Field 「호크 월」 (0..420, rises up to y=148!)
      const hawkTopY = 148;
      const wallGrad = ctx.createLinearGradient(0, hawkTopY, 0, wallBaseY);
      wallGrad.addColorStop(0, '#243c56');
      wallGrad.addColorStop(1, '#122236');
      poly(ctx, [[0, hawkTopY], [420, hawkTopY + 12], [420, wallBaseY], [0, wallBaseY]], wallGrad, '#0a1220', 2.5);
      // Horizontal panel seams & manual out-of-town scoreboard inset on Hawk Wall
      for (let sx = 48; sx < 415; sx += 56) {
        line(ctx, [[sx, hawkTopY + 4], [sx, wallBaseY]], rgba('#0a1220', 0.45), 1.5);
      }
      ctx.fillStyle = '#0b1626';
      ctx.fillRect(110, hawkTopY + 44, 190, 52);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.strokeRect(110, hawkTopY + 44, 190, 52);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#fde047' : '#e2e8f0';
        ctx.fillRect(122 + i * 28, hawkTopY + 56, 18, 12);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(122 + i * 28, hawkTopY + 74, 18, 12);
      }
      // Bold Hawk Wall gold top rail
      line(ctx, [[0, hawkTopY], [420, hawkTopY + 12]], '#facc15', 5);
    } else {
      const wGrad = ctx.createLinearGradient(0, wallTopY, 0, wallBaseY);
      wGrad.addColorStop(0, wallCol);
      wGrad.addColorStop(1, wallDark);
      ctx.fillStyle = wGrad;
      ctx.fillRect(0, wallTopY, DEFAULT_W, wallPx);
      // Padding panels
      for (let sx = 40; sx < DEFAULT_W; sx += 64) {
        line(ctx, [[sx, wallTopY], [sx, wallBaseY]], rgba('#0a1220', 0.28), 1.4);
      }
      // Crisp top home-run rail
      line(ctx, [[0, wallTopY], [DEFAULT_W, wallTopY]], p.wallTrim, 3.8);
    }

    // Distance markers painted on wall
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fffbeb';
    const distY = wallBaseY - 8;
    ctx.fillText(stadium.fence.lf + 'm', 66, distY);
    ctx.fillText(stadium.fence.lcf + 'm', 265, distY);
    // P7-11: 마운드 투수(가운데)와 겹치지 않게 가운데 표기는 오른쪽으로 비켜 쓴다
    ctx.fillText('중앙 ' + stadium.fence.cf + 'm', 552, distY);
    ctx.fillText(stadium.fence.rcf + 'm', 695, distY);
    ctx.fillText(stadium.fence.rf + 'm', 894, distY);

    // Foul poles left & right
    for (const fx of [36, 924]) {
      line(ctx, [[fx, 55], [fx, wallBaseY]], '#facc15', 5);
      line(ctx, [[fx + (fx < 480 ? 8 : -8), 64], [fx + (fx < 480 ? 8 : -8), wallBaseY - 12]], rgba('#fef08a', 0.6), 2);
      for (let ny = 70; ny < wallBaseY - 18; ny += 16) {
        line(ctx, [[fx, ny], [fx + (fx < 480 ? 8 : -8), ny]], rgba('#fef08a', 0.55), 1.2);
      }
    }

    // 7. Field Grass + Mow Pattern (278..540)
    const grassA = tintForDaypart(p.grassA, dp, 'grass');
    const grassB = tintForDaypart(p.grassB, dp, 'grass');
    const dirt = tintForDaypart(p.dirt, dp, 'dirt');
    const dirtDark = mixHex(dirt, '#4a2511', 0.25);

    // Warning track strip right below wall
    ctx.fillStyle = mixHex(dirt, '#3d2415', 0.12);
    ctx.fillRect(0, wallBaseY, DEFAULT_W, 11);

    // Grass base
    const grassTop = wallBaseY + 10;
    const grassGrad = ctx.createLinearGradient(0, grassTop, 0, DEFAULT_H);
    grassGrad.addColorStop(0, grassB);
    grassGrad.addColorStop(0.55, grassA);
    grassGrad.addColorStop(1, mixHex(grassA, dp === 'day' ? '#164d32' : '#0d3624', dp === 'day' ? 0.12 : 0.24));
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, grassTop, DEFAULT_W, DEFAULT_H - grassTop);

    // Crisp short daytime shadow vs long dusk sunset shadow along outfield wall base
    if (dp === 'day' && stadium.roof !== 'dome') {
      const wSh = ctx.createLinearGradient(0, wallBaseY, 0, wallBaseY + 15);
      wSh.addColorStop(0, 'rgba(10,30,22,0.38)');
      wSh.addColorStop(0.65, 'rgba(10,30,22,0.16)');
      wSh.addColorStop(1, 'rgba(10,30,22,0)');
      ctx.fillStyle = wSh;
      ctx.fillRect(0, wallBaseY, DEFAULT_W, 15);
    } else if (dp === 'dusk' && stadium.roof !== 'dome') {
      const wSh = ctx.createLinearGradient(0, wallBaseY, 0, wallBaseY + 38);
      wSh.addColorStop(0, 'rgba(38,14,44,0.40)');
      wSh.addColorStop(0.55, 'rgba(38,14,44,0.18)');
      wSh.addColorStop(1, 'rgba(38,14,44,0)');
      ctx.fillStyle = wSh;
      ctx.fillRect(0, wallBaseY, DEFAULT_W, 38);
    }

    // Perspective Mow Pattern
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, grassTop, DEFAULT_W, DEFAULT_H - grassTop);
    ctx.clip();
    if (p.mowPattern === 'stripe') {
      for (let i = -5; i <= 5; i++) {
        if ((i + 10) % 2 !== 0) continue;
        const topX0 = 480 + i * 56;
        const topX1 = topX0 + 56;
        const botX0 = 480 + i * 138;
        const botX1 = botX0 + 138;
        poly(ctx, [[topX0, grassTop], [topX1, grassTop], [botX1, DEFAULT_H], [botX0, DEFAULT_H]], rgba(grassB, 0.55));
      }
    } else if (p.mowPattern === 'checker') {
      const bands = 7;
      for (let row = 0; row < bands; row++) {
        const y0 = grassTop + Math.pow(row / bands, 1.55) * (DEFAULT_H - grassTop);
        const y1 = grassTop + Math.pow((row + 1) / bands, 1.55) * (DEFAULT_H - grassTop);
        const spread0 = lerp(52, 138, (y0 - grassTop) / (DEFAULT_H - grassTop));
        const spread1 = lerp(52, 138, (y1 - grassTop) / (DEFAULT_H - grassTop));
        for (let col = -6; col <= 6; col++) {
          if ((row + col + 20) % 2 !== 0) continue;
          poly(ctx, [
            [480 + col * spread0, y0],
            [480 + (col + 1) * spread0, y0],
            [480 + (col + 1) * spread1, y1],
            [480 + col * spread1, y1]
          ], rgba(grassB, 0.52));
        }
      }
    } else {
      // 'fan' radial sunburst strips from home plate (480, 468)
      const ox = 480;
      const oy = 472;
      const wedges = 14;
      for (let i = 0; i < wedges; i += 2) {
        const a0 = Math.PI + (i / wedges) * Math.PI;
        const a1 = Math.PI + ((i + 1) / wedges) * Math.PI;
        poly(ctx, [
          [ox, oy],
          [ox + Math.cos(a0) * 860, oy + Math.sin(a0) * 520],
          [ox + Math.cos(a1) * 860, oy + Math.sin(a1) * 520]
        ], rgba(grassB, 0.52));
      }
    }
    ctx.restore();

    // 8. Infield Dirt Arc & Diamond Cutout (aligned to v7-desktop-batting.png!)
    // Outer infield dirt arc (positioned cleanly so outfield grass & mow pattern shine!)
    ctx.fillStyle = dirt;
    ctx.beginPath();
    ctx.moveTo(0, 404);
    ctx.quadraticCurveTo(480, 286, 960, 404);
    ctx.lineTo(960, DEFAULT_H);
    ctx.lineTo(0, DEFAULT_H);
    ctx.closePath();
    ctx.fill();

    // Infield grass diamond (center turf around mound with matching stadium mow pattern!)
    poly(ctx, [[480, 294], [755, 336], [480, 414], [205, 336]], grassA, dirtDark, 2);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(480, 294);
    ctx.lineTo(755, 336);
    ctx.lineTo(480, 414);
    ctx.lineTo(205, 336);
    ctx.closePath();
    ctx.clip();
    if (p.mowPattern === 'checker') {
      for (let row = 0; row < 5; row++) {
        const y0 = 294 + row * 24;
        for (let col = 0; col < 14; col++) {
          if ((row + col) % 2 === 0) {
            ctx.fillStyle = rgba(grassB, 0.56);
            ctx.fillRect(205 + col * 40, y0, 40, 24);
          }
        }
      }
    } else if (p.mowPattern === 'fan') {
      for (let i = 0; i < 12; i += 2) {
        const a0 = Math.PI + (i / 12) * Math.PI;
        const a1 = Math.PI + ((i + 1) / 12) * Math.PI;
        poly(ctx, [[480, 464], [480 + Math.cos(a0) * 380, 464 + Math.sin(a0) * 260], [480 + Math.cos(a1) * 380, 464 + Math.sin(a1) * 260]], rgba(grassB, 0.52));
      }
    } else {
      for (let sx = 200; sx < 760; sx += 44) {
        ctx.fillStyle = rgba(grassB, 0.5);
        ctx.fillRect(sx, 290, 22, 130);
      }
    }
    ctx.restore();

    // Pitcher's mound (centered at x=480, y=306 matching athlete(480, 302))
    if (dp === 'day') {
      // Crisp short midday shadow under mound
      ctx.fillStyle = 'rgba(15, 36, 26, 0.22)';
      ctx.beginPath();
      ctx.ellipse(477, 311, 56, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (dp === 'dusk') {
      // Longer angled twilight shadow
      ctx.fillStyle = 'rgba(38, 16, 42, 0.24)';
      ctx.beginPath();
      ctx.ellipse(466, 313, 62, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = mixHex(dirt, '#ffe2bd', 0.12);
    ctx.beginPath();
    ctx.ellipse(480, 306, 56, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dirtDark;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Pitcher's rubber
    ctx.fillStyle = '#fff9eb';
    ctx.fillRect(465, 303, 30, 4.5);

    // 1B & 3B bases
    poly(ctx, [[758, 326], [776, 331], [760, 337], [742, 331]], '#fffdf5', '#475569', 1.2);
    poly(ctx, [[202, 326], [218, 331], [200, 337], [184, 331]], '#fffdf5', '#475569', 1.2);

    // Foul lines (white chalk from home plate to corners)
    line(ctx, [[36, wallBaseY + 2], [480, 464], [924, wallBaseY + 2]], '#fff7e0', 3.4);

    // Batter's boxes (left & right of home plate)
    ctx.strokeStyle = 'rgba(255,248,225,0.88)';
    ctx.lineWidth = 3;
    poly(ctx, [[276, 444], [412, 444], [388, 534], [216, 534]], null, 'rgba(255,248,225,0.88)', 3);
    poly(ctx, [[548, 444], [684, 444], [744, 534], [572, 534]], null, 'rgba(255,248,225,0.88)', 3);

    // Home plate (aligned at x=480, y=458)
    poly(ctx, [
      [444, 448], [516, 448], [522, 462], [480, 480], [438, 462]
    ], '#f8fafc', '#1e293b', 2.4);

    // Daypart atmospheric lighting pass
    if (dp === 'day') {
      const sunWash = ctx.createRadialGradient(DEFAULT_W * 0.82, 48, 30, DEFAULT_W * 0.72, 160, 620);
      sunWash.addColorStop(0, 'rgba(255,253,234,0.20)');
      sunWash.addColorStop(0.5, 'rgba(255,250,224,0.08)');
      sunWash.addColorStop(1, 'rgba(255,250,224,0)');
      ctx.fillStyle = sunWash;
      ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);
    } else if (dp === 'dusk') {
      const sunsetWash = ctx.createLinearGradient(0, 0, 0, DEFAULT_H);
      sunsetWash.addColorStop(0, 'rgba(255,142,68,0.12)');
      sunsetWash.addColorStop(0.52, 'rgba(255,156,82,0.18)');
      sunsetWash.addColorStop(1, 'rgba(84,32,68,0.14)');
      ctx.fillStyle = sunsetWash;
      ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);
    } else if (dp === 'night') {
      const vig = ctx.createRadialGradient(480, 300, 170, 480, 290, 560);
      vig.addColorStop(0, 'rgba(255,255,255,0)');
      vig.addColorStop(1, 'rgba(3,9,22,0.38)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);
    }

    ctx.restore();
  }

  function drawRearDynamic(ctx, w, h, stadium, opts) {
    const dp = daypart(opts.daypart);
    const t = Number(opts.t) || 0;
    const lowSpec = Boolean(opts.lowSpec);
    const rain = Boolean(opts.rain);
    const lm = stadium.landmark;

    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    // 1. Light tower halos & floodlight beams (dusk/night)
    if (dp !== 'day') {
      const isFlame = lm === 'flame_towers';
      const towerPts = stadium.roof === 'dome'
        ? [[220, 46], [480, 14], [740, 46]]
        : isFlame
          ? [[155, 34], [315, 52], [645, 52], [805, 34]]
          : lm === 'castle_wall'
            ? [[122, 40], [838, 40]]
            : lm === 'lighthouse'
              ? [[195, 40], [825, 40]]
              : [[205, 40], [755, 40]];
      const alpha = dp === 'night' ? (lowSpec ? 0.42 : 0.62) : 0.30;
      const glowCol = isFlame ? '#ffb347' : stadium.roof === 'dome' ? '#e9d5ff' : '#ccf6ff';
      for (const [lx, ly] of towerPts) {
        const pulse = lowSpec ? 1 : 0.94 + 0.06 * Math.sin(t * 2.5 + lx * 0.02);
        const rad = (isFlame ? 105 : 135) * pulse;
        const gGlow = ctx.createRadialGradient(lx, ly, 4, lx, ly, rad);
        gGlow.addColorStop(0, rgba(glowCol, alpha));
        gGlow.addColorStop(0.45, rgba(glowCol, alpha * 0.32));
        gGlow.addColorStop(1, rgba(glowCol, 0));
        ctx.fillStyle = gGlow;
        ctx.fillRect(lx - rad, Math.max(0, ly - rad), rad * 2, rad * 2);
        if (dp === 'night' && !lowSpec) {
          const targetX = lerp(lx, 480, 0.52);
          const beam = ctx.createLinearGradient(lx, ly, targetX, 340);
          beam.addColorStop(0, rgba(glowCol, 0.14));
          beam.addColorStop(1, rgba(glowCol, 0));
          poly(ctx, [[lx - 18, ly + 8], [lx + 18, ly + 8], [targetX + 120, 340], [targetX - 120, 340]], beam);
        }
      }
    }

    // 2. Landmark live micro-animations (disabled in lowSpec)
    if (!lowSpec) {
      if (lm === 'lighthouse') {
        // Rotating lighthouse beam sweep
        const sweep = Math.sin(t * 1.15);
        const beamAlpha = dp === 'day' ? 0.14 : dp === 'dusk' ? 0.34 : 0.48;
        const lx = 682;
        const ly = 62;
        const dir = sweep >= 0 ? 1 : -1;
        const len = 140 + Math.abs(sweep) * 160;
        const gBeam = ctx.createLinearGradient(lx, ly, lx + dir * len, ly - 24);
        gBeam.addColorStop(0, rgba('#fef08a', beamAlpha));
        gBeam.addColorStop(1, rgba('#fef08a', 0));
        poly(ctx, [[lx, ly - 5], [lx + dir * len, ly - 44], [lx + dir * len, ly + 22], [lx, ly + 5]], gBeam);
      } else if (lm === 'gear_board') {
        // Animated orange gear overlays spinning gently
        drawGear(ctx, 405, 76, 30, 23, 9, t * 0.7, '#f97316', '#0f172a', '#334155');
        drawGear(ctx, 555, 76, 30, 23, 9, -t * 0.7, '#f97316', '#0f172a', '#334155');
      } else if (lm === 'ocean_gulls') {
        // Gliding foreground gulls
        const gullCol = dp === 'night' ? '#e0f2fe' : '#ffffff';
        for (let i = 0; i < 3; i++) {
          const gx = ((((t * (22 + i * 7) + i * 280) % 1020) + 1020) % 1020) - 30;
          const gy = 58 + i * 22 + Math.sin(t * 2.4 + i * 2) * 5;
          const flap = Math.sin(t * 5.2 + i * 1.7) * 5;
          ctx.strokeStyle = gullCol;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(gx - 12, gy + flap);
          ctx.quadraticCurveTo(gx - 5, gy - 5, gx, gy);
          ctx.quadraticCurveTo(gx + 5, gy - 5, gx + 12, gy + flap);
          ctx.stroke();
        }
      } else if (lm === 'rocket_tower' && dp !== 'day') {
        // Subtle glowing thruster ring under rocket
        const pulse = 0.55 + 0.35 * Math.sin(t * 4.0);
        const rg = ctx.createRadialGradient(685, 204, 2, 685, 204, 34);
        rg.addColorStop(0, rgba('#fde047', 0.7 * pulse));
        rg.addColorStop(0.5, rgba('#ef4444', 0.4 * pulse));
        rg.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(650, 170, 70, 70);
      }
    }

    // 3. Night/Dusk crowd phone sparkles
    if (dp !== 'day') {
      const sparkCount = lowSpec ? 14 : (dp === 'night' ? 46 : 20);
      for (let i = 0; i < sparkCount; i++) {
        const phase = Math.sin(t * 3.1 + i * 2.37);
        if (phase < 0.25) continue;
        const sx = 24 + ((i * 89 + 41) % 912);
        const sy = 154 + ((i * 37) % 82);
        if (lm === 'hawk_wall' && sx < 420) continue;
        const a = (phase - 0.25) * (dp === 'night' ? 1.15 : 0.65);
        circle(ctx, sx, sy, 1.8, rgba('#fffbeb', a));
      }
    }

    // 4. Drizzle / rain streaks
    if (rain) {
      drawRain(ctx, DEFAULT_W, DEFAULT_H, t, lowSpec);
    }

    ctx.restore();
  }

  function drawRain(ctx, w, h, t, lowSpec) {
    ctx.save();
    ctx.fillStyle = 'rgba(14, 30, 52, 0.14)';
    ctx.fillRect(0, 0, w, h);
    const drops = lowSpec ? 45 : 120;
    ctx.strokeStyle = 'rgba(204, 236, 255, 0.42)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    const spanY = h + 40;
    for (let i = 0; i < drops; i++) {
      const seedX = (i * 173 + 29) % w;
      const seedY = (i * 97 + 53) % h;
      const speed = 420 + (i % 5) * 55;
      const y = ((((seedY + t * speed) % spanY) + spanY) % spanY) - 20;
      const x = (((seedX - t * 95) % w) + w) % w;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 18);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ---- Top-Down View (Fielding View, 960x540 space) ----

  function fenceRadiusPx(distMeters) {
    return 256 + (distMeters - 95) * 3.8;
  }

  function topFenceRadius(stadium, angle) {
    return fenceRadiusPx(fenceDistance(stadium, angle));
  }

  function buildFencePolygon(stadium, cx, cy, scaleR, extraOffset, steps) {
    const pts = [];
    const n = steps || 36;
    const isHex = stadium.landmark === 'hex_roof';
    if (isHex) {
      // Crisp 5-vertex angular outfield polygon subdivided along straight edges for smooth crowd seating!
      const corners = [-45, -22.5, 0, 22.5, 45].map(deg => {
        const d = fenceDistance(stadium, deg);
        const r = fenceRadiusPx(d) * scaleR + (extraOffset || 0);
        const rad = ((deg - 90) * Math.PI) / 180;
        return [cx + Math.cos(rad) * r, cy + Math.sin(rad) * r, deg, d];
      });
      const segSub = Math.max(2, Math.round(n / 4));
      for (let s = 0; s < corners.length - 1; s++) {
        const a = corners[s];
        const b = corners[s + 1];
        for (let k = 0; k < segSub; k++) {
          const u = k / segSub;
          pts.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u)]);
        }
      }
      pts.push(corners[corners.length - 1]);
      return pts;
    }
    for (let i = 0; i <= n; i++) {
      const deg = -45 + (90 * i) / n;
      const d = fenceDistance(stadium, deg);
      const r = fenceRadiusPx(d) * scaleR + (extraOffset || 0);
      const rad = ((deg - 90) * Math.PI) / 180;
      pts.push([cx + Math.cos(rad) * r, cy + Math.sin(rad) * r, deg, d]);
    }
    return pts;
  }

  function drawTopWaterBackdrop(ctx, stadium, dp) {
    const lm = stadium.landmark;
    if (lm === 'ocean_gulls') {
      // Sparkling ocean bay stretching behind the outfield shoreline (drawn BEFORE stadium bowl!)
      const sea = ctx.createLinearGradient(0, 0, 0, 185);
      sea.addColorStop(0, dp === 'day' ? '#0284c7' : dp === 'dusk' ? '#58335e' : '#06203d');
      sea.addColorStop(1, dp === 'day' ? '#38bdf8' : dp === 'dusk' ? '#c85a58' : '#0c4373');
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, DEFAULT_W, 178);
      // Coastal shoreline boardwalk edge
      line(ctx, [[0, 178], [DEFAULT_W, 178]], dp === 'day' ? '#e2e8f0' : '#334155', 5);
      for (let i = 0; i < 16; i++) {
        const wx = 30 + ((i * 83) % 890);
        const wy = 16 + (i % 6) * 24;
        line(ctx, [[wx, wy], [wx + 24, wy]], 'rgba(224,242,254,0.42)', 2);
      }
    } else if (lm === 'lighthouse') {
      // Incheon coastal harbor on upper-right waterfront (drawn BEFORE stadium bowl!)
      const waterGrad = ctx.createLinearGradient(580, 0, 960, 260);
      waterGrad.addColorStop(0, dp === 'day' ? '#0284c7' : dp === 'dusk' ? '#5c335e' : '#0a2d54');
      waterGrad.addColorStop(1, dp === 'day' ? '#38bdf8' : dp === 'dusk' ? '#c9625c' : '#0e4575');
      poly(ctx, [[620, 0], [960, 0], [960, 280], [780, 232], [655, 118]], waterGrad);
      line(ctx, [[620, 0], [655, 118], [780, 232], [960, 280]], dp === 'day' ? '#e2e8f0' : '#334155', 4);
    }
  }

  function drawTopLandmark(ctx, stadium, dp, homeX, homeY, outerPts, lowSpec) {
    const p = stadium.palette;
    const lm = stadium.landmark;
    ctx.save();

    if (lm === 'dome_ring') {
      // Translucent overhead dome truss arcs + twin outfield scoreboards
      ctx.strokeStyle = rgba('#d8b4fe', dp === 'day' ? 0.55 : 0.45);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(homeX, homeY - 195, 345, 250, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba('#f472b6', 0.65);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(homeX, homeY - 195, 330, 236, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Twin scoreboards flanking CF
      for (const sx of [homeX - 115, homeX + 115]) {
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(sx - 38, 16, 76, 22, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(sx - 30, 22, 34, 5);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(sx + 8, 22, 22, 5);
      }
    } else if (lm === 'castle_wall') {
      // Crenellated fortress wall & 2 round castle turrets behind outfield
      const stone = dp === 'day' ? '#cbd5e1' : '#64748b';
      for (let i = 0; i < outerPts.length; i += 3) {
        const [ox, oy] = outerPts[i];
        ctx.fillStyle = stone;
        ctx.fillRect(ox - 5, oy - 5, 10, 10);
      }
      for (const idx of [Math.floor(outerPts.length * 0.2), Math.floor(outerPts.length * 0.8)]) {
        const [tx, ty] = outerPts[idx];
        circle(ctx, tx, ty - 6, 17, '#1e3a8a', '#f8fafc', 3);
        circle(ctx, tx, ty - 6, 7, '#60a5fa');
      }
    } else if (lm === 'forest_silhouette') {
      // Lush pine tree clusters ringing the deep outfield perimeter (fits cleanly inside viewport)
      const rng = seeded('wolf-top');
      const count = lowSpec ? 22 : 42;
      for (let i = 0; i < count; i++) {
        const deg = -54 + (108 * i) / (count - 1) + (rng() - 0.5) * 4;
        const d = fenceDistance(stadium, clamp(deg, -45, 45));
        const r = fenceRadiusPx(d) + 46 + rng() * 20;
        const rad = ((deg - 90) * Math.PI) / 180;
        const tx = homeX + Math.cos(rad) * r;
        const ty = Math.max(14, homeY + Math.sin(rad) * r);
        const tr = 10 + rng() * 8;
        circle(ctx, tx, ty, tr, dp === 'day' ? '#14532d' : '#0b2e1e', '#051910', 1.4);
        circle(ctx, tx - 2, ty - 2, tr * 0.55, dp === 'day' ? '#22c55e' : '#15803d');
      }
    } else if (lm === 'lighthouse') {
      // Red/white circular lighthouse tower perched on harbor pier (water already drawn behind bowl!)
      const lx = 755;
      const ly = 96;
      // Harbor pier jetty under lighthouse
      poly(ctx, [[lx - 38, ly + 18], [lx + 18, ly - 18], [lx + 26, ly - 6], [lx - 26, ly + 30]], '#94a3b8', '#0f172a', 1.5);
      circle(ctx, lx, ly, 22, '#f8fafc', '#0f172a', 2.5);
      circle(ctx, lx, ly, 15, '#dc2626');
      circle(ctx, lx, ly, 8, '#fef08a', '#0f172a', 1.8);
      // Light cone sweeping across harbor
      poly(ctx, [[lx, ly], [lx - 78, ly - 52], [lx - 44, ly - 88]], rgba('#fef08a', dp === 'day' ? 0.18 : 0.34));
    } else if (lm === 'rocket_tower') {
      // Red launchpad & sleek top-down rocket silhouette behind right-center!
      const rx = 684;
      const ry = 92;
      circle(ctx, rx, ry, 28, '#27272a', '#ef4444', 3);
      circle(ctx, rx, ry, 18, '#18181b', '#f87171', 1.5);
      // Rocket body & fins angled boldly
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(-0.55);
      poly(ctx, [[-14, 14], [-22, 26], [-8, 20]], '#dc2626');
      poly(ctx, [[14, 14], [22, 26], [8, 20]], '#dc2626');
      poly(ctx, [[0, -28], [11, 16], [-11, 16]], '#f4f4f5', '#09090b', 2);
      poly(ctx, [[0, -28], [7, -8], [-7, -8]], '#ef4444');
      ctx.restore();
    } else if (lm === 'hawk_wall') {
      // Extra-thick highlighted 「호크 월」 along left-to-left-center with cast shadow!
      const leftSeg = buildFencePolygon(stadium, homeX, homeY, 1, 0, 24).filter(pt => pt[2] <= -8);
      if (leftSeg.length >= 2) {
        // Cast shadow inside warning track
        ctx.strokeStyle = 'rgba(10, 18, 32, 0.42)';
        ctx.lineWidth = 18;
        ctx.beginPath();
        leftSeg.forEach(([x, y], i) => i ? ctx.lineTo(x + 8, y + 8) : ctx.moveTo(x + 8, y + 8));
        ctx.stroke();
        // Thick towering gold-trimmed wall
        ctx.strokeStyle = '#1e3248';
        ctx.lineWidth = 14;
        ctx.beginPath();
        leftSeg.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.stroke();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        leftSeg.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.stroke();
        // Label
        ctx.font = '900 12px system-ui, sans-serif';
        ctx.fillStyle = '#fde047';
        ctx.textAlign = 'center';
        ctx.fillText('호크 월', 265, 165);
      }
    } else if (lm === 'hex_roof') {
      // Architectural hexagonal roof canopy wings hugging the upper outfield & side stands (never cutting across field!)
      const roofFill = rgba(p.roof, dp === 'day' ? 0.88 : 0.82);
      const outerRim = buildFencePolygon(stadium, homeX, homeY, 1, 66, 20);
      const innerRim = buildFencePolygon(stadium, homeX, homeY, 1, 30, 20);
      poly(ctx, [
        ...outerRim.map(([x, y]) => [x, y]),
        ...innerRim.slice().reverse().map(([x, y]) => [x, y])
      ], roofFill, '#f59e0b', 3);
      // Faceted hexagonal roof ribs
      for (let i = 0; i < outerRim.length; i += 5) {
        line(ctx, [[innerRim[i][0], innerRim[i][1]], [outerRim[i][0], outerRim[i][1]]], '#fbbf24', 2.4);
      }
    } else if (lm === 'flame_towers') {
      // 4 large fiery flame-shaped floodlight pylons replacing standard masts
      const pylons = [[164, 126], [796, 126], [174, 408], [786, 408]];
      for (const [px, py] of pylons) {
        circle(ctx, px, py, 18, '#991b1b', '#ffd23f', 2.8);
        drawStar(ctx, px, py, 13, 5.5, 6, '#ffd23f', '#e8452c', 1.2);
      }
    } else if (lm === 'ocean_gulls') {
      // Soaring white seagulls over the ocean bay behind the outfield stands!
      for (const [gx, gy, gs] of [[110, 48, 1.1], [202, 28, 0.9], [755, 34, 1.1], [842, 62, 0.95], [160, 108, 0.85], [810, 118, 0.85]]) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4 * gs;
        ctx.beginPath();
        ctx.moveTo(gx - 10 * gs, gy + 2 * gs);
        ctx.quadraticCurveTo(gx - 4 * gs, gy - 6 * gs, gx, gy);
        ctx.quadraticCurveTo(gx + 4 * gs, gy - 6 * gs, gx + 10 * gs, gy + 2 * gs);
        ctx.stroke();
      }
    } else if (lm === 'gear_board') {
      // Interlocking iron & orange cogwheels mounted neatly behind center field
      drawGear(ctx, homeX - 56, 38, 24, 18, 10, 0.2, '#475569', '#f97316', '#0f172a');
      drawGear(ctx, homeX + 56, 38, 24, 18, 10, -0.2, '#475569', '#f97316', '#0f172a');
      drawGear(ctx, homeX, 32, 30, 23, 12, 0.1, '#f97316', '#0f172a', '#334155');
    } else if (lm === 'star_arch') {
      // Golden star arch crowning center field cleanly inside frame
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(homeX, homeY - 68, 346, -Math.PI * 0.67, -Math.PI * 0.33);
      ctx.stroke();
      for (const a of [-0.61, -0.5, -0.39]) {
        const rad = a * Math.PI;
        drawStar(ctx, homeX + Math.cos(rad) * 346, homeY - 68 + Math.sin(rad) * 346, a === -0.5 ? 16 : 11, a === -0.5 ? 7 : 5, 5, '#fde047', '#1e2959', 2);
      }
    }

    ctx.restore();
  }

  function paintTopStatic(ctx, w, h, stadium, dp, lowSpec) {
    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    const p = stadium.palette;
    const homeX = 480;
    const homeY = 444;
    const bases = [
      [480, 444],
      [574, 349],
      [480, 262],
      [386, 349]
    ];

    // 1. Surrounding exterior ground / atmosphere
    const bg = ctx.createRadialGradient(homeX, 270, 110, homeX, 270, 560);
    if (dp === 'day') {
      bg.addColorStop(0, '#6db27b');
      bg.addColorStop(1, '#3b745c');
    } else if (dp === 'dusk') {
      bg.addColorStop(0, '#6e4359');
      bg.addColorStop(1, '#261834');
    } else {
      bg.addColorStop(0, '#142a40');
      bg.addColorStop(1, '#060d1c');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);

    // Ocean / harbor backdrop behind park for marine parks (drawn BEFORE stadium bowl!)
    drawTopWaterBackdrop(ctx, stadium, dp);

    // 2. Compute exact asymmetric fence points from stadium.fence
    const fencePts = buildFencePolygon(stadium, homeX, homeY, 1, 0, 36);
    const trackPts = buildFencePolygon(stadium, homeX, homeY, 1, -16, 36);
    const standOuterOffset = stadium.landmark === 'lighthouse' ? 26 : 48;
    const outerPts = buildFencePolygon(stadium, homeX, homeY, 1, standOuterOffset, 36);

    // 3. Stadium exterior bowl & stands hugging the asymmetric contour
    const standA = tintForDaypart(p.standA, dp, 'stand');
    const standB = tintForDaypart(p.standB, dp, 'stand');
    const bowlPoly = [
      [homeX, homeY + 62],
      [homeX - 115, homeY + 12],
      ...outerPts.map(([x, y]) => [x, y]),
      [homeX + 115, homeY + 12]
    ];
    poly(ctx, bowlPoly, standA, '#0a1424', 3);

    // Concentric stand rows + crowd dots along the asymmetric outfield & foul stands
    const seatRows = lowSpec ? 3 : 5;
    const crowdCols = [p.wallTrim, '#f8fafc', '#fbbf24', '#38bdf8', '#fb7185', mixHex(p.standB, '#ffffff', 0.3)];
    for (let r = 0; r < seatRows; r++) {
      const off = 14 + r * ((standOuterOffset - 16) / seatRows);
      const rowPts = buildFencePolygon(stadium, homeX, homeY, 1, off, 36);
      line(ctx, rowPts.map(([x, y]) => [x, y]), r % 2 === 0 ? standB : rgba('#ffffff', 0.16), 2.2);
      const step = lowSpec ? 2 : 1;
      for (let i = 0; i < rowPts.length; i += step) {
        const [sx, sy] = rowPts[i];
        circle(ctx, sx, sy, 1.9, crowdCols[(i * 7 + r * 13) % crowdCols.length]);
      }
    }
    // Lower foul-line grandstands (1B & 3B sides)
    poly(ctx, [[homeX - 24, homeY + 46], [homeX - 172, homeY - 102], [homeX - 196, homeY - 78], [homeX - 54, homeY + 58]], standB, '#0a1424', 2);
    poly(ctx, [[homeX + 24, homeY + 46], [homeX + 172, homeY - 102], [homeX + 196, homeY - 78], [homeX + 54, homeY + 58]], standB, '#0a1424', 2);

    // 4. Foul Territory Dirt + Warning Track + Fair Outfield Grass
    const grassA = tintForDaypart(p.grassA, dp, 'grass');
    const grassB = tintForDaypart(p.grassB, dp, 'grass');
    const dirt = tintForDaypart(p.dirt, dp, 'dirt');
    const wallCol = tintForDaypart(p.wall, dp, 'wall');

    // Complete field interior (foul + fair inside fence)
    const fieldInterior = [
      [homeX, homeY + 34],
      [homeX - 74, homeY - 16],
      ...fencePts.map(([x, y]) => [x, y]),
      [homeX + 74, homeY - 16]
    ];
    poly(ctx, fieldInterior, mixHex(dirt, '#3a2010', 0.12));

    // Grass clipped to track polygon (leaving crisp warning track around asymmetric fence!)
    const grassPoly = [
      [homeX, homeY + 12],
      [homeX - 52, homeY - 22],
      ...trackPts.map(([x, y]) => [x, y]),
      [homeX + 52, homeY - 22]
    ];
    ctx.save();
    ctx.beginPath();
    grassPoly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = grassA;
    ctx.fill();
    ctx.clip();

    // Mow pattern inside asymmetric field!
    if (p.mowPattern === 'stripe') {
      for (let x = 140; x < 820; x += 28) {
        ctx.fillStyle = rgba(grassB, 0.72);
        ctx.fillRect(x, 30, 14, 440);
      }
    } else if (p.mowPattern === 'checker') {
      const sz = 24;
      for (let x = 140; x < 820; x += sz) {
        for (let y = 30; y < 480; y += sz) {
          if ((Math.floor(x / sz) + Math.floor(y / sz)) % 2 === 0) {
            ctx.fillStyle = rgba(grassB, 0.65);
            ctx.fillRect(x, y, sz, sz);
          }
        }
      }
    } else {
      // 'fan' radial sunburst from home plate
      for (let i = 0; i < 16; i += 2) {
        const a0 = -Math.PI * 0.85 + (i / 16) * Math.PI * 0.7;
        const a1 = -Math.PI * 0.85 + ((i + 1) / 16) * Math.PI * 0.7;
        poly(ctx, [
          [homeX, homeY],
          [homeX + Math.cos(a0) * 460, homeY + Math.sin(a0) * 460],
          [homeX + Math.cos(a1) * 460, homeY + Math.sin(a1) * 460]
        ], rgba(grassB, 0.68));
      }
    }
    ctx.restore();

    // 5. Asymmetric Outfield Wall (thick wall + bright top trim)
    ctx.lineJoin = 'round';
    line(ctx, fencePts.map(([x, y]) => [x, y]), wallCol, 9);
    line(ctx, fencePts.map(([x, y]) => [x, y]), p.wallTrim, 3);

    // 6. Infield Dirt Cutout, Basepaths, Infield Grass Diamond, Mound, Bases
    // Infield dirt arc centered around pitcher mound
    ctx.fillStyle = dirt;
    ctx.beginPath();
    ctx.arc(homeX, 344, 134, Math.PI * 1.12, Math.PI * 1.88);
    ctx.lineTo(bases[1][0] + 18, bases[1][1] + 6);
    ctx.lineTo(homeX + 24, homeY + 12);
    ctx.lineTo(homeX - 24, homeY + 12);
    ctx.lineTo(bases[3][0] - 18, bases[3][1] + 6);
    ctx.closePath();
    ctx.fill();

    // Infield grass diamond
    poly(ctx, [
      [homeX, homeY - 22],
      [bases[1][0] - 20, bases[1][1]],
      [homeX, bases[2][1] + 20],
      [bases[3][0] + 20, bases[3][1]]
    ], grassA, mixHex(dirt, '#4a2511', 0.2), 1.5);

    // Home plate dirt circle & mound
    circle(ctx, homeX, homeY, 24, dirt);
    circle(ctx, homeX, 341, 18, mixHex(dirt, '#ffdab5', 0.14), mixHex(dirt, '#4a2511', 0.25), 1.5);
    ctx.fillStyle = '#fff9ec';
    ctx.fillRect(homeX - 7, 339, 14, 3.5);

    // Crisp white foul lines from home plate to LF & RF corners
    const lfCorner = fencePts[0];
    const rfCorner = fencePts[fencePts.length - 1];
    line(ctx, [[lfCorner[0], lfCorner[1]], [homeX, homeY], [rfCorner[0], rfCorner[1]]], '#fff9e6', 2.4);

    // Foul poles
    circle(ctx, lfCorner[0], lfCorner[1], 4.5, '#facc15', '#0f172a', 1.2);
    circle(ctx, rfCorner[0], rfCorner[1], 4.5, '#facc15', '#0f172a', 1.2);

    // Bases (1B, 2B, 3B) + Home Plate
    for (let i = 1; i <= 3; i++) {
      const [bx, by] = bases[i];
      poly(ctx, [[bx, by - 6.5], [bx + 6.5, by], [bx, by + 6.5], [bx - 6.5, by]], '#ffffff', '#1e293b', 1.2);
    }
    poly(ctx, [
      [homeX - 6, homeY - 5], [homeX + 6, homeY - 5], [homeX + 6, homeY + 1],
      [homeX, homeY + 7], [homeX - 6, homeY + 1]
    ], '#ffffff', '#1e293b', 1.2);

    // On-deck circles & dugouts
    circle(ctx, homeX - 54, homeY + 8, 7, p.wall, '#fff8dc', 1.5);
    circle(ctx, homeX + 54, homeY + 8, 7, p.wall, '#fff8dc', 1.5);
    ctx.save();
    ctx.translate(homeX - 110, homeY - 38);
    ctx.rotate(Math.PI * 0.25);
    ctx.fillStyle = p.wall;
    ctx.fillRect(-34, -7, 68, 12);
    ctx.strokeStyle = p.wallTrim;
    ctx.strokeRect(-34, -7, 68, 12);
    ctx.restore();
    ctx.save();
    ctx.translate(homeX + 110, homeY - 38);
    ctx.rotate(-Math.PI * 0.25);
    ctx.fillStyle = p.wall;
    ctx.fillRect(-34, -7, 68, 12);
    ctx.strokeStyle = p.wallTrim;
    ctx.strokeRect(-34, -7, 68, 12);
    ctx.restore();

    // Distance markers inside asymmetric fence (LF, LCF, CF, RCF, RF)
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fffbeb';
    const markerAngles = [
      [-42, stadium.fence.lf],
      [-22.5, stadium.fence.lcf],
      [0, stadium.fence.cf],
      [22.5, stadium.fence.rcf],
      [42, stadium.fence.rf]
    ];
    for (const [deg, dist] of markerAngles) {
      const r = fenceRadiusPx(dist) - 24;
      const rad = ((deg - 90) * Math.PI) / 180;
      const mx = homeX + Math.cos(rad) * r;
      const my = homeY + Math.sin(rad) * r;
      ctx.strokeStyle = 'rgba(10, 18, 32, 0.72)';
      ctx.lineWidth = 3;
      ctx.strokeText(String(dist), mx, my + 4);
      ctx.fillText(String(dist), mx, my + 4);
    }

    // 7. Signature Top-Down Landmark!
    drawTopLandmark(ctx, stadium, dp, homeX, homeY, outerPts, lowSpec);

    // 8. Corner Light Towers (4 masts; skipped for dome & flame_towers which have custom pylons)
    if (stadium.roof !== 'dome' && stadium.landmark !== 'flame_towers') {
      for (const [lx, ly] of [[156, 118], [804, 118], [168, 412], [792, 412]]) {
        line(ctx, [[lx, ly], [lx + (lx < homeX ? -20 : 20), ly + 30]], '#94a3b8', 3.5);
        for (let k = -2; k <= 2; k++) {
          circle(ctx, lx + k * 5, ly, 2.7, dp === 'day' ? '#64748b' : dp === 'dusk' ? '#fde68a' : '#f0fcff');
        }
      }
    }

    if (dp === 'dusk') {
      ctx.fillStyle = 'rgba(255,146,72,0.12)';
      ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);
    }

    ctx.restore();
  }

  function drawTopDynamic(ctx, w, h, stadium, opts) {
    const dp = daypart(opts.daypart);
    const t = Number(opts.t) || 0;
    const lowSpec = Boolean(opts.lowSpec);
    const rain = Boolean(opts.rain);

    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    // Night/Dusk floodlight cones from 4 towers
    if (dp !== 'day') {
      const towers = stadium.landmark === 'flame_towers'
        ? [[164, 126], [796, 126], [174, 408], [786, 408]]
        : [[156, 118], [804, 118], [168, 412], [792, 412]];
      const alpha = dp === 'night' ? 0.48 : 0.25;
      const col = stadium.landmark === 'flame_towers' ? '#ffb347' : '#cef6ff';
      for (const [lx, ly] of towers) {
        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 86);
        g.addColorStop(0, rgba(col, alpha));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(lx - 86, ly - 86, 172, 172);
      }

      // Crowd sparkles around the bowl
      const count = lowSpec ? 12 : 34;
      for (let i = 0; i < count; i++) {
        const ph = Math.sin(t * 3.3 + i * 1.9);
        if (ph < 0.35) continue;
        const deg = -48 + (96 * ((i * 29) % 100)) / 100;
        const d = fenceDistance(stadium, clamp(deg, -45, 45));
        const r = fenceRadiusPx(d) + 14 + (i % 3) * 9;
        const rad = ((deg - 90) * Math.PI) / 180;
        circle(ctx, 480 + Math.cos(rad) * r, 444 + Math.sin(rad) * r, 1.8, rgba('#fffbeb', (ph - 0.35) * 1.2));
      }
    }

    if (!lowSpec && stadium.landmark === 'gear_board') {
      drawGear(ctx, 480, 32, 30, 23, 12, t * 0.65, '#f97316', '#0f172a', '#334155');
    }
    if (rain) {
      drawRain(ctx, DEFAULT_W, DEFAULT_H, t, lowSpec);
    }

    ctx.restore();
  }

  // ---- Outfield Replay View (matches atbat.js:drawSideStadium diagonal fence, 960x540) ----

  function paintOutfieldStatic(ctx, w, h, stadium, dp, lowSpec) {
    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    const p = stadium.palette;
    const lm = stadium.landmark;
    const standA = tintForDaypart(p.standA, dp, 'stand');
    const standB = tintForDaypart(p.standB, dp, 'stand');
    const wallCol = tintForDaypart(p.wall, dp, 'wall');
    const grassA = tintForDaypart(p.grassA, dp, 'grass');
    const grassB = tintForDaypart(p.grassB, dp, 'grass');
    const dirt = tintForDaypart(p.dirt, dp, 'dirt');

    // 1. Sky
    drawSky(ctx, DEFAULT_W, DEFAULT_H, 420, dp, stadium, lowSpec);

    // 2. Landmark behind diagonal stands
    ctx.save();
    ctx.translate(0, -18);
    drawRearLandmarkBack(ctx, stadium, dp, lowSpec);
    ctx.restore();

    // 3. Diagonal Outfield Stands (slanted up toward right, matching atbat.js:drawSideStadium)
    const wallPx = clamp(52 + (stadium.wallH - 3.0) * 14, 38, lm === 'hawk_wall' ? 112 : 84);
    const fenceBaseL = 420;
    const fenceBaseR = 340;
    const fenceTopL = fenceBaseL - wallPx;
    const fenceTopR = fenceBaseR - wallPx;
    const standTopL = lm === 'lighthouse' ? fenceTopL - 70 : 206;
    const standTopR = lm === 'lighthouse' ? fenceTopR - 70 : 120;

    poly(ctx, [
      [0, standTopL], [310, lerp(standTopL, standTopR, 0.34)], [DEFAULT_W, standTopR],
      [DEFAULT_W, fenceTopR + 8], [0, fenceTopL + 8]
    ], standA, '#0e1726', 2);

    // Slanted rows & crowd
    const crowdCols = [p.wallTrim, '#f8fafc', '#fbbf24', '#38bdf8', '#fb7185', '#94a3b8'];
    const rows = lowSpec ? 5 : 8;
    const seats = lowSpec ? 52 : 88;
    for (let r = 0; r < rows; r++) {
      const frac = (r + 0.6) / rows;
      const yL = lerp(standTopL, fenceTopL - 6, frac);
      const yR = lerp(standTopR, fenceTopR - 6, frac);
      line(ctx, [[0, yL + 6], [DEFAULT_W, yR + 6]], standB, 2.2);
      for (let s = 0; s < seats; s++) {
        const sx = (s + 0.5) * (DEFAULT_W / seats) + (r % 2) * 4;
        const sy = lerp(yL, yR, sx / DEFAULT_W);
        const col = crowdCols[(s * 17 + r * 7) % crowdCols.length];
        circle(ctx, sx, sy, 2.3, col);
        ctx.fillStyle = (s + r) % 3 === 0 ? p.wall : standB;
        ctx.fillRect(sx - 2, sy + 2, 4.5, 4);
      }
    }

    // 4. Angled Outfield Wall (scales with wallH!)
    const wGrad = ctx.createLinearGradient(0, fenceTopR, 0, fenceBaseL);
    wGrad.addColorStop(0, wallCol);
    wGrad.addColorStop(1, mixHex(wallCol, '#060c18', 0.36));
    poly(ctx, [[0, fenceTopL], [DEFAULT_W, fenceTopR], [DEFAULT_W, fenceBaseR], [0, fenceBaseL]], wGrad, '#0a1220', 2);
    // Padding joints
    for (let x = 60; x < DEFAULT_W; x += 84) {
      const u = x / DEFAULT_W;
      line(ctx, [[x, lerp(fenceTopL, fenceTopR, u)], [x, lerp(fenceBaseL, fenceBaseR, u)]], rgba('#0a1220', 0.35), 1.6);
    }
    // Bright top home-run line
    line(ctx, [[0, fenceTopL], [DEFAULT_W, fenceTopR]], p.wallTrim, 4.8);
    // Painted distance sign on outfield wall
    ctx.save();
    ctx.translate(480, lerp(fenceTopL, fenceTopR, 0.5) + wallPx * 0.55);
    ctx.rotate(-0.083);
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fffbeb';
    ctx.fillText((lm === 'hawk_wall' ? '호크 월 ' + stadium.fence.lf : stadium.fence.cf) + 'm', 0, 7);
    ctx.restore();

    // 5. Foreground Warning Track + Outfield Grass
    poly(ctx, [[0, fenceBaseL], [DEFAULT_W, fenceBaseR], [DEFAULT_W, DEFAULT_H], [0, DEFAULT_H]], grassA);
    // Diagonal mow stripes
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, fenceBaseL);
    ctx.lineTo(DEFAULT_W, fenceBaseR);
    ctx.lineTo(DEFAULT_W, DEFAULT_H);
    ctx.lineTo(0, DEFAULT_H);
    ctx.closePath();
    ctx.clip();
    for (let i = -2; i < 12; i += 2) {
      const x0 = i * 95;
      poly(ctx, [[x0, 320], [x0 + 48, 320], [x0 - 20, DEFAULT_H + 20], [x0 - 68, DEFAULT_H + 20]], rgba(grassB, 0.58));
    }
    ctx.restore();
    // Warning track band
    poly(ctx, [[0, fenceBaseL], [DEFAULT_W, fenceBaseR], [DEFAULT_W, fenceBaseR + 28], [0, fenceBaseL + 36]], dirt);
    line(ctx, [[0, fenceBaseL + 36], [DEFAULT_W, fenceBaseR + 28]], rgba(mixHex(dirt, '#4a2511', 0.35), 0.7), 2);

    // 6. Outfield light towers (framed wide to stay clear of center landmarks/signs)
    if (stadium.roof !== 'dome') {
      const isFlame = lm === 'flame_towers';
      drawRearLightTower(ctx, 98, 62, 212, dp, p.wallTrim, isFlame);
      drawRearLightTower(ctx, 858, 34, 152, dp, p.wallTrim, isFlame);
    }

    ctx.restore();
  }

  function drawOutfieldDynamic(ctx, w, h, stadium, opts) {
    const dp = daypart(opts.daypart);
    const t = Number(opts.t) || 0;
    const lowSpec = Boolean(opts.lowSpec);
    const rain = Boolean(opts.rain);

    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    if (dp !== 'day') {
      const alpha = dp === 'night' ? 0.56 : 0.28;
      const col = stadium.landmark === 'flame_towers' ? '#ffb347' : '#d6f8ff';
      for (const [lx, ly] of [[98, 76], [858, 48]]) {
        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 120);
        g.addColorStop(0, rgba(col, alpha));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(lx - 120, Math.max(0, ly - 120), 240, 240);
      }
      const sparkles = lowSpec ? 12 : 36;
      for (let i = 0; i < sparkles; i++) {
        const ph = Math.sin(t * 3.2 + i * 2.1);
        if (ph < 0.3) continue;
        const sx = 20 + ((i * 79) % 920);
        const base = lerp(230, 150, sx / DEFAULT_W);
        const sy = base + ((i * 23) % 95);
        circle(ctx, sx, sy, 1.8, rgba('#fffbeb', (ph - 0.3) * 1.1));
      }
    }
    if (rain) {
      drawRain(ctx, DEFAULT_W, DEFAULT_H, t, lowSpec);
    }
    ctx.restore();
  }

  // ---- Broadcast Oblique View (Manager Live Field, 720x426 reference) ----

  function paintBroadcastStatic(ctx, w, h, stadium, dp, lowSpec, skipBackdrop) {
    const BW = 720;
    const BH = 426;
    ctx.save();
    ctx.scale(w / BW, h / BH);

    const p = stadium.palette;
    const lm = stadium.landmark;
    const homeX = 360;
    const homeY = 374;
    const bases = [
      [360, 374],
      [445, 289],
      [360, 209],
      [275, 289]
    ];

    // 1. Sky upper horizon band + surrounding stadium apron (omitted when composited inside seamless flyover!)
    if (!skipBackdrop) {
      drawSky(ctx, BW, BH, 145, dp, stadium, lowSpec);
      const groundGrad = ctx.createLinearGradient(0, 130, 0, BH);
      if (dp === 'day') {
        groundGrad.addColorStop(0, '#3e6e58');
        groundGrad.addColorStop(1, '#203d3c');
      } else if (dp === 'dusk') {
        groundGrad.addColorStop(0, '#3c2a47');
        groundGrad.addColorStop(1, '#19142b');
      } else {
        groundGrad.addColorStop(0, '#1e354d');
        groundGrad.addColorStop(1, '#091324');
      }
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, 130, BW, BH - 130);
    }

    // 2. Signature Horizon Landmark anchored neatly behind the stadium rim!
    // P8-06: 플라이오버 합성(skipBackdrop)일 때는 좌우 끝을 부드럽게 지워 띠가 잘려 보이지 않게 한다
    const fadeCanvas = skipBackdrop && typeof document !== 'undefined' ? document.createElement('canvas') : null;
    const lctx = fadeCanvas ? fadeCanvas.getContext('2d') : null;
    if (lctx) { fadeCanvas.width = BW; fadeCanvas.height = BH; }
    const target = lctx || ctx;
    target.save();
    target.scale(BW / DEFAULT_W, 0.56);
    target.translate(0, 14);
    drawRearLandmarkBack(target, stadium, dp, lowSpec);
    target.restore();
    if (lctx) {
      const fade = lctx.createLinearGradient(0, 0, BW, 0);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(0.22, 'rgba(0,0,0,1)');
      fade.addColorStop(0.78, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.globalCompositeOperation = 'destination-in';
      lctx.fillStyle = fade;
      lctx.fillRect(0, 0, BW, BH);
      ctx.drawImage(fadeCanvas, 0, 0);
    }

    // 3. Oblique Asymmetric Outfield Fence (foreshortened y by 0.84 for broadcast camera tilt!)
    const makeOblique = (extraR) => {
      const pts = [];
      const steps = lm === 'hex_roof' ? 4 : 32;
      for (let i = 0; i <= steps; i++) {
        const deg = -45 + (90 * i) / steps;
        const d = fenceDistance(stadium, deg);
        const r = (224 + (d - 95) * 3.15) + (extraR || 0);
        const rad = ((deg - 90) * Math.PI) / 180;
        pts.push([homeX + Math.cos(rad) * r * 1.06, homeY + Math.sin(rad) * r * 0.86, deg, d]);
      }
      return pts;
    };

    const fencePts = makeOblique(0);
    const trackPts = makeOblique(-14);
    const outerPts = makeOblique(lm === 'lighthouse' ? 24 : 48);

    const standA = tintForDaypart(p.standA, dp, 'stand');
    const standB = tintForDaypart(p.standB, dp, 'stand');
    const wallCol = tintForDaypart(p.wall, dp, 'wall');
    const grassA = tintForDaypart(p.grassA, dp, 'grass');
    const grassB = tintForDaypart(p.grassB, dp, 'grass');
    const dirt = tintForDaypart(p.dirt, dp, 'dirt');

    // Outer stadium bowl + tiered oblique stands
    poly(ctx, [
      [homeX, homeY + 46],
      [homeX - 110, homeY + 4],
      ...outerPts.map(([x, y]) => [x, y]),
      [homeX + 110, homeY + 4]
    ], standA, '#0a1424', 2.5);

    const crowdCols = [p.wallTrim, '#f8fafc', '#fbbf24', '#38bdf8', '#fb7185'];
    const sRows = lowSpec ? 3 : 5;
    for (let r = 0; r < sRows; r++) {
      const rPts = makeOblique(10 + r * (lm === 'lighthouse' ? 4.5 : 8));
      line(ctx, rPts.map(([x, y]) => [x, y]), r % 2 ? standB : rgba('#ffffff', 0.14), 2);
      for (let i = 0; i < rPts.length; i += lowSpec ? 2 : 1) {
        circle(ctx, rPts[i][0], rPts[i][1], 1.6, crowdCols[(i * 7 + r * 11) % crowdCols.length]);
      }
    }

    // 4. Outfield 3D Vertical Wall Band (visible depth!)
    const wallDepth = clamp(8 + (stadium.wallH - 2.2) * 3.5, 8, 22);
    const wallPoly = [
      ...fencePts.map(([x, y, deg]) => {
        const extra = lm === 'hawk_wall' && deg <= -8 ? 14 : 0;
        return [x, y - wallDepth - extra];
      }),
      ...fencePts.slice().reverse().map(([x, y]) => [x, y])
    ];
    poly(ctx, wallPoly, wallCol, '#0a1220', 1.4);

    // Top home-run yellow/trim rail
    line(ctx, fencePts.map(([x, y, deg]) => {
      const extra = lm === 'hawk_wall' && deg <= -8 ? 14 : 0;
      return [x, y - wallDepth - extra];
    }), p.wallTrim, 3);

    // 5. Field Interior: Warning Track + Grass + Mow Pattern
    poly(ctx, [
      [homeX, homeY + 22],
      [homeX - 66, homeY - 12],
      ...fencePts.map(([x, y]) => [x, y]),
      [homeX + 66, homeY - 12]
    ], mixHex(dirt, '#382010', 0.12));

    const grassPoly = [
      [homeX, homeY + 8],
      [homeX - 46, homeY - 18],
      ...trackPts.map(([x, y]) => [x, y]),
      [homeX + 46, homeY - 18]
    ];
    ctx.save();
    ctx.beginPath();
    grassPoly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = grassA;
    ctx.fill();
    ctx.clip();

    if (p.mowPattern === 'stripe') {
      for (let x = 90; x < 630; x += 24) {
        ctx.fillStyle = rgba(grassB, 0.7);
        ctx.fillRect(x, 60, 12, 340);
      }
    } else if (p.mowPattern === 'checker') {
      const sz = 20;
      for (let x = 90; x < 630; x += sz) {
        for (let y = 60; y < 390; y += sz) {
          if ((Math.floor(x / sz) + Math.floor(y / sz)) % 2 === 0) {
            ctx.fillStyle = rgba(grassB, 0.62);
            ctx.fillRect(x, y, sz, sz);
          }
        }
      }
    } else {
      for (let i = 0; i < 14; i += 2) {
        const a0 = -Math.PI * 0.86 + (i / 14) * Math.PI * 0.72;
        const a1 = -Math.PI * 0.86 + ((i + 1) / 14) * Math.PI * 0.72;
        poly(ctx, [
          [homeX, homeY],
          [homeX + Math.cos(a0) * 380, homeY + Math.sin(a0) * 340],
          [homeX + Math.cos(a1) * 380, homeY + Math.sin(a1) * 340]
        ], rgba(grassB, 0.65));
      }
    }
    ctx.restore();

    // 6. Infield Dirt, Diamond, Mound, Bases (aligned to manager-ui.js BASES!)
    ctx.fillStyle = dirt;
    ctx.beginPath();
    ctx.ellipse(homeX, 289, 114, 96, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.lineTo(bases[1][0] + 14, bases[1][1] + 5);
    ctx.lineTo(homeX + 20, homeY + 10);
    ctx.lineTo(homeX - 20, homeY + 10);
    ctx.lineTo(bases[3][0] - 14, bases[3][1] + 5);
    ctx.closePath();
    ctx.fill();

    poly(ctx, [
      [homeX, homeY - 20],
      [bases[1][0] - 18, bases[1][1]],
      [homeX, bases[2][1] + 18],
      [bases[3][0] + 18, bases[3][1]]
    ], grassA, mixHex(dirt, '#4a2511', 0.2), 1.3);

    circle(ctx, homeX, homeY, 19, dirt);
    circle(ctx, homeX, 286, 14, mixHex(dirt, '#ffdfb8', 0.14), mixHex(dirt, '#4a2511', 0.25), 1.3);
    ctx.fillStyle = '#fff9ec';
    ctx.fillRect(homeX - 5, 285, 10, 2.8);

    // Foul lines & bases
    line(ctx, [fencePts[0].slice(0, 2), [homeX, homeY], fencePts[fencePts.length - 1].slice(0, 2)], '#fff8e1', 2);
    for (let i = 1; i <= 3; i++) {
      const [bx, by] = bases[i];
      poly(ctx, [[bx, by - 5.5], [bx + 5.5, by], [bx, by + 5.5], [bx - 5.5, by]], '#ffffff', '#1e293b', 1.1);
    }
    poly(ctx, [[homeX - 5, homeY - 4], [homeX + 5, homeY - 4], [homeX + 5, homeY + 1], [homeX, homeY + 6], [homeX - 5, homeY + 1]], '#ffffff', '#1e293b', 1.1);

    // Broadcast roof/dome framing accents
    if (stadium.roof === 'dome') {
      ctx.strokeStyle = rgba('#d8b4fe', 0.5);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(homeX, 200, 312, 186, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    } else if (lm === 'hex_roof') {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      line(ctx, [[56, 175], [148, 86], [572, 86], [664, 175]], '#f59e0b', 3.5);
    }

    ctx.restore();
  }

  function drawBroadcastDynamic(ctx, w, h, stadium, opts) {
    const BW = 720;
    const BH = 426;
    const dp = daypart(opts.daypart);
    const t = Number(opts.t) || 0;
    const lowSpec = Boolean(opts.lowSpec);
    const rain = Boolean(opts.rain);

    ctx.save();
    ctx.scale(w / BW, h / BH);
    if (dp !== 'day') {
      const alpha = dp === 'night' ? 0.45 : 0.22;
      const col = stadium.landmark === 'flame_towers' ? '#ffb347' : '#d4f7ff';
      for (const [lx, ly] of [[84, 88], [636, 88], [92, 336], [628, 336]]) {
        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 62);
        g.addColorStop(0, rgba(col, alpha));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(lx - 62, ly - 62, 124, 124);
      }
      const sp = lowSpec ? 10 : 28;
      for (let i = 0; i < sp; i++) {
        const ph = Math.sin(t * 3.1 + i * 2.2);
        if (ph < 0.35) continue;
        const deg = -46 + (92 * ((i * 37) % 100)) / 100;
        const d = fenceDistance(stadium, clamp(deg, -45, 45));
        const r = 224 + (d - 95) * 3.15 + 18 + (i % 3) * 8;
        const rad = ((deg - 90) * Math.PI) / 180;
        circle(ctx, 360 + Math.cos(rad) * r * 1.06, 374 + Math.sin(rad) * r * 0.86, 1.5, rgba('#fffbeb', (ph - 0.35) * 1.2));
      }
    }
    if (rain) {
      drawRain(ctx, BW, BH, t, lowSpec);
    }
    ctx.restore();
  }

  // ---- Bonus: Mound View (behind pitcher looking toward home/backstop, matching atbat.js:drawRearStadium) ----

  function paintMoundStatic(ctx, w, h, stadium, dp, lowSpec) {
    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    const p = stadium.palette;
    const standA = tintForDaypart(p.standA, dp, 'stand');
    const standB = tintForDaypart(p.standB, dp, 'stand');
    const wallCol = tintForDaypart(p.wall, dp, 'wall');
    const grassA = tintForDaypart(p.grassA, dp, 'grass');
    const grassB = tintForDaypart(p.grassB, dp, 'grass');
    const dirt = tintForDaypart(p.dirt, dp, 'dirt');

    drawSky(ctx, DEFAULT_W, DEFAULT_H, 272, dp, stadium, lowSpec);

    if (stadium.roof === 'dome') {
      ctx.strokeStyle = rgba('#d8b4fe', 0.45);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(480, 56, 410, 54, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Backstop stands bowl (matches atbat.js:drawRearStadium coordinates!)
    poly(ctx, [[0, 89], [200, 146], [480, 176], [760, 146], [960, 89], [960, 289], [0, 289]], standA, '#0e1726', 2);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 89); ctx.lineTo(200, 146); ctx.lineTo(480, 176); ctx.lineTo(760, 146);
    ctx.lineTo(960, 89); ctx.lineTo(960, 260); ctx.lineTo(0, 260); ctx.closePath();
    ctx.clip();
    const rows = lowSpec ? 5 : 8;
    const cols = lowSpec ? 54 : 96;
    const crowdCols = [p.wallTrim, '#f8fafc', '#fbbf24', '#38bdf8', '#fb7185'];
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < cols; i++) {
        const x = i * (DEFAULT_W / cols) + (r % 2) * 3;
        const y = 118 + r * 16 + Math.sin((Math.PI * i) / cols) * 50;
        circle(ctx, x, y, 2.3, crowdCols[(i * 7 + r * 17) % crowdCols.length]);
        ctx.fillStyle = (i + r) % 3 === 0 ? standB : wallCol;
        ctx.fillRect(x - 2, y + 2, 4.5, 4);
      }
    }
    ctx.restore();

    // Backstop wall
    poly(ctx, [[0, 239], [480, 271], [960, 239], [960, 289], [480, 304], [0, 289]], wallCol);
    line(ctx, [[0, 239], [480, 271], [960, 239]], p.wallTrim, 3.5);

    // Field grass + perspective stripes
    const gGrad = ctx.createLinearGradient(0, 270, 0, DEFAULT_H);
    gGrad.addColorStop(0, grassA);
    gGrad.addColorStop(1, mixHex(grassB, '#0a291f', 0.25));
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, 276, DEFAULT_W, DEFAULT_H - 276);
    for (let i = 0; i < 12; i++) {
      const x = i * 110 - 125;
      poly(ctx, [[lerp(480, x, 0.28), 290], [lerp(480, x + 60, 0.28), 290], [x + 64, DEFAULT_H], [x - 30, DEFAULT_H]], rgba(grassB, 0.4));
    }

    // Home dirt circle + foul lines + home plate + foreground mound (aligned to atbat.js:drawRearStadium!)
    ctx.fillStyle = dirt;
    ctx.beginPath();
    ctx.ellipse(480, 320, 121, 37, 0, 0, Math.PI * 2);
    ctx.fill();
    line(ctx, [[481, 318], [10, 535]], '#fff0c9', 3);
    line(ctx, [[481, 318], [950, 535]], '#fff0c9', 3);
    poly(ctx, [[462, 310], [498, 310], [499, 321], [480, 327], [461, 321]], '#fff7e0', '#1e293b', 1.4);

    ctx.fillStyle = mixHex(dirt, '#3d2112', 0.12);
    ctx.beginPath();
    ctx.ellipse(430, 526, 212, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    poly(ctx, [[377, 487], [450, 487], [460, 493], [370, 493]], '#eee4cc');

    // Backstop lights
    if (stadium.roof !== 'dome') {
      for (const lx of [127, 833]) {
        for (let k = -3; k <= 3; k++) circle(ctx, lx + k * 8, 53, 3.6, dp === 'day' ? '#64748b' : dp === 'dusk' ? '#fde68a' : '#efffff');
      }
    }

    ctx.restore();
  }

  // ---- TV Broadcast Pitching View (Elevated center-field camera behind pitcher looking down at home plate) ----

  function paintTvPitchStatic(ctx, w, h, stadium, dp, lowSpec) {
    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    const p = stadium.palette;
    const standA = tintForDaypart(p.standA, dp, 'stand');
    const standB = tintForDaypart(p.standB, dp, 'stand');
    const wallCol = tintForDaypart(p.wall, dp, 'wall');
    const wallDark = mixHex(wallCol, '#091220', 0.28);
    const grassA = tintForDaypart(p.grassA, dp, 'grass');
    const grassB = tintForDaypart(p.grassB, dp, 'grass');
    const dirt = tintForDaypart(p.dirt, dp, 'dirt');
    const dirtDark = mixHex(dirt, '#4a2511', 0.25);
    const roofCol = tintForDaypart(p.roof, dp, 'stand');

    // 1. Sky & upper stadium roof framing (high camera angle -> horizon near y=176)
    drawSky(ctx, DEFAULT_W, DEFAULT_H, 180, dp, stadium, lowSpec);

    if (stadium.roof === 'dome') {
      ctx.strokeStyle = rgba('#d8b4fe', dp === 'day' ? 0.55 : 0.48);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.ellipse(480, 30, 440, 62, 0, 0, Math.PI);
      ctx.stroke();
      for (let i = -3; i <= 3; i++) {
        line(ctx, [[480 + i * 115, 0], [480 + i * 145, 92]], rgba('#cbd5e1', 0.24), 2.5);
      }
    } else if (stadium.landmark === 'hex_roof') {
      poly(ctx, [[0, 0], [960, 0], [960, 46], [760, 72], [200, 72], [0, 46]], roofCol, p.wallTrim, 2.5);
    } else if (stadium.roof === 'partial') {
      poly(ctx, [[0, 12], [260, 56], [240, 70], [0, 34]], roofCol, p.wallTrim, 2);
      poly(ctx, [[960, 12], [700, 56], [720, 70], [960, 34]], roofCol, p.wallTrim, 2);
    }

    // 2. Elevated 2-tier home-plate grandstand & press box
    poly(ctx, [[0, 56], [210, 94], [480, 108], [750, 94], [960, 56], [960, 236], [0, 236]], standA, '#0e1726', 2);

    // Press box glass band behind home plate
    poly(ctx, [[296, 86], [664, 86], [674, 114], [286, 114]], dp === 'day' ? '#1e3a5f' : '#0b182d', p.wallTrim, 2);
    for (let px = 310; px < 650; px += 42) {
      ctx.fillStyle = dp === 'day' ? 'rgba(186,230,253,0.42)' : dp === 'dusk' ? 'rgba(255,196,120,0.34)' : 'rgba(224,242,254,0.28)';
      ctx.fillRect(px, 92, 32, 16);
    }

    // Seating tiers & packed fans behind home plate
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 62); ctx.lineTo(210, 98); ctx.lineTo(480, 114); ctx.lineTo(750, 98);
    ctx.lineTo(960, 62); ctx.lineTo(960, 226); ctx.lineTo(0, 226); ctx.closePath();
    ctx.clip();
    const rows = lowSpec ? 5 : 8;
    const cols = lowSpec ? 54 : 98;
    const crowdCols = [p.wallTrim, '#f8fafc', '#fbbf24', '#38bdf8', '#fb7185', mixHex(p.standB, '#ffffff', 0.35)];
    for (let r = 0; r < rows; r++) {
      const yBase = 114 + r * 14.5;
      line(ctx, [[0, yBase - 14], [480, yBase + 6], [960, yBase - 14]], standB, 1.8);
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * (DEFAULT_W / cols) + (r % 2) * 3;
        const arc = Math.sin((Math.PI * c) / cols) * 18;
        const cy = yBase - 10 + arc;
        if (cy < 118 && cx > 282 && cx < 678) continue;
        circle(ctx, cx, cy, 2.0, crowdCols[(c * 11 + r * 17) % crowdCols.length]);
        ctx.fillStyle = (c + r) % 3 === 0 ? standB : wallCol;
        ctx.fillRect(cx - 2, cy + 2, 4, 3.6);
      }
    }
    ctx.restore();

    // 3. Padded backstop wall + club fascia panels + subtle protective netting + dugouts
    const wGrad = ctx.createLinearGradient(0, 212, 0, 260);
    wGrad.addColorStop(0, wallCol);
    wGrad.addColorStop(1, wallDark);
    poly(ctx, [[0, 212], [240, 228], [480, 234], [720, 228], [960, 212], [960, 260], [480, 274], [0, 260]], wGrad);
    line(ctx, [[0, 212], [240, 228], [480, 234], [720, 228], [960, 212]], p.wallTrim, 3.4);

    // Club broadcast panels behind home plate
    const panelCols = [wallDark, mixHex(p.standB, '#ffffff', 0.12), p.wallTrim];
    for (let i = 0; i < 6; i++) {
      const x0 = 264 + i * 72;
      ctx.fillStyle = rgba(panelCols[i % 3], 0.42);
      ctx.fillRect(x0, 238, 62, 24);
      ctx.strokeStyle = rgba('#ffffff', 0.16);
      ctx.lineWidth = 1;
      ctx.strokeRect(x0, 238, 62, 24);
    }

    // 1B (left) & 3B (right) dugout roofs
    poly(ctx, [[0, 244], [198, 258], [180, 286], [0, 278]], standB, '#0f172a', 2);
    line(ctx, [[0, 244], [198, 258]], p.wallTrim, 2.6);
    poly(ctx, [[960, 244], [762, 258], [780, 286], [960, 278]], standB, '#0f172a', 2);
    line(ctx, [[960, 244], [762, 258]], p.wallTrim, 2.6);

    // Subtle protective netting cables above backstop
    if (!lowSpec) {
      ctx.strokeStyle = rgba('#e2e8f0', dp === 'day' ? 0.14 : 0.10);
      ctx.lineWidth = 1;
      for (let nx = 210; nx <= 750; nx += 36) {
        ctx.beginPath();
        ctx.moveTo(nx, 118);
        ctx.lineTo(nx, 232);
        ctx.stroke();
      }
    }

    // 4. Steep-perspective infield grass & stadium mow pattern (high center-field broadcast view!)
    const gTop = 258;
    const gGrad = ctx.createLinearGradient(0, gTop, 0, DEFAULT_H);
    gGrad.addColorStop(0, grassB);
    gGrad.addColorStop(0.55, grassA);
    gGrad.addColorStop(1, mixHex(grassA, dp === 'day' ? '#164d32' : '#0a291f', dp === 'day' ? 0.12 : 0.24));
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, gTop, DEFAULT_W, DEFAULT_H - gTop);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, gTop, DEFAULT_W, DEFAULT_H - gTop);
    ctx.clip();
    if (p.mowPattern === 'checker') {
      const bands = 6;
      for (let r = 0; r < bands; r++) {
        const y0 = gTop + Math.pow(r / bands, 1.45) * (DEFAULT_H - gTop);
        const y1 = gTop + Math.pow((r + 1) / bands, 1.45) * (DEFAULT_H - gTop);
        const sp0 = lerp(46, 136, (y0 - gTop) / (DEFAULT_H - gTop));
        const sp1 = lerp(46, 136, (y1 - gTop) / (DEFAULT_H - gTop));
        for (let c = -6; c <= 6; c++) {
          if ((r + c + 20) % 2 !== 0) continue;
          poly(ctx, [[480 + c * sp0, y0], [480 + (c + 1) * sp0, y0], [480 + (c + 1) * sp1, y1], [480 + c * sp1, y1]], rgba(grassB, 0.50));
        }
      }
    } else if (p.mowPattern === 'fan') {
      for (let i = 0; i < 12; i += 2) {
        const a0 = (i / 12) * Math.PI;
        const a1 = ((i + 1) / 12) * Math.PI;
        poly(ctx, [[480, 344], [480 + Math.cos(a0) * 740, 344 + Math.sin(a0) * 440], [480 + Math.cos(a1) * 740, 344 + Math.sin(a1) * 440]], rgba(grassB, 0.46));
      }
    } else {
      for (let i = -5; i <= 5; i++) {
        if ((i + 10) % 2 !== 0) continue;
        poly(ctx, [[480 + i * 48, gTop], [480 + (i + 1) * 48, gTop], [480 + (i + 1) * 142, DEFAULT_H], [480 + i * 142, DEFAULT_H]], rgba(grassB, 0.48));
      }
    }
    ctx.restore();

    // Backstop base shadow (short crisp in day, long in dusk)
    if (dp === 'day' && stadium.roof !== 'dome') {
      const sh = ctx.createLinearGradient(0, 260, 0, 276);
      sh.addColorStop(0, 'rgba(10,30,22,0.34)');
      sh.addColorStop(1, 'rgba(10,30,22,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(0, 260, DEFAULT_W, 16);
    } else if (dp === 'dusk' && stadium.roof !== 'dome') {
      const sh = ctx.createLinearGradient(0, 260, 0, 296);
      sh.addColorStop(0, 'rgba(38,14,44,0.38)');
      sh.addColorStop(1, 'rgba(38,14,44,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(0, 260, DEFAULT_W, 36);
    }

    // 5. Foul territory clay apron + home plate circle + batter's boxes + foul lines
    poly(ctx, [[0, 258], [960, 258], [960, 326], [700, 368], [480, 386], [260, 368], [0, 326]], mixHex(dirt, '#3b2011', 0.14));
    ctx.fillStyle = dirt;
    ctx.beginPath();
    ctx.ellipse(480, 344, 146, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dirtDark;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Chalk foul lines fanning outward from home plate toward foreground corners
    line(ctx, [[480, 346], [0, 514]], '#fff7e0', 3.4);
    line(ctx, [[480, 346], [960, 514]], '#fff7e0', 3.4);

    // Batter's boxes flanking home plate (left = 1B side for LHB, right = 3B side for RHB)
    poly(ctx, [[392, 322], [452, 322], [446, 366], [374, 366]], null, 'rgba(255,248,225,0.85)', 2.4);
    poly(ctx, [[508, 322], [568, 322], [586, 366], [514, 366]], null, 'rgba(255,248,225,0.85)', 2.4);

    // Crisp home plate at (480, 346)
    poly(ctx, [[460, 336], [500, 336], [502, 348], [480, 357], [458, 348]], '#f8fafc', '#1e293b', 1.8);

    // 6. Foreground pitcher's mound (elevated broadcast framing at y=496)
    ctx.fillStyle = mixHex(dirt, '#ffe2bd', 0.10);
    ctx.beginPath();
    ctx.ellipse(480, 502, 198, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dirtDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Pitcher's rubber
    poly(ctx, [[444, 480], [516, 480], [520, 487], [440, 487]], '#fff9eb', '#475569', 1.2);

    // Daypart atmospheric lighting pass
    if (dp === 'day') {
      const sunWash = ctx.createRadialGradient(DEFAULT_W * 0.80, 34, 24, DEFAULT_W * 0.72, 130, 580);
      sunWash.addColorStop(0, 'rgba(255,253,234,0.18)');
      sunWash.addColorStop(0.55, 'rgba(255,250,224,0.06)');
      sunWash.addColorStop(1, 'rgba(255,250,224,0)');
      ctx.fillStyle = sunWash;
      ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);
    } else if (dp === 'dusk') {
      const sunsetWash = ctx.createLinearGradient(0, 0, 0, DEFAULT_H);
      sunsetWash.addColorStop(0, 'rgba(255,142,68,0.12)');
      sunsetWash.addColorStop(0.55, 'rgba(255,156,82,0.16)');
      sunsetWash.addColorStop(1, 'rgba(84,32,68,0.14)');
      ctx.fillStyle = sunsetWash;
      ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);
    } else {
      const vig = ctx.createRadialGradient(480, 310, 180, 480, 300, 560);
      vig.addColorStop(0, 'rgba(255,255,255,0)');
      vig.addColorStop(1, 'rgba(3,9,22,0.36)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);
    }

    ctx.restore();
  }

  function drawTvPitchDynamic(ctx, w, h, stadium, opts) {
    const dp = daypart(opts.daypart);
    const t = Number(opts.t) || 0;
    const lowSpec = Boolean(opts.lowSpec);
    const rain = Boolean(opts.rain);
    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);
    if (dp !== 'day') {
      const alpha = dp === 'night' ? (lowSpec ? 0.36 : 0.52) : 0.24;
      const col = stadium.landmark === 'flame_towers' ? '#ffb347' : '#d2f6ff';
      for (const [lx, ly] of [[148, 30], [812, 30]]) {
        const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, 120);
        g.addColorStop(0, rgba(col, alpha));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(lx - 120, 0, 240, 150);
      }
      const sp = lowSpec ? 12 : (dp === 'night' ? 38 : 18);
      for (let i = 0; i < sp; i++) {
        const ph = Math.sin(t * 3.1 + i * 2.17);
        if (ph < 0.28) continue;
        const sx = 28 + ((i * 89 + 37) % 904);
        const sy = 120 + ((i * 31) % 88);
        circle(ctx, sx, sy, 1.7, rgba('#fffbeb', (ph - 0.28) * (dp === 'night' ? 1.1 : 0.6)));
      }
    }
    if (rain) drawRain(ctx, DEFAULT_W, DEFAULT_H, t, lowSpec);
    ctx.restore();
  }

  // ---- Flyover Intro Camera (progress 0..1: High Sky -> Swoop Over Stadium -> Home Plate) ----

  function drawFlyover(ctx, w, h, stadiumOrId, opts) {
    const stadium = get(stadiumOrId);
    if (!stadium || !ctx) return;
    const o = opts || {};
    const dp = daypart(o.daypart);
    const lowSpec = Boolean(o.lowSpec);
    const rain = Boolean(o.rain);
    const t = Number(o.t) || 0;
    const rawP = clamp(Number.isFinite(o.progress) ? o.progress : 0, 0, 1);
    const p = easeInOut(rawP);

    ctx.save();
    ctx.scale(w / DEFAULT_W, h / DEFAULT_H);

    // Phase blend:
    // 0.0 -> 0.55: High aerial panoramic swoop descending over the outfield landmark & diamond
    // 0.55 -> 1.0: Smooth dive down across the infield settling directly into behind-home-plate view
    if (p < 0.72) {
      const a = p / 0.72; // 0..1 aerial descent
      const horizonY = lerp(168, 255, a);
      drawSky(ctx, DEFAULT_W, DEFAULT_H, horizonY + 14, dp, stadium, lowSpec);

      // Panoramic stadium exterior & surrounding terrain descending into view
      const terrainGrad = ctx.createLinearGradient(0, horizonY, 0, DEFAULT_H);
      if (stadium.landmark === 'ocean_gulls' || stadium.landmark === 'lighthouse') {
        terrainGrad.addColorStop(0, dp === 'day' ? '#0284c7' : '#092c54');
        terrainGrad.addColorStop(0.45, dp === 'day' ? '#1e6e60' : '#12283d');
        terrainGrad.addColorStop(1, '#0c1b2a');
      } else if (stadium.landmark === 'forest_silhouette') {
        terrainGrad.addColorStop(0, dp === 'day' ? '#1e5e39' : '#0c2420');
        terrainGrad.addColorStop(1, '#081816');
      } else {
        terrainGrad.addColorStop(0, dp === 'day' ? '#4a6b6e' : dp === 'dusk' ? '#3d2846' : '#13223b');
        terrainGrad.addColorStop(1, dp === 'day' ? '#2c4a47' : '#0a1224');
      }
      ctx.fillStyle = terrainGrad;
      ctx.fillRect(0, horizonY, DEFAULT_W, DEFAULT_H - horizonY);

      // Zooming broadcast stadium perspective zooming in & pitching down toward home plate
      const zoom = lerp(0.86, 1.52, a);
      const liftY = lerp(52, -38, a);
      ctx.save();
      ctx.translate(DEFAULT_W / 2, DEFAULT_H * 0.56 + liftY);
      ctx.scale(zoom, zoom * lerp(0.82, 1.05, a));
      ctx.translate(-DEFAULT_W / 2, -DEFAULT_H * 0.52);

      // Render transparent-backdrop broadcast stadium bowl seamlessly over the panoramic flyover sky!
      const bKey = `broadcast_fly|${stadium.id}|${dp}|720x426|${lowSpec ? 1 : 0}`;
      const bCached = getCached(bKey, 720, 426, oc => paintBroadcastStatic(oc, 720, 426, stadium, dp, lowSpec, true));
      if (bCached) {
        ctx.drawImage(bCached, 120, 74, 720, 426);
      } else {
        ctx.save();
        ctx.translate(120, 74);
        paintBroadcastStatic(ctx, 720, 426, stadium, dp, lowSpec, true);
        ctx.restore();
      }
      ctx.restore();
    }

    // Crossfade & swoop into behind-plate rear view from p=0.45..1.0
    if (p > 0.45) {
      const fade = easeInOut((p - 0.45) / 0.55);
      const scale = lerp(1.18, 1.0, fade);
      const offsetY = lerp(-42, 0, fade);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(DEFAULT_W / 2, DEFAULT_H / 2 + offsetY);
      ctx.scale(scale, scale);
      ctx.translate(-DEFAULT_W / 2, -DEFAULT_H / 2);

      const rKey = `rear|${stadium.id}|${dp}|${DEFAULT_W}x${DEFAULT_H}|${lowSpec ? 1 : 0}`;
      const rCached = getCached(rKey, DEFAULT_W, DEFAULT_H, oc => paintRearStatic(oc, DEFAULT_W, DEFAULT_H, stadium, dp, lowSpec));
      if (rCached) {
        ctx.drawImage(rCached, 0, 0, DEFAULT_W, DEFAULT_H);
      } else {
        paintRearStatic(ctx, DEFAULT_W, DEFAULT_H, stadium, dp, lowSpec);
      }
      ctx.restore();
    }

    // Dynamic lights & rain over flyover
    if (dp !== 'day') {
      const col = stadium.landmark === 'flame_towers' ? '#ffb347' : '#d2f6ff';
      const glowA = dp === 'night' ? 0.36 : 0.22;
      for (const [lx, ly] of [[200, 68], [760, 68]]) {
        const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, 130);
        g.addColorStop(0, rgba(col, glowA));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(lx - 130, 0, 260, 200);
      }
    }
    if (rain) {
      drawRain(ctx, DEFAULT_W, DEFAULT_H, t, lowSpec);
    }

    // Subtle cinematic vignette during flyover
    const vig = ctx.createRadialGradient(480, 270, 240, 480, 270, 560);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, rgba('#060d1c', lerp(0.32, 0.12, p)));
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);

    ctx.restore();
  }

  // ---- Cached View Wrappers ----

  function renderCached(view, ctx, w, h, stadiumOrId, opts, staticFn, dynamicFn) {
    const stadium = get(stadiumOrId);
    if (!stadium || !ctx) return;
    const o = opts || {};
    const cw = Math.max(1, Math.round(w || DEFAULT_W));
    const ch = Math.max(1, Math.round(h || DEFAULT_H));
    const dp = daypart(o.daypart);
    const lowSpec = Boolean(o.lowSpec);
    const key = `${view}|${stadium.id}|${dp}|${cw}x${ch}|${lowSpec ? 1 : 0}`;

    const cached = getCached(key, cw, ch, oc => staticFn(oc, cw, ch, stadium, dp, lowSpec));
    if (cached) {
      ctx.drawImage(cached, 0, 0, cw, ch);
    } else {
      staticFn(ctx, cw, ch, stadium, dp, lowSpec);
    }

    // Optional distant background artwork overlay (future img/stadium/{id}-bg.png hook)
    if (o.bgImage && o.bgImage.naturalWidth > 0 && view === 'rear') {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(o.bgImage, 0, 0, o.bgImage.naturalWidth, o.bgImage.naturalHeight * 0.4, 0, 0, cw, ch * 0.42);
      ctx.restore();
    }

    if (dynamicFn) {
      dynamicFn(ctx, cw, ch, stadium, o);
    }
  }

  function drawRear(ctx, w, h, stadium, opts) {
    renderCached('rear', ctx, w, h, stadium, opts, paintRearStatic, drawRearDynamic);
  }

  function drawTop(ctx, w, h, stadium, opts) {
    renderCached('top', ctx, w, h, stadium, opts, paintTopStatic, drawTopDynamic);
  }

  function drawOutfield(ctx, w, h, stadium, opts) {
    renderCached('outfield', ctx, w, h, stadium, opts, paintOutfieldStatic, drawOutfieldDynamic);
  }

  function drawBroadcast(ctx, w, h, stadium, opts) {
    renderCached('broadcast', ctx, w, h, stadium, opts, paintBroadcastStatic, drawBroadcastDynamic);
  }

  function drawMound(ctx, w, h, stadium, opts) {
    renderCached('mound', ctx, w, h, stadium, opts, paintMoundStatic, drawRearDynamic);
  }

  function drawTvPitch(ctx, w, h, stadium, opts) {
    renderCached('tvpitch', ctx, w, h, stadium, opts, paintTvPitchStatic, drawTvPitchDynamic);
  }

  function liveBackdrop(ctx, width, horizon, park, lowSpec) {
    const stadium = get(park?.stadium) || list()[0];
    const dp = daypart(park?.daypart);
    drawSky(ctx, width, DEFAULT_H, horizon, dp, stadium, lowSpec);
    const colors = {};
    for (const [key, role] of Object.entries({
      standA: 'stand', standB: 'stand', grassA: 'grass', grassB: 'grass', dirt: 'dirt', wall: 'wall'
    })) colors[key] = tintForDaypart(stadium.palette[key], dp, role);
    return { ...colors, trim: stadium.palette.wallTrim,
      board: (x, y) => drawScoreboard(ctx, x, y, 150, 53, stadium, dp, stadium.name) };
  }

  const Stadium = {
    list,
    get,
    cheerPattern,
    daypart,
    hrFactor,
    computeHrFactor,
    fenceDistance,
    topFenceRadius,
    environment,
    clearCache,
    cacheSize,
    drawRear,
    drawTop,
    drawOutfield,
    drawBroadcast,
    drawFlyover,
    drawMound,
    drawTvPitch,
    liveBackdrop
  };

  g.Stadium = Stadium;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Stadium;
  }
})(typeof window !== 'undefined' ? window : globalThis);
