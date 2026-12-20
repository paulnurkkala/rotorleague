# Rotor League

A local 3v3 FPV sport prototype. Fly blue with two bot teammates against three orange bots. The higher score after five minutes wins. Ties go to sudden death.

## Run locally

Use Node 22+ with npm, Git, Python with pip, and a desktop browser with WebGL 2. Tested on Windows with Node 24, Python 3.11 and Edge.

```sh
npm ci
npm run setup
npm start
```

Open [localhost](http://127.0.0.1:5173). Set the PORT environment variable before launch for another port. Run `npm run build` after source changes and reload the browser. There is no hosted service or account requirement.

Setup downloads Zig 0.13.0 to .tools and a [pinned FPVsim checkout](https://github.com/protocol113/FPVsim/tree/913b5eebfc1a7bdfc7b37396b7067ea1f25b98e2) to .upstream. The build bundles the required flight modules locally. The firmware, dependencies, compilers, generated web files and native binaries stay outside version control.

## First flight

Hold W at kickoff to reach midfield. Fly into the ball, then ease back on pitch to line up the orange ring. Hold Space to charge for up to one second, then release. The white reticle follows the FPV camera. Yellow dots predict the free shot including your velocity. Cyan dots show teammate movement for roughly the next second. An orange arc warns of a closing opponent. No assisted steering is applied to a pass.

| Keyboard | Action |
| --- | --- |
| W / S | Pitch forward / backward |
| A / D | Roll left / right |
| Q / E | Yaw left / right |
| Left Shift / Left Ctrl | Climb / descend |
| Space | Hold and release to throw |
| R | Return to starting position and drop possession |
| Esc | Pause or resume |

Keyboard mode uses attitude and climb assists through the same Betaflight loop. For Acro, connect a USB game controller or FPV transmitter in joystick mode and move a stick. In **Controls → Radio / USB**, choose the device, map and invert channels using the live meters, and select a spring-loaded button or axis for throw. Check throttle travel and direction before starting. The simulator arms automatically in midair. Actual rates start at 200 center, 540/340/240 max and 0.10/0.10/0 expo. Max rates and camera tilt are saved in browser storage. Reopen Controls from the main menu to change the setup.

## Rules under test

- The cage is 120 × 70 × 60 m. Ring centers sit 20 m high, 10 m inside each end. A free ball has to clear the ring in the attacking direction. The backs of both goals are playable.
- The ball drops under 1.4 m/s² effective gravity with linear drag of 0.45/s. Wall restitution is 0.85. The 1.35 m catch radius uses swept motion. Contact transfers possession above 2 m/s closing speed, with brief anti-retackle protection.
- A catch transfers 9.5% of relative velocity, capped at 4 m/s, plus a short downward bump. A harder interception increases the load for one second. Normal load adds 12% mass, 20% drag area and 5% inertia. Match direction and speed for a clean reception.
- The charge sets launch speed from 12 to 38 m/s along the camera axis. The ball inherits 65% of drone velocity. The former thrower cannot recatch for 0.4 s.
- Later playtest reminder — compare the current charged release with **Option C**, a short toss above the drone followed by a physical strike. Only the charged release is active.

## Architecture

[core/arena.h](core/arena.h) is the C boundary for one match. [core/arena.cpp](core/arena.cpp) contains the fixed-step match, bots, interactions, trajectory prediction and scoring. It has no browser or rendering dependency. The same source builds to standalone WebAssembly and a native library. A Unity client can call the C exports with P/Invoke. Use sequential 32-bit floats, a C calling convention and a native pointer to the match. The host owns the simulation clock.

1. Call `arena_reset(mask)`. Each set bit chooses an externally flown pilot, with slots 0–2 blue and 3–5 orange. The local worker uses mask 1. Mask 0 runs six bots. Use one writer per slot.
2. At 250 Hz, take the last corrected position, velocity and load for each external pilot. Run its flight adapter for 4 ms. Write the resulting position, velocity, unit optical axis and throw switch into the slot. Positions use north/east/up, metres and seconds.
3. Call `arena_step()` exactly once. Read the corrected snapshot, including any collision impulses, before advancing the next interval. While restart is positive, skip flight and keep stepping the match. Reset aircraft orientation at kickoff. Render snapshots independently.
4. For network play, place the single match authority on a server. Pilot slots are ready for other flight adapters. Transport, validation, prediction and reconciliation are future work.

The browser host runs [FPVsim's Pro Spec profile](https://github.com/protocol113/FPVsim/blob/913b5eebfc1a7bdfc7b37396b7067ea1f25b98e2/sim/src/physics/aircraft-components.ts) and Betaflight SITL in a worker at 8 kHz, 32 steps per match tick. A virtual 500 Hz receiver feeds the firmware. A hard mechanical RPM guard backs up its limiter. The 1.2 kg 7-inch 6S build follows [MultiGP's class specifications](https://www.multigp.com/class-specifications/) and the [IO26 Pro Spec 13K format](https://www.multigp.com/io26/race-formats/). The aircraft is an engineering baseline. The shipped SITL firmware has not been verified as the event KAACK build.

The five bots use a reduced acceleration and velocity model with shared possession and collision rules. The full human flight adapter still depends on TypeScript and the upstream WASM firmware. A native port needs an equivalent flight adapter or embedded runtime. Only the match core has been built natively. Compare stick traces, hover, rate response, load transitions and RPM before switching flight engines.

## Verification

- `npm test` builds and runs the match and real SITL tests.
- `node scripts/build.mjs --native` also builds the shared library under build/ and runs a native match check. The first native compilation may take several minutes.
- With the server running, `node scripts/smoke.mjs` launches headless Edge, exercises keyboard play, checks a synthetic USB controller and saves screenshots under build/. Set BROWSER to chrome to use an installed Chrome instead. Match PORT to the running server.

## Distribution

This is a local prototype. Review [upstream licensing](https://github.com/protocol113/FPVsim#licensing) before distributing a build. The pinned repository identifies the Betaflight derivative as GPLv3 and references a separate corresponding source tree. The checkout does not contain that tree or a clear application-wide license. Resolve application reuse permission and obtain the matching firmware source before publishing a bundle. Retain third-party library and font notices.
