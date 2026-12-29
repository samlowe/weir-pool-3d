/*
 * The tree on the quay by Water Lane in Richmond: a stout trunk that forks low, one long limb leaning inland and another rising towards
 * the river before it forks again, under a wide and open crown that its branches show through. After street-level photographs.
 */
WeirPool.waterLaneTree = (() => {
  const { util } = WeirPool;
  const BARK = 0x5b5146;
  const LEAF = [0.19, 0.4, 0.33];
  /** Level directions upstream along the quay and inland from it, as [x, z]. */
  const UPSTREAM = [0.869, 0.495];
  const INLAND = [0.495, -0.869];
  /** The trunk and its limbs, each through places given as [upstream, up, inland] metres from the foot, with its radius at each end. */
  const LIMBS = [
    {
      through: [
        [0, -0.2, 0],
        [0.05, 2.1, 0.05],
      ],
      radius: [0.4, 0.34],
    },
    {
      through: [
        [0.05, 1.9, 0.05],
        [-0.1, 3.5, 1.1],
        [0.2, 5.4, 2],
      ],
      radius: [0.23, 0.15],
    },
    {
      through: [
        [0.05, 1.9, 0],
        [0, 3.9, -0.35],
      ],
      radius: [0.29, 0.23],
    },
    {
      through: [
        [0, 3.8, -0.35],
        [0.4, 6.6, -0.5],
      ],
      radius: [0.17, 0.12],
    },
    {
      through: [
        [0, 3.8, -0.35],
        [-0.5, 5.7, -2],
      ],
      radius: [0.16, 0.11],
    },
  ];
  /** Where branches spring from the limbs, the way they head, and their length and radius. */
  const BRANCHES = [
    [[0.2, 5.4, 2], [0.25, 1, 0.35], 2.2, 0.13],
    [[0.2, 5.4, 2], [-0.4, 0.8, -0.35], 2, 0.11],
    [[-0.1, 3.5, 1.1], [-0.3, 0.6, 1], 2.4, 0.11],
    [[0.05, 4.4, 1.5], [0.9, 0.5, 0.6], 2.2, 0.09],
    [[0.4, 6.6, -0.5], [0.3, 1, 0.25], 1.9, 0.11],
    [[0.4, 6.6, -0.5], [-0.5, 0.9, -0.3], 1.9, 0.1],
    [[-0.5, 5.7, -2], [-0.2, 1, -0.4], 2, 0.1],
    [[-0.5, 5.7, -2], [0.3, 0.4, -1], 2.1, 0.09],
    [[0, 3.6, -0.3], [0.3, 0.3, -1], 2.3, 0.09],
    [[0.2, 5, -0.4], [1, 0.5, -0.2], 2.2, 0.09],
    [[-0.2, 4.6, -1], [-1, 0.5, -0.2], 2.3, 0.09],
  ];
  /** How many times a branch divides. */
  const DIVISIONS = 3;

  /** Turn a direction or move along by so much, for places as [upstream, up, inland]. */
  const along = (from, heading, distance) => from.map((part, i) => part + heading[i] * distance);

  /** Scale a direction to one metre long. */
  const toUnit = (heading) => heading.map((part) => part / Math.hypot(...heading));

  /**
   * Divide a branch again and again, noting its rods and where its leaves hang.
   * @param {object} tree What to add to: its rods as [from, to, radius, end radius], its leafy places, and its random numbers.
   * @param {number[]} from Where it springs from.
   * @param {number[]} heading The way that it grows.
   * @param {number} length In metres.
   * @param {number} radius At its foot, in metres.
   * @param {number} divisions How many more times it divides.
   */
  function branchOut(tree, from, heading, length, radius, divisions) {
    const to = along(from, toUnit(heading), length);
    tree.rods.push([from, to, radius, radius * 0.6]);
    if (divisions === DIVISIONS - 1) tree.leafy.push(to);
    if (divisions === 0) return;
    const count = divisions === DIVISIONS ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const turned = toUnit(heading).map((part) => part + (tree.random() - 0.5) * 1.5);
      turned[1] += 0.12;
      const reach = length * (0.55 + tree.random() * 0.25);
      branchOut(tree, to, turned, reach, radius * 0.58, divisions - 1);
    }
  }

  /** Grow the whole tree, the same each time. */
  function growTree() {
    const tree = { rods: [], leafy: [], random: util.seededRandom(1909) };
    for (const { through, radius } of LIMBS)
      through.slice(1).forEach((to, i) => {
        const steps = through.length - 1;
        const at = (step) => util.lerp(radius[0], radius[1], step / steps);
        tree.rods.push([through[i], to, at(i), at(i + 1)]);
      });
    for (const [from, heading, length, radius] of BRANCHES)
      branchOut(tree, from, heading, length, radius, DIVISIONS);
    return tree;
  }

  /**
   * Stand the tree somewhere.
   * @param {number[]} foot Its [x, y, z].
   * @returns {{listParts: Function, listPlants: Function}} Its wood, as parts ready to merge, and its leaves, for createPlants of
   *   src/planting.js.
   */
  function create([x, y, z]) {
    const { rods, leafy } = growTree();
    /** Turn a place in the tree into a world position. */
    const place = ([upstream, up, inland]) => [
      x + UPSTREAM[0] * upstream + INLAND[0] * inland,
      y + up,
      z + UPSTREAM[1] * upstream + INLAND[1] * inland,
    ];
    const listParts = () =>
      rods.map(([from, to, radius, endRadius]) => ({
        geometry: util.rodBetween(place(from), place(to), radius, radius > 0.1 ? 8 : 4, endRadius),
        color: BARK,
      }));
    const listPlants = () =>
      leafy.map((tip, i) => {
        const [height, breadth] = [1.7 + (i % 3) * 0.3, 2 + (i % 4) * 0.25];
        const [px, py, pz] = place(tip);
        const { grow } = WeirPool.eelPieGreenery;
        return grow(["shrub", px, pz, height, breadth, py - height * 0.3, LEAF]);
      });
    return { listParts, listPlants };
  }

  return { create };
})();
