/*
 * The two houses between Water Lane and the white hall on Richmond's quay: the brown brick one on the corner, with small-paned sashes
 * under shallow brick arches, a painted plinth and rounded steps, and its buff neighbour with a full-height splayed bay, white oriels and
 * arched dormers. After street-level photographs.
 *
 * Places are in the frame of src/water-lane.js, and heights are in metres over the quay.
 */
WeirPool.waterLaneFronts = (() => {
  const PAINT = {
    brown: 0x7a614a,
    head: 0x68503c,
    sill: 0x57504a,
    plinth: 0x3a424b,
    buff: 0xb1966f,
    buffDark: 0x9c825f,
    door: 0x22262b,
    awning: 0x2f5fa8,
    planter: 0x34548c,
  };
  const EAVES = 10.2;
  const FRONT = 18;
  const BACK = 30;
  const BRICK = [-18, -8];
  const BUFF = [-8, 3];
  /** The lower range behind the corner house. */
  const RANGE = [-18, -9, 30, 44];
  /** Heights of the feet of each floor's windows. */
  const FLOORS = [1.2, 4.45, 7.75];

  /** Put rows of small-paned sashes under brick arches in a wall, at places along it and heights of their feet. */
  function addArchedSashes(kit, wall, places, feet) {
    for (const s of places)
      for (const foot of feet)
        kit.addPanedSash(wall, [s, foot, 1.12, 1.9], { head: PAINT.head, sill: PAINT.sill });
  }

  /** Hang a blue sloping awning over a door, by the middle of it. */
  function addAwning(kit, wall, middle, [low, high], half) {
    const corners = [
      wall.at(middle - half, low, 0.75),
      wall.at(middle + half, low, 0.75),
      wall.at(middle + half, high, 0.05),
      wall.at(middle - half, high, 0.05),
    ];
    const uvs = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    kit.addPanel(kit.surfaces.plain, corners, uvs, PAINT.awning);
    kit.addBar(wall, [middle - half, middle + half], [low - 0.24, low], [0.68, 0.75], PAINT.awning);
  }

  /** Lay rounded steps up to a door, the lowest the widest, with a black handrail down each side. */
  function addRoundedSteps(kit, frame, u, rise) {
    const { surfaces, COLOR } = kit;
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const radius = 0.95 + (steps - 1 - i) * 0.3;
      const [low, high] = [(rise * i) / steps, (rise * (i + 1)) / steps];
      const rim = Array.from({ length: 9 }, (_, k) => {
        const angle = (k / 8) * Math.PI;
        return [u - Math.cos(angle) * radius, FRONT - Math.sin(angle) * radius];
      });
      rim.slice(1).forEach((to, k) => {
        const riser = kit.createWall(frame, rim[k], to);
        kit.cladStrip(riser, [low, high], surfaces.plain, 0x9b907c);
      });
      kit.addDeck(frame, rim, high, COLOR.stone);
    }
    for (const side of [-1, 1]) {
      const rail = kit.createWall(frame, [u + side, FRONT], [u + side * 1.35, FRONT - 1.75]);
      kit.addBrace(rail, [0, rise + 0.95], [rail.length, 0.95], COLOR.black, 0.06);
      for (const [s, foot] of [
        [0.1, rise],
        [rail.length, 0],
      ])
        kit.addBar(rail, [s - 0.04, s + 0.04], [0, foot + 0.97], [0, 0.08], COLOR.black);
    }
  }

  /** Build the corner house, dressing its front to the river and its long side up the lane, and the range behind it. */
  function addCornerHouse(kit, frame) {
    const { surfaces, COLOR } = kit;
    const rect = [...BRICK, FRONT, BACK];
    kit.addMass(frame, rect, [-0.05, EAVES], surfaces.brick, PAINT.brown);
    kit.addSlopedRoof(frame, rect, { eaves: EAVES, crown: 13.2, inset: 2.8, color: COLOR.tile });
    kit.addMass(frame, RANGE, [-0.1, 9.6], surfaces.brick, PAINT.brown);
    kit.addSlopedRoof(frame, RANGE, { eaves: 9.6, crown: 12, inset: 3, color: COLOR.slate });
    const { front, left: near } = kit.wallsOf(frame, rect);
    const { left: far } = kit.wallsOf(frame, RANGE);

    addArchedSashes(kit, front, [1.7, 8.3], FLOORS);
    addArchedSashes(kit, front, [5], FLOORS.slice(1));
    addArchedSashes(kit, near, [2, 5.4, 9.2], FLOORS);
    addArchedSashes(kit, far, [2, 5, 9, 12], [1.2, 4.1, 6.95]);
    for (const wall of [near, far, front])
      kit.addBar(wall, [0, wall.length], [-0.1, 1.05], [0, 0.07], PAINT.plinth);
    for (const wall of [near, front]) {
      kit.addBar(wall, [-0.1, wall.length + 0.1], [9.86, 10.08], [0, 0.16], COLOR.offWhite);
      kit.addBar(wall, [-0.1, wall.length + 0.1], [10.08, 10.22], [0, 0.32], COLOR.charcoal);
    }
    for (const [wall, s] of [
      [front, 0.18],
      [front, front.length - 0.1],
      [far, far.length - 0.1],
    ])
      kit.addBar(wall, [s - 0.06, s + 0.06], [1.05, 9.9], [0, 0.13], COLOR.black);

    const rise = 0.8;
    kit.addPatch(front, [4.25, rise, 1.5, 2.45], surfaces.plain, COLOR.black, 0.09);
    kit.addPatch(front, [4.36, rise, 0.62, 2.1], surfaces.plain, PAINT.door, 0.13);
    kit.addPatch(front, [5.02, rise, 0.62, 2.1], surfaces.plain, PAINT.door, 0.13);
    kit.addPatch(front, [4.44, rise + 0.7, 0.46, 1.25], surfaces.plain, 0x4b5a63, 0.17);
    kit.addPatch(front, [5.1, rise + 0.7, 0.46, 1.25], surfaces.plain, 0x4b5a63, 0.17);
    addAwning(kit, front, 5, [3.35, 3.85], 1.05);
    addRoundedSteps(kit, frame, BRICK[0] + 5, rise);
    kit.addChimney(frame, [-8.6, -7.6, 21, 22.9], [10, 14.4], {
      pots: 3,
      color: 0x806142,
      potColor: COLOR.tile,
    });
  }

  /** Carry the splayed bay up all three floors: a broad window to the slip, then the door with sashes over it. */
  function addSplayedBay(kit, frame) {
    const { surfaces, COLOR } = kit;
    const plan = [
      [-7.85, FRONT],
      [-5.7, 16.3],
      [-3.1, 16.3],
      [-1.5, FRONT],
    ];
    const faces = plan.slice(1).map((to, i) => kit.createWall(frame, plan[i], to));
    const look = { sill: COLOR.offWhite };
    faces.forEach((face, i) => {
      kit.cladStrip(face, [-0.05, EAVES + 0.5], surfaces.render, PAINT.buff);
      const width = [1.9, 1.05, 1.05][i];
      for (const foot of FLOORS) {
        if (i === 1 && foot === FLOORS[0]) continue;
        kit.addPanedSash(face, [face.length / 2, foot, width, 2], look);
      }
      for (const y of [3.85, 7.1])
        kit.addBar(face, [0, face.length], [y, y + 0.1], [0, 0.06], PAINT.buffDark);
      kit.addBar(face, [0, face.length], [-0.05, 0.55], [0, 0.05], PAINT.buffDark);
      kit.addBar(face, [-0.05, face.length + 0.05], [10.55, 10.75], [0, 0.15], COLOR.offWhite);
    });
    kit.addDeck(frame, plan, 10.7, COLOR.slate);
    const [, middle] = faces;
    kit.addPatch(middle, [0.7, 0, 1.2, 2.5], surfaces.plain, PAINT.door, 0.06);
    addAwning(kit, middle, 1.3, [2.75, 3.25], 0.85);
    for (const s of [0.3, 2.3]) {
      kit.addBar(middle, [s - 0.24, s + 0.24], [0, 0.95], [0.35, 0.83], PAINT.planter);
      kit.addTopiary(middle.at(s, 0.95, 0.59), 0.34, COLOR.box);
    }
    for (const s of [0.4, 0.95, 1.6, 2.2])
      kit.addTopiary(middle.at(s, 10.65, -0.25), 0.24, COLOR.box);
  }

  /** Project a white timber oriel from each upper floor, with a buff panel between them and a small window under. */
  function addOriels(kit, frame) {
    const { surfaces, COLOR } = kit;
    const [from, to, face] = [0.1, 2.5, 17.3];
    const rect = [from, to, face, FRONT];
    kit.addMass(frame, rect, [3.9, 9.95], surfaces.render, PAINT.buff);
    for (const foot of FLOORS.slice(1)) {
      const box = [from - 0.06, to + 0.06, face - 0.06, FRONT];
      kit.addMass(frame, box, [foot - 0.2, foot + 2.1], surfaces.plain, COLOR.white);
      const { front, left, right } = kit.wallsOf(frame, box);
      kit.addPanedSash(front, [front.length / 2, foot, 2.2, 1.9], { panes: [4, 4] });
      for (const side of [left, right])
        kit.addPanedSash(side, [side.length / 2, foot, 0.56, 1.9], { panes: [1, 4] });
    }
    kit.addMass(
      frame,
      [from - 0.12, to + 0.12, face - 0.12, FRONT],
      [9.9, 10.05],
      surfaces.plain,
      COLOR.slate,
    );
    const wall = kit.createWall(frame, [BUFF[0], FRONT], [BUFF[1], FRONT]);
    kit.addPanedSash(wall, [9.3, 1, 1.5, 1.7], { sill: COLOR.offWhite });
  }

  /** Set a white-fronted dormer in the roof, with so many arched lights under its gable and a balcony before it. */
  function addArchedDormer(kit, frame, middle, lights) {
    const { surfaces, COLOR } = kit;
    const half = lights * 0.55 + 0.15;
    const rect = [middle - half, middle + half, 18.15, 21.4];
    const [foot, eaves, crown] = [EAVES, 12.1, 12.1 + half * 0.8];
    kit.addMass(frame, rect, [foot, eaves], surfaces.render, PAINT.buff);
    const { front: face } = kit.wallsOf(frame, rect);
    const gable = [
      [0, foot],
      [half * 2, foot],
      [half * 2, eaves],
      [half, crown],
      [0, eaves],
    ];
    kit.clad(face, gable, surfaces.plain, COLOR.white, 0.04);
    for (let i = 0; i < lights; i++) {
      const s = 0.15 + 0.55 + i * 1.1;
      kit.clad(face, kit.archOf(s, foot + 0.35, 0.84, 1.75), surfaces.plain, 0x46545d, 0.09);
      kit.addPatch(face, [s - 0.03, foot + 0.35, 0.06, 1.7], surfaces.plain, COLOR.white, 0.13);
      kit.addPatch(face, [s - 0.42, foot + 1.3, 0.84, 0.06], surfaces.plain, COLOR.white, 0.13);
    }
    for (const s of [0, half * 2]) {
      const lip = s === 0 ? -0.15 : 0.15;
      kit.addPanel(
        surfaces.roof,
        [
          face.at(s + lip, eaves - 0.1, 0.2),
          face.at(half, crown + 0.06, 0.2),
          face.at(half, crown + 0.06, -3.2),
          face.at(s + lip, eaves - 0.1, -3.2),
        ],
        [
          [0, 0],
          [0, 1.2],
          [3.4, 1.2],
          [3.4, 0],
        ],
        COLOR.tile,
      );
    }
    const rail = [
      [middle - half, 18.02],
      [middle + half, 18.02],
    ];
    kit.addRailing(frame, rail, EAVES + 0.1, COLOR.white, 0.75);
  }

  /** Build the buff house beside the corner one. */
  function addBuffHouse(kit, frame) {
    const { surfaces, COLOR } = kit;
    const rect = [...BUFF, FRONT, BACK];
    kit.addMass(frame, rect, [-0.05, EAVES], surfaces.render, PAINT.buff);
    kit.addSlopedRoof(frame, rect, { eaves: EAVES, crown: 13.2, inset: 2.8, color: COLOR.tile });
    const { front } = kit.wallsOf(frame, rect);
    kit.addBar(front, [0, front.length], [10, 10.2], [0, 0.2], COLOR.offWhite);
    addSplayedBay(kit, frame);
    addOriels(kit, frame);
    addArchedDormer(kit, frame, -4.6, 2);
    addArchedDormer(kit, frame, 0.6, 1);
  }

  /**
   * Build both houses.
   * @param {object} kit From createBuildingKit.
   * @param {object} frame The frame of src/water-lane.js.
   */
  function build(kit, frame) {
    addCornerHouse(kit, frame);
    addBuffHouse(kit, frame);
  }

  return { build };
})();
