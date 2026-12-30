# Improvement ideas

Sizes are rough and relative.

| # | Idea | Size | Status |
| --- | --- | --- | --- |
| 1 | Place the boat at a location | Medium | Built |
| 2 | Link previews and favicon | Small | Built |
| 3 | Richer sound | Small | Built |
| 4 | Gamepad support | Small | Not planned |
| 5 | Photo mode | Small to medium | Not planned |
| 6 | Place labels | Small to medium | Idea, can share its places with 1 |
| 7 | Other river users and wildlife | Large | Built |
| 8 | Time of day and weather | Medium to large | First version built; rain and night to come |
| 9 | Tide and river flow | Large | River flow built; tide to come |
| 10 | Smoke tests | Small to medium | Idea |
| 11 | Performance check | Small to medium | Built (see [performance review](../reviews/performance-architecture-review.md) and [Phases 1–3](done/phase-3-performance.md)) |
| 12 | Rescue mission | Large | Parked |
| 13 | Time trial | Medium | Parked |
| 14 | Boat handling exercises | Medium | Parked |
| 15 | Extend downstream to Ham House | Very large | Built (extended to Richmond Riverside; see [tiled world](done/tiled-world.md)) |

## 1. Place the boat at a location

Move the boat to a latitude and longitude, either from a menu of named places or from the page address. With no location
in the address, the boat starts where it does now.

### In the page

A "Go to" menu beside the View menu, with places such as:

| Place | Approximate latitude, longitude |
| --- | --- |
| Usual start | 51.42999, -0.32150 |
| Under the suspension footbridge (middle of the open channel) | 51.43010, -0.32201 |
| End of the Ferry Road public slipway, by the Boathouse | 51.42998, -0.32219 |
| Just beyond the end of the lifeboat station slipway | 51.43141, -0.32552 |
| Launch: on the trailer at the lifeboat station, then pushed in by the tractor | set by the slipway, in `src/launch.js` |
| Just outside the barge lock's open gates, facing in | 51.432476, -0.325673 |
| JH (Boat handling), facing the gap between the pontoons | 51.433603, -0.327979 |
| Mallard Place, off the pontoon and facing the houses | 51.436610, -0.328688 |

These are the positions as built, in `src/places.js`. The foot of the lifeboat slipway counts as a bank in the collision
code, so the boat sits just beyond it.

### In the address

The existing options follow a `#`, for example `#view=helm&skip=30`. New ones would join them:

- `#place=footbridge`: a named place
- `#lat=51.43023&lon=-0.32194`: any coordinates
- `&heading=310`: optional compass bearing, in degrees

The same options also work after a `?`, for example `?place=jh&view=chase`. If both are used, the `#` wins.

### How it would work

- **Coordinates:** `tools/build_map_data.py` already projects latitude and longitude to the scene's metres, from an
  origin of 51.43, -0.32. The app needs the same conversion and its inverse. The origin and scale should be written into
  `src/map-data.js` by the tool, so that the two cannot drift apart.
- **Placing:** `placeOnRoute` in `src/dynamics.js` already resets the boat's whole state, but only at a point on the
  autopilot's route. Split out a general "place at x, z, heading" function for both to use.
- **Unsafe positions:** the boat must not appear on land, in a pontoon or on the weir. Use the collision code's `room`
  check to move it to the nearest clear water. Ignore invalid coordinates, or any far outside the playable river, and use
  the usual start.
- **Effects:** the wake simulation sweeps the boat between its last two positions, so a long jump would draw a wake
  across the river. Placing the boat must reset that position, and the spray should be checked for the same problem. The
  camera should cut to the new position, not glide there.

### Behaviour

- **Who has the helm on arrival?** The boat arrives stationary with the player at the helm. Otherwise the
  autopilot would drive it straight off. The Autopilot button still hands it back.
- **What does R do afterwards?** Keep today's behaviour, returning to the nearest point on the route.
- **How does it combine with `skip`?** `skip` runs the autopilot forward, so it would move the boat away from the chosen
  place. A location takes priority and `skip` is ignored.

## Quick wins

### 2. Link previews and favicon

A description, social preview image and favicon, so shared links do not look bare.

### 3. Richer sound

Includes:

- hull slaps and bumps, generated in code
- engine, wash and weir panned left or right relative to the camera
- an engine that sounds like the real boat's two-stroke, with a rougher idle and revs that flare when the propeller loses
  its grip
- birdsong from one or two recordings whose licence allows them to be redistributed

### 4. Gamepad support

Not planned.

