# Teine Drive

Practice the three **foreign-license conversion** courses at the Sapporo Driver’s License Examination Center in Teine. Drive from the departure bay through the grounds and back. The map shows your position, your heading and the route, including the direction to take at repeated junctions.

## Play

Run this command from the project directory:

```sh
./play
```

The game opens in your browser. It needs Python 3 and a browser with WebGL 2. Enable graphics acceleration in the browser for smooth driving. No package install, build, account or internet connection is needed to play. To stop the server, press Ctrl+C in the terminal. To use a different port or browser, run `./play --port 8766 --no-browser` and open the address it prints.

| Action | Control |
| --- | --- |
| Accelerate | W or ↑ |
| Brake | S or ↓ |
| Steer left or right | A and D, or ← and → |
| Pause or resume | P or the Pause button |
| Return to the departure bay | Restart |

Select **Course A**, **Course B** or **Course C** above the windshield. The car starts at rest. Release the steering key to center the wheel. To finish a course, follow the route and stop at the departure bay. Switching courses starts a new drive.

Use the target button on the map to zoom in on the car. Use the diagonal arrows to enlarge the map. **Course notes** lists the landmarks in driving order. There is no traffic, mirror exercise, curb-distance warning or driving score in this version.

## How closely does this match Teine?

The road network and the three turn sequences come from [photographs of the A, B and C course sheets](https://japandl.com/en/blog/sapporo-driving-test-route-map-2026). They are the conversion courses (外免切替), not the provisional-license routes (仮免). For comparison, see the [individual sheets and route descriptions](references/ROUTES.md).

The [grounds notes](references/GROUNDS.md) explain how the roads were scaled and how signs were placed. The simulation includes the departure canopy, practice railway crossing, central traffic lights and crosswalks, hill and underpass, roadside obstacle, crank passages and S-bends. The terrain skyline uses elevation data from the [Geospatial Information Authority of Japan](https://maps.gsi.go.jp/development/ichiran.html). Two videos show the grounds from inside a car: a [conversion practice drive](https://www.youtube.com/watch?v=gsBjwe66No8) and a [provisional-license drive](https://www.youtube.com/watch?v=JdFYoCmLy8k). Both predate the route sheets. They help identify landmarks but do not establish the current route order.

Use the game to learn **where to go**, not to measure clearance. The sheets are schematic. Signs, road paint, grades, dimensions and vehicle handling are approximate. Traffic lights use fixed aspects. The available sources do not confirm every current sign or the course in use on a given day.

## Verification

With the game running, `node checks/browser.cjs` runs a Chromium smoke test. It checks the game controls and the live map. It also drives all three routes with the game’s vehicle model, checks that the tires stay on the modeled pavement, and stops at the finish. The test uses Playwright Core and Chromium. Set `PW_CORE` to the installed Playwright Core directory and `CHROMIUM` to the browser executable if they are not available through Playwright. Neither dependency is needed to play.

To compare the traces with the source photos, run `uv run checks/compare_sheets.py --overlays /tmp/teine-overlays` with Node.js 22.7+ on the path. This optional check downloads the three source sheets and aligns their road outlines. It writes a copy of each sheet with the game trace overlaid in green. Inspect the red direction arrows when checking turn order: overlap alone does not verify direction.

## Local assets

The renderer includes [Three.js](https://threejs.org/) 0.187.0 under the [MIT license](vendor/three/LICENSE). The fonts are DM Sans and Barlow Semi Condensed; their licenses are in [assets/fonts](assets/fonts).
