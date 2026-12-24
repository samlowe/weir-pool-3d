# Teddington weir pool in 3D

An RNLI D class inshore lifeboat running flat out around Teddington weir pool, built with three.js.

Open `index.html` in any modern browser on Windows, macOS or Linux. There is nothing to install and it works offline.

## Controls

The boat drives itself until you press a driving key.

| Key | Action |
| --- | --- |
| W A S D or arrows | Drive (takes the helm from the autopilot) |
| P | Autopilot on or off |
| C / V | Next or previous view |
| 1 to 9, 0, -, = | Pick a view, in the order of the View menu |
| Drag, scroll | Orbit the boat and zoom |
| R | Put the boat back on course |
| M | Sound |
| Space | Pause |
| H | Hide the panels |

On a touch screen (including a touch laptop, once touched) there are two sliders:

- left thumb: steering, proportional, centring when let go
- right thumb: throttle, up for ahead and down for astern, returning to neutral when let go

Either takes the helm from the autopilot; the Autopilot button hands it back. Drag the water with another finger to look
around. Hide panels clears the screen and Show panels brings it back.

Add `#view=helm` to the address to start in a view (`replay`, `chase`, `helm`, `bow`, `crew`, `waterline`, `trackside`,
`slipway`, `weir`, `helicopter`, `drone`, `orbit`), `&skip=30` to start 30 seconds into the run, or `&fixed` to stop the resolution
adapting to your machine.

## Layout

- `src/world.js`: water levels, clearance from banks, weir turbulence
- `src/water.js`, `src/spray.js`, `src/sky.js`: water, wake, foam, spray and light
- `src/lifeboat.js`, `src/people.js`: the boat, and the figures used for its crew and the tractor driver
- `src/structures.js`, `src/landscape.js`: weir, bridges, pontoons, buildings, banks and trees
- `src/slipway.js`: the lifeboat slipway, launch tractor, trailer and driver
- `src/ferry-road.js`, `src/ferry-slipway.js`: the Boathouse, the Anglers, Quay West, and the public slipway beside the footbridge
- `src/wharf.js`, `src/wharf-boathouse.js`: the Wharf restaurant, its terrace and river wall, and the timber boathouse next door
- `src/wharf-flats.js`: the terraced flats and paved quays around the Wharf and the lifeboat slipway
- `src/riverside-flats.js`: the flats upstream of the Anglers, with their garden and river wall
- `src/manor-road-flats.js`: Duncombe, Bowater and Feversham Houses, with their lawn and river edge
- `src/twickenham-road.js`: the buildings and river edge downstream of the lifeboat slipway
- `src/boat-test-reach.js`: the pair of pontoons used for boat handling tests, and the moorings, boathouse and flats around them
- `src/building-kit.js`: walls, windows, roofs and materials shared by the detailed buildings
- `src/lock-islands.js`, `src/lock-keepers.js`: the man-made island and its locks, gates and gardens, the boat rollers, and the lock-keeper's building
- `src/dynamics.js`, `src/cameras.js`, `src/audio.js`, `src/main.js`: handling, autopilot, views, sound and the frame loop
- `src/touch.js`: the steering and throttle sliders for touch screens
- `src/usage.js`: anonymous visit counts through [GoatCounter](https://www.goatcounter.com), sent only from the published site
- `src/map-data.js`: generated from OpenStreetMap by `tools/build_map_data.py`
- `images/`: favicons and the social preview image shown when the site is shared

## Licence and credits

The code is under the [MIT licence](LICENSE). The map data in `src/map-data.js` is not: it keeps its own licence, below.

Map data © OpenStreetMap contributors, available under the [Open Database Licence](https://www.openstreetmap.org/copyright).
three.js r159 is in `vendor/` under the MIT licence. This is an unofficial model with no connection to the RNLI.
