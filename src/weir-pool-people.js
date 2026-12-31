/*
 * The people around the weir pool: those out on the walk along its southern side, some strolling and others standing to watch the
 * river, and the customers at the tables of the Anglers, the Boathouse and the Wharf. Each party or terrace is one moving mesh,
 * which holds still while out of view or far away. All notice the lifeboat when it comes near.
 *
 * The scenery says where people are, in its userData: walkSpots, map positions [x, z] on the walk; lawnSpots, as createResident
 * takes, for the man who waves from the lawn of Quay West; and patrons, as
 * src/table-company.js takes.
 */
WeirPool.createWeirPoolPeople = (scenery) => {
  const { addStander } = WeirPool.strollingParty;
  const { SHORT_SLEEVES } = WeirPool.tableCompany;

  /** Metres from the camera within which a party or a terrace moves. */
  const MOVING_WITHIN = 160;

  /* ---------- The walk by the weir ---------- */

  const SHORTS = { leg: 0.86, looseLegs: 0.016 };

  /** Someone on the walk, from their size, clothes and extras, with the cut of their top. */
  const walker = (scale, torso, look, ...extras) => ({ scale, torso, look, extras });

  /**
   * Those standing on the walk, one for each spot in order: which way they are turned from facing the river, whether they wave,
   * and how they look.
   */
  const STANDING = [
    {
      turned: -0.5,
      waves: true,
      ...walker(
        1.02,
        "SHIRT",
        { skin: 0xd9a07c, hair: 0x5a3b22, top: 0xa33a2c, bottoms: 0x2c3140, ...SHORT_SLEEVES },
        ["addBackHair", 0x5a3b22],
      ),
    },
    {
      turned: 0.55,
      ...walker(
        0.95,
        "FITTED_TOP",
        { skin: 0xe6b497, hair: 0xb9854a, top: 0x2b4f73, bottoms: 0x5a5348 },
        ["addLongHair", 0xb9854a],
        ["addShoulderBag", 0x6b4530, 0x7c4f35],
      ),
    },
    {
      turned: 0.15,
      ...walker(
        1,
        "JACKET",
        { skin: 0xc98d68, hair: 0x2b1d15, top: 0x4f6b3a, bottoms: 0x2c3140 },
        ["addCollar", 0x435c31, 0xe6e0d2],
        ["addBackHair", 0x2b1d15],
      ),
    },
    {
      turned: -0.2,
      ...walker(
        0.97,
        "JACKET",
        { skin: 0xe0b092, hair: 0xd2cfc8, top: 0xd0b060, bottoms: 0x5a5348 },
        ["addBackHair", 0xd2cfc8],
        ["addFlatCap", 0x77705c],
      ),
    },
    {
      turned: 0.35,
      waves: true,
      ...walker(
        1.04,
        "SHIRT",
        {
          skin: 0x8a5a3d,
          hair: 0x17110f,
          top: 0xd8d8d2,
          bottoms: 0x46505a,
          ...SHORT_SLEEVES,
          ...SHORTS,
        },
        ["addRucksack", 0x37475c, 0x2c394a],
      ),
    },
    {
      turned: -0.4,
      ...walker(
        0.94,
        "FITTED_TOP",
        { skin: 0xdca285, hair: 0x7a3f22, top: 0x6a4a70, bottoms: 0x23272e, ...SHORT_SLEEVES },
        ["addBun", 0x7a3f22],
      ),
    },
    {
      turned: 0.6,
      ...walker(
        1.03,
        "SHIRT",
        { skin: 0xc98d68, hair: 0x8d8a84, top: 0x9fb9cc, bottoms: 0x5d6266, ...SHORT_SLEEVES },
        ["addBackHair", 0x8d8a84],
        ["addGlasses"],
      ),
    },
    {
      turned: -0.6,
      ...walker(
        0.96,
        "JACKET",
        { skin: 0x6b4430, hair: 0x1d1512, top: 0x8a2f3c, bottoms: 0x2f3d52 },
        ["addBun", 0x1d1512],
      ),
    },
    {
      turned: 0.1,
      ...walker(
        1.01,
        "SHIRT",
        {
          skin: 0xd49a78,
          hair: 0x4a3222,
          cap: 0x2d3e5c,
          top: 0x3c6b57,
          bottoms: 0xa8956f,
          ...SHORT_SLEEVES,
          ...SHORTS,
        },
        ["addBackHair", 0x4a3222],
      ),
    },
  ];

  /**
   * The two straight stretches of the walk, each with those who stroll along it in a lane clear of the standers, lamps and
   * benches, and the walk spots, counted from the upstream end, that belong to it.
   */
  const STRETCHES = [
    {
      corner: [75.2, 89.8],
      along: [-50.2, -15.7],
      middle: 28,
      spots: [0, 1, 2],
      strollers: [
        {
          lane: 3.2,
          walk: { ends: [5, 46], cyclesPerSecond: 0.84, pauseSeconds: 9, startSeconds: 20 },
          waves: true,
          ...walker(
            0.98,
            "FITTED_TOP",
            { skin: 0xe6b497, hair: 0x3b2a20, top: 0xc7583f, bottoms: 0x2c3444, ...SHORT_SLEEVES },
            ["addLongHair", 0x3b2a20],
            ["addRucksack"],
          ),
        },
      ],
    },
    {
      corner: [0.4, 66.3],
      along: [-55.8, -21.1],
      middle: 55,
      spots: [3, 4, 5, 6, 7, 8],
      strollers: [
        {
          lane: 2.9,
          walk: { ends: [4, 52], cyclesPerSecond: 0.78, pauseSeconds: 12, startSeconds: 6 },
          ...walker(
            1.04,
            "SHIRT",
            { skin: 0x7a4d33, hair: 0x17110f, top: 0x47525c, bottoms: 0x23272e, ...SHORT_SLEEVES },
            ["addBackHair", 0x17110f],
          ),
        },
        {
          lane: 3.55,
          walk: { ends: [4, 52], cyclesPerSecond: 0.78, pauseSeconds: 12, startSeconds: 5.7 },
          waves: true,
          ...walker(
            0.95,
            "FITTED_TOP",
            { skin: 0x8a5a3d, hair: 0x1d1512, top: 0xd6a63f, bottoms: 0x3a3a3c, ...SHORT_SLEEVES },
            ["addBun", 0x1d1512],
          ),
        },
      ],
    },
  ];

  /**
   * People the walk: strollers in their lanes, and others standing where the scenery marks, who shift their weight, look about
   * and in some cases wave.
   * @param {Array<number[]>} walkSpots Map positions [x, z], from the upstream end.
   * @returns {object[]} A mesh and update(moment, camera) for each stretch.
   */
  function createWalkParties(walkSpots) {
    let standingCount = 0;
    return STRETCHES.map(({ corner, along, middle, spots, strollers }, stretch) => {
      const length = Math.hypot(...along);
      const [dx, dz] = along.map((part) => part / length);
      const standers = spots
        .filter((spot) => walkSpots[spot])
        .map((spot) => {
          const [x, z] = walkSpots[spot].map((value, i) => value - corner[i]);
          return {
            x: x * dz - z * dx,
            z: x * dx + z * dz - middle,
            details: STANDING[standingCount++ % STANDING.length],
          };
        });
      const ground = WeirPool.world.LEVELS.ground;
      const party = WeirPool.strollingParty.create({
        name: "weir-walk-people",
        corner,
        along,
        middle,
        radius: 70,
        levels: { walk: ground },
        strollers: strollers.map((details) => ({ level: "walk", ...details })),
        addOthers: (party) =>
          standers.map((stander, i) => addStander(party, stander, i * 2 + stretch * 7)),
        seed: 1967 + stretch,
      });
      return {
        mesh: party.mesh,
        update: (moment, isSeen) => party.update(moment, () => isSeen),
      };
    });
  }

  /** The man in a dark rain jacket on the lawn before Quay West, who waves whenever the lifeboat comes by. */
  const RESIDENT = {
    turned: 0.1,
    waves: true,
    manner: { notice: [66, 78], bout: [4, 7], gap: [1.2, 2.5], linger: [1.5, 4] },
    ...walker(
      1.03,
      "JACKET",
      {
        skin: 0xd9a07c,
        hair: 0x4c443c,
        top: 0x1f2a36,
        bottoms: 0x24262a,
        shoes: 0x1c1a19,
        looseSleeves: 0.014,
      },
      ["addBackHair", 0x4c443c],
      ["addRainHood", 0x1f2a36, 0x5a636b],
    ),
  };

  /**
   * Stand the resident on his lawn.
   * @param {{at: number[], along: number[], height: number}} spot His map position [x, z], the way along the front of the flats
   *   behind him with the river on its right, and the height of the grass.
   * @returns {{mesh: THREE.SkinnedMesh, update: Function}} One mesh, and update(moment, isSeen).
   */
  function createResident({ at, along, height }) {
    const { mesh, update } = WeirPool.strollingParty.create({
      name: "quay-west-resident",
      corner: at,
      along,
      middle: 0,
      radius: 7,
      levels: { walk: height },
      strollers: [],
      addOthers: (party) => [addStander(party, { x: 0, z: 0, details: RESIDENT }, 3)],
      seed: 1972,
    });
    return { mesh, update: (moment, isSeen) => update(moment, () => isSeen) };
  }

  /* ---------- Assembly ---------- */

  const walkSpots = scenery.flatMap(({ userData }) => userData.walkSpots ?? []);
  const terraces = scenery.map(({ userData }) => userData.patrons).filter(Boolean);
  const lawnSpots = scenery.flatMap(({ userData }) => userData.lawnSpots ?? []);
  const crowds = [
    ...createWalkParties(walkSpots),
    ...lawnSpots.map(createResident),
    ...terraces.map((patrons, i) =>
      WeirPool.tableCompany.create(patrons, { name: "weir-terrace-people", seed: 1971 + i }),
    ),
  ];
  const group = new THREE.Group();
  group.add(...crowds.map(({ mesh }) => mesh));

  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const bounds = new THREE.Sphere();

  /**
   * Move everyone who is in sight.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}, camera: THREE.Camera}} moment Seconds since the
   *   start and since the last frame, the lifeboat's position and the camera that the scene is seen through.
   */
  function update(moment) {
    const { camera } = moment;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const { mesh, update: move } of crowds) {
      bounds.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
      const distance = camera.position.distanceTo(bounds.center) - bounds.radius;
      move(moment, mesh.visible && distance < MOVING_WITHIN && frustum.intersectsSphere(bounds));
    }
  }

  return { group, update };
};
