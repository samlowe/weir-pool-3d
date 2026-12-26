# Handoff: the river downstream to Ham House

Where the work on `docs/plans/tiled-world.md` stands, for whoever picks it up next. Everything is on the branch `feature/map-tiles`. It
hasn't been merged and there is no pull request.

## Done

| Stretch | State |
| --- | --- |
| Tiles, Radnor, Eel Pie (phases 0 to 6) | Done and tested |
| Cross Deep houses, between Radnor House School and Thames Eyot | Done, from a photo. The white houses nearest the school are placed by eye |
| Thames Eyot, its river wall, balustrade and white pavilion | Done, from three photos. The pavilion is good to about 4 m |
| Small houses on Eel Pie, in place of three wrong blocks of flats | Done. They are invented; only that they are small and separate is known |
| Twickenham bank downstream of the White Swan | Done, from a photo. Good to about 2 m along the bank, 3 to 5 m back from it |
| Ham House reach (phase 7) | Built, with small faults and some checks left. See below |

## Ham House reach

Everything is built and in the game: Ham House, Marble Hill, the Octagon, the car park with its ice cream van, both banks, the slipway and
quay, the ferry's steps, the ferry's headquarters on its barge, and the moored boats.

**Tested on the joined version:** the page loads without errors at the start, Eel Pie and Ham House, and with this reach's data missing;
ten trips home from round Eel Pie and 14 past the ferry without a touch; 108 runs at the quay and slipway from all round at 5, 300 and
600 cumecs, in none of which the boat got into them or stuck; lint, format and types.

**Known faults, all in the look of things:**

- A grey, jagged lump of concrete and a sawtooth grass edge where the cobbles meet the bank upstream of the slipway, at about x 108 to
  111. See `surfaceAt` and `colorAt` in `src/ham-house-slip.js`.
- The ferry's steps: 11 of them against five or six in the photo, because the game's bank is higher. The coping stones look like capsules,
  and a twig of the tree stump crosses the ferry's side.
- Dark blocky patches of bank show below the scrub along Orleans Gardens, and the opening shows less green than the photo.
- There may still be one orange-brown tree behind the ferry's headquarters. It should be green.
- The slipway and bank go over their budget: views there have up to 0.4 million more triangles than before. The butterbur (`THICKETS`)
  and scrub (`SCRUB`, `FERRY_TREES`) are the cheapest to thin.

**Not checked yet:**

- Whether Ham House and Marble Hill can still be seen as well from the river. The new trees at x 288 to 436 may cover Marble Hill's
  opening, and the glimpses of Ham House from x 405 to 420 had already shrunk. The design hook `isInTheWay` can drop trees of chance.
- The bare gap and ramp behind the pontoon (x 401 to 410), close up, and the join with the Eel Pie reach at x 40, on both banks.
- The Belle's course against the old one. The paddleboarders' course on the Ham side has moved out round the quay on purpose. Two boards
  passed 0.2 m apart in a 15 minute run.
- Bank cameras, birds, the ferry among other traffic, joining the autopilot's route from elsewhere, loading without this reach's design,
  and memory.

## What the photos show

The owner's photos are for reference only and are not in the repository, so these are the points to check the work against.

- **Ham slipway and quay:** a long worn concrete platform lies along the river, 4 to 5 m wide, with a thick low kerb on the river side
  that turns the corner at the upstream end; one piece has broken and shifted. On its land side a cobbled ramp slopes gently down,
  heading upstream, round the quay's upstream corner into the water. Muddy grass at the top, then the towpath, a bench, posts and cars.
- **Ham bank:** low. Grass almost to the water, a rounded, broken concrete edge, then short stone pitching nearly hidden by thick mats
  of broad butterbur leaves.
- **Ham ferry landing:** a flight of long shallow concrete steps, parallel to the river, going straight down into it, with a square
  concrete slab at the top, an earth path to the towpath and a long low backless bench. The ferry lies alongside the steps.
- **Twickenham bank opposite the slipway:** no river wall, but for a short, low, pale edging at the upstream end by a golden willow.
  Natural earth and scrub, big trees, an opening in the middle with slender young trees, then tall trees thickly down to the ferry.
- **Behind the ferry's pontoon:** tall, dense trees with leaves right down to the water; willow scrub by the HQ barge; a narrow bare
  gap with a ramp just downstream of it. Keep the opening further down through which Marble Hill House is seen.

## What to do next

1. Work through the faults and checks listed under the Ham House reach above, starting with the sight lines and the grey lump by the
   slipway. Then show the owner pictures of the slipway, ferry steps and banks beside the photos.
2. Ask how the game runs on the owner's phone: load time, stutter, softness. The owner has tried it, but these weren't reported.
3. Phase 8: measure memory, draw calls and load time, and decide whether streaming is needed before going further.
4. Later ideas: sailing dinghies off Twickenham Yacht Club; an outline of the long pale-red building on Richmond Hill on the horizon;
   Petersham and on to Richmond Lock.

## How to check changes

`tools/world-check.html` is in the repository. The scripts that drove it were not kept, but they are short to write again with
Playwright: serve the project, open that page, wait for `worldCheck.ready`, then:

- **Nothing else moved:** save `worldCheck.snapshot()` before a change and give it to `worldCheck.compare()` after it. Only the reach
  being worked on should differ.
- **Trips home:** place the boat with `createDynamics().place()`, call `rejoinRoute()`, then `autopilotStep(1 / 120)` until it is back on
  the route. Count `boat.impact`. All ten starts round Eel Pie, at 5 and 300 cumecs, should get home with none.
- **Past the ferry:** the same from (640, -1950) with river traffic running, starting at different times in the ferry's crossing.
- **The page itself:** load `index.html#fixed&place=eel-pie-bridge&view=chase&sky=afternoon` and look for errors.
- **Lint, format and types:** `./lfc.sh`.

## Good to know

- Each reach draws its plants' looks from one random sequence, so adding or taking away one plant or ordinary building changes all the
  later ones. Give new plants to the reach design's `listAddedPlants`, which has its own sequence. Sink replaced buildings
  underground with `levels: -2` instead of removing them, as `src/radnor-cross-deep.js` does.
- Moored boats are solid. Keep them 5 m from the Belle's course and 2.9 m from the paddlers'.
- Signs have no lettering, boats have no names, and nobody is modelled on a person in a photo.
- Budget used for each piece of scenery: about 6 more draw calls and 0.2 million triangles in any view.
