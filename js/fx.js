(function () {
  'use strict';
  const palette = {
    ghost: '#9aedff', clone: '#fa84ff', lightning: '#ffe56b', butterfly: '#ee9cff',
    gravity: '#aa91ff', reverse: '#65f9f1', hawkeye: '#9dffce', giant: '#f4a4ff',
    blaze: '#ff854a', bolt: '#fff176', wind: '#7bffd8', sniper: '#ff7087'
  };
  const images = new Map();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  function asset(path, onLoad) {
    if (!path) return null;
    if (!images.has(path)) {
      const image = new Image();
      const waiting = new Set();
      images.set(path, { image, waiting });
      image.onload = () => {
        for (const callback of waiting) callback(image);
        waiting.clear();
      };
      image.onerror = () => waiting.clear();
      image.src = path;
    }
    const { image, waiting } = images.get(path);
    if (!image.complete) {
      if (onLoad) waiting.add(onLoad);
      return null;
    }
    if (!image.naturalWidth) return null;
    onLoad?.(image);
    return image;
  }

  function cover(ctx, image, x, y, width, height) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const sw = width / scale;
    const sh = height / scale;
    ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, width, height);
  }

  function circle(ctx, x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function portrait(ctx, player, x, y, width, height, color) {
    const image = asset(player?.portrait);
    if (image) {
      cover(ctx, image, x, y, width, height);
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    ctx.fillStyle = '#161e37';
    ctx.fillRect(x, y, width, height);
    const cx = x + width * 0.53;
    const cy = y + height * 0.50;
    circle(ctx, cx, cy + height * 0.63, width * 0.58, color);
    circle(ctx, cx, cy, width * 0.22, '#edb98c');
    ctx.fillStyle = '#191d32';
    ctx.beginPath();
    ctx.ellipse(cx, cy - width * 0.09, width * 0.255, width * 0.147, -0.11, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - width * 0.26, cy - width * 0.11, width * 0.57, width * 0.075);
    ctx.restore();
  }

  const fireworkGlows = new Map();

  function fireworkGlow(color) {
    if (!fireworkGlows.has(color)) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 128;
      const paint = tile.getContext('2d');
      const light = paint.createRadialGradient(64, 64, 1, 64, 64, 64);
      light.addColorStop(0, '#fffdf7');
      light.addColorStop(.16, '#fff5dcf2');
      light.addColorStop(.39, color + 'da');
      light.addColorStop(.72, color + '55');
      light.addColorStop(1, color + '00');
      paint.fillStyle = light;
      paint.fillRect(0, 0, 128, 128);
      fireworkGlows.set(color, tile);
    }
    return fireworkGlows.get(color);
  }

  class Effects {
    constructor() {
      this.time = 0;
      this.particles = [];
      this.shake = 0;
      this.stop = 0;
      this.cutins = 0;
      this.shells = [];
    }

    burst(x, y, color, count = 28, strength = 1, fire = false) {
      for (let i = 0; i < (reduced.matches ? Math.min(count, 8) : count); i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.065 + Math.random() * 0.35) * strength;
        const life = 260 + Math.random() * (fire ? 800 : 290);
        this.particles.push({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life, decay: life,
          size: 1 + Math.random() * 4, color, fire
        });
      }
    }

    impact(x, y, { just, homeRun, key, quality }) {
      const color = palette[key] || (just || homeRun ? '#ffcf63' : '#d4fff7');
      this.stop = reduced.matches ? 60 : homeRun ? 100 : just ? 74 + quality * 13 : 60 + quality * 38;
      this.shake = reduced.matches ? 0 : homeRun ? 16 : 3 + quality * 9;
      this.flash = { x, y, time: this.time, color, homeRun };
      this.burst(x, y, color, homeRun ? 55 : 23, homeRun ? 1.2 : 0.8);
    }

    activate(skill, player) {
      const duration = this.cutins++ === 0 ? 1600 : 650;
      this.cutin = { skill, player, time: this.time, duration };
      this.shake = reduced.matches ? 0 : 6;
      this.burst(420, 268, palette[skill.fx], 25, 1.1);
    }

    fireworks(wave = 0) {
      const groups = [
        [[266, 117, '#ffd36b'], [697, 139, '#ff8d87']],
        [[369, 169, '#bda5ff'], [608, 89, '#79fff0']],
        [[173, 201, '#fca8ff'], [802, 193, '#ffd36b'], [481, 75, '#a9e5ff']]
      ];
      for (const [x, y, color] of groups[wave]) {
        this.shells.push({ x, y, glow: fireworkGlow(color), time: this.time });
        this.burst(x, y, color, 42, 1.08, true);
        this.burst(x, y, '#fff4cd', 16, 0.57, true);
      }
    }

    update(dt) {
      this.time += dt;
      this.shake *= Math.pow(0.994, dt);
      this.stop = Math.max(0, this.stop - dt);
      for (const particle of this.particles) {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += (particle.fire ? 0.00018 : 0.00039) * dt;
        particle.life -= dt;
      }
      this.particles = this.particles.filter(particle => particle.life > 0);
      this.shells = this.shells.filter(shell => this.time - shell.time < 850);
    }

    camera(ctx) {
      if (this.shake > 0.2) ctx.translate(Math.sin(this.time * 0.105) * this.shake, Math.cos(this.time * 0.17) * this.shake * 0.55);
    }

    draw(ctx) {
      ctx.save();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const shell of this.shells) {
        const age = (this.time - shell.time) / 850;
        const radius = 49 + 78 * age;
        ctx.globalAlpha = (1 - age) * (reduced.matches ? .3 : 1);
        ctx.drawImage(shell.glow, shell.x - radius, shell.y - radius, radius * 2, radius * 2);
      }
      ctx.restore();
      if (this.flash && this.time - this.flash.time < 320) {
        const { x, y, color, time, homeRun } = this.flash;
        const age = (this.time - time) / 320;
        ctx.globalAlpha = (1 - age) * 0.7;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 8 + age * (homeRun ? 245 : 124), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha *= 0.35;
        circle(ctx, x, y, 9 + age * 36, color);
      }
      for (const p of this.particles) {
        const light = Math.min(1, p.life / (p.decay * .65));
        ctx.globalCompositeOperation = p.fire ? 'lighter' : 'source-over';
        ctx.globalAlpha = light;
        if (p.fire) {
          const tail = 34 + p.size * 11;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * .85;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * tail * .5, p.y - p.vy * tail * .5);
          ctx.stroke();
          ctx.globalAlpha = light * .29;
          ctx.beginPath();
          ctx.moveTo(p.x - p.vx * tail * .5, p.y - p.vy * tail * .5);
          ctx.lineTo(p.x - p.vx * tail, p.y - p.vy * tail);
          ctx.stroke();
          ctx.globalAlpha = light * .82;
          circle(ctx, p.x, p.y, p.size * .47, '#fff5cd');
        } else circle(ctx, p.x, p.y, p.size, p.color);
      }
      ctx.restore();
      this.drawCutin(ctx);
    }

    drawCutin(ctx) {
      if (!this.cutin) return;
      const { skill, player, time, duration } = this.cutin;
      const age = this.time - time;
      if (age >= duration) {
        this.cutin = null;
        return;
      }
      const color = palette[skill.fx] || '#fff';
      const bat = skill.kind === 'special_bat';
      ctx.save();
      ctx.globalAlpha = Math.min(1, age / 95, (duration - age) / 150);
      ctx.fillStyle = '#0c1329e8';
      ctx.fillRect(0, 145, 960, 250);
      const background = asset('img/fx/cutin-' + (bat ? 'bat' : 'pitch') + '.png');
      if (background) {
        ctx.save();
        ctx.globalAlpha *= 0.55;
        cover(ctx, background, 0, 145, 960, 250);
        ctx.restore();
      }
      const icon = asset(skill.icon || 'img/skills/fx-' + skill.fx + '.png');
      if (icon) {
        ctx.save();
        ctx.globalAlpha *= 0.45;
        ctx.drawImage(icon, 706, 152, 235, 235);
        ctx.restore();
      }
      const slide = reduced.matches ? 0 : Math.max(0, 1 - age / 205) ** 2 * 100;
      portrait(ctx, player, 65 - slide, 145, 220, 250, color);
      ctx.fillStyle = color;
      ctx.fillRect(0, 145, 960, 3);
      ctx.fillRect(0, 392, 960, 3);
      ctx.font = '800 25px system-ui, sans-serif';
      const title = (bat ? '특수타법' : '마구') + '  /  ' + player.name;
      ctx.strokeStyle = '#121924';
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.strokeText(title, 322 + slide, 233);
      ctx.fillText(title, 322 + slide, 233);
      ctx.fillStyle = '#ffffff';
      ctx.font = '950 59px system-ui, sans-serif';
      ctx.strokeText(skill.name, 315 + slide, 310, 580);
      ctx.fillText(skill.name, 315 + slide, 310, 580);
      ctx.restore();
    }
  }

  window.GameFX = { Effects, asset, cover, circle, portrait, palette };
})();
