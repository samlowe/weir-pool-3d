/*
 * Quay West, the stepped red brick flats over the lawn by the Boathouse, after a photograph from the lawn: two blocks of three floors,
 * each floor set back behind a terrace with a deep brick parapet, short raked walls between the terraces, and slate-roofed penthouses.
 * It stands on its outline in OpenStreetMap. The back and the far end are out of the photograph, and are taken to be plainer.
 */

/**
 * Build Quay West with its patios and planting.
 * @returns {THREE.Group} All of it.
 */
WeirPool.createQuayWest = () => {
  const { seededRandom, lerp } = WeirPool.util;
  const kit = WeirPool.createBuildingKit({ name: "quay-west", seed: 1972 });
  const { surfaces, createWall, wallsOf, addPanel, addDeck, addMass, addBar, addOpening } = kit;
  const random = seededRandom(1973);
  /** Measured to the right along the river front, up, and inland, as seen from the lawn. */
  const ALONG = [-0.8, -0.6];
  const frame = kit.createFrame([-207.9, 0.2], ALONG);
  /** Where a resident stands on the raised lawn, by the gap in the hedge before the first flat's terrace. */
  const RESIDENT_AT = [3.3, 0.3, -4.3];

  const COLOR = {
    brick: 0x8a6350,
    coping: 0x6e4a3d,
    rake: 0x9c8071,
    joinery: 0x4a3029,
    rail: 0x1b1d1f,
    paving: 0x8a7f76,
    slate: 0x55524f,
    glass: 0x46545c,
    white: 0xe9e9e4,
    lead: 0x72827d,
    pot: 0xb4683f,
  };
  const FLOORS = 3;
  const FLOOR = 2.9;
  /** Metres that each floor stands back from the one below, and that the parapet of its terrace rises above it. */
  const STEP = 1.6;
  const PARAPET = 0.95;
  const FIN = { half: 0.18, proud: 0.14, top: 2.95 };
  const RECESS = 0.22;
  const ROOF = FLOORS * FLOOR;

  /** The two blocks: where each runs from and to along the front, its front and back, and how many flats wide it is. */
  const BLOCKS = [
    { from: 0, to: 15.6, front: 0, back: 21.5, bays: 4 },
    { from: 19, to: 38.5, front: 3.2, back: 24.4, bays: 5 },
  ];
  const faceOf = ({ front }, floor) => front + floor * STEP;
  const bayOf = ({ from, to, bays }) => (to - from) / bays;

  /** Extrude an outline of [inland, height] points, listed round a convex shape, between two places along the front. */
  function addSlab([u0, u1], outline, surface, color) {
    for (const u of [u0, u1])
      addPanel(
        surface,
        (u === u0 ? outline : outline.slice().reverse()).map(([v, y]) => frame.at(u, y, v)),
        u === u0 ? outline : outline.slice().reverse(),
        color,
      );
    let run = 0;
    outline.forEach(([v, y], i) => {
      const [nextV, nextY] = outline[(i + 1) % outline.length];
      const length = Math.hypot(nextV - v, nextY - y);
      addPanel(
        surface,
        [
          frame.at(u1, y, v),
          frame.at(u0, y, v),
          frame.at(u0, nextY, nextV),
          frame.at(u1, nextY, nextV),
        ],
        [
          [u1, run],
          [u0, run],
          [u0, run + length],
          [u1, run + length],
        ],
        color,
      );
      run += length;
    });
  }

  /** Glaze an opening: white sliding doors, with a brown-framed light to one side of them. */
  function addGlazing(wall, [from, foot, width, height], isLightFirst) {
    const [light, edge] = [width * 0.24, 0.09];
    addBar(wall, [from, from + width], [foot, foot + height], [0, 0.03], COLOR.joinery);
    const lightFrom = isLightFirst ? from : from + width - light;
    const doorsFrom = isLightFirst ? from + light : from;
    const pane = [lightFrom + edge, foot + edge, light - edge * 2, height - edge * 2];
    addOpening(wall, "square", pane, 0.06);
    const doors = kit.pick(["casement", "casement", "casementCurtained"]);
    addOpening(
      wall,
      doors,
      [doorsFrom + 0.05, foot + 0.05, width - light - 0.1, height - 0.13],
      0.07,
    );
  }

  /** Lay brick round a floor's openings, so that its windows stand back in the wall, and glaze them. */
  function addFloorFront(block, floor) {
    const { from, to, bays } = block;
    const face = faceOf(block, floor);
    const base = floor * FLOOR;
    const front = createWall(frame, [from, face], [to, face]);
    const inner = createWall(frame, [from, face + RECESS], [to, face + RECESS]);
    const bay = bayOf(block);
    const [margin, head] = [0.48, base + 2.25];
    const brick = (along, heights) =>
      addBar(front, along, heights, [-RECESS, 0], COLOR.brick, surfaces.brick);
    for (let i = 0; i < bays; i++) {
      const [left, right] = [i * bay, (i + 1) * bay];
      brick([left, left + margin], [base, head]);
      brick([right - margin, right], [base, head]);
      const opening = [left + margin, base + 0.08, bay - margin * 2, head - base - 0.08];
      addGlazing(inner, opening, i % 2 === 0);
    }
    brick([0, front.length], [head, base + FLOOR + PARAPET]);
    addBar(
      front,
      [-0.03, front.length + 0.03],
      [base + FLOOR + PARAPET, base + FLOOR + PARAPET + 0.08],
      [-RECESS - 0.04, 0.04],
      COLOR.coping,
      surfaces.brick,
    );
  }

  /** Run black rails along the front between two places, above a height, on thin posts. */
  function addRails(from, to, v, heights) {
    const wall = createWall(frame, [from, v], [to, v]);
    for (const y of heights)
      addBar(wall, [0, wall.length], [y - 0.02, y + 0.02], [-0.02, 0.02], COLOR.rail);
    const posts = Math.max(1, Math.round(wall.length / 1.3));
    const top = heights[heights.length - 1];
    for (let i = 0; i <= posts; i++) {
      const along = lerp(0.03, wall.length - 0.03, i / posts);
      addBar(
        wall,
        [along - 0.02, along + 0.02],
        [heights[0] - 0.2, top],
        [-0.025, 0.025],
        COLOR.rail,
      );
    }
  }

  /** Raise the raked wall between two terraces on one floor, from the parapet in front up to the brick of the floor above. */
  function addFin(u, block, floor) {
    const face = faceOf(block, floor);
    const base = floor * FLOOR;
    const [front, back] = [face - STEP - FIN.proud, face - FIN.proud];
    const [low, high] = [base + PARAPET + 0.14, base + FIN.top];
    const foot = floor ? base - FLOOR + FIN.top : 0;
    const sides = [u - FIN.half, u + FIN.half];
    const outline = [
      [front, foot],
      [front, low],
      [back, high],
      [face + 0.1, high],
      [face + 0.1, foot],
    ];
    addSlab(sides, outline, surfaces.brick, COLOR.brick);
    const lip = [
      [front - 0.04, low - 0.03],
      [front - 0.04, low + 0.07],
      [back, high + 0.07],
      [back, high - 0.03],
    ];
    addSlab([sides[0] - 0.04, sides[1] + 0.04], lip, surfaces.brick, COLOR.rake);
  }

  /** Raise the stub of wall that ends a row of fins above the roof's parapet. */
  function addMerlon(u, block) {
    const face = faceOf(block, FLOORS - 1);
    const [half, top] = [0.33, ROOF + PARAPET + 0.42];
    const rect = [u - half, u + half, face - FIN.proud, face + 0.42];
    addMass(frame, rect, [ROOF + 0.05, top], surfaces.brick, COLOR.brick);
    const cap = [rect[0] - 0.04, rect[1] + 0.04, rect[2] - 0.04, rect[3] + 0.04];
    addMass(frame, cap, [top, top + 0.08], surfaces.brick, COLOR.coping);
  }

  /** Fix a rainwater pipe with its hopper to the brick band above a floor, beside a fin. */
  function addDownpipe(u, block, floor) {
    const face = faceOf(block, floor);
    const wall = createWall(frame, [u - 0.5, face], [u + 0.5, face]);
    const top = (floor + 1) * FLOOR + 0.3;
    addBar(wall, [0.44, 0.56], [floor * FLOOR, top], [0.02, 0.13], COLOR.rail);
    addBar(wall, [0.36, 0.64], [top, top + 0.3], [0, 0.24], COLOR.rail);
  }

  /** Stand a potted plant on a terrace. */
  function addPot(u, floor, v) {
    const y = floor * FLOOR;
    addMass(
      frame,
      [u - 0.17, u + 0.17, v - 0.17, v + 0.17],
      [y, y + 0.45],
      surfaces.plain,
      COLOR.pot,
    );
    const [x, top, z] = frame.at(u, y + 0.35, v);
    kit.addTopiary([x, top, z], 0.3 + random() * 0.16, kit.pick([0x55713a, 0x6d8445, 0x3f5c33]));
  }

  /** Build a block's floors, terraces, fins, rails and pipes. */
  function addBlock(block) {
    const { from, to, back, bays } = block;
    const bay = bayOf(block);
    for (let floor = 0; floor < FLOORS; floor++) {
      const face = faceOf(block, floor);
      const rect = [from, to, face + RECESS, back];
      addMass(
        frame,
        rect,
        [floor * FLOOR, (floor + 1) * FLOOR],
        surfaces.brick,
        COLOR.brick,
        COLOR.paving,
      );
      addFloorFront(block, floor);
      for (let i = 0; i < bays; i++) {
        const [left, right] = [from + i * bay + FIN.half, from + (i + 1) * bay - FIN.half];
        if (floor) {
          const crest = floor * FLOOR + PARAPET;
          addRails(left, right, face - STEP + 0.1, [crest + 0.16, crest + 0.3]);
          if (random() < 0.6) addPot(lerp(left, right, kit.pick([0.12, 0.88])), floor, face - 0.75);
        } else if (block.front === 0)
          addRails(left, right, face - STEP + 0.05, [0.3, 0.5, 0.7, 0.9, 1.1]);
      }
    }
    for (let i = 0; i <= bays; i++) {
      const u = Math.min(Math.max(from + i * bay, from + FIN.half), to - FIN.half);
      for (let floor = 0; floor < FLOORS; floor++) {
        addFin(u, block, floor);
        if (i % 2 === 0) addDownpipe(u + (i === bays ? -0.5 : 0.5), block, floor);
      }
      addMerlon(Math.min(Math.max(u, from + 0.33), to - 0.33), block);
    }
    const roofEdge = faceOf(block, FLOORS - 1) + 0.12;
    const crest = ROOF + PARAPET;
    const open = block.front ? bays - 2 : 0;
    const last = block.front ? bays : 1;
    for (let i = open; i < last; i++)
      addRails(from + i * bay + 0.35, from + (i + 1) * bay - 0.35, roofEdge, [
        crest + 0.2,
        crest + 0.34,
        crest + 0.48,
      ]);
  }

  /** Lay a rooflight on the front slope of a roof, by the share of the way up it and along the front. */
  function addSlopeLight([from, to], { v, eaves, crown, inset }) {
    const at = (u, share) =>
      frame.at(u, lerp(eaves, crown, share) + 0.07, v + inset * share - 0.03);
    const corners = [at(from, 0.22), at(to, 0.22), at(to, 0.78), at(from, 0.78)];
    const uvs = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    addPanel(surfaces.plain, corners, uvs, COLOR.glass);
  }

  /** Build a penthouse: brown timber and glass under a hipped slate roof with a row of rooflights. */
  function addPenthouse([u0, u1, v0, v1], { eaves, crown, inset, lights }) {
    addMass(frame, [u0, u1, v0, v1], [ROOF, eaves], surfaces.brick, COLOR.brick);
    const { front, left, right } = wallsOf(frame, [u0, u1, v0, v1]);
    for (const wall of [front, left, right]) {
      const panes = Math.round(wall.length / 1.5);
      kit.addBarredWindow(
        wall,
        [0.4, ROOF + 0.35, wall.length - 0.8, eaves - ROOF - 0.6],
        [panes, 1],
        { frame: COLOR.joinery, glass: COLOR.glass },
      );
    }
    kit.addSlopedRoof(frame, [u0, u1, v0, v1], { eaves, crown, inset, color: COLOR.slate });
    const first = u0 + inset + 0.3;
    const pitch = (u1 - inset - 0.3 - first) / lights;
    for (let i = 0; i < lights; i++)
      addSlopeLight([first + i * pitch + 0.2, first + (i + 1) * pitch - 0.2], {
        v: v0,
        eaves,
        crown,
        inset,
      });
  }

  /** Build an eight-sided glazed lantern under a lead roof, by its middle. */
  function addLantern([u, v], radius, [foot, eaves, tip]) {
    const corner = (i, reach = radius) => {
      const angle = ((i + 0.5) / 8) * Math.PI * 2;
      return [u + Math.cos(angle) * reach, v + Math.sin(angle) * reach];
    };
    for (let i = 0; i < 8; i++) {
      const wall = createWall(frame, corner(i), corner(i + 1));
      kit.cladStrip(wall, [foot, eaves], surfaces.plain, COLOR.white);
      kit.addPatch(
        wall,
        [0.09, foot + 0.55, wall.length - 0.18, eaves - foot - 0.7],
        surfaces.plain,
        COLOR.glass,
        0.04,
      );
      const [[a, b], [c, d]] = [corner(i, radius + 0.25), corner(i + 1, radius + 0.25)];
      addPanel(
        surfaces.plain,
        [frame.at(a, eaves, b), frame.at(c, eaves, d), frame.at(u, tip, v)],
        [
          [0, 0],
          [1, 0],
          [0.5, 1],
        ],
        COLOR.lead,
      );
    }
  }

  /** Join the blocks with the brick staircase that stands back between them, up a few steps from the lawn. */
  function addStaircase() {
    const [from, to, front, back] = [15.6, 19, 7, 22.6];
    const top = ROOF + 1.1;
    addMass(frame, [from, to, front, back], [0, top], surfaces.brick, COLOR.brick, COLOR.paving);
    const wall = createWall(frame, [from, front], [to, front]);
    const look = { frame: COLOR.joinery, glass: COLOR.glass };
    kit.addBarredWindow(wall, [0.9, 0.75, 1.6, 2.2], [2, 1], look);
    kit.addBarredWindow(wall, [1, 3.5, 1.4, 5.2], [2, 5], look);
    addBar(
      wall,
      [-0.02, wall.length + 0.02],
      [top, top + 0.08],
      [-0.3, 0.04],
      COLOR.coping,
      surfaces.brick,
    );
    for (let i = 0; i < 4; i++) {
      const rect = [from, to, 0.4 + i * 0.4, front];
      addMass(frame, rect, [0, (i + 1) * 0.15], surfaces.brick, COLOR.coping, COLOR.paving);
    }
  }

  /** Put plain windows in the ends and the back of a block. */
  function addPlainWindows(block) {
    const { from, to, back } = block;
    const rear = createWall(frame, [to, back], [from, back]);
    const ends = [createWall(frame, [from, back], [from, faceOf(block, FLOORS - 1)])];
    if (block.front) ends.push(createWall(frame, [to, faceOf(block, FLOORS - 1)], [to, back]));
    for (const wall of [rear, ...ends]) {
      const isEnd = wall !== rear;
      const count = Math.floor(wall.length / (isEnd ? 5 : 3.9));
      for (let floor = 0; floor < FLOORS; floor++)
        for (let i = 0; i < count; i++) {
          const width = isEnd ? 1.1 : 1.9;
          const left = ((i + 0.5) * wall.length) / count - width / 2;
          const foot = floor * FLOOR + 0.95;
          addBar(
            wall,
            [left - 0.1, left + width + 0.1],
            [foot - 0.1, foot],
            [0, 0.12],
            COLOR.coping,
          );
          addOpening(wall, "casement", [left, foot, width, 1.3], 0.05);
        }
    }
    for (const wall of [rear, ...ends])
      addBar(
        wall,
        [0, wall.length],
        [ROOF, ROOF + PARAPET],
        [-0.25, 0.02],
        COLOR.brick,
        surfaces.brick,
      );
  }

  /** Run low garden walls forward from the fins of the second block, sloping down to the lawn. */
  function addGardenWalls(block) {
    const bay = bayOf(block);
    const start = block.front - STEP - FIN.proud;
    const reach = 2.4;
    for (let i = 0; i < block.bays; i++) {
      const u = block.from + i * bay + FIN.half;
      const outline = [
        [start - reach, 0],
        [start - reach, 0.85],
        [start, 1.25],
        [start, 0],
      ];
      addSlab([u - 0.14, u + 0.14], outline, surfaces.brick, COLOR.brick);
      const lip = outline.slice(1, 3);
      addSlab(
        [u - 0.18, u + 0.18],
        [...lip, ...lip.map(([v, y]) => [v, y + 0.08]).reverse()],
        surfaces.brick,
        COLOR.rake,
      );
    }
  }

  /** Grow a clump of arching sword-shaped leaves, by the [u, v] of its middle. */
  function addSpikyPlant([u, v], size, color) {
    const [x, y, z] = frame.at(u, 0.15, v);
    for (let i = 0; i < 54; i++) {
      const angle = random() * Math.PI * 2;
      const lift = lerp(0.15, 1.45, random());
      const length = size * lerp(0.75, 1, random());
      const [out, up] = [Math.cos(lift) * length, Math.sin(lift) * length];
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const half = 0.035 * size;
      const place = (share, height, side) => [
        x + cos * out * share - sin * side,
        y + size * 0.3 + height,
        z + sin * out * share + cos * side,
      ];
      const [middleUp, tipUp] = [up * 0.62, up * 0.88 - out * 0.12];
      addPanel(
        surfaces.plain,
        [
          place(0, 0, -half),
          place(0, 0, half),
          place(0.55, middleUp, half),
          place(0.55, middleUp, -half),
        ],
        Array(4).fill([0, 0]),
        color,
      );
      addPanel(
        surfaces.plain,
        [place(0.55, middleUp, -half), place(0.55, middleUp, half), place(1, tipUp, 0)],
        Array(3).fill([0, 0]),
        color,
      );
    }
  }

  /** Plant the beds before the flats: clipped hedges, rounded shrubs, some of them golden, and spiky cordylines. */
  function addPlanting() {
    const [green, dark, gold] = [0x4c6b34, 0x39562c, 0xa8a338];
    const [low, high] = BLOCKS;
    kit.addHedge(frame, [-0.6, 2.5], [-2.9, -2], 1.35, dark);
    for (const [from, to, height] of [
      [4.2, 5.8, 1],
      [8.6, 10.6, 1.2],
      [12, 15.2, 1.05],
    ])
      kit.addHedge(frame, [from, to], [-2.6, -1.9], height, dark);
    const addShrub = (u, v, radius, color) => {
      const [x, y, z] = frame.at(u, 0, v);
      kit.addTopiary([x, y, z], radius, color);
    };
    for (let u = low.from + 3; u < low.to + 0.6; u += 1.05)
      addShrub(u, -3.05 - random() * 0.35, 0.3 + random() * 0.22, random() < 0.3 ? gold : green);
    for (let u = high.from + 0.8; u < high.to + 0.8; u += 1.25)
      addShrub(u, -0.75 - random() * 0.4, 0.4 + random() * 0.4, random() < 0.2 ? gold : green);
    addSpikyPlant([7.6, -2.7], 1.7, 0xa3ad4c);
    addSpikyPlant([16.2, -1.6], 1.9, 0x5e2330);
    addSpikyPlant([21.2, -0.9], 1.6, 0x7f9a4a);
    addSpikyPlant([26.4, -0.8], 1.2, 0x6d8a48);
  }

  for (const block of BLOCKS) {
    addBlock(block);
    addPlainWindows(block);
    addDeck(
      frame,
      [
        [block.from, block.front - 2.1],
        [block.to, block.front - 2.1],
        [block.to, block.front + RECESS],
        [block.from, block.front + RECESS],
      ],
      0.06,
      COLOR.paving,
    );
  }
  addStaircase();
  addPenthouse([5.6, 15.1, 5.4, 14], { eaves: 10.6, crown: 12.5, inset: 2.6, lights: 5 });
  addPenthouse([19.6, 25, 8.6, 17], { eaves: 10.6, crown: 12.1, inset: 2.1, lights: 1 });
  addLantern([4, 6.2], 1.5, [ROOF, 10.9, 11.7]);
  addLantern([27.4, 9.2], 1.6, [ROOF, 11.2, 12.1]);
  addGardenWalls(BLOCKS[1]);
  addPlanting();
  kit.addMeshes();
  const [standX, standY, standZ] = frame.at(...RESIDENT_AT);
  kit.group.userData.lawnSpots = [{ at: [standX, standZ], along: ALONG, height: standY }];
  return kit.group;
};
