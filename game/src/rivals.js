// Rival AI: each rival chases a point on the racing line ahead of it, brakes for
// tight corners, and uses nitro on straights. A gentle rubber band keeps the pack
// together — a rival far behind the player gains a little pace, one far ahead
// loses a little — so overtakes happen instead of processions.
import { CARS } from './config.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createRivalDriver(car, skill) {
  return { car, skill, wobble: Math.random() * Math.PI * 2 };
}

// How sharply the track bends ahead of `index`, over the next `ahead` samples.
function bendAhead(track, index, ahead) {
  const h0 = track.heading[index];
  const h1 = track.heading[(index + ahead) % track.points.length];
  return Math.abs(angleDiff(h1, h0));
}

export function driveRival(driver, track, playerProgress, dt) {
  const car = driver.car;
  // Look further ahead the faster the car goes, and aim slightly inside the corner.
  const look = Math.floor(26 + car.speed * 0.075);
  const targetIndex = (car.trackIndex + look) % track.points.length;
  const target = track.pointAt(targetIndex);
  const lat = track.lateral(target[0], target[1], targetIndex);
  const aimX = target[0] + Math.cos(track.heading[targetIndex] + Math.PI / 2) * lat * 0.35;
  const aimY = target[1] + Math.sin(track.heading[targetIndex] + Math.PI / 2) * lat * 0.35;
  const want = Math.atan2(aimY - car.y, aimX - car.x);
  const diff = angleDiff(want, car.heading);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake for the corner ahead; the less skilled the rival, the earlier it lifts.
  const bend = bendAhead(track, car.trackIndex, Math.floor(40 + car.speed * 0.06));
  const brake = bend > 0.55 && car.speed > 300 + driver.skill * 120 ? 1 : 0;
  const throttle = brake ? 0.25 : 1;

  // Rubber band against the player's total progress (laps count too).
  const gap = playerProgress - car.progress;
  const band = gap > 900 ? 1.07 : gap < -900 ? 0.94 : 1;
  const skillTop = 0.9 + driver.skill * 0.12;

  // Nitro only on a straight, when the tank is at least half full.
  const nitro = bendAhead(track, car.trackIndex, 60) < 0.12 && car.nitroMeter > 0.5 && car.speed > 300;

  return {
    throttle: throttle * band * skillTop,
    brake,
    steer: steer + Math.sin(driver.wobble + car.distance * 0.002) * 0.03,
    nitro,
  };
}

export function rivalNames() {
  return CARS.filter((c) => !c.player).map((c) => c.name);
}
