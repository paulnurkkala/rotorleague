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

Hold W at kickoff to reach midfield. Face the gold ball as you fly into it, then ease back on pitch to line up the orange ring. Hold Space or the mapped throw switch to charge for up to one second, then release. Cyan dots show teammate movement for roughly the next second. An orange arc warns of a closing opponent.

The white reticle follows the camera. The gold ball starts 82 cm underneath the drone, inherits 65% of its velocity and leaves along the camera axis. A climb can send it above the reticle. A full-power level throw uses backspin to fly nearly flat at first. Bank to bend the shot toward the top of your camera image, or fly inverted to dip it. The spin is fixed on release.

The **entire dotted path turns green** for a predicted goal in the next three seconds, even if the goal is off-screen. Try banking off the floor, walls or sloped boards. A diamond marks the projected goal-plane crossing. The prediction accounts for static surfaces and spin. Another drone or bludgeon can change the outcome.

Fly into a **violet bludgeon** while empty to collect it. Use the same charge and release control to fire straight down the crosshair. A rising tone and rotating arcs show charge, then a flash and burst mark release. Fired bludgeons glow pink and knock opponents out for three seconds. They can ricochet or drive the gold ball toward a goal. Friendly drones are safe.

| Keyboard | Action |
| --- | --- |
| W / S | Pitch forward / backward |
| A / D | Roll left / right |
| Q / E | Yaw left / right |
| Left Shift / Left Ctrl | Climb / descend |
| Space | Hold and release to throw |
| ↑ / ↓ | Raise or lower camera tilt in flight by one degree, saved automatically |
| R | Return to starting position and drop possession |
| Esc | Pause or resume |

## Calibrate a controller

1. Open **Controls → Controller / Radio**. Press A on a connected Xbox controller, or move a stick on a radio in USB joystick mode. Pick the device from the list.
2. Choose **Gamepad** for spring-centered sticks or **Radio** for a throttle that stays where you put it. Gamepads default to assisted flight, with self-leveling and a centered climb command. Select Acro for direct Betaflight rate control. Radios always use Acro.
3. Choose **Calibrate**. Center the sticks, lower a radio throttle fully and release the switches. Capture neutral. Move only the prompted stick to its endpoint and hold briefly, then follow the next direction. The guide learns polarity and range. You can retry each step.
4. Activate and release each desired button, trigger or switch. Throw uses AUX2, recover AUX3 and pause AUX4. Skip any optional switch to use its keyboard shortcut. The simulator reserves AUX1 for automatic arming.
5. Verify the meters before saving. CH1–4 follow roll, pitch, throttle and yaw. Right roll, forward pitch, higher throttle and right yaw should increase the readings. Centered sticks read 1500 and endpoints read 1000 and 2000. Use Flip to reverse a channel. Choose **Save & use controller**. Profiles persist per device layout in this browser.

The **Xbox 360 preset** skips calibration for standard mappings. Left stick controls throttle and yaw, right stick controls pitch and roll. Hold RT to charge and release to throw. Y recovers and Start pauses or resumes. Use guided calibration if your controller reports different inputs. Disconnecting during a match pauses the game.

The simulator arms automatically in midair. Actual rates start at 200 center, 540/340/240 max and 0.10/0.10/0 expo. Max rates and camera tilt are saved in browser storage. Reopen Controls from the main menu to change the setup.

## Rules under test

- The cage is 120 × 70 × 48 m. Three flat banks at 22.5°, 45° and 67.5° cut across each corner. Ring centers sit 16 m high, 10 m inside each end. Four 8 × 6 m backboards slope at 45° around each ring. Their centers are 11 m from the goal axis and 1.5 m toward midfield. Only the free gold ball can score, crossing the entire ring in the attacking direction.
- The ball drops under 3.85 m/s² effective gravity with linear drag of 0.45/s. It starts 7.5 m above goal height at kickoff. A free ball dropped from 20 m reaches the floor in about 4.1 seconds. Wall restitution is 0.85. Full backspin adds up to 5.4 m/s² of lift.
- The 1.35 m catch radius uses swept motion. A shot into the rear of a drone deflects. Catch direction follows the aircraft nose independently of camera tilt. A closing speed of 2 m/s transfers possession after a brief protection period. The previous owner must wait a second and separate by over 3.5 m before tackling back.
- Drone collisions at 1.5 m/s closing speed or higher briefly interrupt control on both sides. A direct off-ball ram at 8 m/s or faster, with at least 7 m/s closing speed and a clear attacker, disables the rival for one second. A short immunity window prevents chain stuns.
- Bots choose wide runs, inside cuts, passing support or a keeper screen on possession changes. They vary the side, altitude, passing time, shot placement and keeper depth. They can also collect and aim bludgeons. The first kickoff stays centered. Later kickoffs move up to 6 m to either side.
- Five bludgeons drift without gravity, starting at 5–8 m/s. They launch at 48–90 m/s, stay armed for two seconds or until hitting a rival, then become pickups again. Their mass is four times the gold ball's in a collision. Destroyed drones drop their payload and return at spawn after three seconds or at the next kickoff.
- The human flight adapter scales translation by 1.38 when empty and 1.2 with the gold ball. Downward acceleration increases by 22% when lift falls short. A catch transfers 9.5% of relative velocity, capped at 4 m/s, plus a short downward bump. A harder interception increases the load for one second. Normal gold load adds 18% mass, 85% drag area, 44% rotor drag and 7% inertia. A bludgeon applies one fifth of those penalties. Assisted sprint tests reach about 20.7 m/s empty, 19.0 with a bludgeon and 14.0 carrying gold.
- The charge sets launch speed from 12 to 38 m/s along the camera axis. The ball inherits 65% of drone velocity. The former thrower cannot recatch for 0.4 s.
- Later playtest reminder — compare the current charged release with **Option C**, a short toss above the drone followed by a physical strike. Only the charged release is active.

