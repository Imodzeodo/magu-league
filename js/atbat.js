(function () {
  'use strict';
  const { Effects, asset, cover, circle, palette } = GameFX;
  const { clamp } = Sim;
  const W = 960;
  const H = 540;
  const PLATE = { x: 480, y: 382, scale: 109, step: 0.353 };
  const MITT = { x: 480, y: 283, scale: 96, step: PLATE.step };
  const TV_ZONE = { x: 480, y: 274, scale: 96, step: PLATE.step };
  const AIM_LIMIT = .94;
  const uniformSprites = new Map();
  let rearStadium;
  let sideStadium;
  let sideTexture;
  let topStadium;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const FENCE_TIME = 1280;
  const CELEBRATION_MS = 1200;
  const REPLAY_RATE = .5;
  const FIELD_CUT_RAMP = 250 * REPLAY_RATE;
  const RACE_HOLD_MS = 300;
  const SWING_FEEDBACK_MS = 800;
  const COMMAND_FEEDBACK_MS = 550;
  const BATTING_OUTS = new Set(['groundOut', 'flyOut', 'doublePlay', 'sacrificeFly', 'sacrificeBunt', 'fieldersChoice', 'thrownOut']);
  const FIREWORK_TIMES = [FENCE_TIME, 1500, 1720];
  const LANDING_TIME = 1510;
  const crowdColors = ['#d28a79', '#e3d586', '#7db9d1', '#849eb6', '#b5b9c5'];
  const FIELD = { x: 247, y: 36, size: 466 };
  const BASES = [[480, 444], [574, 349], [480, 262], [386, 349], [480, 444]];
  const FIELDERS = [[355, 208], [480, 153], [603, 208], [428, 279], [531, 280], [392, 339], [568, 339], [480, 341]];
  const FIELD_POSITIONS = ['LF', 'CF', 'RF', 'SS', '2B', '3B', '1B', 'P'];
  const FAIR = new Set([...Object.keys(Rules.HITS), 'groundOut', 'flyOut', 'doublePlay', 'sacrificeFly', 'sacrificeBunt',
    'error', 'fieldersChoice', 'thrownOut']);
  const mix = (a, b, fraction) => a + (b - a) * fraction;

  const FIELD_INPUTS = ['fieldCatch', 'fieldThrow', 'fieldRun', 'pickoff'];
  const directionFor = code => ({
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
    ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1]
  })[code];

  function fieldScreen(point, stadium) {
    return FieldView.insideFence(480 + point.x * 4.82,
      444 - Math.min(38.8, point.y) * 4.69 - Math.max(0, point.y - 38.8) * 2.54, stadium);
  }

  function fieldWorld(x, y) {
    const depth = 444 - y;
    return { x: (x - 480) / 4.82, y: depth <= 182 ? depth / 4.69 : 38.8 + (depth - 182) / 2.54 };
  }

  function path(ctx, points, color, width) {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function ball(ctx, x, y, radius, alpha = 1, color = '#fff5da') {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = radius * 0.85;
    circle(ctx, x, y, radius, '#fffcf0');
    ctx.shadowBlur = 0;
    if (radius > 6) {
      ctx.strokeStyle = '#c6434c';
      ctx.lineWidth = radius * 0.12;
      ctx.beginPath();
      ctx.arc(x - radius, y, radius * 0.84, -0.9, 0.9);
      ctx.arc(x + radius, y, radius * 0.84, Math.PI - 0.9, Math.PI + 0.9, true);
      ctx.stroke();
    }
    ctx.restore();
  }

  function backdrop(ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 300);
    sky.addColorStop(0, '#0b233f');
    sky.addColorStop(1, '#267891');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#162b3b';
    ctx.fillRect(0, 140, W, 142);
    for (let row = 0; row < 7; row++) {
      const y = 150 + row * 15;
      for (let seat = 0; seat < 110; seat++) {
        const bright = (seat * 13 + row * 17) % 31;
        ctx.fillStyle = bright < 3 ? '#edbc83' : bright < 8 ? '#6598a0' : '#334e62';
        ctx.fillRect(seat * 9 + (row % 2) * 5, y + Math.sin(seat * 0.35) * 3, 4, 6);
      }
    }
    ctx.fillStyle = '#214b50';
    ctx.fillRect(0, 246, W, 32);
    ctx.fillStyle = '#dbad53';
    ctx.fillRect(0, 246, W, 3);
    ctx.fillStyle = '#2b774e';
    ctx.fillRect(0, 278, W, 262);
    for (let stripe = 0; stripe < 12; stripe++) {
      const x = stripe * 97 - 60;
      path(ctx, [[mix(x, 480, 0.47), 278], [mix(x + 50, 480, 0.47), 278], [x + 63, 540], [x - 29, 540]], '#347e54');
    }
    path(ctx, [[480, 280], [770, 318], [660, 540], [300, 540], [190, 318]], '#a76845');
    path(ctx, [[480, 294], [708, 328], [480, 422], [251, 328]], '#387c50');
    ctx.fillStyle = '#bf8154';
    ctx.beginPath();
    ctx.ellipse(480, 294, 49, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    path(ctx, [[50, 279], [480, 458], [910, 279]], '#eee2bc', 3);
    path(ctx, [[448, 447], [512, 447], [518, 459], [480, 475], [442, 459]], '#fff2d3');
    [104, 856].forEach(x => {
      const glow = ctx.createRadialGradient(x, 59, 4, x, 59, 105);
      glow.addColorStop(0, '#cbfff6bd');
      glow.addColorStop(1, '#abfff400');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 110, 0, 220, 166);
      ctx.fillStyle = '#defff4';
      ctx.fillRect(x - 22, 55, 44, 7);
    });
  }

  function athlete(ctx, x, y, size, color, pitcher, moving, left) {
    const spritePath = 'img/sprites/' + (pitcher
      ? (moving ? 'pitcher_throw' : 'pitcher_set')
      : (moving ? 'batter_swing' : 'batter_ready')) + '.png';
    const sprite = asset(spritePath);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(left ? -1 : 1, 1);
    ctx.scale(size / 100, size / 100);
    ctx.fillStyle = '#0a16227a';
    ctx.beginPath();
    ctx.ellipse(0, -2, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (sprite) {
      const width = 103 * sprite.naturalWidth / sprite.naturalHeight;
      const key = spritePath + color;
      if (!uniformSprites.has(key)) {
        const uniform = document.createElement('canvas');
        uniform.width = 180;
        uniform.height = 240;
        const paint = uniform.getContext('2d');
        paint.drawImage(sprite, 0, 0, 180, 240);
        paint.globalCompositeOperation = 'source-atop';
        paint.globalAlpha = 0.56;
        paint.fillStyle = color;
        paint.fillRect(0, 99, 180, 48);
        uniformSprites.set(key, uniform);
      }
      ctx.drawImage(uniformSprites.get(key), -width / 2, -105, width, 105);
    } else {
      ctx.lineCap = 'round';
      const feet = moving && pitcher ? [[-17, -3], [-3, -36], [12, -7]] : [[-15, -2], [-3, -37], [14, -3]];
      path(ctx, feet, '#d3dddf', 10);
      path(ctx, [[-15, -3], [-23, -1]], '#152637', 6);
      path(ctx, [[14, -3], [22, -1]], '#152637', 6);
      path(ctx, [[-15, -68], [11, -67], [14, -41], [-9, -37]], color);
      path(ctx, [[-12, -64], [-22, -50], [-10, -49]], '#e2ac85', 8);
      if (pitcher) {
        path(ctx, moving ? [[9, -64], [23, -67], [35, -58]] : [[9, -65], [15, -54], [3, -53]], '#e2ac85', 8);
        circle(ctx, -7, -50, 8, '#362c31');
      } else {
        path(ctx, moving ? [[10, -64], [23, -59], [40, -59]] : [[10, -62], [19, -47], [8, -45]], '#e2ac85', 8);
        path(ctx, moving ? [[18, -59], [72, -60]] : [[7, -45], [-12, -102]], '#f2c384', 5);
      }
      circle(ctx, 0, -78, 12, '#e2ac85');
      path(ctx, [[-13, -76], [-11, -87], [4, -91], [13, -80], [20, -77]], '#19283b');
    }
    ctx.restore();
  }

  function drawRearStadium(ctx) {
    if (!rearStadium) {
      rearStadium = document.createElement('canvas');
      rearStadium.width = W;
      rearStadium.height = H;
      const paint = rearStadium.getContext('2d');
      const sky = paint.createLinearGradient(0, 0, 0, 262);
      sky.addColorStop(0, '#0a1539');
      sky.addColorStop(1, '#337499');
      paint.fillStyle = sky;
      paint.fillRect(0, 0, W, H);
      for (let i = 0; i < 59; i++) circle(paint, (i * 137) % W, (i * 41) % 131, i % 6 ? 0.9 : 1.5, '#badbdf85');
      const back = [[0, 89], [200, 146], [480, 176], [760, 146], [960, 89], [960, 289], [0, 289]];
      path(paint, back, '#203450');
      paint.save();
      paint.clip();
      for (let row = 0; row < 9; row++) {
        for (let i = 0; i < 107; i++) {
          const x = i * 9 + (row % 2) * 3;
          const y = 121 + row * 16 + Math.sin(Math.PI * i / 106) * 50;
          const dark = (i * 7 + row * 17) % 13;
          circle(paint, x, y, 2.5, dark < 2 ? '#ffc384' : dark < 6 ? '#8fbdd0' : '#597289');
          paint.fillStyle = dark < 4 ? '#a15560' : '#3e607b';
          paint.fillRect(x - 2, y + 2, 5, 4);
        }
      }
      paint.restore();
      path(paint, [[0, 239], [480, 271], [960, 239], [960, 289], [480, 304], [0, 289]], '#172c50');
      path(paint, [[0, 239], [480, 271], [960, 239]], '#ceb665', 3);
      const grass = paint.createLinearGradient(0, 270, 0, H);
      grass.addColorStop(0, '#36914c');
      grass.addColorStop(1, '#134b42');
      paint.fillStyle = grass;
      paint.fillRect(0, 276, W, H);
      for (let i = 0; i < 12; i++) {
        const x = i * 110 - 125;
        path(paint, [[mix(480, x, .28), 290], [mix(480, x + 60, .28), 290], [x + 64, H], [x - 30, H]], '#2c96503d');
      }
      paint.fillStyle = '#b97b50';
      paint.beginPath();
      paint.ellipse(480, 320, 121, 37, 0, 0, Math.PI * 2);
      paint.fill();
      path(paint, [[481, 318], [10, 535]], '#fff0c9', 3);
      path(paint, [[481, 318], [950, 535]], '#fff0c9', 3);
      path(paint, [[462, 310], [498, 310], [499, 321], [480, 327], [461, 321]], '#fff7e0');
      paint.fillStyle = '#a1684b';
      paint.beginPath();
      paint.ellipse(430, 526, 212, 46, 0, 0, Math.PI * 2);
      paint.fill();
      path(paint, [[377, 487], [450, 487], [460, 493], [370, 493]], '#eee4cc');
      for (const x of [127, 833]) {
        const glow = paint.createRadialGradient(x, 52, 0, x, 52, 125);
        glow.addColorStop(0, '#caffff');
        glow.addColorStop(1, '#a2e9ff00');
        paint.fillStyle = glow;
        paint.fillRect(x - 125, 0, 250, 177);
        for (let light = 0; light < 7; light++) circle(paint, x + (light - 3) * 8, 53, 3.7, '#efffff');
      }
    }
    ctx.drawImage(rearStadium, 0, 0);
    const texture = asset('img/stadium/batter-view.png');
    if (texture) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, 170);
      ctx.clip();
      ctx.globalAlpha = 0.39;
      ctx.drawImage(texture, 0, 0, texture.naturalWidth, texture.naturalHeight * .32, 0, 0, W, 205);
      ctx.restore();
    }
  }

  function drawTopStadium(ctx) {
    if (!topStadium) {
      topStadium = document.createElement('canvas');
      topStadium.width = W;
      topStadium.height = H;
      const paint = topStadium.getContext('2d');
      const background = paint.createRadialGradient(480, 292, 150, 480, 280, 560);
      background.addColorStop(0, '#33546a');
      background.addColorStop(1, '#0d172c');
      paint.fillStyle = background;
      paint.fillRect(0, 0, W, H);
      paint.fillStyle = '#223650';
      paint.beginPath();
      paint.ellipse(480, 264, 364, 257, 0, 0, Math.PI * 2);
      paint.fill();
      for (let row = 0; row < 8; row++) {
        const rx = 256 + row * 13;
        const ry = 208 + row * 6;
        paint.beginPath();
        paint.ellipse(480, 259, rx, ry, 0, 0, Math.PI * 2);
        paint.strokeStyle = row % 3 === 2 ? '#728699' : '#15253c';
        paint.lineWidth = row % 3 === 2 ? 3 : 6;
        paint.stroke();
        for (let seat = 0; seat < 168; seat++) {
          if (seat % 14 < 2) continue;
          const angle = (seat + row % 2 * 0.4) * Math.PI / 84;
          const color = crowdColors[(seat * 17 + row * 7) % crowdColors.length];
          circle(paint, 480 + Math.cos(angle) * rx, 259 + Math.sin(angle) * ry, 1.7 + seat % 3 * 0.25, color);
        }
      }
      for (const [index, label] of ['마구 스포츠', '마구 리그', '마구 리그', '마구 스포츠'].entries()) {
        const angle = Math.PI * [1.04, 1.28, 1.72, 1.96][index];
        paint.save();
        paint.translate(480 + Math.cos(angle) * 251, 259 + Math.sin(angle) * 234);
        paint.rotate((angle - Math.PI * 1.5) * .86);
        paint.fillStyle = index % 2 ? '#714746' : '#254a6d';
        paint.fillRect(-41, -9, 82, 18);
        paint.strokeStyle = '#ead092';
        paint.strokeRect(-41, -9, 82, 18);
        paint.fillStyle = '#fff0d3';
        paint.font = '800 10px system-ui, sans-serif';
        paint.textAlign = 'center';
        paint.fillText(label, 0, 4);
        paint.restore();
      }
      for (const [x, y] of [[178, 110], [782, 110], [166, 419], [794, 419]]) {
        const glow = paint.createRadialGradient(x, y, 2, x, y, 71);
        glow.addColorStop(0, '#d4f6ffaa');
        glow.addColorStop(1, '#d4f6ff00');
        paint.fillStyle = glow;
        paint.fillRect(x - 71, y - 71, 142, 142);
        path(paint, [[x, y + 2], [x + (x < 480 ? -19 : 19), y + 40]], '#9fb3c7', 4);
        for (let lamp = -2; lamp <= 2; lamp++) circle(paint, x + lamp * 6, y, 3, '#f5fbff');
      }
    }
    ctx.drawImage(topStadium, -16, -16, W + 32, H + 32);
  }

  function sideSeat(ctx, row, seat, landing, wave) {
    const x = seat * 11 + row % 2 * 5;
    const y = 213 + row * 17 - x * .079;
    const color = crowdColors[(seat * 17 + row * 7) % crowdColors.length];
    const distance = Math.hypot((x - landing) / 132, (row - 5) / 3.5);
    const progress = reducedMotion?.matches ? 0 : clamp(wave * 1.5 - distance * .47, 0, 1);
    const rise = Math.sin(Math.PI * progress) * 24;
    if (rise > 1) {
      const arm = 5 + rise * .47;
      const sway = Math.sin(wave * 23 + seat) * 2;
      path(ctx, [[x - 6, y - rise - arm + sway], [x, y - rise + 1], [x + 6, y - rise - arm - sway]], color, 4);
      path(ctx, [[x, y - rise], [x, y - rise * .34 + 4]], color, 5.5);
      circle(ctx, x, y - rise - 5, 3.3, '#f3bc9e');
    } else {
      circle(ctx, x, y - 2, 2.15, color);
      path(ctx, [[x - 2, y + 4], [x, y + 1], [x + 3, y + 4]], color, 3);
    }
  }

  function reactsToLanding(row, seat) {
    return row >= 3 && row <= 7 && seat >= 34 && seat <= 63;
  }

  function drawSideStadium(ctx) {
    const texture = asset('img/stadium/batter-view.png');
    if (!sideStadium || sideTexture !== texture) {
      sideTexture = texture;
      sideStadium = document.createElement('canvas');
      sideStadium.width = W;
      sideStadium.height = H;
      const paint = sideStadium.getContext('2d');
      const sky = paint.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0b1433');
      sky.addColorStop(0.62, '#346483');
      sky.addColorStop(1, '#183d44');
      paint.fillStyle = sky;
      paint.fillRect(0, 0, W, H);
      if (texture) {
        paint.save();
        paint.filter = 'blur(5px)';
        paint.globalAlpha = .48;
        paint.drawImage(texture, 0, 0, texture.naturalWidth, texture.naturalHeight * .24, -12, -10, W + 24, 209);
        paint.restore();
      }
      path(paint, [[0, 215], [304, 159], [960, 124], [960, 353], [0, 407]], '#263c57');
      for (let row = 0; row < 8; row++) {
        const tier = x => 210 + row * 17 - x * .079;
        path(paint, [[0, tier(0) + 10], [W, tier(W) + 10]], '#567189', 3);
        for (let seat = 0; seat < 88; seat++) {
          if (!reactsToLanding(row, seat)) sideSeat(paint, row, seat, 0, 0);
        }
      }
      path(paint, [[0, 357], [W, 277], [W, 340], [0, 419]], '#112b4e');
      path(paint, [[0, 357], [W, 277]], '#eac06b', 4);
      path(paint, [[0, 419], [W, 340], [W, H], [0, H]], '#286457');
      path(paint, [[0, 484], [W, 365]], '#6b9d6580', 3);
      path(paint, [[0, 477], [W, 348]], '#a98258', 10);
      for (const x of [232, 678]) {
        const light = paint.createRadialGradient(x, 101, 1, x, 101, 96);
        light.addColorStop(0, '#e1fbff9f');
        light.addColorStop(1, '#ace8ff00');
        paint.fillStyle = light;
        paint.fillRect(x - 96, 5, 192, 192);
        path(paint, [[x, 100], [x - 44, 194]], '#93aebb88', 4);
        path(paint, [[x - 24, 98], [x + 24, 98]], '#f4faff', 6);
      }
    }
    ctx.drawImage(sideStadium, 0, 0);
  }

  class AtBat {
    constructor(canvas, handlers) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.handlers = handlers;
      this.fx = new Effects();
      this.cursor = { x: 0, y: 0 };
      this.held = new Set();
      this.exertion = new Map();
      this.phase = 'idle';
      this.homeRuns = 0;
      this.slowRemaining = 0;
      this.frame = this.frame.bind(this);
      this.bindPointer();
      requestAnimationFrame(this.frame);
    }

    startTurn(context) {
      const samePlate = this.context?.plateKey === context.plateKey && context.plateKey != null;
      this.liveCut?.cancel();
      this.liveCut = null;
      this.context = context;
      this.pitch = null;
      this.transition = null;
      this.swingFeedback = null;
      this.commandTarget = null;
      this.swingResult = null;
      this.fieldScene = null;
      this.fieldFinish = null;
      this.fieldCamera = null;
      this.autoField = null;
      this.liveBall = null;
      this.runningCut = null;
      this.pitchMotion = null;
      this.pitchBunt = false;
      this.pitchArtReady = null;
      if (window.PlayerArt && FieldView.usesAnimation()) {
        this.pitchArt = PlayerArt.prepare(context.pitchColors?.[0] || context.pitchColor);
        this.batArt = PlayerArt.prepare(context.batColors?.[0] || context.batColor);
        if (context.camera === 'broadcast') this.loadBroadcastArt();
        if (context.cutMode && context.cutMode !== 'off') {
          this.pitchArt.sideReady();
          this.batArt.sideReady();
        }
      }
      this.celebration = null;
      this.replayMoment = null;
      this.stealQueued = false;
      this.stealAttempt = null;
      this.stealAfterPitch = null;
      this.queuedSteals = [];
      this.liveSteals = [];
      this.pendingSteals = null;
      this.pickoffArmed = false;
      this.runnerLeads = samePlate ? this.runnerLeads : new Map();
      this.runnerBase = samePlate ? this.runnerBase : null;
      this.lead = samePlate ? this.lead || 0 : 0;
      this.fieldRandom = Sim.seededRandom(context.fieldSeed || 1);
      if (context.liveControls && !context.attack) {
        for (const from of this.occupiedBases()) {
          const id = context.game.bases[from - 1];
          const player = context.runners?.find(runner => runner.id === id);
          const speed = player ? Sim.runnerSpeed(context, player) : 55;
          this.runnerLeads.set(id, clamp(Math.floor(this.fieldRandom() * 3.4 + (speed - 55) * .025), 0, 3));
        }
      }
      if (!context.attack || !samePlate) this.activeSkill = context.retainedSkill || null;
      this.revealed = false;
      this.skill = Skills.equipped(context.attack ? context.batter : context.pitcher, context.catalog);
      if (!samePlate) {
        this.target = { x: 0, y: 0 };
        this.cursor = { x: 0, y: 0 };
      }
      this.pitches = Sim.repertoire(context.pitcher);
      if (!this.pitches.some(pitch => pitch.type === this.pitchType) || !samePlate) this.pitchType = this.pitches[0].type;
      this.setPhase(context.attack ? 'batReady' : 'choose');
    }

    startDrill(kind, close = false) {
      const result = { kind };
      const options = this.situation();
      let ball;
      let selected;
      for (let attempt = 0; attempt < 512; attempt++) {
        const candidate = Sim.battedBall(kind, options, this.fieldRandom);
        if (!Fielding.contested(candidate) || (kind === 'double' && candidate.type !== 'fly')) continue;
        // The close-play station uses deeper fungoes to make the throw a real race.
        ball = close ? {
          ...candidate, distance: candidate.distance * 1.42,
          landing: { x: candidate.landing.x * 1.42, y: candidate.landing.y * 1.42 }
        } : candidate;
        selected = Fielding.defender(ball, options);
        const speed = Fielding.fielderSpeed(selected.stats);
        const point = Fielding.move(selected.start, ball.landing, speed * (selected.catchTime - 27) / 1000);
        const caught = Fielding.catchBall(ball, selected, point, selected.catchTime, true);
        const outcome = Fielding.defend(result, ball, selected, caught, options, 1, 'perfect');
        if (!caught.caught || !['groundOut', 'flyOut'].includes(outcome.kind)) continue;
        if (!close || (outcome.closePlay && outcome.closePlay.margin >= .075 && outcome.closePlay.margin <= .235)) break;
      }
      ball ||= { ...Sim.battedBall(kind, options), contest: Object.hasOwn(Rules.HITS, kind) ? 'spectacular' : 'tough' };
      selected ||= Fielding.defender(ball, options);
      this.fieldScene = { result, ball, options, selected, position: { ...selected.start }, drill: true };
      this.setPhase('fieldCatch');
    }

    stop() {
      this.liveCut?.cancel();
      this.liveCut = null;
      if (this.phase === 'replay') GameAudio.replay?.(false);
      this.phase = 'idle';
      this.context = null;
      this.fieldScene = null;
      this.held.clear();
      this.exertion.clear();
      this.pointer = null;
      this.pitchMix = null;
      this.shotFeedback = null;
      this.swingMistake = null;
      this.homeRuns = 0;
      this.slowRemaining = 0;
      this.fx = new Effects();
    }

    setPhase(phase) {
      if (phase === 'replay' || this.phase === 'replay') GameAudio.replay?.(phase === 'replay');
      this.phase = phase;
      this.elapsed = 0;
      this.handlers.stealCue?.(false);
      this.handlers.status(this);
    }

    setPitchType(type) {
      if (this.phase === 'choose' && !this.paused && this.pitches.some(pitch => pitch.type === type)) {
        this.pitchType = type;
        this.setPhase('choose');
        return true;
      }
      return false;
    }

    activate() {
      if (!this.skill || !['batReady', 'choose'].includes(this.phase) || this.context.gauge < 100 || this.activeSkill) return false;
      if (this.paused) return false;
      this.activeSkill = this.skill;
      this.context.gauge = 0;
      this.handlers.spendGauge(this.context.attack);
      this.fx.activate(this.skill, this.context.attack ? this.context.batter : this.context.pitcher);
      GameAudio.play('skill');
      this.handlers.skill?.(this.skill, this.context.attack ? this.context.batter : this.context.pitcher);
      this.handlers.status(this);
      return true;
    }

    situation() {
      return {
        ...this.context,
        exertion: this.exertion.get(this.context.pitcher.id) || 0,
        batterFx: this.context.attack ? this.activeSkill?.fx : undefined,
        pitcherFx: this.context.attack ? this.context.opponentFx : this.activeSkill?.fx,
        predictability: this.pitch?.predictability || 0,
        difficulty: this.context.difficulty * (this.context.attack ? 1 : -1)
      };
    }

    pitchPreview(fullEffort = this.held.has('ShiftLeft') || this.held.has('ShiftRight')) {
      return Sim.pitchPreview({ ...this.situation(), type: this.pitchType, target: this.target, fullEffort });
    }

    skipCutin() {
      if (!this.fx.cutin) return false;
      this.fx.cutin = null;
      GameAudio.stopVoice();
      this.handlers.status(this);
      return true;
    }

    bunt() {
      if (!this.context?.attack || !['batReady', 'release', 'flight'].includes(this.phase) ||
          this.pitchBunt || this.paused || this.fx.cutin) return false;
      if (this.phase === 'batReady') this.launch({ bunt: true });
      else this.pitchBunt = true;
      return true;
    }

    action(fullEffort = false) {
      if (!this.context || this.paused || this.runningCut) return false;
      if (this.skipCutin()) return true;
      switch (this.phase) {
        case 'broadcastCut': return this.liveCut?.skip() ?? false;
        case 'fieldCatch': return this.attemptCatch();
        case 'fieldThrow': return this.releaseThrow();
        case 'pickoff': return this.returnRunner();
        case 'batReady':
          this.launch();
          return true;
        case 'choose':
          this.launch({ type: this.pitchType, target: { ...this.target }, fullEffort });
          return true;
        case 'replay':
        case 'celebration':
          this.handlers.advance();
          return true;
        case 'flight':
          if (!this.context.attack || this.pitchBunt) return false;
          this.swing();
          return true;
        default:
          return false;
      }
    }

    launch(options = {}, skipPickoff = false) {
      if (!skipPickoff && this.context.liveControls && this.context.attack) {
        const from = this.occupiedBases().reverse().find(base => this.baseLead(base) > 0 &&
          this.fieldRandom() < Fielding.pickoffRisk(this.baseLead(base)) *
            clamp(.75 + (this.stealingSpeed(base) - 50) * .013, .60, 1.35));
        if (from) {
          this.pickoff(from, () => this.launch(options, true));
          return;
        }
      }
      if (!this.context.liveControls && !skipPickoff && this.canRun() && this.lead > 0 && this.fieldRandom() < Fielding.pickoffRisk(this.lead)) {
        this.fieldScene = { from: Sim.stealTarget(this.context.game), returnTime: 610, target: this.lead };
        this.setPhase('pickoff');
        return;
      }
      this.pitch = Sim.makePitch({ ...this.situation(), ...options }, this.context.rng);
      if (this.pitch.fullEffort) {
        const id = this.context.pitcher.id;
        this.exertion.set(id, (this.exertion.get(id) || 0) + 3);
      }
      this.pickoffArmed = false;
      this.pitch.pitchout = Boolean(options.pitchout);
      this.pitchBunt = Boolean(options.bunt);
      this.pitchArtReady = this.artReady();
      this.shotFeedback = null;
      this.commandTarget = options.target;
      if (options.target) {
        const key = [this.pitch.type, Math.round(options.target.x / PLATE.step), Math.round(options.target.y / PLATE.step)].join(':');
        const count = this.pitchMix?.key === key ? this.pitchMix.count + 1 : 1;
        this.pitchMix = { key, count };
        this.pitch.predictability = Math.min(18, Math.max(0, count - 2) * 9);
      }
      this.flightDuration = this.pitch.duration * (this.activeSkill?.fx === 'hawkeye' ? 1.52 : 1);
      if (window.FieldView?.usesAnimation()) {
        const anim = window.Anim;
        const pitcher = this.context.pitcher;
        const delivery = anim.deliveryFor(pitcher);
        const release = anim.releaseMs(delivery);
        const facing = pitcher.throws === 'L' ? -1 : 1;
        const hand = anim.pose(delivery, release, { unit: 'ms', facing,
          build: anim.buildFor(pitcher), lowSpec: FieldView.lowSpec() }).joints.tool.ball;
        this.pitchMotion = { delivery, release, facing, hand, freezeAt: release - 45, freezeLeft: this.pitch.fx ? 200 : 0 };
      } else this.pitchMotion = null;
      if (this.context.liveControls) this.reserveLiveSteals();
      else if (this.stealQueued && this.canRun()) this.startSteal();
      this.stealQueued = false;
      this.setPhase('release');
    }

    simpleBatting() {
      return this.context?.battingControl !== 'aim';
    }

    swing() {
      const progress = this.elapsed / this.flightDuration;
      const zone = this.activeZone();
      const ground = this.project(progress);
      const actual = { x: (ground.x - zone.x) / zone.scale, y: (ground.y - zone.y) / zone.scale };
      const simple = this.simpleBatting();
      const chase = Math.max(0, Math.abs(this.pitch.x) - .55, Math.abs(this.pitch.y) - .55);
      const cursor = simple ? this.pitch.zone ? 0 : .27 + chase :
        Math.hypot(this.cursor.x - actual.x, this.cursor.y - actual.y);
      const radius = simple ? .32 : this.cursorRadius();
      const result = Sim.resolvePitch({
        ...this.situation(), pitch: this.pitch,
        swing: { timing: progress - 1, distance: cursor, radius }
      }, this.context.rng);
      const timingError = Math.abs(progress - 1);
      const label = result.just ? '정확!' : cursor > radius * .65 || (result.kind === 'swingMiss' && timingError <= .065) ?
        '빗맞음' : timingError <= .065 ? '타이밍 좋음' : progress < 1 ? '살짝 빠름' : '살짝 늦음';
      const timingMs = Math.round((this.elapsed - this.flightDuration) / (this.context.speed || 1));
      this.swingFeedback = { label, progress, timingMs, simple, aim: { ...this.cursor }, actual, radius };
      if (simple && FAIR.has(result.kind)) {
        const spray = clamp((progress - 1) / .20, -1, 1) * 36 * (this.context.batter.bats === 'L' ? -1 : 1);
        result.spray = spray;
        result.distanceScale = mix(.83, 1.13, clamp(1 - timingError / .20, 0, 1));
      }
      this.settle(result);
    }

    recordSwingFeedback(kind) {
      if (!this.swingFeedback) return;
      if (kind !== 'swingMiss' && kind !== 'strikeout' && !BATTING_OUTS.has(kind)) {
        this.swingMistake = null;
        return;
      }
      const { aim, actual, radius, timingMs, progress, simple } = this.swingFeedback;
      const dx = aim.x - actual.x;
      const dy = aim.y - actual.y;
      const aimError = Math.hypot(dx, dy);
      const direction = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? '왼쪽' : '오른쪽') : (dy < 0 ? '위' : '아래');
      const aimLabel = aimError < .065 ? '조준: 거의 일치' : '조준: 공보다 ' + direction;
      const timingLabel = timingMs ? (timingMs < 0 ? '빠름 ' : '늦음 ') + Math.abs(timingMs) + 'ms' : '타이밍 일치';
      const aimMistake = !simple && aimError > radius * .35 && aimError / radius > Math.abs(progress - 1) / .205;
      const mistake = aimMistake ? direction : timingMs <= -35 ? 'early' : timingMs >= 35 ? 'late' : null;
      const count = mistake ? (this.swingMistake?.kind === mistake ? this.swingMistake.count + 1 : 1) : 0;
      this.swingMistake = mistake ? { kind: mistake, count } : null;
      const tips = {
        early: this.pitch.type === 'FB' ? '스윙을 조금 늦춰 보세요' : '변화구는 조금 늦게',
        late: '스윙을 조금 앞당겨 보세요',
        위: '타격 원을 조금 내려 보세요', 아래: '타격 원을 조금 올려 보세요',
        왼쪽: '타격 원을 오른쪽으로 옮겨 보세요', 오른쪽: '타격 원을 왼쪽으로 옮겨 보세요'
      };
      this.shotFeedback = { aim: simple ? actual : aim, actual, radius, timingLabel, aimLabel, simple,
        tip: count >= 3 ? tips[mistake] : null, remaining: SWING_FEEDBACK_MS };
    }

    autoStep() {
      if (!this.context || this.paused || this.runningCut || this.liveCut) return false;
      if (this.phase === 'pickoff') {
        this.fieldScene = null;
        this.lead = 0;
        this.launch({}, true);
        return true;
      }
      if (this.fieldScene && (this.phase === 'impact' || FIELD_INPUTS.includes(this.phase))) {
        this.handlers.resolve(this.fieldScene.result, this.pitch, true);
        this.fieldScene = null;
        this.handlers.advance();
        return true;
      }
      if (!['batReady', 'choose', 'release', 'flight'].includes(this.phase)) return false;
      const options = this.situation();
      const pitch = this.pitch || Sim.makePitch(options, this.context.rng);
      const result = Sim.resolvePitch({ ...options, pitch }, this.context.rng);
      if (this.stealAttempt || this.liveSteals?.length) {
        this.pitch = pitch;
        this.settle(result);
        return true;
      }
      this.handlers.resolve(result, pitch, true);
      this.handlers.advance();
      return true;
    }

    settle(result, battedBall) {
      if (!battedBall && Number.isFinite(result.spray)) {
        battedBall = Sim.battedBall(result.kind, { ...this.situation(), spray: result.spray,
          distanceScale: result.distanceScale }, this.fieldRandom);
      }
      this.swingResult = result;
      if (this.stealAttempt && ['ball', 'strike', 'swingMiss'].includes(result.kind)) {
        const { from, runner, timing } = this.stealAttempt;
        this.stealAfterPitch = { from, runner, result: Fielding.steal(this.situation(), timing, this.lead, this.fieldRandom, from, this.pitchReleaseTime()) };
      }
      this.stealAttempt = null;
      if (this.liveSteals?.length && ['ball', 'strike', 'swingMiss'].includes(result.kind)) {
        this.pendingSteals = this.liveSteals.map(from => ({ from, lead: this.baseLead(from), id: this.context.game.bases[from - 1] }));
      }
      this.liveBall = this.prepareLiveBall(result, battedBall);
      this.liveSteals = [];
      this.fieldScene = this.liveBall ? null : this.prepareField(result, battedBall);
      if (!this.fieldScene && !this.liveBall) {
        this.transition = this.handlers.resolve(result, this.pitch, false);
        this.recordSwingFeedback(this.transition.play.kind);
        const kind = this.transition.play.kind;
        if (FAIR.has(kind) && (kind !== 'homeRun' || this.context.cutMode)) {
          const options = { ...this.situation(), game: this.transition.previous };
          const profile = !this.context.cutMode ? result.kind : result.infieldHit ? 'groundOut' : result.withoutError?.kind ||
            (['error', 'fieldersChoice', 'thrownOut'].includes(result.kind) ? 'groundOut' : result.kind);
          let ball = battedBall ?? Sim.battedBall(profile, options, this.fieldRandom);
          if (ball && kind === 'homeRun') {
            const distance = Sim.homeRunDistance(result, this.pitch);
            const angle = ball.spray * Math.PI / 180;
            ball = { ...ball, distance, landing: { x: Math.sin(angle) * distance, y: Math.cos(angle) * distance } };
          }
          if (ball) {
            const selected = Fielding.defender(ball, options);
            this.autoField = { options, ball, selected, position: selected.point };
          }
        }
      }
      if (this.commandTarget && !this.context.attack) this.shotFeedback = {
        aim: this.commandTarget, actual: { x: this.pitch.x, y: this.pitch.y }, radius: this.pitch.radius,
        remaining: COMMAND_FEEDBACK_MS
      };
      const hit = FAIR.has(result.kind) || result.kind === 'foul';
      const homeRun = result.kind === 'homeRun';
      if (homeRun && !this.context.cutMode) this.slowRemaining = ++this.homeRuns === 1 ? 800 : 0;
      this.impact = this.project(this.elapsed / this.flightDuration);
      if (hit) {
        this.fx.impact(this.impact.x, this.impact.y, {
          just: result.just, homeRun, key: this.activeSkill?.fx, quality: result.quality ?? (homeRun ? 1 : 0.47)
        });
        const ball = this.liveBall?.ball || this.fieldScene?.ball || this.autoField?.ball;
        GameAudio.play('contact', {
          exitSpeed: result.exitSpeed ?? ball?.exitSpeed,
          quality: result.quality ?? (result.just ? 1 : undefined),
          travelTime: ball?.hang,
          distance: homeRun ? Sim.homeRunDistance(result, this.pitch) : ball?.distance
        });
        if (!homeRun && result.just) GameAudio.play('crowd');
      } else {
        if (result.kind === 'swingMiss') GameAudio.play('swing');
        if (this.transition?.play.kind !== 'strikeout' || !['full', 'short'].includes(this.context.cutMode)) GameAudio.play('mitt');
      }
      this.setPhase('impact');
    }

    canRun() {
      if (this.context?.liveControls) return this.context.attack && this.occupiedBases().length > 0;
      if (!this.context?.attack || this.context.runMode !== 'manual') return false;
      const target = Sim.stealTarget(this.context.game);
      return Boolean(target && (!this.context.runnerId || this.context.game.bases[target - 1] === this.context.runnerId));
    }

    cycleLead() {
      if (this.context?.liveControls) return this.adjustLead(1);
      if (!this.canRun() || this.phase !== 'batReady' || this.paused) return false;
      this.lead = (this.lead + 1) % 4;
      this.handlers.status(this);
      return true;
    }

    occupiedBases() {
      return (this.context.game?.bases || []).flatMap((id, i) =>
        id != null && (!this.context.attack || !this.context.runnerId || this.context.runnerId === id) ? [i + 1] : []);
    }

    baseLead(from) {
      return this.runnerLeads?.get(this.context.game?.bases[from - 1]) || 0;
    }

    leadBase() {
      const occupied = this.occupiedBases();
      return occupied.includes(this.runnerBase) ? this.runnerBase : occupied.at(-1);
    }

    chooseRunner(from) {
      if (!this.context.attack || this.phase !== 'batReady' || !this.occupiedBases().includes(from)) return false;
      this.runnerBase = from;
      this.handlers.status(this);
      return true;
    }

    adjustLead(amount) {
      const from = this.leadBase();
      if (!from || !this.context.attack || this.phase !== 'batReady' || this.paused) return false;
      this.runnerLeads.set(this.context.game.bases[from - 1], clamp(this.baseLead(from) + amount, 0, 3));
      this.handlers.status(this);
      return true;
    }

    queueSteals(double = false) {
      if (!this.canRun() || this.phase !== 'batReady' || this.paused) return false;
      const selected = this.leadBase();
      const occupied = this.occupiedBases().reverse();
      const open = base => base === 3 || this.context.game.bases[base] == null;
      let next;
      if (double) {
        const pairs = occupied.filter(base => open(base) && occupied.includes(base - 1)).map(base => [base, base - 1]);
        next = pairs.find(pair => pair.includes(selected)) || pairs[0];
        next ||= occupied.filter(open).slice(0, 2);
        if (next.length !== 2) return false;
      } else {
        if (!open(selected)) return false;
        next = [selected];
      }
      this.queuedSteals = next.join() === this.queuedSteals.join() ? [] : next;
      this.handlers.status(this);
      return true;
    }

    stealingSpeed(from) {
      const id = this.context.game.bases[from - 1];
      const runner = this.context.runners?.find(player => player.id === id);
      return runner ? Sim.runnerSpeed(this.situation(), runner) : 55;
    }

    reserveLiveSteals() {
      if (this.context.attack) this.liveSteals = this.queuedSteals;
      else {
        const from = this.occupiedBases().reverse().find(base => base < 3 && this.context.game.bases[base] == null);
        const attempt = from && this.fieldRandom() < .015 + this.baseLead(from) * .045 +
          Math.max(0, this.stealingSpeed(from) - 60) * .002;
        this.liveSteals = attempt ? [from] : [];
      }
      this.queuedSteals = [];
    }

    pickoff(from, resume) {
      if (!this.occupiedBases().includes(from) || this.paused || this.liveCut || this.fx.cutin) return false;
      const id = this.context.game.bases[from - 1];
      const lead = this.baseLead(from);
      const speed = this.stealingSpeed(from);
      const chance = Fielding.pickoffRisk(lead) * 1.15 * clamp(1 + (60 - speed) / 110, .55, 1.4);
      const margin = (chance - this.fieldRandom()) * .45;
      const out = margin > 0;
      const attempt = { from, lead, margin, kind: out ? 'pickoff' : 'pickoffSafe' };
      this.runnerLeads.set(id, Math.max(0, lead - 1));
      if (out) this.queuedSteals = this.queuedSteals.filter(base => base !== from);
      const phase = this.phase;
      this.pickoffArmed = false;
      this.baseRace([attempt], attempt, true, out ? attempt : null, transition => {
        if (transition?.play.halfEnded || transition?.play.state.finished) this.handlers.advance();
        else if (resume) resume();
        else this.setPhase(phase);
      });
      return true;
    }

    pitchOut() {
      if (this.phase !== 'choose' || this.paused) return false;
      this.launch({ type: 'FB', target: { x: this.context.pitcher.throws === 'L' ? .87 : -.87, y: -.63 }, pitchout: true });
      return true;
    }

    baseRace(attempts, thrownAt, pickoff, result, onEnd) {
      const context = this.context;
      const timeline = PlaySim.baseRace({ options: this.situation(), attempts, thrownAt, pickoff });
      const reduced = Boolean(reducedMotion?.matches);
      let transition;
      this.pointer = null;
      this.held.clear();
      this.setPhase('broadcastCut');
      this.liveCut = PlayView.play(this.ctx, timeline, {
        ...context, spec: { resultTitle: '' }, result: result || thrownAt, reduced,
        playbackRate: () => context.liveSpeed ?? .75,
        batArt: FieldView.usesAnimation() ? this.batArt : null,
        pitchArt: FieldView.usesAnimation() ? this.pitchArt : null,
        onCall: () => {
          if (result) {
            transition = this.handlers.resolve(result, null, false);
            context.game = transition.play.state;
            this.handlers.present?.(transition);
          } else GameAudio.umpire?.('safe');
          return Rules.LABELS[thrownAt.kind] || '견제 귀루';
        },
        onEnd: () => {
          this.liveCut = null;
          onEnd(transition);
        }
      });
      this.liveCut.advance(0);
    }

    resolveLiveSteals(play, onComplete) {
      const pending = this.pendingSteals;
      this.pendingSteals = null;
      if (!pending?.length || play.halfEnded || play.state.finished) return false;
      const legal = pending.filter(({ from, id }) => play.state.bases[from - 1] === id &&
        (from === 3 || play.state.bases[from] == null || pending.some(next => next.from === from + 1 &&
          play.state.bases[from] === next.id)));
      if (!legal.length) return false;
      this.context.game = play.state;
      const quick = this.pitchReleaseTime() * .83;
      const candidates = legal.map(({ from, lead }) => ({ lead,
        chance: Fielding.stealChance(this.situation(), from, lead, this.pitch, quick), from }));
      const target = candidates.reduce((best, attempt) => attempt.chance < best.chance ? attempt : best);
      const thrownAt = { ...target, ...Fielding.liveSteal(this.situation(), target.from, target.lead, this.pitch, quick, this.fieldRandom) };
      const attempts = candidates.map(attempt => attempt === target ? thrownAt : { ...attempt, kind: 'steal' });
      this.baseRace(attempts, thrownAt, false, { ...thrownAt, stealResults: attempts, runner: this.context.game.bases[target.from - 1],
        manualRun: this.context.attack && thrownAt.kind === 'steal' }, onComplete);
      return true;
    }

    runOutcome(result) {
      if (result.manualRun) result.runner = this.context.game.bases[result.from - 1];
      const transition = this.handlers.resolve(result, null, false);
      this.context.game = transition.play.state;
      this.lead = 0;
      const ended = transition.play.halfEnded || transition.play.state.finished;
      if (['steal', 'caughtStealing'].includes(result.kind)) {
        const target = result.from + 1;
        const from = Fielding.BASES[0];
        const options = { ...this.situation(), game: transition.previous };
        const catcher = options.fielders?.find(player => player.pos === 'C');
        const scene = {
          options, position: from, ball: { landing: Fielding.BASES[target], type: 'steal' },
          selected: { pos: 'C', player: catcher },
          runnerAttempt: { from: result.from, at: result.from, target }
        };
        const sequence = this.fieldSequence(scene, result, target);
        sequence.safe = result.kind === 'steal';
        if (sequence.safe) [sequence.ballTime, sequence.runnerTime] = [sequence.runnerTime, sequence.ballTime];
        sequence.play = transition.play;
        this.runningCut = { sequence, transition, time: 0 };
        this.handlers.status(this);
        return false;
      }
      this.handlers.present?.(transition);
      if (ended) {
        this.handlers.advance();
        return false;
      }
      return true;
    }

    startSteal(timing = null) {
      const from = Sim.stealTarget(this.context.game);
      this.stealAttempt = { from, runner: this.context.game.bases[from - 1], timing, reserved: this.stealQueued, timed: false };
    }

    pitchReleaseTime() { return this.pitchMotion?.release ?? 300; }

    stealTimingOpen() {
      return this.phase === 'release' || this.phase === 'flight' && this.elapsed <= 60;
    }

    stealRunner() {
      if (this.context?.liveControls) return this.queueSteals();
      if (!this.canRun() || this.paused || this.runningCut) return false;
      if (this.phase === 'batReady') this.stealQueued = !this.stealQueued;
      else if (this.stealTimingOpen() && !this.stealAttempt?.timed) {
        const release = this.pitchReleaseTime();
        const time = this.elapsed + (this.phase === 'flight' ? release : 0);
        if (!this.stealAttempt) this.startSteal(time);
        if (!this.stealAttempt.reserved || Fielding.timing(time, release) === 'perfect') this.stealAttempt.timing = time;
        this.stealAttempt.timed = true;
      } else return false;
      this.handlers.status(this);
      return true;
    }

    returnRunner(pressed = true) {
      if (this.phase !== 'pickoff' || this.paused) return false;
      const scene = this.fieldScene;
      if (pressed) {
        if (scene.returnAt == null && this.elapsed <= scene.returnTime) {
          scene.returnAt = this.elapsed;
          this.handlers.status(this);
        }
        return true;
      }
      this.fieldScene = null;
      this.lead = 0;
      if (scene.returnAt == null) {
        this.stealQueued = false;
        if (!this.runOutcome({ kind: 'pickoff', from: scene.from })) return true;
      } else GameAudio.umpire?.('safe');
      this.launch({}, true);
      return true;
    }

    prepareLiveBall(result, battedBall) {
      if (!this.context.liveControls || this.context.derbyAudio || result.kind === 'homeRun' || !FAIR.has(result.kind)) return null;
      const options = { ...this.situation(), stealLeads: Object.fromEntries((this.liveSteals || [])
        .map(from => [from, .12 + this.baseLead(from) * .05])) };
      const ball = battedBall ?? Sim.battedBall(result.kind, options, this.fieldRandom);
      if (!ball) return null;
      const selected = Fielding.defender(ball, options);
      const play = Rules.applyPlay(options.game, { ...result, batter: options.batter.id });
      return { live: true, ball, play, result, options, selected,
        fence: this.context.park?.stadium && Stadium.fenceDistance(this.context.park.stadium, ball.spray),
        wallHeight: this.context.park?.stadium?.wallH };
    }

    startLiveBall() {
      const context = this.context;
      const timeline = PlaySim.build({ ...this.liveBall,
        options: { ...this.liveBall.options, playbackRate: () => context.liveSpeed } });
      const reduced = Boolean(reducedMotion?.matches);
      this.pointer = null;
      this.held.clear();
      this.setPhase('broadcastCut');
      this.liveCut = PlayView.play(this.ctx, timeline, {
        ...context, spec: { resultTitle: '' }, result: this.liveBall.result, reduced,
        playbackRate: () => context.liveSpeed ?? .75, raceBars: () => context.raceBars,
        scored: from => this.transition?.play.actions.some(action => action.from === from && action.to === 4),
        batArt: FieldView.usesAnimation() ? this.batArt : null,
        pitchArt: FieldView.usesAnimation() ? this.pitchArt : null,
        onCall: result => {
          this.transition = this.handlers.resolve(result, this.pitch, false);
          this.recordSwingFeedback(this.transition.play.kind);
          this.reveal();
          return Rules.LABELS[this.transition.play.kind];
        },
        onEnd: () => {
          this.liveCut = null;
          this.liveBall = null;
          this.handlers.advance();
        }
      });
      this.handlers.status(this);
      this.liveCut.advance(0);
    }

    prepareField(result, battedBall) {
      if (!this.fieldRandom || (!this.context.attack && (!this.context.fieldMode || this.context.fieldMode === 'auto')) ||
          (this.context.attack && (!this.context.runMode || this.context.runMode === 'auto'))) return null;
      const options = { ...this.situation(), difficulty: this.context.difficulty, infieldHit: result.infieldHit,
        directFielding: !this.context.attack && this.context.fieldMode === 'manual', mustCatch: !this.context.attack };
      const ball = this.context.cutMode && result.kind === 'homeRun' ? null : battedBall ?? Sim.battedBall(result.kind, options, this.fieldRandom);
      if (!ball) return null;
      if (this.context.attack) {
        const runners = Fielding.extraTargets(result, options).filter(runner =>
          !this.context.runnerId || runner.runner === this.context.runnerId);
        if (!runners.length) return null;
        const selected = Fielding.defender(ball, options);
        const preview = Rules.applyPlay(options.game, { ...result, batter: options.batter.id });
        return { result, ball, options, runners, selected, position: ball.landing, preview };
      }
      if (options.directFielding ? !Fielding.directBall(ball, result.kind) : !Fielding.contested(ball)) return null;
      const selected = Fielding.defender(ball, options);
      return { result, ball, options, selected, position: { ...selected.start }, thrown: false };
    }

    attemptCatch(dive = false) {
      if (this.phase !== 'fieldCatch' || this.paused) return false;
      const scene = this.fieldScene;
      // Early taps leave the timing window open for a second attempt.
      if (this.elapsed < scene.selected.catchTime - 260) return false;
      scene.dive = dive;
      if (dive) GameAudio.play('dirt');
      scene.catchResult = Fielding.catchBall(scene.ball, scene.selected, scene.position, this.elapsed, dive);
      if (!scene.catchResult.caught) {
        this.missCatch();
        return true;
      }
      if (scene.ball.contest === 'none' && scene.options.directFielding) {
        this.missCatch();
        return true;
      }
      scene.pointAtCatch = { ...scene.position };
      GameAudio.play('mitt', { dive, distance: scene.ball.distance,
        fence: this.context.park && Stadium.fenceDistance(this.context.park.stadium, scene.ball.spray) });
      const tagAtHome = scene.result.kind === 'sacrificeFly' && scene.options.game.outs < 2 && scene.options.game.bases[2] != null;
      if (this.context.fieldMode === 'catch' || (scene.ball.type !== 'grounder' && !tagAtHome)) {
        this.finishField(Fielding.defend(scene.result, scene.ball, scene.selected, scene.catchResult, scene.options));
        return true;
      }
      this.setPhase('fieldThrow');
      return true;
    }

    missCatch() {
      const scene = this.fieldScene;
      const result = Fielding.defend(scene.result, scene.ball, scene.selected, scene.catchResult, scene.options);
      if (scene.options.directFielding && Fielding.outfield(scene.ball) && Object.hasOwn(Rules.HITS, result.kind)) {
        const relayRunner = Fielding.relayRunner(result, scene.ball, scene.options, this.fieldRandom);
        if (relayRunner) {
          Object.assign(scene, { result, relay: true, relayFrom: scene.position, relayRunner,
            preview: Rules.applyPlay(scene.options.game, { ...result, batter: scene.options.batter.id }) });
          this.setPhase('fieldThrow');
          return;
        }
      }
      this.finishField(result);
    }

    canThrowTo(base) {
      const scene = this.fieldScene;
      if (!scene || base < 1 || base > 4) return false;
      if (scene.relay) return base > 1;
      return scene.ball.type === 'grounder' ? Fielding.throwRunner(scene.options.game, base) != null : base === 4;
    }

    throwPreview(base) {
      const scene = this.fieldScene;
      if (!this.canThrowTo(base)) return null;
      if (scene.relay) {
        const runner = scene.relayRunner;
        return runner.target === base ? { from: runner.from, ...Fielding.advanceRace(scene.ball, runner, scene.options) } : null;
      }
      const from = scene.ball.type === 'grounder' ? Fielding.throwRunner(scene.options.game, base) : 3;
      const preview = Fielding.defend(scene.result, scene.ball, scene.selected, scene.catchResult, scene.options, base);
      return preview.closePlay ? { from, ...preview.closePlay } : null;
    }

    chooseThrow(base) {
      if (this.phase !== 'fieldThrow' || this.paused) return false;
      if (!this.canThrowTo(base)) return false;
      if (this.fieldScene.targetBase === base) return this.releaseThrow();
      this.fieldScene.targetBase = base;
      this.fieldScene.throwStart = this.elapsed;
      this.handlers.status(this);
      return true;
    }

    throwMeter() {
      return clamp((this.elapsed - (this.fieldScene?.throwStart ?? this.elapsed)) / 720, 0, 1);
    }

    releaseThrow(automatic = false) {
      if (this.phase !== 'fieldThrow' || this.paused) return false;
      const scene = this.fieldScene;
      const meter = this.throwMeter();
      const grade = automatic ? Fielding.automaticThrowGrade(scene.ball, scene.selected, meter) : Fielding.throwGrade(meter);
      if (scene.relay) {
        if (!scene.targetBase && !automatic) return this.chooseThrow(scene.relayRunner?.target || 2);
        const contender = scene.relayRunner;
        scene.targetBase ||= contender.target;
        const onTarget = contender.target === scene.targetBase;
        if (onTarget) scene.runnerAttempt = contender;
        const result = Fielding.relayPlay(scene.result, scene.ball, contender, scene.options, this.fieldRandom,
          onTarget ? grade : undefined);
        scene.position = scene.ball.landing;
        scene.thrown = true;
        this.finishField(result);
        return true;
      }
      if (!automatic && !scene.targetBase) return this.chooseThrow(Fielding.wantedBase(scene.options.game, scene.ball));
      scene.targetBase ||= Fielding.wantedBase(scene.options.game, scene.ball);
      scene.thrown = true;
      const result = Fielding.defend(scene.result, scene.ball, scene.selected, scene.catchResult, scene.options, scene.targetBase, grade);
      const from = scene.ball.type === 'grounder' ? Fielding.throwRunner(scene.options.game, scene.targetBase) : 3;
      const tagSafe = result.closePlay && result.kind === 'fieldersChoice' && result.from === null;
      if (from != null && (from === scene.targetBase || tagSafe || (result.force === false && result.kind === 'thrownOut'))) {
        scene.runnerAttempt = { from, at: from === scene.targetBase ? from + .18 : from, target: scene.targetBase };
      }
      this.finishField(result);
      return true;
    }

    finishField(result) {
      const scene = this.fieldScene;
      this.fieldScene = null;
      if (scene.drill && scene.catchResult?.caught) result = { ...result, drillOut: true };
      const target = scene.runnerAttempt?.target || (scene.thrown ? scene.targetBase : null);
      this.fieldFinish = this.fieldSequence(scene, result, target);
      const replayKind = this.fieldFinish.cut?.kind;
      this.transition = this.handlers.resolve(replayKind && !scene.drill ? { ...result, replayKind } : result, this.pitch, false);
      this.recordSwingFeedback(this.transition.play.kind);
      if (this.context.cutMode) this.startBroadcast();
      else this.setPhase('field');
    }

    broadcastSpec() {
      const { play, previous, result } = this.transition;
      const context = this.context;
      const finish = this.fieldFinish;
      const scene = finish?.scene || this.autoField;
      const baseAction = play.actions.find(action => action.runner === context.batter.id);
      const retired = play.actions.find(action => action.to == null);
      const scoringRunner = play.actions.find(action => action.to === 4);
      const doublePlay = play.kind === 'doublePlay';
      const target = doublePlay ? 1 : finish?.target ?? (play.kind === 'sacrificeFly' ? 4 :
        retired ? Math.min(4, retired.from + 1) : baseAction?.to || 1);
      const runnerId = doublePlay ? context.batter.id : finish?.scene.runnerAttempt?.runner ??
        (finish?.scene.runnerAttempt && previous.bases[finish.scene.runnerAttempt.from - 1]) ??
        (play.kind === 'sacrificeFly' ? scoringRunner?.runner : retired?.runner ?? baseAction?.runner);
      const walkoff = play.runs > 0 && play.state.finished && previous.half === 'bottom';
      const position = ['C', '1B', '2B', '3B', 'C'][target];
      const fielders = context.fielders || [];
      const actor = (player, field, position) => ({
        player, position,
        colors: field ? context.pitchColors : context.batColors,
        away: field ? context.pitchAway : context.batAway,
        number: FieldView.jerseyNumber(player, position),
        facing: position === 'P' ? (player?.throws === 'L' ? -1 : 1) : (player?.bats === 'L' ? -1 : 1)
      });
      const runner = context.runners?.find(player => player.id === runnerId) || context.batter;
      const teammateId = doublePlay ? previous.bases[0] : scoringRunner?.runner;
      const teammate = context.runners?.find(player => player.id === teammateId && player.id !== context.batter.id) ||
        context.runners?.find(player => player.id !== context.batter.id) || context.batter;
      const selected = scene?.selected;
      const receiver = fielders.find(player => player.pos === position);
      return CutReel.fromResult({
        kind: play.kind, infieldHit: result.infieldHit, just: result.just, walkoff, thrown: finish?.scene.thrown,
        caught: finish?.scene.catchResult?.caught,
        ball: { ...scene?.ball, exitSpeed: result.exitSpeed ?? scene?.ball.exitSpeed },
        batter: actor(context.batter, false, 'bat'), runner: actor(runner, false, 'bat'),
        teammate: actor(teammate, false, 'bat'), pitcher: actor(context.pitcher, true, 'P'),
        catcher: actor(fielders.find(player => player.pos === 'C'), true, 'C'),
        fielder: actor(selected?.player, true, selected?.pos),
        receiver: actor(receiver, true, position),
        pivot: actor(fielders.find(player => player.pos === (selected?.pos === '2B' ? 'SS' : '2B')), true, '2B'),
        arrival: {
          base: target, safe: result.closePlay ? !result.closePlay.out : undefined,
          marginMs: result.closePlay?.margin * 1000,
          uncontested: !result.closePlay && (play.kind === 'sacrificeFly' ||
            (play.kind === 'single' && !result.infieldHit && target === 1))
        },
        park: context.park,
        score: { before: [...previous.scores], after: [...play.state.scores], names: context.teamNames ?? ['', ''],
          inning: previous.inning + '회' + (previous.half === 'top' ? '초' : '말') }
      });
    }

    startBroadcast() {
      const spec = this.broadcastSpec();
      const { play, result } = this.transition;
      const context = this.context;
      const finish = this.fieldFinish;
      const field = finish?.scene || this.autoField;
      const kind = this.fieldFinish?.cut?.kind || (spec?.walkoff ? 'walkoff' : result.greatPlay ? 'greatPlay' : play.kind);
      if (spec && !finish?.scene.drill && !context.derbyAudio) this.handlers.replay?.({ kind, cutSpec: spec });
      const onEnd = () => {
        this.liveCut = null;
        if (play.kind === 'strikeout') this.afterPitch(() => this.handlers.advance());
        else this.handlers.advance();
      };
      if (!spec || this.context.cutMode === 'off') {
        this.reveal();
        onEnd();
        return;
      }
      const reduced = Boolean(reducedMotion?.matches);
      const short = context.cutMode === 'short' || reduced;
      this.held.clear();
      this.pointer = null;
      this.setPhase('broadcastCut');
      const homeRun = play.kind === 'homeRun';
      const onCall = () => this.reveal();
      const cut = () => {
        const emphasis = homeRun ? { ...spec, shots: spec.shots.filter(shot => shot.name === 'greet').map(
          shot => ({ ...shot, callAt: 0, playMs: context.derbyAudio ? 560 : short ? 425 : 850 })) } : spec;
        this.liveCut = CutReel.play(this.ctx, emphasis, {
          onEnd, onCall, short: !homeRun && short, reduced: !homeRun && reduced, externalClock: true
        });
        this.liveCut.advance(0);
      };
      if (!field?.ball || context.derbyAudio || play.kind === 'strikeout') {
        cut();
        return;
      }
      const timeline = PlaySim.build({ ball: field.ball, play, result, options: field.options, selected: field.selected,
        target: finish?.target, attempt: field.runnerAttempt, thrown: field.thrown,
        pickupPoint: field.catchResult?.caught ? field.pointAtCatch : undefined,
        fence: context.park?.stadium && Stadium.fenceDistance(context.park.stadium, field.ball.spray),
        wallHeight: context.park?.stadium?.wallH });
      this.liveCut = PlayView.play(this.ctx, timeline, {
        ...context, spec, result, reduced: short, rate: short ? 2 : 1, onCall,
        playbackRate: context.liveControls ? () => context.liveSpeed ?? .75 : undefined,
        batArt: FieldView.usesAnimation() ? this.batArt : null,
        pitchArt: FieldView.usesAnimation() ? this.pitchArt : null,
        start: finish ? timeline.pickupAt : 0,
        onEnd: skipped => homeRun && !skipped ? cut() : onEnd()
      });
      this.liveCut.advance(0);
    }

    afterPitch(onComplete) {
      const { play } = this.transition;
      if (this.context.liveControls && this.resolveLiveSteals(play, () => this.handlers.advance())) return;
      const attempt = this.stealAfterPitch;
      this.stealAfterPitch = null;
      if (attempt && !play.halfEnded && !play.state.finished &&
          play.state.bases[attempt.from - 1] === attempt.runner && play.state.bases[attempt.from] == null) {
        this.context.game = play.state;
        if (this.phase === 'broadcastCut') this.setPhase('impact');
        this.runOutcome(attempt.result);
      } else onComplete();
    }

    fieldSequence(scene, result, target) {
      const close = Boolean(target && result.closePlay && Math.abs(result.closePlay.margin) <= .25);
      const release = target ? (result.greatPlay ? 260 : 135) : 0;
      const flight = close ? 385 : 330;
      const separation = result.closePlay ? clamp(Math.abs(result.closePlay.margin) * 260, 18, 140) : 95;
      const safe = result.closePlay ? !result.closePlay.out : ['single', 'double', 'error'].includes(result.kind);
      const ballTime = release + flight + (safe ? separation : 0);
      const runnerTime = release + flight + (safe ? 0 : separation);
      const callTime = target ? Math.max(ballTime, runnerTime) + 32 : result.greatPlay ? 180 : 130;
      const end = callTime + (close || result.greatPlay ? 420 : 245);
      const homePlay = target === 4 && result.closePlay;
      const closeTag = close && (scene.runnerAttempt || result.force === false);
      const diveCatch = scene.dive && scene.catchResult?.caught && scene.ball.type !== 'grounder';
      const kind = homePlay ? 'homePlate' : closeTag ? (safe ? 'closeSafe' : 'closeOut') : diveCatch ? 'diveCatch' : null;
      const start = target ? Math.min(ballTime, runnerTime) - FIELD_CUT_RAMP : 0;
      const cut = kind && { kind, start, until: Math.max(start + FIELD_CUT_RAMP, callTime + 35) };
      if (homePlay || closeTag) cut.race = true;
      return { scene, result, target, close, safe, release, ballTime, runnerTime, callTime, end, cut, started: false, called: false };
    }

    holdRaceCall(sequence, time, advance, dt) {
      if (!sequence?.cut?.race || reducedMotion?.matches || time + advance < sequence.callTime || !advance) return advance;
      const before = Math.max(0, sequence.callTime - time);
      const remaining = sequence.holdLeft ?? RACE_HOLD_MS;
      const held = Math.min(remaining, dt * (1 - before / advance));
      sequence.holdLeft = remaining - held;
      return advance - advance * held / dt;
    }

    fieldReplayTime(sequence, elapsed) {
      const time = Math.max(0, sequence.cut.start - 260) + elapsed;
      const hold = sequence.cut.race && !reducedMotion?.matches ? RACE_HOLD_MS * REPLAY_RATE : 0;
      return Math.min(sequence.end, time - clamp(time - sequence.callTime, 0, hold));
    }

    updateFieldSequence(sequence, time) {
      if (sequence.target && !sequence.started && time >= sequence.release) {
        sequence.started = true;
        GameAudio.play('throw');
      }
      if (sequence.cut && !sequence.cutSound && time >= sequence.cut.start) {
        sequence.cutSound = true;
        GameAudio.fieldCut?.();
      }
      if (!sequence.cut && sequence.close && !sequence.beat && time >= sequence.release + 180) {
        sequence.beat = true;
        GameAudio.play('closeBeat');
      }
      if (!sequence.called && time >= sequence.callTime) {
        sequence.called = true;
        const { result, target, close, safe } = sequence;
        if (result.greatPlay) {
          if (!sequence.cut) GameAudio.play('fieldCheer');
          if (sequence.scene.drill) GameAudio.say('great_play', 3);
        }
        if (target && !safe) GameAudio.play('mitt');
        if (close) {
          GameAudio.umpire?.(safe ? 'safe' : 'out');
          if (!sequence.cut) GameAudio.play(safe === this.context.attack ? 'fieldCheer' : 'groan');
        }
        if (this.phase === 'field') this.reveal();
      }
    }

    sendRunner(index) {
      if (this.phase !== 'fieldRun' || this.paused) return false;
      const scene = this.fieldScene;
      const contender = scene.runners[index];
      if (!contender) return false;
      scene.runnerAttempt = contender;
      const result = Fielding.advanceRunner(scene.result, scene.ball, contender, scene.options, this.fieldRandom);
      if (result.manualRun) result.runner = contender.runner;
      this.finishField(result);
      return true;
    }

    updateField(dt) {
      const scene = this.fieldScene;
      if (this.phase === 'fieldCatch') {
        const assisted = this.context.fieldMode !== 'manual';
        let target = assisted ? scene.ball.landing : scene.dragTarget;
        if (!assisted && !target) {
          let x = 0;
          let y = 0;
          for (const code of this.held) {
            const direction = directionFor(code);
            if (direction) { x += direction[0]; y += direction[1]; }
          }
          if (x || y) {
            target = { x: scene.position.x + x, y: scene.position.y + y };
          }
        }
        if (target) scene.position = Fielding.move(scene.position, target, Fielding.fielderSpeed(scene.selected.stats) * dt / 1000);
        if (this.elapsed > scene.selected.catchTime + Fielding.catchWindow(scene.ball, scene.selected.direct) + 25) {
          scene.catchResult = { caught: false, gap: Math.hypot(scene.ball.landing.x - scene.position.x, scene.ball.landing.y - scene.position.y) };
          this.missCatch();
        }
      } else if (this.phase === 'fieldThrow') {
        scene.throwElapsed = (scene.throwElapsed || 0) + dt / (this.context.speed || 1);
        if (scene.relay) scene.position = Fielding.lerp(scene.relayFrom, scene.ball.landing, clamp(this.elapsed / 260, 0, 1));
        this.handlers.fieldMeter?.(this.throwMeter());
        if (scene.throwElapsed >= 3000 || (!scene.targetBase && this.elapsed >= 950) ||
            (scene.targetBase && this.elapsed - scene.throwStart >= 850)) this.releaseThrow(true);
      } else if (this.phase === 'fieldRun' && this.elapsed >= 1200) this.finishField(scene.result);
      else if (this.phase === 'pickoff' && this.elapsed >= scene.returnTime + 175) this.returnRunner(false);
    }

    cursorRadius() {
      const contact = Sim.matchup(this.situation()).bat.contact;
      const size = this.activeSkill?.fx === 'giant' ? 2 : this.activeSkill?.fx === 'sniper' ? 0.64 : 1;
      return (0.285 + (contact - 55) * 0.0015 + this.context.difficulty * 0.032) * size *
        (this.context.cursorAssist ? 1.3 : 1);
    }

    playCamera() {
      return this.context?.camera === 'broadcast' ? 'broadcast' : 'catcher';
    }

    viewCamera() {
      const base = this.playCamera();
      if (this.phase === 'replay' && !this.replayMoment) {
        return base === 'broadcast' ? 'catcher' : 'broadcast';
      }
      return base;
    }

    activeZone() {
      if (this.viewCamera() === 'broadcast') return TV_ZONE;
      return this.context?.attack || FieldView.usesSD?.() || this.illustratedPlate() ? PLATE : MITT;
    }

    replayAngle(kind = this.replayMoment || 'homeRun', camera = this.playCamera()) {
      if (kind === 'homeRun') return camera === 'broadcast' ? 'catcher-outfield' : 'broadcast-outfield';
      if (kind === 'greatPlay') return camera === 'broadcast' ? 'outfield-low' : 'broadcast-wide';
      if (kind === 'walkoff') return camera === 'broadcast' ? 'home-low' : 'broadcast-wide';
      return camera === 'broadcast' ? 'infield-low' : 'broadcast-wide';
    }

    project(progress) {
      const t = clamp(progress, 0, 1);
      const point = Sim.pitchPoint(this.pitch, t);
      const hand = this.pitchMotion?.hand;
      const layout = hand && this.pitcherLayout();
      const zone = this.activeZone();
      const broadcast = this.viewCamera() === 'broadcast';
      const art = this.illustratedPlate() && this.pitchArtOptions();
      const sd = FieldView.usesSD?.() && this.sdPitcher();
      const release = sd && SD.draw(null, sd.x, sd.y, { ...sd, move: 'pitch', t: 5/7, geometryOnly: true }).hand;
      const origin = release ? { x: release[0], y: release[1] } : art && PlayerArt.releasePoint(art.palette, art.clip, art);
      if (origin) {
        const depth = sd && broadcast ? 1 - (1 - t) ** 1.85 : t ** 1.44;
        return {
          x: mix(origin.x, zone.x + point.x * zone.scale, depth),
          y: mix(origin.y, zone.y + point.y * zone.scale, depth),
          radius: sd && broadcast ? mix(13, 5.2, depth) : 3 + t ** 2.55 * 14, alpha: point.alpha
        };
      }
      if (broadcast || !this.context.attack) {
        const depth = 1 - (1 - t) ** (broadcast ? 1.85 : 2);
        const originX = layout ? layout.x + hand.x * layout.scale : (this.pitch.release > 0 ? 506 : 457);
        const originY = layout ? layout.y + hand.y * layout.scale : (broadcast ? 356 : 341);
        return { x: mix(originX, zone.x + point.x * zone.scale, depth),
          y: mix(originY, zone.y + point.y * zone.scale, depth),
          radius: mix(broadcast ? 13 : 14, broadcast ? 5.2 : 4, depth), alpha: point.alpha };
      }
      const depth = t ** 1.44;
      return {
        x: (layout ? mix(layout.x + hand.x * layout.scale, zone.x, depth) : zone.x) +
          point.x * zone.scale * (layout ? depth : 0.34 + depth * 0.66),
        y: mix(layout ? layout.y + hand.y * layout.scale : 246, zone.y, depth) +
          point.y * zone.scale * (layout ? depth : 0.34 + depth * 0.66),
        radius: 3 + t ** 2.55 * 14,
        alpha: point.alpha
      };
    }

    bindPointer() {
      let lastTap;
      this.canvas.addEventListener('touchend', event => {
        const touch = event.changedTouches[0];
        if (!touch || event.touches.length) return;
        if (lastTap && event.timeStamp - lastTap.time < 320 &&
            Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) < 32 && event.cancelable) {
          event.preventDefault();
        }
        lastTap = { time: event.timeStamp, x: touch.clientX, y: touch.clientY };
      }, { passive: false });
      const normalized = event => {
        const rect = this.canvas.getBoundingClientRect();
        return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
      };
      const positionCursor = ({ x, y }) => {
        const zone = this.activeZone();
        this.cursor.x = clamp((x - zone.x) / zone.scale, -1.38, 1.38);
        this.cursor.y = clamp((y - zone.y) / zone.scale, -1.38, 1.38);
      };
      const positionTarget = ({ x, y }) => {
        const zone = this.activeZone();
        this.target = { x: clamp((x - zone.x) / zone.scale, -AIM_LIMIT, AIM_LIMIT),
          y: clamp((y - zone.y) / zone.scale, -AIM_LIMIT, AIM_LIMIT) };
      };
      this.canvas.addEventListener('pointerdown', event => {
        if (!this.context || this.paused || event.button !== 0 || this.pointer) return;
        if (this.liveCut?.timeline?.live) {
          const timeline = this.liveCut.timeline;
          if (!this.context.attack && this.context.fieldMode === 'manual' && timeline.live.time < timeline.pickupAt) {
            this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, live: true };
            this.canvas.setPointerCapture(event.pointerId);
          } else {
            this.liveCut.click(normalized(event));
            this.handlers.status(this);
          }
          return;
        }
        if (this.liveCut?.skip() || this.skipCutin()) return;
        if (this.context.attack && this.simpleBatting() && this.phase === 'flight') {
          this.action();
          return;
        }
        const point = normalized(event);
        this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false,
          time: performance.now(), phase: this.phase };
        this.canvas.setPointerCapture(event.pointerId);
        if (this.context.attack && !this.simpleBatting()) positionCursor(point);
        if (this.phase === 'choose') positionTarget(point);
      });
      this.canvas.addEventListener('pointermove', event => {
        if (this.pointer?.live && this.pointer.id === event.pointerId && !this.paused) {
          if (Math.hypot(event.clientX - this.pointer.x, event.clientY - this.pointer.y) >= 5) {
            this.pointer.goal = this.liveCut?.fieldTarget(normalized(event));
          }
          return;
        }
        if (this.phase === 'fieldCatch' && !this.paused && this.pointer?.id === event.pointerId && this.context.fieldMode === 'manual') {
          if (!this.pointer.dragged && Math.hypot(event.clientX - this.pointer.x, event.clientY - this.pointer.y) < 7) return;
          const point = normalized(event);
          const { x, y, zoom } = this.fieldCamera || { x: 0, y: 0, zoom: 1 };
          const screen = [(point.x - x) / zoom, (point.y - y) / zoom];
          const landing = this.fieldScene.ball.landing;
          const ring = fieldScreen(landing, this.context.park?.stadium);
          this.fieldScene.dragTarget = Math.hypot(screen[0] - ring[0], screen[1] - ring[1]) < 11 ? landing : fieldWorld(...screen);
          this.pointer.dragged = true;
          return;
        }
        if (this.phase === 'choose' && !this.paused &&
            (event.pointerType === 'mouse' || this.pointer?.id === event.pointerId)) {
          positionTarget(normalized(event));
          return;
        }
        if (this.paused || !this.context?.attack || this.liveCut || this.simpleBatting()) return;
        if (this.phase === 'batReady' && !this.context.autoDelivery && !this.pointer) return;
        if (event.pointerType !== 'mouse' && this.pointer?.id !== event.pointerId) return;
        const point = normalized(event);
        if (this.pointer && Math.hypot(event.clientX - this.pointer.x, event.clientY - this.pointer.y) > 28) {
          this.pointer.dragged = true;
        }
        const zone = this.activeZone();
        if (event.pointerType === 'mouse' && !this.pointer &&
            (Math.abs(point.x - zone.x) > zone.scale * 1.45 || Math.abs(point.y - zone.y) > zone.scale * 1.45)) return;
        positionCursor(point);
      });
      this.canvas.addEventListener('pointerup', event => {
        if (this.pointer?.id !== event.pointerId) return;
        const { dragged, phase, time, live, goal } = this.pointer;
        this.pointer = null;
        if (live) {
          if (!goal) this.liveCut?.click(normalized(event));
          return;
        }
        if (this.fieldScene) this.fieldScene.dragTarget = null;
        if (phase === 'fieldCatch' && this.phase === phase && !this.paused) {
          if (!dragged) this.attemptCatch(performance.now() - time >= 165);
          return;
        }
        if (!this.context || this.paused || (!this.context.attack && phase !== this.phase) || (dragged && !(this.phase === 'flight' && this.context.attack && event.pointerType !== 'mouse'))) return;
        if (phase === this.phase && phase === 'fieldRun') {
          if (this.elapsed < 500) return;
          const point = normalized(event);
          const { x, y, zoom } = this.fieldCamera || { x: 0, y: 0, zoom: 1 };
          const runner = this.fieldScene.runners.findIndex(({ at }) => {
            const [bx, by] = BASES[at];
            return Math.hypot(bx * zoom + x - point.x, (by - 23) * zoom + y - point.y) <= 36;
          });
          if (runner >= 0) this.sendRunner(runner);
          return;
        }
        if (this.phase === 'choose') {
          const point = normalized(event);
          const zone = this.activeZone();
          if (Math.max(Math.abs(point.x - zone.x), Math.abs(point.y - zone.y)) > zone.scale * (AIM_LIMIT + .08)) return;
          positionTarget(point);
        }
        this.action(event.shiftKey);
      });
      const cancel = event => {
        if (this.pointer?.id !== event.pointerId) return;
        this.pointer = null;
        if (this.fieldScene) this.fieldScene.dragTarget = null;
      };
      this.canvas.addEventListener('pointercancel', cancel);
      this.canvas.addEventListener('lostpointercapture', cancel);
    }

    keyDown(event) {
      if (!this.context || this.paused) return false;
      if (this.liveCut) {
        if (event.repeat || this.paused) return false;
        if (event.code === 'Space' || event.code === 'Enter') return this.liveCut.skip();
        const live = this.liveCut.timeline?.live;
        if (!live) return false;
        const digit = /^Digit[1-4]$/.test(event.code) ? Number(event.code.at(-1)) : null;
        let handled = false;
        if (this.context.attack) {
          if (digit && digit <= 3 || event.code === 'KeyQ') handled = live.select(digit ?? 0);
          const direction = directionFor(event.code)?.[0];
          if (direction) {
            const all = Boolean(event.shiftKey && event.code.startsWith('Arrow'));
            if (live.selected == null && !all) {
              this.handlers.liveHint?.('Q·1·2·3으로 주자를 고르세요.');
              handled = true;
            } else handled = live.run(direction, undefined, all);
          }
        } else {
          if (digit) handled = live.throwTo(digit);
          if (event.code === 'KeyC') handled = live.cutoff();
          if (this.context.fieldMode === 'manual' && directionFor(event.code)) {
            this.held.add(event.code);
            handled = true;
          }
        }
        if (handled) this.handlers.status(this);
        return handled;
      }
      if (this.fx.cutin) {
        if (!event.repeat && ['Space', 'Enter'].includes(event.code)) return this.skipCutin();
        return false;
      }
      if (this.context.liveControls && !event.repeat) {
        const digit = /^Digit[1-3]$/.test(event.code) ? Number(event.code.at(-1)) : null;
        if (this.phase === 'batReady' && this.context.attack) {
          if (digit && this.chooseRunner(digit)) return true;
          if (event.code === 'KeyS' && this.canRun()) {
            this.queueSteals(event.shiftKey);
            return true;
          }
          if (event.code === 'KeyK' && this.adjustLead(-1)) return true;
        } else if (this.phase === 'choose') {
          if (event.code === 'KeyO') return this.pitchOut();
          if (event.code === 'KeyP' && this.occupiedBases().length) {
            this.pickoffArmed = !this.pickoffArmed;
            this.handlers.status(this);
            return true;
          }
          if (digit && this.pickoffArmed) {
            this.pickoff(digit);
            return true;
          }
        }
      }
      if (event.code === 'KeyL' && !event.repeat && this.cycleLead()) return true;
      if (event.code === 'KeyR' && !event.repeat && this.stealRunner()) return true;
      if (this.phase === 'fieldCatch') {
        if (directionFor(event.code)) { this.held.add(event.code); return true; }
        if (event.code.startsWith('Shift')) { if (!event.repeat) this.attemptCatch(true); return true; }
      }
      if (this.phase === 'fieldThrow' && /^Digit[1-4]$/.test(event.code)) {
        if (!event.repeat) this.chooseThrow(Number(event.code.at(-1)));
        return true;
      }
      if (this.phase === 'fieldRun' && /^Digit[1-4]$/.test(event.code)) {
        if (!event.repeat) this.sendRunner(Number(event.code.at(-1)) - 1);
        return true;
      }
      if (event.code === 'KeyB' && !event.repeat) return this.bunt();
      if (event.code === 'KeyE') {
        if (!event.repeat) this.activate();
        return true;
      }
      if (event.code === 'Space' || event.code === 'Enter') {
        if (!event.repeat) this.action(event.shiftKey);
        return true;
      }
      if ((directionFor(event.code) && (this.phase === 'choose' ||
          (!this.simpleBatting() && ['batReady', 'release', 'flight'].includes(this.phase)))) ||
          (event.code.startsWith('Shift') && this.phase === 'choose')) {
        this.held.add(event.code);
        return true;
      }
      if (/^Digit[1-5]$/.test(event.code) && this.phase === 'choose' && !event.repeat) {
        const pitch = this.pitches[Number(event.code.at(-1)) - 1];
        if (pitch) this.setPitchType(pitch.type);
        return true;
      }
      return false;
    }

    keyUp(event) {
      this.held.delete(event.code);
    }

    frame(now) {
      const interval = now - (this.lastFrame || now);
      this.lastFrame = now;
      if (this.context && !this.paused) {
        const dt = Math.min(40, interval);
        if (interval > 0 && interval < 180) this.fps = mix(this.fps || 60, 1000 / interval, 0.07);
        if (this.liveCut) {
          const live = this.liveCut.timeline?.live;
          if (live && !this.context.attack && this.context.fieldMode === 'manual') {
            let x = 0;
            let y = 0;
            for (const code of this.held) {
              const direction = directionFor(code);
              if (direction) {
                x += direction[0];
                y += direction[1];
              }
            }
            const step = Math.max(1, Math.hypot(x, y));
            live.steer(this.pointer?.goal ?? (x || y ? { x: x / step, y: y / step } : null));
          }
          this.elapsed += dt;
          this.liveCut.advance(dt);
          if (live) this.handlers.liveControls?.(this);
          requestAnimationFrame(this.frame);
          return;
        }
        this.fx.update(dt);
        if (this.shotFeedback) {
          this.shotFeedback.remaining -= interval;
          if (this.shotFeedback.remaining <= 0) this.shotFeedback = null;
        }
        if (this.held.size && (this.phase === 'choose' || (this.context.attack && !this.simpleBatting()))) {
          let dx = 0;
          let dy = 0;
          for (const code of this.held) {
            const direction = directionFor(code);
            if (!direction) continue;
            dx += direction[0];
            dy -= direction[1];
          }
          const pitching = this.phase === 'choose';
          const aim = pitching ? this.target : this.cursor;
          const limit = pitching ? AIM_LIMIT : 1.38;
          const speed = pitching && (this.held.has('ShiftLeft') || this.held.has('ShiftRight')) ? .0008 : .0036;
          const scale = dt * speed / Math.max(1, Math.hypot(dx, dy));
          aim.x = clamp(aim.x + dx * scale, -limit, limit);
          aim.y = clamp(aim.y + dy * scale, -limit, limit);
        }
        if (!this.fx.cutin) {
          let time = dt;
          const finisher = this.phase === 'field' ? this.fieldFinish : this.runningCut?.sequence;
          const fieldTime = this.runningCut?.time ?? this.elapsed;
          const cut = finisher?.cut;
          const slowCut = cut && !reducedMotion?.matches && fieldTime >= cut.start && fieldTime < cut.until;
          if (finisher && !cut && !reducedMotion?.matches) {
            if (finisher.result.greatPlay && fieldTime < 160) time *= .4;
            else if (finisher.close && fieldTime >= finisher.release + 180 && fieldTime < finisher.callTime) time *= .35;
          }
          if (!this.context.cutMode && this.transition?.play.kind === 'homeRun') {
            if (this.phase === 'impact') {
              const slow = Math.min(this.slowRemaining, dt);
              this.slowRemaining -= slow;
              time = slow * .35 + (dt - slow) * 1.65;
            } else if (this.homeRuns > 1 && this.phase !== 'replay') time *= 1.35;
          }
          if (this.phase === 'replay' || slowCut) time *= REPLAY_RATE;
          const speed = this.phase === 'replay' || slowCut || this.phase === 'celebration' ? 1 : this.context.speed;
          const motion = this.pitchMotion;
          if (this.phase === 'release' && motion?.freezeLeft) {
            const untilFreeze = Math.max(0, (motion.freezeAt - this.elapsed) / speed);
            const held = Math.min(motion.freezeLeft, Math.max(0, time - untilFreeze));
            motion.freezeLeft -= held;
            time -= held;
          }
          this.update(this.holdRaceCall(finisher, fieldTime, time * speed, interval));
        }
        if (this.context && !this.liveCut) this.draw();
      }
      requestAnimationFrame(this.frame);
    }

    deliveryRemaining() {
      return Math.max(0, (this.context.gauge >= 100 ? 1370 : 1000) - this.elapsed);
    }

    update(dt) {
      if (this.runningCut) {
        this.runningCut.time += dt;
        const { sequence, transition, time } = this.runningCut;
        const called = sequence.called;
        this.updateFieldSequence(sequence, time);
        if (!called && sequence.called) this.handlers.present?.(transition);
        if (time >= sequence.end) {
          this.runningCut = null;
          this.handlers.advance();
        }
        return;
      }
      this.elapsed += dt;
      if (this.phase === 'release' && this.canRun()) this.handlers.stealCue?.(this.elapsed >= this.pitchReleaseTime() - 60);
      if (FIELD_INPUTS.includes(this.phase)) {
        this.updateField(dt);
      } else if (this.phase === 'batReady' && this.context.autoDelivery) {
        if (this.deliveryRemaining() === 0) this.launch();
        else this.handlers.countdown?.(this);
      } else if (this.phase === 'release' && this.elapsed >= this.pitchReleaseTime()) {
        GameAudio.pitch(this.pitch.type);
        this.setPhase('flight');
      }
      else if (this.phase === 'flight' && this.elapsed >= this.flightDuration * (this.context.attack ? 1.17 : 1.01)) {
        const options = { ...this.situation(), pitch: this.pitch, swing: this.context.attack ? false : undefined };
        this.settle(this.pitchBunt ? Sim.tacticPlay({ ...options, tactic: 'bunt' }, this.context.rng) :
          Sim.resolvePitch(options, this.context.rng));
      } else if (this.phase === 'impact' && !this.fx.stop) {
        const swingCut = window.FieldView?.usesAnimation() ? 205 : 105;
        if (this.liveBall) {
          if (this.elapsed >= swingCut) this.startLiveBall();
          return;
        }
        if (this.fieldScene) {
          if (this.elapsed >= swingCut) this.setPhase(this.context.attack ? 'fieldRun' : 'fieldCatch');
          return;
        }
        const { play } = this.transition;
        if (this.context.derbyAudio && this.context.cutMode && FAIR.has(play.kind) && play.kind !== 'homeRun') {
          if (this.elapsed >= swingCut) {
            this.reveal();
            this.handlers.advance();
          }
          return;
        }
        if (this.context.cutMode && (FAIR.has(play.kind) || play.kind === 'strikeout') &&
            (!this.context.derbyAudio || play.kind === 'homeRun')) {
          const heldFinish = play.kind === 'homeRun' && this.illustratedPlate() && this.artEffects();
          if (this.elapsed >= (heldFinish ? 365 : 145)) this.startBroadcast();
          return;
        }
        if (FAIR.has(play.kind) && this.elapsed >= (play.kind === 'homeRun' ? 425 : swingCut)) {
          this.fired = 0;
          this.setPhase('field');
        } else if (!FAIR.has(play.kind)) {
          if (this.elapsed >= 145) this.reveal();
          if (this.elapsed >= (play.halfEnded ? 840 : 510)) this.afterPitch(() => this.completePlay());
        }
      } else if (this.phase === 'field') {
        if (this.fieldFinish) {
          this.updateFieldSequence(this.fieldFinish, this.elapsed);
          if (this.elapsed >= this.fieldFinish.end) this.completePlay();
          return;
        }
        const homeRun = this.transition.play.kind === 'homeRun';
        if (homeRun && this.elapsed >= FIREWORK_TIMES[this.fired]) {
          this.fx.fireworks(this.fired++);
          GameAudio.play('fireworks');
          if (this.fired === 1) {
            if (!this.context.derbyAudio) GameAudio.play('crowd');
            GameAudio.play('homeRun');
          }
        }
        if (this.elapsed >= (homeRun ? FENCE_TIME : 1000)) this.reveal();
        if (this.elapsed >= (homeRun ? 2430 : 1440)) {
          if (homeRun) {
            this.fx.shells = [];
            this.fx.particles = [];
            this.startReplay('homeRun');
          } else this.completePlay();
        }
      } else if (this.phase === 'replay' && this.elapsed >= (this.replayMoment ? 1430 : 1950)) {
        this.completePlay();
      } else if (this.phase === 'celebration' && this.elapsed >= CELEBRATION_MS) {
        this.handlers.advance();
      }
    }

    completePlay() {
      const { play, previous, result } = this.transition;
      const walkoff = play.runs > 0 && play.state.finished && previous?.half === 'bottom';
      if (this.phase !== 'replay' && this.context.park && !this.fieldFinish?.scene.drill) {
        const close = result?.closePlay;
        const moment = this.fieldFinish?.cut?.kind || (walkoff ? 'walkoff' : result?.greatPlay ? 'greatPlay' :
          close?.out && Math.abs(close.margin) <= .25 ? 'closeOut' : null);
        if (moment) { this.startReplay(moment); return; }
      }
      const clip = walkoff ? 'walkoff_jump' : play.kind === 'homeRun' ? 'high_five' :
        play.kind === 'strikeout' && play.halfEnded ? 'fist_pump' : null;
      if (clip && window.FieldView?.usesAnimation()) {
        this.celebration = clip;
        this.setPhase('celebration');
      } else this.handlers.advance();
    }

    startReplay(kind) {
      this.replayMoment = kind === 'homeRun' ? null : kind;
      this.replayAngleKind = this.fieldFinish?.cut?.kind === kind ? 'field-cut' : this.replayAngle(kind);
      this.handlers.replay?.({ kind, camera: this.playCamera(), replayAngleKind: this.replayAngleKind, context: this.context, pitch: this.pitch, transition: this.transition,
        fieldFinish: this.fieldFinish, autoField: this.autoField });
      this.setPhase('replay');
    }

    reveal() {
      if (this.revealed) return;
      this.revealed = true;
      this.handlers.present?.(this.transition);
    }

    draw() {
      const ctx = this.ctx;
      ctx.fillStyle = '#101d2c';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      const onField = this.runningCut || this.phase === 'celebration' || this.phase === 'field' && (this.fieldFinish || this.autoField) ||
        ['fieldCatch', 'fieldThrow', 'fieldRun', 'pickoff'].includes(this.phase);
      const feedback = this.context.hitFeedback !== false && this.shotFeedback && this.phase !== 'replay' && !this.fx.cutin;
      if (!onField) this.fx.camera(ctx);
      if (this.runningCut) this.drawDirectField(ctx, this.runningCut.sequence.scene, this.runningCut.sequence, this.runningCut.time);
      else if (this.phase === 'celebration') this.drawCelebration(ctx);
      else if (this.phase === 'field' && this.fieldFinish) this.drawDirectField(ctx, this.fieldFinish.scene, this.fieldFinish);
      else if (this.phase === 'field' && this.autoField) this.drawAutomaticField(ctx);
      else if (this.phase === 'field') this.drawField(ctx);
      else if (['fieldCatch', 'fieldThrow', 'fieldRun'].includes(this.phase)) this.drawDirectField(ctx, this.fieldScene);
      else if (this.phase === 'pickoff') this.drawPickoff(ctx);
      else if (this.phase === 'replay' && this.replayMoment) this.drawMomentReplay(ctx);
      else if (this.phase === 'replay' && this.elapsed > 510) {
        this.drawSideReplay(ctx);
        this.drawReplayLabel(ctx);
        if (this.elapsed >= LANDING_TIME) this.drawCall(ctx);
      } else this.drawPlate(ctx);
      ctx.restore();
      const wasCutin = Boolean(this.fx.cutin);
      this.fx.draw(ctx);
      if (feedback) this.drawShotFeedback(ctx, Boolean(onField) || this.phase === 'batReady' || this.phase === 'choose');
      if (wasCutin && !this.fx.cutin) this.handlers.status(this);
    }

    artReady() {
      const bank = this.viewCamera() === 'broadcast' ? 'broadcast' : 'clips';
      return Boolean(this.pitchArt?.[bank] && this.batArt?.[bank]);
    }

    loadBroadcastArt() {
      this.pitchArt?.broadcastReady();
      this.batArt?.broadcastReady();
    }

    illustratedPlate() {
      return !FieldView.usesSD?.() && (this.pitchArtReady ?? this.artReady()) &&
        ['catcher', 'broadcast'].includes(this.viewCamera()) && FieldView.usesAnimation();
    }

    artEffects() {
      return !FieldView.lowSpec() && !reducedMotion?.matches;
    }

    artHeight(player, base) {
      const number = FieldView.jerseyNumber(player, 'player');
      return base * (.94 + (number % 13) * .01);
    }

    pitchArtOptions() {
      const { pitcher } = this.context;
      const motion = this.pitchMotion;
      const delivery = motion?.delivery || Anim.deliveryFor(pitcher);
      const release = motion?.release ?? Anim.releaseMs(delivery);
      const elapsed = this.phase === 'release' ? this.elapsed : this.phase === 'flight' ?
        release + this.elapsed : this.phase === 'impact' || this.phase === 'replay' ?
          release + this.flightDuration + this.elapsed : 0;
      const art = {
        palette: this.pitchArt, clip: PlayerArt.pitchClip(delivery, pitcher), elapsed, release,
        x: 480, y: 302, height: this.artHeight(pitcher, 136), facing: pitcher.throws === 'L' ? -1 : 1,
        soft: this.artEffects()
      };
      if (this.viewCamera() !== 'broadcast') return art;
      const { x, y } = this.pitcherLayout();
      return { ...art, x: x - 8 * art.facing, y, soft: false, height: this.artHeight(pitcher, 191),
        number: FieldView.jerseyNumber(pitcher, 'P'), secondary: this.context.pitchColors?.[1],
        palette: { clips: this.pitchArt?.broadcast } };
    }

    pitcherLayout() {
      if (this.viewCamera() === 'broadcast') {
        return { x: this.context.pitcher.throws === 'L' ? 532 : 416, y: 518, scale: 1.52 };
      }
      if (this.context.attack) return { x: 480, y: 302, scale: .72 };
      return { x: this.context.pitcher.throws === 'L' ? 589 : 374, y: 505, scale: 2.14 };
    }

    sdPitcher() {
      const { pitcher, pitchColors } = this.context;
      const broadcast = this.viewCamera() === 'broadcast';
      const layout = broadcast ? this.pitcherLayout() : { x: 480, y: 302 };
      const facing = pitcher.throws === 'L' ? -1 : 1;
      return { x: layout.x - (broadcast ? 8 * facing : 0), y: layout.y, facing,
        team: SD.paletteFor(pitchColors), number: FieldView.jerseyNumber(pitcher, 'P'),
        face: FieldView.jerseyNumber(pitcher, 'P') % SD.faces.length,
        scale: this.artHeight(pitcher, broadcast ? 191 : 136) / SD.height, bounce: !reducedMotion?.matches };
    }

    drawAnimatedPitcher(ctx) {
      if (FieldView.usesSD?.()) {
        const options = this.sdPitcher();
        const release = this.pitchMotion?.release ?? 420;
        const pitching = ['release', 'flight', 'impact', 'replay'].includes(this.phase);
        const strikeout = this.phase === 'impact' && this.transition?.play.kind === 'strikeout';
        const move = strikeout ? 'fist' : pitching ? 'pitch' : 'set';
        const t = strikeout ? clamp(this.elapsed / 530, 0, 1) : this.phase === 'release' ?
          clamp(this.elapsed / release, 0, 1) * 5/7 : pitching ?
          mix(5/7, 1, clamp(this.elapsed / 310, 0, 1)) : performance.now() / 1100 % 1;
        SD.draw(ctx, options.x, options.y, { ...options, move, t, heldBall: this.phase === 'release' && t < 5/7 });
        return;
      }
      if (this.illustratedPlate() && PlayerArt.drawPitcher(ctx, this.pitchArtOptions())) return;
      const { pitcher, pitchColor, pitchColors, pitchAway } = this.context;
      const { x, y, scale } = this.pitcherLayout();
      const anim = window.Anim;
      const motion = this.pitchMotion;
      const clip = motion?.delivery || anim.deliveryFor(pitcher);
      const time = this.phase === 'release' ? this.elapsed : this.phase === 'flight' || this.phase === 'impact' ?
        (motion?.release || anim.releaseMs(clip)) + this.elapsed : 0;
      FieldView.drawPlayer(ctx, x, y, clip, time, {
        player: pitcher, colors: pitchColors || [pitchColor], scale, facing: pitcher.throws === 'L' ? -1 : 1,
        away: pitchAway, hideBall: ['flight', 'impact', 'replay'].includes(this.phase),
        afterimage: !reducedMotion?.matches && this.phase === 'release' && Boolean(this.pitch?.fx) && motion?.freezeLeft < 200
      });
    }

    drawBatter(ctx, x, y, size, left, swinging) {
      const { batter, batColor, batColors, batAway } = this.context;
      if (FieldView.usesSD?.()) {
        const broadcast = this.viewCamera() === 'broadcast';
        const result = this.swingResult;
        const taking = this.phase === 'impact' && this.transition?.play.kind === 'strikeout';
        const contact = swinging && result?.kind !== 'swingMiss';
        const move = this.pitchBunt && (this.phase === 'flight' || swinging) ? 'bunt' :
          swinging ? contact ? 'swing' : 'miss' : 'idle';
        const t = this.phase === 'flight' && move === 'bunt' ? clamp(this.elapsed / this.flightDuration, 0, 1) * 3/7 :
          swinging ? clamp(3/7 + this.elapsed / 420, 0, 1) : performance.now() / 1300 % 1;
        const scale = this.artHeight(batter, broadcast ? 112 : 220) / SD.height;
        const facing = left ? -1 : 1;
        const lock = contact && this.phase === 'impact' ? 1 - clamp(this.elapsed / 100, 0, 1) : 0;
        let batContact;
        if (lock) {
          const rig = SD.batRig(move, SD.sample(move, t));
          const available = broadcast ? 20 : 49;
          const stride = clamp((this.impact.x - x) * facing - 78 * scale, -10, available) * lock;
          x += stride * facing;
          const tx = (this.impact.x - x) / (scale * facing);
          const ty = (this.impact.y - y) / scale;
          batContact = [mix(rig.barrel[0], tx, lock), mix(rig.barrel[1], ty, lock)];
        }
        const emotion = taking ? 'sad' : contact ? result?.kind === 'homeRun' ? 'star' : result?.just ? 'happy' : '' : undefined;
        const number = FieldView.jerseyNumber(batter, 'batter');
        SD.draw(ctx, x, y, { move, t, scale, facing, team: SD.paletteFor(batColors), number,
          face: number % SD.faces.length, emotion, batContact, bounce: !reducedMotion?.matches });
        return;
      }
      if (this.illustratedPlate() && this.drawIllustratedBatter(ctx, x, y, left, swinging)) return;
      if (!FieldView.usesAnimation()) {
        athlete(ctx, x, y, size, batColor, false, swinging, left);
        return;
      }
      const anim = window.Anim;
      const result = this.swingResult;
      let clip = 'bat_idle';
      let time = this.elapsed;
      if (this.phase === 'flight') {
        clip = anim.stanceFor(batter);
        time = anim.durationMs(clip) * clamp(this.elapsed / this.flightDuration, 0, 1);
      } else if (swinging) {
        clip = result?.kind === 'swingMiss' ? 'swing_miss' : result?.kind === 'homeRun' || result?.just ? 'swing_contact_flip' : 'swing';
        const duration = anim.durationMs(clip);
        time = this.phase === 'replay' ? duration * clamp((this.elapsed - 175) / 360, 0, 1) :
          Math.min(duration, duration * .30 + this.elapsed * (result?.kind === 'homeRun' ? 1.65 : 2.8));
      }
      if (reducedMotion?.matches) time = swinging ? anim.durationMs(clip) * .5 : 0;
      FieldView.drawPlayer(ctx, x, y, clip, time,
        { player: batter, colors: batColors || [batColor], scale: size / 88, facing: left ? -1 : 1, away: batAway });
    }

    drawIllustratedBatter(ctx, x, y, left, swinging) {
      const { batter, batColors } = this.context;
      const kind = this.swingResult?.kind;
      const flight = this.phase === 'flight';
      const impact = this.phase === 'impact';
      const soft = this.artEffects();
      let clip = 'bat_idle';
      let elapsed = this.elapsed;
      let aim;
      let weight = 0;
      if ((this.pitchBunt && (flight || impact)) || kind === 'sacrificeBunt') {
        clip = 'bat_bunt';
        elapsed = flight ? this.elapsed : 155 + this.elapsed;
      } else if (swinging) {
        const missed = kind === 'swingMiss';
        clip = missed ? 'bat_miss' : 'bat_swing';
        const missStart = 100 * clamp(this.swingFeedback?.progress ?? 1, 0, 1);
        elapsed = (missed ? missStart : 180) + this.elapsed * (missed ? 2.1 : kind === 'homeRun' ? 1.65 : 1.45);
        if (!missed && impact) {
          aim = this.impact;
          weight = 1 - .68 * clamp(this.elapsed / 88, 0, 1);
        }
      } else if (impact) {
        clip = 'bat_take';
        elapsed += 72;
      } else if (flight && soft && this.elapsed > this.flightDuration * .50) {
        clip = 'bat_swing';
        const progress = clamp(this.elapsed / this.flightDuration * 2 - 1, 0, 1);
        const weightShift = Anim.stanceFor(batter) === 'bat_legkick' ? progress ** .75 : progress;
        elapsed = 150 * weightShift;
        aim = this.project(1);
        weight = progress * .72;
      }
      const broadcast = this.viewCamera() === 'broadcast';
      const options = { palette: this.batArt, clip, elapsed, soft, x, y,
        height: this.artHeight(batter, 220), facing: left ? 1 : -1,
        number: FieldView.jerseyNumber(batter, 'batter'), secondary: batColors?.[1] };
      if (broadcast) {
        Object.assign(options, { number: null, facing: left ? -1 : 1, pivotX: -68,
          palette: { clips: this.batArt?.broadcast }, height: this.artHeight(batter, 112) });
      }
      return PlayerArt.drawBatter(ctx, { ...options, ...PlayerArt.aimBat(options, aim, weight) });
    }

    drawCelebration(ctx) {
      const fist = this.celebration === 'fist_pump';
      const walkoff = this.celebration === 'walkoff_jump';
      const center = fist ? [480, 344] : walkoff ? BASES[0] : [568, 401];
      ctx.save();
      this.fieldFrame(ctx, center, 1.42);
      const crew = fist ? [] : (this.context.runners || []).filter(player => player.id !== this.context.batter.id).slice(0, 3);
      const time = reducedMotion?.matches ? 430 : this.elapsed;
      crew.forEach((player, index) => {
        const spots = walkoff ? [[-52, -15], [42, -18], [5, -39]] : [[37, -12], [67, -29], [95, -44]];
        const [dx, dy] = spots[index];
        this.fieldPlayer(ctx, player, [center[0] + dx, center[1] + dy], 'bat', this.celebration, time - 45 * index,
          { size: 1.21, facing: dx > 0 ? -1 : 1 });
      });
      this.fieldPlayer(ctx, fist ? this.context.pitcher : this.context.batter, center, fist ? 'field' : 'bat',
        this.celebration, time, { size: 1.56 });
      if (walkoff && !reducedMotion?.matches && time >= 220 && time < 800) {
        const t = (time - 220) / 580;
        for (let i = 0; i < 18; i++) {
          const vx = (i - 8.5) * 7;
          circle(ctx, center[0] + vx * t, center[1] - 52 - (33 + (i % 4) * 11) * Math.sin(Math.PI * t),
            2.4 * (1 - t) + .5, '#ceefff');
        }
      }
      ctx.restore();
      FieldView.stamp(ctx, fist ? '삼진!' : walkoff ? '끝내기!' : '홈런!', '', '#ffdf88', time, reducedMotion?.matches);
    }

    drawPlate(ctx) {
      const attack = this.context.attack;
      const camera = this.viewCamera();
      const broadcast = camera === 'broadcast';
      const sd = FieldView.usesSD?.();
      const illustrated = this.illustratedPlate();
      const homeImpact = this.phase === 'impact' && this.transition?.play.kind === 'homeRun';
      ctx.save();
      if (homeImpact) {
        const push = Math.sin(Math.PI * clamp(this.elapsed / 850, 0, 0.5));
        ctx.translate(this.impact.x, this.impact.y);
        ctx.scale(1 + push * 0.22, 1 + push * 0.22);
        ctx.translate(-this.impact.x, -this.impact.y);
      }
      if (this.context.park) this.drawPark(ctx, broadcast ? 'drawTvPitch' : attack || illustrated || sd ? 'drawRear' : 'drawMound');
      else if (broadcast) drawRearStadium(ctx);
      else if (attack) {
        const image = asset('img/stadium/batter-view.png');
        if (image) cover(ctx, image, -12, -8, W + 24, H + 16);
        else backdrop(ctx);
      } else {
        drawRearStadium(ctx);
      }
      const dim = ctx.createLinearGradient(0, 0, 0, H);
      dim.addColorStop(0, '#0c152c12');
      dim.addColorStop(0.44, '#0c152c05');
      dim.addColorStop(1, sd ? '#39404b29' : '#0d15284e');
      ctx.fillStyle = dim;
      ctx.fillRect(0, 0, W, H);

      const { batter, pitcher, pitchColor } = this.context;
      const replay = this.phase === 'replay';
      const thrown = this.phase === 'release' ? this.elapsed > 155 : this.phase === 'flight' || replay;
      const side = batter.bats === 'L' ? 1 : -1;
      const swinging = (this.phase === 'impact' || replay) && (this.swingFeedback ||
        ['swingMiss', 'foul'].includes(this.swingResult?.kind) || FAIR.has(this.swingResult?.kind));
      const grid = this.phase === 'choose';
      if (broadcast) {
        if (grid && !replay) this.drawZone(ctx, true);
        this.drawBroadcastView(ctx, side, thrown, swinging);
      } else if (attack || illustrated || sd) {
        // 포수 뒤 시점에서는 카메라가 곧 포수 자리라 포수·심판을 그리지 않는다(존을 가림).
        // if (sd) this.drawSDBattery(ctx, side, false);
        if (FieldView.usesAnimation()) this.drawAnimatedPitcher(ctx);
        else athlete(ctx, 480, 302, 68, pitchColor, true, thrown, pitcher.throws === 'L');
        const narrow = this.canvas.parentElement.clientHeight > this.canvas.parentElement.clientWidth;
        this.drawBatter(ctx, 480 + side * (narrow ? 125 : sd ? 149 : illustrated ? 122 : 215),
          491, 156, side === 1, swinging);
      } else {
        this.drawMoundView(ctx, side, thrown, swinging);
      }

      if (!replay && !broadcast) this.drawZone(ctx, grid);
      if (grid) this.drawPitchAim(ctx);
      if (this.context.attack && !this.simpleBatting() && !replay && ['batReady', 'release', 'flight'].includes(this.phase)) this.drawCursor(ctx);
      if (this.phase === 'flight') {
        this.drawFlight(ctx);
      }
      if (this.phase === 'impact') {
        if (this.fx.stop > 0) {
          ball(ctx, this.impact.x, this.impact.y, this.impact.radius * 0.82, 1, '#ffcf63');
        } else if (homeImpact) {
          const t = clamp(this.elapsed / 550, 0, 1);
          this.drawLaunch(ctx, t * t * 0.82);
        } else if (this.transition?.play.kind === 'foul') {
          const t = clamp((this.elapsed - 60) / 410, 0, 1);
          const sideOfFoul = this.swingFeedback?.progress > 1 ? 1 : -1;
          ball(ctx, this.impact.x + sideOfFoul * t * 420, this.impact.y - 140 * Math.sin(t * 1.43), 10 - t * 6, 1 - t);
        } else if (!this.transition || !FAIR.has(this.transition.play.kind)) {
          circle(ctx, this.impact.x, this.impact.y, 5, '#fff1cf');
        }
      }
      ctx.restore();
      if (this.phase === 'impact' && this.revealed) this.drawCall(ctx);
      if (this.phase === 'impact' && this.swingFeedback && !this.shotFeedback && this.context.hitFeedback !== false) this.drawFeedback(ctx);
      if (replay) {
        const timed = clamp(this.elapsed / 510, 0, 1);
        const contact = Math.min(1, this.swingFeedback?.progress ?? 1);
        if (timed < 0.65) {
          const p = this.project(mix(0.70, contact, timed / 0.65));
          ball(ctx, p.x, p.y, p.radius);
        } else {
          this.drawLaunch(ctx, (timed - 0.65) / 0.35);
        }
        this.drawReplayLabel(ctx);
      }
    }

    drawSideReplay(ctx) {
      if (this.context.park) this.drawPark(ctx, 'drawOutfield');
      else drawSideStadium(ctx);
      const progress = clamp((this.elapsed - 510) / (LANDING_TIME - 510), 0, 1);
      const landing = 531 + clamp(this.pitch.x * 39, -34, 34);
      const age = this.elapsed - LANDING_TIME;
      const wave = clamp(age / 440, 0, 1);
      for (let row = 3; !this.context.park && row <= 7; row++) {
        for (let seat = 34; seat <= 63; seat++) sideSeat(ctx, row, seat, landing, wave);
      }
      const point = t => [mix(-28, landing, t), mix(155, 252, t) - 78 * 4 * t * (1 - t)];
      const trace = Array.from({ length: 18 }, (_, i) => point(progress * i / 17));
      const [x, y] = point(progress);
      ctx.save();
      ctx.shadowColor = '#ffa24e';
      ctx.shadowBlur = 16;
      path(ctx, trace.slice(-12), '#ffad546e', 8);
      path(ctx, trace, '#ffe294ce', 2.3);
      ball(ctx, x, y, mix(10, 4.4, progress), 1, '#fff1ca');
      if (age >= 0 && age < 240) {
        const flash = ctx.createRadialGradient(x, y, 0, x, y, 87);
        flash.addColorStop(0, '#fff8dc');
        flash.addColorStop(.22, '#ffe09bbb');
        flash.addColorStop(1, '#ffe09b00');
        ctx.shadowBlur = 0;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - age / 240) ** 1.8 * (reducedMotion?.matches ? .32 : .88);
        ctx.fillStyle = flash;
        ctx.fillRect(x - 87, y - 87, 174, 174);
      }
      ctx.restore();
    }

    drawReplayLabel(ctx) {
      ctx.fillStyle = '#11192ddd';
      const stage = this.canvas.parentElement;
      const width = this.canvas.clientWidth;
      const clipped = width > 0 ? (1 - stage.clientWidth / width) * W / 2 : 0;
      const offset = Math.max(22, clipped + 16);
      const detail = { greatPlay: '호수비', diveCatch: '다이빙 캐치', homePlate: '홈 크로스플레이',
        closeOut: '접전 아웃', closeSafe: '접전 세이프', walkoff: '끝내기' }[this.replayMoment] || '홈런';
      const angle = this.replayAngleKind || this.replayAngle();
      const angleLabel = !this.replayMoment && this.elapsed > 510 ? '외야 각도' : ({
        'broadcast-outfield': '중계 각도',
        'catcher-outfield': '포수 뒤 각도',
        'outfield-low': '외야 로우 앵글',
        'home-low': '홈플레이트 앵글',
        'infield-low': '내야 로우 앵글',
        'field-cut': '수비 승부 컷',
        'broadcast-wide': '중계탑 각도'
      }[angle] || '다른 각도');
      const title = 'REPLAY · ' + detail;
      ctx.font = '850 21px system-ui, sans-serif';
      const angleOffset = Math.max(198, 28 + ctx.measureText(title).width);
      ctx.fillRect(offset, 20, angleOffset + 108, 43);
      ctx.fillStyle = '#ffe1a5';
      ctx.fillText(title, offset + 16, 48);
      ctx.fillStyle = '#9dd9ff';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText(angleLabel, offset + angleOffset, 46);
    }

    drawMomentReplay(ctx) {
      if (this.replayAngleKind === 'field-cut') {
        const sequence = this.fieldFinish;
        const time = this.fieldReplayTime(sequence, this.elapsed);
        this.drawDirectField(ctx, sequence.scene, sequence, time, true);
        this.drawReplayLabel(ctx);
        return;
      }
      const scene = this.fieldFinish?.scene || this.autoField;
      const { park } = this.context;
      const progress = clamp(this.elapsed / 1200, 0, 1);
      const map = ([x, y]) => [360 + (x - 480) * .90, 374 + (y - 444) * .90];
      const kind = this.replayMoment;
      const angle = this.replayAngleKind || this.replayAngle(kind);
      const scoring = this.transition.play.actions.findLast(action => action.to === 4);
      const landing = scene ? fieldScreen(scene.ball.landing, park.stadium) : [540, 240];
      const runnerOut = this.transition.play.actions.find(action => action.to === null);
      const fromBase = this.fieldFinish?.scene.runnerAttempt?.at ?? runnerOut?.from ?? 0;
      const target = this.fieldFinish?.target || Math.min(4, fromBase + 1);
      const home = BASES[0];
      const end = kind === 'walkoff' ? home : BASES[target];
      const contact = scene?.position ? fieldScreen(scene.position, park.stadium) : landing;

      // Alternate low-angle stadium replay when in-game camera was 'broadcast'
      if (angle === 'outfield-low' && kind === 'greatPlay') {
        Stadium.drawOutfield(ctx, W, H, park.stadium, { ...park, lowSpec: FieldView.lowSpec(), t: this.elapsed / 1000 });
        const fx = mix(240, 620, progress);
        const fy = 408;
        this.fieldPlayer(ctx, scene?.selected.player, [fx, fy], 'field',
          progress > .50 ? (scene?.dive ? 'dive' : 'jump_catch') : 'run',
          progress > .5 ? (progress - .5) * 780 : this.elapsed, { size: 1.85, facing: 1 });
        if (progress < .94) FieldView.baseball(ctx, [80, 190], [632, 344], progress / .94, 96);
        this.drawReplayLabel(ctx);
        return;
      }
      if (angle === 'home-low' && kind === 'walkoff') {
        Stadium.drawRear(ctx, W, H, park.stadium, { ...park, lowSpec: FieldView.lowSpec(), t: this.elapsed / 1000 });
        const runner = this.context.runners?.find(player => player.id === scoring?.runner) || this.context.batter;
        const rx = mix(230, 480, progress);
        const ry = mix(348, 462, progress);
        this.fieldPlayer(ctx, runner, [rx, ry], 'bat',
          progress > .72 ? 'slide_feet' : 'run', progress > .72 ? (progress - .72) * 1400 : this.elapsed,
          { size: mix(1.15, 1.85, progress), facing: 1 });
        this.drawReplayLabel(ctx);
        return;
      }
      if (angle === 'infield-low' && kind === 'closeOut') {
        Stadium.drawRear(ctx, W, H, park.stadium, { ...park, lowSpec: FieldView.lowSpec(), t: this.elapsed / 1000 });
        const runnerId = runnerOut?.runner ?? this.transition.previous.bases[fromBase - 1];
        const runner = this.context.runners?.find(player => player.id === runnerId) || this.context.batter;
        const position = ['1B', '2B', '3B', 'C'][target - 1];
        const receiver = this.context.fielders?.find(player => player.pos === position && player.id !== scene?.selected.player?.id);
        this.fieldPlayer(ctx, receiver, [516, 424], 'field', progress >= .70 ? 'tag' : 'ready',
          Math.max(0, (progress - .70) * 1900), { size: 1.55, facing: -1 });
        this.fieldPlayer(ctx, runner, [mix(250, 474, progress), mix(362, 434, progress)], 'bat',
          progress > .72 ? 'slide_feet' : 'run', progress > .72 ? (progress - .72) * 1500 : this.elapsed,
          { size: 1.60, facing: 1 });
        FieldView.baseball(ctx, [720, 310], [508, 404], clamp((progress - .25) / .65, 0, 1), 38, true);
        this.drawReplayLabel(ctx);
        return;
      }

      ctx.save();
      ctx.scale(W / 720, H / 426);
      Stadium.drawBroadcast(ctx, 720, 426, park.stadium, { ...park, lowSpec: FieldView.lowSpec(), t: this.elapsed / 1000 });
      if (kind === 'walkoff' && scoring) {
        const legs = 4 - scoring.from;
        const distance = progress * legs;
        const base = Math.min(3, scoring.from + Math.floor(distance));
        const leg = Math.min(1, distance - base + scoring.from);
        const from = BASES[base];
        const to = BASES[base + 1];
        const runner = this.context.runners?.find(player => player.id === scoring.runner) || this.context.batter;
        this.fieldPlayer(ctx, runner, map([mix(from[0], to[0], leg), mix(from[1], to[1], leg)]), 'bat',
          base === 3 && leg > .8 ? 'slide_feet' : 'run', this.elapsed, { size: 1.25, facing: to[0] < from[0] ? -1 : 1 });
      } else if (kind === 'greatPlay') {
        const start = scene?.selected.start && fieldScreen(scene.selected.start, park.stadium) || contact;
        this.fieldPlayer(ctx, scene?.selected.player, map([mix(start[0], landing[0], progress), mix(start[1], landing[1], progress)]),
          'field', progress > .50 ? scene?.dive ? 'dive' : 'jump_catch' : 'run', progress > .5 ? (progress - .5) * 780 : this.elapsed,
          { size: 1.18, facing: landing[0] < start[0] ? -1 : 1 });
        if (progress < .94) FieldView.baseball(ctx, map(BASES[0]), map(landing), progress / .94, 72);
      } else {
        const from = BASES[fromBase] || home;
        const runnerId = runnerOut?.runner ?? this.transition.previous.bases[fromBase - 1];
        const runner = this.context.runners?.find(player => player.id === runnerId) || this.context.batter;
        const position = ['1B', '2B', '3B', 'C'][target - 1];
        const receiver = this.context.fielders?.find(player => player.pos === position && player.id !== scene?.selected.player?.id);
        this.fieldPlayer(ctx, scene?.selected.player, map(contact), 'field', progress < .38 ? 'throw' : 'follow', this.elapsed, { size: 1.10 });
        this.fieldPlayer(ctx, receiver, map([end[0] + 11, end[1] - 8]), 'field', progress >= .75 ? 'tag' : 'ready',
          Math.max(0, (progress - .75) * 2100), { size: 1.04, facing: contact[0] < end[0] ? -1 : 1 });
        this.fieldPlayer(ctx, runner, map([mix(from[0], end[0], progress), mix(from[1], end[1], progress)]), 'bat',
          progress > .76 ? 'slide_feet' : 'run', progress > .76 ? (progress - .76) * 1550 : this.elapsed,
          { size: 1.23, facing: end[0] < from[0] ? -1 : 1 });
        FieldView.baseball(ctx, map(contact), map(end), clamp((progress - .30) / .62, 0, 1), 33, true);
      }
      ctx.restore();
      this.drawReplayLabel(ctx);
    }

    static replayTime(ms) { return ms * REPLAY_RATE; }

    static paintReplay(canvas, clip, time) {
      const replay = Object.assign(Object.create(AtBat.prototype), clip, {
        canvas, elapsed: time + (clip.kind === 'homeRun' ? 510 : 0),
        replayMoment: clip.kind === 'homeRun' ? null : clip.kind,
        replayAngleKind: clip.replayAngleKind
      });
      const ctx = canvas.getContext('2d');
      if (replay.replayMoment) replay.drawMomentReplay(ctx);
      else { replay.drawSideReplay(ctx); replay.drawReplayLabel(ctx); }
    }

    drawLaunch(ctx, progress) {
      const { x, y } = this.impact;
      const angle = this.swingResult?.spray;
      const spray = Number.isFinite(angle) ? angle * 5 :
        clamp(this.pitch.x * 260 + (this.swingFeedback?.progress < 0.98 ? -100 : 90), -240, 240);
      const broadcast = this.viewCamera() === 'broadcast';
      const trajectory = broadcast
        ? t => [x - spray * 0.72 * t, y - 210 * t - 92 * Math.sin(Math.PI * t)]
        : t => [x + spray * t, y - 235 * t - 115 * Math.sin(Math.PI * t)];
      const trail = Array.from({ length: 13 }, (_, index) => trajectory(progress * index / 12));
      ctx.save();
      ctx.shadowColor = '#ff933f';
      ctx.shadowBlur = 18;
      path(ctx, trail, '#ff992c99', 10);
      ctx.shadowBlur = 0;
      path(ctx, trail, '#fff0b0', 2.6);
      ball(ctx, ...trajectory(progress), broadcast ? mix(7, 15, progress) : mix(15, 4, progress), 1, '#ffb93f');
      ctx.restore();
    }

    drawBroadcastView(ctx, side, thrown, swinging) {
      const { pitcher, pitchColor } = this.context;
      const left = pitcher.throws === 'L';
      if (FieldView.usesSD?.()) this.drawSDBattery(ctx, side, true);
      else this.drawBroadcastBattery(ctx, side, pitchColor);
      // 2. Batter standing in batter's box facing mound
      this.drawBatter(ctx, 480 - side * (FieldView.usesSD?.() ? 121 : this.illustratedPlate() ? 74 : 96), 344, 114, side < 0, swinging);
      // 3. Elevated foreground pitcher slightly offset off-center so strike zone sightline is unobstructed
      if (FieldView.usesAnimation()) {
        this.drawAnimatedPitcher(ctx);
        return;
      }
      ctx.save();
      ctx.translate(left ? 532 : 416, 518);
      ctx.scale(left ? -0.74 : 0.74, 0.74);
      ctx.fillStyle = '#091e2d77';
      ctx.beginPath();
      ctx.ellipse(13, -4, 71, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      path(ctx, [[-35, -5], [-10, -74], [23, -76], [thrown ? 55 : 36, -6]], '#e6e8df', 24);
      path(ctx, [[-38, -148], [24, -155], [42, -125], [20, -79], [-18, -76], [-39, -118]], '#14273a');
      path(ctx, [[-35, -143], [22, -151], [36, -124], [16, -85], [-14, -82], [-33, -116]], pitchColor);
      path(ctx, [[-31, -139], [-53, -116], [-37, -106]], '#b28368', 15);
      path(ctx, thrown ? [[24, -139], [57, -152], [83, -164]] : [[25, -139], [39, -116], [12, -108]], '#e4ab87', 14);
      circle(ctx, -2, -167, 21, '#d4a37f');
      ctx.restore();
    }

    drawSDBattery(ctx, side, broadcast) {
      const catcher = this.context.fielders?.find(player => player.pos === 'C');
      const facing = -side;
      const y = broadcast ? 347 : 523;
      const receiving = this.phase === 'impact';
      SD.athlete(ctx, 480 + facing * (broadcast ? -60 : 52), y - 7, 'ready', 0, {
        colors: ['#526a84', '#9eb6cd'], size: broadcast ? 83 : 135, facing, role: 'umpire'
      });
      SD.athlete(ctx, 480 + facing * (broadcast ? -2 : 1), y, receiving ? 'catch_high' : 'ready',
        receiving ? 135 + this.elapsed : 0, {
          colors: this.context.pitchColors, size: broadcast ? 75 : 128, facing: -facing, role: 'catcher',
          number: FieldView.jerseyNumber(catcher, 'C')
        });
    }

    drawBroadcastBattery(ctx, side, pitchColor) {
      const x = TV_ZONE.x, y = 335;
      const umpireX = x + side * 18;
      ctx.save();
      ctx.translate(umpireX, y - 15);
      ctx.lineJoin = ctx.lineCap = 'round';
      path(ctx, [[-13, -23], [-18, -11], [-14, 2]], '#6c8299', 9);
      path(ctx, [[13, -23], [18, -10], [14, 1]], '#6c8299', 9);
      path(ctx, [[-13, -26], [13, -26], [10, 5], [-10, 5]], '#425b73');
      circle(ctx, 0, -32, 9, '#26394d', '#8aa0af', 1.4);
      path(ctx, [[-6, -32], [6, -32]], '#c4d0d9', 1.3);
      ctx.restore();
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(-side, 1);
      ctx.lineJoin = ctx.lineCap = 'round';
      path(ctx, [[-16, -1], [-23, 0]], '#23303f', 6);
      path(ctx, [[17, -1], [24, 0]], '#23303f', 6);
      for (const sign of [-1, 1]) {
        path(ctx, [[sign * 8, -15], [sign * 21, -14], [sign * 18, -3]], '#f1e9dd', 9);
        path(ctx, [[sign * 21, -12], [sign * 18, -3]], '#38536d', 5.4);
      }
      path(ctx, [[-9, -26], [-15, -20], [-20, -17]], pitchColor, 8);
      path(ctx, [[9, -26], [15, -23], [21, -16]], pitchColor, 8);
      path(ctx, [[-12, -29], [12, -29], [10, -13], [0, -10], [-10, -13]], '#7894ab');
      path(ctx, [[-8, -21], [8, -21]], '#adc3d1', 1.4);
      path(ctx, [[-7, -17], [7, -17]], '#adc3d1', 1.4);
      circle(ctx, 0, -34, 8.3, '#35495f', '#a4bbce', 1.4);
      circle(ctx, 0, -33, 4.9, '#a77964');
      for (const bar of [-36, -33, -30]) path(ctx, [[-5.4, bar], [5.4, bar]], '#d3dfdf', 1);
      circle(ctx, 19, -22, 5.8, '#b37c51', '#583b31', 1.1);
      ctx.restore();
    }

    drawMoundView(ctx, side, thrown, swinging) {
      const { pitcher, pitchColor } = this.context;
      const left = pitcher.throws === 'L';
      this.drawBatter(ctx, 480 - side * 82, 326, 88, side < 0, swinging);
      ctx.save();
      ctx.translate(MITT.x, MITT.y + 24);
      path(ctx, [[-31, 7], [-22, -13], [21, -13], [32, 7]], '#172742');
      path(ctx, [[-14, -20], [14, -20], [20, 9], [-19, 9]], '#47617f');
      circle(ctx, 0, -27, 13, '#24324a');
      for (let bar = -32; bar < -17; bar += 6) path(ctx, [[-9, bar], [9, bar]], '#a5bed1', 1.8);
      circle(ctx, 0, -18, 7, '#d39b5c');
      ctx.restore();
      if (FieldView.usesAnimation()) {
        this.drawAnimatedPitcher(ctx);
        return;
      }
      ctx.save();
      ctx.translate(left ? 589 : 374, 505);
      ctx.scale(left ? -1 : 1, 1);
      ctx.fillStyle = '#091e2d77';
      ctx.beginPath();
      ctx.ellipse(13, -4, 71, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      path(ctx, [[-35, -5], [-10, -74], [23, -76], [thrown ? 55 : 36, -6]], '#e6e8df', 24);
      path(ctx, [[-45, -5], [-28, -8]], '#162339', 12);
      path(ctx, [[28, -6], [thrown ? 62 : 44, -5]], '#162339', 12);
      path(ctx, [[-38, -148], [24, -155], [42, -125], [20, -79], [-18, -76], [-39, -118]], '#14273a');
      const jersey = ctx.createLinearGradient(-42, -132, 42, -78);
      jersey.addColorStop(0, '#eff7ff');
      jersey.addColorStop(.18, pitchColor);
      jersey.addColorStop(.65, pitchColor);
      jersey.addColorStop(1, '#14223a');
      path(ctx, [[-35, -143], [22, -151], [36, -124], [16, -85], [-14, -82], [-33, -116]], jersey);
      path(ctx, [[-34, -139], [-29, -113], [-13, -85]], '#c3e8ff77', 1.5);
      path(ctx, [[22, -144], [31, -126], [17, -89]], '#04142c86', 2);
      path(ctx, [[-31, -139], [-53, -116], [-37, -106]], '#b28368', 15);
      path(ctx, thrown ? [[24, -139], [57, -152], [83, -164]] :
        [[25, -139], [39, -116], [12, -108]], '#e4ab87', 14);
      if (thrown) circle(ctx, -41, -108, 14, '#493842');
      else circle(ctx, 7, -113, 17, '#65483d');
      const skin = ctx.createRadialGradient(-9, -177, 4, 6, -165, 27);
      skin.addColorStop(0, '#ffd1a5');
      skin.addColorStop(1, '#8c5749');
      circle(ctx, -2, -167, 21, skin);
      circle(ctx, -21, -164, 4, '#cc9576');
      circle(ctx, 17, -164, 4, '#ad7058');
      const cap = ctx.createLinearGradient(-24, -187, 20, -158);
      cap.addColorStop(0, '#5a80a4');
      cap.addColorStop(.48, '#2c486d');
      cap.addColorStop(1, '#102442');
      ctx.fillStyle = cap;
      ctx.beginPath();
      ctx.moveTo(-25, -166);
      ctx.bezierCurveTo(-33, -201, 27, -201, 23, -166);
      ctx.quadraticCurveTo(-1, -159, -25, -166);
      ctx.fill();
      path(ctx, [[-22, -166], [0, -163], [22, -167]], '#a4c2d877', 2);
      path(ctx, [[-3, -191], [1, -184], [2, -177]], '#b5cde23f', 1.5);
      path(ctx, [[-19, -149], [-6, -145], [10, -149]], '#dcf1ff8c', 2);
      path(ctx, [[-34, -128], [-29, -112], [-23, -109]], '#e5f1ff86', 2);
      path(ctx, [[29, -131], [32, -125]], '#f2f8ff9c', 3);
      ctx.textAlign = 'center';
      ctx.font = '950 28px system-ui';
      ctx.fillStyle = '#f6f1db';
      ctx.strokeStyle = '#15233a';
      ctx.lineWidth = 3;
      const number = 10 + ([...(pitcher.id || 'pitcher')].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 85);
      ctx.strokeText(number, -1, -103);
      ctx.fillText(number, -1, -103);
      ctx.restore();
    }

    drawZone(ctx, grid) {
      const { x, y, scale, step } = this.activeZone();
      const cell = scale * step;
      const cells = grid ? 5 : 3;
      const size = cell * cells;
      ctx.fillStyle = grid ? '#101e3790' : '#15293820';
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
      ctx.lineWidth = 1;
      ctx.strokeStyle = grid ? '#9eacc2a0' : '#fff3da44';
      for (let c = 0; c < cells; c++) {
        for (let r = 0; r < cells; r++) {
          ctx.strokeRect(x + c * cell - size / 2, y + r * cell - size / 2, cell, cell);
        }
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = grid ? '#ffdd74' : '#fff2cbd0';
      ctx.strokeRect(x - cell * 1.5, y - cell * 1.5, cell * 3, cell * 3);
    }

    drawPitchAim(ctx) {
      const { x, y, scale } = this.activeZone();
      const px = x + this.target.x * scale;
      const py = y + this.target.y * scale;
      const fullEffort = this.held.has('ShiftLeft') || this.held.has('ShiftRight');
      const { radius, velocity } = this.pitchPreview(fullEffort);
      const color = fullEffort ? '#ff957b' : '#ffe783';
      ctx.save();
      ctx.fillStyle = fullEffort ? '#ff957b38' : '#ffe78332';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, radius * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      path(ctx, [[px - 7, py], [px + 7, py]], color, 1.5);
      path(ctx, [[px, py - 7], [px, py + 7]], color, 1.5);
      this.drawPitchSpeed(ctx, (fullEffort ? '전력 · ' : '') + Math.round(velocity) + ' km/h', color);
      ctx.restore();
    }

    drawPitchSpeed(ctx, label, color) {
      const { x: center, y, scale } = this.activeZone();
      const x = center - scale * 1.35;
      ctx.font = '750 15px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(label).width + 20;
      const top = y - scale * 1.55;
      ctx.fillStyle = '#132138ed';
      ctx.beginPath();
      ctx.roundRect(x - w / 2, top, w, 24, 6);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(label, x, top + 12);
    }

    drawCursor(ctx) {
      const color = palette[this.activeSkill?.fx] || '#ffdf83';
      const zone = this.activeZone();
      const x = zone.x + this.cursor.x * zone.scale;
      const y = zone.y + this.cursor.y * zone.scale;
      const r = this.cursorRadius() * zone.scale;
      ctx.save();
      ctx.shadowColor = '#142738';
      ctx.shadowBlur = 5;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      for (let step = 0; step < 4; step++) {
        const a = step * Math.PI / 2;
        path(ctx, [[x + Math.cos(a) * r, y + Math.sin(a) * r],
          [x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7)]], color, 2.5);
      }
      if (this.activeSkill?.fx === 'sniper') {
        path(ctx, [[x - 9, y], [x + 9, y]], color, 2);
        path(ctx, [[x, y - 9], [x, y + 9]], color, 2);
      } else circle(ctx, x, y, 2, color);
      ctx.restore();
    }

    drawFlight(ctx) {
      const t = this.elapsed / this.flightDuration;
      const eye = Sim.matchup(this.situation()).bat.eye;
      const aim = this.activeSkill?.fx === 'hawkeye';
      const key = this.pitch.fx;
      const color = palette[key] || '#fff0b5';
      if (this.context.attack && (aim || this.context.pathAssist || eye >= 66) && t > 0.05) {
        const end = aim || this.context.pathAssist ? 1 : Math.min(1, t + 0.21);
        ctx.save();
        ctx.globalAlpha = aim ? 0.65 : 0.35;
        ctx.setLineDash([4, 8]);
        const dots = Array.from({ length: 14 }, (_, i) => {
          const { x, y } = this.project(mix(Math.max(0, t - 0.15), end, i / 13));
          return [x, y];
        });
        path(ctx, dots, aim ? palette.hawkeye : '#fffdf0', 2);
        ctx.restore();
      }
      const trail = key === 'lightning' ? 9 : 4;
      for (let i = trail; i > 0; i--) {
        const prior = t - i * 0.037;
        if (prior < 0) continue;
        const p = this.project(prior);
        ctx.save();
        ctx.globalAlpha = p.alpha * (trail - i + 1) * (key ? 0.057 : 0.04);
        circle(ctx, p.x, p.y, p.radius * 0.79, color);
        ctx.restore();
      }
      const p = this.project(t);
      if (this.context.attack && this.simpleBatting() && !this.pitchBunt && t > .24) {
        SD.timingRing(ctx, p.x, p.y, t, this.pitch.zone, p.radius);
      }
      if (key === 'clone') {
        const drift = Math.sin(Math.PI * clamp(t, 0, 1)) * 72 * Math.sqrt(t);
        ball(ctx, p.x - drift, p.y + drift * 0.36, p.radius, 0.68, color);
        ball(ctx, p.x + drift, p.y - drift * 0.36, p.radius, 0.68, color);
      } else if (key === 'lightning') {
        ctx.save();
        ctx.globalAlpha = 0.78;
        const a = this.project(t - 0.20);
        ctx.shadowColor = color;
        ctx.shadowBlur = 16;
        path(ctx, [[a.x, a.y], [mix(a.x, p.x, 0.34) + 17, mix(a.y, p.y, 0.34)],
          [mix(a.x, p.x, 0.66) - 12, mix(a.y, p.y, 0.66)], [p.x, p.y]], color, 4.4);
        ctx.restore();
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * (this.pitch.spin ?? 13));
      ball(ctx, 0, 0, p.radius, p.alpha, color);
      ctx.restore();
      if (!this.context.attack) {
        ctx.save();
        this.drawPitchSpeed(ctx, (this.pitch.pitchout ? '피치아웃' : Sim.PITCHES[this.pitch.type].name) + ' · ' + this.pitch.velocity + ' km/h', color);
        ctx.restore();
      }
    }

    drawPark(ctx, view) {
      const { park } = this.context;
      Stadium[view](ctx, W, H, park.stadium, { ...park, lowSpec: FieldView.lowSpec(), t: (this.lastFrame || 0) / 1000 });
    }

    drawTop(ctx) {
      if (this.context.park) this.drawPark(ctx, 'drawTop');
      else {
        drawTopStadium(ctx);
        const art = asset('img/stadium/field-top.png');
        if (art) ctx.drawImage(art, FIELD.x, FIELD.y, FIELD.size, FIELD.size);
        else this.drawDiamond(ctx);
      }
    }

    fieldFrame(ctx, focus, zoom, holdFrame = false) {
      const previous = this.fieldCamera || { zoom: 1, x: 0, y: 0 };
      const scale = reducedMotion?.matches ? 1 : zoom;
      const x = scale === 1 ? 0 : clamp(480 - focus[0] * scale, W * (1 - scale), 0);
      const y = scale === 1 ? 0 : clamp(310 - focus[1] * scale, H * (1 - scale), 0);
      const blend = reducedMotion?.matches || holdFrame ? 1 : .14;
      const camera = this.fieldCamera = { zoom: mix(previous.zoom, scale, blend), x: mix(previous.x, x, blend), y: mix(previous.y, y, blend) };
      ctx.translate(camera.x, camera.y);
      ctx.scale(camera.zoom, camera.zoom);
      this.drawTop(ctx);
      return camera;
    }

    fieldPlayer(ctx, player, point, team, pose, time, extra = {}) {
      const batting = team === 'bat';
      return FieldView.athlete(ctx, ...point, {
        player, runner: batting, color: batting ? this.context.batColor : this.context.pitchColor,
        colors: batting ? this.context.batColors : this.context.pitchColors, away: batting ? this.context.batAway : this.context.pitchAway,
        number: FieldView.jerseyNumber(player, extra.position || team), pose, time: reducedMotion?.matches ? 0 : time, ...extra
      });
    }

    paintFielders(ctx, scene, where, pose, time, facing, interactive, receiver, cutoff, poseTime = time) {
      const { selected, options } = scene;
      const players = [options.pitcher, ...(options.fielders || [])];
      let glove;
      for (const [pos, [x, y]] of Object.entries(Sim.FIELD_POSITIONS)) {
        if (pos === selected.pos) continue;
        const fieldSpot = fieldScreen({ x, y }, this.context.park?.stadium);
        const cover = [receiver, cutoff].find(fielder => fielder?.pos === pos);
        const coverProgress = cover ? clamp(time / 270, 0, 1) : 0;
        const point = cover ? fieldSpot.map((value, i) => mix(value, cover.point[i], coverProgress)) : fieldSpot;
        const marker = this.fieldPlayer(ctx, pos === 'P' ? options.pitcher : players.find(player => player?.pos === pos), point,
          'field', cover?.pose || (cover && coverProgress < 1 ? 'run' : 'ready'), cover?.time ?? time,
          { size: cover ? .94 : .78, position: pos, facing: cover?.facing || 1, marker: cover?.marker });
        if (marker) glove = marker;
      }
      this.fieldPlayer(ctx, selected.player, where, 'field', pose, poseTime, {
        selected: interactive, name: interactive ? selected.player?.name || League.positionName(selected.pos) : '',
        size: .99, facing, position: selected.pos
      });
      return glove;
    }

    paintRunners(ctx, scene, time, { sequence, play, amount = 0, waiting = false, markFoot = false } = {}) {
      const { options } = scene;
      const entries = [{ id: options.batter.id, from: 0 }, ...options.game.bases.flatMap((id, index) => id == null ? [] : [{ id, from: index + 1 }])];
      const target = sequence?.target;
      const contender = scene.runnerAttempt;
      const movingFrom = contender?.from ?? (!scene.relay && target ? (target === 1 ? 0 : target - 1) : null);
      const forced = scene.ball.type === 'grounder';
      let foot;
      for (const { id, from } of entries) {
        const player = from ? options.runners?.find(member => member.id === id) : options.batter;
        const action = play?.actions.find(item => item.runner === id);
        let to = action ? action.to ?? Math.min(4, from + 1) : from;
        if (!play && !from && (forced || scene.runners)) to = 1;
        if (target && from === movingFrom) to = target;
        else if (!from && from === to && forced) to = 1;
        const fraction = target && from === movingFrom ? mix(contender ? 0 : .44, 1, clamp(time / sequence.runnerTime, 0, 1)) : amount;
        const origin = contender && from === contender.from ? contender.at : from;
        const leg = mix(origin, to, fraction);
        const base = Math.min(3, Math.floor(leg));
        const next = BASES[base + 1];
        const spot = [mix(BASES[base][0], next[0], leg - base), mix(BASES[base][1], next[1], leg - base)];
        if (origin === to && !origin) spot[0] -= 19;
        else if (origin === to && waiting) spot[0] += from === 3 ? -10 : 10;
        const slides = target && from === movingFrom && fraction > .83;
        const slideTime = slides ? 160 + (time - sequence.runnerTime) * 2 : time;
        const slideFrom = slides && BASES[origin > to ? to + 1 : to - 1];
        const marker = this.fieldPlayer(ctx, player, spot, 'bat', slides ? (target === 1 && !markFoot ? 'slide_head' : 'slide_feet') :
          origin !== to && fraction < 1 ? 'run' : 'ready', slideTime,
          { facing: slideFrom ? (BASES[to][0] < slideFrom[0] ? -1 : 1) :
            next[0] < BASES[base][0] ? -1 : 1, marker: markFoot && from === movingFrom ? 'foot' : null });
        if (marker) foot = marker;
      }
      return foot;
    }

    drawPickoff(ctx) {
      const s = this.fieldScene;
      const base = BASES[s.from];
      const next = BASES[s.from + 1];
      const mound = [480, 341];
      const t = clamp(this.elapsed / s.returnTime, 0, 1);
      const lead = (.12 + s.target * .04) * (s.returnAt == null ? 1 : 1 - clamp((this.elapsed - s.returnAt) / 185, 0, 1));
      ctx.save();
      this.fieldFrame(ctx, base, 1.3);
      const runner = this.context.runners?.find(player => player.id === this.context.game.bases[s.from - 1]);
      const position = s.from === 1 ? '1B' : '2B';
      const receiver = this.context.fielders?.find(player => player.pos === position);
      const cover = clamp(this.elapsed / (s.returnTime * .75), 0, 1);
      const [x, y] = Sim.FIELD_POSITIONS[position];
      const [fx, fy] = fieldScreen({ x, y }, this.context.park?.stadium);
      this.fieldPlayer(ctx, runner, [mix(base[0], next[0], lead), mix(base[1], next[1], lead)], 'bat',
        s.returnAt == null ? 'ready' : lead < .1 ? 'slide_head' : 'run', this.elapsed - (s.returnAt || 0));
      this.fieldPlayer(ctx, receiver, [mix(fx, base[0] + 11, cover), mix(fy, base[1] + 5, cover)], 'field',
        t >= .8 ? 'tag' : cover < 1 ? 'run' : 'ready', t >= .8 ? 290 + (this.elapsed - s.returnTime) : this.elapsed,
        { facing: s.from === 1 ? -1 : 1, position });
      this.fieldPlayer(ctx, this.context.pitcher, mound, 'field', 'throw', this.elapsed);
      FieldView.baseball(ctx, mound, [base[0], base[1] - 10], t, 20, true);
      ctx.restore();
    }

    drawDirectField(ctx, scene, sequence, time = this.elapsed, replay = false) {
      const park = this.context.park?.stadium;
      const landing = fieldScreen(scene.ball.landing, park);
      const where = fieldScreen(scene.position, park);
      const target = sequence?.target && BASES[sequence.target];
      const throwing = !sequence && this.phase === 'fieldThrow';
      const catching = !sequence && this.phase === 'fieldCatch';
      const step = scene.selected.catchTime;
      const flight = clamp(time / (catching ? step : 500), 0, 1);
      const closeUp = sequence?.close && time >= sequence.release + 150;
      const focus = target || (throwing ? [480, 346] : landing);
      const cut = sequence?.cut;
      const race = cut?.race && time >= cut.start;
      const zoom = cut ? FieldView.cutZoom(time, cut.start, FIELD_CUT_RAMP, cut.until, sequence.end, cut.race ? 1.72 : 1.25) :
        sequence && time > sequence.end - 100 ? 1 : closeUp ? 1.85 :
        target || throwing ? 1.24 : 1 + .5 * FieldView.ease((time + (sequence ? 560 : 0)) / 590);
      ctx.save();
      this.fieldFrame(ctx, focus, zoom, throwing || Boolean(cut));
      const jump = !scene.dive && scene.catchResult?.caught && scene.ball.type !== 'grounder' && scene.ball.contest !== 'none';
      const pose = scene.dive && (target ? time < sequence.release - 80 : sequence || time < 220) ? 'dive' :
        jump && (target ? time < sequence.release - 55 : time < 315) ? 'jump_catch' :
        throwing || (target && time < sequence.release) ? 'throw' :
        target && time < sequence.release + 150 ? 'follow' : !sequence ? 'run' : 'ready';
      const poseTime = pose === 'dive' || pose === 'jump_catch' ? 120 + time * 1.65 :
        throwing && pose === 'throw' ? 140 : target && pose === 'throw' ? time * 300 / sequence.release :
          pose === 'follow' ? time - sequence.release : time;
      const receiverPos = target && (sequence.target === 2 && scene.selected.pos === '2B' ? 'SS' :
        ['1B', '2B', '3B', 'C'][sequence.target - 1]);
      const tag = (sequence?.close || race) && time >= sequence.ballTime - 110;
      const receiver = target && { pos: receiverPos, point: [target[0] + 10, target[1] + 6],
        pose: tag ? 'tag' : null, time: tag ? 290 + time - sequence.ballTime : time,
        facing: -1, marker: race ? 'glove' : null };
      const cutoff = scene.relay && target && {
        pos: receiverPos === '2B' || where[0] < 480 ? 'SS' : '2B', point: [mix(where[0], target[0], .57), mix(where[1], target[1], .57)],
        pose: time >= mix(sequence.release, sequence.ballTime, .56) ? 'throw' : null
      };
      let glove = this.paintFielders(ctx, scene, where, pose, time, (target || landing)[0] >= where[0] ? 1 : -1, true, receiver, cutoff, poseTime);
      if (receiver && (receiverPos === 'C' || receiverPos === scene.selected.pos)) {
        const reserve = scene.options.fielders?.find(player => player.pos === (receiverPos === 'C' ? 'C' : 'P')) || scene.options.pitcher;
        glove = this.fieldPlayer(ctx, reserve, receiver.point, 'field', receiver.pose || 'ready', receiver.time,
          { facing: -1, marker: receiver.marker });
      }
      const preview = scene.preview;
      const foot = this.paintRunners(ctx, scene, time, {
        sequence, play: sequence?.play || (sequence && this.transition?.play) || preview,
        amount: throwing ? .44 : catching ? .44 * flight : sequence ? clamp(time / 650, .44, 1) : flight,
        waiting: !target, markFoot: Boolean(race)
      });
      if (catching) {
        const windowOpen = Math.abs(time - step) <= Fielding.catchWindow(scene.ball, scene.selected.direct);
        ctx.beginPath();
        ctx.arc(...landing, 8 + 27 * (1 - flight), 0, Math.PI * 2);
        ctx.strokeStyle = windowOpen ? '#fff19d' : '#bfe9ff';
        ctx.fillStyle = '#0c233460';
        ctx.lineWidth = 2.6;
        ctx.fill();
        ctx.stroke();
        FieldView.baseball(ctx, BASES[0], landing, flight, scene.ball.type === 'grounder' ? 15 : 102);
      } else if (target) {
        const origin = [where[0], where[1] - 17];
        const progress = clamp((time - sequence.release) / (sequence.ballTime - sequence.release), 0, 1);
        if (sequence.close && closeUp) {
          ctx.beginPath();
          ctx.ellipse(...target, 19, 11, 0, 0, Math.PI * 2);
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ffdd8ba8';
          ctx.stroke();
        }
        if (race && glove) FieldView.marker(ctx, glove, 11, '#ffce80');
        if (race && foot) FieldView.marker(ctx, foot, 9, '#81f5e1');
        if (race || time < sequence.ballTime + 75) {
          const relaySpot = cutoff && [cutoff.point[0], cutoff.point[1] - 14];
          const destination = glove || target;
          if (!relaySpot) FieldView.baseball(ctx, origin, destination, progress, 42, true, race);
          else if (progress < .56) FieldView.baseball(ctx, origin, relaySpot, progress / .56, 30, true, race);
          else FieldView.baseball(ctx, relaySpot, destination, (progress - .56) / .44, 20, true, race);
        }
      } else if (!throwing && !sequence) {
        FieldView.baseball(ctx, BASES[0], landing, flight, scene.ball.type === 'grounder' ? 13 : 82);
        for (const { at } of flight >= 1 ? scene.runners || [] : []) {
          const [x, y] = BASES[at];
          circle(ctx, x, y - 23, 13, '#192c49');
          ctx.fillStyle = '#fff0b3';
          ctx.font = 'bold 19px system-ui';
          ctx.textAlign = 'center';
          ctx.fillText('↑', x, y - 16);
        }
      }
      ctx.restore();
      if (!sequence) return;
      if (sequence.result.greatPlay && time < 250 && !reducedMotion?.matches) {
        ctx.fillStyle = 'rgba(255,242,183,' + (.27 * Math.max(0, 1 - time / 250)) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (replay ? time < sequence.callTime : !sequence.called) return;
      const { result, safe, close } = sequence;
      if (cut?.race) {
        const margin = result.closePlay.margin;
        const ms = Math.round(Math.abs(margin) * 1000);
        const runnerFirst = margin < 0;
        const detail = ms ? (runnerFirst === safe ? '' : '예상 · ') +
          (runnerFirst ? '주자 ' : '송구 ') + ms + 'ms 빨랐음' : '동시 도착';
        FieldView.raceCall(ctx, safe, detail);
        return;
      }
      const label = scene.relay && !scene.runnerAttempt && target ? '중계 송구' :
        cut?.kind === 'diveCatch' || (result.greatPlay && !target) ? '호수비!' :
        result.kind === 'doublePlay' ? '병살!' : target ? (safe ? '세이프!' : '아웃!') :
        Rules.LABELS[result.kind];
      const detail = close ? (Math.abs(result.closePlay.margin) * 1000).toFixed(0) + ' ms 차이' : '';
      FieldView.stamp(ctx, label, detail, safe ? '#a6f4dd' : '#ffdb82', time - sequence.callTime, reducedMotion?.matches);
    }

    drawAutomaticField(ctx) {
      const scene = this.autoField;
      const { play } = this.transition;
      const park = this.context.park?.stadium;
      const landing = fieldScreen(scene.ball.landing, park);
      const elapsed = this.elapsed;
      const flight = clamp(elapsed / 620, 0, 1);
      const end = play.kind === 'doublePlay' ? 2 : 1;
      const ground = ['groundOut', 'doublePlay', 'sacrificeBunt'].includes(play.kind);
      const target = ground && elapsed >= 620 ? BASES[end] : landing;
      const position = scene.selected.point;
      const where = fieldScreen({
        x: mix(position.x, scene.ball.landing.x, flight),
        y: mix(position.y, scene.ball.landing.y, flight)
      }, park);
      ctx.save();
      this.fieldFrame(ctx, target, 1 + .23 * Math.sin(Math.PI * clamp(elapsed / 1440, 0, 1)));
      this.paintFielders(ctx, scene, where, ground && elapsed >= 620 ? 'throw' : flight < 1 ? 'run' : 'ready', elapsed, target[0] >= where[0] ? 1 : -1, false);
      this.paintRunners(ctx, scene, elapsed, { play, amount: clamp(elapsed / 1020, 0, 1) });
      if (elapsed < 650) FieldView.baseball(ctx, BASES[0], landing, flight, scene.ball.type === 'grounder' ? 16 : 88);
      else if (ground && elapsed < 1090) FieldView.baseball(ctx, [where[0], where[1] - 14], target,
        clamp((elapsed - 650) / 390, 0, 1), 32, true);
      ctx.restore();
      if (this.revealed) this.drawCall(ctx);
    }

    drawField(ctx, elapsed = this.elapsed) {
      const { play, previous, result } = this.transition;
      const homeRun = play.kind === 'homeRun';
      const duration = homeRun ? 2430 : 1440;
      const t = clamp(elapsed / duration, 0, 1);
      const fenceAge = elapsed - FENCE_TIME;
      const stampDuration = this.homeRuns === 1 ? 620 : 320;
      const stamp = homeRun && fenceAge >= 0 && fenceAge < stampDuration;
      const punch = stamp && !reducedMotion?.matches ? Math.max(0, 1 - fenceAge / 230) : 0;
      const spray = Number.isFinite(result.spray) ? result.spray / 45 :
        clamp((result.quality || 0.5) * 2 - 1 + this.pitch.x, -1, 1);
      ctx.save();
      if (homeRun) {
        const follow = Math.sin(Math.PI * clamp(t * 1.1, 0, 1));
        ctx.translate(-spray * 75 * follow, 50 * follow);
        ctx.translate(480, 250);
        const zoom = 1 + 0.16 * follow + 0.07 * punch;
        ctx.scale(zoom, zoom);
        ctx.translate(-480, -250);
      }
      this.drawTop(ctx);
      const distance = { groundOut: 120, doublePlay: 106, single: 220, double: 305, triple: 346,
        flyOut: 296, sacrificeFly: 320, sacrificeBunt: 68, homeRun: 435 }[play.kind] || 185;
      const hitKey = this.context.attack ? this.activeSkill?.fx : null;
      const tx = 480 + spray * Math.min(181, distance * 0.59);
      const ty = BASES[0][1] - distance + Math.abs(spray) * 39;
      const defense = FIELDERS.reduce((best, position) =>
        Math.hypot(position[0] - tx, position[1] - ty) < Math.hypot(best[0] - tx, best[1] - ty) ? position : best);
      const fieldProgress = clamp(elapsed / (homeRun ? 1600 : 940), 0, 1);
      const animated = FieldView.usesAnimation();
      FIELDERS.forEach((position, i) => {
        const moves = position === defense && !homeRun;
        const amount = moves ? Math.min(0.92, fieldProgress) : 0;
        const x = mix(position[0], tx, amount);
        const y = mix(position[1], ty, amount);
        if (animated) {
          const pos = FIELD_POSITIONS[i];
          const player = pos === 'P' ? this.context.pitcher : this.context.fielders?.find(member => member.pos === pos);
          this.fieldPlayer(ctx, player, [x, y], 'field', moves && amount < .9 ? 'run' : 'ready', elapsed,
            { position: pos, size: .76, facing: tx < x ? -1 : 1 });
        } else {
          circle(ctx, x, y + 1, 10, '#112332ee');
          circle(ctx, x, y, 6.6, this.context.pitchColor);
        }
      });
      previous.bases.forEach((runner, index) => {
        if (runner !== null && !play.actions.some(action => action.from === index + 1)) {
          if (animated) this.fieldPlayer(ctx, this.context.runners?.find(member => member.id === runner), BASES[index + 1], 'bat', 'ready', 0);
          else this.drawRunner(ctx, ...BASES[index + 1], false);
        }
      });
      for (const action of play.actions) {
        if (action.to === null && t > 0.53) continue;
        const to = action.to ?? Math.min(action.from + 1, 4);
        const speed = hitKey === 'bolt' ? 1.5 : 1.12;
        const total = to - action.from;
        const traveled = action.from + clamp((elapsed / (homeRun ? 1450 : 1150) - 0.09) * speed, 0, 1) * total;
        const floor = Math.min(3, Math.floor(traveled));
        const fraction = traveled - floor;
        const spot = [mix(BASES[floor][0], BASES[floor + 1][0], fraction), mix(BASES[floor][1], BASES[floor + 1][1], fraction)];
        if (animated) {
          const player = action.from ? this.context.runners?.find(member => member.id === action.runner) : this.context.batter;
          this.fieldPlayer(ctx, player, spot, 'bat', homeRun ? 'hr_trot' : fraction ? 'run' : 'ready', elapsed,
            { facing: BASES[floor + 1][0] < BASES[floor][0] ? -1 : 1 });
        } else this.drawRunner(ctx, ...spot, hitKey === 'bolt');
      }

      if (!play.actions.some(action => action.from === 0) && t < 0.83 && ['groundOut', 'doublePlay'].includes(play.kind)) {
        const progress = clamp(t * 1.2, 0, 1);
        const spot = [mix(BASES[0][0], BASES[1][0], progress), mix(BASES[0][1], BASES[1][1], progress)];
        if (FieldView.usesSD?.()) this.fieldPlayer(ctx, this.context.batter, spot, 'bat', 'run', elapsed);
        else this.drawRunner(ctx, ...spot, false);
      }
      const move = homeRun ? fieldProgress ** 1.14 : 1 - (1 - fieldProgress) ** 1.55;
      const arc = Math.sin(Math.PI * move) * (distance > 250 ? 78 : 18);
      const bx = mix(480, tx, move);
      const by = mix(BASES[0][1], ty, move) - arc;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - t) * 3);
      const color = palette[hitKey] || (homeRun ? '#ffd365' : '#f5efbf');
      const track = Array.from({ length: 15 }, (_, index) => {
        const p = move * index / 14;
        return [mix(480, tx, p), mix(BASES[0][1], ty, p) - Math.sin(Math.PI * p) * (distance > 250 ? 78 : 18)];
      });
      if (homeRun) {
        ctx.shadowColor = '#ffb550';
        ctx.shadowBlur = 17;
      }
      path(ctx, track, hitKey === 'blaze' ? '#ff773e' : color, hitKey === 'blaze' ? 7 : homeRun ? 4.5 : 2);
      if (hitKey === 'blaze' && move < 1) {
        circle(ctx, bx, by, 13, '#ff772a80');
        circle(ctx, bx, by, 8, '#ffb045');
      } else if (hitKey === 'wind' || hitKey === 'sniper') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, by, hitKey === 'wind' ? 22 : 12, 7, -0.7, 0, Math.PI * 2);
        ctx.stroke();
      }
      ball(ctx, bx, by, homeRun ? 7 : 4.8, 1, color);
      ctx.restore();
      ctx.restore();
      if (stamp) {
        ctx.save();
        const flash = Math.max(0, 1 - fenceAge / 145);
        ctx.fillStyle = '#fff0c2';
        ctx.globalAlpha = flash * (reducedMotion?.matches ? .13 : .37);
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = Math.min(1, (stampDuration - fenceAge) / 125);
        ctx.translate(480, 128);
        ctx.rotate(-0.075);
        ctx.scale(1 + punch * .23, 1 + punch * .23);
        ctx.translate(-480, -113);
        this.drawCall(ctx, true);
        ctx.restore();
      }
      if (!homeRun && this.revealed) this.drawCall(ctx);
    }

    drawRunner(ctx, x, y, bolt) {
      if (bolt) path(ctx, [[x - 15, y + 6], [x - 4, y + 1], [x - 8, y - 3], [x + 4, y - 6]], palette.bolt, 3);
      circle(ctx, x, y, 9, '#142435');
      circle(ctx, x, y, 6.8, this.context.batColor);
      circle(ctx, x - 1.6, y - 1.6, 2.0, '#fff5d5');
    }

    drawDiamond(ctx) {
      ctx.fillStyle = '#347851';
      ctx.beginPath();
      ctx.moveTo(480, 503);
      ctx.ellipse(480, 293, 230, 248, 0, Math.PI * 0.87, Math.PI * 2.13);
      ctx.closePath();
      ctx.fill();
      path(ctx, [BASES[0], BASES[1], BASES[2], BASES[3], BASES[0]], '#a76e50');
      path(ctx, [BASES[0], BASES[1], BASES[2], BASES[3], BASES[0]], '#f1d6aa', 3);
      for (const [x, y] of BASES.slice(0, 4)) {
        path(ctx, [[x, y - 7], [x + 7, y], [x, y + 7], [x - 7, y]], '#fff4d7');
      }
    }

    drawCall(ctx, stamp = false) {
      const { play, result } = this.transition;
      const homeRun = play.kind === 'homeRun';
      const emphasis = homeRun || result.just;
      const tone = emphasis || play.runs ? '#ffdc80' : '#fff8e5';
      const label = result.infieldHit ? '내야 안타' : Rules.LABELS[play.kind];
      const large = result.greatPlay ? '호수비!' : result.closePlay ? (result.closePlay.out ? '아웃!' : '세이프!') :
        homeRun ? '홈런!' : play.kind === 'strikeout' ? '삼진!' : label;
      const secondary = [homeRun ? '추정 비거리 ' + Sim.homeRunDistance(result, this.pitch) + ' m' : '', result.just ? '저스트 미트' : '', play.runs ? '+' + play.runs + ' 득점' : ''].filter(Boolean).join('  ·  ');
      ctx.save();
      ctx.textAlign = 'center';
      if (play.kind === 'strikeout') {
        const slam = Math.max(0, 1 - (this.elapsed - 54) / 135) ** 2;
        ctx.translate(480, 97);
        ctx.rotate(-0.075);
        ctx.scale(1.10 + slam * 0.42, 1 + slam * 0.42);
        ctx.translate(-480, -97);
      }
      ctx.font = '950 ' + (stamp ? 96 : homeRun ? 82 : emphasis ? 60 : 45) + 'px system-ui, sans-serif';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#10192cef';
      ctx.lineWidth = 10;
      ctx.strokeText(large, 480, 113);
      ctx.fillStyle = tone;
      ctx.fillText(large, 480, 113);
      if (secondary && !stamp) {
        ctx.font = '900 24px system-ui, sans-serif';
        ctx.lineWidth = 6;
        ctx.strokeText(secondary, 480, 148);
        ctx.fillText(secondary, 480, 148);
      }
      ctx.restore();
    }

    drawShotFeedback(ctx, onField) {
      const { aim, actual, radius, timingLabel, aimLabel, tip, simple } = this.shotFeedback;
      const zone = this.activeZone();
      const { clientWidth, parentElement } = this.canvas;
      const inset = clientWidth ? Math.max(0, (1 - parentElement.clientWidth / clientWidth) * W / 2) : 0;
      const ax = zone.x + aim.x * zone.scale;
      const ay = zone.y + aim.y * zone.scale;
      const dx = actual.x - aim.x;
      const dy = actual.y - aim.y;
      const cardWidth = Math.min(onField ? 364 : 320, W - inset * 2 - 16);
      const half = cardWidth / 2;
      const cx = onField ? W / 2 : clamp(ax, inset + half + 8, W - inset - half - 8);
      const height = simple ? tip ? 76 : 48 : tip ? 106 : timingLabel ? 76 : 56;
      const top = onField ? (this.fieldFinish?.cut?.race ? 194 : 68) :
        clamp(ay - radius * zone.scale - height - 14, 90, 401);
      ctx.save();
      if (onField || timingLabel) {
        ctx.fillStyle = '#101c2df2';
        ctx.beginPath();
        ctx.roundRect(cx - half, top, cardWidth, height, 10);
        ctx.fill();
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        const x = cx - half + (onField && !simple ? 85 : 14);
        const maxText = cx + half - x - 12;
        ctx.fillStyle = '#ffe09c';
        ctx.font = '850 27px system-ui, sans-serif';
        ctx.fillText(timingLabel || '제구 위치', x, top + (timingLabel ? 21 : 29), maxText);
        if (timingLabel) {
          ctx.fillStyle = '#fff6e5';
          ctx.font = '750 24px system-ui, sans-serif';
          if (!simple) ctx.fillText(aimLabel, x, top + 53, maxText);
          if (tip) {
            ctx.fillStyle = '#a6f4dd';
            ctx.fillText(tip, x, top + (simple ? 53 : 84), maxText);
          }
        }
      }
      if (simple) {
        ctx.restore();
        return;
      }
      const origin = onField ? [cx - half + 43, top + (timingLabel ? 38 : 28)] : [ax, ay];
      const scale = onField ? 28 / Math.max(radius, Math.hypot(dx, dy), .01) : zone.scale;
      const dot = [origin[0] + dx * scale, origin[1] + dy * scale];
      FieldView.marker(ctx, origin, radius * scale, '#ffdf83');
      path(ctx, [origin, dot], '#8cf1e0', 2);
      circle(ctx, ...dot, onField ? 6 : 9, '#102236');
      circle(ctx, ...dot, onField ? 4 : 6, '#8cf1e0');
      ctx.restore();
    }

    drawFeedback(ctx) {
      const { label, progress } = this.swingFeedback;
      const timing = clamp((progress - 1) / .22, -1, 1);
      ctx.save();
      ctx.font = '850 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#10192ce8';
      ctx.beginPath();
      ctx.roundRect(390, 437, 180, 59, 8);
      ctx.fill();
      ctx.fillStyle = label === '정확!' ? '#ffe08a' : '#fff5de';
      ctx.fillText(label, 480, 464);
      ctx.fillStyle = '#53647d';
      ctx.fillRect(425, 477, 110, 4);
      ctx.fillStyle = '#ffdc80';
      ctx.fillRect(476, 475, 8, 8);
      circle(ctx, 480 + timing * 55, 479, 4, '#fff8e5');
      ctx.restore();
    }
  }

  window.AtBat = AtBat;
})();
