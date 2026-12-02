# EMBERLINE GP — Sunset Ridge Circuit

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/IqbalRebel21/musecloe-racing/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/IqbalRebel21/musecloe-racing/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down arcade racing game, made from scratch for the make.fun bounty
**"Make the best racing game"** (`best-racing-game-20261202-2000`, $100 pot).

## The game

Four cars, three laps around the Sunset Ridge Circuit — a closed loop with a
long start straight, a fast right-hander, a tight hairpin and an S-curve.
You drive the red Ember car against three AI rivals (Mira, Koda, Sable) who
follow the racing line, brake for corners, use nitro on straights, and
rubber-band to keep the pack fighting.

- **Arcade handling** — acceleration, braking, speed-sensitive steering,
  drifting with skid marks, and a nitro boost (SPACE) that refills over time.
- **Real race rules** — countdown lights, checkpoints in order before a lap
  counts, live position (P1–P4), lap counter, race timer, last/best lap,
  minimap, wrong-way warning, and a results board with total and best-lap times.
- **Off-track matters** — grass slows you down and kills grip; the verge
  pushes you back. Bumping rivals trades speed like bumper karts.
- **Synthesised sound** — engine hum, skid noise, countdown beeps and a
  finish fanfare, all generated with WebAudio. No audio files.
- **Original art** — the track, kerbs, grandstands, trees and cars are all
  drawn in code. No assets, no network requests.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W, ↓ / S | Accelerate / brake & reverse |
| ← → / A D | Steer |
| Space | Nitro boost |
| R | Reset to the track |
| P / Esc | Pause |
| M | Mute |
| Enter / click | Start, confirm, race again |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Node.js 22.18 or later. The game is plain static files under `game/` —
`game/index.html` opens in desktop Chrome and plays offline.

## Screenshots

`?shot=start|play|finish|duel` stages a real race scene (the autopilot drives
your car) for screenshots; see `shots.json`.

## Hand-in

`main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored `vendor/makefun-game.ts` library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
