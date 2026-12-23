# Rotor League — progress journal

Todo suite project: https://todo.thob.io/#/p/rotor-league (slug `rotor-league`). Call `project_brief` for it at the start of work.

## 2026-12-22 09:10 — Local install on the Mac

**Done**
- Cloned to `~/Documents/rotorleague` at `7a58d33` (Linode and GitHub agree).
- Remotes: `linode` = `root@linode:/srv/git/rotor-league.git` (authoritative; `master` tracks `linode/master`), `origin` = GitHub mirror. SSH to `root@linode` works from this Mac.
- `npm ci`, `npm run setup` (FPVsim pin `913b5ee` into `.upstream`, Zig 0.13.0 into `.tools`), `npm test`: 46 of 46 pass. Node 26.5, npm 11.17, Python 3.14, arm64.
- `npm start` serves http://127.0.0.1:5173. A solo 3v3 match loaded and rendered, no console errors.
- Claude desktop launch config: `~/Downloads/.claude/launch.json` (name `rotorleague`, runs `npm --prefix … start`).

**State**
- Working tree clean apart from this file, which is untracked. Nothing committed or pushed.
- Not checked: LAN mode (`npm run lan`, port 5177), controller/radio calibration, joining from a second machine, `scripts/*-smoke.mjs`.

**Decisions**
- Per the project's 2026-12-21 decision and AGENTS.md: pull from and push to the Linode first; GitHub is only a mirror.

**Open questions**
- Should PROGRESS.md be committed to the repo or stay local (or be added to `.gitignore`)?
- No Desktop launcher was made for this folder yet.

**Next steps**
- `npm start` (solo) or `npm run lan` (hosting) from the repo root; `git pull --ff-only linode master` before working.
- Open to-dos in the Todo project: playtest with a physical FPV transmitter; try the Option C throw.

## 2026-12-22 10:30 — Updated to bf89d78 and hosting LAN

**Done**
- `git pull --ff-only linode master`: 7a58d33 → bf89d78 (Linode and GitHub agree). `npm ci`, `npm run setup`, `npm test`: 52 of 52 pass.
- Stopped the earlier `npm start` server (5173). LAN server running via the Claude desktop launch config `rotorleague-lan` (`npm run lan`, port 5177); opened http://127.0.0.1:5177 in the default browser.
- Invite address on Wi-Fi (en0): http://192.168.1.47:5177 (answers HTTP 200 from this Mac). The server also lists 10.21.165.38 and 192.168.2.1 on other adapters.
- Checked in the browser, no console errors: Test flight (flies, Esc opens the Flight Controller tune panel), 2v2 solo match starts, Controls → Controller / Radio opens and waits for USB input, LAN lobby dialog shows name field, Join lobby and the invite-address picker.

**State**
- Working tree clean apart from this untracked file. Nothing committed or pushed.
- Not checked on this build: starting a 3v3 match (it is the default option; ran on 7a58d33), the calibration wizard itself (no controller connected), joining the lobby, a guest from a second machine, macOS firewall prompt for Node.

**Next steps**
- Guests must be on the same Wi-Fi and refresh the invite link; this build changed the match data format, so every browser needs the same build.
- The LAN server stops when the Claude session's preview server is stopped; outside Claude, run `npm run lan` from the repo root.

## 2026-12-22 11:52 — LAN playtest: "nobody can move" traced to controller setup

**Found**
- Guests reached the lobby on http://192.168.1.83:5177 (Wi-Fi address changed from .47; server restarted to pick it up). The picker defaults to the 10.21.165.38 adapter (feth, looks like ZeroTier), which guests on Wi-Fi cannot use.
- Server is not the cause: a 4-pilot scripted match against a private test server ran at 250 ticks/s and every pilot moved ~90 m in 8 s; host firewall is off.
- Controller profiles live in browser localStorage per site address, so every guest on the LAN address starts on KEYBOARD with no calibration. They must do Controls → Controller / Radio → Save & use controller before joining.
- The LAN address is plain HTTP (not a secure context). Chromium still exposes the Gamepad API there; Firefox and Safari do not, so those guests cannot use a controller at all.

**Not verified**
- No real controller was tested from a guest machine.

**Ideas (not done)**
- Show the active input source in the lobby and warn when a gamepad is connected but the profile is keyboard; offer the Xbox preset in one click; make the address picker prefer the default-route adapter.

## 2026-12-22 20:41 EST — LAN input setup and roster

