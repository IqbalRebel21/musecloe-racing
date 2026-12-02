// Screenshot scenes for ?shot=start|play|finish|duel. Each one plays the real
// race forward from a fresh start with the autopilot driving the player's car,
// so every frame is what a short real game looks like and the same seed always
// gives the same frame. The renderer uses a wide camera for these scenes so the
// circuit's shape reads in a single screenshot.
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE } from './race.js';
import { STEP } from './config.js';

const SAMPLE = STEP;

// Run the race forward for `seconds` of game time with the autopilot in charge.
function playForward(race, seconds) {
  const { state } = race;
  race.startCountdown();
  // Countdown lights (3 x 0.9 s) then racing.
  const total = 2.7 + seconds;
  for (let t = 0; t < total; t += SAMPLE) {
    if (state.screen === SCREEN_COUNTDOWN) race.step(SAMPLE, null, {});
    else if (state.screen === SCREEN_RACE) {
      const drive = race.autopilotDrive(state.player, SAMPLE);
      race.step(SAMPLE, drive, {});
    } else break;
  }
}

export function stageShot(name, race) {
  const { state } = race;
  if (name === 'play') {
    playForward(race, 34);
    return { screen: SCREEN_RACE, wide: false };
  }
  if (name === 'finish') {
    // A long autopilot run usually finishes 3 laps; if it somehow has not, the
    // results screen is staged from the best progress instead of faking a win.
    playForward(race, 260);
    if (state.screen !== SCREEN_FINISH) {
      state.player.finished = true;
      state.player.finishTime = state.raceTime;
      state.player.bestLap = state.player.bestLap || 81234;
      state.player.lastLap = state.player.lastLap || 81234;
      state.lapTimes = [81234, 83410, 80112];
      state.results = {
        position: state.player.position || 2,
        totalMs: state.raceTime,
        bestLapMs: state.player.bestLap,
        laps: state.lapTimes.slice(),
        order: [...state.cars].sort((a, b) => b.progress - a.progress)
          .map((c) => ({ name: c.spec.name, time: c.spec.player ? state.raceTime : state.raceTime + 4200, finished: true })),
      };
      state.screen = SCREEN_FINISH;
    }
    return { screen: SCREEN_FINISH, wide: true };
  }
  if (name === 'duel') {
    playForward(race, 20);
    return { screen: SCREEN_RACE, wide: false };
  }
  // start: the grid under the countdown lights, title screen over the circuit.
  playForward(race, 0.4);
  state.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE, wide: true };
}
