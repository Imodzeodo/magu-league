/* Camera and artwork for the cut reel. All motion is a function of shot time,
 * so a shot can be sought, replayed at another speed, or framed on its key pose.
 * Stadium layers are cached by park and lighting. Actor anchors stay in shot
 * coordinates until the camera transform is applied to the entire frame. */
(() => {
  'use strict';

  const W = 960, H = 540;
  const { circle } = GameFX;
  const ink = '#131d2a';
  const gold = '#ffdb92';
  const { min, max, sin, cos, PI } = Math;
  const clamp = x => min(1, max(0, x));
  const mix = (a, b, u) => a + (b - a) * u;
  const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };
  const range = (x, from, to) => clamp((x - from) / (to - from));
  const out = x => 1 - (1 - clamp(x)) ** 3;
  const random = n => {
    const value = sin(n * 127.1 + 71.6) * 43758.5453;
    return value - Math.floor(value);
  };

  function gradient(ctx, x0, y0, x1, y1, stops) {
    const color = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([at, shade]) => color.addColorStop(at, shade));
    return color;
  }

  function stroke(ctx, points, color, width = 1) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function poly(ctx, points, color, outline, width = 2) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function ellipse(ctx, x, y, rx, ry, color, tilt = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, tilt, 0, PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function glow(ctx, x, y, radius, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, '#ffdfbd00');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function tile(width, height, draw) {
    const surface = document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    draw(surface.getContext('2d'));
    return surface;
  }

  const cache = new Map();
  function layer(view, park) {
    const stadium = Stadium.get(park.stadium);
    const key = [view, stadium.id, park.daypart].join('/');
    if (cache.has(key)) return cache.get(key);
    const surface = tile(W, H, ctx => {
      if (view === 'low') lowOutfield(ctx, park, stadium);
      else if (view === 'base' || view === 'infield') ground(ctx, park, view);
      else Stadium[view](ctx, W, H, stadium, { ...park, t: 0 });
    });
    if (cache.size >= 24) cache.delete(cache.keys().next().value);
    cache.set(key, surface);
    return surface;
  }

  function texture(ctx, x, y, w, h, dirt) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    for (let i = 0; i < (dirt ? 2900 : 2100); i++) {
      const u = random(i), z = random(i + 4100);
      ctx.fillStyle = dirt
        ? ['#5b32242b', '#fff0c931', '#69403251'][i % 3]
        : ['#f2ed9327', '#102c2440', '#bcda6928'][i % 3];
      const size = .6 + z * z * 3.8;
      ctx.fillRect(x + w * u, y + h * z, size * (dirt ? 1 : 1.8), size * .48);
    }
    ctx.restore();
  }

  function lowOutfield(ctx, park, stadium) {
    const exterior = layer('drawOutfield', park);
    const dusk = !['day', 'night'].includes(park.daypart);
    const night = park.daypart === 'night';
    ctx.fillStyle = gradient(ctx, 0, 0, 0, 410, [
      [0, night ? '#121a35' : dusk ? '#263554' : '#326797'],
      [.47, night ? '#293958' : dusk ? '#72617e' : '#7ea8c4'],
      [.77, night ? '#465372' : dusk ? '#c18a89' : '#c5d9db'],
      [1, dusk ? '#ffc097' : night ? '#7384a2' : '#f3e9c6']
    ]);
    ctx.fillRect(0, 0, W, H);
    glow(ctx, 154, 324, 270, dusk ? '#ffcf9d9c' : '#dbe9ff58');
    for (const [i, [x, y, width]] of [[98, 148, 230], [730, 113, 225], [246, 259, 247], [578, 232, 206], [886, 297, 224]].entries()) {
      const tint = gradient(ctx, x, y - 26, x, y + 27, [[0, '#f5d4bd18'], [.62, '#ffdbb665'], [1, '#e6a28f05']]);
      for (let j = 0; j < 9; j++) {
        const spread = random(i * 17 + j);
        ellipse(ctx, x + (spread - .5) * width * 1.68, y + (random(j + i * 31) - .5) * 31,
          17 + width * spread * .33, 1.4 + 9 * random(j + i * 31 + 91), tint, -.07);
      }
    }
    // The new sky meets one continuous reprojection of the existing stands and wall.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 363);
    ctx.lineTo(W, 317);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(exterior, 0, 0, W, H, 0, 253, W, 293);
    ctx.restore();
    for (const [x, y, length] of [[126, 290, 98], [835, 240, 94]]) {
      poly(ctx, [[x - 4, y], [x + 4, y], [x + 12, y + length], [x - 13, y + length]], '#243b54');
      for (let h = 18; h < length - 4; h += 13) {
        stroke(ctx, [[x - 8, y + h], [x + 8, y + h + 13], [x - 8, y + h + 13]], '#8e98a9', 1);
      }
      poly(ctx, [[x - 22, y - 11], [x + 24, y - 15], [x + 26, y + 6], [x - 21, y + 10]], '#3f4e63', '#202d43');
      glow(ctx, x, y, dusk ? 49 : 36, '#ffdea961');
      for (let i = 0; i < 10; i++) circle(ctx, x - 17 + i % 5 * 8.5, y - 6 + Math.floor(i / 5) * 7.5 - i % 5 * .6, 2.8, '#fff1cf');
    }
    ctx.fillStyle = gradient(ctx, 0, 476, 0, H, [[0, '#153b2b00'], [1, stadium.palette.grassB + '78']]);
    ctx.fillRect(0, 476, W, H - 476);
  }

  function ground(ctx, park, view) {
    const base = view === 'base';
    const stadium = Stadium.get(park.stadium);
    const horizon = base ? 177 : 246;
    ctx.drawImage(layer('drawOutfield', park), 0, 45, W, 353, 0, 0, W, horizon + 13);
    ctx.fillStyle = gradient(ctx, 0, horizon, 0, H, [
      [0, '#729449'], [.38, stadium.palette.grassB], [1, '#203f33']
    ]);
    ctx.fillRect(0, horizon, W, H - horizon);
    for (let i = 0; i < 11; i++) {
      const x = i * 200 - 600;
      poly(ctx, [[360 + x * .32, horizon], [391 + x * .32, horizon], [x + 122, H], [x + 28, H]], '#d5dc7130');
    }
    texture(ctx, 0, horizon, W, H - horizon, false);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, base ? 353 : 383);
    ctx.bezierCurveTo(310, base ? 299 : 275, 432, base ? 242 : 313, W, base ? 259 : 190);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = gradient(ctx, 0, 245, 0, H, [[0, '#e0ab73'], [.53, '#b17752'], [1, '#82503b']]);
    ctx.fillRect(0, horizon, W, H - horizon);
    texture(ctx, 0, horizon, W, H - horizon, true);
    for (let i = 0; i < 17; i++) {
      const y = 250 + i * 22;
      stroke(ctx, [[0, y], [420, y - 30], [960, y - 67]], '#ffd49e12', 1.4);
    }
    ctx.restore();
    if (base) {
      stroke(ctx, [[-20, 475], [487, 397], [991, 296]], '#f9e3b578', 7);
      stroke(ctx, [[-20, 475], [487, 397], [991, 296]], '#ffeecc', 2);
    }
  }

  function camera(ctx, { zoom = 1, x = 0, y = 0, roll = 0 }, draw) {
    const c = cos(roll), s = sin(roll);
    const limitX = max(0, (zoom * W - c * W - Math.abs(s) * H) / 2);
    const limitY = max(0, (zoom * H - c * H - Math.abs(s) * W) / 2);
    const panX = max(-limitX, min(limitX, x * c + y * s));
    const panY = max(-limitY, min(limitY, -x * s + y * c));
    ctx.save();
    ctx.translate(W / 2 + panX * c - panY * s, H / 2 + panX * s + panY * c);
    ctx.rotate(roll);
    ctx.scale(zoom, zoom);
    ctx.translate(-W / 2, -H / 2);
    draw();
    ctx.restore();
  }

  function baseball(ctx, x, y, r, spin) {
    if (r <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    const light = ctx.createRadialGradient(-r * .35, -r * .5, 0, 0, 0, r);
    light.addColorStop(0, '#fffef0');
    light.addColorStop(.65, '#f7e2be');
    light.addColorStop(1, '#c29775');
    circle(ctx, 0, 0, r, light);
    if (r > 4) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * r * .62, -r * .70);
        ctx.quadraticCurveTo(side * r * .15, 0, side * r * .64, r * .70);
        ctx.strokeStyle = '#a7433e';
        ctx.lineWidth = max(.65, r * .09);
        ctx.stroke();
        for (let i = -2; i <= 2; i++) {
          const sx = side * (.38 + absSq(i) * .06) * r;
          stroke(ctx, [[sx - .08 * r, (i * .22 - .035) * r], [sx + .08 * r, (i * .22 + .04) * r]], '#a7433e', max(.55, r * .06));
        }
      }
    }
    ctx.restore();
  }

  const absSq = x => x * x;

  function trail(ctx, path, u, length, tint = '#ffedbe') {
    for (let i = 16; i > 0; i--) {
      const a = u - i * length / 16;
      if (a < 0) continue;
      const { x, y } = path(a);
      const next = path(a + length / 16);
      ctx.globalAlpha = (17 - i) * .043;
      stroke(ctx, [[x, y], [next.x, next.y]], tint, .8 + (17 - i) * .20);
    }
    ctx.globalAlpha = 1;
  }

  function tracedBall(ctx, path, u, length = .29, tint) {
    const ball = path(u);
    if (length) trail(ctx, path, u, length, tint);
    if (ball.r > 6) glow(ctx, ball.x, ball.y, ball.r * 4, '#fff4c851');
    baseball(ctx, ball.x, ball.y, ball.r, u * 30);
  }

  function drawCutPlayer(ctx, actor, pose, x, y, scale, options = {}) {
    if (FieldView.usesSD()) {
      const runner = ['bat', 'batter'].includes(actor.position) || pose === 'high_five' || pose === 'walkoff_jump';
      return SD.athlete(ctx, x, y, pose, max(0, options.time ?? 0), {
        ...actor, ...options, runner, number: actor.number ?? FieldView.jerseyNumber(actor.player, actor.position),
        size: 83 * scale, facing: options.facing ?? actor.facing ?? 1
      });
    }
    const clip = options.sideClip ?? ({ walkoff_jump: 'high_five', jump_catch: 'catch_high', tag: 'tag_base' }[pose] || pose);
    if (window.PlayerArt && FieldView.usesAnimation() && ['run', 'hr_trot', 'slide_feet', 'high_five',
        'dive', 'catch_high', 'tag_base', 'throw', 'fist_pump'].includes(clip)) {
      const palette = PlayerArt.prepare(actor.colors?.[0]);
      palette.sideReady();
      const defending = actor.position && !['bat', 'batter'].includes(actor.position);
      if (PlayerArt.drawSide(ctx, { palette, clip: clip === 'run' && defending ? 'field_run' : clip,
        x, y, height: 83 * scale, facing: options.facing ?? actor.facing ?? 1, elapsed: options.time,
        attach: options.attach, floor: options.floor })) return;
    }
    if (typeof pose === 'string') {
      FieldView.drawPlayer(ctx, x, y, pose, max(0, options.time ?? 0), { ...actor, scale, ...options });
      return;
    }
    Anim.draw(ctx, pose, { ...actor, ...options, scale, x, y });
  }

  function anchoredPlayer(ctx, actor, clip, time, scale, facing, at, anchor, floor) {
    if (FieldView.usesSD()) {
      return drawCutPlayer(ctx, actor, clip, at[0], floor, scale, {
        facing, time, attach: at, marker: anchor === toe ? 'foot' : 'glove'
      });
    }
    const pose = Anim.pose(clip, time, { unit: 'ms', facing, build: Anim.buildFor(actor.player) });
    const joint = anchor(pose.joints);
    pose.fx.ballVisible = false;
    const sideClip = { tag: 'tag_base', jump_catch: 'catch_high' }[clip] || clip;
    drawCutPlayer(ctx, actor, pose, at[0] - scale * joint.x, min(floor, at[1] - scale * joint.y), scale,
      { facing, time, sideClip, attach: at, floor });
  }

  function dust(ctx, x, y, age, width = 1) {
    if (age < 0 || age > 520) return;
    const t = age / 520;
    for (let i = 0; i < 38; i++) {
      const spread = random(i + 16);
      ctx.globalAlpha = (1 - t) ** 1.25 * (.18 + .24 * spread);
      const dx = (-20 - random(i + 30) * 145) * t * width;
      const dy = -sin(PI * t * .83) * (5 + 39 * random(i + 70));
      ellipse(ctx, x + dx, y + dy + 9 * (spread - .5), (1 + t * 13) * spread, (1 + t * 5) * spread, i % 3 === 0 ? '#fff0c8' : '#d5a978');
    }
    ctx.globalAlpha = 1;
  }

  function rays(ctx, x, y, t) {
    ctx.globalAlpha = (1 - t) ** 2 * .78;
    for (let i = 0; i < 44; i++) {
      const angle = (i + random(i)) * PI * 2 / 44;
      const near = 106 + random(i + 62) * 226 + t * 124;
      const far = near + 28 + random(i + 15) * 151;
      stroke(ctx, [[x + cos(angle) * near, y + sin(angle) * near], [x + cos(angle) * far, y + sin(angle) * far]], i % 3 ? '#fff4d9' : '#fbc88c', i % 5 ? 1.2 : 3.2);
    }
    ctx.globalAlpha = 1;
  }

  function impact(ctx, f) {
    const { t, u, sequence: s, reduced } = f;
    const hit = f.shot.contactAt;
    const age = t - hit;
    const home = s.kind === 'homeRun';
    const grounder = s.ball.type === 'grounder';
    const facing = s.batter.facing ?? 1;
    const spread = clamp(Math.abs(s.ball.spray) / 45);
    const direction = Math.sign(s.ball.spray);
    const kick = reduced || age < 0 ? 0 : (home ? 13 : 7) * (1 - range(age, 0, 245)) ** 2;
    const bx = 410 + facing * 77, by = 281;
    camera(ctx, {
      zoom: 1.12 + .10 * out(u), x: -17 * u + sin(age * .13) * kick,
      y: 10 - 31 * u + cos(age * .17) * kick * .60, roll: -.025 + u * .025
    }, () => {
      ctx.drawImage(layer('drawRear', s.park), 0, 0);
      const focus = gradient(ctx, 0, 0, W, H, [[0, '#101a31ae'], [.48, '#15344922'], [1, '#55261422']]);
      ctx.fillStyle = focus;
      ctx.fillRect(0, 0, W, H);
      drawCutPlayer(ctx, s.batter, 'swing_contact_flip', 410, 472, 2.9, {
        facing, emotion: age < 0 ? '' : home ? 'star' : s.just ? 'happy' : '',
        contact: age >= -20 && age < 72 ? [bx, by] : undefined,
        time: age < 0 ? mix(165, 216, range(t, 0, hit)) : 216 + 234 * out(age / (home ? 680 : 303)), afterimage: !reduced && age >= 0 && age < 108 ? 2 : false });
      const duration = home ? 780 : 278;
      if (age < 0) {
        const p = range(t, 0, hit);
        baseball(ctx, mix(565, bx, p), mix(217, by, p), mix(3, 10, p), p * 4);
      } else if (age <= duration) {
        const path = p => ({
          x: bx + direction * mix(36, grounder ? 270 : 248, spread) * p,
          y: by + (grounder ? 178 * p - 40 * sin(p * PI) : 55 * sin(PI * p) - (home ? 350 : 242) * p * p),
          r: 9 + (home ? 19 : 7) * sin(PI * p) - 6 * p
        });
        tracedBall(ctx, path, age / duration, reduced ? 0 : .19);
      }
      if (age >= 0 && age < 300 && !reduced) {
        rays(ctx, bx, by, age / 300);
        glow(ctx, bx, by, 141 * (1 + age / 300), age < 70 ? '#ffcf8acb' : '#ffcf8a36');
      }
    });
    if (f.flash) {
      ctx.fillStyle = '#fffdf2';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function wallView(ctx, surface, sector) {
    const width = sector ? W * .84 : W;
    const start = sector > 0 ? W - width : 0;
    ctx.drawImage(surface, start, 0, width, H, 0, 0, W, H);
  }

  function flight(ctx, f) {
    const { u, sequence: s, reduced } = f;
    const home = s.kind === 'homeRun';
    const liner = s.ball.type === 'liner';
    const depth = clamp(((s.ball.distance ?? 80) - 25) / 125);
    const landingX = 480 + s.ball.spray * 6.4;
    const ballPath = p => ({
      x: mix(480, landingX, p),
      y: mix(401, home ? 267 : 410 - depth * 63, p) - (liner ? 102 : 140 + depth * 84) * sin(p * PI * .94),
      r: mix(14.5, 4, p ** .58)
    });
    const ball = ballPath(u);
    camera(ctx, {
      zoom: 1.19 + .09 * out(u), x: (480 - ball.x) * .38,
      y: 45 - 93 * smooth(range(u, .35, 1)) + (234 - ball.y) * .18,
      roll: -s.direction * mix(.034, -.039, smooth(u))
    }, () => {
      wallView(ctx, layer('low', s.park), s.direction);
      tracedBall(ctx, ballPath, u, reduced ? 0 : .48);
    });
  }

  const fans = Array.from({ length: 124 }, (_, i) => ({
    row: Math.floor(i / 25), x: -17 + i % 25 * 42 + (random(i) - .5) * 26,
    height: 23 + random(i + 81) * 23, arms: random(i + 5), rise: random(i + 13)
  }));

  function grandstand(ctx, f) {
    const { t, u, sequence: s, reduced } = f;
    const landingX = 480 + s.ball.spray * 5.2;
    const landAt = 355;
    const reaction = max(0, t - landAt);
    camera(ctx, { zoom: 1.09 + u * .13, x: -s.direction * (26 + 39 * u), y: 18 * u, roll: s.direction * (-.032 + u * .037) }, () => {
      const park = layer('drawOutfield', s.park);
      const width = s.direction ? W * .82 : W;
      const start = s.direction > 0 ? W - width : 0;
      ctx.drawImage(park, start, 0, width, 127, 0, 0, W, 285);
      ctx.drawImage(park, start, 166, width, 195, 0, 237, W, 303);
      ctx.fillStyle = gradient(ctx, 0, 185, 0, H, [[0, '#0f244400'], [.56, '#0f243e91'], [1, '#0b172bdd']]);
      ctx.fillRect(0, 160, W, H - 160);
      if (reaction > 60 && !reduced) {
        firework(ctx, 214, 113, reaction - 60, '#ffd38a');
        firework(ctx, 744, 154, reaction - 155, '#ff9c9b');
        firework(ctx, 827, 96, reaction - 305, '#b2edff');
      }
      for (let row = 0; row < 5; row++) {
        const y = 279 + row * 60;
        const pitch = 42 + row * 3;
        poly(ctx, [[-60, y - 13], [W + 60, y - pitch - 13], [W + 60, y - pitch + 51], [-60, y + 51]], row % 2 ? '#142c47' : '#1c3855');
        stroke(ctx, [[-60, y + 17], [W + 60, y - pitch + 17]], '#657e93', 2.7);
        for (const [i, fan] of fans.entries()) {
          if (fan.row !== row) continue;
          const x = fan.x + row % 2 * 16;
          const stood = smooth((reaction - fan.rise * 190) / 240);
          const level = y + 34 - x * pitch / W - stood * (16 + row);
          const k = .68 + row * .15;
          const top = level - fan.height * k;
          const wave = reduced || !stood ? 0 : sin(reaction * .012 + i) * 4 * stood;
          const color = ['#264c66', '#395d73', '#583e51', '#23354c', '#203c51', '#523f40'][i % 6];
          ctx.lineCap = 'round';
          if (stood > .01) {
            const lift = 28 * stood * k;
            stroke(ctx, [[x - 9 * k, top + 14 * k], [x - (14 + 6 * fan.arms) * k, top + 6 - lift * .62], [x - (12 + 9 * fan.arms) * k + wave, top + 2 - lift]], color, 7.5 * k);
            stroke(ctx, [[x + 9 * k, top + 14 * k], [x + 20 * k, top + 10 - lift * .58], [x + 18 * k + wave, top + 6 - lift]], color, 7.5 * k);
          }
          ellipse(ctx, x, top + 32 * k, 17 * k, 24 * k, ink);
          ellipse(ctx, x - 1, top + 30 * k, 15.5 * k, 19 * k, color);
          ellipse(ctx, x, top + 4 * k, 9 * k, 11 * k, ink);
          ellipse(ctx, x - 1.4 * k, top + k, 7.7 * k, 8.7 * k, color);
        }
        stroke(ctx, [[-60, y + 43], [W + 60, y - pitch + 43]], '#66778d', 3.4);
      }
      if (t < landAt) {
        tracedBall(ctx, p => ({ x: mix(480 + s.ball.spray * 3.5, landingX, p), y: mix(29, 311, p ** 1.3), r: mix(8.8, 5.8, p) }),
          t / landAt, reduced ? 0 : .36);
      }
      if (reaction < 260 && t >= landAt && !reduced) glow(ctx, landingX, 311, 45, '#ffd1959c');
      if (reaction > 35 && !reduced) confetti(ctx, landingX, reaction - 35);
    });
  }

  function firework(ctx, x, y, time, tint) {
    if (time < 0) return;
    const t = clamp(time / 860);
    ctx.globalAlpha = (1 - t) * .66;
    glow(ctx, x, y, 104, tint + '90');
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * PI * 2 + random(i + 20) * .14;
      const radius = (34 + random(i + 26) * 94) * out(t);
      const px = x + cos(a) * radius;
      const py = y + sin(a) * radius + 29 * t * t;
      ctx.globalAlpha = (1 - t) * (.48 + random(i + 17) * .52);
      stroke(ctx, [[mix(x, px, .68), mix(y, py, .68)], [px, py]], tint, i % 4 ? 1.4 : 2.5);
      circle(ctx, px, py, 1.2 + (i % 3) * .46, '#fff6df');
    }
    ctx.globalAlpha = 1;
  }

  function confetti(ctx, x, age) {
    for (let i = 0; i < 109; i++) {
      const t = (age - random(i + 10) * 230) / 880;
      if (t < 0) continue;
      const px = x + (random(i * 2) - .5) * 1060 * out(t);
      const py = 263 - (45 + random(i + 155) * 360) * sin(t * PI * .88) + t * 180;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(i + t * (2 + i % 7));
      ctx.fillStyle = [gold, '#fcabac', '#a4eae5', '#fff9d8'][i % 4];
      ctx.fillRect(-2, -4, max(1, 4.5 * sin(i + t * 9)), 5 + i % 4);
      ctx.restore();
    }
  }

  function trot(ctx, f) {
    const { t, u, sequence: s } = f;
    const actorX = 426 + 236 * u;
    camera(ctx, { zoom: 1.13 + u * .05, x: -(28 + 107 * u), y: 12 + u * 11, roll: -.017 }, () => {
      ctx.drawImage(layer('base', s.park), 0, 0);
      ellipse(ctx, actorX - 12, 433, 91, 12, '#291c2d50', -.05);
      if (t < 335) {
        drawCutPlayer(ctx, s.batter, 'swing_contact_flip', actorX, 427, 2.35, { facing: s.batter.facing, time: mix(418, 697, t / 335) });
      } else {
        drawCutPlayer(ctx, s.batter, 'hr_trot', actorX, 427, 2.35, { time: (t - 335) * .82 + 62 });
        const flip = range(t, 335, 945);
        ctx.save();
        ctx.translate(actorX + mix(12, -212, flip), 303 - 109 * sin(flip * PI) + 113 * flip * flip);
        ctx.rotate(flip * 8 + .84);
        stroke(ctx, [[-42, 0], [33, 0]], ink, 10);
        stroke(ctx, [[-42, 0], [33, 0]], '#a26749', 7);
        stroke(ctx, [[-41, -1.7], [29, -1.7]], '#fed198', 2.4);
        stroke(ctx, [[19, 0], [33, 0]], '#352737', 6);
        ctx.restore();
      }
    });
  }

  function chase(ctx, f) {
    const { t, u, sequence: s, reduced } = f;
    const side = s.direction || 1;
    const depth = clamp(((s.ball.distance ?? 98) - 40) / 80);
    const path = p => ({
      x: 480 + mix(-88 * side, s.ball.spray * 5.6, out(p)),
      y: mix(480, 401 - depth * 24, p) - Math.abs(sin(p * PI * 3)) * 13 * (1 - p),
      r: mix(10.2, 5.5, p)
    });
    const ball = path(u);
    const fielderX = ball.x - side * mix(267, 31, smooth(u));
    camera(ctx, { zoom: mix(1.14, 1.24, u), x: mix(43 * side, -s.ball.spray * 3, u), y: -48 + 32 * u, roll: -.041 + .034 * u }, () => {
      ctx.drawImage(layer('drawOutfield', s.park), 0, 0);
      const turf = gradient(ctx, 0, 366, 0, H, [[0, '#364f2612'], [1, '#16302ba6']]);
      ctx.fillStyle = turf;
      ctx.fillRect(0, 365, W, 175);
      ellipse(ctx, ball.x + 3, ball.y + 9, ball.r * 1.4, ball.r * .43, '#20382880');
      drawCutPlayer(ctx, s.fielder, 'run', fielderX, ball.y + mix(13, 5, u), mix(2.14, 1.43, u), { facing: side, time: t * 1.77 });
      tracedBall(ctx, path, u, reduced ? 0 : .11);
    });
  }

  function scoop(ctx, f) {
    const { t, u, sequence: s, reduced } = f;
    const at = f.shot.catchAt;
    const age = t - at;
    const side = s.ball.spray <= 0 ? 1 : -1;
    const hand = [480 + s.ball.spray * 2.2, mix(401, 363, clamp((s.ball.distance - 10) / 42))];
    const path = p => ({
      x: hand[0] + side * mix(-420, 0, out(p) * .77 + p * .23),
      y: mix(508, hand[1], p) - Math.abs(sin(p * PI * 2)) * mix(85, 35, p),
      r: mix(12, 8.4, p)
    });
    camera(ctx, { zoom: 1.13 + u * .13, y: mix(-6, -54, u), x: side * mix(-54, -4, u), roll: -.037 + .048 * u }, () => {
      ctx.drawImage(layer('infield', s.park), 0, 0);
      const pose = age < 0 ? mix(74, 292, smooth(range(t, 30, at))) : mix(292, 467, smooth(age / 280));
      anchoredPlayer(ctx, s.fielder, 'tag', pose, 2.83, -side,
        [hand[0] + side * mix(44, 0, smooth(range(t, 10, at))), hand[1] - 16 * smooth(age / 300)], joints => joints.tool.glove, 467);
      if (age < 38) tracedBall(ctx, path, range(t, 0, at), reduced ? 0 : .18);
      if (!reduced) {
        const bounce = path(.5);
        dust(ctx, bounce.x, bounce.y + 6, t - at * .5, .42);
        dust(ctx, hand[0], 404, age, .53);
      }
    });
  }

  function relay(ctx, f) {
    const { t, u, sequence: s, reduced } = f;
    const outfield = f.shot.from === 'outfield';
    const facing = outfield && s.direction > 0 ? -1 : 1;
    if (f.shot.pickupOnly) {
      const at = f.shot.pickupAt;
      const glove = [530 + s.ball.spray * 1.8, 412];
      ctx.drawImage(layer('drawOutfield', s.park), 0, 0);
      anchoredPlayer(ctx, s.fielder, 'tag', mix(121, 450, smooth(u)), 2.45, -facing, glove,
        joints => joints.tool.glove, 465);
      if (t < at) baseball(ctx, glove[0] - facing * mix(160, 0, t / at), glove[1] + 35 * (1 - t / at), 7, t / 26);
      return;
    }
    const release = f.shot.releaseAt;
    const flightAge = range(t, release, f.shot.ms);
    const sd = FieldView.usesSD();
    const releaseMs = sd ? SD.duration.throw * 1000 * 4/7 : Anim.releaseMs('throw');
    const throwTime = range(t, f.shot.pickupAt ?? 0, release) * releaseMs + min(200, max(0, t - release));
    const scale = outfield ? 2.07 : 2.28;
    const actorX = 480 - facing * 133;
    const floor = 438;
    let origin;
    if (sd) {
      origin = SD.athlete(ctx, actorX, floor, 'throw', releaseMs, {
        facing, size: 83 * scale, geometryOnly: true
      }).hand;
    } else {
      const releasePose = Anim.pose('throw', releaseMs, { unit: 'ms', facing, build: Anim.buildFor(s.fielder.player) });
      const launch = releasePose.joints.tool.ball || releasePose.joints.rHand;
      origin = [actorX + launch.x * scale, floor + launch.y * scale];
    }
    const path = p => ({
      x: mix(origin[0], 480 + facing * 520, p),
      y: mix(origin[1], 363, p) - sin(PI * p) * 111,
      r: mix(9, 4.3, p)
    });
    camera(ctx, { zoom: mix(1.09, 1.19, u), x: -facing * mix(-51, 78, out(flightAge)), y: -24 + 20 * u, roll: .021 * facing }, () => {
      ctx.drawImage(layer(outfield ? 'drawOutfield' : 'infield', s.park), 0, 0);
      if (outfield && !f.shot.throwOnly && t < f.shot.pickupAt) {
        const p = range(t, 0, f.shot.pickupAt);
        const glove = [actorX - facing * 47, mix(420, 399, p)];
        anchoredPlayer(ctx, s.fielder, 'tag', mix(192, 321, p), scale, -facing, glove, joints => joints.tool.glove, 449);
        baseball(ctx, glove[0] - facing * mix(72, 0, p), glove[1] + mix(11, 0, p), 7.2, p * 14);
      } else if (sd) {
        drawCutPlayer(ctx, s.fielder, 'throw', actorX, floor, scale, { facing, time: throwTime, hideBall: t >= release });
      } else {
        const pose = Anim.pose('throw', throwTime, { unit: 'ms', facing, build: Anim.buildFor(s.fielder.player) });
        if (t >= release) pose.fx.ballVisible = false;
        drawCutPlayer(ctx, s.fielder, pose, actorX, floor, scale, { facing });
      }
      if (t >= release) tracedBall(ctx, path, flightAge, reduced ? 0 : .38, '#dff7ff');
    });
  }

  function bag(ctx, x, y, size = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ellipse(ctx, 3, 12, 73, 16, '#3e282966', -.07);
    const top = [[-71, -6], [18, -29], [72, -13], [-10, 10]];
    poly(ctx, [[-71, -6], [-10, 10], [72, -13], [70, 0], [-10, 24], [-69, 8]],
      gradient(ctx, 0, -14, 0, 23, [[0, '#d4c0a9'], [1, '#aa927f']]), '#493c3d', 2.5);
    poly(ctx, top, gradient(ctx, 0, -28, 2, 12, [[0, '#fbefd8'], [1, '#dfcfb3']]), '#695b57', 2.5);
    stroke(ctx, [[-62, -6], [18, -26], [62, -13], [-10, 7], [-62, -6]], '#fff7e5a4', 1.5);
    for (let i = 0; i < 63; i++) {
      const p = random(i + 75), q = random(i + 61);
      const px = mix(mix(-67, 18, p), mix(-10, 69, p), q);
      const py = mix(mix(-6, -28, p), mix(9, -13, p), q);
      circle(ctx, px, py, .27 + i % 4 * .18, '#927c692e');
    }
    ctx.restore();
  }

  function toe(joints) {
    const foot = joints.lFoot.x > joints.rFoot.x ? joints.lFoot : joints.rFoot;
    return { x: foot.x + 7, y: foot.y };
  }

  function tagBase(ctx, f) {
    const { t, u, sequence: s, reduced } = f;
    // Exactly 400 ms of timeline at 1/4 local action speed.
    const action = t - clamp((t - 350) / 400) * 300;
    const arrival = s.arrival.runnerAt;
    const ballAt = s.arrival.ballAt;
    const slide = range(action, 0, arrival);
    const foot = [mix(355, 531, 1 - (1 - slide) ** 1.5), mix(350, 407, smooth(slide))];
    const millisecond = range(action, 0, arrival + 134);
    const tag = smooth(range(action, ballAt - 200, ballAt + 101));
    const glove = [mix(646, 494, tag), mix(275, 398, tag)];
    camera(ctx, { zoom: 1.12 + u * .20, x: mix(34, -47, u), y: mix(-29, -54, u), roll: mix(-.04, -.008, u) }, () => {
      ctx.drawImage(layer('base', s.park), 0, 0);
      if (s.arrival.base === 4) plate(ctx, 565, 408);
      else bag(ctx, 568, 402, 1.09);
      ellipse(ctx, foot[0] - 78, 423, 110, 12, '#50302261', -.05);
      anchoredPlayer(ctx, s.runner, 'slide_feet', 90 + millisecond * 560, 2.44, 1, foot, toe, 426);
      if (!s.arrival.uncontested && s.kind !== 'error') {
        anchoredPlayer(ctx, s.receiver, 'tag', 126 + 201 * tag, 2.38, -1, glove, joints => joints.tool.glove, 429);
        if (action < ballAt) tracedBall(ctx, p => ({
          x: mix(926, glove[0], p), y: mix(139, glove[1], p) - 58 * sin(p * PI), r: mix(5, 8.1, p)
        }), range(action, 110, ballAt), reduced ? 0 : .34, '#dff7ff');
      }
      if (!reduced) dust(ctx, foot[0] - 54, 415, action - 99, 1.28);
    });
  }

  function firstBase(ctx, f) {
    const { t, u, sequence: s, reduced } = f;
    const p = range(t, 0, s.arrival.runnerAt) ** 1.42;
    const ballAt = s.arrival.ballAt;
    const q = smooth(range(t, ballAt - 90, ballAt + 140));
    const glove = [mix(622, 672, q), mix(244, 273, q)];
    camera(ctx, { zoom: 1.10 + u * .17, x: mix(-15, -39, u), y: mix(-11, -53, u), roll: .020 - u * .04 }, () => {
      ctx.drawImage(layer('base', s.park), 0, 0);
      bag(ctx, 524, 409, 1.24);
      const sd = FieldView.usesSD();
      if (sd) drawCutPlayer(ctx, s.runner, t >= f.shot.callAt && s.arrival.safe ? 'cheer' : 'run',
        mix(228, 502, p), 411, 1.65, { facing: 1, time: t >= f.shot.callAt ? t - f.shot.callAt : t });
      else drawLeg(ctx, mix(179, 473, p), mix(367, 404, p ** 3), s.runner.colors[0], false);
      if (!s.arrival.uncontested && s.kind !== 'error') {
        if (sd) {
          if (t >= f.shot.callAt && !s.arrival.safe) {
            drawCutPlayer(ctx, s.receiver, 'thumb', 675, 401, 1.7, { facing: -1, time: t - f.shot.callAt });
          } else {
            anchoredPlayer(ctx, s.receiver, 'tag', 120 + 110 * q, 1.75, -1, glove, joints => joints.tool.glove, 410);
          }
        } else {
          drawLeg(ctx, 590, 386, s.receiver.colors[0], true);
          drawMitt(ctx, glove[0], glove[1], q, s.receiver.colors[0]);
        }
        if (t < ballAt) tracedBall(ctx, k => ({
          x: mix(145, glove[0] - 10, k), y: mix(178, glove[1] - 6, k) - sin(PI * k) * 53, r: mix(5.4, 10, k)
        }), range(t, 0, ballAt), reduced ? 0 : .32, '#dff7ff');
        else if (q < .86) baseball(ctx, glove[0] - 12, glove[1] - 5, mix(8.4, 3.4, q), 4);
      }
      if (!reduced) dust(ctx, 455, 417, t - s.arrival.runnerAt, .78);
    });
  }

  function drawLeg(ctx, x, y, accent, reverse) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(reverse ? -1 : 1, 1);
    const fabric = gradient(ctx, -135, -122, 45, -18, [[0, '#69747b'], [.54, '#bcc2c4'], [1, '#f0e2cd']]);
    const pants = reverse
      ? [[-178, -425], [-101, -423], [-35, -151], [0, -101], [-7, -68], [-37, -48], [-66, -69], [-107, -134]]
      : [[-422, -406], [-327, -411], [-152, -142], [-46, -81], [-23, -50], [-47, -29], [-93, -48], [-207, -114]];
    poly(ctx, pants, fabric, ink, 4);
    poly(ctx, reverse
      ? [[-164, -425], [-154, -425], [-94, -139], [-49, -64], [-53, -61], [-107, -134]]
      : [[-380, -405], [-372, -409], [-171, -131], [-57, -64], [-56, -58], [-177, -123]], accent);
    poly(ctx, reverse
      ? [[-60, -75], [-14, -93], [-15, -57], [9, -25], [-9, -11], [-42, -19]]
      : [[-74, -55], [-42, -73], [-20, -57], [8, -30], [-11, -13], [-49, -21]], accent, ink, 3);
    poly(ctx, [[-41, -31], [-13, -38], [13, -26], [26, -18], [46, -14], [55, -3], [52, 6], [23, 11], [-6, 7], [-38, 2], [-47, -9]],
      gradient(ctx, -45, -35, 45, 9, [[0, '#4a5864'], [.47, '#232f40'], [1, '#172330']]), ink, 3.5);
    stroke(ctx, [[-37, -4], [-6, 0], [25, 5], [51, 0]], '#b0a592', 3);
    stroke(ctx, [[-29, -26], [-5, -25], [17, -13], [40, -10]], '#d8d5cd', 2);
    for (let i = 0; i < 5; i++) {
      const rx = -12 + i * 7;
      stroke(ctx, [[rx, -23 + i * 2], [rx - 6, -16 + i * 2]], '#ede6d5', 1.6);
      stroke(ctx, [[rx + 10, 7], [rx + 8, 13]], '#172130', 2.6);
    }
    ctx.restore();
  }

  function drawMitt(ctx, x, y, closed, accent, catcher = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((catcher ? 1.27 : 0) + mix(-.32, .08, closed));
    if (catcher) {
      poly(ctx, [[134, -161], [305, -361], [421, -290], [180, -112]], accent, ink, 4);
      stroke(ctx, [[204, -192], [290, -279], [358, -305]], '#ffffff31', 7);
    }
    poly(ctx, [[26, -27], [114, -125], [155, -134], [153, -90], [57, 6], [18, 21]],
      gradient(ctx, 0, 0, 120, -115, [[0, '#ba795a'], [1, '#edb794']]), ink, 4);
    poly(ctx, [[94, -107], [140, -172], [186, -137], [162, -78], [131, -88]], accent, ink, 4);
    ctx.scale(mix(1, .78, closed), 1);
    ctx.beginPath();
    ctx.moveTo(45, -18);
    ctx.bezierCurveTo(40, -61, 3, -71, -9, -43);
    ctx.bezierCurveTo(-38, -65, -69, -37, -54, -12);
    ctx.bezierCurveTo(-84, 22, -45, 49, -21, 42);
    ctx.bezierCurveTo(6, 56, 46, 35, 45, -18);
    ctx.fillStyle = gradient(ctx, -48, -52, 32, 39, [[0, '#f0bf83'], [.49, '#bb8057'], [1, '#734b3f']]);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    ellipse(ctx, -24, -9, 33, 26, '#5e3b33', .26);
    ellipse(ctx, -22, -13, 26, 18, '#79503e', .26);
    stroke(ctx, [[-48, -33], [-60, -7], [-60, 15], [-47, 27], [-21, 35], [19, 24], [35, 5], [33, -26], [17, -47]], '#e8af78', 2.6);
    for (let i = 0; i < 8; i++) {
      const a = .18 + i * .48;
      stroke(ctx, [[-10 + cos(a) * 49, -5 + sin(a) * 35], [-10 + cos(a) * 55, -5 + sin(a) * 42]], '#3d2d2b', 2.8);
    }
    ctx.restore();
  }

  function plate(ctx, x, y) {
    poly(ctx, [[x - 49, y - 12], [x + 42, y - 22], [x + 55, y + 3], [x + 12, y + 27], [x - 41, y + 17]], '#fff1d5', '#51463c', 3);
  }

  function catchFly(ctx, f) {
    const { t, u, sequence: s, reduced, shot } = f;
    const p = range(t, 0, shot.catchAt);
    const settle = smooth(range(t, shot.catchAt, shot.catchAt + 260));
    const depth = clamp(((s.ball.distance ?? 80) - 20) / 100);
    const side = s.direction || 1;
    const glove = [480 + s.ball.spray * 3.7, mix(249, 213, depth) + 58 * settle];
    camera(ctx, { zoom: mix(1.07, 1.22, u), x: -s.ball.spray * 2.8, y: -12 - u * 12, roll: side * .018 }, () => {
      ctx.drawImage(layer(depth < .28 ? 'infield' : 'drawOutfield', s.park), 0, 0);
      if (FieldView.usesSD() && t > shot.catchAt + 160) {
        drawCutPlayer(ctx, s.fielder, 'thumb', glove[0] + side * 48, glove[1] + 116, 2.15,
          { facing: -side, time: t - shot.catchAt });
      } else {
        anchoredPlayer(ctx, s.fielder, 'jump_catch', mix(193, 505, smooth(p)) + 210 * settle,
          mix(2.75, 2.17, depth), -side, glove, joints => joints.tool.glove, 475);
      }
      if (t < shot.catchAt) tracedBall(ctx, step => ({
        x: mix(glove[0] - 305 * side, glove[0], step),
        y: s.kind === 'lineOut' ? mix(169, glove[1], step) : mix(7, glove[1], step ** 1.5),
        r: mix(5.5, 8.6, step)
      }), p, reduced ? 0 : .37);
    });
  }

  function misplay(ctx, f) {
    const { t, u, sequence: s, reduced } = f;
    const side = s.direction || 1;
    const hand = [480 + s.ball.spray * 2.8, 385];
    camera(ctx, { zoom: 1.14, x: -s.ball.spray * 2, y: -24, roll: -.04 * side }, () => {
      ctx.drawImage(layer(s.ball.distance >= 50 ? 'drawOutfield' : 'infield', s.park), 0, 0);
      if (s.thrown) {
        drawCutPlayer(ctx, s.fielder, 'throw', hand[0], 466, 2.5, { facing: side, time: u * 490, hideBall: u >= .42 });
      } else {
        anchoredPlayer(ctx, s.fielder, 'tag', mix(92, 455, smooth(u)), 2.65, -side, hand,
          joints => joints.tool.glove, 472);
      }
      const path = p => ({
        x: hand[0] + side * (s.thrown ? mix(40, 610, p) : mix(-365, 330, p)),
        y: s.thrown ? 233 + p * 97 - sin(p * PI) * 125 : 467 - Math.abs(sin(p * PI * 2)) * 86,
        r: mix(8.8, 6, p)
      });
      const p = s.thrown ? range(u, .42, 1) : u;
      if (!s.thrown || u >= .42) tracedBall(ctx, path, p, reduced ? 0 : .24);
      if (!reduced && !s.thrown) dust(ctx, hand[0], 448, t - 410);
    });
  }

  function pivot(ctx, f) {
    const { t, sequence: s, reduced } = f;
    ctx.drawImage(layer('base', s.park), 0, 0);
    bag(ctx, 478, 416);
    const arrival = range(t, 80, 390);
    drawCutPlayer(ctx, s.pivot, t < 230 ? 'ready' : 'throw', 506, 426, 2.1,
      { time: (t - 230) * 1.41, hideBall: t < 230 || t >= 405 });
    drawCutPlayer(ctx, s.teammate, 'slide_feet', mix(243, 429, arrival), 437, 1.95, { time: arrival * 590 });
    if (t < 230 || t >= 405) {
      const incoming = t < 230;
      tracedBall(ctx, p => ({
        x: incoming ? mix(56, 493, p) : mix(557, 989, p),
        y: incoming ? mix(230, 347, p) : mix(283, 238, p) - sin(p * PI) * 66,
        r: mix(5, 8, p)
      }), incoming ? t / 230 : range(t, 405, 770), reduced ? 0 : .32);
    }
  }

  function catcherMitt(ctx, f) {
    const { t, u, shot, sequence: s, reduced } = f;
    const close = smooth(range(t, shot.catchAt - 26, shot.catchAt + 110));
    const glove = [mix(532, 499, u), mix(307, 322, close)];
    camera(ctx, { zoom: mix(1.26, 1.46, u), x: -33, y: -16 }, () => {
      ctx.drawImage(layer('drawRear', s.park), 0, 0);
      if (FieldView.usesSD()) {
        drawCutPlayer(ctx, s.batter, 'bat_idle', 334, 438, 1.75, {
          time: t, facing: 1, emotion: t >= shot.catchAt ? 'sad' : ''
        });
        drawCutPlayer(ctx, s.catcher, 'catcher_mitt', glove[0], glove[1] + 102, 2.05, {
          role: 'catcher', facing: 1, time: close * 300, attach: glove, marker: 'glove'
        });
      } else {
        const palette = FieldView.usesAnimation() && window.PlayerArt?.prepare(s.catcher.colors[0]);
        palette?.sideReady?.();
        if (!window.PlayerArt?.drawSide(ctx, { palette, clip: 'catcher_mitt', x: glove[0], y: glove[1] + 102,
          height: 201, facing: 1, elapsed: close * 430, shadow: false })) {
          drawMitt(ctx, glove[0], glove[1], close, s.catcher.colors[0], true);
        }
      }
      if (t < shot.catchAt) tracedBall(ctx, p => ({
        x: mix(420, glove[0] - 19, p), y: mix(230, glove[1] - 8, p), r: mix(4, 15, p)
      }), range(t, 0, shot.catchAt), reduced ? 0 : .42);
    });
  }

  function fist(ctx, f) {
    const { t, u, sequence: s } = f;
    camera(ctx, { zoom: mix(1.12, 1.26, u), x: -14, y: -20, roll: -.02 }, () => {
      ctx.drawImage(layer('infield', s.park), 0, 0);
      ellipse(ctx, 538, 459, 85, 12, '#30233b59');
      drawCutPlayer(ctx, s.pitcher, 'fist_pump', 540, 454, 3.1, { time: 150 + t * 1.27 });
    });
  }

  function greet(ctx, f) {
    const { t, u, sequence: s } = f;
    ctx.drawImage(layer('base', s.park), 0, 0);
    plate(ctx, 528, 439);
    const clip = s.walkoff ? 'walkoff_jump' : 'high_five';
    const approach = smooth(range(u, 0, .53));
    if (FieldView.usesSD()) {
      const jumping = u >= .36;
      const time = jumping ? (u - .36) / .64 * 650 : t;
      const pose = jumping ? 'high_five' : 'run';
      const x = mix(414, 464, approach);
      const otherX = mix(651, 600, approach);
      drawCutPlayer(ctx, s.batter, pose, x, 433, 2.55, { facing: 1, time, emotion: 'star' });
      drawCutPlayer(ctx, s.teammate, pose, otherX, 438, 2.45, { facing: -1, time });
    } else {
      drawCutPlayer(ctx, s.batter, clip, mix(435, 478, approach), 433, 2.55, { facing: 1, time: 65 + t });
      drawCutPlayer(ctx, s.teammate, clip, mix(631, 579, approach), 438, 2.45, { facing: -1, time: 75 + t });
    }
  }

  function finish(ctx) {
    const edges = ctx.createRadialGradient(478, 270, 161, 480, 270, 556);
    edges.addColorStop(0, '#10132100');
    edges.addColorStop(.73, '#10132116');
    edges.addColorStop(1, '#0a122e9d');
    ctx.fillStyle = edges;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = gradient(ctx, 0, 0, 0, H, [[0, '#06101bb8'], [.16, '#06101b00'], [.79, '#06101b00'], [1, '#06101b9c']]);
    ctx.fillRect(0, 0, W, H);
  }

  const renderers = { impact, flight, grandstand, trot, chase, scoop, relay, tagBase, firstBase, catchFly, misplay, pivot, catcherMitt, fist, greet };
  window.CutShots = { renderers, finish, clamp, smooth, range };
})();