## Architecture

[core/arena.h](core/arena.h) is the C boundary for one match. [core/arena.cpp](core/arena.cpp) contains the fixed-step match, bots, interactions, trajectory prediction and scoring. It has no browser or rendering dependency. The same source builds to standalone WebAssembly and a native library. A Unity client can call the C exports with P/Invoke. Use sequential 32-bit floats, a C calling convention and a native pointer to the match. The host owns the simulation clock.

1. Call `arena_reset_seeded(mask, seed)` with a fresh seed for each match. Reuse a seed and inputs to replay. The original `arena_reset(mask)` selects seed 1. Each set bit chooses an externally flown pilot, with slots 0–2 blue and 3–5 orange. The worker uses mask 1. Mask 0 runs six bots.
2. At 250 Hz, take the last corrected position, velocity and load for each external pilot. Skip flight during restart, stun, bump and respawn timers. Otherwise run the flight adapter for 4 ms. Write the resulting position, velocity, unit optical axis and throw switch into the slot. Supply the body nose in `facing` and camera up with `arena_set_up`. Use `arena_shot` to predict a gold release. Positions use north/east/up, metres and seconds.
3. Call `arena_step()` exactly once. Read the corrected snapshot before advancing the next interval. ABI v4 has 233 floats. The first 116 retain the v2 layout. The remainder holds bump timers, nose vectors, gold release data, five bludgeons, respawn timers, attacker IDs and arena geometry. See [the JS offsets](web/match.js). Reset aircraft orientation at kickoff or respawn. Render snapshots independently.
4. For network play, place the single match authority on a server. Pilot slots are ready for other flight adapters. Transport, validation, prediction and reconciliation are future work.

The browser host runs [FPVsim's Pro Spec profile](https://github.com/protocol113/FPVsim/blob/913b5eebfc1a7bdfc7b37396b7067ea1f25b98e2/sim/src/physics/aircraft-components.ts) and Betaflight SITL in a worker at 8 kHz, 32 steps per match tick. A virtual 500 Hz receiver feeds the firmware. The 13k target applies to average RPM. A collective motor voltage limit backs up the firmware and leaves individual motors headroom for corrections. The simulator tune in web/flight.js is specific to this model. The 1.2 kg 7-inch 6S build follows [MultiGP's class specifications](https://www.multigp.com/class-specifications/) and the [IO26 Pro Spec 13K format](https://www.multigp.com/io26/race-formats/). The aircraft is an engineering baseline. The shipped SITL firmware has not been verified as the event KAACK build.

The five bots use a reduced acceleration and velocity model with shared possession and collision rules. The full human flight adapter still depends on TypeScript and the upstream WASM firmware. A native port needs an equivalent flight adapter or embedded runtime. Only the match core has been built natively. Compare stick traces, hover, rate response, load transitions and RPM before switching flight engines.

## Verification

- `npm test` builds and runs the match and real SITL tests.
- `node scripts/build.mjs --native` also builds the shared library under build/ and runs a native match check. The first native compilation may take several minutes.
- With the server running, `node scripts/smoke.mjs` launches headless Edge, exercises keyboard play, checks a synthetic USB controller and saves screenshots under build/. Set BROWSER to chrome to use an installed Chrome instead. Match PORT to the running server.

## Distribution

This is a local prototype. Review [upstream licensing](https://github.com/protocol113/FPVsim#licensing) before distributing a build. The pinned repository identifies the Betaflight derivative as GPLv3 and references a separate corresponding source tree. The checkout does not contain that tree or a clear application-wide license. Resolve application reuse permission and obtain the matching firmware source before publishing a bundle. Retain third-party library and font notices.
