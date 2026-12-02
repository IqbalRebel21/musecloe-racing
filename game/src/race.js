// The race itself: a state machine (title → countdown → racing → finished) over
// four cars on the track. Laps count only when every checkpoint was passed in
// order, positions come from total progress, and the clock runs from GO to the
// player's finish. The autopilot drives the player's car for screenshots.
import { CARS, LAPS, STEP } from './config.js';
import { createTrack } from './track.js';
import { collideCars, createCar, keepOnGround, stepCar } from './car.js';
import { createRivalDriver, driveRival } from './rivals.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

export function createRace(seedRandom) {
  const track = createTrack();
  const cars = [];
  const drivers = [];
  const start = track.pointAt(0);
  const startHeading = track.heading[0];
  // Grid: two rows of two, just behind the finish line, player at the back-left
  // so the three rivals are ahead in the opening shot.
  const slots = [
    { d: -34, side: -52 }, { d: -34, side: 52 },
    { d: -92, side: -52 }, { d: -92, side: 52 },
  ];
  CARS.forEach((spec, i) => {
    const slot = slots[i];
    const px = Math.cos(startHeading);
    const py = Math.sin(startHeading);
    const nx = -py;
    const ny = px;
    const car = createCar(spec, start[0] + px * slot.d + nx * slot.side, start[1] + py * slot.d + ny * slot.side, startHeading);
    car.trackIndex = 0;
    cars.push(car);
    if (!spec.player) drivers.push(createRivalDriver(car, 0.45 + i * 0.22));
  });

  const state = {
    track,
    cars,
    player: cars[0],
    screen: SCREEN_TITLE,
    countdown: 0,
    countStep: -1,
    raceTime: 0,
    lapTimes: [],
    positions: [1, 2, 3, 4],
    message: '',
    messageUntil: 0,
    skids: [],
    particles: [],
    bestLap: 0,
    bestTotal: 0,
    results: null,
    random: seedRandom,
  };

  function resetCarToTrack(car) {
    const idx = car.trackIndex;
    const pt = track.pointAt(idx);
    car.x = pt[0];
    car.y = pt[1];
    car.heading = track.heading[idx];
    car.vx = 0; car.vy = 0; car.speed = 0;
  }

  function updateProgress(car) {
    const near = track.nearest(car.x, car.y, car.trackIndex);
    const prev = car.trackIndex;
    car.trackIndex = near.index;
    // Moving backwards across the start sample means going the wrong way.
    const delta = ((near.index - prev + track.points.length / 2) % track.points.length) - track.points.length / 2;
    const travelled = delta * (track.length / track.points.length);
    car.distance += Math.max(0, travelled);
    car.progress = (car.lap - 1) * track.length + track.distanceAlong(near.index);
    // Wrong way only when driving forwards the wrong way round the track
    // (reversing out of a wall does not count).
    const forwardSpeed = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
    car.wrongWay = travelled < -6 && forwardSpeed > 60;
    car.offTrack = near.dist > track.halfWidth;
    // Checkpoints in order; the finish line only counts with all three passed.
    // A sample is crossed when it lies on the forward step from prev to near.
    const n = track.points.length;
    const stepFwd = (near.index - prev + n) % n;
    const next = track.checkpoints[car.nextCheckpoint];
    if (next !== undefined) {
      const toNext = (next - prev + n) % n;
      if (toNext <= stepFwd && toNext < 100) {
        car.nextCheckpoint += 1;
        if (car.spec.player) {
          state.message = car.nextCheckpoint === 3 ? 'LAST CHECKPOINT' : 'CHECKPOINT';
          state.messageUntil = state.raceTime + 1400;
        }
      }
    }
    // Finish line: the forward step wraps from the end of the loop back to 0.
    const toLine = (n - prev) % n;
    if (toLine <= stepFwd && toLine < 100 && toLine > 0 && car.nextCheckpoint >= 3) {
      const lapMs = state.raceTime - car.lapStart;
      car.lastLap = lapMs;
      if (!car.bestLap || lapMs < car.bestLap) car.bestLap = lapMs;
      if (car.spec.player) state.lapTimes.push(lapMs);
      car.lap += 1;
      car.nextCheckpoint = 0;
      car.lapStart = state.raceTime;
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
      }
    }
  }

  function updatePositions() {
    const order = [...cars].sort((a, b) => b.progress - a.progress);
    order.forEach((car, i) => {
      car.position = i + 1;
    });
    state.positions = cars.map((c) => c.position);
  }

  function finishRace() {
    const player = state.player;
    const order = [...cars].sort((a, b) => (a.finished ? a.finishTime : Infinity) - (b.finished ? b.finishTime : Infinity) || b.progress - a.progress);
    state.results = {
      position: order.indexOf(player) + 1,
      totalMs: player.finishTime,
      bestLapMs: player.bestLap,
      laps: state.lapTimes.slice(),
      order: order.map((c) => ({ name: c.spec.name, time: c.finished ? c.finishTime : 0, finished: c.finished })),
    };
    // Freeze the HUD position pill on the final result, not the live progress.
    order.forEach((car, i) => {
      car.position = i + 1;
    });
    state.screen = SCREEN_FINISH;
  }

  return {
    state,
    startCountdown() {
      cars.forEach((car) => {
        car.vx = 0; car.vy = 0; car.speed = 0; car.lap = 1;
        car.nextCheckpoint = 0; car.lapStart = 0; car.finished = false;
        car.finishTime = 0; car.bestLap = 0; car.lastLap = 0; car.distance = 0;
        car.progress = track.distanceAlong(car.trackIndex);
      });
      state.raceTime = 0;
      state.lapTimes = [];
      state.results = null;
      state.screen = SCREEN_COUNTDOWN;
      state.countdown = 0;
      state.countStep = -1;
      updatePositions();
    },
    toTitle() {
      state.screen = SCREEN_TITLE;
    },
    step(dt, playerDrive, events) {
      if (state.screen === SCREEN_COUNTDOWN) {
        state.countdown += dt;
        const step = Math.floor(state.countdown / 0.9);
        if (step !== state.countStep) {
          state.countStep = step;
          if (events && events.onCount) events.onCount(step >= 3);
        }
        if (state.countdown >= 2.7) {
          state.screen = SCREEN_RACE;
          state.raceTime = 0;
          cars.forEach((c) => { c.lapStart = 0; });
          if (events && events.onGo) events.onGo();
        }
        return;
      }
      if (state.screen !== SCREEN_RACE) return;
      state.raceTime += dt * 1000;
      const player = state.player;
      drivers.forEach((driver) => {
        const drive = driveRival(driver, track, player.progress, dt);
        const onRoad = track.nearest(driver.car.x, driver.car.y, driver.car.trackIndex).dist <= track.halfWidth;
        stepCar(driver.car, drive, onRoad, dt);
      });
      const near = track.nearest(player.x, player.y, player.trackIndex);
      stepCar(player, playerDrive, near.dist <= track.halfWidth, dt);
      cars.forEach((car) => {
        keepOnGround(car, track);
        updateProgress(car);
      });
      for (let i = 0; i < cars.length; i += 1) {
        for (let j = i + 1; j < cars.length; j += 1) collideCars(cars[i], cars[j]);
      }
      updatePositions();
      // Skid marks and dust, capped so the arrays never grow without bound.
      cars.forEach((car) => {
        if (car.drifting && state.skids.length < 420) {
          state.skids.push({ x: car.x, y: car.y, heading: car.heading, life: 1 });
        }
        if (car.offTrack && car.speed > 120 && state.particles.length < 160 && Math.random() < 0.5) {
          state.particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.7 });
        }
      });
      state.skids.forEach((s) => { s.life -= dt * 0.12; });
      state.skids = state.skids.filter((s) => s.life > 0);
      state.particles.forEach((pt) => {
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
      });
      state.particles = state.particles.filter((pt) => pt.life > 0);
      if (player.finished) {
        // Let the rivals roll on briefly so the results board has times.
        const done = cars.filter((c) => c.finished).length;
        if (done >= 2 || state.raceTime - player.finishTime > 20000) finishRace();
        else {
          // Rivals still racing get their finish stamped as they cross.
          cars.forEach((c) => {
            if (!c.finished && c.lap > LAPS) { c.finished = true; c.finishTime = state.raceTime; }
          });
        }
      }
      if (events && events.onLap && player.lap > (events.lastLapSeen || 1)) {
        events.lastLapSeen = player.lap;
        events.onLap(player.lap);
      }
    },
    resetPlayer() {
      resetCarToTrack(state.player);
    },
    autopilotDrive(car, dt) {
      // The same racing-line logic as the rivals, tuned for the player's car.
      const driver = { car, skill: 0.8, wobble: 1.3 };
      return driveRival(driver, track, car.progress, dt);
    },
    updatePositions,
    formatTime,
  };
}
