/*
 * The Surrey bank from Friars Lane to the railway bridge: Asgill House, the white gazebo, the garden walls and hedges behind
 * Cholmondeley Walk, and the planted bank in front of it, which carries on below the towpath to near the lock. Places are from
 * OpenStreetMap; the looks and heights are judged from photographs taken from the river and from above.
 */
WeirPool.richmondCholmondeley = (() => {
  const { util, world } = WeirPool;
  const { ground } = world.LEVELS;
  const data = WeirPool.RICHMOND_TOWN;
  const ASGILL_ID = "43632975";
  const GAZEBO_ID = "327813089";
  /** Cholmondeley Walk as mapped, from Friars Lane to the railway bridge. */
  const walk = [
    [749.5, -3244.6],
    [735.9, -3253.8],
    [584.6, -3331.1],
    [538.6, -3350.9],
    [515.4, -3365],
    [506, -3370.8],
  ];
  /** The water's edge along it, running upstream. */
  const edge = [
    [489.4, -3366.2],
    [540, -3335.7],
    [733.2, -3241.3],
  ];
  /** The water's edge below the towpath, from near the lock to where the walk's begins. */
  const towpathEdge = [[285, -3575.6], [415, -3423], edge[0]];
  /** The stretch of x that the gardens' walls and hedges are built over. */
  const BANK = { from: 485, to: 745 };
  /** Where the steps go down to the water below Asgill House. */
  const STEPS = [525, -3344.7];
  /** Which way is downstream along the river front of the house and the gazebo, seen from the water. */
  const DOWNSTREAM = [0.877, 0.481];
  const STONE = 0xc7b48d;
  const DRESSING = 0xd9cba8;
  const RUSTICATION = 0xa9976f;
  const GLASS = 0x2b3538;
  const LEAD = 0x6d7176;
  const BRICK = 0x9a624a;
  const WHITE = 0xf0eee4;

  /** Set a sash window into a wall, with a sill, and a round head over it if asked. */
  function window(kit, wall, [middle, foot, width, height], isArched = false) {
    const { surfaces } = kit;
    if (isArched) {
      kit.clad(
        wall,
        kit.archOf(middle, foot, width + 0.36, height + 0.2),
        surfaces.render,
        DRESSING,
        0.03,
      );
      kit.clad(wall, kit.archOf(middle, foot, width, height), surfaces.plain, WHITE, 0.05);
    } else {
      kit.addBar(
        wall,
        [middle - width / 2 - 0.14, middle + width / 2 + 0.14],
        [foot - 0.05, foot + height + 0.14],
        [0, 0.06],
        DRESSING,
      );
    }
    const glazed = isArched ? height - width / 2 : height;
    kit.addOpening(wall, "sash", [middle - width / 2, foot, width, glazed], 0.08);
    kit.addBar(
      wall,
      [middle - width / 2 - 0.2, middle + width / 2 + 0.2],
      [foot - 0.18, foot - 0.04],
      [0, 0.18],
      DRESSING,
    );
  }

  /** Dress a wall: grooved stone for the ground floor, then a band above it and a cornice under the eaves. */
  function dress(kit, wall, eaves) {
    for (let y = 0.5; y < 3.8; y += 0.46)
      kit.addBar(wall, [0, wall.length], [y, y + 0.05], [0, 0.03], RUSTICATION);
    kit.addBar(wall, [0, wall.length], [3.95, 4.2], [0, 0.16], DRESSING);
    kit.addBar(wall, [0, wall.length], [eaves - 0.3, eaves], [0, 0.28], DRESSING);
  }

  /** Build Asgill House: a tall middle with a canted bay to the river, between lower wings, under broad shallow roofs. */
  function asgillHouse(kit) {
    const { surfaces } = kit;
    const frame = kit.createFrame([534.7, -3377.7], DOWNSTREAM);
    const [wingEaves, eaves] = [8.2, 11.2];
    const wings = [
      [0, 5.6, 0.3, 11],
      [15.4, 21, 0.3, 11],
    ];
    const middle = [5.6, 15.4, 0, 12.3];
    const bay = [
      [5.6, 0],
      [8.2, -2.5],
      [12.8, -2.5],
      [15.4, 0],
    ];

    wings.forEach((wing, i) => {
      kit.addMass(frame, wing, [-0.2, wingEaves], surfaces.render, STONE);
      const [u0, u1, v0, v1] = wing;
      kit.addSlopedRoof(frame, [u0 - 0.7, u1 + 0.7, v0 - 0.7, v1 + 0.7], {
        eaves: wingEaves,
        crown: wingEaves + 1.9,
        inset: 3.2,
        color: LEAD,
      });
      const { front, back, left, right } = kit.wallsOf(frame, wing);
      for (const wall of [front, back]) {
        dress(kit, wall, wingEaves);
        window(kit, wall, [2.8, 1, 1.3, 2.5], true);
        window(kit, wall, [2.8, 4.9, 1.2, 2.3], i === 0 && wall === back);
      }
      const outer = i === 0 ? left : right;
      dress(kit, outer, wingEaves);
      for (const along of [2.8, 7.9]) {
        window(kit, outer, [along, 1, 1.2, 2.4], true);
        window(kit, outer, [along, 4.9, 1.15, 2.2]);
      }
      const peak = outer.length / 2;
      kit.clad(
        outer,
        [
          [0.3, wingEaves],
          [outer.length - 0.3, wingEaves],
          [peak, wingEaves + 1.7],
        ],
        surfaces.render,
        STONE,
        0.3,
      );
      for (const along of [0.3, outer.length - 0.3])
        kit.addBrace(outer, [along, wingEaves], [peak, wingEaves + 1.7], DRESSING, 0.2);
    });

    kit.addMass(frame, middle, [-0.2, eaves], surfaces.render, STONE);
    for (let i = 1; i < bay.length; i++) {
      const wall = kit.createWall(frame, bay[i - 1], bay[i]);
      kit.cladStrip(wall, [-0.2, eaves], surfaces.render, STONE);
      dress(kit, wall, eaves);
      const centre = wall.length / 2;
      window(kit, wall, [centre, 1, 1.3, 2.5], true);
      window(kit, wall, [centre, 4.9, 1.2, 2.4]);
      window(kit, wall, [centre, 8.8, 1, 1.1]);
    }
    const peak = frame.at(10.5, eaves + 2, 2.6);
    const lip = [
      [4.9, -0.4],
      [7.9, -3.2],
      [13.1, -3.2],
      [16.1, -0.4],
    ].map(([u, v]) => frame.at(u, eaves, v));
    for (let i = 1; i < lip.length; i++)
      kit.addPanel(
        surfaces.plain,
        [lip[i - 1], lip[i], peak],
        [
          [0, 0],
          [1, 0],
          [0.5, 1],
        ],
        LEAD,
      );
    kit.addSlopedRoof(frame, [4.9, 16.1, -0.4, 13], {
      eaves,
      crown: eaves + 2.7,
      inset: 4.6,
      color: LEAD,
    });
    kit.addChimney(frame, [8.4, 12.6, 5.6, 7.2], [12.8, 15.2], {
      pots: 6,
      color: STONE,
      potColor: DRESSING,
    });

    const back = kit.wallsOf(frame, middle).back;
    dress(kit, back, eaves);
    for (const along of [2.1, 7.7]) window(kit, back, [along, 1, 1.25, 2.5], true);
    kit.clad(back, kit.archOf(4.9, -0.1, 1.7, 3.5), surfaces.render, DRESSING, 0.04);
    kit.addOpening(back, "doors", [4.25, 0, 1.3, 2.6], 0.08, 0x55504a);
    for (const along of [2.1, 4.9, 7.7]) {
      window(kit, back, [along, 4.9, 1.2, 2.4]);
      window(kit, back, [along, 8.8, 1, 1.1]);
      kit.addBar(back, [along - 0.75, along + 0.75], [10.05, 10.2], [0, 0.34], LEAD);
    }
    kit.clad(
      back,
      [
        [4, 7.55],
        [5.8, 7.55],
        [4.9, 8.2],
      ],
      surfaces.render,
      DRESSING,
      0.14,
    );
  }

  /** Build the little white gazebo, with two pointed windows over the walk and battlements on top. */
  function gazebo(kit) {
    const { surfaces } = kit;
    const frame = kit.createFrame([738.4, -3298.4], DOWNSTREAM);
    const top = 7;
    const body = [-3.2, 3.2, -3, 3];
    kit.addMass(frame, body, [-0.2, top], surfaces.render, WHITE);
    for (const wall of Object.values(kit.wallsOf(frame, body))) {
      kit.addBar(wall, [0, wall.length], [top - 0.55, top - 0.35], [0, 0.14], WHITE);
      for (let along = 0; along <= wall.length - 0.6; along += (wall.length - 0.6) / 4)
        kit.addBar(wall, [along, along + 0.6], [top, top + 0.6], [-0.3, 0], WHITE);
    }
    const { front } = kit.wallsOf(frame, body);
    const pointed = (middle, foot, half, spring, apex) => [
      [middle - half, foot],
      [middle + half, foot],
      [middle + half, spring],
      [middle, apex],
      [middle - half, spring],
    ];
    for (const middle of [2, 4.4]) {
      kit.clad(front, pointed(middle, 3.75, 0.72, 5, 6), surfaces.render, 0xd8d5c8, 0.03);
      kit.clad(front, pointed(middle, 3.9, 0.55, 4.95, 5.75), surfaces.plain, GLASS, 0.05);
      kit.addBar(front, [middle - 0.03, middle + 0.03], [3.9, 5.7], [0.05, 0.09], WHITE);
      kit.addBar(front, [middle - 0.55, middle + 0.55], [4.9, 4.97], [0.05, 0.09], WHITE);
      kit.addBar(front, [middle - 0.62, middle + 0.62], [2.55, 3.35], [0, 0.07], 0xdedbce);
    }
    kit.addMass(frame, [-3.6, 6.6, -3.7, -3], [-0.2, 2.2], surfaces.render, WHITE);
  }

  /** Stand the mapped brick walls behind the walk and about the gardens. */
  function gardenWalls(kit) {
    const map = kit.createFrame([0, 0], [1, 0]);
    for (const { kind, points } of data.barriers) {
      if (kind !== "wall") continue;
      const line = util.toPoints(points);
      for (let i = 1; i < line.length; i++) {
        const [[ax, az], [bx, bz]] = [line[i - 1], line[i]];
        const nearWalk = util.distanceToPolyline(ax, az, walk) < 30;
        if (ax < BANK.from || ax > BANK.to || (az > -3230 && !nearWalk)) continue;
        const height = nearWalk ? 1.5 : 3;
        const wall = kit.createWall(map, [ax, -az], [bx, -bz]);
        kit.addBar(
          wall,
          [0, wall.length],
          [-0.2, height],
          [-0.17, 0.17],
          BRICK,
          kit.surfaces.brick,
        );
        kit.addBar(wall, [0, wall.length], [height, height + 0.12], [-0.23, 0.23], DRESSING);
      }
    }
  }

  /** Edge the foot of the bank from one point to another with boards on dark timber posts, leaving a way through at any gap. */
  function campShedding(kit, from, to, gap) {
    const map = kit.createFrame([0, 0], [1, 0]);
    const reach = util.frameBetween(from, to);
    const [a, b] = [from, to].map(([x, z]) => [x - reach.dirZ * 0.35, z + reach.dirX * 0.35]);
    const wall = kit.createWall(map, [a[0], -a[1]], [b[0], -b[1]]);
    const [foot, top] = [-ground - 1, -ground + 0.6];
    const open = gap ? Math.hypot(gap[0] - from[0], gap[1] - from[1]) : -10;
    const spans = gap
      ? [
          [0, open - 1.8],
          [open + 1.8, wall.length],
        ]
      : [[0, wall.length]];
    for (const span of spans) kit.addBar(wall, span, [foot, top], [-0.12, 0.12], 0x463d33);
    for (let along = 0.5; along < wall.length; along += 1.6) {
      if (Math.abs(along - open) < 2) continue;
      kit.addBar(wall, [along, along + 0.28], [foot, top + 0.18], [-0.24, 0.24], 0x35302a);
    }
  }

  /** Height of the natural bank so many metres inland of the water's edge, or out in the river if that is negative. */
  function bankHeightAt(inland) {
    const profile = WeirPool.world.BANK_PROFILES.tidal;
    const next = profile.findIndex(([at]) => at <= inland);
    if (next === 0) return profile[0][1];
    if (next < 0) return profile.at(-1)[1];
    const [[landward, high], [riverward, low]] = [profile[next - 1], profile[next]];
    return util.lerp(low, high, (inland - riverward) / (landward - riverward));
  }

  /** Build the stone steps from the walk down the bank into the water, between low cheeks. */
  function waterSteps(kit) {
    const { surfaces } = kit;
    const frame = kit.createFrame(STEPS, [0.857, 0.517]);
    const [count, going, rise, foot] = [9, 0.42, 0.22, -ground - 1];
    for (let i = 0; i < count; i++) {
      const v = -1.2 + i * going;
      const top = bankHeightAt(v + going / 2) + rise - ground;
      kit.addMass(frame, [-1.4, 1.4, v, v + going], [foot, top], surfaces.plain, 0xaaa18c);
      for (const u of [-1.7, 1.4])
        kit.addMass(frame, [u, u + 0.3, v, v + going], [foot, top + 0.3], surfaces.plain, 0x7d7565);
    }
  }

  /** Set slatted benches beside the walk, facing the river. */
  function benches(kit) {
    const { besideLine } = WeirPool.moorings;
    for (const along of [48, 98, 146, 188]) {
      const { x, z, angle } = besideLine(walk, along, 2.6, 0.2);
      const frame = kit.createFrame([x, z], [Math.sin(angle), Math.cos(angle)]);
      const timber = (rect, heights) =>
        kit.addMass(frame, rect, heights, kit.surfaces.timber, 0x9a7a52);
      timber([-0.9, 0.9, -0.2, 0.26], [0.42, 0.49]);
      timber([-0.9, 0.9, -0.28, -0.22], [0.58, 0.92]);
      for (const u of [-0.82, 0.76])
        kit.addMass(frame, [u, u + 0.06, -0.26, 0.2], [0, 0.62], kit.surfaces.plain, 0x26282a);
    }
  }

  /** Add all that is built to the riverside's material batches. */
  function build(kit) {
    asgillHouse(kit);
    gazebo(kit);
    gardenWalls(kit);
    campShedding(kit, edge[0], edge[1], STEPS);
    for (let i = 1; i < towpathEdge.length; i++)
      campShedding(kit, towpathEdge[i - 1], towpathEdge[i]);
    waterSteps(kit);
    benches(kit);
  }

  /** Plant the three clipped conical trees between the walk and the garden wall, each of ever smaller bushes. */
  function conicalTrees(grow) {
    return [
      [564, -3347],
      [573, -3343.5],
      [582, -3340],
    ].flatMap(([x, z]) =>
      [
        [0, 3.4, 4.6],
        [1.7, 3, 3.4],
        [3.5, 2.6, 2.2],
        [5, 2, 1.1],
      ].map(([lift, height, breadth]) =>
        grow(["shrub", x, z, height, breadth, ground - 0.2 + lift, [0.3, 0.4, 0.24]]),
      ),
    );
  }

  /**
   * Grow the weeds along a stretch of the water's edge, rough and tall, going russet in places and with loosestrife among them.
   * @param {object} stretch The line of the edge, how far along it to go, the metres between plants and their least and most height.
   */
  function bankPlants(grow, random, { line, length, spacing, heights: [least, most] }) {
    const { besideLine } = WeirPool.moorings;
    const plants = [];
    for (let along = 1; along < length; along += spacing) {
      const inland = 0.1 + random() * 2.2;
      const { x, z } = besideLine(line, along, -inland, 0.2);
      if (Math.hypot(x - STEPS[0], z - STEPS[1]) < 3.4) continue;
      const pick = random();
      const isShrub = pick < 0.55 || random() < 0.4;
      let tint;
      if (pick < 0.18) tint = [0.87, 0.24, 0.36];
      else if (pick < 0.46) tint = [0.06, 0.38, 0.27];
      const height = util.lerp(least, most, random());
      plants.push(
        grow([isShrub ? "shrub" : "reeds", x, z, height, 1.5, bankHeightAt(inland) - 0.1, tint]),
      );
    }
    return plants;
  }

  /** Fringe a stretch with low tufts right down to the water, so that no bare slope shows. */
  function waterFringe(grow, random, line, length) {
    const { besideLine } = WeirPool.moorings;
    const plants = [];
    for (let along = 0.6; along < length; along += 0.55) {
      const inland = random() * 0.8 - 0.1;
      const { x, z } = besideLine(line, along, -inland, 0.2);
      if (Math.hypot(x - STEPS[0], z - STEPS[1]) < 3.4) continue;
      const species = random() < 0.65 ? "reeds" : "shrub";
      const height = 0.45 + random() * 0.55;
      plants.push(grow([species, x, z, height, 1.3, bankHeightAt(inland) - 0.15]));
    }
    return plants;
  }

  /** Stand small trees along the top of the bank below the towpath, and bigger ones beyond it, clear of the bridges and paths. */
  function towpathTrees(grow, random, length) {
    const { besideLine } = WeirPool.moorings;
    const paths = data.paths.map(({ points }) => util.toPoints(points));
    const bridges = WeirPool.richmondCrossings.all.map(({ point, width }) => ({
      line: [point(-90, 0), point(90, 0)],
      room: width / 2 + 6,
    }));
    const isClear = (x, z) =>
      paths.every((path) => util.distanceToPolyline(x, z, path) > 2.5) &&
      bridges.every(({ line, room }) => util.distanceToPolyline(x, z, line) > room);
    const plants = [];
    const stand = (spacing, [near, far], [least, most], species) => {
      for (let along = 2; along < length; along += spacing * (0.6 + random() * 0.8)) {
        const { x, z } = besideLine(towpathEdge, along, -util.lerp(near, far, random()), 0.2);
        const kind = species[Math.floor(random() * species.length)];
        const height = util.lerp(least, most, random());
        if (isClear(x, z)) plants.push(grow([kind, x, z, height, height * 0.85, ground - 0.3]));
      }
    };
    stand(9, [2.2, 4], [3.5, 7], ["ash", "shrub", "ash", "shrub", "willow"]);
    stand(5.5, [11, 24], [9, 16], ["oak", "ash"]);
    return plants;
  }

  /** Close the view behind the gardens with a belt of big trees, clear of the gazebo and the mapped houses. */
  function treeBelt(grow, random) {
    const { besideLine } = WeirPool.moorings;
    const houses = data.buildings.map(({ points }) => util.toPoints(points));
    const isClear = (x, z) =>
      Math.hypot(x - 738, z + 3298) > 22 &&
      houses.every(
        (house) =>
          !util.pointInPolygon(x, z, house) &&
          util.distanceToPolyline(x, z, [...house, house[0]]) > 8,
      );
    const plants = [];
    for (let along = 85; along < 265; along += 5.5) {
      const { x, z } = besideLine(edge, along, -(42 + random() * 30), 0.2);
      if (!isClear(x, z)) continue;
      const species = random() < 0.5 ? "oak" : "ash";
      const height = 11 + random() * 7;
      plants.push(grow([species, x, z, height, height * 0.85, ground - 0.1]));
    }
    return plants;
  }

  /** List the trees about the house and behind it, those on the bank, and the mapped hedges. */
  function listPlants() {
    const random = util.seededRandom(1757);
    const { grow } = WeirPool.eelPieGreenery;
    const plants = [
      ["oak", 527, -3389, 19, 17],
      ["shrub", 533, -3384, 6, 6],
      ["oak", 576, -3387, 20, 18, [0.02, 0.34, 0.18]],
      ["ash", 529, -3394, 13, 5, [0.31, 0.34, 0.15]],
      ["oak", 520, -3400, 14, 13],
      ["ash", 508, -3389, 12, 10],
      ["willow", 630, -3292, 9, 12],
      ["shrub", 625, -3293, 4.5, 7],
      ["shrub", 635, -3290, 4, 6],
    ].map(([species, x, z, height, breadth, tint]) =>
      grow([species, x, z, height, breadth, ground - (z < -3360 ? 0.1 : 0.7), tint]),
    );
    const walkStretch = { line: edge, length: 270, spacing: 0.75, heights: [0.8, 1.9] };
    const towpathLength = towpathEdge
      .slice(1)
      .reduce((sum, to, i) => sum + util.frameBetween(towpathEdge[i], to).length, 0);
    const towpathStretch = {
      line: towpathEdge,
      length: towpathLength,
      spacing: 0.5,
      heights: [0.9, 2.5],
    };
    plants.push(...conicalTrees(grow), ...treeBelt(grow, random));
    for (const stretch of [walkStretch, towpathStretch])
      plants.push(
        ...bankPlants(grow, random, stretch),
        ...waterFringe(grow, random, stretch.line, stretch.length),
      );
    plants.push(...towpathTrees(grow, random, towpathLength));
    for (const { kind, points } of data.barriers) {
      if (kind !== "hedge") continue;
      const line = util.toPoints(points);
      for (let i = 1; i < line.length; i++) {
        const span = util.frameBetween(line[i - 1], line[i]);
        for (let along = 0; along < span.length; along += 1.1) {
          const [x, , z] = span.at(0, 0, along);
          if (x > BANK.from && x < BANK.to) plants.push(grow(["shrub", x, z, 1.5, 1.6]));
        }
      }
    }
    return plants;
  }

  return {
    builtIds: new Set([ASGILL_ID, GAZEBO_ID]),
    walk,
    /** Whether the bank is planted rather than walled, which it is from the end of the old quay on. */
    isPlantedBank: (x) => x > BANK.from && x < edge.at(-1)[0],
    build,
    listPlants,
  };
})();
