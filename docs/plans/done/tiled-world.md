# Tiled world: extending the river downstream

Replace the single map rectangle with small tiles that exist only near the river, so that the river can be extended to Ham
House, and later to Richmond Lock, without paying for the empty land in between.

**Status:** Done (all 7 reaches through Richmond Riverside are built, and reach streaming was later implemented in [phase-3-performance.md](phase-3-performance.md)). Line numbers below are historical, as of commit `7e0c7a6`.

- [What is in scope](#what-is-in-scope)
- [Why the rectangle has to go](#why-the-rectangle-has-to-go)
- [Design](#design)
- [What has to change](#what-has-to-change)
- [Phases](#phases)
- [Checks](#checks)
- [Risks](#risks)
- [Decisions](#decisions)

## What is in scope

| Stage | Covers | This plan |
| --- | --- | --- |
| Foundations | Today's river, stored as tiles and looking the same | Phases 0 to 3 |
| To Ham House | Strawberry Hill, Radnor Gardens, Swan Island, Eel Pie Island, Twickenham, Ham House | Phases 4 to 7 |
| To Richmond Lock | Petersham, Glover's Island, Richmond, both bridges and the railway bridge | Same method, planned later |

Everything still loads at the start. Loading and freeing reaches as the boat moves is a separate, later step. This design leaves
room for it, and [phase 8](#phase-8-measure-and-decide-on-streaming) decides whether it is needed.

## Why the rectangle has to go

Six things are sized by `MAP_DATA.bounds` (1180 × 1280 m), whether or not there is anything there:

| What | Where | Today |
| --- | --- | --- |
| Ground texture, 2 px/m | `createGroundTexture`, `src/landscape.js` | 32 MB on the GPU and a 24 MB canvas |
| Clearance texture, 1 cell/m | `createClearanceTexture`, `src/water.js` | 12 MB on the GPU and 12 MB copy |
| Current texture, 1 cell/m | `createStreamTexture`, `src/water.js` | 12 MB on the GPU and 12 MB copy |
| Current pattern and distances to the bank, 1 cell/m | `src/river-flow.js`, `bankRoom` in `src/world.js` | 18 MB, and more while solving |
| Clearance field, 1 cell/m | `createClearanceField`, `src/world.js` | 6 MB |
| Tidal water mesh, 2.5 m grid | `createTidalSurface`, `src/water.js` | 8 MB on each side; 242,649 vertices, of which about 92% are never drawn |

That is about 140 MB. The river bends, so a bigger rectangle is mostly land:

| Extent | One rectangle | Memory, one rectangle | Tiles | Memory, tiles |
| --- | --- | --- | --- | --- |
| Today | 1.5 km² | 140 MB | 35 | 65 MB |
| To Ham House | 4.5 km² | 425 MB | 86 | 155 MB |
| To Richmond Lock | 10 km² | 930 MB | 135 | 245 MB |

These are calculated, not measured. Tile counts come from OpenStreetMap's river outline with a 120 m margin, plus six tiles for
Ham House's grounds. Each tile takes about 1.8 MB, or 1.35 MB if its canvas is released after upload.

The rectangle also reaches a hard limit: to Ham House the ground texture would be 5120 px deep, and some phones stop at 4096.

**Tiles do not make scenery cheaper.** Today's detailed buildings, boats and trees use about 72 MB of geometry in main memory, and
about as much again on the GPU. That grows with every place modelled, and will matter more than the tiles by Richmond.

## Design

### Two units: tiles and reaches

- A **tile** is how things are *stored and drawn*: 160 × 160 m of ground texture and clearance.
- A **reach** is how things are *described and built*: a rectangle of river with its own map data, random seed and scenery.

Keeping them apart matters. Distances to the bank cannot be worked out inside one tile, because the nearest bank may be in the next
one. So each reach is worked out whole, as the map is today, then cut into tiles, and the big working arrays are dropped.

### The grid

Tiles are 160 m squares counted from (-760, -860), today's north-west corner.

- 160 m is 64 cells of the 2.5 m water grid, so meshes of neighbouring reaches share their edge vertices and cannot crack.
- Today's north and south edges fall on grid lines. Its east edge (x = 420) does not, so the last column is cut short there.
- 320 m tiles would need fewer draw calls but cover about 35-45% more ground.

A tile exists if any of it is within 120 m of water, or if its reach asks for it, as Ham House will. Everywhere else inside the
world is plain land: one merged mesh of flat squares in the grass colour, as `surround` is now.

### The reaches

| Reach | x | z | Tiles | Notes |
| --- | --- | --- | --- | --- |
| `weir` | -760 to 420 | -860 to 420 | 35 | Everything there is today |
| `radnor` | -1080 to -440 | -1500 to -860 | 15 | Swan Island, 63 buildings near the river |
| `eel-pie` | -920 to 40 | -2140 to -1500 | 17 | Eel Pie Island, Twickenham, 196 buildings |
| `ham-house` | 40 to 680 | -2140 to -1340 | 13 + 6 | Ham House, Orleans House, 9 buildings |
| `petersham` | 680 to 1320 | -2620 to -1660 | 18 | Later. Glover's Island |
| `richmond` | 840 to 1320 | -3260 to -2620 | 11 | As far as Richmond Bridge, with Richmond Hill |
| `richmond-lock` | 40 to 520 | -3740 to -3100 | 11 | Later. Railway bridge, Twickenham Bridge, the lock |

Checked against OpenStreetMap: together they hold the whole river outline, each boundary cuts the river exactly once, and no island
crosses a boundary. Building counts are approximate, and
cover those within 150 m of the river.

### Clearance

`world.clearance(x, z)` keeps its name, arguments and meaning, so physics, wildlife, cameras and traffic need no changes to use it.
Inside, it finds the tile and interpolates within it.

For each reach:

1. Draw its water, islands, piers and moored boats on a canvas at 1 px/m, with a 240 m apron that includes its neighbours' water.
   Nothing that uses clearance looks further inland than 210 m.
2. Run the existing distance transform over the canvas.
3. Copy the wanted tiles out, each 162 × 162 with a one-cell border, so that interpolation never needs a second tile.
4. Drop the canvas and working arrays.

Two exceptions:

- **The `weir` reach has no apron and keeps the field for all its squares**, not only those near water. Its trees are chosen from
  exact distances and seeded random numbers. If one tree changes, all those after it do too.
- **Where there is no tile**, clearance comes from a coarse grid of the whole world at 10 m a cell. It is only ever deep inland, where
  just the sign and rough size matter.

On this container's CPU, today's field takes about 110 ms. A new reach is about the same size with its apron, so expect three or four
times today's cost to Ham House, and several times more on a phone. If that shows, move it to a worker.

### Clearance on the GPU

Three shaders sample `clearanceMap`: the water surface, the lifeboat's wake and the other hulls' wakes. Two also sample `streamMap`. The wake covers 320 m, so it
can cross several tiles at once, and a separate texture for each tile will not do.

Use **one array texture with a layer for each tile, and a small index texture that maps grid squares to layers**. All three shaders
then share one function:

```glsl
uniform highp sampler2DArray fieldTiles;
uniform sampler2D tileIndex; // one texel per grid square: its layer, or 255 for none
uniform vec4 tileGrid; // west, north, columns, rows

/* Clearance, shallows and current at a map position; far inland where there is no tile. */
vec4 fieldAt(vec2 p) {
  vec2 cell = (p - tileGrid.xy) / TILE_SIZE;
  vec2 tile = floor(cell);
  if (any(lessThan(tile, vec2(0.0))) || any(greaterThanEqual(tile, tileGrid.zw))) return NO_FIELD;
  float layer = floor(texelFetch(tileIndex, ivec2(tile), 0).r * 255.0 + 0.5);
  if (layer > 254.0) return NO_FIELD;
  return texture(fieldTiles, vec3(((cell - tile) * TILE_SIZE + 1.0) / (TILE_SIZE + 2.0), layer));
}
```

This was tried in the vendored three.js r159 with half-float layers, a missing tile and a one-cell border. It interpolated smoothly
across tile edges (worst error 0.000001), with no WebGL errors. That was in desktop Chromium with software rendering, so it still
needs trying on a phone. Details:

- Array textures need WebGL 2.
- Declare the sampler `highp`; three.js otherwise makes it `mediump`.
- WebGL 2 guarantees at least 256 layers, and Richmond needs about 135.
- r159 uploads the whole array on any change. That is fine when it is filled once, but streaming would want a newer three.js.

### Current

`src/river-flow.js` works out the current by solving for the water levels over the whole map, which takes about 400 ms here. The
same flow passes every cut across the river, so **each reach can be solved by itself**:

- `weir` is solved exactly as now: water joins at the weir and leaves by the downstream edge.
- Every other reach takes in water along its upstream cut, shared out as it left the reach above, and lets it out along its
  downstream cut. The edges may face any way, not only north.
- Neighbouring reaches agree on the flow through their join, so the current is continuous there.

The solver works on each reach's raster, then the result is cut into tiles with the clearance and the working arrays are dropped. The
last reach's average outflow is used for the stub.

On the GPU the current goes in the two spare channels of the clearance tiles: `fieldAt` gives clearance (R), shallows (G) and the
current east and south (B, A). That removes a whole texture. The water's vertex shader, its fragment shader and the wake all read it.

Leave the shader's `CURRENT` constant alone. It is multiplied by time to drift the ripples, so varying it from place to place would
shear them more and more as time passes.

### Ground

Each tile is a flat square with its own canvas texture at 2 px/m, using today's painting code moved by the tile's position.

- **Border:** paint 4 m extra on every side (336 px in all) and inset the texture coordinates, or seams will show at tile edges.
- **Grass blotches:** draw today's list of random blotches once, in the same order, then paint those that touch each tile. The same
  random stream goes on to choose walls and trees, so it must be used exactly as much as before.
- **Canvas memory:** releasing each canvas after upload saves 0.45 MB a tile, but the ground must then be repainted if the browser
  loses its WebGL context. Do this last, and only if the memory is needed.

### Water mesh

One mesh for each reach, on the same 2.5 m grid, with only the vertices it uses. This cuts today's mesh from 242,649 vertices to
about 20,000, and lets reaches out of view be skipped.

### Past the end

The river must always carry on out of sight. Today that is `beyondWater`: a flat sheet with simpler trees. It becomes the **stub**,
generated from whichever reach would come next, so it moves along each time the river is extended.

- It has to reach 1050 m, the furthest the haze lets anyone see, or go round a bend.
- Its first 200 m need clearance tiles, because the lifeboat's wake reaches 160 m ahead of the boat.

The playable limit (`DOWNSTREAM_LIMIT`, a z value) becomes a line across the river, as `world.limitRoom(x, z)`. It counts only within
150 m of the line, because past Eel Pie the river doubles back in both x and z.

### Map data

Each new reach gets its own generated file, such as `src/map-data/eel-pie.js`. `src/map-data.js` does not change at all, which
guarantees that today's river is built from the same numbers. Separate files could also be loaded later on demand, the way the
birdsong recordings are.

```js
WeirPool.REACH_DATA["eel-pie"] = {
  bounds: { minX: -920, maxX: 40, minZ: -2140, maxZ: -1500 },
  water: [...],    // the outer banks, cut to the bounds
  islands: [{ name: "Eel Pie Island", points: [...] }],
  centreLine: [...],
  piers: [...], woods: [...], paths: [...], bridges: [...],
  buildings: [{ id: "...", points: [...], levels: 2, landmark: "..." }],
};
```

### Describing a reach

```js
WeirPool.defineReach({
  id: "eel-pie",
  seed: 1553,
  extraGround: [],                      // rectangles to tile although far from water
  isWalledAt: (x, z) => ...,            // walls or earth banks
  drawObstacles: (context) => ...,      // moored boats and so on, for the clearance field
  plants: () => [...],                  // trees placed by hand
  keepClear: [...],                     // outlines that random trees stay off
  scenery: [WeirPool.createEelPieIsland, WeirPool.createTwickenhamEmbankment],
});
```

Rules that keep reaches independent, and make streaming possible later:

- Each reach has its own random stream and never draws from another's.
- All its scenery goes into one group. main.js hides each piece of it, and of the weir reach, when wholly beyond the haze.
- Scenery reads its own reach's data, never another's.
- A building belongs to the reach that holds its middle, so none is drawn twice.

## What has to change

| Assumption | Where | Change |
| --- | --- | --- |
| One field rectangle | `src/world.js:33`, `925`-`940`, `1080`-`1200` | Move to `src/clearance-field.js`, by reach and tile |
| Water beyond measured separately | `clearanceBeyond`, `src/world.js` | Remove once the stub has tiles |
| Clearance texture and area | `src/water.js:169`, `226`, and three shaders | `fieldAt`, above |
| Water mesh | `src/water.js:777` | One for each reach |
| Ground, planting, land beyond | `src/landscape.js:199`-`325`, `863`-`1015` | Move the ground to `src/ground.js`; plant by reach |
| Ordinary buildings | `src/structures.js:1891` | Take a list and a random stream, so reaches can share it |
| Downstream limit | `src/dynamics.js:221`, `src/wildlife.js:181` | `world.limitRoom` |
| On the map | `isOnMap`, used by `src/dynamics.js:252` | In a playable reach and short of the limit |
| Birdsong perches | `src/birdsong.js:21` | Search each reach's woods |
| Minimap | `src/chart.js:22` | See below |
| Traffic's vanishing point | `src/river-routes.js:51` | See below |
| Trackside cameras | `src/cameras.js:14` | Add spots for each reach |
| Current | `src/river-flow.js`, and `streamMap` in `src/water.js` | Solve by reach; store in the clearance tiles |

**Minimap.** The whole map is drawn once at 1.2 px/m. That would be about 20 MB to Ham House and 55 MB to Richmond. Draw a canvas
three windows wide and high around the boat instead, and redraw it as the boat nears the edge.

**Traffic.** Visiting boats lie at z = -965 until nobody is looking. Once the lifeboat can go past that point, they would be seen
parked in mid-river. Extend their centre line to a place out of sight, first behind Swan Island. The rowers' laps and the autopilot's
route can stay as they are.

## Phases

Each phase leaves the site working and can go live by itself.

| Phase | What | Size |
| --- | --- | --- |
| 0 | Record how things are now | Small |
| 1 | Separate the code, no change in behaviour | Medium |
| 2 | Store today's river as tiles | Large |
| 3 | Remove the other rectangle assumptions | Medium |
| 4 | Map data for new reaches | Medium |
| 5 | Radnor reach | Medium to large |
| 6 | Eel Pie reach | Very large |
| 7 | Ham House reach | Large |
| 8 | Measure, and decide on streaming | Small |

### Phase 0: record how things are now

Without this there is no way to show that phases 1 to 3 changed nothing.

- Add `tools/world-check.html`, a page with no dependencies that builds the world and compares it with a saved baseline: every
  clearance and current value, the position of every tree and moored boat, and the traffic routes.
- Save screenshots from fixed cameras in each of the three conditions: the start, footbridge, lock, Mallard Place and the
  downstream limit.
- Note memory, draw calls, triangles and load time on a desktop and on one real phone.

**Done when** the check passes twice running, and fails if one bank point is moved by a metre.

### Phase 1: separate the code

- Move the raster and distance transform to `src/clearance-field.js`.
- Move ground painting to `src/ground.js`.
- Let the ordinary buildings, bank tracing and tree planting take their data and random stream as arguments.

**Done when** the baseline matches exactly.

### Phase 2: store today's river as tiles

1. `src/tiles.js`: the grid, and which tiles exist.
2. `src/reaches.js`: the list of reaches, with only `weir` in it.
3. Clearance lookup from tiles.
4. Array texture and `fieldAt` in the three shaders.
5. Ground tiles and the plain land between them.
6. The smaller water mesh.

**Done when** clearance, trees and routes match the baseline exactly, screenshots show no visible difference, memory has fallen by
about 40 MB, and it runs on a phone.

### Phase 3: remove the other rectangle assumptions

The limit line, minimap window, stub, birdsong, and hiding groups beyond the haze. Then remove `bounds`, `width` and `depth` from
what `world` exposes, so that nothing new can depend on them.

**Done when** searching `src/` for `world.bounds` finds nothing, and the baseline still matches.

### Phase 4: map data for new reaches

Extend `tools/build_map_data.py`, writing one file for each reach.

- **Read islands.** OpenStreetMap holds them as inner rings of the river, relation `318374`, and the tool only reads the outer line.
  As it stands, Eel Pie Island would come out as open water. (Swan Island is already missing from today's distant view.)
- **Mark the cuts** where a reach's outline is only cut off, so that they are not taken for banks.
- **Take named landmarks at any distance.** Ham House is 201 m from the river, beyond the tool's 150 m limit.
- **Refuse bad data:** stop if a boundary cuts the river more than once, an island crosses one, or a building appears twice.

Also check how islands are treated in the scene: bank tracing works out which side is land from the direction of the outline, and it
is the other way round for an island.

**Done when** `src/map-data.js` is byte for byte the same, and the new files draw correctly on the minimap.

### Phase 5: Radnor reach

First, because it is the smallest real test of everything: one island, a long bend, few landmarks.

- Water, banks, trees, ordinary buildings, 16 piers, and Swan Island with its bridge.
- The current solved through the new reach, and its join with `weir`.
- Move the limit line, stub and traffic's vanishing point.
- Ham Lake lies behind the trees. Paint it on the ground; it is not for boats.

**Done when** the boat can go past Swan Island (and behind it, if the channel and its bridge leave room), clearance on the water changes by less than 0.5 m across the join, and there
is no visible line there.

### Phase 6: Eel Pie reach

The biggest piece of modelling, so build it in layers that can each go live:

1. **Shape:** both channels, island banks, Twickenham's embankment, ordinary buildings, trees. The boat can go all round the island.
2. **Landmarks:** the arched footbridge, Twickenham Rowing Club, Richmond Yacht Club and the boatyards.
3. **Character:** moored boats, slipways, sheds and clutter.

The island has 45 mapped buildings. **None has a number of storeys**, and 41 say only "building", so heights and looks must come from
photographs. The Twickenham side is much better mapped. Build the sheds and cottages from a small set of variations in
`src/building-kit.js`, not one by one, and draw repeated items as instances.

**Done when** there is a way through both channels for the lifeboat, and the reach is within the budget below.

### Phase 7: Ham House reach

- Ham House as its own module, `src/ham-house.js`: the river front in full, the other sides simply.
- Its forecourt, avenue and grounds, using `extraGround`.
- Orleans House's Octagon on the opposite bank, and the ferry landings.
- New entries in the Go to menu, and trackside cameras.
- Check the view from the water early, with plain blocks. The house is 200 m back behind trees, so what can be seen, and from where,
  decides how much detail is worth building.

**Done when** the house can be seen from the river as it can in photographs, and the limit line is at the end of the reach.

### Phase 8: measure and decide on streaming

Proposed budget for each new reach:

| | Limit |
| --- | --- |
| Geometry | 25 MB, one copy |
| Textures, apart from tiles | 20 MB |
| Draw calls added when it fills the view | 60 |

Measure on the phone used in phase 0. If it still runs well, carry on to Petersham. If it runs short of memory or takes much longer to
load, build streaming first: load a reach's file and scenery about 1200 m away, and free it once well past that.

### Later: to Richmond Lock

The method is the same, with three new problems:

- **Hills.** The ground is flat everywhere at 2.7 m. Richmond Hill needs either ground heights or a painted backdrop.
- **Buildings.** There are about 516 within 150 m of the river, nearly twice as many as in the three reaches to Ham House together.
- **The lock.** Stop on its upstream side. The river below it is at a different level, and tides are not modelled.

## Checks

| Check | How | Phases |
| --- | --- | --- |
| Clearance, trees, boats and routes unchanged | `tools/world-check.html` | 1 to 7, for `weir` |
| Clearance is continuous across joins | Same page, sampling both sides | 2, 5 to 7 |
| CPU and GPU agree on clearance and current | Read `fieldAt` back at random points | 2, 5 |
| Every place in the menu is afloat | Same page | 3, 5 to 7 |
| No seams in ground, water or wakes | Screenshots at tile corners, low and high | 2, 5 to 7 |
| The boat cannot leave the map | Drive at the limit line at full speed from several angles | 3, 5 to 7 |
| The autopilot completes a lap | Run it fast-forwarded | 2, 3, 5 |
| Memory, draw calls, load time | Same method as phase 0 | All |

## Risks

| Risk | What to do |
| --- | --- |
| Today's trees and buildings reshuffle | Leave `src/map-data.js` and the order of random draws alone; check against the baseline |
| Array textures misbehave on a phone | Try a small page on real phones before starting phase 2. Fallback: one clearance texture that follows the boat |
| Seams between ground tiles far away, where textures shrink | Wider border; blend towards the plain grass colour with distance |
| Slower start | Work out one reach at a time; move the distance transform to a worker |
| Eel Pie grows without end | Its three layers, and the budget |
| Scenery memory outgrows what tiles save | Phase 8, before going past Ham House |

## Decisions

- **WebGL 2 is required**, with a clear message for browsers without it.
- **Target:** the latest flagship phones. The budget in phase 8 is a guide, not a gate.
- **Automated checks** use the dependency-free page described in phase 0.

Still open:

- **Photographs.** Eel Pie and Ham House both need reference pictures taken from the water.
