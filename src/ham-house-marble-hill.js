/*
 * The Twickenham side of the reach past Ham House: Marble Hill House and its lawn, Orleans House's Octagon, and the ferry's floating
 * boathouse, which is only a plain slab so far.
 */
WeirPool.marbleHill = (() => {
  const { boxAt } = WeirPool.util;
  const { tidal: TIDAL } = WeirPool.world.LEVELS;
  const MARBLE_HILL_LAWN = [
    [457, -2151],
    [477, -2160],
    [502, -2127],
    [514, -2106],
    [582, -2090],
    [610, -2041],
    [628, -2020],
    [580, -2018],
    [557, -2003],
    [558, -1985],
    [598, -1992],
    [572, -1973],
    [530, -1955],
    [514, -1982],
    [492, -1984],
    [466, -2030],
    [456, -2076],
  ];

  /** Build the slab that stands in for the floating boathouse. */
  function boathousePart() {
    const { x, z, angle, length, halfBeam } = WeirPool.hamHouseMoorings.BOATHOUSE;
    return {
      geometry: boxAt(halfBeam * 2, 3, length, x, TIDAL + 1.4, z, angle),
      color: 0x5a6b62,
    };
  }

  return {
    /** Ids in OpenStreetMap of the buildings that this file builds in full, which are otherwise plain blocks. */
    builds: [],
    keepClear: [MARBLE_HILL_LAWN],
    groundCuts: [],
    isBankBuiltAt: () => false,
    listOvergrowth: () => [],
    listPlants: () => [],
    describeCover: ({ area }) => [area(MARBLE_HILL_LAWN, "#7d9a4a")],
    listParts: () => [boathousePart()],
    buildLandmarks: () => [],
  };
})();
