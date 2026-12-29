/*
 * The Peggy Jean floating restaurant below Richmond Bridge, on the Surrey side: her two-storey house boat with its sign and
 * pink awning, the dining barge upstream of her, the wooden pontoon at the upstream end, and the gangway and bunting to the
 * bank. She lies along the line of the pontoon that OpenStreetMap has there, and looks as in photographs from the bank.
 * Places are by metres along that line from its downstream end, and out from it towards the middle of the river, which is
 * negative towards the bank. This is loaded before the world is built, so that she can stand in the way of others.
 */
WeirPool.peggyJean = (() => {
  const { util } = WeirPool;
  const line = util.frameBetween([886, -3113], [913, -3084]);
  /** How far in from the line the quay is, where the gangway and the bunting land. */
  const QUAY = -13.4;
  /** The gangway: how far along it is, where it leaves her side, its width, and its height there, which lets a lifeboat pass under. */
  const GANGWAY = { along: 23.6, from: -2.3, width: 1.5, height: 2.55 };
  const DECK = 1.2;

  /** Outlines of what floats, as [along, out], anticlockwise from the bank side's downstream corner. */
  const HOUSE_HULL = [
    [0.4, -2],
    [2, -2.9],
    [20.4, -2.9],
    [21.2, -2.2],
    [21.2, 2.2],
    [20.4, 2.9],
    [2, 2.9],
    [0.4, 2],
  ];
  const BARGE_HULL = [
    [21, -2.4],
    [33, -2.4],
    [34.4, -1.2],
    [34.4, 1.2],
    [33, 2.4],
    [21, 2.4],
  ];
  const PONTOON = [
    [34.2, -1.3],
    [39.6, -1.3],
    [39.6, 1.3],
    [34.2, 1.3],
  ];

  const PAINT = {
    hull: 0x24282b,
    topsides: 0xe9e6db,
    cream: 0xeee5c6,
    board: 0xd9cda8,
    teal: 0x5fa7a0,
    white: 0xf4f3ec,
    glass: 0x2b3d49,
    deck: 0x8b7355,
    timber: 0x6e5a43,
    wood: 0x8a5a2e,
    rust: 0x6d3a2c,
    black: 0x222426,
    iron: 0x2b3032,
    pink: 0xd98577,
    rose: 0xb94a48,
    canvas: 0xf1ead8,
    pot: 0xb5653e,
    leaf: 0x4f7a32,
    bloom: 0xc9486a,
    ring: 0xc7361f,
    cloth: 0xf2efe4,
  };
  const CLOTHES = [0x2f4a73, 0xb4463c, 0xe8e4da, 0x4d6b4a, 0x23252a, 0xd9a441, 0x7a9cc0];
  const SKIN = [0xd9a47f, 0xb97e58, 0x8a5a3c, 0xe7bb98];
  const HAIR = [0x2a1d14, 0x5a3a20, 0xb08a4e, 0x17120f, 0x9a9590];
  const FLAGS = [0xc23a22, 0xe8a21f, 0x1f55a8, 0xf4f3ec, 0x2f7a4a];

  /** Find the map position of a place so many metres along the line and out from it. */
  const spot = (along, out) => {
    const [x, , z] = line.at(out, 0, along);
    return [x, z];
  };
  const at = (along, y, out) => line.at(out, y, along);

  /** Skiffs side by side off the downstream end, where they are out of the gangway's way. */
  const rafts = [1.1, -0.7].map((out) => {
    const [x, z] = spot(-3.1, out);
    return { x, z, angle: line.angle + Math.PI, length: 5.3 };
  });

  /** Draw all of her that a boat would strike on a sheet from src/clearance-field.js. The gangway is left out, as boats pass under it. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    for (const outline of [HOUSE_HULL, BARGE_HULL, PONTOON]) {
      trace(outline.map(([along, out]) => spot(along, out)));
      context.fill();
    }
  }

  /** Gather the parts as they are built, with shorthands for the shapes that recur. */
  function createBuilder() {
    const parts = [];
    const random = util.seededRandom(1928);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const add = (geometry, color) => parts.push({ geometry, color });
    const box = ([along0, along1], [y0, y1], [out0, out1], color) =>
      add(
        util.framedBox(
          line,
          out1 - out0,
          y1 - y0,
          along1 - along0,
          (out0 + out1) / 2,
          (y0 + y1) / 2,
          (along0 + along1) / 2,
        ),
        color,
      );
    const rod = (from, to, radius, color, sides = 6, endRadius = radius) =>
      add(util.rodBetween(from, to, radius, sides, endRadius), color);
    const post = (along, out, [y0, y1], radius, color) =>
      rod(at(along, y0, out), at(along, y1, out), radius, color);

    /** Build a level slab to an outline: its sides and its top. */
    function slab(outline, [y0, y1], side, top) {
      const shape = new THREE.Shape(
        outline.map(([along, out]) => {
          const [x, z] = spot(along, out);
          return new THREE.Vector2(x, -z);
        }),
      );
      add(
        new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false })
          .rotateX(-Math.PI / 2)
          .translate(0, y0, 0),
        side,
      );
      add(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y1 + 0.01, 0), top);
    }

    /** Run a rail with posts from one [along, out] place to another at a height. */
    function railing(from, to, y, color = PAINT.teal) {
      const bays = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.2));
      for (let i = 0; i <= bays; i++) {
        const along = util.lerp(from[0], to[0], i / bays);
        post(along, util.lerp(from[1], to[1], i / bays), [y, y + 1.05], 0.035, color);
      }
      for (const rise of [0.55, 1.05])
        rod(at(from[0], y + rise, from[1]), at(to[0], y + rise, to[1]), 0.04, color);
    }

    /** Set a pot of greenery and flowers down. */
    function planter(along, out, y) {
      rod(at(along, y, out), at(along, y + 0.4, out), 0.18, PAINT.pot, 7, 0.24);
      for (let i = 0; i < 3; i++) {
        const [da, dv] = [random() * 0.3 - 0.15, random() * 0.3 - 0.15];
        add(
          new THREE.IcosahedronGeometry(0.2 + random() * 0.08, 0).translate(
            ...at(along + da, y + 0.5 + random() * 0.15, out + dv),
          ),
          i ? PAINT.leaf : pick([PAINT.leaf, PAINT.bloom]),
        );
      }
    }

    /** Seat someone on a chair at a place, facing a turn in radians from along the line towards the river. */
    function diner(along, out, y, turn) {
      const [forwardA, forwardV] = [Math.cos(turn), Math.sin(turn)];
      /** Find a point by metres forward of the diner, up and to their side. */
      const own = (forward, up, side) =>
        at(
          along + forwardA * forward - forwardV * side,
          y + up,
          out + forwardV * forward + forwardA * side,
        );
      const [top, skin, trousers] = [pick(CLOTHES), pick(SKIN), pick([0x2a3142, 0x4a4741])];
      rod(own(-0.08, 0.45, 0), own(-0.02, 1, 0), 0.17, top, 7, 0.19);
      add(new THREE.SphereGeometry(0.115, 8, 6).translate(...own(0, 1.22, 0)), skin);
      add(
        new THREE.SphereGeometry(0.125, 8, 4, 0, Math.PI * 2, 0, 1.5).translate(
          ...own(-0.015, 1.24, 0),
        ),
        pick(HAIR),
      );
      for (const side of [-0.1, 0.1]) {
        rod(own(-0.05, 0.5, side), own(0.32, 0.5, side), 0.07, trousers, 5);
        rod(own(0.32, 0.5, side), own(0.33, 0.02, side), 0.05, trousers, 5);
        rod(own(-0.04, 0.92, side * 2), own(0.14, 0.68, side * 2.1), 0.048, top, 5);
        rod(own(0.14, 0.68, side * 2.1), own(0.36, 0.8, side), 0.036, skin, 5);
      }
      rod(own(-0.05, 0, 0), own(-0.05, 0.42, 0), 0.04, PAINT.iron, 4);
      rod(own(-0.2, 0.44, 0), own(0.08, 0.44, 0), 0.22, PAINT.teal, 6, 0.22);
    }

    /** Lay a small round table with glasses, and two or three diners about it. */
    function table(along, out, y) {
      post(along, out, [y, y + 0.72], 0.04, PAINT.iron);
      rod(at(along, y + 0.72, out), at(along, y + 0.77, out), 0.42, PAINT.cloth, 10);
      for (const side of [-0.15, 0.18])
        post(along + side, out - side / 2, [y + 0.77, y + 0.93], 0.035, PAINT.rose);
      const first = random() * Math.PI;
      const seats = [first, first + Math.PI, first + Math.PI / 2].slice(0, random() < 0.4 ? 3 : 2);
      for (const angle of seats)
        diner(along + Math.cos(angle) * 0.72, out + Math.sin(angle) * 0.72, y, angle + Math.PI);
    }

    /** Open a parasol on its pole, its eight panels in two colours, with a scalloped edge. */
    function parasol(along, out, y, [first, second], reach = 1.5) {
      post(along, out, [y, y + 2.7], 0.035, PAINT.white);
      const rim = (i) => {
        const angle = (i / 8) * Math.PI * 2;
        return at(along + Math.cos(angle) * reach, y + 2.25, out + Math.sin(angle) * reach);
      };
      const peak = at(along, y + 2.8, out);
      for (let i = 0; i < 8; i++) {
        const [a, b] = [rim(i), rim(i + 1)];
        const hem = a.map((value, k) => (value + b[k]) / 2 - (k === 1 ? 0.22 : 0));
        const geometry = new THREE.BufferGeometry();
        const corners = [a, peak, b, b, peak, a, a, b, hem, hem, b, a];
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners.flat(), 3));
        geometry.computeVertexNormals();
        add(geometry, i % 2 ? first : second);
      }
    }

    /** String small flags along a sagging line between two points. */
    function bunting(from, to) {
      const flags = Math.round(Math.hypot(...from.map((value, i) => to[i] - value)) / 0.55);
      const along = (t) =>
        from.map((value, i) => util.lerp(value, to[i], t) - (i === 1 ? 4 * t * (1 - t) * 0.7 : 0));
      for (let i = 0; i < flags; i++) {
        const [a, b] = [along(i / flags), along((i + 0.75) / flags)];
        const tip = a.map((value, k) => (value + b[k]) / 2 - (k === 1 ? 0.36 : 0));
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          "position",
          new THREE.Float32BufferAttribute([a, b, tip, b, a, tip].flat(), 3),
        );
        geometry.computeVertexNormals();
        add(geometry, FLAGS[i % FLAGS.length]);
        rod(a, along((i + 1) / flags), 0.012, PAINT.iron, 3);
      }
    }

    return { parts, add, box, rod, post, slab, railing, planter, diner, table, parasol, bunting };
  }

  /** Build the two-storey house boat, with her roof terrace under its awning and a deck under a white tent. */
  function addHouseBoat(builder) {
    const { box, post, slab, railing, planter, table, parasol, rod, add } = builder;
    slab(HOUSE_HULL, [-0.4, 0.55], PAINT.hull, PAINT.hull);
    slab(HOUSE_HULL, [0.55, 0.9], PAINT.topsides, PAINT.deck);
    const [along0, along1, half, eaves] = [2.4, 13.6, 2.25, 3.45];
    box([along0, along1], [0.9, eaves], [-half, half], PAINT.cream);
    for (const out of [-half, half]) {
      for (let y = 1.2; y < 1.9; y += 0.25)
        box([along0, along1], [y, y + 0.03], [out - 0.02, out + 0.02], PAINT.board);
      for (let along = along0 + 0.5; along + 1.2 < along1; along += 1.6) {
        box([along, along + 1.2], [1.9, 2.95], [out - 0.03, out + 0.03], PAINT.white);
        box([along + 0.1, along + 1.1], [2, 2.85], [out - 0.05, out + 0.05], PAINT.glass);
      }
    }
    for (const along of [along0, along1])
      for (const out of [-half, -half * 0.33, half * 0.33, half])
        post(along, out, [0.9, eaves + 0.6], 0.09, PAINT.teal);
    box([along0 - 0.1, along1 + 0.1], [eaves - 0.12, eaves], [-half - 0.1, half + 0.1], PAINT.teal);
    box([along0, along1], [eaves, eaves + 0.08], [-half, half], PAINT.deck);
    for (const out of [-half, half]) railing([along0, out], [along1, out], eaves, PAINT.white);
    for (const along of [along0, along1])
      railing([along, -half], [along, half], eaves, PAINT.white);
    for (const out of [-1.3, 1.3]) {
      box([along0 - 0.35, along0], [1, 1.75], [out - 0.5, out + 0.5], PAINT.board);
      planter(along0 - 0.2, out - 0.25, 1.75);
      planter(along0 - 0.2, out + 0.25, 1.75);
    }
    for (const out of [-2.2, -0.8, 0.8, 2.2]) planter(1.3, out * 0.85, 0.9);

    const awning = { along: [3.4, 9.4], out: 1.8, y: eaves + 2.25 };
    for (const along of awning.along)
      for (const out of [-awning.out, awning.out])
        post(along, out, [eaves, awning.y], 0.05, PAINT.white);
    box(
      [awning.along[0] - 0.3, awning.along[1] + 0.3],
      [awning.y, awning.y + 0.18],
      [-awning.out - 0.3, awning.out + 0.3],
      PAINT.pink,
    );
    for (let along = awning.along[0] - 0.1; along <= awning.along[1] + 0.2; along += 0.45)
      for (const out of [-awning.out - 0.3, awning.out + 0.3])
        add(
          new THREE.SphereGeometry(0.2, 6, 4, 0, Math.PI * 2, Math.PI / 2).translate(
            ...at(along, awning.y, out),
          ),
          PAINT.pink,
        );
    for (const along of [4.4, 7.4]) for (const out of [-0.9, 1]) table(along, out, eaves + 0.08);
    parasol(11.6, 0, eaves + 0.08, [PAINT.pink, PAINT.canvas], 1.7);
    table(11.6, -0.9, eaves + 0.08);
    table(11.6, 0.95, eaves + 0.08);

    for (const out of [-2.75, 2.75]) {
      railing([13.8, out], [20.4, out], 0.9);
      for (const along of [3, 5.4, 7.8, 10.2, 12.6]) planter(along, out * 0.93, 0.9);
    }
    for (const along of [15.4, 18.6]) for (const out of [-1.4, 1.4]) table(along, out, 0.9);
    for (const along of [14.6, 20.2])
      for (const out of [-2.3, 2.3]) post(along, out, [0.9, 3.4], 0.05, PAINT.white);
    const tent = new THREE.ConeGeometry(1, 1.1, 4, 1, true).rotateY(Math.PI / 4);
    add(
      tent
        .scale(3.6, 1, 4.2)
        .rotateY(line.angle)
        .translate(...at(17.4, 3.9, 0)),
      PAINT.canvas,
    );
    const under = tent.clone();
    under.index.array.reverse();
    under.computeVertexNormals();
    add(under, PAINT.canvas);
    rod(at(17.4, 4.4, 0), at(17.4, 5.1, 0), 0.04, PAINT.white);
  }

  /** Build the dining barge, with her little deckhouse, parasols and a mast. */
  function addBarge(builder) {
    const { box, post, slab, railing, planter, table, parasol, add } = builder;
    slab(BARGE_HULL, [-0.4, 0.3], PAINT.hull, PAINT.hull);
    slab(BARGE_HULL, [0.3, 1.2], PAINT.topsides, PAINT.deck);
    for (const out of [-2.3, 2.3]) {
      railing([21.4, out], [33, out], 1.2);
      for (const along of out < 0 ? [25.5, 28.5] : [22, 25.5, 28.5]) planter(along, out * 0.9, 1.2);
    }
    for (const [first, out] of [
      [25.4, -1],
      [24.4, 1.15],
    ])
      for (const along of [first, 27.4, 29.6]) table(along, out, 1.2);
    parasol(25.8, 0, 1.2, [PAINT.rose, PAINT.canvas], 1.7);
    parasol(28.8, 0.3, 1.2, [PAINT.pink, PAINT.canvas], 1.6);
    box([31, 33], [1.2, 3.3], [-1.1, 1.1], PAINT.cream);
    box([30.85, 33.15], [3.3, 3.45], [-1.25, 1.25], PAINT.teal);
    box([33, 33.06], [1.25, 2.95], [-0.45, 0.45], PAINT.wood);
    planter(32, 0, 3.45);
    post(22.2, 0, [1.2, 7.2], 0.07, PAINT.white);
    for (const [along, out] of [
      [33.7, -1],
      [33.7, 1],
    ])
      add(
        new THREE.TorusGeometry(0.32, 0.09, 5, 10)
          .rotateY(line.angle + Math.PI / 2)
          .translate(...at(along, 1.75, out)),
        PAINT.ring,
      );
  }

  /** Build the wooden pontoon at the upstream end, with its black locker and tall piles. */
  function addPontoon({ box, post, slab }) {
    slab(PONTOON, [-0.2, 0.45], PAINT.timber, PAINT.deck);
    for (let along = 34.6; along < 39.5; along += 0.45)
      box([along, along + 0.05], [0.44, 0.47], [-1.3, 1.3], PAINT.timber);
    box([36.4, 38.6], [0.45, 1.45], [0.1, 1], PAINT.black);
    post(35, -1.05, [-2, 5.6], 0.19, PAINT.timber);
    post(35.2, 1.05, [-2, 5.2], 0.17, PAINT.rust);
  }

  /** Raise a landing over the barge's deck for the gangway to leave from, with steps down from it along her side. */
  function addGangwayHead({ box, post, railing }) {
    const { along, from, width, height } = GANGWAY;
    const [start, end] = [along - width / 2, along + width / 2];
    const inner = from + 0.95;
    box([start, end], [height - 0.1, height], [from, inner], PAINT.deck);
    for (const place of [start + 0.06, end - 0.06])
      for (const out of [from + 0.06, inner - 0.06])
        post(place, out, [DECK, height], 0.05, PAINT.teal);
    railing([end, from], [end, inner], height);
    railing([end, inner], [start, inner], height);
    const [steps, tread] = [5, 0.28];
    for (let i = 1; i <= steps; i++) {
      const y = height - ((height - DECK) * i) / (steps + 1);
      const edge = start - (i - 1) * tread;
      box([edge - tread, edge], [y - 0.06, y], [from + 0.05, inner], PAINT.deck);
      for (const out of [from + 0.09, inner - 0.04])
        box([edge - tread, edge], [y - 0.24, y - 0.06], [out - 0.03, out + 0.03], PAINT.teal);
    }
  }

  /** Build the gangway across to the quay, the post there and the bunting from it. */
  function addLanding(builder) {
    const { parts, post, bunting } = builder;
    addGangwayHead(builder);
    const ground = WeirPool.world.LEVELS.ground;
    parts.push(
      ...util.gangwayParts(
        at(GANGWAY.along, GANGWAY.height - 0.05, GANGWAY.from),
        at(GANGWAY.along, ground + 0.08, QUAY - 0.6),
        { width: GANGWAY.width, railColor: PAINT.teal, deckColor: PAINT.deck },
      ),
    );
    const [along, out] = [13, QUAY - 0.8];
    post(along, out, [ground, ground + 4.4], 0.09, PAINT.iron);
    bunting(at(along, ground + 4.3, out), at(22.2, 7.1, 0));
    bunting(at(22.2, 7.1, 0), at(35, 5.5, -1.05));
  }

  /** Paint the name board for her downstream end and her river side. */
  function createSigns() {
    const map = util.canvasTexture(512, 160, (context) => {
      context.fillStyle = "#eee5c6";
      context.fillRect(0, 0, 512, 160);
      context.strokeStyle = "#5fa7a0";
      context.lineWidth = 12;
      context.strokeRect(6, 6, 500, 148);
      context.fillStyle = "#3d5c57";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.font = "bold 76px Georgia, serif";
      context.fillText("PEGGY JEAN", 256, 68, 470);
      context.font = "28px Georgia, serif";
      context.fillText("AT RIVERSIDE GREEN", 256, 124, 470);
    });
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
    return [
      { place: at(2.22, 2.7, 0), size: [3.4, 1.06], turn: line.angle + Math.PI },
      { place: at(8, 3.85, 2.34), size: [4, 0.9], turn: line.angle - Math.PI / 2 },
    ].map(({ place, size, turn }) => {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(...size), material);
      sign.position.set(...place);
      sign.rotation.y = turn;
      sign.name = "peggy-jean-sign";
      return sign;
    });
  }

  /**
   * Build her and all that goes with her.
   * @returns {THREE.Object3D[]} One mesh of everything flat-coloured, then her two signs.
   */
  function moor() {
    const builder = createBuilder();
    addHouseBoat(builder);
    addBarge(builder);
    addPontoon(builder);
    addLanding(builder);
    const mesh = new THREE.Mesh(
      util.mergeParts(builder.parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    );
    mesh.name = "peggy-jean";
    mesh.castShadow = mesh.receiveShadow = true;
    return [mesh, ...createSigns()];
  }

  return { rafts, draw, moor };
})();
