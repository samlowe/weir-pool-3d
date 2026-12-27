/* Richmond Riverside below the bridge. Frontages, moorings and planting are estimated from river-level photographs. */
WeirPool.reachDesigns["richmond-riverside"] = (() => {
  const reach = WeirPool.reaches.find("richmond-riverside");
  if (!reach) return undefined;
  const { util, world } = WeirPool;
  const { ground } = world.LEVELS;
  const quay = [
    [922, -3092],
    [886, -3131],
    [840, -3180],
    [806, -3199],
    [792, -3204],
    [733, -3241],
    [658, -3278],
  ];
  const { walk, listParts } = WeirPool.richmondLock;
  const decks = WeirPool.richmondCrossings.all.map(({ plot }) => plot);
  const towpath = [[658, -3278], [540, -3335.7], [489.4, -3366.2], [414.9, -3423], [280, -3581], [200, -3661]];
  const clear = [...quay, [677, -3326], [833, -3245], [956, -3125]];

  /** Build a row of houses seen across the promenade, with the street rising behind a grass terrace. */
  function buildFront() {
    const kit = WeirPool.createBuildingKit({ name: "richmond-riverside", seed: 3057 });
    const { COLOR, surfaces, addMass, addBar, addOpening, addSlopedRoof, addChimney } = kit;
    const bridge = kit.createFrame([840, -3180], [46, 49]);
    const pier = kit.createFrame([840, -3180], [107, 61]);

    /** Set out the window bays, stone dressings and roof along one section of the street. */
    function house(frame, start, width, inland, floors, paint, style) {
      const end = start + width;
      const eaves = 2 + floors * 3.4;
      const rect = [start, end, inland, inland + 12];
      const wall = kit.wallsOf(frame, rect).front;
      const stone = style === "hall" || style === "stucco";
      addMass(frame, rect, [-0.2, eaves], stone ? surfaces.render : surfaces.brick, paint);
      addSlopedRoof(frame, rect, { eaves, crown: eaves + 2.8, inset: 2.4, color: COLOR.slate });
      addChimney(frame, [start + 1, start + 1.8, inland + 5, inland + 7], [eaves, eaves + 4], {
        pots: 3, color: paint, potColor: COLOR.tile,
      });
      const bays = Math.round(width / 3.35);
      const shop = style === "shop" || style === "pub";
      for (let row = 0; row < floors; row++) {
        const foot = 2 + row * 3.4;
        const glazed = shop && !row;
        if (glazed) addBar(wall, [0, width], [foot, foot + 3.4], [0, 0.16], 0x28535a);
        for (let bay = 0; bay < bays; bay++) {
          const u = ((bay + 0.5) * width) / bays;
          const wide = glazed ? 2.55 : 1.55;
          const arch = style === "hall" && row === floors - 1;
          addOpening(wall, glazed ? "glazing" : arch ? "arch" : "sash",
            [u - wide / 2, foot + 0.48, wide, 2.35], glazed ? 0.2 : 0.05);
          addBar(wall, [u - 0.95, u + 0.95], [foot + 0.3, foot + 0.47], [0, 0.24], COLOR.white);
          if (row === 0 && bay % 2 === 0) {
            const dormer = [start + u - 0.85, start + u + 0.85, inland + 0.6, inland + 3];
            addMass(frame, dormer, [eaves + 0.4, eaves + 2.45], surfaces.render, COLOR.stone);
            addOpening(kit.wallsOf(frame, dormer).front, "dormer", [0.2, 0.2, 1.3, 1.65]);
          }
        }
        if (stone || !row) addBar(wall, [0, width], [foot + 3.23, foot + 3.4], [0, 0.27], COLOR.stone);
      }
      addBar(wall, [-0.15, width + 0.15], [eaves - 0.28, eaves + 0.12], [0, 0.4], COLOR.offWhite);
      if (shop) {
        addBar(wall, [width * 0.26, width * 0.74], [4.35, 4.58], [0, 2.1], 0xb83727);
        if (style === "pub") kit.addSign(wall, [1, 5.6, width - 2, 1], "THE WHITE CROSS", {
          board: "#352e27", ink: "#ffe8b3", font: "bold SIZEpx Georgia",
        });
      }
      if (style === "hall" || style === "shop") {
        const mid = start + width / 2;
        kit.clad(wall, [[width / 2 - 5, eaves], [width / 2 + 5, eaves], [width / 2, eaves + 2.6]],
          surfaces.render, COLOR.stone, 0.23);
        const tower = [mid - 1.25, mid + 1.25, inland + 4, inland + 6.5];
        addMass(frame, tower, [eaves + 2.7, eaves + 5.3], surfaces.render, COLOR.offWhite);
        addOpening(kit.wallsOf(frame, tower).front, "arch", [0.55, 0.25, 1.4, 1.9]);
        addSlopedRoof(frame, tower, { eaves: eaves + 5.3, crown: eaves + 6.7, inset: 1.2, color: COLOR.slate });
      }
    }

    house(bridge, 75, 21, 20, 4, 0xeadbb1, "stucco");
    house(bridge, 62, 13, 21, 3, 0xab6449);
    house(bridge, 30, 32, 22, 4, 0xb16b4f, "shop");
    house(bridge, 19, 11, 23, 3, 0xe5ce9c, "stucco");
    house(pier, -41, 21, 18, 3, 0xf1e8d7, "hall");
    house(pier, -62, 21, 21, 3, 0x9b7c59);
    house(pier, -91, 15, 15, 3, 0xe4dbca, "pub");
    house(pier, -122, 29, 26, 3, 0x956746);
    house(pier, -157, 31, 29, 3, 0xb28e69);
    const gardens = kit.createFrame([703, -3082], [-1, -0.72]);
    house(gardens, -55, 32, 5, 4, 0x9d5440);
    house(gardens, -20, 25, 9, 3, 0xd1ac79);

    for (const [frame, from, to] of [[bridge, 0, 99], [pier, -119, 0]]) {
      addMass(frame, [from, to, 10, 25], [-0.2, 2], surfaces.brick, 0x837864, 0x73934a);
      kit.addRailing(frame, [[from, 10], [to, 10]], 2, COLOR.black);
      for (let step = 0; step < 12; step++)
        addMass(frame, [from + 10, from + 15, 5 + step * 0.42, 10.1],
          [-0.1, (step + 1) / 6], surfaces.plain, COLOR.paving);
    }
    const villas = kit.createFrame([679, -3128], [-1, -0.55]);
    for (const [i, from] of [0, 16, 36, 51, 73, 95, 112, 130].entries()) {
      const eaves = 6.5 + (i % 3);
      const front = 5 + (i % 2) * 3;
      kit.addGabledRange(villas, {
        from, width: 11, front, depth: front + 13, eaves, ridge: eaves + 3.7,
        surface: i % 2 ? surfaces.render : surfaces.brick,
        color: i % 2 ? 0xe0d5c3 : 0x995946, roof: i % 3 ? COLOR.slate : COLOR.tile,
      });
      const face = kit.createWall(villas, [from, front], [from + 11, front]);
      for (const u of [1, 4.4, 7.8]) {
        for (const y of [0.55, 3.85]) addOpening(face, "casement", [u, y, 2.2, 1.9]);
      }
      addOpening(face, "sash", [4.8, eaves + 0.1, 1.4, 1.9]);
    }
    kit.addMeshes();
    return [kit.group];
  }

  /** Tall crowns on the island, with the lower willows hanging over the moorings. */
  function trees() {
    return [
      ["willow", 620, -3232, 7, 13],
      ["shrub", 624, -3231, 4.5, 9],
      ["shrub", 617, -3233, 5, 8],
      ["willow", 556, -3271, 6, 12],
      ["shrub", 553, -3271, 4.5, 8],
      ["shrub", 559, -3270, 4, 9],
      ["willow", 799, -3103, 12, 17],
      ["oak", 783, -3113, 19, 19],
      ["ash", 768, -3127, 17, 16],
      ["willow", 753, -3138, 13, 17],
      ["oak", 736, -3146, 20, 18],
      ["willow", 717, -3161, 14, 15],
      ["oak", 841, -3196, 16, 15],
      ["ash", 854, -3184, 17, 17],
      ["oak", 865, -3173, 15, 15],
      ["ash", 775, -3225, 16, 13],
    ].map(([species, x, z, height, breadth]) =>
      WeirPool.eelPieGreenery.grow([species, x, z, height, breadth, ground - 0.1]),
    );
  }

  /** St Helena Pier, with a sloping gangway down to the floating landing. */
  function pierParts() {
    const parts = [];
    const [gangway, landing] = WeirPool.riversideMoorings.pier;
    for (const stage of [gangway, landing]) {
      const frame = util.frameBetween(...stage.line);
      const rise = stage === gangway ? ground - 0.8 : 0;
      const pitch = Math.atan2(rise, frame.length);
      const length = Math.hypot(frame.length, rise);
      const height = (s) => 0.8 + rise * (1 - s / frame.length);
      const deck = new THREE.BoxGeometry(stage.half * 2, 0.35, length)
        .rotateX(pitch)
        .rotateY(frame.angle)
        .translate(...frame.at(0, height(frame.length / 2) - 0.175, frame.length / 2));
      parts.push({ geometry: deck, color: 0x86725b });
      for (const side of [-1, 1]) {
        const at = (s, h) => frame.at(side * stage.half, height(s) + h, s);
        for (let i = 0; i <= 8; i++) {
          const s = (i * frame.length) / 8;
          if (stage === landing && i % 4 === 0) {
            parts.push({ geometry: util.rodBetween(at(s, -1.1), at(s, 2.1), 0.17), color: 0x372f29 });
          }
          if (stage === gangway) {
            parts.push({ geometry: util.rodBetween(at(s, 0), at(s, 1), 0.055), color: 0xdedfd2 });
          }
        }
        if (stage === gangway)
          for (const h of [0.5, 1])
            parts.push({ geometry: util.rodBetween(at(0, h), at(frame.length, h), 0.055), color: 0xdedfd2 });
      }
    }
    return parts;
  }

  /** Low scrub on the river side and a clipped hedge behind the Richmond walk. */
  function hedges() {
    const random = util.seededRandom(374);
    const plants = [];
    for (let along = 1; along < 175; along += 1.25) {
      for (const out of [1, 8]) {
        const { x, z } = WeirPool.moorings.besideLine(towpath, along, out, 0.2);
        const height = out === 1 ? 0.75 + random() * 0.6 : 2.1;
        plants.push(WeirPool.eelPieGreenery.grow(["shrub", x, z, height, 2.1, ground - 0.15]));
      }
    }
    for (let along = 30; along < 255; along += 15) {
      const { x, z } = WeirPool.moorings.besideLine(walk, along, -10, 0.2);
      plants.push(WeirPool.eelPieGreenery.grow(["ash", x, z, 12 + random() * 5, 12]));
    }
    return plants;
  }

  /** Iron lamp standards along the lower walk. */
  function lamps(line, positions, out) {
    return positions.flatMap((along) => {
      const { x, z } = WeirPool.moorings.besideLine(line, along, out, 0.2);
      const at = (height) => [x, ground + height, z];
      return [
        { geometry: util.rodBetween(at(0), at(4), 0.1), color: 0x24292b },
        { geometry: util.rodBetween(at(4), at(4.7), 0.22, 4, 0.38), color: 0xffedc4 },
        { geometry: util.rodBetween(at(4.7), at(5), 0.48, 4, 0.04), color: 0x24292b },
      ];
    });
  }

  return {
    seed: 1812,
    pieceAt: (x) => (x > 730 ? 0 : x > 520 ? 1 : x > 315 ? 2 : 3),
    isWalledAt: (i, x, z) =>
      util.distanceToPolyline(x, z, walk) < 4 ||
      i > reach.map.cuts.find((cut) => cut.direction === "downstream").edge,
    isWallBuiltAt: () => false,
    isIslandWalledAt: () => false,
    isIslandWallBuiltAt: () => false,
    fitIsland: (outline) => outline,
    isLakeWalledAt: () => false,
    lakeLevel: 1.9,
    fitLake: (outline) => outline,
    isStubWalledAt: () => false,
    isBuiltUp: (x, z) => z < 0.6 * x - 3660,
    groundCuts: [],
    keepClear: [clear, ...decks],
    isInTheWay: ({ x, z }) =>
      util.distanceToPolyline(x, z, towpath) < 9 ||
      util.distanceToPolyline(x, z, walk) < 8 ||
      decks.some((outline) => util.pointInPolygon(x, z, outline)),
    describeCover: ({ line }) => [
      line(quay, "#b8ae9a", 17, "butt"),
      line(towpath.slice(0, 4), "#c7baa3", 14, "butt"),
      line([[425, -3430], [288, -3589], [208, -3669]], "#d1c6ad", 4, "butt"),
      line(walk, "#b8ada0", 12, "butt"),
    ],
    describeBuildings: () => [],
    listPlants: () => [],
    listOvergrowth: () => [...trees(), ...hedges()],
    moorBoats: () => [
      ...WeirPool.cruisers.moor(WeirPool.riversideMoorings.boats),
      WeirPool.houseboats.moor(WeirPool.riversideMoorings.houseboats),
    ],
    buildLandmarks: buildFront,
    listParts: () => [
      ...WeirPool.richmondBoathouses.riversideParts(),
      ...lamps(quay, [9, 29, 49, 69, 89, 109, 141, 165, 190, 215, 241], 3),
      ...lamps(towpath, [12, 37, 62, 87, 112, 137, 162], 6),
      ...pierParts(),
      ...listParts(),
    ],
    promenade: clear,
  };
})();
