/*
 * Manifest of lazy-loaded scripts and per-reach pre-baked field payloads for every lower reach.
 * Declares explicit cross-reach dependencies and main-thread animated actors so reaches can load in any order.
 */
WeirPool.SHARED_SCENERY_SCRIPTS = [
  "src/shaped-banks.js",
  "src/car-models.js",
  "src/standing-fowl.js",
  "src/eel-pie-greenery.js",
];

WeirPool.REACH_MANIFEST = {
  radnor: {
    bakedField: "src/baked-fields/radnor.js",
    deps: [],
    scripts: [
      "src/radnor-school.js",
      "src/radnor-school-grounds.js",
      "src/radnor-villa.js",
      "src/radnor-cross-deep.js",
      "src/radnor-cross-deep-waterside.js",
      "src/radnor-landmarks.js",
      "src/mariners-entrance.js",
      "src/swan-island-yard.js",
      "src/radnor-gardens-bank.js",
      "src/radnor.js",
    ],
    mainThreadActors: [],
  },
  "eel-pie": {
    bakedField: "src/baked-fields/eel-pie.js",
    deps: ["src/radnor-cross-deep.js", "src/mariners-entrance.js", "src/swan-island-yard.js"],
    scripts: [
      "src/eel-pie-boathouses.js",
      "src/eel-pie-clubs.js",
      "src/eel-pie-pubs.js",
      "src/eel-pie-church-lane.js",
      "src/eel-pie-wharf.js",
      "src/eel-pie-ham-side.js",
      "src/eel-pie-slipway.js",
      "src/eel-pie-embankment.js",
      "src/eel-pie-riverside.js",
      "src/eel-pie-landmarks.js",
      "src/eel-pie.js",
    ],
    mainThreadActors: [],
  },
  "ham-house": {
    bakedField: "src/baked-fields/ham-house.js",
    deps: [],
    scripts: [
      "src/ham-house-front.js",
      "src/ham-house-estate.js",
      "src/ham-house-villa.js",
      "src/ham-house-octagon.js",
      "src/ham-house-boathouse.js",
      "src/ham-house-marble-hill.js",
      "src/ham-house-slip.js",
      "src/ham-house-ice-cream-van.js",
      "src/ham-house-bank.js",
      "src/ham-house-ferry-steps.js",
      "src/ham-house-car-park.js",
      "src/ham-house-gardens-bank.js",
      "src/ham-house.js",
    ],
    mainThreadActors: [],
  },
  petersham: {
    bakedField: "src/baked-fields/petersham.js",
    deps: [
      "src/ham-house-marble-hill.js",
      "src/ham-house-slip.js",
      "src/ham-house-ice-cream-van.js",
      "src/map-data/richmond-hill.js",
      "src/richmond-hill.js",
    ],
    scripts: [
      "src/river-lane-bank.js",
      "src/river-lane.js",
      "src/petersham-coffee.js",
      "src/petersham-meadows.js",
      "src/petersham.js",
    ],
    mainThreadActors: [],
  },
  richmond: {
    bakedField: "src/baked-fields/richmond.js",
    deps: [
      "src/map-data/richmond-hill.js",
      "src/richmond-hill.js",
      "src/richmond-draw-dock.js",
      "src/richmond-waterfront.js",
      "src/richmond-boathouses.js",
      "src/richmond-approaches.js",
      "src/richmond-lock.js",
      "src/richmond-cholmondeley.js",
      "src/richmond-riverside.js",
    ],
    scripts: [
      "src/star-and-garter.js",
      "src/richmond-bridge.js",
      "src/richmond-tower-house.js",
      "src/richmond.js",
    ],
    mainThreadActors: [
      "src/richmond-bridge-people.js",
      "src/richmond-canoe-club.js",
      "src/richmond-bus.js",
    ],
  },
  "richmond-riverside": {
    bakedField: "src/baked-fields/richmond-riverside.js",
    deps: [
      "src/map-data/richmond-hill.js",
      "src/richmond-hill.js",
      "src/richmond-draw-dock.js",
      "src/richmond-waterfront.js",
      "src/richmond-boathouses.js",
    ],
    scripts: [
      "src/richmond-approaches.js",
      "src/richmond-lock.js",
      "src/richmond-cholmondeley.js",
      "src/richmond-riverside.js",
    ],
    mainThreadActors: [],
  },
};
