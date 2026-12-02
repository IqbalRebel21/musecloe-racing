// One racing car: arcade physics on a velocity vector. Forward speed comes from
// throttle and braking; steering rotates the heading; grip bleeds off the sideways
// component, so hard steering at speed slides into a drift with skid marks. The
// same class drives the player and the AI — only the input source differs.
import { PHYSICS } from './config.js';

export function createCar(spec, x, y, heading) {
  return {
    spec,
    x, y,
    heading,
    vx: 0, vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    nitro: 0,
    nitroMeter: 1,
    offTrack: false,
    drifting: false,
    distance: 0,
    trackIndex: 0,
    lap: 1,
    nextCheckpoint: 0,
    lapStart: 0,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lastLap: 0,
    progress: 0,
    wrongWay: false,
    skid: 0,
    spin: 0,
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// `drive` is { throttle: 0..1, brake: 0..1, steer: -1..1, nitro: bool }.
// `onRoad` is true while the car is on asphalt. Returns events for the race.
export function stepCar(car, drive, onRoad, dt) {
  const p = PHYSICS;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  // Split velocity into forward and sideways parts relative to the heading.
  let forward = car.vx * fx + car.vy * fy;
  let lateral = -car.vx * fy + car.vy * fx;

  const top = drive.nitro && car.nitroMeter > 0 ? p.topSpeed * 1.19 : p.topSpeed;
  const roadTop = onRoad ? top : Math.min(top, 265);
  if (drive.throttle > 0 && forward < roadTop) {
    forward += (p.accel + (drive.nitro && car.nitroMeter > 0 ? p.nitroAccel : 0)) * drive.throttle * dt;
  }
  if (drive.brake > 0) {
    forward -= p.brake * drive.brake * dt;
    if (forward < -p.reverseMax) forward = -p.reverseMax;
  }
  // Rolling drag and air drag.
  forward -= forward * p.drag * dt * (onRoad ? 1 : 1.9);
  if (drive.throttle <= 0 && drive.brake <= 0) forward -= forward * 0.35 * dt;

  // Steering bites harder as speed builds, then eases off near top speed.
  const speedFactor = clamp(Math.abs(forward) / 320, 0, 1) * (1 - clamp(Math.abs(forward) / p.topSpeed, 0, 1) * 0.38);
  const dir = forward >= 0 ? 1 : -1;
  car.heading += drive.steer * p.steerRate * speedFactor * dir * dt;
  car.steer = drive.steer;

  // Nitro burns the meter; it refills slowly and faster on asphalt.
  if (drive.nitro && car.nitroMeter > 0 && forward > 120) {
    car.nitro = 1;
    car.nitroMeter = Math.max(0, car.nitroMeter - dt / 2.6);
  } else {
    car.nitro = 0;
    car.nitroMeter = Math.min(1, car.nitroMeter + dt * (onRoad ? 0.055 : 0.02));
  }

  // Grip: a hard steer at speed breaks traction and the car drifts.
  car.drifting = onRoad && Math.abs(drive.steer) > 0.72 && Math.abs(forward) > 400;
  const grip = onRoad ? (car.drifting ? p.gripDrift : p.gripRoad) : p.gripGrass;
  lateral *= Math.exp(-grip * dt);
  if (car.drifting) car.skid = Math.min(1, car.skid + dt * 3);
  else car.skid = Math.max(0, car.skid - dt * 4);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  car.vx = nfx * forward - nfy * lateral;
  car.vy = nfy * forward + nfx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.offTrack = !onRoad;
  return { drifting: car.drifting };
}

// Push two cars apart on contact and trade a little speed, like bumper karts.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = PHYSICS.carRadius * 2 - 4;
  if (d <= 0.01 || d >= min) return false;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.55;
    a.vx -= nx * impulse; a.vy -= ny * impulse;
    b.vx += nx * impulse; b.vy += ny * impulse;
  }
  return true;
}

// Soft wall: beyond the grass verge the car is pushed back and scrubbed of speed.
// It does not touch car.trackIndex: updateProgress owns that, so the previous
// frame's index is still there when it checks for a crossed line.
export function keepOnGround(car, track) {
  const near = track.nearest(car.x, car.y, car.trackIndex);
  const over = near.dist - track.halfWidth;
  if (over > 46) {
    const pt = track.pointAt(near.index);
    const dx = pt[0] - car.x;
    const dy = pt[1] - car.y;
    const d = Math.hypot(dx, dy) || 1;
    car.x += (dx / d) * (over - 46);
    car.y += (dy / d) * (over - 46);
    car.vx *= 0.55; car.vy *= 0.55;
    return true;
  }
  return false;
}
