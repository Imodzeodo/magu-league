(function () {
  'use strict';

  const { circle } = GameFX;
  const cap = value => Math.min(1, Math.max(0, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = value => { const t = cap(value); return t * t * (3 - 2 * t); };
  const frames = [[-4, 3], [-2, -2], [3, -4], [2, 2]];
  const sprites = new Map();
  const animatedSprites = new Map();
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let playerArt = window.SD ? 'sd' : 'animated';

  function setPlayerArt(value) {
    playerArt = ['animated', 'low', 'classic'].includes(value) ? value : window.SD ? 'sd' : 'animated';
  }

  const usesAnimation = () => Boolean(window.Anim && playerArt !== 'classic');
  const usesSD = () => playerArt === 'sd';
  const lowSpec = () => playerArt === 'low';
  // The blue wall in field-top.png follows this arc in the stadium canvas.
  const fence = { x: 480, y: 270, radius: 226 };

  function insideFence(x, y, stadium) {
    if (stadium) {
      const dx = x - 480;
      const dy = 444 - y;
      const distance = Math.hypot(dx, dy);
      if (dy > 0 && distance > 213) {
        const angle = Math.max(-45, Math.min(45, Math.atan2(dx, dy) * 180 / Math.PI));
        const limited = Math.min(distance, Stadium.topFenceRadius(stadium, angle) - 43);
        const radians = angle * Math.PI / 180;
        return [480 + Math.sin(radians) * limited, 444 - Math.cos(radians) * limited];
      }
      return [x, y];
    }
    const dx = x - fence.x;
    const dy = y - fence.y;
    const scale = Math.min(1, (fence.radius - 38) / (Math.hypot(dx, Math.min(0, dy)) || 1));
    return [fence.x + dx * scale, fence.y + (dy < 0 ? dy * scale : dy)];
  }

  function line(ctx, points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  }

  function limb(ctx, points, color, width) {
    line(ctx, points, '#14222c', width + 2.5);
    line(ctx, points, color, width);
  }

  function jerseyNumber(player, fallback) {
    if (Number.isInteger(player?.number)) return player.number;
    return Array.from(player?.id || String(fallback)).reduce((hash, char) =>
      (hash * 31 + char.charCodeAt(0)) % 99, 0) + 1;
  }

  function sprite(color, number, pose, frame) {
    const key = [color, number, pose, frame].join('/');
    if (sprites.has(key)) return sprites.get(key);
    if (sprites.size >= 1024) sprites.delete(sprites.keys().next().value);
    const image = document.createElement('canvas');
    image.width = 124;
    image.height = 96;
    const ctx = image.getContext('2d');
    ctx.scale(2, 2);
    ctx.translate(30, 36);
    ctx.lineCap = ctx.lineJoin = 'round';
    const [front, back] = pose === 'run' ? frames[frame] : [0, 0];
    if (pose === 'dive' || pose === 'slide') {
      ctx.translate(-4, -4);
      ctx.rotate(pose === 'dive' ? 1.24 : -1.18);
    }
    if (pose === 'run') ctx.rotate(.14);
    if (pose === 'tag') { ctx.translate(3, 2); ctx.rotate(-.34); }
    limb(ctx, [[-4, -12], [-5 + front, -5], [-6 + front * 1.8, -1]], '#e4e9e7', 5.1);
    limb(ctx, [[4, -12], [5 + back, -5], [6 + back * 1.8, -1]], '#f6eee0', 5.5);
    limb(ctx, [[-7 + front * 1.8, 0], [-3 + front * 1.8, 0]], '#273342', 3.2);
    limb(ctx, [[5 + back * 1.8, 0], [9 + back * 1.8, 0]], '#273342', 3.2);
    const glove = pose === 'dive' ? [19, -26] : pose === 'throw' ? [-10, -22] :
      pose === 'tag' ? [18, -8] : [-10 - back, -16 + back];
    const hand = pose === 'throw' ? [15, -34] : pose === 'follow' ? [21, -20] : [10 - front, -17 + front];
    limb(ctx, [[-5, -22], [-9, -20], glove], '#bb855e', 4.5);
    limb(ctx, [[5, -22], [9, -20], hand], '#e1a67d', 4.5);
    if (pose !== 'run' && pose !== 'slide') {
      circle(ctx, ...glove, 4.4, '#30241d');
      circle(ctx, glove[0] + 1, glove[1] - 1, 2.8, '#bd7b43');
    }
    ctx.fillStyle = '#14222c';
    ctx.beginPath();
    ctx.roundRect(-8.5, -25, 17, 16, 5);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-7, -24, 14, 13, 4);
    ctx.fill();
    limb(ctx, [[-5, -12], [5, -12]], '#eee6cf', 1.6);
    ctx.font = '900 7.8px system-ui';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#112132';
    ctx.lineWidth = 1.7;
    ctx.strokeText(String(number), 0, -14.5);
    ctx.fillStyle = '#fffff3';
    ctx.fillText(String(number), 0, -14.5);
    circle(ctx, 0, -28, 5.7, '#14222c');
    circle(ctx, 0, -27, 4.6, '#e3aa80');
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, -31, 5.7, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    line(ctx, [[-4, -29], [6, -29]], '#f4ead0', 1.4);
    sprites.set(key, image);
    return image;
  }

  function drawPlayer(ctx, x, y, clip, time, {
    player, colors, number = jerseyNumber(player, clip), scale = 1, facing = 1, away = false, afterimage = false,
    speed = 1, hideBall = false, cached = false, marker
  }) {
    const anim = window.Anim;
    const options = { facing, lowSpec: lowSpec(), build: anim.buildFor(player), colors, number, away, afterimage, speed };
    if (!cached) {
      const pose = anim.pose(clip, time, { ...options, unit: 'ms' });
      if (hideBall) pose.fx.ballVisible = false;
      anim.draw(ctx, pose, { ...options, x, y, scale });
      return;
    }
    const frameMs = lowSpec() ? 70 : 33;
    const duration = anim.durationMs(clip);
    const sample = clip === 'run' || clip === 'hr_trot'
      ? Math.floor((time * speed % duration) / frameMs) * frameMs
      : Math.min(duration, Math.floor(time / frameMs) * frameMs);
    const key = [clip, sample, options.build, colors.join('/'), number, facing, away, options.lowSpec, hideBall].join('|');
    let entry = animatedSprites.get(key);
    if (!entry) {
      if (animatedSprites.size >= 384) animatedSprites.delete(animatedSprites.keys().next().value);
      const sprite = document.createElement('canvas');
      const density = options.lowSpec ? .5 : 1;
      sprite.width = 224 * density;
      sprite.height = 152 * density;
      const pose = anim.pose(clip, sample, { ...options, speed: 1, unit: 'ms' });
      if (hideBall) pose.fx.ballVisible = false;
      anim.draw(sprite.getContext('2d'), pose, { ...options, x: 112 * density, y: 122 * density, scale: density });
      entry = { sprite, joints: pose.joints };
      animatedSprites.set(key, entry);
    }
    ctx.drawImage(entry.sprite, x - 112 * scale, y - 122 * scale, 224 * scale, 152 * scale);
    if (marker === 'glove') {
      const glove = entry.joints.tool.glove;
      if (glove) return [x + glove.x * scale, y + glove.y * scale];
    } else if (marker === 'foot') {
      const { lFoot, rFoot } = entry.joints;
      const foot = facing * lFoot.x > facing * rFoot.x ? lFoot : rFoot;
      return [x + (foot.x + 3 * facing) * scale, y + foot.y * scale];
    }
  }

  function athlete(ctx, x, y, {
    color, colors = [color], player, number, pose = 'ready', time = 0, facing = 1, size = .9, selected = false,
    name = '', runner = false, away = false, marker
  }) {
    let anchor;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    if (!usesAnimation()) {
      ctx.beginPath();
      ctx.ellipse(1, 1, pose === 'dive' || pose.startsWith('slide') ? 19 : 11, 4.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#0b172865';
      ctx.fill();
    }
    if (selected) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 8, 0, 0, Math.PI * 2);
      ctx.shadowColor = '#ffd466';
      ctx.shadowBlur = 11;
      ctx.strokeStyle = '#ffdb82';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    if (usesSD()) {
      const clip = pose === 'slide' ? 'slide_feet' : pose === 'follow' ? 'throw' : pose;
      anchor = SD.athlete(ctx, 0, 0, clip, pose === 'follow' ? 350 + time : time, {
        player, colors, number, facing, runner, marker, hideBall: pose === 'follow',
        size: 42 * SD.fieldScale * (selected ? SD.highlightScale : 1),
        speed: .84 + (player?.stats?.speed ?? 55) * .003
      });
    } else if (usesAnimation()) {
      const clip = { ready: runner ? 'run' : 'tag', follow: 'throw', slide: 'slide_feet' }[pose] || pose;
      const motion = pose === 'ready' ? 0 : pose === 'follow' ? 380 + time : Math.max(0, time);
      anchor = drawPlayer(ctx, 0, 0, clip, still?.matches ? 0 : motion, {
        player, colors, number, facing, away, scale: .43, cached: true, hideBall: pose === 'follow',
        speed: .84 + (player?.stats?.speed ?? 55) * .003, marker
      });
    } else {
      ctx.save();
      ctx.scale(facing, 1);
      const frame = pose === 'run' ? Math.floor(time / 83) % 4 : 0;
      const classic = pose.startsWith('slide') ? 'slide' : pose === 'jump_catch' ? 'ready' : pose;
      ctx.drawImage(sprite(color, number, classic, frame), -30, -36, 62, 48);
      ctx.restore();
      if (marker === 'glove') {
        anchor = classic === 'tag' ? [facing * 17, -12] : [facing * -10, -16];
      } else if (marker === 'foot') {
        const [, stride] = frames[frame];
        anchor = classic === 'slide' ? [facing * -.6, -12] : [facing * (9 + stride * 1.8), 1];
      }
    }
    if (name) {
      ctx.font = '800 12px system-ui';
      ctx.textAlign = 'center';
      const width = ctx.measureText(name).width + 15;
      ctx.fillStyle = '#10253bf1';
      ctx.strokeStyle = '#d3a54e';
      ctx.beginPath();
      ctx.roundRect(-width / 2, usesSD() ? -42 : -53, width, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff0c2';
      ctx.fillText(name, 0, usesSD() ? -29 : -40);
    }
    ctx.restore();
    if (anchor) return [x + anchor[0] * size, y + anchor[1] * size];
  }

  function marker(ctx, [x, y], radius, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#0d1927';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }

  function baseball(ctx, origin, destination, progress, arc, drive = false, marked = false) {
    const point = t => [lerp(origin[0], destination[0], t), lerp(origin[1], destination[1], t)];
    const height = t => Math.sin(t * Math.PI) * arc;
    const [x, ground] = point(progress);
    const lift = height(progress);
    ctx.save();
    ctx.globalAlpha = .44 - Math.min(.33, lift / 360);
    ctx.beginPath();
    ctx.ellipse(x, ground + 2, 7 + lift * .027, 3 + lift * .012, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#071c2b';
    ctx.fill();
    ctx.globalAlpha = 1;
    if (drive) {
      for (const [offset, opacity] of [[0, .88], [5, .5], [-5, .5]]) {
        const tail = Math.max(0, progress - (marked ? .29 : .22));
        const [tx, ty] = point(tail);
        ctx.globalAlpha = opacity;
        line(ctx, [[tx, ty - height(tail) + offset], [x, ground - lift + offset * .32]],
          '#ffe49e', offset ? 1.3 : marked ? 5.4 : 3.2);
      }
    } else {
      for (let i = 1; i <= 13; i++) {
        const t = progress * i / 14;
        const [dx, dy] = point(t);
        ctx.globalAlpha = .2 + i * .052;
        circle(ctx, dx, dy - height(t), i > 10 ? 2.2 : 1.55, '#fff4c2');
      }
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = drive ? '#ffe08b' : '#d5eeff';
    ctx.shadowBlur = 9;
    circle(ctx, x, ground - lift, (marked ? 7 : 4.6) + lift / 38, '#fffbed');
    ctx.restore();
  }

  function stamp(ctx, label, detail, color, time, reduced) {
    const impact = reduced ? 1 : ease(time / 120);
    ctx.save();
    ctx.translate(480, 120);
    ctx.rotate(reduced ? 0 : -.046 * impact);
    ctx.scale(.86 + .14 * impact, .86 + .14 * impact);
    ctx.fillStyle = '#081522e8';
    ctx.beginPath();
    ctx.roundRect(-173, -43, 346, detail ? 108 : 85, 14);
    ctx.fill();
    line(ctx, [[-169, -27], [-169, 26]], color, 5);
    line(ctx, [[169, -27], [169, 26]], color, 5);
    ctx.font = '950 64px system-ui';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#152338';
    ctx.strokeText(label, 0, 25);
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 25);
    if (detail) {
      ctx.font = '800 15px system-ui';
      ctx.fillStyle = '#e2edff';
      ctx.fillText(detail, 0, 49);
    }
    ctx.restore();
  }

  function raceCall(ctx, safe, detail) {
    const color = safe ? '#a6f4dd' : '#ffdb82';
    ctx.save();
    ctx.fillStyle = '#081522f2';
    ctx.beginPath();
    ctx.roundRect(302, 81, 356, 100, 13);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = '950 49px system-ui';
    ctx.fillText(safe ? '세이프' : '아웃', 480, 130);
    ctx.fillStyle = '#fff4dd';
    ctx.font = '800 32px system-ui';
    ctx.fillText(detail, 480, 166, 324);
    ctx.restore();
  }

  function cutZoom(time, start, ramp, holdUntil, end, zoom = 1.25) {
    return 1 + (zoom - 1) * ease((time - start) / ramp) * ease((end - time) / (end - holdUntil));
  }

  window.FieldView = { athlete, drawPlayer, setPlayerArt, usesAnimation, usesSD, lowSpec, baseball, insideFence, stamp, ease,
    jerseyNumber, cutZoom, marker, raceCall };
})();
