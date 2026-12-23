# Install and host Rotor League

Use this guide when setting up Paul's game on a new computer. Run commands from the repository root unless the step is about cloning. Preserve any existing local work. Installation does not require publishing anything.

## Copy and paste for macOS or Linux

Use a terminal with Git, Node.js 22+, npm and Python 3 with pip. The GitHub mirror requires repository access. On Paul's configured machines the Linode clone commands below keep Linode as the upstream.

**Fresh GitHub install** — start in a folder where you want the new checkout.

```sh
git clone --branch master https://github.com/paulnurkkala/rotorleague.git rotorleague &&
cd rotorleague &&
npm ci &&
npm run setup &&
npm run lan
```

**Update** — stop the running host with Ctrl+C. Open a terminal inside an existing clean master checkout. This pulls its configured upstream, either Linode or GitHub.

```sh
git pull --ff-only &&
npm ci &&
npm run setup &&
npm run lan
```

Open [the local lobby](http://127.0.0.1:5177) on the host. Have guests refresh the invite link after updating. This release changes the format of match data, so the host and all browsers need the same build.

## Joining a friend's match

If somebody is already hosting, ask for the **LAN lobby** link. Open it in a desktop browser on the same network. If you already have the game open, choose **LAN lobby → Enter a LAN host address** and type the private IPv4 address (default port 5177). Check **Your input** before joining. Press a button or move a stick to reveal a controller. Use **Xbox 360 preset** or **Mode 2 wizard**, verify the meters and press **Save & use controller**. For multiple devices, use **Controls** to select one. If controller access is unavailable, try the link in desktop Chrome or Edge, or use the keyboard. The roster shows each pilot’s input source. Leave and rejoin to change it. Then choose **LAN lobby**, enter a unique pilot name and press **Join lobby**. Guests only need the browser.

## Set up one host

Use Windows, macOS or desktop Linux with a WebGL 2 browser. Chrome or Edge is a good first choice. Install Git, Node.js 22 or newer with npm, and Python 3 with pip. Use the native architecture on Apple Silicon. Node 24 is the development baseline.

- Windows PowerShell can use `py -3 -m pip --version` or `python -m pip --version`. If PowerShell blocks npm.ps1, use `npm.cmd` for the npm commands below.
- macOS and Linux can use `python3 -m pip --version`. On Debian and Ubuntu, pip is available as `python3-pip`. On macOS install Git or the Xcode command line tools if missing.
- Check `git --version`, `node --version` and `npm --version`. If a prerequisite is missing, install it with the machine's normal package manager or installer. The initial setup needs internet access to GitHub, npm and PyPI.

### Download once

Linode is Paul's authoritative copy. When this computer has verified SSH access to Paul's Linode alias, use the following commands.

```sh
git clone --origin linode --branch master root@linode:/srv/git/rotor-league.git rotorleague
cd rotorleague
git remote add origin https://github.com/paulnurkkala/rotorleague.git
```

Otherwise use the GitHub mirror with an account that has repository access. This is also the simplest installation path for an invited collaborator.

```sh
git clone --branch master https://github.com/paulnurkkala/rotorleague.git rotorleague
cd rotorleague
```

Use one clone method. If the checkout already exists, check `git status` and the remotes first. For a clean checkout on master, update with `git pull --ff-only linode master` or `git pull --ff-only origin master` according to the clone method. Preserve any local changes or divergent commits.

### Install, verify and launch

```sh
npm ci
npm run setup
npm test
npm run lan
```

Setup fetches a pinned FPVsim revision and installs Zig 0.13.0 inside the checkout. The build compiles the match engine to WebAssembly and bundles the browser assets. Keep the terminal running while playing. Use Ctrl+C to stop. On subsequent runs, use `npm run lan`. For local-only play, use `npm start` and open [the local game](http://127.0.0.1:5173).

1. Open [the host game](http://127.0.0.1:5177) from the **Play here** line. When prompted, allow local network access only on the trusted private network.
2. Choose **2v2** or **3v3** (default) on the home screen for solo or a new lobby. Choose **LAN lobby** and enter a name. Send friends the **Invite pilots** address or use **Copy link**. The address is specific to the current network. A loopback address only works on the host.
3. The first pilot is captain and can change **Team size** in the lobby before kickoff. Everyone joining uses the lobby setting. Choose **Start match** when ready. Doubles has four seats, one center and one wing per team. Triples has six seats. Switching to doubles requires four or fewer connected players. Bots fill free seats and replace pilots who leave. Later arrivals can join mid-match. Pilot stats follow the seat for that match.
4. Blue attacks orange. Orange attacks blue. Hold Tab to see both teams. Esc opens a personal menu while everyone keeps flying. After results, the lobby returns automatically.

### Test Flight and match timing

Choose **Test flight** for an arena with gold and six bludgeons. Press Esc to pause and open the flight controller. Set center sensitivity, maximum rate, expo and PID gains for roll, pitch and yaw. Set throttle midpoint and throttle expo together. A linear throttle curve ignores midpoint. **Save & fly** applies the settings, restarts the aircraft and saves the tune in this browser for future flights, including LAN. **Resume** or Esc discards edits. Select **Restore defaults** followed by **Save & fly** to reset the tune.

Every competitive kickoff freezes all pilots, balls and the game clock for a three-second countdown. At 0:00 the gold ball stays live through passes, catches and deflections until a goal or floor contact. Gold can only be bumped for three seconds after GO. A tie starts sudden death with a fresh kickoff. The next goal wins.

### Controller check

Open **Controls → Controller / Radio** and press a button or move a stick. Select **Radio** for a non-centering throttle, or **Gamepad** for spring-centered sticks. Choose **Mode 2 wizard**. Center the sticks, lower a radio throttle fully and release the shooting switch. Capture neutral. Move one control fully, hold briefly and return it to rest at each prompt.

| Prompt | Assigned function |
| --- | --- |
| Left stick left | Yaw left, CH4 |
| Left stick up | More throttle, CH3 |
| Right stick left | Roll left, CH1 |
| Right stick up | Pitch forward, CH2 |
| Activate and release shooting switch | Charge and throw, AUX2 |

Check live meters and choose **Save & use controller**. Use **Full range** for uneven endpoints or extra switches. Settings are local to the browser, device and site address. Use **Xbox 360 preset** for a standard Xbox layout with RT to shoot. Keyboard controls include WASD, Q/E, Shift/Ctrl and Space. Up/down arrows adjust camera tilt.

### Fresh-machine acceptance checks

- Confirm **LAN lobby** and **Solo match** become enabled and start a solo flight. Verify steering, tilt and the throw switch.
- Join from a second computer. Check that the names appear on opposite teams, the clocks agree, and each pilot sees the other move. Disconnect one guest and confirm a bot takes the seat.
- On an empty test server, `node scripts/lan-smoke.mjs` automates two browser sessions and a late join. It uses installed Edge on Windows and Chrome on macOS/Linux. Set `BROWSER` to `chrome` or `msedge` to override.
- Report OS, processor architecture, browser, host address, test results and any blockers. Avoid claiming a second-machine test based solely on two local windows.

### Troubleshooting

- The server listens on loopback and private IPv4 adapters. Guests must be on the same subnet with peer traffic enabled. A guest Wi-Fi network may isolate clients. Check the host firewall for Node on TCP 5177. Keep this playtest on a trusted LAN.
- Use the lobby address picker if the host has multiple adapters. To bind to a specific adapter or change the port, set `LAN_IP` or `PORT` before starting. For example, use `$env:PORT='5180'` in PowerShell or `export PORT=5180` in a macOS/Linux shell. Use the printed links.
- If a browser cannot see a controller, focus the page, reconnect in USB joystick mode and press a button. Try another desktop browser or the host's localhost address. Keyboard works without gamepad access.
- Use **Graphics → Fast** on slower laptops. **Auto** adjusts rendering resolution during play while keeping the HUD separate.
- If the checkout moved between operating systems, use a fresh clone on the destination. Each platform needs its own dependencies and compiler.