Throttle and steering are already analogue for the touch sliders, so a gamepad should fit the same path.

### 5. Photo mode

Not planned.

A free camera while paused, saving an image, and a link that restores the exact position and view. The link can reuse the
location options from idea 1.

### 6. Place labels

Optional names and short facts for the weir, locks, footbridge and Anglers, making it a virtual tour too. One list of
places could serve both these labels and the "Go to" menu.

## Bringing the river to life

### 7. Other river users and wildlife

Rowers and the Yarmouth Belle appear in daylight and good weather, which includes overcast. Paddleboarders
appear only when it is sunny. Birds and the seal can appear in any condition.

- **Swans and ducks:** small groups near the banks that paddle away as the lifeboat approaches. Ducks may take off if it
  comes in fast.
- **Seal:** they do occasionally come this far up the Thames. After about 15 seconds with the lifeboat below 3 knots,
  there is a chance that a head surfaces about 9 to 16 m off one side, in view of the camera. It looks around, watches the
  boat, then dives. It dives at once if the boat speeds up or turns towards it, and then stays away for several minutes.
  It must never be close enough to be hit.
- **Rowers:** an eight or a four, and a sculler, with a coach's launch following. They stay below the locks, away from the
  weir.
- **Paddleboarders:** an occasional pair, close to the bank. They wobble in the lifeboat's wash and drop to their knees if
  it is big.
