# Rotor League

A 2v2 or 3v3 FPV drone sport for solo or LAN play. Five minutes of regulation are followed by a final live play. Ties go to sudden death.

**New machine?** Follow [INSTALL.md](INSTALL.md) for the Windows, macOS and Linux setup and playtest checklist.

## Play on the same network

After setup, run `npm run lan` on one host. Open [the host game](http://127.0.0.1:5177), choose **LAN lobby**, enter a name and share the **Invite pilots** link. Friends open that link on the same subnet in a desktop browser. The first pilot starts the match and sets bot aim. Players are assigned to the smaller team. Blue shoots at orange and orange shoots at blue.

Choose **2v2** or **3v3** on the home screen before solo play or creating a lobby. The captain can change **Team size** before kickoff. The shared lobby allows four pilots in doubles or six in triples. Doubles fields one center and one wing per side and keeps all six bludgeons. Bots occupy unclaimed seats. Join during play to take a bot seat, including its match stats. If a pilot disconnects a bot takes over. Esc opens a personal menu while the server keeps playing. Multiplayer goals have a 7.28-second replay window followed by the shared kickoff countdown. Each pilot can cycle views with C or skip locally with Space. The server controls the clock. After the result screen the lobby returns for another match. Replay scrubbing, goal history and full pause are available in solo.

For a trusted local network only. The host uses HTTP and WebSockets on loopback and private IPv4 interfaces. There are no accounts or passwords. Use `LAN_IP` to select one private interface. Keep this server off the public internet.

**Graphics** remembers the chosen preset. Auto adjusts rendering resolution during play. High prioritizes detail, and Fast reduces the 3D pixel count and HUD shadows. All three use the same flight and collision calculations.

## Choose an arena

Select **Summit Arena** for an open pitch or **Foundry Bando** for mirrored concrete towers and fly-through structures. Choose **Solo match** to preview both maps. **Continue** starts the match and saves the arena as the default for Test Flight and newly hosted lobbies. Back or Esc keeps the previous choice. The captain can switch the shared map before kickoff. Both goal approaches have a central tower in Foundry. Cut around the illuminated edges or climb over the roof. Midfield decks have openings at goal height. Shots and bludgeons bank off the concrete.

## Private online playtest

Use the dev URL for solo Test Flight and solo matches. The first signed-in pilot in the shared online lobby becomes captain. Give each pilot a separate invite link, keeping the fragment private. Opening it pre-fills a personal code. Joining sets a host-only session cookie. Signing in again replaces that pilot’s saved session. Links and sessions expire within 14 days of issuance. Refresh open tabs after each rollout.

Run the Node 24 service with `--playtest` and a private `ROTOR_DB` path behind the rldev HTTPS proxy. Use `node scripts/playtest.mjs 6` with the same database as the service to issue six invitations. Keep codes out of logs and version control. Use the returned code as the URL fragment `#invite=CODE`. The normal LAN and solo commands do not enable this service.

For the temporary thrust trial, create an empty `public/.thrust-test` in the chosen dev release before starting the service. The `--playtest` server enables 1.25× propeller thrust for pilots and 1.25× acceleration capacity for bots. Acro hover throttle is lower. The governor, gravity, payload rules and 250 Hz clock stay unchanged. A fresh release without the marker restores normal thrust.

Dev collects client-reported start, periodic and end snapshots with a random run ID, mode, tick, score and seat stats. Guest sessions lack a pilot ID. These samples are for playtest analysis only. They can include inherited bot stats. Keep feedback storage separate.

## Run locally

Use Node 22+ with npm, Git, Python with pip, and a desktop browser with WebGL 2. Tested on Windows with Node 24, Python 3.11 and Edge.

```sh
npm ci
npm run setup
npm start
```

Open [localhost](http://127.0.0.1:5173). Set the PORT environment variable before launch for another port. Run `npm run build` after source changes and reload the browser. There is no hosted service or account requirement.

Setup downloads Zig 0.13.0 to .tools and a [pinned FPVsim checkout](https://github.com/protocol113/FPVsim/tree/913b5eebfc1a7bdfc7b37396b7067ea1f25b98e2) to .upstream. The build bundles the required flight modules locally. The firmware, dependencies, compilers, generated web files and native binaries stay outside version control.

## Training

Choose **Training** on the main menu for either solo drill. Both run on Summit and leave your saved map alone. **T** retries the current play. **Esc** opens the practice summary.

### Shooting practice

You start with gold. The opening 1v1 starts in a hover. Levels 2–5 start on the move at 8, 10, 11 and 13 m/s respectively. Wide starts angle in from the wing. You have full control from the first frame. A retry restores the same starting position, speed and heading.

Hold **Space** or the throw switch, aim beyond the white keeper and release toward the orange ring. The shot clock limits the release. A shot in flight has up to three more seconds to finish. Score three goals in each level to advance. Misses break your streak but keep the goals already earned. Your highest level and partial progress are saved in this browser. You can revisit any unlocked level. **R** also restarts a shooting attempt.

| Level | Pressure | Shot clock |
| --- | --- | ---: |
| 1v1 | Moving keeper | 10 s |
| Wide angles | Alternate starting wings | 8 s |
| Breakaway | A defender chases you down | 7 s |
| Crossfire | A bludgeon pilot lines up a shot | 6 s |
| Overdrive | Wide starts, a chasing defender and a bludgeon | 5 s |

After three goals in Overdrive, keep flying for a longer streak. Dev records shooting separately under `shooting` with elapsed simulation ticks and seven counters in order — completed attempts, level, goals, saves against, knockouts ending the attempt, current streak and best streak.

### Goalie practice

Start on any of five levels. Summit Arena keeps the shot lanes open without changing your saved map. Each level draws ten shuffled plays, randomly mirrored, before advancing. Level five reshuffles indefinitely. The 50 plays include direct finishes, cuts, fakes, banks, passing combinations and armed attackers. Bots lead moving receivers and release on the move. Their speed carries into passes and shots through the usual match physics.

Fly toward the gold mark on the small ring. The blue dot is your position. Catch or intercept gold to build a streak. Goals and bludgeon knockouts break it. Every attempt resets in front of the blue goal. **R** recenters, **T** repeats the current play on the same side, and **Esc** pauses. Completed retries count toward your totals.

Dev records practice separately under `goalie` with elapsed simulation ticks and seven counters in order — play number, level, stops, goals conceded, knockouts suffered, current streak and best streak.

## Test Flight

Select **Test flight** for untimed flight with gold, six bludgeons and no opponents. Use the same transmitter or keyboard controls as a match. Press **Esc** to pause and tune the simulated Betaflight controller. Adjust each axis's Actual center sensitivity and maximum rate in degrees per second, expo in percent, and P, I and D gains. Throttle midpoint sets the center of the throttle expo curve. Expo at 0% gives a straight line regardless of the midpoint. Acro gives direct stick input. Assisted flight still runs the leveling and climb loops.

**Save & fly** reinitializes the aircraft at its starting point and stores the tune for solo, LAN and Test Flight on this browser. Esc or **Resume** discards edits. **Restore defaults** loads the Pro Spec values into the form for review before saving. These settings change the simulator only.

## Main menu

A separate bot exhibition follows your arena and team size. The camera stays wide and pans and tilts gently. Move the foreground drone with your selected sticks or keyboard controls. The exhibition pauses when you fly and is excluded from player stats.

## First flight

Choose **Bot aim** on the home screen. Standard is the default. Relaxed gives you more time to dodge and Sharp tracks moving targets more closely. The setting is saved locally and affects bots on both teams. Your flight controller, throws and trajectory preview stay the same.

Every kickoff gives you a new starting position. Fly forward with W. Bump gold for the first three live seconds after GO. Then catches unlock. Wings can turn toward their corner stations. Face the gold ball as you fly into it, then ease back on pitch to line up the orange ring. Hold Space or the mapped throw switch to charge for up to one second, then release. Cyan dots show teammate movement for roughly the next second. An orange arc warns of a closing opponent.

The white reticle follows the camera. The gold ball starts 82 cm underneath the drone, inherits 65% of its velocity and leaves along the camera axis. A climb can send it above the reticle. A full-power level throw uses backspin to fly nearly flat at first. Bank to bend the shot toward the top of your camera image, or fly inverted to dip it. The spin is fixed on release.

The **entire dotted path turns green** for a predicted goal in the next three seconds, even if the goal is off-screen. Try banking off the floor, walls or sloped boards. A diamond marks the projected goal-plane crossing. The prediction accounts for static surfaces and spin. Another drone or bludgeon can change the outcome.

Fly into a **violet bludgeon** while empty to collect it. Use the same charge and release control to fire. The temporary seeker test nudges human launches 20% toward the predicted intercept of the rival closest to the crosshair within about 20°, capped at about 4° of correction. Shots stay ballistic after release. A rising tone and rotating arcs show charge, then a flash and burst mark release. Fired bludgeons glow pink and knock opponents out for four seconds. Line up multiple opponents for a collateral kill. The first bounce off arena geometry ends penetration. A banked shot can still take out one opponent. A hit on the carrier knocks gold away based on the impact angle and relative speed. Friendly drones are safe.

While another pilot charges, a dashed gold or violet line shows their aim. A blue reticle indicates a teammate and a red one indicates a rival. For a predicted goal the line follows the curved flight path. Near your own goal a small ring appears for an incoming scoring attempt. The blue dot shows your position relative to the opening, looking downfield. Move it into the gold target to intercept.

| Keyboard | Action |
| --- | --- |
| W / S | Pitch forward / backward |
| A / D | Roll left / right |
| Q / E | Yaw left / right |
| Left Shift / Left Ctrl | Climb / descend |
| Space | Hold and release to throw |
| ↑ / ↓ | Raise or lower camera tilt in flight by one degree, saved automatically |
| ← / → | Narrow or widen vertical FOV (50–130°, default 87°), also available in Test Flight tuning |
| T | Retry the current training play |
| ? | Toggle hotkeys while flying |
| Hold Tab | Show live pilot standings |
| R | Return to starting position and drop possession |
| Esc | Pause or resume |

## Replays and rematches

After a goal, each pilot keeps their view for 0.9 seconds as the ball stretches the net and the air horn sounds. The match freezes during this beat and the instant replay. The camera follows up to six seconds of play, slows down at the ring and holds the scoring frame for a two-second celebration. Short multiplayer clips slow down to keep the scoring moment synchronized. The replay shows the scorer, any assist, the score and the ball speed at the ring. The match clock stays stopped until the next kickoff.

On Foundry the sideline camera starts above the decks and swings in for the finish. In Sideline and Goal cam, building sections fade as they come between the camera and the ball or ring. FPV and live play keep the buildings solid.

| Replay action | Keyboard | Controller or radio |
| --- | --- | --- |
| Cycle sideline, goal cam and your recorded FPV view | C | Recover |
| Pause or play | P | Pause |
| Skip or leave a review | Space or Esc | Throw |

Drag the timeline to inspect a moment. Turn off **Instant replays** in the pause screen to go straight to a short goal announcement. The match still records the goals. Select any recorded goal and choose **Watch goal** while paused or on the results screen. Choose **Rematch** or press the controller pause switch on the results screen to start another match with your current controls and bot aim.

Clips stay in memory for the current match. Returning to the main menu, starting a rematch or reloading clears them. The worker records match snapshots, aircraft orientation and camera tilt at 62.5 Hz plus the exact goal tick. Playback interpolates these samples without running flight physics or bots again.

Every kickoff holds the clock, all drones and all balls for three seconds, with a 3–2–1 countdown and a GO cue. Watch and listen for one-minute and 30-second warnings. The scoreboard counts down the last ten seconds of regulation. At 0:00, **Last play** continues until gold touches the floor or someone scores. Passes, interceptions, bludgeons, rim and backboard hits keep play live. The higher score then wins. A tied score triggers a fresh sudden-death kickoff, where only a goal ends play. A goal horn, ring effects and the final result cue use the existing audio setting.

## Calibrate a controller

1. Open **Controls → Controller / Radio**. Press A on a connected Xbox controller, or move a stick on a radio in USB joystick mode. Pick the device from the list.
2. Choose **Gamepad** for spring-centered sticks or **Radio** for a throttle that stays where you put it. Gamepads default to assisted flight, with self-leveling and a centered climb command. Select Acro for direct Betaflight rate control. Radios always use Acro.
3. Choose **Mode 2 wizard** for the five-input setup. After neutral, move left stick left, left stick up, right stick left and right stick up. Activate your shooting switch. Return each control to rest after detection. The wizard learns polarity and mirrors travel about neutral on centered axes. Recover and pause remain on the keyboard unless assigned during review.
4. For independent endpoints and additional switches, choose **Full range** or **Full-range calibration**. Center the sticks, lower a radio throttle fully and release the switches. Capture neutral. Move only the prompted stick to its endpoint and hold briefly, then follow the next direction. The guide learns polarity and range. You can retry each step.
5. In full-range calibration, activate and release each desired button, trigger or switch. Throw uses AUX2, recover AUX3 and pause AUX4. Skip any optional switch to use its keyboard shortcut. The simulator reserves AUX1 for automatic arming.
6. Verify the meters before saving. CH1–4 follow roll, pitch, throttle and yaw. Right roll, forward pitch, higher throttle and right yaw should increase the readings. Centered sticks read 1500 and endpoints read 1000 and 2000. Use Flip to reverse a channel. Choose **Save & use controller**. Profiles persist per device layout in this browser.

The **Xbox 360 preset** skips calibration for standard mappings. Left stick controls throttle and yaw, right stick controls pitch and roll. Hold RT to charge and release to throw. Y recovers and Start pauses or resumes. Use guided calibration if your controller reports different inputs. Disconnecting during a match pauses the game.

The simulator arms automatically in midair. Actual rates start at 200 center, 540/340/240 max and 0.10/0.10/0 expo. Max rates and camera tilt are saved in browser storage. Reopen Controls from the main menu to change the setup.

## Rules under test

- The cage is 120 × 70 × 48 m. Three flat banks at 22.5°, 45° and 67.5° cut across each corner. Ring centers sit 16 m high, 10 m inside each end. Three 8 × 6 m backboards slope at 45° above and beside each ring. Their centers are 11 m from the goal axis and 1.5 m toward midfield. The floor approach stays open. Only free gold can score. The whole ball must clear the hoop plane from the front, including after a drone bump. The physical rim handles clearance during flight. The sight and the scoreboard both check where the trailing point crosses the plane.
- The ball drops under 3.85 m/s² effective gravity with linear drag of 0.45/s. It starts 7.5 m above goal height at kickoff. A free ball dropped from 20 m reaches the floor in about 4.1 seconds. Wall restitution is 0.85. Full backspin adds up to 5.4 m/s² of lift.
- The 1.35 m catch radius uses swept motion. A shot into the rear of a drone deflects. Catch direction follows the aircraft nose independently of camera tilt. A closing speed of 2 m/s transfers possession after a brief protection period. If possession goes A → B and A would grab gold back within 0.5 s, gold pops sideways and up. Both pilots have a 0.28 s pickup delay. Everyone else can immediately contest it. This applies to return passes and fresh tackles, including a tackle during normal protection. Repeated tackles still require separation by over 3.5 m. Outside the flick window the usual one-second tackle-back lock applies.
- Against an all-bot opposing team, a human can tackle a bot teammate for gold. The usual tackle speed, protection and quick-return rules apply. Friendly tackles never take gold from a human and switch off as soon as a human opponent joins.
- Drone collisions at 1.5 m/s closing speed or higher briefly interrupt control on both sides. A direct off-ball ram at 8 m/s or faster, with at least 7 m/s closing speed and a clear attacker, disables the rival for one second. A short immunity window prevents chain stuns.
- Bots choose wide runs, inside cuts, passing support or a keeper screen on possession changes. They can begin charging 26–40 m from the target and keep flying during the wind-up. On Foundry they wait for a clear lane past the buildings before releasing a goal shot. They vary the side, altitude, passing time, shot placement and keeper depth. Each kickoff shuffles pilot lanes, varies starting depth and lateral offsets, and staggers the bots' first shots. The center lane shifts up to 2.5 m to either side.
- Bots pick an aim offset when winding up and take time to track the shot. Gold shots get harder with distance, lateral movement and nearby defenders. Bludgeon accuracy depends on range, target motion and how well the bot estimates the lead. The displayed aim reflects these effects before release. A late dodge can beat the shot.
- Six bludgeons spawn at goal height between the goals. Each sideline has one at midfield and one 10 m in front of each goal line. They launch at 48–90 m/s, stay armed for two seconds or until a post-bounce hit, then disappear. Each station refills 20 live seconds after firing. Every kickoff resets all six stations, even if the cooldown is still running. Their mass is four times the gold ball's in a collision. A knockout produces a directional blast, sparks and falling fragments. Destroyed drones drop their payload and return at spawn after four seconds or at the next kickoff.
- The human flight adapter scales horizontal translation by 1.656 when empty (vertical 1.38) and 1.2 with the gold ball. Downward acceleration increases by 22% when lift falls short. A catch transfers 9.5% of relative velocity, capped at 4 m/s, plus a short downward bump. A harder interception increases the load for one second. Normal gold load adds 18% mass, 85% drag area, 44% rotor drag and 7% inertia. A bludgeon applies one fifth of those penalties. Assisted sprint tests reach about 24.8 m/s empty, 19.0 with a bludgeon and 14.0 carrying gold.
- The charge sets launch speed from 12 to 38 m/s along the camera axis. The ball inherits 65% of drone velocity. The former thrower cannot recatch for 0.4 s.
- Later playtest reminder — compare the current charged release with **Option C**, a short toss above the drone followed by a physical strike. Only the charged release is active.

## Creases and respawn

Each 9 m goal sits in a 27 m diameter crease extending from floor to ceiling. Only horizontal distance from the goal center matters, so climbing and diving preserve entry order. Only the first defender inside their own crease becomes goalie. Attackers keep normal reach. In triples, when a teammate has the role, the usual keeper bot takes their field position until the crease opens again. Goalies stay normal size, catch gold within 2.7 m and accelerate 25% faster. Blue goalies wear gold and Orange goalies wear white. The GK nameplate keeps the original team color. Leaving or getting knocked out passes the role to the longest waiting defender inside. **G** toggles automatic goalie tilt. Choose the angle in **Controls** (default 15°).

Center starts are reserved for kickoffs, including after goals. Mid-play joins, recoveries and returns from a knockout use the home wings. The game reserves your spot when you get hit and shows the view from there during the countdown. When both wings are occupied it can stagger a return 4 m farther back. Training and Test Flight keep their own starting positions.

## Feedback and changes

Read **Changelog** on the home screen. Use **Feedback** there or after pressing Esc during a match or Test Flight. The host can run `npm run feedback` to read reports newest first. Each report stays on the computer serving the game in ignored `feedback/reports.jsonl`. No guest download endpoint is provided. A locally hosted solo game writes to its own host.

## Icing

Release gold from your own half and a shot through the opposing ring earns 10 pilot points, once, with no team goal or restart. The ball stays live through the ring. A blue prediction warns about icing. A release exactly at midfield counts normally. A catch and new release establish a new shot origin.

## Pilot points

Hold Tab during play or pause to see all active pilots. Points carry across kickoffs. Team goals decide the match.

| Play | Points |
| --- | ---: |
| Score a goal | 100 |
| Stop a goal-bound shot with a catch, deflection or bludgeon | 80 |
| Knock out an opponent with a bludgeon | 40 per opponent |
| Active goalie bonus when gold is within 30 m of their goal | +40 |
| Gold carrier bonus | +20 |
| Complete the pass leading to a teammate's goal | 25 |
| Shoot on target | 10 |

A goalie knockout earns the usual 40 points. It earns 80 if gold is within a quarter of the arena length (30 m) of the defended ring’s center at impact. Distance includes height. The 20-point carrier bonus stacks independently. Other pilots in the crease receive no goalie bonus.

Shot accuracy is the fraction of attempts predicted to score within three seconds of release. Every deliberate bot shot counts, including short shots and rim hits. Bot passes count only if projected to score. Human throws count when they reach the attacking goal plane or approach within roughly 5.5 m of the goal center. Bludgeon redirects count when they send gold to the goal plane. A scoring shot can earn both bonuses. Save percentage is the fraction of the other team's on-target shots that this pilot personally stopped. A deflection that stays on course earns no save. Own goals count for the opposing team without a personal scoring bonus.

## Architecture

[core/arena.h](core/arena.h) is the C boundary for one match. [core/arena.cpp](core/arena.cpp) contains the fixed-step match, bots, interactions, trajectory prediction and scoring. It has no browser or rendering dependency. The same source builds to standalone WebAssembly and a native library. A Unity client can call the C exports with P/Invoke. Use sequential 32-bit floats, a C calling convention and a native pointer to the match. The host owns the simulation clock.

1. Call `arena_reset_teams(mask, seed, pilotsPerTeam)` with 2 or 3 pilots per side and a fresh seed for each match. Doubles keeps the same snapshot layout and marks inactive slots 2 and 5 with a respawn value of -1. The `arena_reset_seeded(mask, seed)` API defaults to triples. The original `arena_reset(mask)` selects seed 1. Each set bit chooses an externally flown pilot, with slots 0–2 blue and 3–5 orange. The worker uses mask 1. Mask 0 runs six bots. After reset, call `arena_set_bot_aim(level)` for Relaxed (0), Standard (1, default) or Sharp (2). Reuse the seed, level and inputs to replay.
2. At 250 Hz, take the last corrected position, velocity and load for each external pilot. Skip flight during the countdown, restart, stun, bump and respawn timers. Otherwise run the flight adapter for 4 ms. Write the resulting position, velocity, unit optical axis and throw switch into the slot. Supply the body nose in `facing` and camera up with `arena_set_up`. Use `arena_shot` to predict a gold release. Positions use north/east/up, metres and seconds.
3. Call `arena_step()` exactly once. Read the corrected snapshot before advancing the next interval. ABI v8 has 330 floats. The first 326 retain the v7 layout. Three icing fields and the arena ID follow. Call `arena_set_map(1)` after reset and before play to select Foundry. Read the box list via `arena_obstacles()` and `arena_obstacle_count()`. Each block contains center and half-extents as two three-component vectors. The first 233 retain the v4 layout. The remaining fields track knockouts per shot, pilot stats, starting lanes, kickoff age and goal credit. See [the JS offsets](web/match.js). Use `arena_aim` for the unobstructed sight line up to the first arena surface. Reset aircraft orientation at kickoff or respawn. Render snapshots independently.
4. In LAN play [the Node server](scripts/room.mjs) owns one arena and one Betaflight flight instance per human. The server accepts bounded controls, steps at 250 Hz and broadcasts a shared binary snapshot roughly every 12 ms. [The wire layout](web/snapshot.js) extends the unmodified world with sights, the gold projection, aircraft quaternions, camera tilt and RPM. The browser renders its assigned slot. No client prediction or internet latency compensation is implemented. The `arena_set_external` export switches a seat between a bot and a human during a match.

The browser host runs [FPVsim's Pro Spec profile](https://github.com/protocol113/FPVsim/blob/913b5eebfc1a7bdfc7b37396b7067ea1f25b98e2/sim/src/physics/aircraft-components.ts) and Betaflight SITL in a worker at 8 kHz, 32 steps per match tick. A virtual 500 Hz receiver feeds the firmware. The 13k target applies to average RPM. A collective motor voltage limit backs up the firmware and leaves individual motors headroom for corrections. The simulator tune in web/flight.js is specific to this model. The 1.2 kg 7-inch 6S build follows [MultiGP's class specifications](https://www.multigp.com/class-specifications/) and the [IO26 Pro Spec 13K format](https://www.multigp.com/io26/race-formats/). The aircraft is an engineering baseline. The shipped SITL firmware has not been verified as the event KAACK build.

Bots use a reduced acceleration and velocity model with shared possession and collision rules. The full human flight adapter still depends on TypeScript and the upstream WASM firmware. A native port needs an equivalent flight adapter or embedded runtime. Only the match core has been built natively. Compare stick traces, hover, rate response, load transitions and RPM before switching flight engines.

## Verification

- After building, `node scripts/room-bench.mjs` measures simulated room CPU and outgoing snapshot volume without network or database costs.

- `npm test` builds and runs the match and real SITL tests.
- With a local server running, `node scripts/room-replay-smoke.mjs` stages goals in an isolated two-browser room to check multiplayer replays.
- With an empty LAN server running, `node scripts/lan-smoke.mjs` checks opposite teams, shared flight, standings, the live menu, disconnection, a late join and a return to solo.
- After building, `node scripts/bot-bench.mjs` runs 32 seeded six-bot matches per aim level. Supply a positive match count for a shorter or longer comparison. The report separates charged gold throws from redirects and counts a multi-knockout bludgeon as one successful throw.
- `node scripts/build.mjs --native` also builds the shared library under build/ and runs a native match check. The first native compilation may take several minutes.
- With the server running, `node scripts/smoke.mjs` launches headless Edge, exercises keyboard play, checks a synthetic USB controller and saves screenshots under build/. Set BROWSER to chrome to use an installed Chrome instead. Match PORT to the running server.
- `node scripts/shooting-smoke.mjs` checks the training menu, shooting with the keyboard, retry, saved progress and switching modes.
- `node scripts/goalie-smoke.mjs` checks keeper practice passes, retries, automatic progression and returning to solo.
- `node scripts/tune-smoke.mjs` tests free flight, saving and discarding a tune, persistence on reload, and returning to a timed solo match.
- `node scripts/replay-smoke.mjs` runs a browser-only scoring fixture through the actual match and replay code. It checks camera selection, scrubbing, frozen match time, overtime, goal history, rematch and disabling automatic playback.

## Distribution

This is a local prototype. Review [upstream licensing](https://github.com/protocol113/FPVsim#licensing) before distributing a build. The pinned repository identifies the Betaflight derivative as GPLv3 and references a separate corresponding source tree. The checkout does not contain that tree or a clear application-wide license. Resolve application reuse permission and obtain the matching firmware source before publishing a bundle. Retain third-party library and font notices.