- Confirmed Windows has no pending work. Both remotes matched bf89d78 before development. Started tracking this journal.
- Added local input guidance, controller access and keyboard warnings, Xbox preset and Mode 2 shortcuts before joining, and roster input labels with disconnect updates. Change profiles before joining so the server loads the correct tune.
- All 52 tests passed. Chrome LAN smoke passed on loopback with a simulated Xbox controller, simulated blocked access, wizard entry, preset save, disconnect/reconnect, shared keyboard flight, late join and solo return.
- Next, verify full calibration with a physical transmitter and a second computer on Wi-Fi, including Firefox and Safari. Invite selection and network changes remain on hold. Pending approval to push.

## 2026-12-22 21:02 EST — Creases, kickoff, practice and playtest feedback

- Added spawn preview, time warnings, floor-only last play, three live seconds of bump-only gold, six 20-second bludgeon stations, practice balls, faster empty horizontal flight and goalie creases for either team. Goalie acceleration starts at +25%, with 2× catch range and optional 15° tilt. Added Changelog, manual LAN address and host-local Feedback. Use npm run feedback on the host.
- ABI v7 requires refreshing all players. 55/55 tests, all four Chrome smoke scripts and short bot benchmark passed. Chrome fixtures also checked custom goalie tilt and toggle, address navigation with a mocked destination, feedback persistence and blocked direct report downloads. Local only, no physical controller, second computer or remote server verification.
- Six simulated human pilots on M5 used about 9% of one core and 7.6 Mbps of snapshot payload over 12 live seconds. Network, storage and TLS excluded.
- Next, playtest balance and WAN latency. Public hosting remains a proposal. Guest solo, authenticated online matches, analytics for both and separate dev/stable deployments with explicit approval for stable. Keep private LAN adapter selection unchanged.

## 2026-12-22 21:29 EST — Dev playtest, Foundry, icing and camera controls

- Deployed rldev.thob.io only on the new Chicago host. Nginx terminates HTTPS and proxies the loopback rldev systemd service on 5401. Node 24 under /opt/rotor-node, runtime /opt/rldev/current, SQLite and feedback under /var/lib/rldev. Stable remains undeployed. Benchmark with six pilots sustained 250 Hz over 12 simulated seconds using about 33% of one core, excluding network and persistence.
- Individual 14-day invites, cookie sign-in, single shared room, sampled guest and signed-in playtest stats, host feedback. No secrets in git. Email authentication, long-term analysis and stable release still pending.
- Added mirrored Foundry Bando, captain selection, icing (+10 once, no goal or reset), stronger notices, 50–130° FOV slider and shortcuts, ? guide.
- 65 tests and four Chrome smokes passed. Two Chrome sessions on this Mac verified the live dev site, invites, map sync, flight and returning sign-in. Browser fixture verified icing. No physical-controller or separate-machine tests. Next add shared multiplayer replays.

## 2026-12-22 21:43 EST — Separate stable launch and dev replay update

- Stable rl.thob.io is pinned to bf89d78. Original client and simulation, 52 tests passed. Nginx gates only multiplayer via a separate invite wrapper in /opt/rlstable/bf89d78/scripts/stable-host.mjs. Service rlstable uses loopback 5402 and 5403 and separate /var/lib/rlstable/invites.db. Use /invite then LAN lobby. No new in-game telemetry on this baseline. Keep stable pinned until Paul approves a promotion.
- Dev showroom01 adds shared goal replays with local camera and skip, normal-sized gold and white goalies with double reach, experimental 10% launch assist, a live bot match behind the interactive menu drone, spinning bells and props, normal pilot camera tilt and a dev-only crossed title.
- 66 tests and five local Chrome checks passed. Two isolated Chrome sessions verified sign-in, flight and return on each live site, including Foundry selection on dev. No separate device or physical radio test. Next gather friend feedback on latency, seeker strength and goalie readability.

## 2026-12-22 21:47 EST — Menu prop pitch

- Flipped all showroom blades and tip stripes to raise the leading edge. Pitch and animation share each hub's spin direction. No flight changes.
- 66 tests passed. Chrome checked all 12 blade faces against measured hub rotation. Published the dev client bundle without restarting the game service and verified its checksum.

## 2026-12-22 21:50 EST — Solo arena picker

