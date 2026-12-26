/*
 * Where Hammerton's Ferry lands on the Ham side, after photographs of it from the bank above and from downstream: a flight of concrete steps
 * down into the river with the ferry lying along its foot, a square slab at the top level with the grass, a long low bench at right
 * angles to the river just past it, and the stump of a sawn-off tree leaning out before it. OpenStreetMap has the steps here too. Their number
 * and size are judged from the photographs, but the bank is higher than the real one, so there are more of them.
 */
WeirPool.hamFerrySteps = (() => {
  const { util, world, shapedBanks } = WeirPool;
  const { lerp, seededRandom, boxAt, rodBetween } = util;
  const { setOut, layOver, heightOn, patchiness, createMesh } = shapedBanks;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  const { edge: EDGE, half: HALF_WIDTH, foot: FOOT } = WeirPool.HAM_FERRY_STEPS;
  /** Height of each step and how far back it goes, in metres; and how many there are above the water. */
  const STEP = { rise: 0.25, going: 0.35, count: 11 };
  const TOP = STEP.going * STEP.count - FOOT;
  /** Metres that the bank built here runs on into what is to either side and behind it. */
  const OVERLAP = 0.3;
  const SLAB = { half: 1.7, back: 2.7, height: GROUND + 0.06 };
  /** The bank to either side, as [metres inland of the water's edge, height]. */
  const BANK = [
    [-2, TIDAL - 1.1],
    [-0.4, TIDAL + 0.2],
    [0.5, TIDAL + 1.15],
    [1.5, TIDAL + 2.35],
    [2.2, GROUND - 0.04],
    [TOP + SLAB.back + 0.6, GROUND + 0.03],
  ];
  const [CONCRETE, WET_CONCRETE, PALE] = [0x8f8571, 0x4d493c, 0x9a907c];

  const [[startX, startZ], [endX, endZ]] = EDGE;
  const LENGTH = Math.hypot(endX - startX, endZ - startZ);
  const [DIR_X, DIR_Z] = [(endX - startX) / LENGTH, (endZ - startZ) / LENGTH];
  const [MIDDLE_X, MIDDLE_Z] = WeirPool.HAM_FERRY_STEPS.middle;

  /** Find a point by the flight, from metres downstream of its middle and metres inland of the water's edge. */
  const at = (along, inland, y) => [
    MIDDLE_X + DIR_X * along - DIR_Z * inland,
    y,
    MIDDLE_Z + DIR_Z * along + DIR_X * inland,
  ];

  /** Move a part modelled about the flight, with x downstream and z inland, into its place. */
  const stand = (geometry, color) => ({
    geometry: geometry.rotateY(-Math.atan2(DIR_Z, DIR_X)).translate(MIDDLE_X, 0, MIDDLE_Z),
    color,
  });

  /** Build the flight, worn pale at the edges of its steps and dark below, where the river wets it. */
  function flightParts() {
    const width = HALF_WIDTH * 2;
    const base = TIDAL - 1.25;
    return Array.from({ length: STEP.count }, (_, i) => {
      const [top, from] = [TIDAL + STEP.rise * i, STEP.going * i - FOOT];
      const depth = STEP.going + 0.04;
      const isWet = i < 2;
      return [
        stand(
          boxAt(width, top - base, depth, 0, (top + base) / 2, from + depth / 2),
          isWet ? WET_CONCRETE : 0x665e4e,
        ),
        stand(
          boxAt(width - 0.06, 0.02, depth - 0.12, 0, top + 0.004, from + depth / 2 + 0.03),
          isWet ? 0x5e594a : CONCRETE,
        ),
      ];
    }).flat();
  }

  /** Build the slab at the top in two castings, with bits of old coping at its corners. */
  function slabParts() {
    const { half, back, height } = SLAB;
    const [split, thick] = [0.55, 0.5];
    const casting = (from, to, color) =>
      stand(
        boxAt(half * 2, thick, to - from - 0.03, 0, height - thick / 2, (from + to) / 2),
        color,
      );
    const stone = ([along, inland, turn]) =>
      stand(
        new THREE.CapsuleGeometry(0.14, 0.5, 3, 7)
          .scale(1, 1, 0.8)
          .rotateZ(Math.PI / 2)
          .rotateY(turn)
          .translate(along, GROUND - 0.05, inland),
        PALE,
      );
    return [
      casting(TOP, TOP + split, 0x8b816d),
      casting(TOP + split, TOP + back, PALE),
      ...[
        [2.35, TOP - 0.4, 0.3],
        [2.75, TOP - 0.75, 0.9],
        [-2.45, TOP - 0.5, -0.2],
        [-3.3, TOP - 0.62, 0.1],
        [-4.2, TOP - 0.6, 0.05],
      ].map(stone),
    ];
  }

  /** Build the long backless bench past the slab, its boards running away from the river. */
  function benchParts() {
    const [along, from, length, height] = [SLAB.half + 1.9, 2.5, 3.7, 0.46];
    const middle = from + length / 2;
    return [
      ...[-1, 0, 1].map((board) =>
        stand(
          boxAt(0.15, 0.06, length, along + board * 0.165, GROUND + height, middle),
          board ? 0x9b9080 : 0x8d8272,
        ),
      ),
      ...[0.06, 0.36, 0.64, 0.94].flatMap((share) =>
        [-0.15, 0.15].map((side) =>
          stand(boxAt(0.1, 0.5, 0.1, along + side, GROUND + 0.2, from + length * share), 0x5f564a),
        ),
      ),
    ];
  }

  /** Build the sawn-off tree that leans out over the water upstream of the steps, with twigs about it. */
  function stumpParts() {
    const random = seededRandom(1746);
    const [root, cut] = [at(-3.6, 1.1, TIDAL + 1.5), at(-3.1, 0, TIDAL + 3.2)];
    const twigs = Array.from({ length: 26 }, () => {
      const share = random();
      const from = root.map((value, i) => lerp(value, cut[i], share * 0.95));
      const tip = at(
        -3.4 + (random() - 0.5) * 2.4,
        0.6 + (random() - 0.6) * 1.9,
        lerp(TIDAL + 1.7, TIDAL + 4, random()),
      );
      return { geometry: rodBetween(from, tip, 0.012, 3), color: 0x6b5c49 };
    });
    const stub = cut.map((value, i) => value + (cut[i] - root[i]) * 0.03);
    return [
      { geometry: rodBetween(root, cut, 0.16, 9), color: 0x8a7350 },
      { geometry: rodBetween(cut, stub, 0.15, 9), color: 0xc79f62 },
      ...twigs,
    ];
  }

  /** Lay the grassy bank to either side of the steps, broken at its edge, and what is under them. */
  function buildGround() {
    const random = seededRandom(1747);
    const isUnderFlight = (along) => Math.abs(along) < HALF_WIDTH - 0.01;
    const middle = (MIDDLE_X - startX) * DIR_X + (MIDDLE_Z - startZ) * DIR_Z;
    const edges = [-1, 1].flatMap((side) =>
      [0.02, -0.02].map((inset) => middle + side * (HALF_WIDTH - inset)),
    );
    const plain = [-OVERLAP, ...setOut(EDGE, 0.5).map(({ along }) => along), LENGTH + OVERLAP];
    const rows = [...plain, ...edges].toSorted((a, b) => a - b).map((along) => along - middle);
    const insides = [-2, -1.2, -0.4, 0.05, 0.5, 1, 1.5, 1.85, 2.2, TOP + 0.1, 3.8, 5.8];
    const heightAt = (along, inland) => {
      if (isUnderFlight(along))
        return inland > TOP + 0.05
          ? GROUND - 0.1
          : TIDAL + ((inland + FOOT) / STEP.going) * STEP.rise - 0.45;
      const isLoose = inland > -1 && inland < 2.1;
      return heightOn(BANK, inland) + (isLoose ? (random() - 0.5) * 0.12 : 0);
    };
    const color = (row, column) => {
      const [along, inland] = [rows[row], insides[column]];
      const [spotX, , spotZ] = at(along, inland, 0);
      const isTrodden =
        inland > 2 && Math.abs(along - 0.3) < SLAB.half + 0.7 - patchiness(spotX, spotZ, 1.4);
      const shades = isTrodden
        ? [0x7d6f54, 0x8d7d5c]
        : inland < 0.45 + patchiness(spotX, spotZ, 0.9) * 1.1
          ? [0x4b3f2a, 0x5d4f36]
          : [0x57692f, 0x6b7d3e];
      return new THREE.Color(shades[0]).lerp(new THREE.Color(shades[1]), random());
    };
    const points = rows.map((along) =>
      insides.map((inland) => at(along, inland, heightAt(along, inland))),
    );
    return [createMesh(layOver(points, color))];
  }

  /** Outline the painted ground that this takes the place of. */
  const outlineGround = () => {
    const middle = Math.hypot(MIDDLE_X - startX, MIDDLE_Z - startZ);
    const [from, to] = [-middle, LENGTH - middle];
    return [
      [from, -1],
      [to, -1],
      [to, 5.5],
      [from, 5.5],
    ].map(([along, inland]) => {
      const [x, , z] = at(along, inland, 0);
      return [x, z];
    });
  };

  return {
    outlineGround,
    buildGround,
    /** Tell whether the bank's edge is built here, given x and z. */
    isBuiltAt: (x, z) => z > -1835 && x > startX && x < endX,
    /** The trodden way from the slab to the towpath, as [x, z] points. */
    PATH: [
      at(0.2, TOP + SLAB.back - 0.4, 0),
      at(1.4, TOP + SLAB.back + 2, 0),
      at(3.2, TOP + SLAB.back + 4.2, 0),
    ].map(([x, , z]) => [x, z]),
    listParts: () => [...flightParts(), ...slabParts(), ...benchParts(), ...stumpParts()],
  };
})();
