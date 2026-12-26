/*
 * The white villa between Radnor Gardens and Radnor House School, and the lawns that step down from it to the river. It is not on
 * OpenStreetMap: its looks are from the slideshow photograph on radnor-twickenham.org, taken from the air, and its place is worked out
 * from there by what is mapped about it, between the road behind and the school. The side away from the river is made up.
 */
WeirPool.radnorVilla = (() => {
  const { world, util, planting, radnorMoorings } = WeirPool;
  const { SCHOOL, bySchool } = radnorMoorings;
  const { ground: GROUND } = world.LEVELS;

  /** Metres that the upper lawn and the villa stand above the lawn by the river. */
  const TERRACE = 1.1;
  /** The upper lawn, as metres along the school's front and back from it, and how far its banks run out at the foot. */
  const UPPER_LAWN = { u: [-43.5, -14.6], v: [-12.4, 20.6] };
  const BANK_RUN = 1.7;
  /** The flight of steps between the two lawns, as metres along the school's front. */
  const LAWN_STEPS = [-23.4, -18.6];

  /** The villa's upstream corner, by the school's front, and the turn of its front from that, in radians. */
  const CORNER = [-42.4, 8];
  const TURN = 0.14;

  /** The river's edge below the garden, from upstream, and the steps to it, as metres along the edge and back from it. */
  const EDGE = { origin: [-789.9, -1289], along: [0.5123, -0.8588] };
  const RIVER_STEPS = { span: [0.7, 4.6], reach: [1.6, 4.6], foot: 0.12, drop: 0.95 };

  const PAINT = {
    white: 0xf1f1ee,
    trim: 0xffffff,
    shadow: 0xd9dadb,
    slate: 0x5b5a60,
    pot: 0xd8613a,
    shutter: 0x5c97b8,
    glass: 0x3b464f,
    rail: 0x9aa1a4,
    lawn: 0x9cbb55,
    stone: 0xa89d8a,
    riser: 0x7d6a5c,
    sand: 0xc9ad84,
    timber: 0x4f463c,
  };

  /** Where nothing grows but what is planted here. */
  planting.buildOver(
    [
      [-46, -15],
      [-13, -15],
      [-13, 6],
      [-16, 21],
      [-46, 21],
    ].map(([u, v]) => bySchool(u, v)),
  );

  /** Find how far a map position is along the river's edge below the garden, and back from it. */
  function byEdge(x, z) {
    const { origin, along } = EDGE;
    const [dx, dz] = [x - origin[0], z - origin[1]];
    return [dx * along[0] + dz * along[1], dx * along[1] - dz * along[0]];
  }

  /** Tell whether a plant would stand on the steps down to the river. */
  function isKeptOpen({ x, z }) {
    const [s, back] = byEdge(x, z);
    const { span, reach } = RIVER_STEPS;
    return s > span[0] - 0.8 && s < span[1] + 0.8 && back > -0.5 && back < reach[1] + 1.2;
  }

  /**
   * Build the villa and its lawns into a kit that is shared with others, so that they are drawn together.
   * @param {object} kit From createBuildingKit, before its meshes are added.
   */
  function addTo(kit) {
    const { surfaces, createFrame, createWall, wallsOf, addPanel, addDeck } = kit;
    const { addMass, addBar, addPatch, addSlopedRoof, addChimney, addRailing } = kit;
    const { addBarredWindow, addPicnicTable, cladStrip } = kit;
    const { plain, render, foliage } = surfaces;
    const grounds = createFrame(SCHOOL.origin, SCHOOL.along);
    const villa = (() => {
      const [alongX, alongZ] = SCHOOL.along;
      const [cos, sin] = [Math.cos(TURN), Math.sin(TURN)];
      const turned = [alongX * cos + alongZ * sin, alongZ * cos - alongX * sin];
      const { at } = createFrame(bySchool(...CORNER), turned);
      return { at: (u, y, v) => at(u, y + TERRACE, v) };
    })();

    /** Fix a tall sash with a white surround to a wall, by its middle, foot, width and height. */
    const addSash = (wall, [middle, foot, width, height], panes = [3, 4]) =>
      addBarredWindow(wall, [middle - width / 2, foot, width, height], panes, {
        frame: PAINT.trim,
        glass: PAINT.glass,
        edge: 0.08,
      });

    /** Fix a pair of glazed doors to a wall with a blue shutter folded back on each side. */
    function addShutteredDoors(wall, middle, width = 1.4) {
      addSash(wall, [middle, 0.1, width, 2.7], [2, 3]);
      for (const side of [-1, 1]) {
        const from = middle + side * (width / 2 + 0.42) - 0.3;
        addPatch(wall, [from, 0.1, 0.6, 2.75], plain, PAINT.shutter, 0.12);
      }
    }

    /** Build the main block: three floors behind a parapet, with a slate roof, and stacks of orange pots. */
    function addMainBlock() {
      const [rect, height] = [[0, 16, 0, 9.6], 11.2];
      addMass(villa, rect, [-TERRACE - 0.2, height], render, PAINT.white, PAINT.slate);
      const { front, left, right } = wallsOf(villa, rect);
      for (const wall of [front, left, right]) {
        addBar(wall, [-0.06, wall.length + 0.06], [7.35, 7.55], [0, 0.1], PAINT.trim);
        addBar(
          wall,
          [-0.08, wall.length + 0.08],
          [height - 0.1, height + 0.12],
          [-0.3, 0.1],
          PAINT.trim,
        );
      }
      addSlopedRoof(villa, [0.5, 15.5, 0.5, 9.1], {
        eaves: height - 0.1,
        crown: height + 1.3,
        inset: 3,
        color: PAINT.slate,
      });
      for (const s of [6, 9.8, 13.6]) addSash(front, [s, 8.35, 0.95, 1.4], [2, 2]);
      addSash(front, [6, 4.7, 1, 1.8]);
      addShutteredDoors(front, 6.2);
      for (const y of [4.7, 8.3]) for (const s of [2.4, 6.8]) addSash(left, [s, y, 0.95, 1.5]);
      const look = { color: PAINT.white, potColor: PAINT.pot, surface: render };
      addChimney(villa, [0.05, 3.4, 0.05, 1.25], [height, 13.9], { pots: 2, ...look });
      addChimney(villa, [4.9, 6.5, 6, 7.6], [height, 14], { pots: 3, ...look });
      addChimney(villa, [11.9, 14.6, 5.6, 7], [height, 14.4], { pots: 4, ...look });
    }

    /** Build the two-storey bay with canted sides, shuttered doors below and a balcony on top. */
    function addBay() {
      const height = 7.9;
      const plan = [
        [8.4, 0],
        [9.7, -1.9],
        [13.8, -1.9],
        [15.7, 0],
      ];
      plan.slice(1).forEach((end, i) => {
        const wall = createWall(villa, plan[i], end);
        const middle = wall.length / 2;
        cladStrip(wall, [-TERRACE - 0.2, height], render, PAINT.white);
        addBar(wall, [0, wall.length], [3.6, 3.75], [0, 0.08], PAINT.trim);
        addBar(
          wall,
          [-0.05, wall.length + 0.05],
          [height - 0.15, height + 0.05],
          [-0.2, 0.14],
          PAINT.trim,
        );
        addSash(wall, [middle, 4.7, i === 1 ? 1.15 : 0.9, 1.8]);
        addShutteredDoors(wall, middle, i === 1 ? 1.5 : 0.8);
      });
      addDeck(villa, plan, height + 0.02, PAINT.slate);
      addRailing(
        { at: villa.at },
        plan.map(([u, v]) => [u, v + 0.12]),
        height,
        PAINT.rail,
        0.9,
      );
    }

    /** Build the lower wing towards the school, with the tall white stack behind it and a white porch at its foot. */
    function addWing() {
      const [rect, height] = [[16, 21.6, 0.9, 8.6], 7.9];
      addMass(villa, rect, [-TERRACE - 0.2, height], render, PAINT.white, PAINT.slate);
      addSlopedRoof(villa, rect, {
        eaves: height,
        crown: height + 1.2,
        inset: 2.4,
        color: PAINT.slate,
      });
      const { front, right } = wallsOf(villa, rect);
      for (const wall of [front, right])
        addBar(wall, [0, wall.length + 0.06], [height - 0.2, height], [0, 0.12], PAINT.trim);
      addSash(front, [0.9, 4.8, 0.7, 1.7], [2, 4]);
      addSash(front, [3.8, 5, 0.95, 1.7]);
      addSash(front, [3.9, 2.3, 1.6, 1.5], [4, 3]);
      addSash(front, [0.9, 0.1, 0.85, 2.5], [2, 3]);
      for (const y of [1.2, 4.8]) addSash(right, [4, y, 0.95, 1.6]);
      const stack = [18, 20.9, 5.8, 7.3];
      addMass(villa, stack, [7, 14.2], render, PAINT.white, PAINT.shadow);
      const { front: stackFront } = wallsOf(villa, stack);
      addPatch(stackFront, [0.8, 12.6, 1.35, 0.6], plain, PAINT.glass, 0.05);
      const porch = [17.4, 21.9, -1.5, 0.9];
      addMass(villa, porch, [-TERRACE - 0.2, 0.9], render, PAINT.white, PAINT.shadow);
      const { front: porchFront, right: porchRight } = wallsOf(villa, porch);
      for (const wall of [porchFront, porchRight])
        addBar(wall, [-0.06, wall.length + 0.06], [0.9, 1.05], [-0.25, 0.08], PAINT.trim);
    }

    /** Lay a flat or sloping piece of lawn by its corners, as [u, height, v]. */
    function addLawn(corners) {
      const points = corners.map((corner) => grounds.at(...corner));
      for (const triangle of [
        [points[0], points[1], points[2]],
        [points[0], points[2], points[3]],
      ])
        addPanel(
          foliage,
          triangle,
          triangle.map(([x, , z]) => [x * 2.3, z * 2.3]),
          PAINT.lawn,
        );
    }

    /** Raise the upper lawn on grassy banks, with a flight of steps down the one that faces the river. */
    function addUpperLawn() {
      const { u, v } = UPPER_LAWN;
      const rectOf = (grow, y) => [
        [u[0] - grow, y, v[0] - grow],
        [u[1] + grow, y, v[0] - grow],
        [u[1] + grow, y, v[1] + grow],
        [u[0] - grow, y, v[1] + grow],
      ];
      const [foot, head] = [rectOf(BANK_RUN, -0.05), rectOf(0, TERRACE)];
      addLawn(head);
      foot.forEach((corner, i) => {
        const next = (i + 1) % 4;
        addLawn([corner, foot[next], head[next], head[i]]);
      });
      const count = 6;
      const [from, tread] = [v[0] - BANK_RUN - 0.1, (BANK_RUN + 0.2) / count];
      for (let i = 0; i < count; i++) {
        const top = ((i + 1) * TERRACE) / count + 0.03;
        const rect = [...LAWN_STEPS, from + i * tread, v[0] + 0.3];
        addMass(grounds, rect, [-0.1, top], render, PAINT.riser, PAINT.stone);
      }
      for (const span of [
        [u[0] + 6, LAWN_STEPS[0]],
        [LAWN_STEPS[1], u[1]],
      ])
        addMass(
          grounds,
          [...span, v[0] - 0.15, v[0] + 0.2],
          [TERRACE - 0.4, TERRACE + 0.12],
          render,
          PAINT.stone,
        );
      const raised = { at: (across, y, back) => grounds.at(across, y + TERRACE, back) };
      addPicnicTable(raised, [-21.5, -8.6], PAINT.timber);
    }

    /** Lead steps from the lower lawn to a sandy landing behind the piling at the river's edge. */
    function addRiverSteps() {
      const frame = createFrame(EDGE.origin, EDGE.along);
      const { span, reach, foot, drop } = RIVER_STEPS;
      addMass(
        frame,
        [span[0] - 0.6, span[1] + 0.9, foot, reach[0] + 0.1],
        [-2, -drop],
        render,
        PAINT.sand,
      );
      const count = 5;
      const tread = (reach[1] - reach[0]) / count;
      for (let i = 0; i < count; i++) {
        const top = -drop + ((i + 1) * (drop + 0.05)) / count;
        const rect = [...span, reach[0] + i * tread, reach[1]];
        addMass(frame, rect, [-1.4, top], render, PAINT.riser, PAINT.stone);
      }
    }

    addMainBlock();
    addBay();
    addWing();
    addUpperLawn();
    addRiverSteps();
  }

  /** The trees and shrubs that stand out in the photograph, as kind, metres along the school's front and back, height, breadth, foot and colour. */
  function listTrees() {
    const TINT = {
      yew: [0.3, 0.34, 0.13],
      cedar: [0.29, 0.3, 0.16],
      gold: [0.19, 0.5, 0.36],
    };
    const upper = GROUND + TERRACE;
    return [
      ["oak", -18, 2.6, 9.5, 6.4, upper - 1.6, TINT.yew],
      ["oak", -49, 13, 13, 10, GROUND - 1.5, TINT.cedar],
      ["oak", -28.6, -18.4, 5, 5.6, GROUND - 0.9, TINT.gold],
      ["willow", -47, -9, 10, 9, GROUND, TINT.gold],
    ].map(([species, u, v, height, breadth, y, tint]) => {
      const [x, z] = bySchool(u, v);
      return { species, x, z, height, breadth, y, tint, staysGreen: true };
    });
  }

  /** The shrubberies: lines along the school's front and back from it that each is planted about, with how thick and tall it grows. */
  const SHRUBBERIES = [
    {
      line: [
        [-39.5, -5.5],
        [-25.5, -7],
      ],
      row: { every: 0.34, aside: [-3, 3], height: [1.7, 2.9] },
    },
    {
      line: [
        [-20.5, -3],
        [-14.8, -10.5],
      ],
      row: { every: 0.26, aside: [-1.3, 1.3], height: [2.2, 3.1] },
    },
    {
      line: [
        [-16.8, -15.6],
        [-14.1, -20],
      ],
      row: { every: 0.45, aside: [-0.9, 0.9], height: [0.9, 1.7], isLow: true },
    },
  ];

  /** List everything planted by hand in the garden. */
  function listPlants() {
    const random = util.seededRandom(1737);
    const foot = GROUND + TERRACE - 0.3;
    const shrubs = SHRUBBERIES.flatMap(({ line, row: { isLow, ...row } }) =>
      planting.plantRow(
        line.map(([u, v]) => bySchool(u, v)),
        random,
        {
          species: "shrub",
          foot: isLow ? [GROUND - 0.3, GROUND - 0.1] : [foot, foot + 0.2],
          ...row,
        },
      ),
    );
    return [...listTrees(), ...shrubs];
  }

  return { isKeptOpen, addTo, listPlants };
})();