- Solo match now opens two selectable previews rendered once from the actual arena geometry. Back or Esc cancels. Continue remembers the home map and waits for a fresh simulation when switching arenas. Rematches stay on the same map.
- Added a solo map switch and cancellation check to the Test Flight smoke script and updated the other solo entry points in browser tests. All 66 tests and five local Chrome checks passed.
- Published only dev HTML, CSS and JS. Verified all three files and ran both solo arenas as a guest on rldev in Chrome with test stats suppressed. Checked 390×844, 740×360 and 1280×720 layouts, keyboard selection and persistence. Stable unchanged.

## 2026-12-22 22:08 EST — Home creases, keeper rotation and seeker tuning

- Only defenders can claim or inherit goalie status. In 3v3 a bot assigned to goal trades field roles with a teammate who takes the crease. Active ball challenges still have priority. Human bludgeon lead increased to 20% at release with roughly 4° maximum correction, keeping the same targeting cone and post-release flight.
- Added tests for both goals, inheritance, normal attacker reach, keeper rotation and return on both maps and the stronger seeker. Separated setup teleports from ball presentation in the shooting drill so the defender cannot collide with gold while being placed.
- 67 tests passed. Checked both arenas in Test Flight, doubles and triples, plus a two-seed benchmark per difficulty. Activated defenders01 on idle dev and verified browser WASM and service directory. Stable unchanged. Next check how the stronger lead feels against real pilots.

## 2026-12-22 22:16 EST — Goalie practice

- Added a guest solo mode on Summit with five starting levels, ten shuffled plays each, random mirroring, repeated final tier, automatic resets and same-play retry. Nineteen plays use passes and fourteen have a live bludgeon attacker. The practice HUD keeps the predicted target visible after release. Dev analytics separate drill sessions from matches.
- All 70 tests passed including 100 mirrored open-net simulations, pass and bank checks, live catches, knockouts and retries. Made the room test clock start on a whole millisecond after reproducing float rounding at the 80 ms catch-up boundary. No production timing change.
- Deployed goaliedrills01 to idle dev. Verified public bundles, level four, knockout, pause and recovery in Chrome. Local Chrome checked passes, retries and return to Foundry. No physical radio verification.

## 2026-12-22 22:17 EST — Carrier knockout trial

- A gold-carrier knockout now awards 60 instead of 40. Possession is checked before the impact dislodges gold. Normal and bludgeon-carrier knockouts stay at 40. Updated point notices, standings and changelog.
- 71 tests passed including both teams and a piercing shot. Two local Chrome clients verified CARRIER KO +60 only appeared for the shooter. Ready to deploy with the practice movement update.

## 2026-12-22 22:20 EST — Moving finishes

- Replaced stationary shooting marks with continuous runs and cutting receivers. The sight leads each moving pass target and compensates for inherited velocity, spin, drag and bank loss. Attacker models lean through turns.
- 71 tests and the practice Chrome check passed. All 100 mirrored runs completed their passes and scored against an open net, with every gold release above 4 m/s. Deployed rolling01 including the carrier bonus. Verified live pass and shot speeds around 8 m/s in Chrome. Stable remains pinned.

## 2026-12-22 22:22 EST — Longer replays

- Capture up to six seconds before the goal, slow down at the ring, and hold the actual scoring frame with a moving sideline or goal camera and two seconds of celebration. Short network recordings stretch to match the shared scoring beat. Server holds for 1,820 ticks (7.28 s). Space still skips locally.
- 72 tests passed including wraparound, short network clips and kickoff timing. Chrome verified solo review, scrubbing, camera switching, local skip, shared kickoff and the final goal. Deployed longreplay01 to idle dev and checked live files and server timing. Stable unchanged.

## 2026-12-22 22:25 EST — Quick exchange trial

- A → B → A within 125 ticks of B taking gold now sends it sideways and up at 13–18 m/s, using the seeded simulation RNG. Return passes and new tackle contacts qualify. The pair cannot pick it back up for 70 ticks. Third pilots can contest immediately.
- 74 tests passed, covering reproducible variation, contact protection, window boundaries, the pickup delay, third pilots, teammate and rival returns. Activated flick01 on idle dev. Verified public WASM and the running room's WASM match the tested build. Stable unchanged. Next playtest the half-second cutoff and scatter speed.

## 2026-12-22 22:34 EST — Front-entry goal detection

- Latest solo totals showed one more attempt without target credit. No flight path was recorded, so the specific shot remains unconfirmed. Reproduced ten clean angled misses on the previous simulation and a separate case where a drone bump completed the crossing after the scoring check.
- The sight and scoring now use the same trailing-edge test. Rim physics already handles ball clearance. A rear bump can complete the crossing and a keeper must reach gold before full clearance. Icing, reverse entries and carried balls retain their rules.
- 78 tests passed on the Mac. Verified a staged angled goal in solo Chrome and two local multiplayer clients, including replays. Activated ring01 on idle dev, matched the public and running room WASM to the tested build and repeated all ten shots successfully against the downloaded build. Stable unchanged. Next check angled finishes under live keeper pressure.

