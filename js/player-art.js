(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.PlayerArt = factory(root);
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const key = [0, 194, 199];
  const pitchKeys = {
    pitch_over: [0, .38, .60, .74, .82, .91, .96, 1, 1.16, 1.49, 1.8],
    pitch_side: [0, .20, .37, .56, .73, .90, 1, 1.18, 1.43, 1.7],
    pitch_under: [0, .20, .37, .55, .71, .88, 1, 1.18, 1.43, 1.7]
  };
  const swingKeys = {
    bat_swing: [0, 42, 82, 119, 150, 180, 207, 240, 273, 308],
    bat_miss: [0, 42, 84, 123, 169, 221, 279, 345],
    bat_bunt: [0, 80, 155],
    bat_take: [0, 72, 182]
  };
  const scriptUrl = root.document?.currentScript?.src;
  const cache = new Map();
  const loading = new Map();
  let composite;

  function color(value) {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#00c2c7';
  }

  function load(file, globalName) {
    if (loading.has(file)) return loading.get(file);
    const request = new Promise((resolve, reject) => {
      const script = root.document.createElement('script');
      script.src = new URL(file, scriptUrl).href;
      script.onload = () => {
        const bank = root[globalName];
        delete root[globalName];
        script.remove();
        if (bank) resolve(bank);
        else reject(new Error('Missing player art data'));
      };
      script.onerror = () => {
        script.remove();
        reject(new Error('Could not load player art data'));
      };
      root.document.head.append(script);
    }).then(async bank => {
      const clips = await Promise.all(Object.entries(bank).map(async ([name, frames]) => {
        try {
          const images = await Promise.all(frames.map(async ([url, x, y, point, barrel, numberPoint]) => {
            const image = new root.Image();
            image.src = url;
            await image.decode();
            return { image, x, y, point, barrel, numberPoint };
          }));
          return [name, images];
        } catch {
          return [name, null];
        }
      }));
      return Object.fromEntries(clips);
    });
    loading.set(file, request);
    return request;
  }

  function canvas(w, h) {
    const surface = root.document.createElement('canvas');
    surface.width = w;
    surface.height = h;
    return surface;
  }

  function mask(frame) {
    const surface = canvas(frame.image.width, frame.image.height);
    const ctx = surface.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(frame.image, 0, 0);
    const pixels = ctx.getImageData(0, 0, surface.width, surface.height);
    const data = pixels.data;
    const tint = new Float32Array(data.length / 4);
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      const r = data[i], g = data[i + 1] - r, b = data[i + 2] - r;
      const shade = Math.min(1.22, (g * 194 + b * 199) / 77237);
      if (shade < .19) continue;
      const distance = Math.hypot(r * .8, g - 194 * shade, b - 199 * shade);
      tint[i / 4] = shade * (1 - Math.min(1, Math.max(0, (distance - 21) / 26)));
    }
    return { pixels, tint };
  }

  function recolor(frame, rgb) {
    frame.mask ||= mask(frame);
    const { pixels, tint } = frame.mask;
    const data = new Uint8ClampedArray(pixels.data);
    for (let i = 0; i < tint.length; i++) {
      if (!tint[i]) continue;
      for (let channel = 0; channel < 3; channel++) {
        data[i * 4 + channel] += (rgb[channel] - key[channel]) * tint[i];
      }
    }
    const image = canvas(pixels.width, pixels.height);
    image.getContext('2d').putImageData(new root.ImageData(data, pixels.width, pixels.height), 0, 0);
    return { ...frame, image, mask: undefined };
  }

  function prepare(value) {
    const team = color(value);
    const existing = cache.get(team);
    if (existing) {
      cache.delete(team);
      cache.set(team, existing);
      return existing;
    }
    const entry = { clips: null, ready: null };
    cache.set(team, entry);
    if (cache.size > 4) cache.delete(cache.keys().next().value);
    const colored = async bank => {
      if (team === '#00c2c7') {
        return bank;
      }
      const rgb = [1, 3, 5].map(i => parseInt(team.slice(i, i + 2), 16));
      const clips = {};
      for (const [name, frames] of Object.entries(bank)) {
        if (!frames) continue;
        clips[name] = [];
        for (const frame of frames) {
          clips[name].push(recolor(frame, rgb));
          // Yield between short batches so the opening pitch can keep painting.
          if (clips[name].length % 4 === 0) await new Promise(resolve => root.setTimeout(resolve, 0));
        }
      }
      return clips;
    };
    entry.ready = load('player-art-data.js', 'PlayerArtData').then(colored).then(clips => { entry.clips = clips; }).catch(() => {});
    entry.sideReady = () => entry.sideLoading ||= load('player-art-side-data.js', 'PlayerArtSideData')
      .then(colored).then(clips => { entry.side = clips; }).catch(() => {});
    entry.broadcastReady = () => entry.broadcastLoading ||= load('player-art-broadcast-data.js', 'PlayerArtBroadcastData')
      .then(colored).then(clips => { entry.broadcast = clips; }).catch(() => {});
    return entry;
  }

  function pitchClip(delivery, pitcher) {
    if (delivery === 'pitch_under' || ['under', 'underhand', 'submarine', 'pitch_under'].includes(pitcher?.delivery)) {
      return 'pitch_under';
    }
    // Keep the legacy release clock for a few roster pitchers without a declared form.
    const rosterNumber = pitcher?.id?.match(/\d+$/)?.[0];
    if (!pitcher?.delivery && delivery !== 'pitch_over' && Number(rosterNumber) % 7 === 6) return 'pitch_under';
    return delivery === 'pitch_over' ? 'pitch_over' : 'pitch_side';
  }

  function sample(keys, time, soft, stopFade = -1) {
    const to = keys.findIndex(at => at > time);
    if (to < 0) return { from: keys.length - 1, mix: 0 };
    const from = Math.max(0, to - 1);
    const windowMs = Math.min(23, (keys[to] - keys[from]) * .38);
    const mix = soft && to !== stopFade && windowMs > 0
      ? Math.max(0, 1 - (keys[to] - time) / windowMs) : 0;
    return { from, to, mix };
  }

  function frame(ctx, entry, number, secondary, facing) {
    ctx.drawImage(entry.image, entry.x, entry.y);
    const point = entry.numberPoint || entry.point;
    if (number == null || !point) return;
    const [x, y, angle = 0, width = 1] = point;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * width, 1);
    ctx.rotate(angle * facing);
    ctx.font = 'bold 23px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#213044';
    ctx.strokeText(number, 0, 0);
    ctx.fillStyle = secondary || '#e8e8e8';
    ctx.fillText(number, 0, 0);
    ctx.restore();
  }

  function draw(ctx, frames, pose, { x, y, height, facing, number, secondary, trail,
    tilt = 0, pivotX = 70, shadow = true }) {
    const current = frames[pose.from];
    const scale = height / 250;
    ctx.save();
    ctx.translate(x, y);
    if (shadow) {
      ctx.fillStyle = '#10213750';
      ctx.beginPath();
      ctx.ellipse(0, 1, height * .22, height * .043, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const pivot = tilt ? pivotX * facing * scale : 0;
    ctx.translate(pivot, 0);
    ctx.rotate(tilt);
    ctx.translate(-pivot, 0);
    ctx.scale(facing * scale, scale);
    if (trail && pose.from > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-225, -340, 450, 202);
      ctx.clip();
      ctx.globalAlpha *= .09;
      ctx.translate(-9, 1);
      frame(ctx, frames[pose.from - 1], null, secondary, facing);
      ctx.restore();
    }
    if (pose.mix) {
      composite ||= canvas(480, 380).getContext('2d');
      composite.clearRect(0, 0, 480, 380);
      composite.save();
      composite.translate(240, 350);
      composite.globalAlpha = 1 - pose.mix;
      frame(composite, current, number, secondary, facing);
      composite.globalCompositeOperation = 'lighter';
      composite.globalAlpha = pose.mix;
      frame(composite, frames[pose.to], number, secondary, facing);
      composite.restore();
      ctx.drawImage(composite.canvas, -240, -350);
    } else frame(ctx, current, number, secondary, facing);
    ctx.restore();
    return true;
  }

  function drawPitcher(ctx, options) {
    const { palette, clip, elapsed, release, soft } = options;
    const frames = palette?.clips?.[clip];
    if (!frames) return false;
    const keys = pitchKeys[clip].map(at => at * release);
    const pose = sample(keys, elapsed, soft, pitchKeys[clip].indexOf(1));
    return draw(ctx, frames, pose, { ...options, trail: soft && elapsed >= release && elapsed < release + 80 });
  }

  function releasePoint(palette, clip, { x, y, height, facing }) {
    const point = palette?.clips?.[clip]?.[pitchKeys[clip].indexOf(1)]?.point;
    if (!point) return null;
    return { x: x + point[0] * height / 250 * facing, y: y + point[1] * height / 250 };
  }

  function drawBatter(ctx, options) {
    const { palette, clip, elapsed, soft } = options;
    const frames = palette?.clips?.[clip];
    if (!frames) return false;
    let pose;
    if (clip === 'bat_idle') {
      const slot = soft ? elapsed % 960 / 240 : 0;
      pose = { from: Math.floor(slot), to: (Math.floor(slot) + 1) % frames.length, mix: Math.max(0, (slot % 1 - .88) / .12) };
    } else pose = sample(swingKeys[clip], elapsed, soft && clip !== 'bat_swing' && clip !== 'bat_miss');
    const contact = clip === 'bat_swing' && elapsed >= 180 && elapsed < 195 && frames[5].barrel;
    if (soft && contact) {
      const scale = options.height / 250;
      const [bx, by] = contact;
      ctx.save();
      ctx.translate(options.x, options.y);
      ctx.scale(options.facing * scale, scale);
      ctx.strokeStyle = '#fce7b499';
      ctx.lineWidth = 4 * (1 - (elapsed - 180) / 15);
      ctx.beginPath();
      ctx.moveTo(bx + 14, by + 32);
      ctx.quadraticCurveTo(bx - 3, by + 20, bx, by);
      ctx.stroke();
      ctx.restore();
    }
    return draw(ctx, frames, pose, {
      ...options,
      trail: false
    });
  }

  function aimBat({ palette, x, y, height, facing, pivotX = 70 }, target, weight) {
    const barrel = target && weight && palette?.clips?.bat_swing?.[5]?.barrel;
    if (!barrel) return { x, tilt: 0 };
    const pivot = pivotX * height / 250 * facing;
    const dx = (barrel[0] - pivotX) * height / 250 * facing;
    const dy = barrel[1] * height / 250;
    const radius = Math.hypot(dx, dy);
    const clamp = (value, limit) => Math.min(limit, Math.max(-limit, value));
    const desired = Math.asin(clamp((target.y - y) / radius, .999)) - Math.asin(dy / radius);
    const tilt = clamp(desired * Math.sign(dx), .27);
    return { x, tilt: clamp(tilt + (target.x - x - pivot - dx) * .0006, .27) * weight };
  }

  const sideDuration = { run: 560, field_run: 560, hr_trot: 720, slide_feet: 460, high_five: 670,
    dive: 640, catch_high: 520, field_ground: 520, throw: 500, tag_base: 520, first_catch: 370,
    catcher_mitt: 430, fist_pump: 540 };
  // Short passing steps lead into a longer push-off and airborne pose.
  const strideFrames = {
    run: [0, 0, 1, 2, 3, 3, 4, 4, 5, 7, 7],
    field_run: [0, 0, 1, 2, 3, 3, 4, 4, 5, 6, 7]
  };
  function drawSide(ctx, options) {
    const { clip, palette, elapsed = 0 } = options;
    const frames = palette?.side?.[clip];
    if (!frames) return false;
    const time = Math.max(0, elapsed);
    const progress = time / sideDuration[clip];
    const loop = clip === 'run' || clip === 'field_run' || clip === 'hr_trot';
    const intro = clip === 'hr_trot' ? 2 : 0;
    const count = frames.length;
    const raw = Math.floor(progress * (count - intro));
    const stride = strideFrames[clip];
    const slot = stride && (progress % 1) * stride.length;
    const from = stride ? stride[Math.floor(slot)] :
      loop ? (intro && raw < intro ? raw : intro + (raw - intro) % (count - intro)) : Math.min(count - 1, raw);
    if (stride && (from === 3 || from === 7 && clip === 'run')) {
      options = { ...options, y: options.y - options.height * .045 };
    }
    const point = frames[from].point;
    if (options.attach && point) {
      const scale = options.height / 250;
      options = { ...options, x: options.attach[0] - point[0] * scale * options.facing,
        y: Math.min(options.floor, options.attach[1] - point[1] * scale) };
    }
    return draw(ctx, frames, { from, mix: 0 }, options);
  }

  return { prepare, pitchClip, drawPitcher, releasePoint, drawBatter, aimBat, drawSide };
});
