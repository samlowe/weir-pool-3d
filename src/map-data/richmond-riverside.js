// Mapped banks and islands © OpenStreetMap contributors, ODbL. The lock approach is sketched from photos.
WeirPool.REACH_DATA["richmond-riverside"] = (() => {
  const previous = WeirPool.REACH_DATA.richmond?.stub;
  if (!previous) return undefined;
  const shore = WeirPool.util.toPoints(previous.water);
  const upstream = previous.cuts.find((cut) => cut.direction === "upstream");
  const downstream = previous.cuts.find((cut) => cut.direction === "downstream");
  const left = [40, -3672];
  const right = [40, -3834];
  const near = [...shore.slice(0, downstream.edge + 1), [156, -3545], [87, -3614], left];
  const water = [
    ...near, right, [110, -3748], [200, -3661], [280, -3581],
    ...shore.slice(downstream.edge + 6),
  ];
  return {
    bounds: { minX: 40, maxX: 840, minZ: -3900, maxZ: -2940 },
    water: water.flat(),
    cuts: [
      { ...upstream, edge: water.length - 1 },
      { ...downstream, edge: near.length - 1, points: [...left, ...right] },
    ],
    islands: previous.islands,
    centreLine: [
      840, -3110, 800, -3140, 750, -3171, 700, -3207, 650, -3243, 580, -3287,
      520, -3306, 453, -3338, 399, -3382, 340, -3429, 270, -3509, 197, -3582, 40, -3753,
    ],
    piers: [],
    woods: [],
    paths: WeirPool.RICHMOND_TOWN?.paths ?? [],
    lakes: [],
    bridges: [],
    buildings: WeirPool.RICHMOND_TOWN?.buildings ?? [],
    stub: {
      water: [...left, -40, -3770, -95, -3890, -108, -4010, -5, -4010, 6, -3910, ...right],
      islands: [],
      cuts: [
        { ...upstream, neighbour: "richmond-riverside", edge: 6, points: [...right, ...left] },
        { direction: "downstream", side: "north", neighbour: null, edge: 3, points: [-108, -4010, -5, -4010] },
      ],
    },
  };
})();
