/*
 * The Ham bank of the reach past Ham House: the car park and its slipway, the towpath, and the bank about the ferry's landing. The slipway
 * is only a plain ramp so far.
 */
WeirPool.hamHouseCarPark = (() => {
  const { ground: GROUND, tidal: TIDAL } = WeirPool.world.LEVELS;
  const CAR_PARK = [
    [81, -1722],
    [152, -1727],
    [165, -1688],
    [128, -1680],
    [116, -1675],
    [83, -1689],
  ];
  const SLIPWAY = { x: 115.5, z: -1742.2, width: 6 };
  const SLIPWAY_APPROACH = [
    [110, -1746],
    [122, -1746],
    [122, -1733],
    [110, -1733],
  ];
  const HAM_LANDING = [
    [456, -1828],
    [465, -1831],
    [468, -1820],
    [460, -1817],
  ];

  /** Build the slipway as a ramp on top of the bank, which goes on down under the water. */
  function slipwayPart() {
    const { x, z, width } = SLIPWAY;
    const profile = [
      [6, TIDAL - 1.6],
      [6, TIDAL - 0.9],
      [-2.7, GROUND + 0.16],
      [-5, GROUND + 0.09],
      [-5, GROUND - 0.4],
      [-2, GROUND - 1.5],
    ].map(([out, y]) => new THREE.Vector2(out, y));
    const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(profile), {
      depth: width,
      bevelEnabled: false,
    })
      .rotateY(Math.PI / 2)
      .translate(x - width / 2, 0, z);
    return { geometry, color: 0xa9a294 };
  }

  return {
    /** Ids in OpenStreetMap of the buildings that this file builds in full, which are otherwise plain blocks. */
    builds: [],
    keepClear: [CAR_PARK, SLIPWAY_APPROACH, HAM_LANDING],
    groundCuts: [],
    isBankBuiltAt: () => false,
    listOvergrowth: () => [],
    /** The tree beside the Ham landing in the photograph, just upstream of the jetty. */
    listPlants: () => [
      { species: "ash", x: 453.5, z: -1821.4, y: GROUND - 0.4, height: 10, breadth: 8 },
    ],
    describeCover: ({ area }) => [area(CAR_PARK, "#a39a86"), area(SLIPWAY_APPROACH, "#a9a294")],
    listParts: () => [slipwayPart()],
    buildLandmarks: () => [],
  };
})();
