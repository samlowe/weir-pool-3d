# Teddington weir pool in 3D

An RNLI D-class lifeboat running flat out around Teddington weir pool, built with three.js.

Open `index.html` in any modern browser on Windows, macOS or Linux. There is nothing to install and it works offline.

## Controls

The boat drives itself until you press a driving key. It runs flat out, but slows down and keeps clear of other boats, and
the panel says when it is giving way.

| Key | Action |
| --- | --- |
| W A S D or arrows | Drive (takes the helm from the autopilot) |
| P | Autopilot on or off |
| C / V | Next or previous view |
| 1 to 9, 0, -, = | Pick a view, in the order of the View menu |
| Drag, scroll | Orbit the boat and zoom |
| R | Put the boat back on course |
| F | Show or hide the river flow slider |
| M | Sound |
| Space | Pause |
| H | Hide the panels |
| ? | Show or hide the list of keys, as the ? button does |

The launch lock and the barge lock are open to the tidal river, so you can drive in, turn round and come out again. Their
upstream gates stay shut.

On a touch screen (including a touch laptop, once touched) there are two sliders:

- left thumb: steering, proportional, centring when let go
- right thumb: throttle, up for ahead and down for astern, returning to neutral when let go

Either takes the helm from the autopilot; the ship's wheel button hands it back. Drag the water with another finger to look
around. The × button hides the panels and the ☰ button brings them back.

The Go to menu puts the boat, stopped, at a place on the river and gives you the helm. The Autopilot button hands it back.

Launch, in the same menu, puts the boat on its trailer at the lifeboat station. The tractor pushes it down the slipway, stern
first, until it floats and the engine is lowered. Then you have the helm: back off the trailer, and once you are clear the
tractor reverses to where it was, waiting if you are in its way. The Replay and Riverbank views film the launch from the
river. R, the Autopilot button or another place ends the launch early.

The Conditions menu changes the light and weather: a sunny afternoon, golden hour or overcast.

