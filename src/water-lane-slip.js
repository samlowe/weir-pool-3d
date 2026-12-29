/*
 * The draw dock at the foot of Water Lane, just upstream of the White Cross: a slip of worn setts and shingle running down between two
 * quay walls into the river, strewn with driftwood. A black rail and rough shrubs line the pub's side; on the quay across from it are
 * stone blocks, a bench, a notice on a timber post and a tree in a round planter of setts. After street-level photographs, with the walls
 * as OpenStreetMap has them.
 */
WeirPool.waterLaneSlip = (() => {
  const { util, world, riversideMoorings, waterLaneTree } = WeirPool;
  const { ground: GROUND } = world.LEVELS;
  const { slip } = riversideMoorings;
  const { lerp } = util;

  const COLOR = {
    joint: 0x4f4a43,
    setts: [0x7f776b, 0x8a8174, 0x756c60, 0x91887a],
    stone: 0xb3a58c,
    soil: 0x6b5a43,
    iron: 0x24272a,
    timber: 0x7a6a55,
    slat: 0x8d7657,
    notice: 0xe8e8e0,
    noticeBlue: 0x3d6d9e,
    noticeRed: 0xb8352c,
    wood: [0x5a4a3a, 0x6f5d49, 0x84735d],
    stones: [0x93866f, 0x655a49, 0xa79b84],
  };
  /** The surface going down, as [share of the way from the head to the end, colour from there on]. */
  const BANDS = [
    [0, 0x9b8c75],
    [0.3, 0x8d7f69],
    [0.55, 0x7d705c],
    [0.74, 0x665b4a],
    [0.86, 0x4d4639],
  ];
  /** Share of the way down at which the slip passes the ends of its walls, and its height there and at its end under water. */
  const MOUTH = { share: 0.76, height: 0.45, end: -0.4 };
  const PLANTER = { at: [830.1, -3194.9], radius: 2.4, height: 0.85 };
  const tree = waterLaneTree.create([PLANTER.at[0], GROUND + PLANTER.height, PLANTER.at[1]]);

  /** Height of the surface so far down the slip. */
  const heightAt = (down) =>
    down < MOUTH.share
      ? lerp(GROUND + 0.02, MOUTH.height, down / MOUTH.share)
      : lerp(MOUTH.height, MOUTH.end, (down - MOUTH.share) / (1 - MOUTH.share));

  /** Follow one side of the slip, given as its head, mouth and end, to a share of the way down. */
  function alongSide([head, mouth, end], down) {
    const isAbove = down < MOUTH.share;
    const [from, to] = isAbove ? [head, mouth] : [mouth, end];
    const share = isAbove ? down / MOUTH.share : (down - MOUTH.share) / (1 - MOUTH.share);
    return [lerp(from[0], to[0], share), lerp(from[1], to[1], share)];
  }

  /** World position of a place on the slip: shares of the way down it and across from the pub's side, and a height over it. */
  function onSlip(down, across, lift = 0) {
    const [near, far] = [alongSide(slip.pubSide, down), alongSide(slip.quaySide, down)];
    return [lerp(near[0], far[0], across), heightAt(down) + lift, lerp(near[1], far[1], across)];
  }

  /** Make a mesh part of flat quads. */
  function quads(corners, color) {
    const geometry = new THREE.BufferGeometry();
    const positions = corners.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flat());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /** Lap the top of the slip a little way over the lane, so that no gap shows between them. */
  function lapPart() {
    const across = [onSlip(0, 0), onSlip(0, 1)];
    const inland = [onSlip(-0.03, 0), onSlip(-0.03, 1)].map(([x, , z]) => [x, GROUND + 0.012, z]);
    return quads([[...inland, ...across.reverse()]], BANDS[0][1]);
  }

  /** Lay the slip's surface in bands that darken towards the water. */
  function surfaceParts() {
    const rows = 5;
    const bands = BANDS.map(([from, color], i) => {
      const to = BANDS[i + 1]?.[0] ?? 1;
      const at = (row) => lerp(from, to, row / rows);
      return quads(
        Array.from({ length: rows }, (_, row) => [
          onSlip(at(row), 0),
          onSlip(at(row + 1), 0),
          onSlip(at(row + 1), 1),
          onSlip(at(row), 1),
        ]),
        color,
      );
    });
    return [lapPart(), ...bands];
  }

  /** Strew the slip with stones, thickest low down, and with driftwood left by the tide. */
  function litterParts() {
    const random = util.seededRandom(1826);
    const stones = Array.from({ length: 150 }, (_, i) => ({
      geometry: new THREE.IcosahedronGeometry(0.05 + random() * 0.1, 0).translate(
        ...onSlip(lerp(0.3, 0.95, Math.sqrt(random())), random()),
      ),
      color: COLOR.stones[i % 3],
    }));
    const wood = Array.from({ length: 70 }, (_, i) => {
      const [x, y, z] = onSlip(lerp(0.12, 0.8, random()), random() ** 1.5 * 0.94 + 0.03, 0.05);
      const [angle, half] = [random() * Math.PI, 0.12 + random() ** 3 * 0.9];
      const [dx, dz] = [Math.cos(angle) * half, Math.sin(angle) * half];
      const tilt = random() * 0.06;
      return {
        geometry: util.rodBetween(
          [x - dx, y, z - dz],
          [x + dx, y + tilt, z + dz],
          0.02 + half * 0.05,
          5,
        ),
        color: COLOR.wood[i % 3],
      };
    });
    return [...stones, ...wood];
  }

  /** Stand a black iron rail on squat posts along the pub's side of the slip and on down the quay past it. */
  function railParts() {
    const line = [alongSide(slip.pubSide, 0.12), slip.pubSide[1], [792, -3204.7]];
    return line.slice(1).flatMap((end, i) => {
      const frame = util.frameBetween(line[i], end);
      const count = Math.round(frame.length / 2.2);
      const inland = 0.35;
      const at = (along, y) => frame.at(-inland, GROUND + y, along);
      const posts = Array.from({ length: count + 1 }, (_, k) => {
        const along = (k * frame.length) / count;
        return {
          geometry: util.rodBetween(at(along, 0), at(along, 1), 0.06, 6),
          color: COLOR.iron,
        };
      });
      const rails = [0.5, 1].map((y) => ({
        geometry: util.rodBetween(at(0, y), at(frame.length, y), 0.035, 6),
        color: COLOR.iron,
      }));
      return [...posts, ...rails];
    });
  }

  /** Set out the quay's furniture: stone blocks along its edge, the bench, and the river's notice on its post. */
  function furnitureParts() {
    const frame = util.frameBetween(slip.quaySide[0], slip.quaySide[1]);
    const box = (size, across, y, along, color) => ({
      geometry: util.framedBox(frame, ...size, across, GROUND + y, along),
      color,
    });
    const quayward = Math.sign(
      (PLANTER.at[0] - frame.at(0, 0, 0)[0]) * (frame.at(1, 0, 0)[0] - frame.at(0, 0, 0)[0]) +
        (PLANTER.at[1] - frame.at(0, 0, 0)[2]) * (frame.at(1, 0, 0)[2] - frame.at(0, 0, 0)[2]),
    );
    const blocks = [3.5, 7.5, 11.6].map((along) =>
      box([0.55, 0.5, 0.55], quayward * 1, 0.25, along, COLOR.stone),
    );
    const bench = [
      ...[-0.75, 0.75].map((aside) =>
        box([0.5, 0.42, 0.07], quayward * 3.2, 0.21, 9.6 + aside, COLOR.iron),
      ),
      box([0.5, 0.06, 1.8], quayward * 3.2, 0.45, 9.6, COLOR.slat),
      box([0.06, 0.42, 1.8], quayward * 3.45, 0.72, 9.6, COLOR.slat),
    ];
    const notice = [
      box([0.24, 1.6, 0.24], quayward * 1.4, 0.8, 12.3, COLOR.timber),
      box([0.9, 1.3, 0.06], quayward * 1.4, 2.2, 12.3, COLOR.notice),
      box([0.76, 0.66, 0.09], quayward * 1.4, 2.35, 12.3, COLOR.noticeBlue),
      box([0.9, 0.12, 0.1], quayward * 1.4, 1.62, 12.3, COLOR.noticeRed),
    ];
    return [...blocks, ...bench, ...notice];
  }

  /** Lay the planter's stone setts in courses that step in as they rise, no two setts quite the same colour. */
  function settParts() {
    const random = util.seededRandom(1777);
    const [x, z] = PLANTER.at;
    const [courses, count] = [5, 44];
    const tall = PLANTER.height / courses;
    return Array.from({ length: courses * count }, (_, i) => {
      const course = Math.floor(i / count);
      const radius = PLANTER.radius * lerp(1.12, 1, course / (courses - 1));
      const width = ((Math.PI * 2 * radius) / count) * 0.93;
      const angle = ((i + (course % 2) / 2) / count) * Math.PI * 2;
      return {
        geometry: new THREE.BoxGeometry(width, tall * 0.9, 0.3)
          .translate(0, GROUND + tall * (course + 0.5), radius - 0.1)
          .rotateY(angle)
          .translate(x, 0, z),
        color: COLOR.setts[Math.floor(random() * COLOR.setts.length)],
      };
    });
  }

  /** Build the round planter that the quay's tree stands in, wider at its foot. */
  function planterParts() {
    const [x, z] = PLANTER.at;
    const { radius, height } = PLANTER;
    return [
      ...settParts(),
      {
        geometry: new THREE.CylinderGeometry(
          radius - 0.1,
          radius * 1.09,
          height - 0.03,
          20,
        ).translate(x, GROUND + height / 2, z),
        color: COLOR.joint,
      },
      {
        geometry: new THREE.CylinderGeometry(radius - 0.3, radius - 0.3, 0.08, 20).translate(
          x,
          GROUND + height + 0.03,
          z,
        ),
        color: COLOR.soil,
      },
    ];
  }

  /**
   * List the slip and what stands about it.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  const listParts = () => [
    ...surfaceParts(),
    ...litterParts(),
    ...railParts(),
    ...furnitureParts(),
    ...planterParts(),
    ...tree.listParts(),
  ];

  /**
   * List the planter's tree and the rough shrubs that hang over the slip from the pub's side.
   * @returns {object[]} Plants, for createPlants of src/planting.js.
   */
  function listPlants() {
    const { grow } = WeirPool.eelPieGreenery;
    const shrubs = [
      [0.3, 0.9, 1.4],
      [0.4, 1.1, 1.7],
      [0.49, 1.3, 1.8],
      [0.58, 1.7, 2.1],
      [0.67, 2.2, 2.4],
      [0.75, 3.6, 3.2],
    ].map(([down, height, breadth]) => {
      const [x, y, z] = onSlip(down, 0.05);
      return grow(["shrub", x, z, height + (GROUND - y) * 0.6, breadth, y - 0.1]);
    });
    return [...shrubs, ...tree.listPlants()];
  }

  /** Tell whether a point is at the slip's head, where the lane runs straight onto it and there is no wall. */
  const isAtHead = (x, z) =>
    util.distanceToPolyline(x, z, [slip.pubSide[0], slip.quaySide[0]]) < 0.3;

  return { isAtHead, listParts, listPlants };
})();
