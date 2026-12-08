(function () {
  'use strict';
  const configs = {
    mg_batting_cage: ['배팅 케이지 타이밍', 10, 2400, '홈존에 공이 닿을 때 스윙하세요. 연속 정타에 콤보 보너스가 붙습니다.'],
    mg_pitch_target: ['9분할 과녁 빙고', 10, 2400, '게이지가 금색일 때 과녁을 누르세요. 방향키로 조준하고 Space로 던질 수도 있습니다.'],
    mg_base_dash: ['주루 반응 대시', 5, 5000, '투구에 출발해 2루 직전에 슬라이딩하세요. 견제에는 1루에서 기다리세요.']
  };
  const bingo = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const ink = '#fff3d4';

  const LAYOUTS = {
    landscape: {
      portrait: false,
      w: 624,
      h: 294,
      // Pitch target
      targetX: 312,
      targetY: 23,
      cell: 60,
      stride: 62,
      pitcherX: 136,
      pitcherY: 248,
      pitcherScale: 1.55,
      pitchReleaseX: 168,
      pitchReleaseY: 155,
      gaugeX: 200,
      gaugeY: 245,
      gaugeW: 340,
      gaugeH: 12,
      needleH: 22,
      bingoLabelX: 544,
      bingoLabelY: 232,
      // Base dash
      runPitcherX: 312,
      runPitcherY: 128,
      runPitcherScale: 1.22,
      runBallStartX: 312,
      runBallStartY: 103,
      runPickoffDx: -207,
      runPickoffDy: 112,
      runPitchDx: 275,
      runPitchDy: 18,
      base1X: 89,
      base2X: 510,
      baseY: 233,
      baseW: 27,
      baseH: 11,
      runnerStartX: 107,
      runnerSpan: 421,
      runnerY: 237,
      runnerScale: 1.48,
      slideBurstX: 454,
      slideBurstY: 234,
      cueY: 29,
      // Batting cage
      batPitcherX: 119,
      batPitcherY: 202,
      batPitcherScale: 1.25,
      batterX: 498,
      batterY: 250,
      batterScale: 1.75,
      zoneX: 435,
      zoneY: 157,
      zoneRx: 24,
      zoneRy: 29,
      batReleaseX: 143,
      batReleaseY: 121,
      batBreakAmp: 48,
      batTitleY: 29,
      batComboY: 267
    },
    portrait: {
      portrait: true,
      w: 624,
      h: 820,
      // Pitch target: 3x3 grid up top, timing gauge below, pitcher on mound cleanly underneath (zero occlusion)
      targetX: 147,
      targetY: 96,
      cell: 104,
      stride: 112,
      pitcherX: 198,
      pitcherY: 774,
      pitcherScale: 2.08,
      pitchReleaseX: 244,
      pitchReleaseY: 636,
      gaugeX: 72,
      gaugeY: 492,
      gaugeW: 480,
      gaugeH: 22,
      needleH: 38,
      bingoLabelX: 312,
      bingoLabelY: 48,
      // Base dash: tall infield diamond + wide basepath + prominent pitcher & runner
      runPitcherX: 312,
      runPitcherY: 360,
      runPitcherScale: 1.88,
      runBallStartX: 312,
      runBallStartY: 268,
      runPickoffDx: -214,
      runPickoffDy: 356,
      runPitchDx: 282,
      runPitchDy: 34,
      base1X: 72,
      base2X: 514,
      baseY: 648,
      baseW: 38,
      baseH: 15,
      runnerStartX: 96,
      runnerSpan: 432,
      runnerY: 656,
      runnerScale: 2.16,
      slideBurstX: 468,
      slideBurstY: 648,
      cueY: 62,
      // Batting cage: elevated mound to lower-right batter box diagonal pitch lane
      batPitcherX: 156,
      batPitcherY: 416,
      batPitcherScale: 1.68,
      batterX: 486,
      batterY: 722,
      batterScale: 2.32,
      zoneX: 364,
      zoneY: 586,
      zoneRx: 36,
      zoneRy: 42,
      batReleaseX: 192,
      batReleaseY: 308,
      batBreakAmp: 72,
      batTitleY: 58,
      batComboY: 782
    }
  };

  function isPortraitMobile() {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 600 && window.innerHeight > window.innerWidth;
  }

  function currentLayout() {
    return isPortraitMobile() ? LAYOUTS.portrait : LAYOUTS.landscape;
  }

  function targetCell(layout, i) {
    return [
      layout.targetX + (i % 3) * layout.stride,
      layout.targetY + Math.floor(i / 3) * layout.stride
    ];
  }

  function rect(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function text(ctx, message, x, y, color = ink) {
    ctx.fillStyle = color;
    ctx.fillText(message, x, y);
  }

  function line(ctx, color, width, points) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.stroke();
  }

  function pill(ctx, label, x, y, bg, border, color, fontSize = 22) {
    ctx.save();
    ctx.font = `bold ${fontSize}px system-ui`;
    const padX = 20;
    const tw = ctx.measureText(label).width;
    const pw = tw + padX * 2;
    const ph = fontSize + 18;
    const rx = x - pw / 2;
    const ry = y - ph / 2;
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pw, ph, ph / 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 1);
    ctx.restore();
  }

  function park(ctx, layout, mode) {
    const { w, h, portrait } = layout;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#132844');
    sky.addColorStop(0.55, '#1e3c54');
    sky.addColorStop(1, '#375852');
    rect(ctx, sky, 0, 0, w, h);

    if (!portrait) {
      if (mode === 'run') {
        rect(ctx, '#235840', 0, 110, 624, 184);
        for (let x = -170; x < 624; x += 83) line(ctx, '#29664a', 34, [[x, 294], [x + 250, 110]]);
        rect(ctx, '#a7724b', 0, 175, 624, 90);
        line(ctx, '#eddbab', 2, [[0, 251], [624, 251]]);
        rect(ctx, '#8f6041', 256, 117, 119, 21);
        rect(ctx, '#e6d8b7', 302, 120, 20, 4);
        return;
      }
      rect(ctx, '#15283e', 0, 54, 624, 153);
      for (let x = 12; x < 624; x += 26) line(ctx, '#46647855', 1, [[x, 55], [x, 207]]);
      for (let y = 55; y < 208; y += 18) line(ctx, '#46647855', 1, [[0, y], [624, y]]);
      rect(ctx, '#265649', 0, 207, 624, 87);
      line(ctx, '#d0bd91', 2, [[50, 294], [108, 210], [516, 210], [574, 294]]);
      return;
    }

    // Portrait mobile backdrops (624 x 760)
    // Stadium floodlight glow in upper sky
    const gL = ctx.createRadialGradient(110, 40, 8, 110, 60, 190);
    gL.addColorStop(0, 'rgba(190, 232, 255, 0.22)');
    gL.addColorStop(1, 'rgba(190, 232, 255, 0)');
    rect(ctx, gL, 0, 0, 310, 260);
    const gR = ctx.createRadialGradient(514, 40, 8, 514, 60, 190);
    gR.addColorStop(0, 'rgba(255, 224, 150, 0.2)');
    gR.addColorStop(1, 'rgba(255, 224, 150, 0)');
    rect(ctx, gR, 310, 0, 314, 260);

    if (mode === 'run') {
      // Distant stadium wall & outfield seats silhouette
      rect(ctx, '#12253b', 0, 118, w, 68);
      line(ctx, '#f2ca7e55', 3, [[0, 184], [w, 184]]);
      // Infield grass with diagonal mow stripes
      rect(ctx, '#225941', 0, 186, w, h - 186);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 186, w, h - 186);
      ctx.clip();
      for (let x = -220; x < w + 240; x += 96) {
        line(ctx, '#2b6a4d', 44, [[x, h], [x + 320, 186]]);
      }
      ctx.restore();
      // Pitcher's mound
      ctx.fillStyle = '#926142';
      ctx.beginPath();
      ctx.ellipse(312, 364, 102, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, '#efe1be', 294, 354, 36, 7);
      // Clay basepath from 1B to 2B
      rect(ctx, '#a7724b', 0, 536, w, 170);
      rect(ctx, '#97633f', 0, 536, w, 10);
      line(ctx, '#f1e1b6', 3, [[0, 682], [w, 682]]);
      // Slide zone guide before 2B
      ctx.save();
      ctx.fillStyle = 'rgba(255, 214, 112, 0.14)';
      ctx.strokeStyle = 'rgba(255, 214, 112, 0.48)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.roundRect(410, 560, 92, 108, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (mode === 'pitch') {
      // Backstop net framing upper 3x3 target zone
      rect(ctx, '#13253a', 0, 74, w, 378);
      for (let x = 16; x < w; x += 28) line(ctx, '#46647844', 1, [[x, 74], [x, 452]]);
      for (let y = 74; y < 452; y += 26) line(ctx, '#46647844', 1, [[0, y], [w, y]]);
      line(ctx, '#688ea655', 2, [[0, 452], [w, 452]]);
      // Turf & pitcher's mound below the timing gauge
      rect(ctx, '#235546', 0, 452, w, h - 452);
      line(ctx, '#d4c29577', 2, [[42, h], [126, 452], [498, 452], [582, h]]);
      ctx.fillStyle = '#976443';
      ctx.beginPath();
      ctx.ellipse(214, 772, 132, 32, 0, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, '#efe1be', 186, 768, 42, 7);
      return;
    }

    // Portrait batting cage backdrop
    rect(ctx, '#13253a', 0, 84, w, 444);
    for (let x = 16; x < w; x += 28) line(ctx, '#46647848', 1, [[x, 84], [x, 528]]);
    for (let y = 84; y < 528; y += 26) line(ctx, '#46647848', 1, [[0, y], [w, y]]);
    rect(ctx, '#255648', 0, 528, w, h - 528);
    // Perspective batting cage turf lines & batter's box
    line(ctx, '#d6c499', 2.5, [[32, h], [110, 528], [514, 528], [592, h]]);
    // Mound patch on upper left turf
    ctx.fillStyle = '#946242';
    ctx.beginPath();
    ctx.ellipse(156, 420, 70, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    // Home plate & batter's box mat
    rect(ctx, '#8e5e3f', 292, 686, 266, 66);
    ctx.strokeStyle = '#efe0b8aa';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(422, 692, 122, 54);
    ctx.fillStyle = '#fff5dc';
    ctx.beginPath();
    ctx.moveTo(342, 706);
    ctx.lineTo(386, 706);
    ctx.lineTo(386, 720);
    ctx.lineTo(364, 732);
    ctx.lineTo(342, 720);
    ctx.closePath();
    ctx.fill();
  }

  function player(ctx, move, time, x, y, scale, facing, color, fallback, tool) {
    if (window.Anim) {
      Anim.draw(ctx, Anim.pose(move, clamp(time), { facing, tool }), {
        x, y, scale, facing, colors: [color, '#ffdf9a'], number: 18, shadow: true
      });
      return;
    }
    const image = GameFX.asset('img/sprites/' + fallback + '.png');
    if (!image) return;
    const height = scale * 78;
    const width = height * image.naturalWidth / image.naturalHeight;
    ctx.drawImage(image, x - width / 2, y - height, width, height);
  }

  function baseball(ctx, x, y, size, tail = []) {
    if (tail.length) line(ctx, '#f5df8b88', size * .7, [...tail, [x, y]]);
    GameFX.circle(ctx, x, y, size, '#fff4da');
    ctx.beginPath();
    ctx.strokeStyle = '#bc685b';
    ctx.lineWidth = Math.max(1, size / 4);
    ctx.arc(x + size * .2, y, size * .61, -1.75, 1.75);
    ctx.stroke();
  }

  function render(id, seed, best, done) {
    const [title, rounds, interval, instructions] = configs[id];
    const host = document.createElement('section');
    host.className = 'story-panel story-mini';
    const heading = document.createElement('h1');
    heading.textContent = title;
    const help = document.createElement('p');
    help.textContent = instructions;
    const display = document.createElement('p');
    display.className = 'story-mini-status';
    const canvas = document.createElement('canvas');
    let layout = currentLayout();
    canvas.width = layout.w;
    canvas.height = layout.h;
    canvas.dataset.layout = layout.portrait ? 'portrait' : 'landscape';
    canvas.style.setProperty('--mini-ratio', (layout.w / layout.h).toFixed(4));
    canvas.setAttribute('aria-label', title + ' 경기 화면');
    if (id === 'mg_pitch_target') canvas.className = 'story-mini-target';
    const controls = document.createElement('div');
    controls.className = 'story-options';
    const act = document.createElement('button');
    act.type = 'button';
    act.id = 'story-mini-action';
    act.className = 'button primary';
    act.textContent = '시작';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'button subtle';
    back.textContent = '훈련 마치기';

    const random = Sim.seededRandom(seed);
    const pitches = Array.from({ length: rounds }, () => {
      const breaking = random() < .42;
      return {
        breaking,
        arrival: (breaking ? 1770 : 1530) + Math.floor(random() * 141) - 70,
        gold: Math.floor(random() * 9)
      };
    });
    const pickoffs = pitches.map(() => random());
    const cutoff = [...pickoffs].sort((a, b) => a - b)[1];
    const signals = pitches.map((_, i) => ({ tick: 1050 + Math.floor(random() * 950), pickoff: pickoffs[i] <= cutoff }));
    const fx = new GameFX.Effects();
    const bins = new Set();
    const lines = new Set();
    const pitch = id === 'mg_pitch_target';
    const run = id === 'mg_base_dash';
    const mode = pitch ? 'pitch' : run ? 'run' : 'bat';
    let chosen = 4, start = 0, used = -1, score = 0, combo = 0, finished = false, feedback = '';
    let previous = -1, swing = null, delivery = null, runner = null, lastPaint = 0;

    function syncLayout() {
      const next = currentLayout();
      if (canvas.width !== next.w || canvas.height !== next.h || layout !== next) {
        layout = next;
        canvas.width = layout.w;
        canvas.height = layout.h;
        canvas.dataset.layout = layout.portrait ? 'portrait' : 'landscape';
        canvas.style.setProperty('--mini-ratio', (layout.w / layout.h).toFixed(4));
      }
      if (pitch) {
        canvas.dataset.targetGrid = `${layout.targetX},${layout.targetY},${layout.cell},${layout.stride}`;
      }
    }
    syncLayout();

    const elapsed = now => start ? Math.max(0, now - start) : 0;
    const gauge = offset => offset % 1300 / 1300;
    function frameInfo(now) {
      const t = elapsed(now);
      return { round: Math.min(rounds - 1, Math.floor(t / interval)), offset: t % interval };
    }

    function nextRound(round) {
      if (round === previous) return;
      if (run && signals[previous]?.pickoff && used !== previous) score += 100;
      runner = null;
      feedback = '';
      previous = round;
    }

    function landPitch(now) {
      if (!delivery || delivery.landed || now < delivery.at + 420) return;
      delivery.landed = true;
      if (!delivery.hit) { feedback = '과녁을 벗어났습니다'; return; }
      if (bins.has(delivery.target)) { feedback = '이미 맞힌 과녁'; return; }
      const [x, y] = targetCell(layout, delivery.target);
      fx.burst(x + layout.cell / 2, y + layout.cell / 2, '#f4db97', 22, .6);
      score += delivery.gold ? 140 : 80;
      bins.add(delivery.target);
      bingo.forEach((row, i) => {
        if (row.every(index => bins.has(index)) && !lines.has(i)) { lines.add(i); score += 150; }
      });
      feedback = '명중 · 빙고 ' + lines.size + '줄';
    }

    function detachListeners() {
      window.removeEventListener('keydown', keys);
      window.removeEventListener('resize', syncLayout);
      window.removeEventListener('orientationchange', syncLayout);
    }

    function conclude(now = performance.now()) {
      if (finished) return;
      landPitch(now);
      finished = true;
      detachListeners();
      done(score, { bingos: lines.size });
    }

    function strike() {
      if (finished) return;
      if (!start) {
        start = performance.now();
        act.textContent = run ? '출발 / 슬라이딩' : pitch ? '투구' : '스윙';
        act.focus();
        return;
      }
      const now = performance.now();
      if (elapsed(now) >= rounds * interval) return conclude(now);
      const { round, offset } = frameInfo(now);
      nextRound(round);
      if (used === round) return;
      if (run) {
        const signal = signals[round];
        if (runner?.at) {
          const error = Math.abs(now - runner.at - 1050);
          if (error <= 145) {
            score += 50;
            runner.slide = now;
            fx.burst(layout.slideBurstX, layout.slideBurstY, '#cfac7c', 18, .5);
            feedback = '슬라이딩 성공';
          } else feedback = '2루 도착';
          used = round;
          return;
        }
        const reaction = offset - signal.tick;
        if (signal.pickoff || reaction < 0 || reaction > 550) {
          feedback = signal.pickoff ? '견제에 걸렸습니다' : '출발 타이밍 실패';
          used = round;
          return;
        }
        score += reaction <= 220 ? 200 : reaction <= 340 ? 130 : 55;
        runner = { at: now };
        feedback = Math.round(reaction) + 'ms · 2루로';
        return;
      }
      used = round;
      if (pitch) {
        landPitch(now);
        delivery = {
          at: now,
          target: chosen,
          hit: Math.abs(gauge(offset) - .68) <= .145,
          gold: round >= 4 && pitches[round].gold === chosen
        };
        feedback = '투구';
        return;
      }
      const diff = Math.abs(offset - pitches[round].arrival);
      swing = { at: now, hit: diff <= 390, fair: diff <= 240 };
      if (diff <= 115) { score += 100 * Math.min(2, 1 + .2 * combo++); feedback = '정타 · ' + combo + '연속'; }
      else {
        score += diff <= 240 ? 60 : diff <= 390 ? 20 : 0;
        combo = 0;
        feedback = diff <= 240 ? '좋은 타격' : diff <= 390 ? '파울' : '헛스윙';
      }
      if (swing.hit) fx.burst(layout.zoneX, layout.zoneY, combo >= 2 ? '#ff963d' : '#ffdf9a', combo >= 2 ? 36 : 12, .7, combo >= 2);
      score = Math.round(score);
    }

    back.onclick = () => conclude();
    act.onclick = strike;
    canvas.onclick = event => {
      syncLayout();
      if (pitch) {
        const bounds = canvas.getBoundingClientRect();
        const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
        const y = (event.clientY - bounds.top) * canvas.height / bounds.height;
        const col = Math.floor((x - layout.targetX) / layout.stride);
        const row = Math.floor((y - layout.targetY) / layout.stride);
        if (col < 0 || col > 2 || row < 0 || row > 2) return;
        const localX = (x - layout.targetX) - col * layout.stride;
        const localY = (y - layout.targetY) - row * layout.stride;
        if (localX > layout.cell || localY > layout.cell) return;
        chosen = row * 3 + col;
      }
      strike();
    };

    function keys(event) {
      if (!host.isConnected) { detachListeners(); return; }
      if (event.repeat || event.target.closest('dialog,input,select')) return;
      if (event.code === 'Space' && event.target !== back) { event.preventDefault(); strike(); }
      if (pitch && event.key.startsWith('Arrow')) {
        event.preventDefault();
        const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
        chosen = clamp(chosen + steps[event.key], 0, 8);
      }
    }
    window.addEventListener('keydown', keys);
    window.addEventListener('resize', syncLayout);
    window.addEventListener('orientationchange', syncLayout);

    const ctx = canvas.getContext('2d');

    function paintPitch(now, round, offset) {
      const flight = delivery ? clamp((now - delivery.at) / 420) : 0;
      const gold = round >= 4 ? pitches[round].gold : -1;
      const { cell, portrait } = layout;

      // Strike-zone frame in portrait mode
      if (portrait) {
        const gridW = layout.stride * 2 + cell;
        ctx.save();
        ctx.fillStyle = 'rgba(8, 17, 32, 0.55)';
        ctx.strokeStyle = 'rgba(180, 214, 240, 0.36)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(layout.targetX - 12, layout.targetY - 12, gridW + 24, gridW + 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Draw 3x3 target grid
      const numFont = portrait ? 'bold 30px system-ui' : 'bold 18px system-ui';
      ctx.font = numFont;
      for (let i = 0; i < 9; i++) {
        const [x, y] = targetCell(layout, i);
        const cx = x + cell / 2;
        const cy = y + cell / 2 + (portrait ? 11 : 7);
        rect(ctx, '#101d31', x, y, cell, cell);
        if (bins.has(i)) {
          text(ctx, '✓', cx, cy, '#72d5b2');
          continue;
        }
        rect(ctx, i === gold ? '#ac7134' : '#294b61', x + 2, y + 2, cell - 4, cell - 4);
        line(ctx, i === chosen ? '#fff0aa' : '#557e87', i === chosen ? (portrait ? 4 : 3) : 1, [
          [x + 2, y + cell - 3], [x + 2, y + 2], [x + cell - 3, y + 2], [x + cell - 3, y + cell - 3], [x + 2, y + cell - 3]
        ]);
        text(ctx, String(i + 1), cx, cy);
      }

      // Pitcher positioned cleanly away from the 3x3 target grid (left in landscape, mound below in portrait)
      player(
        ctx, 'pitch_over', delivery ? clamp(flight + .32) : .05,
        layout.pitcherX, layout.pitcherY, layout.pitcherScale, 1, '#559ebc',
        delivery ? 'pitcher_throw' : 'pitcher_set'
      );

      // Timing gauge bar
      const { gaugeX, gaugeY, gaugeW, gaugeH, needleH } = layout;
      rect(ctx, '#142639', gaugeX, gaugeY, gaugeW, gaugeH);
      rect(ctx, '#f3bf63', gaugeX + gaugeW * .535, gaugeY, gaugeW * .29, gaugeH);
      const needleOffset = (needleH - gaugeH) / 2;
      rect(ctx, ink, gaugeX + gaugeW * gauge(offset) - 2, gaugeY - needleOffset, portrait ? 6 : 4, needleH);

      if (portrait) {
        const inZone = start && gauge(offset) >= .56 && gauge(offset) <= .76;
        pill(
          ctx,
          '빙고 ' + lines.size + '줄 · ' + (inZone ? '지금 투구!' : '과녁을 눌러 투구'),
          layout.bingoLabelX,
          layout.bingoLabelY,
          inZone ? 'rgba(130, 86, 18, 0.88)' : 'rgba(14, 28, 48, 0.85)',
          inZone ? '#ffd87a' : '#557e99',
          inZone ? '#fff6d1' : ink,
          20
        );
        ctx.font = 'bold 16px system-ui';
        text(ctx, 'GOLD 타이밍', gaugeX + gaugeW * .68, gaugeY - 12, '#f7d883');
      } else {
        ctx.font = 'bold 18px system-ui';
        text(ctx, '빙고 ' + lines.size + '줄', layout.bingoLabelX, layout.bingoLabelY);
      }

      // Ball flight to chosen target
      if (delivery) {
        const [x, y] = targetCell(layout, delivery.target);
        const endX = x + cell / 2 + (delivery.hit ? 0 : (portrait ? 92 : 75));
        const endY = y + cell / 2;
        const sx = layout.pitchReleaseX;
        const sy = layout.pitchReleaseY;
        const arc = portrait ? 38 : 29;
        const point = p => [sx + (endX - sx) * p, sy + (endY - sy) * p - Math.sin(p * Math.PI) * arc];
        const ballSize = portrait ? (12 - flight * 4) : 7;
        if (flight < 1) {
          baseball(ctx, ...point(flight), ballSize, [point(Math.max(0, flight - .18)), point(Math.max(0, flight - .07))]);
        }
      }

      canvas.dataset.cue = start && gauge(offset) >= .56 && gauge(offset) <= .76 ? '투구 구간' : '조준';
    }

    function paintRun(now, round, offset) {
      const cue = signals[round];
      const active = start && offset >= cue.tick;
      const motion = clamp((offset - cue.tick + 250) / 700);
      const { portrait } = layout;

      player(
        ctx, cue.pickoff ? 'throw' : 'pitch_over', motion,
        layout.runPitcherX, layout.runPitcherY, layout.runPitcherScale,
        cue.pickoff ? -1 : 1, '#c77862', active ? 'pitcher_throw' : 'pitcher_set'
      );

      // 1B and 2B bags
      rect(ctx, '#fff5db', layout.base1X, layout.baseY, layout.baseW, layout.baseH);
      rect(ctx, '#fff5db', layout.base2X, layout.baseY, layout.baseW, layout.baseH);

      if (portrait) {
        ctx.font = 'bold 20px system-ui';
        text(ctx, '1루', layout.base1X + layout.baseW / 2, 734, '#f4e4bd');
        text(ctx, '2루', layout.base2X + layout.baseW / 2, 734, '#f4e4bd');
        ctx.font = 'bold 18px system-ui';
        text(ctx, '▲ 슬라이딩 존', 456, 774, '#ffd880');
      }

      if (active && motion < 1) {
        const bx = layout.runBallStartX + (cue.pickoff ? layout.runPickoffDx : layout.runPitchDx) * motion;
        const by = layout.runBallStartY + (cue.pickoff ? layout.runPickoffDy : layout.runPitchDy) * motion;
        baseball(ctx, bx, by, portrait ? 8 : 5);
      }

      const traveled = runner ? clamp((now - runner.at) / 1240) : 0;
      const x = layout.runnerStartX + layout.runnerSpan * traveled;
      const sliding = runner?.slide && now - runner.slide < 590;
      const move = sliding ? 'slide_feet' : traveled > 0 && traveled < 1 ? 'run' : 'bat_idle';
      player(
        ctx, move, sliding ? (now - runner.slide) / 590 : runner ? ((now - runner.at) % 315) / 315 : 0,
        x, layout.runnerY, layout.runnerScale, 1, '#518fc1', 'batter_ready', 'none'
      );

      const cueText = !active ? '리드' : cue.pickoff ? '견제 · 대기' : runner ? '2루 앞에서 슬라이딩' : '투구 · 출발';
      canvas.dataset.cue = runner && !runner.slide && now - runner.at >= 1010 ? '슬라이딩' : cueText;

      const cueColor = !active ? ink : cue.pickoff ? '#ffaf97' : '#a3ffcb';
      if (portrait) {
        pill(
          ctx, cueText, layout.w / 2, layout.cueY,
          !active ? 'rgba(14, 28, 48, 0.85)' : cue.pickoff ? 'rgba(116, 30, 38, 0.9)' : 'rgba(16, 78, 56, 0.9)',
          !active ? '#557e99' : cue.pickoff ? '#ff9988' : '#7ef0b8',
          cueColor, 24
        );
      } else {
        text(ctx, cueText, 312, layout.cueY, cueColor);
      }
    }

    function paintBat(now, round, offset) {
      const ball = pitches[round];
      const flight = clamp((offset - 720) / (ball.arrival - 720));
      const anim = swing ? clamp((now - swing.at) / 530) : 1;
      const { portrait } = layout;

      player(
        ctx, 'pitch_over', clamp(offset / 1120),
        layout.batPitcherX, layout.batPitcherY, layout.batPitcherScale, 1,
        '#ae7972', offset > 720 ? 'pitcher_throw' : 'pitcher_set'
      );
      player(
        ctx, anim < 1 ? (swing.hit ? 'swing' : 'swing_miss') : 'bat_idle',
        anim < 1 ? anim : .2,
        layout.batterX, layout.batterY, layout.batterScale, -1,
        '#55a4bf', anim < 1 ? 'batter_swing' : 'batter_ready'
      );

      // Home zone ring
      ctx.strokeStyle = '#ffd880';
      ctx.lineWidth = portrait ? 4 : 3;
      ctx.beginPath();
      ctx.ellipse(layout.zoneX, layout.zoneY, layout.zoneRx, layout.zoneRy, 0, 0, 2 * Math.PI);
      ctx.stroke();
      if (portrait) {
        ctx.strokeStyle = 'rgba(255, 216, 128, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(layout.zoneX, layout.zoneY, layout.zoneRx * 0.56, layout.zoneRy * 0.56, 0, 0, 2 * Math.PI);
        ctx.stroke();
      }

      const dx = layout.zoneX - layout.batReleaseX;
      const dy = layout.zoneY - layout.batReleaseY;
      const path = p => [
        layout.batReleaseX + dx * p,
        layout.batReleaseY + dy * p - (ball.breaking ? Math.sin(p * Math.PI) * layout.batBreakAmp : 0)
      ];
      if (used !== round && offset >= 720 && offset <= ball.arrival + 245) {
        const size = portrait ? (6 + flight * 7) : (4 + flight * 5);
        baseball(ctx, ...path(flight), size, [path(Math.max(0, flight - .16)), path(Math.max(0, flight - .07))]);
      }
      if (swing?.hit && anim < 1) {
        const away = p => [
          layout.zoneX - (swing.fair ? 350 : 190) * p,
          layout.zoneY - (swing.fair ? (portrait ? 340 : 185) : 480) * Math.sin(p * 1.36)
        ];
        const hitSize = portrait ? (11 - 5 * anim) : (8 - 4 * anim);
        baseball(ctx, ...away(anim), hitSize, [away(Math.max(0, anim - .27)), away(Math.max(0, anim - .12))]);
      }

      const pitchLabel = ball.breaking ? '변화구' : '직구';
      if (portrait) {
        pill(
          ctx, pitchLabel, layout.w / 2, layout.batTitleY,
          ball.breaking ? 'rgba(72, 34, 96, 0.88)' : 'rgba(14, 34, 58, 0.88)',
          ball.breaking ? '#d8a8ff' : '#7ac8ff',
          ink, 24
        );
        if (combo >= 2) {
          ctx.font = 'bold 24px system-ui';
          text(ctx, combo + '연속 정타', layout.w / 2, layout.batComboY, '#ffb55c');
        }
      } else {
        text(ctx, pitchLabel, 312, layout.batTitleY);
        if (combo >= 2) text(ctx, combo + '연속 정타', 312, layout.batComboY, '#ffb55c');
      }
      canvas.dataset.cue = offset >= ball.arrival ? '홈존' : '투구';
    }

    function paint(now) {
      if (!host.isConnected || finished) { detachListeners(); return; }
      syncLayout();
      const { round, offset } = frameInfo(now);
      nextRound(round);
      landPitch(now);
      if (runner && now - runner.at >= 1290 && used !== round) {
        feedback = '2루 도착';
        used = round;
      }
      if (start && elapsed(now) >= rounds * interval) {
        if (run && signals[round].pickoff && used !== round) score += 100;
        return conclude(now);
      }
      const left = Math.ceil((rounds * interval - elapsed(now)) / 1000);
      const rank = Story.drillRank(id, score, lines.size);
      const status = (round + 1) + ' / ' + rounds + ' · ' + score + '점 · ' + rank + '등급 · ' + left + '초 · 최고 ' + (best ?? '—') +
        (feedback ? ' · ' + feedback : '');
      if (display.textContent !== status) display.textContent = status;
      park(ctx, layout, mode);
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px system-ui';
      if (pitch) paintPitch(now, round, offset);
      else if (run) paintRun(now, round, offset);
      else paintBat(now, round, offset);
      fx.update(Math.min(34, now - (lastPaint || now)));
      fx.draw(ctx);
      lastPaint = now;
      requestAnimationFrame(paint);
    }

    controls.append(act, back);
    host.append(heading, help, display, canvas, controls);
    requestAnimationFrame(paint);
    return host;
  }

  window.StoryMini = { render };
})();
