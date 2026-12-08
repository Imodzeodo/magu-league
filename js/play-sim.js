(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./fielding'), require('./sim'), require('./skills'), require('./rules'));
  } else root.PlaySim = factory(root.Fielding, root.Sim, root.Skills, root.Rules);
})(globalThis, function (Fielding, Sim, Skills, Rules) {
  'use strict';

  const { BASES, lerp } = Fielding;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
  const receivers = ['C', '1B', '2B', '3B', 'C'];
  const names = { P: '투수', C: '포수', '1B': '1루수', '2B': '2루수', SS: '유격수',
    '3B': '3루수', LF: '좌익수', CF: '중견수', RF: '우익수' };

  function build({ live = false, ball, play, result = {}, options, selected = Fielding.defender(ball, options),
    target, fence, wallHeight = 3.2, attempt, thrown, pickupPoint }) {
    const kind = play.kind;
    const homeRun = kind === 'homeRun';
    const caught = ['flyOut', 'sacrificeFly'].includes(kind) || result.catchOut ||
      (ball.type !== 'grounder' && result.tagUp);
    const ground = ball.type === 'grounder';
    const positions = { C: [0, -2], ...Sim.FIELD_POSITIONS };
    const fielders = Object.entries(positions).map(([pos, [x, y]]) => {
      const player = pos === 'P' ? options.pitcher : options.fielders?.find(p => p.pos === pos);
      const stats = player && Skills.stats(player, options.catalog || [], { game: options.game });
      return { pos, player, start: { x, y }, speed: Fielding.fielderSpeed({ speed: stats?.speed ?? 55 }), moves: [] };
    });
    const handler = fielders.find(player => player.pos === selected.pos);
    const wall = !homeRun && !caught && fence && ball.distance >= fence - 1;
    const landing = homeRun ? lerp(BASES[0], ball.landing, Math.max(1, ((fence || 110) + 6) / ball.distance)) :
      wall ? lerp(BASES[0], ball.landing, Math.min(1, fence / ball.distance)) : ball.landing;
    const direction = { x: landing.x / ball.distance, y: landing.y / ball.distance };
    const pickup = pickupPoint || (caught ? landing : {
      x: landing.x + direction.x * (wall ? -5 : ground ? 1.8 : 6),
      y: landing.y + direction.y * (wall ? -5 : ground ? 1.8 : 6)
    });
    const chase = distance(handler.start, pickup) / handler.speed;
    const height = ground ? .72 : ball.type === 'liner' ? 3.8 : ball.type === 'popup' ? 17 :
      clamp(ball.distance * (homeRun ? .141 : .105), 5, 24);
    const fenceFraction = (fence || 110) / Math.hypot(landing.x, landing.y);
    const landingZ = homeRun ? Math.max(.8, (wallHeight + .7 - 1.05 * (1 - fenceFraction) -
      4 * height * fenceFraction * (1 - fenceFraction)) / fenceFraction) : caught ? 1.35 : 0;
    const exitSpeed = result.exitSpeed ?? ball.exitSpeed ?? (live ?
      Math.round(clamp(88 + (result.quality ?? .58) * 61 + (ground ? 0 : ball.distance * .23), 70, 178)) : undefined);
    const exitAngle = Math.atan2(4 * height + landingZ - 1.05,
      ball.distance * (ground ? .25 : 1));
    // The batting model's hang clock is tuned for fielding inputs. At a
    // measured exit speed, a flight cannot cross the park faster than its
    // horizontal velocity allows.
    const ballisticTime = !ground && exitSpeed ? ball.distance / (exitSpeed / 3.6 * Math.cos(exitAngle)) : 0;
    const air = Math.max(ball.hang / 1000, caught ? chase : 0, ballisticTime, homeRun ? 3.25 : 0);
    const landAt = wall ? air : ground ? air * .25 : air;
    const pickupAt = caught ? air : Math.max(air + (ground ? .25 : .46), chase);
    if (!homeRun) handler.moves.push({ to: pickup, start: 0, end: pickupAt });
    const route = [];
    const races = [];
    const actions = play.actions;
    const retired = actions.find(a => a.to == null);
    const batterAction = actions.find(a => a.from === 0);
    const scoring = actions.find(a => a.to === 4);
    const previous = options.game;
    const runners = [{ id: options.batter.id, from: 0, player: options.batter }];
    previous.bases.forEach((id, i) => {
      if (id != null) runners.push({ id, from: i + 1, player: options.runners?.find(p => p.id === id) });
    });
    if (live) {
      const geometry = { ball, kind, caught, ground, homeRun, wall, landing, landingZ, pickup, pickupAt, air, landAt,
        height, exitAngle, exitSpeed, fielders, runners, route, races, callAt: Infinity, duration: Infinity };
      return control(geometry, { play, result, options, selected, handler });
    }
    for (const runner of runners) {
      const action = actions.find(a => a.runner === runner.id);
      const speedStat = runner.player ? Sim.runnerSpeed(options, runner.player) : 55;
      runner.speedStat = speedStat;
      runner.speed = Fielding.runnerSpeed(speedStat);
      runner.start = runner.from && caught ? pickupAt : runner.from ? .08 : .13;
      runner.to = action?.to ?? (runner.from === 0 ? 1 : runner.from);
      runner.out = action?.to === null || (!runner.from && !action);
      runner.legs = [];
      const pace = homeRun ? runner.speed * .84 : runner.speed;
      for (let base = runner.from + 1; base <= runner.to; base++) {
        runner.legs.push({ base, at: runner.start + (base - runner.from) * 27.43 / pace });
      }
    }
    const batter = runners[0];
    if (caught && batter.out) {
      batter.legs[0].at = Math.max(.3, pickupAt);
      batter.stopShort = clamp((pickupAt - batter.start) * batter.speed / 27.43, .05, .95);
    }

    function cover(pos, point, when) {
      const player = fielders.find(player => player.pos === pos);
      player.moves.push({ to: point, start: 0, end: Math.min(when, distance(player.start, point) / player.speed) });
    }

    function send(from, to, receiver, start, end) {
      const release = start + Math.min(.25, (end - start) * .26);
      route.push({ from, to, receiver, start, release, end,
        speed: distance(from.point, to) / Math.max(.1, end - release) * 3.6 });
    }

    function contest(from, base, start, runner, out, close, relay = false) {
      const point = BASES[base];
      const receiver = receivers[base] === from.pos ? (base === 2 ? 'SS' : 'P') : receivers[base];
      const model = Fielding.race({ from: from.point, target: base, arm: selected.stats.arm,
        speed: runner?.speedStat, headStart: ground ? pickupAt : 0, lead: runner?.from ? 1.8 : 0 });
      const previousLegs = runner?.legs.filter(leg => leg.base < base) || [];
      const prior = previousLegs.at(-1)?.at ?? runner?.start ?? 0;
      const natural = prior + 27.43 / (runner?.speed || 8.5);
      const gap = close ? Math.abs(close.margin) : clamp(Math.abs(start + model.throwSeconds - natural), .08, .95);
      const arrivalGap = Math.max(gap, .001);
      const throwSeconds = close?.throwSeconds ?? model.throwSeconds;
      const receiveAt = Math.max(start + throwSeconds,
        runner ? natural - .14 + (out ? -arrivalGap : arrivalGap) : 0);
      const sendAt = receiveAt - throwSeconds;
      cover(receiver, point, receiveAt);
      if (relay) {
        const cutoff = from.point.x >= 0 ? '2B' : 'SS';
        const cutoffPos = cutoff === receiver ? (cutoff === 'SS' ? '2B' : 'SS') : cutoff;
        const cutoffPlayer = fielders.find(player => player.pos === cutoffPos);
        const middle = Fielding.move(cutoffPlayer.start, lerp(from.point, point, .56), cutoffPlayer.speed * sendAt);
        const t1 = Fielding.throwTime(from.point, middle, selected.stats.arm);
        const t2 = Fielding.throwTime(middle, point);
        const pivot = sendAt + (receiveAt - sendAt) * t1 / (t1 + t2);
        cover(cutoffPos, middle, pivot);
        send(from, middle, cutoffPos, sendAt, pivot);
        send({ pos: cutoffPos, point: middle }, point, receiver, pivot + .09, receiveAt);
      } else if (kind === 'error' && thrown) {
        const miss = { x: point.x + Math.sign(point.x || 1) * 6, y: point.y + 4 };
        send(from, miss, receiver, sendAt, receiveAt);
      } else send(from, point, receiver, sendAt, receiveAt);
      if (!runner) return;
      const runAt = receiveAt + (out ? arrivalGap : -arrivalGap);
      runner.legs = [...previousLegs, { base, at: runAt }];
      runner.to = base;
      runner.out = out;
      runner.slide = !ground || result.force === false || Math.abs(runAt - receiveAt) < .25;
      races.push({ base, arrival: receiveAt, runnerArrival: runAt, out, readAt: Math.max(receiveAt, runAt) });
    }

    if (!homeRun) {
      const from = { pos: handler.pos, point: pickup };
      const start = pickupAt + .14;
      if (kind === 'doublePlay' && retired) {
        contest(from, 2, start, runners.find(r => r.id === retired.runner), true, result.closePlay);
        contest({ pos: route[0].receiver, point: BASES[2] }, 1, route[0].end + .16, batter, true);
      } else if (!caught || thrown || attempt || scoring || result.closePlay) {
        const base = target || attempt?.target || (kind === 'sacrificeFly' ? scoring?.to :
          retired ? Math.min(4, retired.from + (result.force === false && thrown ? 0 : 1)) : batterAction?.to) || 1;
        const contestedRunner = attempt ? runners.find(r => r.from === attempt.from) :
          retired ? runners.find(r => r.id === retired.runner) : base === 4 && scoring ? runners.find(r => r.id === scoring.runner) : batter;
        const out = result.closePlay?.out ?? (kind === 'groundOut' || kind === 'doublePlay' ||
          kind === 'sacrificeBunt' || Boolean(retired));
        const raceRunner = !out && (kind === 'error' || (!result.closePlay && !ground &&
          ['single', 'double', 'triple'].includes(kind))) ? null : contestedRunner;
        if (raceRunner?.to === 1 && raceRunner.stopShort) {
          // A caught batter is already retired. The throw is for a different runner.
          contest(from, base, start, null, out, null, distance(pickup, BASES[base]) > 59);
        } else contest(from, base, start, raceRunner, out, result.closePlay, distance(pickup, BASES[base]) > 59);
      }

      for (const fielder of fielders.filter(fielder => !fielder.moves.length)) {
        const base = receivers.indexOf(fielder.pos);
        const backup = base > 0 ? BASES[base] : lerp(fielder.start, landing, .15);
        cover(fielder.pos, backup, Infinity);
      }
    }
    const callAt = Math.max(3.45, homeRun ? air : pickupAt, route.at(-1)?.end ?? 0,
      ...runners.map(runner => runner.legs.at(-1)?.at ?? 0));
    for (const runner of runners) {
      let start = runner.start;
      runner.peakSpeed = 0;
      for (const [i, leg] of runner.legs.entries()) {
        const ramp = Number(i === 0) + Number(i === runner.legs.length - 1);
        leg.split = Math.max(.01, leg.at - start);
        runner.peakSpeed = Math.max(runner.peakSpeed, 27.43 * (runner.stopShort ?? 1) / (leg.split * (1 - .065 * ramp)));
        leg.peakSpeed = runner.peakSpeed;
        start = leg.at;
      }
    }
    return { ball, kind, caught, ground, homeRun, wall, landing, landingZ, pickup, pickupAt, air, landAt, height, exitAngle,
      fielders, runners, route, races, callAt, duration: callAt + .62 };
  }

  const TICK = .01;
  const BASE_DISTANCE = 27.43;
  const onBag = position => Math.abs(position - Math.round(position)) < .001;

  function control(timeline, { play, result, options, selected, handler }) {
    const { runners, route, races, caught, pickupAt, pickup, fielders } = timeline;
    const { game, attack, runnerId } = options;
    const order = runners.slice().reverse();
    const byPosition = Object.fromEntries(fielders.map(fielder => [fielder.pos, fielder]));
    for (const fielder of fielders) {
      fielder.arm = fielder.pos === handler.pos ? selected.stats.arm : fielder.player?.stats?.arm ?? 55;
      if (fielder === handler) continue;
      const base = receivers.lastIndexOf(fielder.pos);
      if (base > 0) {
        const to = BASES[base];
        fielder.moves.push({ to, start: 0, end: distance(fielder.start, to) / fielder.speed });
      }
    }
    for (const runner of runners) {
      const safe = play.actions.find(action => action.runner === runner.id && action.to != null);
      const force = runner.from === 0 || game.bases.slice(0, runner.from - 1).every(Boolean);
      runner.speedStat = runner.player ? Sim.runnerSpeed(options, runner.player) : 55;
      runner.speed = Fielding.runnerSpeed(runner.speedStat);
      runner.position = runner.from + (options.stealLeads?.[runner.from] ?? 0);
      runner.touched = runner.from;
      runner.goal = safe?.to ?? (force && !caught ? runner.from + 1 : runner.from);
      runner.planned = runner.goal;
      runner.legs = [];
      runner.start = runner.from ? .08 : .13;
    }

    let tick = 0;
    let time = 0;
    let outs = game.outs;
    let holder;
    let flight;
    let waitingTag;
    const decisionWindow = () => attack ? .62 : clamp((options.playbackRate?.() ?? options.liveSpeed ?? .75) * 1.35, .45, 2.1);
    let decisionAt;
    let throwCount = 0;
    let selectedFrom = null;
    let steering;
    let outcome;
    const verdicts = [];
    timeline.live = { get time() { return time; }, get outcome() { return outcome; },
      get selected() { return selectedFrom; },
      get decision() { return !attack && Boolean(holder) && !outcome; },
      get holder() { return holder?.fielder.pos; },
      get defense() {
        const suggestions = throwChoices();
        const available = Boolean(holder) && !outcome && throwCount < 6;
        const recommended = available ? recommendation(suggestions)?.base : undefined;
        const relayBase = available ? cutoffBase(recommended) : undefined;
        const relayRunner = suggestions.find(race => race.base === relayBase)?.runner;
        return { holder: holder?.fielder.pos, inFlight: Boolean(flight), target: flight?.base,
          available, recommended, relayBase, relayRace: relayRunner && prediction(relayRunner, relayBase, true),
          choices: [1, 2, 3, 4].map(base => suggestions.find(race => race.base === base)),
          left: Math.max(0, (decisionAt ?? time) - time) };
      },
      verdicts, command, restoreAuto, prediction, eligible,
      fielding: handler.pos, advance, finish, select, run, throwTo, cutoff, raceFor,
      get targetRace() { return flight ? choices().find(race => race.base === flight.base) : null; },
      steer(vector) { steering = !attack && options.fieldMode === 'manual' ? vector : null; } };
    return timeline;

    function eligible(runner) {
      return !outcome && !runner.out && runner.position < 4 && (!runnerId || runner.id === runnerId);
    }

    function select(from) {
      if (from == null) {
        selectedFrom = null;
        return true;
      }
      if (!runners.some(runner => runner.from === from && eligible(runner))) return false;
      selectedFrom = from;
      return true;
    }

    function sendRunner(runner, direction, base, toggle) {
      const desired = direction > 0 ? Math.floor(runner.position + .001) + 1 : Math.ceil(runner.position - .001) - 1;
      const lower = runner.from === 0 ? 1 : runner.from;
      const goal = clamp(base ?? desired, lower, 4);
      const stop = toggle && base == null && runner.lastDirection === direction && runner.goal === goal && !onBag(runner.position);
      runner.manual = true;
      runner.lastDirection = direction;
      runner.waiting = stop;
      runner.goal = stop ? runner.position : goal;
    }

    function command(from, direction, base, toggle = false) {
      const runner = runners.find(runner => runner.from === from);
      if (!attack || !runner || !eligible(runner)) return false;
      selectedFrom = from;
      if (direction) sendRunner(runner, direction, base, toggle);
      else {
        runner.manual = runner.waiting = true;
        runner.lastDirection = 0;
        runner.goal = runner.position;
      }
      return true;
    }

    function run(direction, base, all = false) {
      if (!attack || outcome) return false;
      if (!all) return command(selectedFrom, direction, base, true);
      for (const runner of runners.filter(eligible)) sendRunner(runner, direction, base, true);
      return true;
    }

    function restoreAuto(from) {
      const runner = runners.find(runner => runner.from === from);
      if (!attack || !runner || !eligible(runner)) return false;
      runner.manual = runner.waiting = false;
      runner.lastDirection = 0;
      runner.goal = runner.touched;
      updateAuto(runner);
      return true;
    }

    function throwTo(base, relay = false) {
      if (attack || outcome || !holder || flight || throwCount >= 6 || !Number.isInteger(base) || base < 1 || base > 4) return false;
      send(base, relay || distance(holder.point, BASES[base]) > 59);
      return true;
    }

    function cutoffBase(base) {
      return base ?? (holder && distance(holder.point, BASES[2]) > 12 ? 2 : 1);
    }

    function cutoff() {
      return throwTo(cutoffBase(recommendation()?.base), true);
    }

    function forceOn(runner) {
      return !caught && !runner.out && runner.touched <= runner.from &&
        runners.slice(0, runners.indexOf(runner)).every((trail, i) => !trail.out && trail.from === i);
    }

    function raceFor(runner, base = runner.retouch ? runner.from :
      runner.goal < runner.position ? Math.floor(runner.position) : Math.ceil(runner.position + .001)) {
      if (!base || base > 4 || runner.out || runner.position >= 4) return null;
      const origin = holder?.point ?? pickup;
      const gap = Math.abs(base - runner.position);
      const model = Fielding.race({ from: origin, target: base, arm: holder?.fielder.arm ?? selected.stats.arm,
        speed: runner.speedStat, lead: BASE_DISTANCE * (1 - gap) });
      const arrival = flight?.base === base ? flight.leg.end - time : model.throwSeconds + Math.max(0, pickupAt - time);
      return { runner, base, arrival: Math.max(0, arrival), run: model.runSeconds, margin: model.runSeconds - arrival,
        force: forceOn(runner) && base === runner.from + 1, appeal: runner.retouch && base === runner.from };
    }

    function choices() {
      return runners.filter(runner => !runner.out && runner.position < 4).flatMap(runner => {
        if (runner.retouch) return [raceFor(runner, runner.from)];
        if (forceOn(runner)) return [raceFor(runner, runner.from + 1)];
        if (runner.goal > runner.position) return [raceFor(runner, Math.ceil(runner.position + .001))];
        if (runner.goal < runner.position) return [raceFor(runner, Math.floor(runner.position))];
        return [];
      }).filter(Boolean).sort((a, b) => b.margin - a.margin);
    }

    function receiverFor(from, base) {
      return byPosition[receivers[base] === from.fielder.pos ? (base === 2 ? 'SS' : 'P') : receivers[base]];
    }

    function cutoffFor(from, receiver) {
      const cutoff = byPosition[from.point.x >= 0 && receiver.pos !== '2B' ? '2B' : 'SS'];
      return cutoff !== from.fielder && cutoff !== receiver ? cutoff : null;
    }

    function projectedThrow(base, relayRequested) {
      const from = holder ?? { point: pickup, fielder: handler };
      const receiver = receiverFor(from, base);
      const target = BASES[base];
      const start = flight ? flight.leg.end : Math.max(time, pickupAt);
      const cutoff = relayRequested || distance(from.point, target) > 59 ? cutoffFor(from, receiver) : null;
      const middle = cutoff && lerp(from.point, target, .56);
      const relay = cutoff ? Math.max(Fielding.throwTime(from.point, middle, from.fielder.arm),
        distance(fielderAt(timeline, cutoff, start), middle) / cutoff.speed) : 0;
      const throwTime = middle ? Fielding.throwTime(middle, target, cutoff.arm) : Fielding.throwTime(from.point, target, from.fielder.arm);
      const coverTime = distance(fielderAt(timeline, receiver, start + relay), target) / receiver.speed;
      return start - time + relay + Math.max(throwTime, coverTime);
    }

    function prediction(runner, base = runner.retouch ? runner.from : runner.goal, relay = false) {
      if (!Number.isInteger(base) || base < 1 || base > 4 || runner.out) return null;
      const run = Math.abs(base - runner.position) * BASE_DISTANCE / runner.speed +
        Math.max(0, runner.start - time, caught && runner.from && !runner.manual ? pickupAt - time : 0);
      let arrival = projectedThrow(base, relay);
      if (flight?.base === base && !flight.relay) arrival = Math.max(0, flight.leg.end - time);
      if (waitingTag?.base === base) arrival = 0;
      return { runner, base, run, arrival, margin: run - arrival };
    }

    function throwChoices() {
      if (!holder) return [];
      const choicesByTime = choices().map(choice => ({ ...choice, ...prediction(choice.runner, choice.base) }));
      return choicesByTime.sort((a, b) => b.margin - a.margin);
    }

    function recommendation(suggestions = throwChoices()) {
      return suggestions.find(choice => choice.margin > -.55 &&
        (distance(holder.point, BASES[choice.base]) > .1 || choice.force || choice.appeal));
    }

    function updateAuto(runner) {
      if (runner.manual || runner.out || runner.position >= 4 || runner.retouch) return;
      if (caught && (runner.from === 0 || time < pickupAt || outs >= 3)) return;
      const next = runner.touched + 1;
      if (next > 4) return;
      const force = forceOn(runner);
      const lead = order[order.indexOf(runner) - 1];
      const occupied = next < 4 && lead && !lead.out && lead.position >= next && lead.goal <= next;
      const planned = runner.planned >= next;
      // The contact model supplies the likely hit length. Reassess optional
      // legs against the actual pickup, relay and runner's remaining distance.
      const race = prediction(runner, next);
      const cushion = planned ? (caught ? .3 : .12) : .75;
      const underway = runner.goal >= next && runner.position - runner.touched >= .5;
      const safe = race.margin <= -cushion;
      const extra = time >= pickupAt && (runner.touched > runner.from || caught && timeline.ball.type === 'fly');
      runner.goal = force || (!occupied && (underway || (planned || extra) && safe)) ? next : runner.touched;
    }

    function verdict(runner, base, out, kind, gap) {
      const event = { from: runner.from, base, out, kind, at: time, gap };
      verdicts.push(event);
      return event;
    }

    function cover(fielder, to, now) {
      const from = fielderAt(timeline, fielder, now);
      const end = now + distance(from, to) / fielder.speed;
      fielder.moves.push({ from, to, start: now, end });
      return end;
    }

    function leg(from, target, receiver, base, relay) {
      const coverAt = cover(receiver, target, time);
      const end = Math.max(time + Fielding.throwTime(from.point, target, from.fielder.arm), coverAt);
      const release = time + .23;
      const record = { from: { pos: from.fielder.pos, point: from.point }, to: target, receiver: receiver.pos,
        start: time, release, end, speed: distance(from.point, target) / Math.max(.1, end - release) * 3.6 };
      route.push(record);
      flight = { leg: record, receiver, base, relay };
      holder = null;
      waitingTag = null;
    }

    function send(base, relay) {
      throwCount++;
      const from = holder;
      const receiver = receiverFor(from, base);
      const target = BASES[base];
      if (relay) {
        const cutoff = cutoffFor(from, receiver);
        if (cutoff) {
          const middle = lerp(from.point, target, .56);
          leg(from, middle, cutoff, base, receiver);
          return;
        }
      }
      leg(from, target, receiver, base, null);
    }

    function retire(runner, force = false, base = null, kind = 'catch', gap) {
      runner.out = true;
      runner.force = force;
      runner.outAt = time;
      outs++;
      verdict(runner, base, true, kind, gap);
    }

    function receive() {
      const { receiver, leg: arrived, base, relay } = flight;
      holder = { fielder: receiver, point: arrived.to };
      flight = null;
      if (relay) {
        leg(holder, BASES[base], relay, base, null);
        return;
      }
      const target = choices().find(choice => choice.base === base);
      if (target?.force || target?.appeal) {
        retire(target.runner, target.force, base, target.appeal ? 'appeal' : 'force', target.run);
        races.push({ base, arrival: time, runnerArrival: time + target.run, out: true, readAt: time });
      } else if (target) {
        waitingTag = { runner: target.runner, base, arrival: time };
      } else {
        const safe = runners.find(runner => runner.touched === base && runner.legs.length);
        if (safe) {
          const touch = safe.legs.at(-1);
          races.push({ base, arrival: time, runnerArrival: touch.at, out: false, readAt: time });
          if (touch.verdict) touch.verdict.gap = time - touch.at;
        }
      }
      decisionAt = time + (attack ? .43 : decisionWindow());
    }

    function moveRunners() {
      let front = 4.1;
      for (const runner of order) {
        if (runner.out || runner.position >= 4) continue;
        if (tick % 10 === 1) updateAuto(runner);
        const { position, from } = runner;
        let goal = runner.goal;
        if (runner.retouch) goal = from;
        if (caught && time < pickupAt && from) goal = runner.manual ? Math.min(goal, 3.99) : from;
        if (runner.waiting && time > pickupAt + 6) {
          runner.waiting = false;
          runner.goal = goal = Math.max(from === 0 ? 1 : from, runner.touched);
        }
        if (goal > position) goal = Math.max(position, Math.min(goal, front - .10));
        if (time >= runner.start) runner.position += clamp(goal - position, -runner.speed * TICK / BASE_DISTANCE, runner.speed * TICK / BASE_DISTANCE);
        const back = runner.position < position;
        const lastBag = back ? Math.ceil(position - .000001) : Math.floor(position + .000001);
        const nextBag = back ? Math.ceil(runner.position - .000001) : Math.floor(runner.position + .000001);
        if (nextBag !== lastBag) {
          const split = time - (runner.legs.at(-1)?.at ?? runner.start);
          const leg = { base: nextBag, at: time, split, peakSpeed: runner.speed, back };
          if (nextBag > 0 && (!caught || holder || throwCount)) {
            let gap;
            if (waitingTag?.runner === runner && waitingTag.base === nextBag) gap = time - waitingTag.arrival;
            leg.verdict = verdict(runner, nextBag, false, back ? 'return' : nextBag === 4 ? 'home' : 'touch', gap);
          }
          runner.legs.push(leg);
          runner.touched = nextBag;
          if (nextBag === 4 && !runner.retouch) runner.scoredAt = time;
        }
        if (runner.retouch && Math.abs(runner.position - from) < .001) runner.retouch = false;
        if (runner.position < 4) front = runner.position;
      }
    }

    function step() {
      if (time < pickupAt && (steering || handler.manualPoint)) {
        const start = handler.manualPoint || fielderAt(timeline, handler, time - TICK);
        const remaining = pickupAt - time;
        const recenter = distance(start, pickup) >= handler.speed * Math.max(.3, remaining - .12);
        const target = steering && !recenter ? {
          x: clamp((steering.absolute ? 0 : start.x) + steering.x, -65, 65),
          y: clamp((steering.absolute ? 0 : start.y) + steering.y, 0, 114)
        } : pickup;
        handler.manualPoint = Fielding.move(start, target, handler.speed * TICK);
      }
      moveRunners();
      if (!holder && !flight && !throwCount && time >= pickupAt) {
        handler.manualPoint = null;
        holder = { fielder: handler, point: pickup };
        decisionAt = time + decisionWindow();
        if (caught) {
          retire(runners[0]);
          for (const runner of runners.slice(1)) {
            if (runner.position > runner.from + .001) {
              runner.retouch = true;
              runner.position = Math.min(3.99, runner.position);
              runner.scoredAt = undefined;
            }
          }
        }
        for (const runner of order) updateAuto(runner);
      }
      if (flight && time >= flight.leg.end) receive();
      if (waitingTag) {
        const { runner, base, arrival } = waitingTag;
        const gap = Math.abs(runner.position - base);
        if (gap <= .13 && !onBag(runner.position)) {
          retire(runner, false, base, 'tag', gap * BASE_DISTANCE / runner.speed);
          races.push({ base, arrival, runnerArrival: time + gap * BASE_DISTANCE / runner.speed, out: true, readAt: time });
          waitingTag = null;
        } else if (onBag(runner.position) || Math.abs(runner.goal - base) > .01) waitingTag = null;
      }
      if (outs >= 3) return finalize();
      if (holder && !waitingTag && throwCount < 6 && time >= decisionAt) {
        const next = recommendation();
        if (next) send(next.base, distance(holder.point, BASES[next.base]) > 59);
      }
      const active = runners.some(runner => !runner.out && runner.position < 4 &&
        (runner.waiting || Math.abs(runner.position - (runner.retouch ? runner.from : runner.goal)) > .000001));
      const deciding = throwCount === 0 && time < decisionAt && !attack;
      if (!flight && holder && !deciding && time >= pickupAt + 1.15 && (!active || time >= 24)) finalize();
    }

    function advance(until, pauseAfterVerdict = Infinity) {
      const end = Math.min(2600, Math.floor(until / TICK + .000001));
      while (tick < end && !outcome) {
        time = ++tick * TICK;
        step();
        if (verdicts.length > pauseAfterVerdict && verdicts.slice(pauseAfterVerdict).some(event => event.base != null)) break;
      }
    }

    function finish() {
      if (!outcome) advance(26);
      return outcome;
    }

    function finalize() {
      const batter = runners[0];
      const plays = [];
      let ceiling = 4;
      for (const runner of order) {
        if (runner.out) {
          plays.push({ from: runner.from, to: null, at: runner.outAt, force: runner.force });
          continue;
        }
        const to = Math.min(ceiling, runner.touched);
        if (to === 4 && runner.scoredAt !== undefined) plays.push({ from: runner.from, to, at: runner.scoredAt });
        else if (to > 0) {
          plays.push({ from: runner.from, to, at: time });
          ceiling = to - 1;
        }
      }
      const thrown = plays.find(play => play.to === null && play.from !== 0);
      const hit = !caught && !batter.out && !thrown ? Math.min(3, Math.max(1, batter.touched)) :
        !caught && Rules.HITS[result.kind] && batter.touched > 0 ? Math.min(batter.touched, Rules.HITS[result.kind]) : 0;
      const hitKind = ['','single','double','triple'][hit] || null;
      const retired = plays.filter(play => play.to === null).length;
      const kind = caught && retired > 1 ? 'thrownOut' : caught && plays.some(play => play.to === 4) ? 'sacrificeFly' :
        caught ? 'flyOut' : retired >= 2 ? 'doublePlay' : batter.out ? (hitKind ? 'thrownOut' : 'groundOut') :
          thrown ? (hitKind ? 'thrownOut' : 'fieldersChoice') : hitKind || 'fieldersChoice';
      const lastRace = races.at(-1);
      const closePlay = lastRace && { out: lastRace.out, margin: lastRace.runnerArrival - lastRace.arrival,
        runSeconds: lastRace.runnerArrival, throwSeconds: lastRace.arrival };
      const advanced = runners.find(runner => runner.manual && !runner.out && runner.touched > runner.from);
      outcome = { ...result, kind, liveRunners: plays, hitKind, closePlay,
        manualRun: Boolean(advanced), runner: advanced?.id };
      timeline.kind = kind;
      timeline.callAt = time;
      timeline.duration = time + .62;
    }
  }

  function baseRace({ options, attempts, thrownAt, pickoff = false }) {
    const target = pickoff ? thrownAt.from : thrownAt.from + 1;
    const thrower = pickoff ? 'P' : 'C';
    const positions = { C: [0, -2], ...Sim.FIELD_POSITIONS };
    const fielders = Object.entries(positions).map(([pos, [x, y]]) => {
      const player = pos === 'P' ? options.pitcher : options.fielders?.find(p => p.pos === pos);
      return { player, pos, start: { x, y }, moves: [] };
    });
    const source = fielders.find(fielder => fielder.pos === thrower).start;
    const arm = pickoff ? 64 : options.fielders?.find(player => player.pos === 'C')?.stats.arm;
    const end = .67 + Fielding.throwTime(source, BASES[target], arm);
    const receiver = receivers[target];
    const margin = thrownAt.margin;
    const out = thrownAt.kind === 'caughtStealing' || thrownAt.kind === 'pickoff';
    const arrival = Math.max(.82, end - margin);
    const route = [{ start: .27, release: .54, end, from: { point: source, pos: thrower }, to: BASES[target],
      receiver, speed: distance(source, BASES[target]) / (end - .54) * 3.6 }];
    const runners = attempts.map(attempt => {
      const { from, lead } = attempt;
      const player = options.runners?.find(runner => runner.id === options.game.bases[from - 1]);
      const id = options.game.bases[from - 1];
      const origin = lerp(BASES[from], BASES[from + 1], .08 + lead * .045);
      const base = pickoff ? from : from + 1;
      const at = attempt === thrownAt ? arrival : end - .16;
      return { id, player, from, origin, start: .08, slide: true,
        legs: [{ base, at, split: at - .08, peakSpeed: distance(origin, BASES[base]) / (at - .08) }] };
    });
    const fielder = fielders.find(fielder => fielder.pos === receiver);
    fielder.moves.push({ to: BASES[target], start: 0, end: Math.min(end, .79) });
    const callAt = Math.max(end, ...runners.map(runner => runner.legs[0].at));
    return { baseRace: pickoff ? '견제' : '도루', kind: thrownAt.kind, target, duration: callAt + .62, callAt,
      ball: { distance: 0, spray: 0 }, landing: BASES[target], landingZ: 0, pickup: source,
      landAt: 0, air: 0, pickupAt: 0, height: 0, exitAngle: 0,
      fielders, runners, route, races: [{ base: target, arrival: end, runnerArrival: arrival, readAt: callAt, out }],
      verdicts: [{ from: thrownAt.from, base: target, out, kind: pickoff ? 'return' : 'steal', at: callAt, gap: Math.abs(margin) }]
    };
  }

  function homeRunClock(p) {
    const first = p.runners[0].legs[0].at;
    const firstShot = 3.30;
    const flight = 2.62;
    // Keep a beat for the crowd and first base, then cover the remaining
    // bases at double speed or faster within the broadcast's time budget.
    const openingRate = first / firstShot;
    const trotRate = Math.max(openingRate * 2, (p.callAt - first) / 3.10);
    const call = firstShot + (p.callAt - first) / trotRate;
    const finish = call + .30;
    const toTimeline = time => time <= firstShot ? time * openingRate :
      time <= call ? first + (time - firstShot) * trotRate :
        p.callAt + clamp((time - call) / (finish - call)) * (p.duration - p.callAt);
    return { flight, firstShot, finish, toTimeline };
  }

  function arc(from, to, u, rise, a = 0, b = 0) {
    return { ...lerp(from, to, u), z: a * (1 - u) + b * u + 4 * rise * u * (1 - u) };
  }

  function ballAt(p, t) {
    const leg = p.route.find(leg => t >= leg.start && t <= leg.end);
    if (leg) return { ...arc(leg.from.point, leg.to, clamp((t - leg.release) / (leg.end - leg.release)), 1.8, 1.35, 1.45), leg };
    const arrived = p.route.findLast(leg => t >= leg.end);
    if (arrived) return { ...arrived.to, z: 1.45 };
    if (t >= p.pickupAt && !p.homeRun) return { ...p.pickup, z: 1.35 };
    if (p.ground && t >= p.landAt) {
      const u = clamp((t - p.landAt) / (p.pickupAt - p.landAt));
      return { ...lerp(lerp(BASES[0], p.landing, .25), p.pickup, 1 - (1 - u) ** 1.55),
        z: Math.abs(Math.sin(u * 3 * Math.PI)) * (1 - u) * .55 };
    }
    if (t <= p.air || p.homeRun) {
      return arc(BASES[0], p.ground ? lerp(BASES[0], p.landing, .25) : p.landing,
        clamp(t / (p.ground ? p.landAt : p.air)), p.height, 1.05, p.landingZ);
    }
    const u = clamp((t - p.air) / (p.pickupAt - p.air));
    return { ...lerp(p.landing, p.pickup, 1 - (1 - u) ** 2), z: 4 * u * (1 - u) * (p.wall ? 1.4 : .64) };
  }

  function stride(u, accelerate, brake) {
    const ramp = .13;
    const head = accelerate ? ramp : 0;
    const tail = brake ? ramp : 0;
    const normalization = 1 - (head + tail) / 2;
    if (u < head) return u * u / (2 * ramp * normalization);
    if (u > 1 - tail) return 1 - (1 - u) ** 2 / (2 * ramp * normalization);
    return (u - head / 2) / normalization;
  }

  function runnerAt(runner, t) {
    if (runner.position !== undefined) {
      const at = clamp(runner.position, 0, 4);
      const base = Math.min(3, Math.floor(at));
      const direction = Math.sign(runner.goal - at);
      const facing = (Math.sign(BASES[base + 1].x - BASES[base].x) || 1) * (direction < 0 ? -1 : 1);
      const running = !runner.out && at < 4 && (direction || runner.retouch) && t >= runner.start;
      return { ...lerp(BASES[base], BASES[base + 1], at - base), facing,
        pose: running ? 'run' : 'ready', direction: runner.retouch ? -1 : direction };
    }
    let lastAt = runner.start;
    let point = runner.origin ?? BASES[runner.from];
    for (const [i, leg] of runner.legs.entries()) {
      const dest = lerp(point, BASES[leg.base], runner.stopShort ?? 1);
      const dx = dest.x - point.x;
      if (t < leg.at) {
        const u = clamp((t - lastAt) / (leg.at - lastAt));
        const last = i === runner.legs.length - 1;
        // Bend the route outside the diamond while still crossing the bag.
        const step = stride(u, i === 0, last);
        const bend = (i || !last ? .048 : 0) * Math.sin(Math.PI * step);
        return { x: lerp(point, dest, step).x + (dest.y - point.y) * bend,
          y: lerp(point, dest, step).y - dx * bend, facing: Math.sign(dx) || 1,
          pose: last && runner.slide && u > .88 ? 'slide_feet' : u > 0 ? 'run' : 'ready',
          poseTime: last && runner.slide && u > .88 ? (u - .88) / .12 * .46 : undefined };
      }
      point = dest;
      lastAt = leg.at;
    }
    const last = runner.legs.at(-1)?.base;
    return { ...point, facing: last === 2 || last === 3 ? -1 : 1,
      pose: runner.slide && t - lastAt < .24 ? 'slide_feet' : 'ready', poseTime: .46 };
  }

  function fielderAt(p, fielder, t) {
    const move = fielder.moves.findLast(move => t >= move.start);
    const point = fielder.manualPoint || (move ? lerp(move.from || fielder.start, move.to,
      clamp((t - move.start) / (move.end - move.start || 1))) : fielder.start);
    const throwing = p.route.find(leg => leg.from.pos === fielder.pos && t >= leg.start && t - leg.release < .22);
    const reception = p.route.find(leg => leg.receiver === fielder.pos && Math.abs(leg.end - t) < .20);
    const pickup = move?.to === p.pickup && Math.abs(t - p.pickupAt) < .19;
    const facing = Math.sign((throwing?.to.x ?? reception?.from.point.x ?? move?.to.x ?? 0) - point.x) || 1;
    const tag = reception && p.races.find(race => Math.abs(race.arrival - reception.end) < TICK + .001 && (p.baseRace || race.base > 1));
    return { ...point, facing, pose: throwing ? 'throw' : reception ? tag ? 'tag_base' : reception.receiver === '1B' ? 'first_catch' : 'catch_high' : pickup ? p.ground ? 'field_ground' : p.caught ? 'catch_high' : 'field_ground' :
        move && t < move.end - .015 ? 'run' : 'ready',
      poseTime: throwing ? .29 + t - throwing.release : reception ? .2 + t - reception.end :
        pickup ? .19 + t - p.pickupAt : undefined };
  }

  return { build, baseRace, homeRunClock, ballAt, runnerAt, fielderAt, names };
});