- **Yarmouth Belle:** an occasional visit by the local passenger boat run by [Turks](https://www.turks.co.uk/). It comes
  in from the edge of the modelled river, enters a lock and disappears there once nobody can see it. It can also do the
  reverse, coming out of the lock and leaving at the edge. Turning round below the locks and going back the way it came
  is the fallback, switched on by `BELLE_ENTERS_LOCK` in `src/river-traffic.js`. It never goes under the footbridge.
- **Inside of the locks (built):** the launch lock and the barge lock need walls that go down to the tidal water level, for the
  Yarmouth Belle to enter. Keep it simple: plain weathered walls, a few ladders and chains, and gates. The gates at the
  upstream end always stay shut. [Photo from the water](https://teddingtontown.co.uk/wp-content/uploads/2023/08/boat2-600x430.jpg).
- **Autopilot:** it slows down and gives other river users room, instead of passing them at full speed.
- **Player at the helm:** other craft hold their position or turn aside, and a collision is a soft bump. Nobody is hurt.

Yarmouth Belle facts, from the [National Historic Ships register](https://www.nationalhistoricships.org.uk/register/2104/yarmouth-belle):
25 m long, 6 m in the beam, built in 1892, with dummy paddle wheels and funnel. Photos:
[Turks](https://www.turks.co.uk/_webedit/cached-images/432-0-0-2-10000-9996-768.jpg),
[National Historic Ships](https://www.nationalhistoricships.org.uk/sites/default/files/data/nrhv/vessels/2104_YARMOUTHBELLE_1.jpg).
They are for reference only and must not be copied into the project.

#### Shared design

Each part is a new file in `src/`, so that they can be built side by side.

- **Models** share the lifeboat's axes: metres, +Z forward, +X to port, +Y up, with the origin amidships on the waterline.
  A mover sets `root.position` and `root.rotation` (order `YXZ`, `rotation.y` as the heading); the model's own `animate`
  only moves its parts.
- **Merged geometry and few materials**, as in the existing models. All of this has to run on phones.
- **Ripples from the lifeboat exist only on the graphics card**, so the wash that rocks other craft is estimated from the
  lifeboat's recent track and speed.
- **Wakes (built):** the simulation in `src/water.js` covers a 320 m square that moves with the lifeboat, so there is a wake
  wherever it can drive. `advanceWake(boat, dt, craft)` also draws gentle wakes for other craft inside the square.
- **Shoreline froth (built)** now runs along the whole river.

| File | Provides |
| --- | --- |
| `src/yarmouth-belle.js` | `WeirPool.createYarmouthBelle()` returns `{ root, animate({ time, dt, speed }) }` |
| `src/rowing-boats.js` | `WeirPool.createRowingBoat({ seats, isSculling, colors })` returns `{ root, animate({ time, dt, speed, effort }) }`; `WeirPool.createCoachLaunch()` returns `{ root, animate({ time, dt, speed }) }` |
| `src/paddleboarders.js` | `WeirPool.createPaddleboarder({ colors })` returns `{ root, animate({ time, dt, speed, wobble, isKneeling }) }` |
| `src/wildlife.js` | `WeirPool.createWildlife()` returns `{ group, update({ time, dt, boat, camera, craft }) }`; its models are in `src/wildlife-models.js` |
| `src/river-traffic.js` | `WeirPool.createRiverTraffic(fleet)` moves the craft: routes, visits, avoidance and wash |

#### Order of work

1. **Built:** models, wildlife and movement, as separate new files, with the inside of the locks alongside them.
2. **Built:** join them to the page and frame loop, slow the autopilot, start it gently from tight
   places such as the lifeboat slipway, add collisions and wakes, and make R reset the wake and cut the camera.

### 8. Time of day and weather

A "Conditions" menu of set conditions, with an address option such as `#sky=golden-hour`. Today's look stays the default.

1. **Adjustable light:** the sun's direction and colour, sky, haze, exposure and reflections are fixed at start-up in
   `src/sky.js` and shared with `src/water.js` and `src/spray.js`. Make them changeable first, with no visible change to
   today's look.
2. **Golden hour and overcast**
3. **Rain:** falling rain, rings on the water and a matching sound
4. **Night:** navigation lights, lit windows, street lamps and a searchlight. The hardest, so last.

Steps 1 and 2 are the first version, and are built. Each condition also says whether it counts as daylight and good weather, which decides
whether idea 7's rowers, paddleboarders and Yarmouth Belle appear.

### 9. Tide and river flow

High or low water, and calm or flood conditions, changing the weir's roar and the current. Water levels are probably
built into a lot of the geometry, which is why this is large.

The beach under the footbridge (`src/footbridge-beach.js`) is ready for it: one height field from the bank to the river bed,
rising about 17 cm a metre. Its wet edge, strandlines and shallows are worked out from today's fixed level when the page
loads, so those would have to follow the tide, as would the line where the lifeboat grounds.

### Smaller additions

- **People on the footbridge:** six animated people in place of the three simple figures. Heads follow the lifeboat,
  everyone waves in their own way as it comes near and passes under, and one walks to and fro, stopping to wave. Built.
- **Teddington Obelisk:** the boundary stone on the Ham bank at 51.4342392, -0.3274285, from OpenStreetMap, about 80 m
  downstream of the boat handling pontoons. Built. Its height is estimated, and sources differ on its date (1900 or 1909).

## Under the bonnet

### 10. Smoke tests

There are no automated tests. Useful first checks: the scene loads without errors, every view renders, and the autopilot
completes a lap without getting stuck. Browser tests would probably need a new development dependency.

### 11. Performance check

Built. Profiled in [performance-review.md](../reviews/performance-review.md) and [performance-architecture-review.md](../reviews/performance-architecture-review.md), and addressed across [Phase 1](done/phase-1-performance.md), [Phase 2](done/phase-2-performance.md) (tiered adaptive quality, foliage LOD, simplified reflections), and [Phase 3](done/phase-3-performance.md) (reach streaming, pre-baked fields, worker builds).

## Parked: missions and games

Left for now.

### 12. Rescue mission

A first version:

1. **Start:** a "Start a shout" button puts the player at the helm just off the slipway, with the casualty marked on the
   minimap. Free driving and autopilot stay as they are.
2. **Find:** one capsized kayaker, placed at random from a few safe spots. The current makes those nearer the weir harder.
3. **Pick up:** come alongside at under about 2 knots and hold there for a few seconds. Arriving too fast means going
   round again.
4. **Return:** bring them back to the slipway, then show the time and a rating for boat handling.

Launching with the tractor is built, as Launch in the "Go to" menu, and could begin the mission. Recovering the boat onto the
trailer is left out at first.

Possible approach:

- **Tone:** calm and realistic, rewarding good handling over speed.
- **Failure:** none, just a lower rating. A casualty who can be lost feels wrong for the subject.
- **Casualty movement:** a slow drift with the current. Keeping them still is simpler.

Idea 1 would provide the starting position. Later versions could add variety through river users and weather.

### 13. Time trial

Buoy gates around the autopilot's route, with a best time saved locally and a ghost boat to race.

### 14. Boat handling exercises

Use the test pontoons for coming alongside, holding station or figures of eight, scored on control rather than speed.

## Order

Ideas 1, 2, 3, 7, 11 and 15, and the first version of 8, are built and live at https://weirpool.stream. So are the tractor launch, boats
entering the locks, the river all the way down to Richmond Riverside (with reach streaming), the footbridge beach and a faster start. Order for the rest:

1. Rain, then night (8)
2. Tide (9)

Place labels (6) and smoke tests (10) can fit in anywhere.
