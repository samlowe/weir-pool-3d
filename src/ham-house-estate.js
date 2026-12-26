/*
 * Ham House and its grounds: the house at the end of its drive, its forecourt and gates, and the trees along the drive.
 */
WeirPool.hamHouseEstate = (() => {
  const DRIVE = [
    [313, -1787],
    [323, -1768],
    [330, -1750],
    [364, -1675],
    [376, -1648],
    [394, -1656],
    [381, -1674],
    [357, -1726],
    [348, -1771],
    [340, -1794],
  ];
  const FORECOURT = [
    [379, -1637],
    [408, -1650],
    [427, -1597],
    [391, -1583],
  ];

  return {
    /** Ids in OpenStreetMap of the buildings that this file builds in full, which are otherwise plain blocks. */
    builds: [],
    keepClear: [DRIVE, FORECOURT],
    groundCuts: [],
    isBankBuiltAt: () => false,
    listOvergrowth: () => [],
    listPlants: () => [],
    describeCover: ({ area }) => [area(FORECOURT, "#b7a988")],
    listParts: () => [],
    buildLandmarks: () => [],
  };
})();