The river flow button (wavy lines under an arrow) shows a slider for the flow over the weir, from 0 to 600 cumecs (cubic metres
a second). It starts at 5, as in a dry spell. At the [Kingston gauge](https://environment.data.gov.uk/hydrology/station/8496ce69-482c-406a-a2f0-ac418ef8f099),
just upstream, about 50 is typical, most years pass 300, and the highest since 1990 was 507. The current runs hardest in midstream and in
narrows, and is slack behind pontoons and close to the banks, so the bow is swept round as you come out into it: try the JH
pontoons at 300. The speed shown is over the ground. Above 100 cumecs the rowers, paddleboarders, passenger boat and ferry stop going out.
The water level does not change, and there are no tides yet.

Add `#view=helm` to the address to start in a view (`replay`, `chase`, `helm`, `bow`, `crew`, `waterline`, `trackside`,
`slipway`, `weir`, `helicopter`, `drone`, `orbit`), `&skip=30` to start 30 seconds into the run, or `&fixed` to stop the resolution
adapting to your machine.

`fr` shows frame rate figures in a corner of the screen (`fr=off` hides them). In turn: frames a second, the average frame
time and that of the slowest 1% of frames; `JS`, the time each frame spends in JavaScript (not on the graphics card); the
quality tier, from `t0` (best) to `t5` (worst), and the drawing size; the draw calls and triangles (`tris`) of the main view;
`fx`, the optional effects in use; and the graphics card. Use `#fr&fixed` to compare browsers at the same quality.

`effects=off` goes without the optional visual effects, and a list such as `effects=waterShadows,grassTufts` allows only those named:
`waterShadows`, `sharpClouds`, `ambientOcclusion`, `surfaceRelief`, `weathering`, `grassDetail` and `grassTufts`. Most are also dropped
when the frame rate is low, unless `fixed` is set. `CONFIG` in `src/effects.js` switches each on or off and sets when it is dropped.

`sky=overcast` sets the conditions (`afternoon`, `golden-hour`, `overcast`). Anything else gives the usual sunny
afternoon. `flow=300` sets the river flow in cumecs. Join options with `&`, as in `#sky=golden-hour&place=footbridge`.

The options also work after a `?`, which makes a link to share: `https://weirpool.stream/?place=jh&view=chase` opens at the
boat handling pontoons in the chase view. If an option is given in both, the one after the `#` is used.

To start somewhere else, stopped and with you at the helm, add either of these after the `#`:

- `place=footbridge`: a place from the Go to menu (`start`, `footbridge`, `ferry-road`, `lifeboat-station`,
  `launch`, `barge-lock`, `jh`, `mallard-place`)
- `lat=51.4301&lon=-0.3220`: any coordinates on the tidal river, or in either lock that is open to it

`&heading=290` sets the compass bearing the boat faces. A position on land, on the weir or in a pontoon moves to the nearest
clear water within 50 metres. If there is none, the boat makes its usual start. `skip` is ignored when starting at a place,
and `heading` when launching.

The river can be driven from the weir down to a little past Mallard Place. The map in the corner is a window onto that
stretch: it moves with the boat, and stops at the edges.

## Other river users

An eight with its coach's launch, and a sculler, row below the locks. Now and then the passenger boat Yarmouth Belle calls
at the barge lock (she waits outside if you are in it), and when the sun is out a pair of paddleboarders may come by; they
kneel if your wash is big. They all show as small dots on the map, keep out of your way where they can, and shrug off a bump. Swans and ducks keep near the banks.
Herons stand on tall posts by Teddington and Richmond locks and behind Corporation Island, watching the water, and fly off when you come near.

Below Eel Pie Island, Hammerton's Ferry goes to and fro between Marble Hill and Ham House. It waits at each side until the way is
clear, and stays at its pontoon, with nobody aboard, when the river is too strong or the weather too poor for the others.

On a fine day a few paddleboarders and kayakers also potter about by the slipway at Ham House's car park, landing there for a rest
between paddles. They keep to the Ham side, and stay ashore when the river is too strong; without sun, only the kayaks are out.

Lie still, or nearly so, for a while and a seal may put its head up nearby. It dives if you speed up or turn towards it.

## Layout

- `src/world.js`: water levels, clearance from banks, weir turbulence
- `src/river-flow.js`: how the current runs round banks, pontoons and moored boats for a given flow, and how hard the weir pours
- `src/water.js`, `src/spray.js`, `src/sky.js`: water, wake, foam, spray and light
- `src/conditions.js`: the settings for each choice in the Conditions menu
- `src/lifeboat.js`, `src/people.js`: the boat, and the figures used for its crew and the tractor driver
- `src/structures.js`, `src/landscape.js`: weir, bridges, pontoons, buildings, banks and trees
- `src/weir-sluices.js`: the Middlesex end of the weir: the white sluice bridge, the low stepped weir and the boom upstream
- `src/obelisk.js`: the Teddington Obelisk and its railings on the Ham bank
- `src/jointed-figures.js`, `src/footbridge-people.js`: light, posable figures, and the people on the footbridge
- `src/slipway.js`: the lifeboat slipway, launch tractor, trailer and driver
- `src/launch.js`: the launch from the trailer: its stages, how the boat lifts off, and what holds it until it is clear
- `src/ferry-road.js`, `src/ferry-slipway.js`: the Boathouse, the Anglers, and the public slipway beside the footbridge
- `src/flags.js`: flags that ripple in the wind
- `src/quay-west.js`: the stepped brick flats over the lawn by the Boathouse
- `src/footbridge-beach.js`: the shingle beach at the island end of the footbridge: its shape, surface, stones, driftwood and plants
- `src/wharf.js`, `src/wharf-boathouse.js`: the Wharf restaurant, its terrace and river wall, and the timber boathouse next door
- `src/wharf-flats.js`: the terraced flats and paved quays around the Wharf and the lifeboat slipway
- `src/riverside-flats.js`: the flats upstream of the Anglers, with their garden and river wall
- `src/manor-road-flats.js`: Duncombe, Bowater and Feversham Houses, with their lawn and river edge
- `src/lensbury.js`: the Lensbury behind the Middlesex end of the weir: its low club building, main house and trees
- `src/twickenham-road.js`: the buildings and river edge downstream of the lifeboat slipway
- `src/boat-test-reach.js`: the pair of pontoons used for boat handling tests, and the moorings, boathouse and flats around them
- `src/mallard-place.js`: the terraces, flats, lawns, river wall and pontoon at Mallard Place
- `src/pontoon-watcher.js`: the white-haired man standing on that pontoon
- `src/strawberry-vale.js`: the houses and gardens next door, mostly invented
- `src/radnor.js`, `src/radnor-school.js`, `src/radnor-landmarks.js`: the reach past Mallard Place: its grounds and river walls, Radnor House School, and Radnor Gardens and the sheds
- `src/radnor-cross-deep.js`: the houses, gardens and trees between Radnor House School and Thames Eyot
- `src/radnor-school-grounds.js`, `src/radnor-villa.js`: the school's landing stage, gate and playing terrace, and the white villa next to Radnor Gardens with its lawns and steps
- `src/radnor-cross-deep-waterside.js`: the white garden walls, gangway, kayaks and yacht along that frontage
- `src/swan-island-yard.js`, `src/radnor-moorings.js`: the boatyard on Swan Island, and the boats moored around it
- `src/eel-pie.js`, `src/eel-pie-landmarks.js`, `src/eel-pie-boathouses.js`, `src/eel-pie-clubs.js`, `src/eel-pie-pubs.js`, `src/eel-pie-wharf.js`, `src/eel-pie-ham-side.js`, `src/eel-pie-slipway.js`, `src/eel-pie-greenery.js`: the reach round Eel Pie Island: its grounds and trees, the boathouses, the rowing club and two yacht clubs, the two pubs across from it, the boatyard, and the houses on its main-channel side
- `src/eel-pie-embankment.js`, `src/eel-pie-moorings.js`: the footbridge, river walls, steps and slipway there, and the pontoons and moored boats; and Thames Eyot with its lawn and the white pavilion
- `src/eel-pie-riverside.js`, `src/eel-pie-riverside-moorings.js`: the houses, dinghies and boats on the Twickenham bank downstream of the White Swan
- `src/mariners-entrance.js`: the Thames Young Mariners' entrance: its walls, bridge and gates, and the lake behind
- `src/ham-house.js`: the reach past Ham House, put together from the files below
- `src/richmond-riverside.js` extends the navigable Thames through Richmond Bridge past Corporation Island and the Flowerpot Islands to Richmond Lock. Use `index.html?place=richmond-lock` to face the footbridge. The lifeboat stops 10 m upstream of the bridge. The lock gates stay closed and background traffic passes beneath the raised sluices. The railway and road crossings use Historic England listings [1393016](https://historicengland.org.uk/listing/the-list/list-entry/1393016) and [1253011](https://historicengland.org.uk/listing/the-list/list-entry/1253011). The [PLA tide booklet](https://pla.co.uk/sites/default/files/2024-12/PLA-Tide-Booklet-2025.pdf) supplies chamber dimensions. The final banks and the lock are approximate. Try `index.html?place=richmond-riverside` for the town frontage or `index.html?place=corporation-island` to face downstream. `src/richmond-back-channel.js` adds the channel behind Corporation Island: a line of square timber posts to slalom round, the island's natural bank, and the pontoons, terrace wall and houses on the Middlesex bank. The banks reuse the mapped Richmond continuation. The architecture, pier and moorings are estimates from photographs.
- `src/richmond-quay-wall.js`: the old stone river wall there, with its ivy and its steps into the water
- `src/richmond-terraces.js`: the paved walk, grass banks, steps, benches and lamps between Richmond Riverside's buildings and the river
- `src/richmond-strollers.js`: the people who walk to and fro there
- `src/strolling-party.js`: a party of strollers and standers as one moving mesh, shared by Richmond's riverside, the walk by the weir, Radnor Gardens and Twickenham's Embankment
- `src/bridge-crowd.js`: a crowd at a bridge's parapets and walking over it, shared by Richmond Bridge and the footbridge to Eel Pie Island
- `src/radnor-gardens-people.js`: the people strolling, sitting and standing in Radnor Gardens
- `src/eel-pie-people.js`, `src/ham-house-deckchairs.js`: the people on Twickenham's Embankment and the Eel Pie footbridge, and those in deckchairs by the slipway near Ham House
- `src/hatchback-shell.js`, `src/car-models.js`: the hatchback shaped after photographs of a VW Golf, and the other parked cars and vans
- `src/table-company.js`: customers chatting and drinking at tables, shared by the terraces by the weir pool the café by Richmond Bridge (`src/richmond-cafe-people.js`) and the White Cross (`src/white-cross-people.js`)
- `src/weir-pool-people.js`: the people on that walk, and the customers at the tables of the Anglers, the Boathouse and the Wharf
- `src/water-lane-slip.js`, `src/water-lane-tree.js`, `src/water-lane.js`, `src/water-lane-fronts.js`: the draw dock beside the White Cross and the tree on its quay, the street of setts that leads down to it, and the two houses on its corner
- `src/ducks-walk.js`: the houses and gardens at the end of Ducks Walk, across the river from the White Cross
- `src/richmond.js`: the reach as far as Richmond Bridge: its banks, gardens and trees, with the hill, the houses along its top, the Star & Garter, the mansion flats across from the canoe club, the bridge, the boathouses and the moored boats in `src/richmond-*.js` and `src/star-and-garter.js`
- `src/ham-house-estate.js`, `src/ham-house-front.js`: Ham House, its forecourt, drive and grounds
- `src/ham-house-marble-hill.js`, `src/ham-house-villa.js`, `src/ham-house-octagon.js`: Marble Hill House and its lawn, and Orleans House's Octagon
- `src/ham-house-gardens-bank.js`: the Twickenham bank along Orleans Gardens and behind the ferry's pontoon
- `src/ham-house-moorings.js`, `src/ham-house-boathouse.js`: the boats moored above and below the ferry, and its floating headquarters
- `src/ham-house-car-park.js`, `src/ham-house-ice-cream-van.js`: the car park and towpath on the Ham side
- `src/ham-house-slip.js`, `src/ham-house-bank.js`, `src/ham-house-ferry-steps.js`: the quay and slipway there, the bank, and the steps that the ferry lands at
- `src/stone-wall.js`: old river walls of rough stone, as at Richmond, by Twickenham church, about Swan Island and upstream of the Wharf
- `src/shaped-banks.js`: banks that change shape along their length
- `src/houseboats.js`, `src/cruisers.js`, `src/sailing-dinghies.js`: models of moored boats
- `src/boat-shapes.js`, `src/boat-fittings.js`: lofted hulls and cabins, and the windows, rails, fenders and other fittings that the moored boats share
- `src/cruiser-models.js`, `src/narrowboats.js`, `src/barges.js`, `src/working-boats.js`, `src/passenger-boats.js`: the motor boats, narrowboats, barges and smaller craft that are moored
- `src/moorings.js`: where a row of moored boats lies, and the outlines to keep clear of
- `src/building-kit.js`: walls, windows, roofs, hedges and materials shared by the detailed buildings
- `src/pontoons.js`: decks, floats and piles shared by the detailed pontoons
- `src/lock-islands.js`, `src/lock-keepers.js`: the man-made island and its locks, gates and gardens, the boat rollers, and the lock-keeper's building
- `src/lock-gates.js`: the lock gates, shared by Teddington and the Thames Young Mariners' entrance
- `src/lock-chambers.js`: the inside of the launch and barge locks: walls, coping, ladders and chains
- `src/lock-entrance.js`: the river entrance to the barge lock: its walls and timber posts, the island's nose, and the quay and walkway on the Ham bank
- `src/lock-contact.js`: room for the lifeboat inside those two locks, and bumps against their walls, gates and the posts outside the barge lock
- `src/lock-people.js`: the lock-keepers at the gate controls and visitors on the lock island
- `src/lock-paddlers.js`: the two paddlers carrying a kayak to and fro over the rollers
- `src/yarmouth-belle.js`, `src/rowing-boats.js`, `src/paddleboarders.js`: models of the other craft and the people in them
- `src/hammertons-ferry.js`: Hammerton's Ferry, with its ferryman and passengers
- `src/kayaks.js`: sit-on-top kayaks and their paddlers
- `src/river-routes.js`, `src/river-traffic.js`: where the other craft go, how they give way, and how they ride the lifeboat's wash
- `src/wildlife-models.js`, `src/wildlife.js`: the swans, ducks and seal, and how they behave
- `src/herons.js`, `src/heron-roosts.js`: the herons, and the posts they stand on. Add an entry to the roosts to have herons somewhere else
- `src/chart.js`: the map in the corner
- `src/frame-stats.js`: the frame rate figures shown with `fr`
- `src/effects.js`: which optional visual effects are on, and the quality tier at which each is dropped
- `src/places.js`: the places in the Go to menu, and starting positions from the address
- `src/resume.js`: carrying on from the same place when the page has to reload because the browser dropped its graphics
- `src/dynamics.js`, `src/hulls.js`, `src/craft-contact.js`: handling, and collisions with banks and other craft
- `src/autopilot.js`, `src/way-out.js`: following the route, giving way, and finding a way out of tight places
- `src/cameras.js`, `src/main.js`: views and the frame loop
- `src/audio.js`, `src/engine-sound.js`, `src/hull-sound.js`, `src/tractor-sound.js`, `src/birdsong.js`: the sound mix, the two-stroke outboard, hull slaps and bumps, the launch tractor's diesel, and blackbirds
- `src/birdsong-recordings.js`: recorded blackbird song, embedded so that it works offline and loaded when sound is first turned on
- `src/touch.js`: the steering and throttle sliders for touch screens
- `src/usage.js`: anonymous visit counts through [GoatCounter](https://www.goatcounter.com), sent only from the published site
- `src/map-data.js`: generated from OpenStreetMap by `tools/build_map_data.py`
- `src/map-data/`: one file for each reach further downstream, generated from OpenStreetMap by `tools/build_reach_data.py`
- `src/reaches.js`, `src/tiles.js`: the stretches that the river is described in, and the squares that its fields and ground are stored in
- `src/clearance-field.js`, `src/tiled-field.js`, `src/reach-flow.js`, `src/water-field.js`: room to the nearest bank, the current in each reach, and both as textures for the water
- `src/reach-builder.js`, `src/reach-manifest.js`, `src/reach-loader.js`: bounded-window reach streaming, eviction, and lazy script/bake loading
- `src/reach-worker.js`, `src/reach-hydrate.js`: off-thread procedural reach building in a Web Worker with transferable buffers and `file://` main-thread fallback
- `src/baked-fields.js`, `src/baked-fields/`, `tools/bake-fields.html`: per-reach pre-baked clearance and river-flow fields, validated at boot against `manifest.js`
- `src/reach-scenery.js`, `src/ground.js`, `src/banks.js`, `src/planting.js`, `src/ordinary-buildings.js`: the land, river banks, plants and plain buildings
- `src/layered-scenery.js`, `src/plant-batches.js`: merging of the scenery and plants past Mallard Place, so that they are quick to draw
- `src/surface-effects.js`: relief and weathering on masonry, timber and roofs
- `src/occlusion.js`: soft shade at the feet of walls, under eaves, inside trees and on the ground about them, worked out as scenery is built
- `src/grass.js`: fine detail in the painted grass, and tufts along the banks
- `tools/world-check.html`, `tools/world-check.js`: a page that measures the world, to compare before and after a change
- `images/`: favicons and the social preview image shown when the site is shared

## Development

Playing needs nothing installed. To format and lint changed files, run `npm install` once and then `npm run check`, or
`npm run check -- <file>` for particular files. The tools' versions are fixed in `package.json`, so they always agree.

For how reach streaming, lazy script/bake dependencies, the Web Worker builder, and adding new river reaches work, see [docs/streaming-and-reaches.md](docs/streaming-and-reaches.md). If anything in the river's outlines, moorings, obstacles, or flow constants changes, run **Check** (and **Bake** if needed) in `tools/bake-fields.html` before merging to `main`.

## Licence and credits

The code is under the [MIT licence](LICENSE). The map data in `src/map-data.js` and `src/map-data/` is not: it keeps its own licences, below.

Map data © OpenStreetMap contributors, available under the [Open Database Licence](https://www.openstreetmap.org/copyright).
Terrain heights in `src/map-data/richmond-hill.js`: © Environment Agency copyright and/or database right 2015. All rights reserved. Available under the [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
Blackbird song in `src/birdsong-recordings.js`: excerpts, filtered and re-encoded, from [Blackbird (isolated)](https://freesound.org/s/811988/) by richwise on Freesound, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
three.js r159 is in `vendor/` under the MIT licence. This is an unofficial model with no connection to the RNLI.