## 2026-12-22 22:38 EST — Goalie knockout bonus

- Scoring checks the active role at impact, before the crease transfers. The goalie bonus adds 40 to the usual 40 and stacks with the 20-point gold carrier bonus. Updated the HUD, standings and rules.
- 79 tests passed, including both teams, waiting defenders and role transfer. Two local Chrome clients confirmed only the shooter received GOALIE KO +80. Deploy together with the replay visibility changes.

## 2026-12-22 22:41 EST — Foundry replay visibility

- Raised the sideline camera above the decks and brought it around the tower for the finish. In external replays, the view to gold and the scoring ring controls the opacity of individual slabs and their trim. Scrubbing is deterministic. FPV, map thumbnails and live play still use the solid batched geometry.
- 81 tests passed. Checked staged shots around both towers in solo Chrome and a local two-client room, including camera changes, seek, skip and shared kickoff. Activated views01 on idle dev with the goalie bonus. Verified the browser files and running room against the build. Downloaded simulation awarded 80 for the goalie and 100 with gold. Stable unchanged. Next playtest the fade during close passes across midfield.

## 2026-12-22 22:50 EST — Training and shooting practice

- Training now holds goalie and shooting practice. Start with gold against a moving keeper. Three goals per level unlock wide angles, pursuit, violet pressure and a combined final stage. Summit drills preserve the regular map choice. Local progress includes partial sets. Added shooting to dev session stats and feedback.
- 85 tests passed including all five levels, steals, saves, knockouts and a buzzer release. Chrome verified both training flows and a return to Foundry. Three goals in five real keyboard attempts unlocked Wide angles and the unlock persisted after reload. Deployed training01 on idle dev. Verified the live guest 1v1 and the event payload without recording synthetic stats. Stable unchanged. Next tune pressure with physical radio feedback.

## 2026-12-22 22:52 EST — Taking gold from bot teammates

- Allow human players to take gold from a friendly bot while all opponents are bots. Check the current roster on contact. Human teammate possession stays protected. The usual tackle speed, protection, quick returns and separation apply. Off-ball bashes remain opponents only.
- 88 tests passed including both teams, mixed rooms and live seat changes in doubles and triples. Staged a solo tackle in Chrome and charged and released the recovered ball with Space. Activated tackles01 on idle dev. Verified the public and running room simulation match and retested takeover and protection using the downloaded WASM. Stable unchanged. Next check the feel of teammate contact in ordinary solo flight.

## 2026-12-22 22:56 EST — Flying starts in shooting practice

- The 1v1 warm-up still starts in a hover. Wide Angles through Overdrive now start with gold at 8, 10, 11 and 13 m/s, heading down the approach. Added room for a full charge and initial motion for the defenders. Flight controls take over immediately. Retry restores the approach.
- 89 tests passed, including loaded Betaflight motion, yaw control, scoring and retry checks. Chrome verified a moving Crossfire release. Activated runshots01 on idle dev. Confirmed the served builds and measured the initial speeds and possession in all five levels at rldev.thob.io. Stable unchanged. Next check the speed progression with a physical radio.

## 2026-12-22 23:10 EST — Full-height creases, infield bludgeons and four-second demos

- Both 27 m diameter creases now extend from floor to roof. Altitude no longer changes goalie priority or hides the nearby keeper sight. The floor markings and translucent boundaries follow the playable part of each cylinder.
- Outer stations now stage and refill 10 m in front of each goal line, with both midfield pickups unchanged. Knockouts cost four live seconds or until the next kickoff. Kickoff timing stays at three seconds.
- 91 tests passed, including both room clients counting down to the same spawn. Chrome verified both colored fields, the role at 0.6 and 47.4 m, the lateral exit and the countdown at 4.0 and 1.0 seconds. Bundle with the side spawn update for dev.

## 2026-12-22 23:14 EST — Wing spawns during live play

