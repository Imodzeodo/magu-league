/* Broadcast presentation built from a resolved play. Game rules own all state. */
(() => {
  'use strict';
  const W = 960, H = 540, wipe = 110;
  const { renderers, finish, clamp, smooth } = CutShots;
  const titles = {
    homeRun: '홈런', single: '1루타', double: '2루타', triple: '3루타', infieldHit: '내야 안타',
    groundOut: '땅볼 아웃', flyOut: '뜬공 아웃', lineOut: '라인드라이브 아웃', doublePlay: '병살',
    sacrificeFly: '희생플라이', sacrificeBunt: '희생번트', error: '실책', strikeout: '삼진',
    fieldersChoice: '야수 선택', thrownOut: '송구 아웃'
  };
  const positions = {
    LF: '좌익수', CF: '중견수', RF: '우익수', SS: '유격수', '2B': '2루수', '1B': '1루수',
    '3B': '3루수', P: '투수', C: '포수'
  };
  const bases = ['', '1루', '2루', '3루', '홈'];
  const shot = (name, label, ms, details = {}) => ({ name, label, ms, ...details });
  const shortShot = (entry, offset, still, cues = []) => ({
    ...entry, offset, still, playMs: entry.ms - offset, cues
  });

  function fromResult(input) {
    const ball = { spray: 0, distance: 30, ...input.ball };
    const kind = input.kind === 'single' && input.infieldHit ? 'infieldHit' :
      input.kind === 'flyOut' && ball.type === 'liner' ? 'lineOut' : input.kind;
    if (!Object.hasOwn(titles, kind)) return null;

    const { arrival = {}, fielder, walkoff, score } = input;
    const direction = ball.spray < -12 ? -1 : ball.spray > 12 ? 1 : 0;
    const sector = ['좌측', '중앙', '우측'][direction + 1];
    const fielderName = positions[fielder?.position] ?? '수비수';
    const home = kind === 'homeRun';
    const destination = arrival.base ?? ({ double: 2, triple: 3, sacrificeFly: 4 })[kind] ?? 1;
    const safe = arrival.safe ?? ['single', 'infieldHit', 'double', 'triple', 'sacrificeFly', 'error'].includes(kind);
    const margin = Number.isFinite(arrival.marginMs) ? arrival.marginMs : null;
    const gap = Math.min(115, Math.abs(margin ?? 85)) * (safe ? -1 : 1);
    const catchOnly = ['flyOut', 'lineOut', 'strikeout'].includes(kind);
    const ground = ball.type === 'grounder' || ['infieldHit', 'groundOut', 'doublePlay', 'sacrificeBunt'].includes(kind);
    const baseLabel = bases[destination];
    const metrics = [
      ball.distance && Math.round(ball.distance) + ' m', ball.exitSpeed && Math.round(ball.exitSpeed) + ' km/h'
    ].filter(Boolean).join('  ·  ');
    const callNote = home ? [sector, metrics].filter(Boolean).join('  ·  ') :
      catchOnly ? (kind === 'strikeout' ? '' : fielderName) :
        [baseLabel, margin ? (safe ? '주자' : '송구') + ' ' + Math.round(Math.abs(margin)) + ' ms 먼저' : metrics]
          .filter(Boolean).join('  ·  ');

    const contact = shot('impact', '타격', home ? 850 : 360, { contactAt: 25 });
    const track = shot('flight', sector + ' 타구 추적', home ? 1150 : 670);
    const scoop = shot('scoop', fielderName + ' 땅볼 처리', 670, { catchAt: 420, cues: [[420, 'mitt']] });
    const chase = shot('chase', fielderName + ' 낙구 추격', 840);
    const catchFly = shot('catchFly', fielderName + ' 포구', 930, { catchAt: 490, callAt: 550, cues: [[490, 'mitt']] });
    const relay = shot('relay', ground ? baseLabel + ' 송구' : '외야 송구', ground ? 660 : 790, {
      from: ground ? 'infield' : 'outfield', throwOnly: kind === 'sacrificeFly',
      pickupAt: 150, releaseAt: 370, cues: ground || kind === 'sacrificeFly' ? [[370, 'throw']] : [[150, 'mitt'], [370, 'throw']]
    });
    const misplay = shot('misplay', fielderName + (input.thrown ? ' 송구 실책' : ' 포구 실책'), 820, { callAt: 465 });
    const tag = destination !== 1 && kind !== 'doublePlay';
    const runnerAt = tag ? 419 : 465;
    const ballAt = runnerAt - gap;
    const ballCue = tag ? ballAt + Math.min(300, Math.max(0, ballAt - 350) * 3) : ballAt;
    const base = shot(tag ? 'tagBase' : 'firstBase', baseLabel + ' ' + (arrival.uncontested ? '도착' : '승부'), tag ? 1200 : 1050, {
      callAt: tag ? 870 : 602,
      cues: arrival.uncontested || kind === 'error' ? [] : [[ballCue, 'mitt']]
    });

    let shots, brief;
    if (home) {
      const stands = shot('grandstand', sector + ' 관중석 낙구', 1150, { cues: [[355, 'crowd'], [520, 'fireworks']] });
      const trot = shot('trot', '홈런 트롯', 1040, { callAt: 590, cues: [[590, 'homeRun']] });
      const greet = shot('greet', walkoff ? '끝내기 세리머니' : '홈 하이파이브', 850);
      shots = [contact, track, stands, trot, greet];
      brief = shortShot(trot, 250, 760, [[320, 'homeRun']]);
    } else if (kind === 'strikeout') {
      const mitt = shot('catcherMitt', '포수 미트', 460, { catchAt: 220, cues: [[220, 'mitt']] });
      const fist = shot('fist', '투수 세리머니', 540, { callAt: 95 });
      shots = [mitt, fist];
      brief = shortShot(fist, 0, 335, [[0, 'mitt']]);
    } else if (catchOnly) {
      shots = [contact, track, catchFly];
      brief = shortShot(catchFly, 280, 695, input.caught ? [] : [[210, 'mitt']]);
    } else {
      const pickup = ground ? scoop : chase;
      if (kind === 'doublePlay') {
        const pivot = shot('pivot', '2루 포스 아웃 · 1루 송구', 770, { cues: [[230, 'mitt'], [405, 'throw']] });
        shots = [contact, scoop, pivot, base];
      } else if (kind === 'sacrificeFly') {
        shots = [contact, track, { ...catchFly, callAt: undefined }, relay, base];
      } else if (kind === 'error') {
        shots = [contact, { ...misplay, callAt: undefined }, base];
      } else {
        const collect = arrival.uncontested && !ground
          ? shot('relay', fielderName + ' 타구 수습', 560, { from: 'outfield', pickupOnly: true, pickupAt: 400, cues: [[400, 'mitt']] })
          : relay;
        shots = [contact, pickup, collect, base];
      }
      const offset = tag ? 290 : 275;
      brief = kind === 'error' ? shortShot(misplay, 30, 595) :
        shortShot(base, offset, tag ? 975 : 790, base.cues.map(([at, cue]) => [Math.max(0, at - offset), cue]));
    }

    const resultTitle = walkoff ? '끝내기!' : kind === 'error' ? '실책' : kind === 'doublePlay' ? '병살!' :
      home ? '홈런!' : kind === 'strikeout' ? '삼진!' : kind === 'sacrificeFly' ? '희생플라이' :
        ['single', 'double', 'triple', 'infieldHit'].includes(kind) && safe ? titles[kind] : safe ? '세이프' : '아웃';
    const bat = { colors: ['#563686', '#ffbd76'], ...input.batter };
    const field = { colors: ['#205763', '#a9dfcd'], ...fielder };
    return {
      kind, walkoff, ball, direction, just: input.just, thrown: input.thrown, resultTitle, callNote,
      batter: bat, runner: input.runner ?? bat, teammate: input.teammate ?? bat,
      pitcher: input.pitcher ?? field, catcher: input.catcher ?? field, fielder: field,
      receiver: input.receiver ?? field, pivot: input.pivot ?? field,
      arrival: { ...arrival, base: destination, safe, runnerAt, ballAt },
      park: { stadium: 'allstar', daypart: 'dusk', ...input.park },
      score: score ?? { before: [0, 0], after: [0, 0], inning: '', names: ['', ''] },
      shots, brief
    };
  }

  function timeline(spec, { short = false, reduced = false } = {}) {
    let duration = 0;
    let callAt;
    const shots = (short || reduced ? [spec.brief] : spec.shots).map(entry => {
      const start = duration;
      duration += entry.playMs ?? entry.ms;
      if (entry.callAt != null) callAt = start + (reduced ? 0 : Math.max(0, entry.callAt - (entry.offset ?? 0)));
      return { entry, start, end: duration };
    });
    const cues = shots.flatMap(({ entry, start }) => (entry.cues ?? []).map(([offset, event]) =>
      ({ time: start + (reduced ? Math.min(offset, 140) : offset), event }))).sort((a, b) => a.time - b.time);
    return { shots, duration, callAt, cues };
  }

  function roundRect(ctx, x, y, width, height, radius, fill, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function label(ctx, value, x, y, font, color = '#f8f1df', width) {
    ctx.font = font + ' system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(String(value), x, y, width);
  }

  function hud(ctx, sequence, shot, { replay, slowZone }, revealed) {
    const currentScore = sequence.score;
    const scoring = revealed;
    const scores = scoring ? currentScore.after : currentScore.before;
    roundRect(ctx, 26, 24, 86, 25, 4, '#efce92');
    label(ctx, replay ? '리플레이' : '중계', 39, 42, '800 13px', '#18222a');
    label(ctx, shot.label, 27, 76, '820 21px');
    if (shot.name === 'tagBase' && slowZone) {
      roundRect(ctx, 27, 111, 85, 23, 4, '#102031e9', '#8ccacc');
      label(ctx, '¼ 속도', 40, 128, '750 13px', '#bcf1e7');
    }
    roundRect(ctx, 761, 24, 173, 71, 6, '#0a1726f0', '#667889');
    roundRect(ctx, 770, 33, 38, 52, 4, '#263644');
    label(ctx, currentScore.inning, 774, 63, '720 13px', '#f3eddf', 30);
    currentScore.names.forEach((name, i) => {
      const y = 51 + i * 25;
      label(ctx, name, 818, y, '730 14px', '#ecf2ee', 66);
      roundRect(ctx, 894, y - 17, 30, 21, 3, scoring && currentScore.before[i] !== scores[i] ? '#f6cd79' : '#263644');
      ctx.textAlign = 'center';
      label(ctx, scores[i], 909, y - 1, '900 16px', scoring && currentScore.before[i] !== scores[i] ? '#17222a' : '#f4eddc');
      ctx.textAlign = 'left';
    });
  }

  function call(ctx, sequence, age, reduced) {
    const home = sequence.kind === 'homeRun';
    const safe = sequence.resultTitle === '세이프';
    const tint = safe ? '#a5ebd9' : home ? '#ffda86' : '#ffd4a9';
    const enter = reduced ? 1 : smooth(age / 130);
    ctx.save();
    ctx.translate(-21 * (1 - enter), 0);
    const width = home ? 296 : 252;
    roundRect(ctx, 25, 411, width, 101, 7, '#0b1929f2', tint);
    roundRect(ctx, 25, 411, 7, 101, 3, tint);
    label(ctx, sequence.resultTitle, 43, 461, '960 47px', tint, width - 37);
    label(ctx, sequence.callNote, 46, 492, '650 16px', '#e5e8e8', width - 42);
    ctx.restore();
  }

  function shutter(ctx, x, incoming) {
    // The black diagonal shutter traverses the frame in 55 ms on each side of the cut.
    const edge = incoming ? -160 + x * (W + 320) : W + 160 - x * (W + 320);
    ctx.beginPath();
    if (incoming) {
      ctx.moveTo(edge, 0);
      ctx.lineTo(W + 160, 0);
      ctx.lineTo(W + 160, H);
      ctx.lineTo(edge - 135, H);
    } else {
      ctx.moveTo(edge, 0);
      ctx.lineTo(W + 160, 0);
      ctx.lineTo(W + 160, H);
      ctx.lineTo(edge + 135, H);
    }
    ctx.fillStyle = '#08121b';
    ctx.fill();
  }

  function paint(ctx, sequence, track, elapsed, { reduced, replay = false, live }) {
    const time = track.shots.find(item => elapsed < item.end) ?? track.shots.at(-1);
    const index = track.shots.indexOf(time);
    const { entry, start, end } = time;
    const t = reduced ? entry.still : (entry.offset ?? 0) + Math.min(entry.playMs ?? entry.ms, elapsed - start);
    const revealed = elapsed >= track.callAt;
    let flash = false;
    if (!reduced && !replay && entry.name === 'impact') {
      if (live && t >= entry.contactAt && t < entry.contactAt + 115 && live.flashed < 2) {
        live.flashed++;
        flash = true;
      } else if (!live) flash = t >= entry.contactAt && t < entry.contactAt + 1000 / 30;
    }
    ctx.save();
    ctx.fillStyle = '#0f1e29';
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    renderers[entry.name](ctx, { sequence, shot: entry, t, u: clamp(t / entry.ms), reduced, flash });
    if (!flash) {
      finish(ctx);
      hud(ctx, sequence, entry, { replay, slowZone: !reduced && t >= 350 && t < 750 }, revealed);
      if (revealed) call(ctx, sequence, elapsed - track.callAt, reduced);
    }
    if (!reduced) {
      if (index > 0 && elapsed - start < wipe / 2) shutter(ctx, (elapsed - start) / (wipe / 2), true);
      else if (index < track.shots.length - 1 && end - elapsed < wipe / 2) shutter(ctx, 1 - (end - elapsed) / (wipe / 2), false);
    }
    ctx.restore();
  }

  function play(ctx, spec, { onEnd, onCall, short = false, reduced = false, externalClock = false } = {}) {
    const track = timeline(spec, { short, reduced });
    const live = { flashed: 0 };
    let elapsed = 0;
    let cue = 0;
    let called = false;
    let active = true;
    let frameId;
    let last;

    function reveal() {
      if (called) return;
      called = true;
      onCall?.();
    }

    function cancel() {
      active = false;
      if (frameId != null) cancelAnimationFrame(frameId);
    }

    function skip() {
      if (!active) return false;
      cancel();
      reveal();
      onEnd?.();
      return true;
    }

    function advance(dt) {
      if (!active) return;
      elapsed = Math.min(track.duration, elapsed + dt);
      while (cue < track.cues.length && track.cues[cue].time <= elapsed) {
        window.GameAudio?.play(track.cues[cue++].event);
      }
      if (elapsed >= track.callAt) reveal();
      if (elapsed >= track.duration) skip();
      else paint(ctx, spec, track, elapsed, { reduced, live });
    }

    function tick(now) {
      advance(last == null ? 0 : Math.min(40, now - last));
      last = now;
      if (active) frameId = requestAnimationFrame(tick);
    }

    if (!externalClock) frameId = requestAnimationFrame(tick);
    return { advance, cancel, skip, get elapsed() { return elapsed; }, duration: track.duration };
  }

  function sample(ctx, spec, ms, { reduced = false, replay = false } = {}) {
    const track = timeline(spec, { reduced });
    paint(ctx, spec, track, Math.max(0, Math.min(track.duration, ms)), { reduced, replay });
  }

  window.CutReel = { fromResult, play, sample, timeline };
})();
