/*
 * The boats moored above Hammerton's Ferry: a row of small ones along the river side of the pontoon off Orleans Gardens, as seen in a
 * photograph from the ferry's landing on the Ham side, and the ferry's floating boathouse behind its own pontoon. How many there are and
 * their lengths are judged by eye. This is loaded before the world is built, so that they can stand in the way of others.
 */
WeirPool.hamHouseMoorings = (() => {
  const { CRUISER_HALF_BEAM, besideLine, outlineOf } = WeirPool.moorings;
  /** The pontoon off Orleans Gardens, from its upstream end, as in OpenStreetMap. */
  const PONTOON = [
    [299.7, -1854.6],
    [329.9, -1864.9],
    [334.6, -1866.4],
    [364.9, -1876.3],
  ];
  const PONTOON_HALF = 0.9;
  const FENDER = 0.2;
  const LENGTH = 4.6;
  /** Metres along the pontoon from one boat's upstream end to the next, and the first one's. Below the last the ferry needs room to turn. */
  const ROW = { count: 10, first: 1, spacing: 5.3 };
  const BOATHOUSE = { x: 379, z: -1902, angle: 1.31, length: 19.5, halfBeam: 2.6 };

  const boats = Array.from({ length: ROW.count }, (_, i) => {
    const out = PONTOON_HALF + FENDER + LENGTH * CRUISER_HALF_BEAM;
    const place = besideLine(PONTOON, ROW.first + i * ROW.spacing, out, LENGTH);
    return { ...place, angle: place.angle + Math.PI, style: i % 3 ? 0 : 4 };
  });

  /** Draw them in black on a sheet from src/clearance-field.js. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    for (const outline of [
      ...boats.map((boat) => outlineOf(boat, boat.length * CRUISER_HALF_BEAM)),
      outlineOf(BOATHOUSE, BOATHOUSE.halfBeam),
    ]) {
      trace(outline);
      context.fill();
    }
  }

  return { boats, BOATHOUSE, draw };
})();
