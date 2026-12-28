/*
 * The corner of Church Lane and Riverside in Twickenham, downstream of the Barmy Arms: the old brick wall about the theatre's and the
 * museum's yard, the long red wall of the churchyard, and Saint Mary's church behind it with its ragstone tower. The buildings stand on
 * their OpenStreetMap footprints; the walls and looks are judged from street photographs.
 */

/** Ids in OpenStreetMap of the church, the Mary Wallace Theatre, the Twickenham Museum, the Vicarage and Dial House. */
WeirPool.EEL_PIE_CHURCH_LANE_IDS = [630613719, 1151636558, 1151636556, 855330184, 855330185];

WeirPool.addEelPieChurchLane = (kit) => {
  const { util } = WeirPool;
  const { ground } = WeirPool.world.LEVELS;
  const { surfaces, createFrame, createWall, clad, cladStrip, addPanel, addMass, addBar } = kit;
  const { addOpening, addHedge, archOf } = kit;
  const [, THEATRE_ID, MUSEUM_ID, VICARAGE_ID, DIAL_HOUSE_ID] = WeirPool.EEL_PIE_CHURCH_LANE_IDS;
  const STOCK_BRICK = 0xa8875a;
  const OLD_BRICK = 0x80614a;
  const RED_BRICK = 0x98604c;
  const RAGSTONE = 0x958d79;
  const DRESSING = 0xd6ccb4;
  const SLATE = 0x565d66;
  const TILE = 0x8a4f3c;
  const RIDGE = 0xb5573a;
  const GLASS = 0x28323a;
  const IRON = 0x24272a;
  const IVY = 0x3d5a2c;
  /** A frame in which u is the map's x and v runs north, so that walls can be laid out from map positions. */
  const map = createFrame([0, 0], [1, 0]);
  const wallBetween = ([ax, az], [bx, bz]) => createWall(map, [ax, -az], [bx, -bz]);
  const at = ([x, z], y) => [x, ground + y, z];

  /** Run a freestanding brick wall under a coping through a line of map positions, its face to the right of the way it runs. */
  function addBoundary(line, height, color) {
    line.slice(1).forEach((to, i) => {
      const wall = wallBetween(line[i], to);
      const ends = [-0.05, wall.length + 0.05];
      addBar(wall, ends, [-0.2, height], [-0.18, 0.18], color, surfaces.brick);
      addBar(wall, ends, [height, height + 0.14], [-0.24, 0.24], OLD_BRICK, surfaces.brick);
      addBar(wall, ends, [-0.2, 0.35], [-0.21, 0.21], 0x77705f);
    });
  }

  /** Set round black ventilators along the face of the churchyard wall. */
  function addRoundels(line) {
    line.slice(1).forEach((to, i) => {
      const wall = wallBetween(line[i], to);
      for (let s = 2; s < wall.length - 1; s += 3.6) {
        const ring = Array.from({ length: 10 }, (_, k) => {
          const turn = (k / 10) * Math.PI * 2;
          return [s + Math.cos(turn) * 0.27, 1.35 + Math.sin(turn) * 0.27];
        });
        clad(wall, ring, surfaces.plain, IRON, 0.2);
      }
    });
  }

  /** Grow ivy over part of a wall, ragged along its lower edge and spilling over the top. */
  function addIvy(wall, [from, to], height) {
    const tufts = [1.9, 0.9, 1.4, 0.6, 1.7, 1.1, 2.2];
    const step = (to - from) / (tufts.length - 1);
    for (let i = 1; i < tufts.length; i++) {
      const [left, right] = [from + (i - 1) * step, from + i * step];
      clad(
        wall,
        [
          [left, tufts[i - 1]],
          [right, tufts[i]],
          [right, height + 0.2 + tufts[i - 1] * 0.25],
          [left, height + 0.2 + tufts[i] * 0.25],
        ],
        surfaces.foliage,
        IVY,
        0.25,
      );
    }
  }

  /** Build the two boundary walls, with ivy and a clipped hedge about the corner where Church Lane leaves the Embankment. */
  function addWalls() {
    const yard = [
      [-399.2, -1840.2],
      [-388.2, -1823.4],
      [-385, -1819.6],
      [-381, -1817],
      [-366.5, -1825],
      [-362.6, -1829.5],
      [-362.6, -1836.5],
      [-366, -1843],
      [-378.6, -1859],
    ];
    const churchyard = [
      [-377, -1866],
      [-359.4, -1844.6],
      [-354, -1846.4],
      [-335, -1856.4],
      [-313, -1869],
    ];
    addBoundary(yard, 3.1, STOCK_BRICK);
    addBoundary(churchyard, 2.5, RED_BRICK);
    addRoundels(churchyard.slice(1));
    const corner = wallBetween(yard[2], yard[3]);
    addIvy(corner, [0, corner.length], 3.1);
    addIvy(wallBetween(yard[3], yard[4]), [0, 2.6], 3.1);
    const hedge = createFrame([-386.4, -1819.4], [3.4, 3]);
    addHedge(hedge, [0, 3.8], [-0.7, 0], 1.1, 0x35502a);
  }

  /** List a mapped footprint's corners, wound so that walls between them face outwards. */
  function outlineOf(id) {
    const { points } = WeirPool.REACH_DATA["eel-pie"].buildings.find(
      (building) => Number(building.id) === id,
    );
    const corners = util.toPoints(points);
    const twiceArea = corners.reduce((sum, [x, z], i) => {
      const [nextX, nextZ] = corners[(i + 1) % corners.length];
      return sum + x * nextZ - nextX * z;
    }, 0);
    return twiceArea > 0 ? corners.toReversed() : corners;
  }

  /** Face one slope of a tiled or slated roof between three or four world positions. */
  function addRoofFace(corners, color) {
    const [[ax, , az], [bx, , bz]] = corners;
    const along = Math.hypot(bx - ax, bz - az);
    const uvs = [
      [0, 0],
      [along, 0],
      [along / 2, along / 2],
      [0, along / 2],
    ];
    addPanel(surfaces.roof, corners, uvs.slice(0, corners.length), color);
  }

  /** Build a brick house on a mapped footprint: arched sash windows, a hipped roof drawn up to its middle and two chimneys. */
  function addBrickHouse(id, { eaves, rise, roof, brick }) {
    const corners = outlineOf(id);
    const middle = [0, 1].map(
      (axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length,
    );
    corners.forEach((from, i) => {
      const to = corners[(i + 1) % corners.length];
      const wall = wallBetween(from, to);
      cladStrip(wall, [-0.1, eaves], surfaces.brick, brick);
      addBar(wall, [0, wall.length], [eaves - 0.18, eaves], [0, 0.14], DRESSING);
      const bays = Math.floor(wall.length / 2.8);
      for (let bay = 0; bay < bays; bay++) {
        const s = ((bay + 0.5) * wall.length) / bays;
        for (const sill of [1, 3.8]) {
          addBar(wall, [s - 0.6, s + 0.6], [sill - 0.14, sill], [0, 0.1], DRESSING);
          addOpening(wall, "sash", [s - 0.5, sill, 1, 1.6]);
          addBar(wall, [s - 0.62, s + 0.62], [sill + 1.6, sill + 1.82], [0, 0.07], RIDGE);
        }
      }
      addRoofFace([at(from, eaves), at(to, eaves), at(middle, eaves + rise)], roof);
      const ridge = wallBetween(from, middle);
      const top = [ridge.at(0, eaves, 0), ridge.at(ridge.length, eaves + rise, 0)];
      const lifted = top.map(([x, y, z]) => [x, y + 0.16, z]).toReversed();
      addPanel(
        surfaces.plain,
        [...top, ...lifted],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        RIDGE,
      );
    });
    for (const share of [0.25, 0.75]) {
      const [x, z] = [0, 1].map((axis) => util.lerp(corners[0][axis], middle[axis], share * 1.4));
      kit.addChimney(map, [x - 0.8, x + 0.8, -z - 0.4, -z + 0.4], [eaves, eaves + rise + 1.2], {
        pots: 3,
        color: brick,
        potColor: RIDGE,
      });
    }
  }

  /** The church's own frame: u runs east along it from its tower and v north across it. */
  const church = createFrame([-371.2, -1883], [0.899, -0.438]);

  /** Glaze a tall round-headed window in a stone surround. */
  function addRoundWindow(wall, middle, foot, width, height) {
    clad(
      wall,
      archOf(middle, foot - 0.2, width + 0.4, height + 0.4),
      surfaces.render,
      DRESSING,
      0.03,
    );
    clad(wall, archOf(middle, foot, width, height), surfaces.plain, GLASS, 0.06);
    addBar(
      wall,
      [middle - 0.04, middle + 0.04],
      [foot, foot + height - 0.2],
      [0.06, 0.1],
      DRESSING,
    );
  }

  /** Build the Georgian nave of red brick, with its pediment over the middle of the south side. */
  function addNave() {
    const [u0, u1, v0, v1, eaves, ridge] = [8, 29, -11, 7, 9.5, 13];
    const rect = [u0, u1, v0, v1];
    addMass(church, rect, [-0.2, eaves], surfaces.brick, RED_BRICK);
    for (const wall of Object.values(kit.wallsOf(church, rect))) {
      addBar(wall, [0, wall.length], [eaves - 0.45, eaves], [0, 0.35], DRESSING);
      addBar(wall, [0, wall.length], [eaves, eaves + 0.7], [-0.1, 0.1], RED_BRICK, surfaces.brick);
      const bays = Math.round(wall.length / 4.2);
      for (let bay = 0; bay < bays; bay++)
        addRoundWindow(wall, ((bay + 0.5) * wall.length) / bays, 2.4, 1.6, 5);
    }
    const middle = (v0 + v1) / 2;
    const peakWest = church.at(u0, ridge, middle);
    const peakEast = church.at(u1, ridge, middle);
    addRoofFace([church.at(u0, eaves, v0), church.at(u1, eaves, v0), peakEast, peakWest], TILE);
    addRoofFace([church.at(u1, eaves, v1), church.at(u0, eaves, v1), peakWest, peakEast], TILE);
    const { right } = kit.wallsOf(church, rect);
    clad(
      right,
      [
        [0, eaves],
        [right.length, eaves],
        [right.length / 2, ridge],
      ],
      surfaces.brick,
      RED_BRICK,
    );
    const pediment = createWall(church, [13, v0 - 0.5], [24, v0 - 0.5]);
    addBar(pediment, [0, 11], [-0.2, eaves], [-0.5, 0], RED_BRICK, surfaces.brick);
    addBar(pediment, [-0.2, 11.2], [eaves - 0.45, eaves], [0, 0.3], DRESSING);
    const gable = [
      [0, eaves],
      [11, eaves],
      [5.5, eaves + 2.6],
    ];
    clad(pediment, gable, surfaces.brick, RED_BRICK);
    for (const end of [0, 11])
      kit.addBrace(pediment, [end, eaves], [5.5, eaves + 2.6], DRESSING, 0.35);
    for (const s of [2.4, 5.5, 8.6]) addRoundWindow(pediment, s, 2.4, 1.5, 5);
  }

  /** Build the medieval tower of ragstone at the west end, with its battlements, stair turret and flag. */
  function addTower() {
    const [u0, u1, v0, v1, top] = [0, 8, -6, 2, 21];
    const rect = [u0, u1, v0, v1];
    addMass(church, rect, [-0.2, top], surfaces.render, RAGSTONE);
    for (const wall of Object.values(kit.wallsOf(church, rect))) {
      for (const y of [7.5, 14.5, top - 0.3])
        addBar(wall, [0, wall.length], [y, y + 0.3], [0, 0.18], DRESSING);
      for (let s = 0; s <= wall.length - 1; s += (wall.length - 1) / 3)
        addBar(wall, [s, s + 1], [top, top + 1.1], [-0.45, 0.05], RAGSTONE, surfaces.render);
      for (const [s, foot, height] of [
        [2.8, 16, 2.8],
        [5.2, 16, 2.8],
        [4, 9.5, 2.6],
      ])
        addRoundWindow(wall, s, foot, 1, height);
    }
    const turret = [6.4, 8.6, -6.6, -4.4];
    addMass(church, turret, [-0.2, top + 2.6], surfaces.render, RAGSTONE);
    for (const wall of Object.values(kit.wallsOf(church, turret)))
      for (const s of [0, wall.length - 0.6])
        addBar(wall, [s, s + 0.6], [top + 2.6, top + 3.3], [-0.3, 0.02], RAGSTONE, surfaces.render);
    const pole = createWall(church, [3.8, -2], [6.4, -2]);
    addBar(pole, [0, 0.12], [top, top + 7], [-0.06, 0.06], 0xe8e6dc);
    addBar(pole, [0.12, 2.1], [top + 5.6, top + 6.9], [-0.02, 0.02], 0xf2f1ea);
    addBar(pole, [0.12, 2.1], [top + 6.15, top + 6.35], [-0.03, 0.03], 0xc2302a);
    addBar(pole, [1, 1.2], [top + 5.6, top + 6.9], [-0.03, 0.03], 0xc2302a);
  }

  /** Stand the low stone balustrade on the river side of Riverside, and the old lamps at the corners. */
  function addStreetFurniture() {
    const rail = wallBetween([-333.8, -1848.6], [-354.6, -1838]);
    addBar(rail, [0, rail.length], [-0.2, 0.35], [-0.2, 0.2], DRESSING, surfaces.render);
    addBar(rail, [0, rail.length], [1.05, 1.25], [-0.18, 0.18], DRESSING, surfaces.render);
    for (let s = 0.3; s < rail.length; s += 0.45)
      addBar(rail, [s, s + 0.18], [0.35, 1.05], [-0.09, 0.09], DRESSING);
    for (const [x, z] of [
      [-381.4, -1813.6],
      [-357.6, -1840.6],
    ]) {
      const post = createWall(createFrame([x, z], [1, 0]), [-0.3, 0], [0.3, 0]);
      addBar(post, [0, 0.6], [0, 0.6], [-0.3, 0.3], DRESSING, surfaces.render);
      addBar(post, [0.24, 0.36], [0.6, 4], [-0.06, 0.06], IRON);
      addBar(post, [0.1, 0.5], [4, 4.6], [-0.2, 0.2], 0xf3ead0);
      addBar(post, [0.02, 0.58], [4.6, 4.75], [-0.28, 0.28], IRON);
    }
  }

  /** Park a few cars along the churchyard wall. */
  function addCars() {
    const bay = util.frameBetween([-353.6, -1844.8], [-336, -1854]);
    const parts = [
      [2.5, 0xb12a24, "hatchback"],
      [8.5, 0x22324e, "estate"],
      [15, 0x9da3a8, "saloon"],
    ].flatMap(([along, paint, kind]) =>
      WeirPool.carModels.parts({
        position: bay.at(0, ground, along),
        angle: bay.angle,
        paint,
        kind,
      }),
    );
    const cars = new THREE.Mesh(
      util.mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
    );
    cars.castShadow = cars.receiveShadow = true;
    kit.group.add(cars);
  }

  addWalls();
  addBrickHouse(THEATRE_ID, { eaves: 6.2, rise: 3.4, roof: SLATE, brick: STOCK_BRICK });
  addBrickHouse(MUSEUM_ID, { eaves: 5.8, rise: 2.8, roof: TILE, brick: STOCK_BRICK });
  addBrickHouse(VICARAGE_ID, { eaves: 6.4, rise: 3, roof: SLATE, brick: RED_BRICK });
  addBrickHouse(DIAL_HOUSE_ID, { eaves: 7, rise: 2.6, roof: TILE, brick: RED_BRICK });
  addNave();
  addTower();
  addStreetFurniture();
  addCars();
};
