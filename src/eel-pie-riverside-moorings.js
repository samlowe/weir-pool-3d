/*
 * The boats that lie along the Twickenham bank past the White Swan, below Eel Pie Island, after a photograph taken from mid-river: an
 * orange workboat with its tender by the dinghies' deck, a long boat under a green cover, and a dark blue cruiser at the last landing
 * stage. The stages are mapped, and the boats were set against them by eye. This is loaded before the world is built, so that they can
 * stand in the way of others.
 */
WeirPool.eelPieRiversideMoorings = (() => {
  const { besideLine, outlineOf } = WeirPool.moorings;
  /** Half the width of a mapped landing stage, and metres between it and a boat. */
  const [STAGE_HALF, FENDER] = [0.9, 0.3];
  /** The three landing stages past the lawn, each running downstream. */
  const STAGES = {
    deck: [
      [-7.3, -1832.2],
      [-0.5, -1831],
    ],
    garden: [
      [1.5, -1829.4],
      [8.6, -1828.6],
    ],
    cruiser: [
      [14.8, -1827.3],
      [23.7, -1826.5],
    ],
  };

  /** Lay a boat along the outside of a stage with its bow upstream, by metres along it to its lower end, its length and its beam. */
  function alongside(stage, along, length, beam) {
    const place = besideLine(STAGES[stage], along, STAGE_HALF + FENDER + beam / 2, length);
    return { ...place, angle: place.angle + Math.PI, beam };
  }

  const workboat = alongside("deck", 2, 5.8, 2.1);
  const tender = alongside("deck", -1.4, 2.6, 1.2);
  const covered = alongside("garden", 0.8, 7.8, 1.9);
  const cruiser = alongside("cruiser", 0.4, 10, 3);

  /** Draw the boats as obstacles on a sheet from src/clearance-field.js. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    for (const boat of [workboat, tender, covered, cruiser]) {
      trace(outlineOf(boat, boat.beam / 2));
      context.fill();
    }
  }

  return { workboat, tender, covered, cruiser, draw };
})();