- Reserve a wing for each demo as soon as the hit lands. Avoid occupied and reserved spots, with a 4 m stagger if both sides are full. Live joins and recoveries use the same wings. Joining a stunned or knocked-out seat keeps its remaining penalty. Every kickoff still gets a center. Training has a dedicated reset so scripted starts and Test Flight stay intact.
- All 93 tests passed. Chrome verified a center pilot's countdown and exact wing return, both training modes and retries. The optional Zig native build hit unresolved macOS symbols including _bzero. Built the same shared library and passed the native match check with Apple Clang. The regular Zig WebAssembly build passed.
- Activated wings01 on idle dev with the crease, bludgeon and demo changes. Verified browser assets and the running room files. The downloaded simulation passed eight combinations of teams, maps and team sizes through a high goalie demo, wing preview, return, join, recovery and center kickoff after scoring. Stable unchanged. Next check spacing with human pilots during a crowded playtest.

## 2026-12-22 23:19 EST — Situational goalie bonus and longer bot shots

- A goalie knockout pays 40 unless gold is within 30 m of the defended goal center. Check the 3D distance at the swept impact time. The nearby bonus adds 40 and the independent carrier bonus adds 20. Updated the scoring guide and separated the KO name, points and clock warning on short displays.
- Match bots start winding up at 26–40 m. They hold for a clear lane around Foundry buildings and aim with the additional charge. Across 32 matched games per build (eight seeds, both arenas and both team sizes), mean release distance rose from about 16 to 21 m. Attempts rose from 377 to 498, with 225 and 213 on target respectively. Next playtest whether the extra range feels right under human keeper pressure.
- 96 tests passed. Two local Chrome clients confirmed 40 and 80 point payouts, standings and the final countdown. Activated range01 on idle dev. Matched the public build and running multiplayer files and verified 16 goalie bonus cases and 64 breakaways using the downloaded simulation. Stable unchanged.

## 2026-12-22 23:25 EST — Dev 1.5× speed trial

- Only dev release pace01 has the public/.speed-test marker. The server scales the shared simulation and sets the browser pace for solo, Test Flight, both drills, the exhibition and replays. Fixed 4 ms steps preserve game physics. Network timeouts, event timestamps and menu prompts still use real time. A new release defaults to normal pace without the marker.
- 97 tests passed. Chrome measured 250 ticks/s locally at normal speed and about 375 ticks/s in the trial. Two local clients verified a 4.86 s shared replay, local skip, synchronized restart and a winning goal. On Linode six simulated pilots used about 50% of one core with a 99th percentile of 8.3 ms per 12 ms update, excluding real sockets, TLS and storage.
- Switched idle dev to pace01 and matched browser and room files against the checkout. Live guest solo and shooting practice measured about 375 ticks/s, with a 2.02 s kickoff in solo. Synthetic session reporting was blocked. Stable unchanged. Next collect pilot and controller feedback before keeping the speed change.

## 2026-12-22 23:31 EST — Drone thrust trial and independent menu motors

- Corrected the speed trial after Paul clarified that he meant thrust. Disabled pace01’s speed marker, restored the standard clock immediately, then removed the experimental time scaling. Dev release thrust01 enables 1.5× thrust via public/.thrust-test. Scale the static and inflow terms of FPVsim propeller thrust, compensate assisted hover, and raise bot acceleration limits. Preserve the governor, actual rates, clock, replays and ball physics. Timed training routes retain their prescribed paths.
- Checked the Quad X layout against Betaflight’s mixer, ArduPilot’s multicopter overview and MIT VNAV’s rotor torque reference. The menu model now mixes rear/front pitch, left/right roll, diagonal reaction torque for yaw and collective throttle. Its illustrative motor speeds ramp independently and remain readable at menu frame rates.
- 100 tests passed. Verified the menu in Chrome with keyboard and simulated Xbox controls. Live solo and Test Flight measured 250.1 ticks/s, a 3.03 s kickoff in solo and approximately 7,260 RPM at hover. A local WebSocket room confirmed 500 live ticks in 2.005 s. The served and running game files matched. Stable unchanged. Next check Acro with a physical radio at the lower hover setting.

## 2026-12-22 23:35 EST — More visible menu prop speeds

- Increased the speed difference between opposing prop pairs on the menu drone. Short lime trails follow the tips on the faster props. A faint glow around those motors helps at steep bank angles. Both effects fade as the motors return to neutral. The changelog lists the controls.
- 101 tests passed. Checked pitch, roll, yaw, throttle, partial stick and release in Chrome with the keyboard and a simulated Xbox controller. Activated trails01 on idle dev and matched the served client and running game files against the tested build. Flight physics, the 1.5× dev thrust trial and stable are unchanged. Next check visibility with a physical radio.

## 2026-12-22 23:43 EST — Bot navigation around solid surfaces

