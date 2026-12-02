// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps, and the renderer paints what is there. Screens: title, countdown,
// race, paused, finish.
//
// ?seed=N fixes the rival wobble. ?shot=start|play|finish|duel (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, TOTAL_KEY } from './config.js';
import { createRace, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESET, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(() => seed / 4294967296);
const renderer = createRenderer(canvas);
const audio = createAudio();
const events = { lastLapSeen: 1 };

function readBest(key) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off: the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race.state, scene.screen, readBest(TOTAL_KEY), { wide: scene.wide });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let bestTotal = readBest(TOTAL_KEY);
  let bestLap = readBest(BEST_KEY);
  race.state.bestLap = bestLap;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function inButton(click, button) {
    return click && click.x >= button.x && click.x <= button.x + button.w
      && click.y >= button.y && click.y <= button.y + button.h;
  }

  function startRace() {
    audio.unlock();
    events.lastLapSeen = 1;
    race.startCountdown();
    screen = SCREEN_COUNTDOWN;
    announce('Countdown. Get ready.');
  }

  function endRace() {
    screen = SCREEN_FINISH;
    const r = race.state.results;
    if (r && r.totalMs > 0 && (!bestTotal || r.totalMs < bestTotal)) {
      bestTotal = r.totalMs;
      saveBest(TOTAL_KEY, bestTotal);
    }
    if (r && r.bestLapMs > 0 && (!bestLap || r.bestLapMs < bestLap)) {
      bestLap = r.bestLapMs;
      saveBest(BEST_KEY, bestLap);
      race.state.bestLap = bestLap;
    }
    announce(`Finished P${r ? r.position : '?'} in ${r ? r.totalMs : 0} ms.`);
  }

  const raceEvents = {
    get lastLapSeen() {
      return events.lastLapSeen;
    },
    set lastLapSeen(v) {
      events.lastLapSeen = v;
    },
    onCount(final) {
      audio.count(final);
    },
    onGo() {
      audio.count(true);
      announce('Go!');
    },
    onLap(lap) {
      audio.lap();
      race.state.message = lap > 3 ? '' : `LAP ${lap} / 3`;
      race.state.messageUntil = race.state.raceTime + 1800;
    },
  };

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESET && screen === SCREEN_RACE) {
      race.resetPlayer();
      announce('Back on track.');
    }
    if (screen === SCREEN_TITLE) {
      if ((actions & ACTION_CONFIRM) || inButton(click, renderer.buttons.start)) startRace();
    } else if (screen === SCREEN_FINISH) {
      if ((actions & ACTION_CONFIRM) || inButton(click, renderer.buttons.again)) {
        race.toTitle();
        screen = SCREEN_TITLE;
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM) || click) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
    } else if (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    const state = race.state;
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        const drive = screen === SCREEN_RACE ? input.drive() : null;
        const before = state.screen;
        race.step(STEP, drive, raceEvents);
        if (before === SCREEN_COUNTDOWN && state.screen === SCREEN_RACE) screen = SCREEN_RACE;
        if (state.screen === SCREEN_FINISH && screen !== SCREEN_FINISH) endRace();
        accumulator -= STEP;
      }
      if (screen === SCREEN_RACE) {
        audio.engine(state.player.speed, state.player.nitro === 1, true);
        audio.skid(state.player.skid);
      }
    } else {
      accumulator = 0;
      audio.engine(0, false, false);
      audio.skid(0);
    }
    renderer.draw(state, screen, bestTotal, { wide: screen === SCREEN_TITLE || screen === SCREEN_FINISH });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberline GP. Press Enter or click to start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