- Reproduced long stalls on Foundry when gold dropped behind pillars or inside a bay. Replaced fixed detours with direct clearance checks and a 3 m grid search using the arena collision shapes. Bots steer to the farthest visible bend, give themselves room to separate from a wall and tighten the final approach at ledges. Carriers still go wide for longer shots. Human controls, collision rules and arena geometry are unchanged.
- Compared 128 matches per build at dev thrust with seeds 1–32 in doubles and triples on both maps. Counted 10 consecutive 100 ms samples below 2 m/s near a surface, excluding penalties and kickoffs. Saw 105 such episodes before and zero after. Five old matches exceeded 25 minutes. All new ones finished. Separate randomized chases from clear starting positions had zero unresolved after 10 seconds in 8,071 Foundry and 8,016 Summit cases. A catch or goal resolved the chase.
- 102 tests passed, including 32 mirrored chase cases at both thrust settings. In three staged Chrome solo plays the bot retrieved gold behind the pillars, at a ledge and past an angled board in 2.91, 1.95 and 2.27 seconds. Activated routes01 on idle dev, checked the running service and passed 64 chases using its downloaded engine. Stable unchanged. Next watch moving carriers under multiplayer pressure around the Foundry towers.

## 2026-12-22 23:47 EST — Kickoff refills and 1.25× dev thrust

- Restage all six bludgeons when the kickoff countdown starts. The scoring frame stays intact during replay and each station still refills 20 live seconds after firing during uninterrupted play. Updated the player guide and changelog.
- Halved the extra thrust from +50% to +25% for the marked dev release, including bot acceleration limits. The normal clock, ball physics, RPM governor and unmarked default are unchanged. Retained 1.5× support for comparison tests.
- 103 tests passed, including a two-client replay and kickoff. In Chrome, fired a bludgeon, scored 2.02 seconds later with all stations cooling down and saw all six ready on return from replay. Verified 1.25× for both the human flight model and bots. All 32 simulated matches finished with no one-second surface stalls. Deployed refill01 on idle dev and verified the served build, room files and eight kickoff combinations on the downloaded engine. Stable unchanged. Next try the reduced boost on a physical radio.

## 2026-12-22 23:57 EST — Knockout explosions and live goal celebrations

- Knockouts now throw glowing sparks and tumbling fragments through a fireball that cools to smoke. A directional blast layers a sharp crack, low kick and metallic impacts. A short hit marker confirms the shooter’s hit. The victim immediately sees the spawn view through a fading edge effect. All of this is cosmetic.
- Hold each pilot’s live scoring view for 225 ticks (0.9 s) as the ball stretches a temporary net and a wave spreads from the ring. Play a two-part air horn once on the live goal and crowd noise at the replay finish. Multiplayer includes the hold in the shared restart and results timing, keeping the full replay and countdown. No added live time or scoring changes.
- 104 tests passed. Local Chrome checked the shooter, victim, smoke fade, net and sound triggers, plus solo opt-out, overtime and rematch. One two-player run timed out on the staged winner. Verified both clients with a timing trace, isolated the staged shot from prior icing and clock state, then passed the timed two-client run including local skip, synchronized kickoff and a winning goal. Published effects01 on idle dev. Matched browser assets and running room files and retained 1.25× dev thrust. Stable unchanged. Next compare the horn and blast levels on pilots’ speakers and headsets.

## 2026-12-23 00:06 EST — Deeper demolition sound

- Removed the 15 ringing debris hits that sounded like broken glass. A single falling thump, filtered roar and muffled reflection fade out in 0.86 seconds. Kept the directional mix, goal horn, net and visuals unchanged.
- 105 tests passed, including a new check on high-frequency energy in the tail at 44.1 and 48 kHz. Reviewed the rendered sound and verified both sides of a knockout and one horn per goal in Chrome. Published boom01 to idle dev and matched the live assets and room files. Stable unchanged. Next check the low end with the usual FPV audio setup.

## 2026-12-23 00:09 EST — Kettledrum knockout sound

- Retuned the demolition hit with a 33 Hz thump under a drum sound that settles at 50 Hz. Upper tones decay first. Kept the 0.86 second length, peak ceiling, positional mix, horn and net effect.
- Compared three renders with the previous blast. Added a resonance check at 44.1 and 48 kHz. All 105 tests passed. Chrome confirmed the shooter and victim each hear the new hit. Activated drum01 on idle dev and verified the live files. Stable unchanged. Next check the balance over motors on the usual speakers.
