/*
 * The two pubs on the Twickenham side of Eel Pie Island, with what stands about them: the White Swan by its slipway, and the Barmy Arms
 * on the Embankment. Footprints are from OpenStreetMap and fronts after photographs taken from the water and from the island.
 */

/** Ids in OpenStreetMap of the buildings that this file builds. */
WeirPool.EEL_PIE_SWAN_IDS = [586607946, 631392385];
WeirPool.EEL_PIE_BARMY_ARMS_IDS = [855330211, 1151636550, 1151636554, 1151636557];

/**
 * Build the White Swan with its riverside terrace and gravel shore, and the white houses either side of it, after two photographs taken
 * from the water. The pub and the house to its right stand on their mapped footprints. The one to its left, across the lane, is not in
 * the map data: its place and size are judged by eye.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieSwan = (kit) => {
  const { COLOR, surfaces, createFrame, createWall, wallsOf, clad, cladStrip, addPanel } = kit;
  const { addDeck, addMass, addBar, addOpening, addRailing, addTopiary, addTallPanes } = kit;
  const { addSlopedRoof, addSign, addPatch, addChimney, addParasol, addPicnicTable } = kit;
  const [BLACK, GLASS, PUB_WHITE, SLATE] = [0x1d1f20, 0x23282b, 0xf0efea, 0x86808a];
  const [POT_RED, POT_BUFF, LONDON_BRICK, RED_BRICK] = [0xb5573a, 0xd0b283, 0x94754f, 0x95604b];
  const [PINK, PURPLE, PARASOL, WET_TIMBER] = [0xd9508c, 0x7d4fa8, 0x1f6e58, 0x3b352d];
  const HOUSE_TILE = 0xa86a50;
  const { lerp, seededRandom } = WeirPool.util;
  /** Colours of the worn patches in the gravel shore, and of the loose stones on it. */
  const GRAVEL_PATCHES = [0x84795f, 0x74694f, 0x8b8068, 0x6f6650];
  const STONES = [0xa39a88, 0x8a8272, 0xb8ae9c, 0x6d675b, 0x9a7f63];

  /** Heap flowers along a wall, pink and purple by turns, a little out from it. */
  function addFlowers(wall, [from, to], height, { every = 0.75, out = 0.1, size = 0.34 } = {}) {
    const count = Math.max(1, Math.round((to - from) / every));
    const [small, colors] = [size * 0.55, [PINK, 0xc94a6e, PURPLE, 0xe58bb0, 0x6f8f45]];
    for (let i = 0; i < count; i++)
      for (let k = 0; k < 5; k++) {
        const along = from + (i + 0.5) * every + (k - 2) * small * 0.75;
        const rise = small * ((k * 0.62 + i * 0.37) % 1);
        const [x, y, z] = wall.at(along, height + rise - small, out + small * 0.5 * (k % 2));
        addTopiary([x, y, z], small * (0.85 + ((i + k) % 3) * 0.15), colors[(i * 2 + k) % 5]);
      }
  }

  /** Build the pub: painted brick under a slate mansard, with its name board, balcony, bay and raised terrace. */
  function addPub() {
    const frame = createFrame([-99.5, -1888], [8.7, -1.2]);
    const [width, depth, eaves] = [8.8, 6.6, 6.7];
    const rect = [0, width, 0, depth];
    addMass(frame, rect, [0, eaves], surfaces.brick, PUB_WHITE);
    const { front, left, right } = wallsOf(frame, rect);
    addMansard(frame, { width, depth, eaves });
    addBar(front, [0, width], [eaves - 0.08, eaves + 0.12], [0, 0.14], COLOR.white);
    addSign(front, [2.3, 5.72, 3.8, 0.86], "THE WHITE SWAN", {
      board: "#15191b",
      ink: "#f2f2ee",
      font: "500 SIZE Georgia, serif",
    });
    addTallPanes(front, [2, 3.95, 0.95, 1.6], 1, BLACK);
    addTallPanes(front, [3.7, 3.95, 0.95, 1.6], 1, BLACK);
    addTallPanes(front, [6.45, 4.55, 0.85, 1.35], 2, BLACK);
    addBar(front, [6.4, 7.35], [5.18, 5.26], [0.02, 0.09], BLACK);
    addBar(front, [5.2, width], [4, 4.2], [0, 0.12], 0x2b3350);
    for (const s of [5.75, 8])
      addFlowers(front, [s - 0.35, s + 0.35], 4.75, { size: 0.42, out: 0.3 });
    for (const wall of [left, right])
      for (const y of [1.2, 4]) addOpening(wall, "sash", [2.6, y, 0.8, 1.5]);
    addBayAndBalcony(frame, front);
    addPubTerrace(frame, front);
  }

  /** Roof the pub: two slopes of slates each way between brick gable ends with chimneys, and two white dormers in front. */
  function addMansard(frame, { width, depth, eaves }) {
    const profile = [
      [-0.1, eaves],
      [0.65, 8.2],
      [depth / 2, 9.25],
      [depth - 0.65, 8.2],
      [depth + 0.1, eaves],
    ];
    let along = 0;
    profile.slice(1).forEach(([v1, y1], i) => {
      const [v0, y0] = profile[i];
      const run = Math.hypot(v1 - v0, y1 - y0);
      addPanel(
        surfaces.roof,
        [
          frame.at(0, y0, v0),
          frame.at(width, y0, v0),
          frame.at(width, y1, v1),
          frame.at(0, y1, v1),
        ],
        [
          [0, along],
          [width, along],
          [width, along + run],
          [0, along + run],
        ],
        SLATE,
      );
      along += run;
    });
    addMass(frame, [0, width, 0.52, 0.72], [8.12, 8.26], surfaces.plain, COLOR.white);
    const ends = [
      createWall(frame, [0, depth], [0, 0]),
      createWall(frame, [width, 0], [width, depth]),
    ];
    ends.forEach((wall, i) => {
      const outline = profile.map(([v, y]) => [i ? v : depth - v, y]);
      clad(wall, i ? outline.reverse() : outline, surfaces.brick, LONDON_BRICK, 0.02);
    });
    const pots = { pots: 2, color: LONDON_BRICK };
    addChimney(frame, [-0.05, 0.75, 1.5, 3.2], [eaves, 10.2], { ...pots, potColor: POT_BUFF });
    addChimney(frame, [width - 0.7, width + 0.05, 1.5, 3.2], [eaves, 10.2], {
      ...pots,
      potColor: POT_RED,
    });
    for (const u of [3.15, 6]) {
      addMass(frame, [u, u + 0.95, -0.02, 1.4], [6.85, 8.1], surfaces.plain, COLOR.white, 0x9a9ca0);
      const face = createWall(frame, [u, -0.02], [u + 0.95, -0.02]);
      addTallPanes(face, [0.17, 6.98, 0.61, 0.95], 2, BLACK);
    }
  }

  /** Build the pub's white bay with the black-railed balcony over it, and the dark doorway beside it up its steps. */
  function addBayAndBalcony(frame, front) {
    const [floor, reach] = [3.85, 1];
    addMass(frame, [1.05, 3.55, -0.8, 0], [0, 3.6], surfaces.brick, PUB_WHITE);
    addMass(
      frame,
      [0.85, 5.05, -reach, 0],
      [floor - 0.2, floor],
      surfaces.plain,
      0x4c4d4c,
      0x8d8a83,
    );
    const bay = createWall(frame, [1.05, -0.8], [3.55, -0.8]);
    addTallPanes(bay, [0.5, 1.95, 1.5, 1.35], 2, BLACK);
    addFlowers(bay, [0.3, 2.2], 1.8, { every: 0.6 });
    addRailing(
      frame,
      [
        [0.9, 0],
        [0.9, -reach + 0.05],
        [5, -reach + 0.05],
        [5, 0],
      ],
      floor,
      BLACK,
    );
    addPatch(front, [3.8, 1.5, 0.95, 2], surfaces.plain, BLACK, 0.03);
    for (let step = 0; step < 6; step++)
      addMass(
        frame,
        [3.7, 4.85, -0.8 - step * 0.32, -0.48 - step * 0.32],
        [0, 1.5 - step * 0.25],
        surfaces.plain,
        0xb9b4a8,
      );
  }

  /** Build the raised terrace before the pub's right half, with black turned balusters, flowers, and a dark cellar door below. */
  function addPubTerrace(frame, front) {
    const [from, to, reach, floor] = [4.95, 8.75, 1.7, 1.75];
    addMass(frame, [from, to, -reach, 0], [0, floor], surfaces.brick, PUB_WHITE, COLOR.deck);
    addTallPanes(front, [5.7, 2.1, 1.7, 1.3], 3, BLACK);
    const edge = createWall(frame, [from, -reach], [to, -reach]);
    addPatch(edge, [2.4, 0.02, 0.7, 1.45], surfaces.plain, GLASS, 0.03);
    addBar(edge, [0, edge.length], [floor + 0.9, floor + 0.98], [-0.1, 0.02], BLACK);
    for (let s = 0.09; s < edge.length; s += 0.17)
      addBar(edge, [s - 0.03, s + 0.03], [floor, floor + 0.9], [-0.07, -0.01], BLACK);
    for (const s of [0.06, edge.length / 2, edge.length - 0.06])
      addBar(edge, [s - 0.07, s + 0.07], [floor, floor + 1.15], [-0.11, 0.03], BLACK);
    addFlowers(edge, [0.2, edge.length - 0.1], floor - 0.02, {
      every: 0.55,
      out: 0.12,
      size: 0.28,
    });
  }

  /** The pub's riverside terrace: a frame along its wall by the water, its width, and metres back to the road. */
  const TERRACE = { frame: createFrame([-99.6, -1866.9], [10.3, -0.1]), width: 10.3, depth: 8.2 };

  /** Build the terrace: a dark wall by the water, open under a timber deck at its left end, with ivy, black rails and flowers. */
  function addRiversideTerrace() {
    const { frame, width, depth } = TERRACE;
    const opening = 4.1;
    const wall = createWall(frame, [0, 0], [width, 0]);
    const sides = [
      createWall(frame, [0, depth], [0, 0]),
      createWall(frame, [width, 0], [width, depth]),
    ];
    for (const side of [wall, ...sides]) cladStrip(side, [-3, 0.02], surfaces.render, 0x565a4e);
    addPatch(wall, [0.2, -3, opening - 0.2, 2.75], surfaces.plain, 0x15181a, 0.02);
    addBar(wall, [-0.1, opening + 0.1], [-0.3, 0.06], [0, 0.25], WET_TIMBER, surfaces.timber);
    for (const s of [0, 1.35, 2.7, opening])
      addBar(wall, [s, s + 0.16], [-2.4, -0.3], [0.04, 0.2], WET_TIMBER, surfaces.timber);
    const floorOf = (u0, u1) => [
      [u0, 0],
      [u1, 0],
      [u1, depth],
      [u0, depth],
    ];
    addDeck(frame, floorOf(0, opening), 0.06, 0x7d6d5b, surfaces.timber);
    addDeck(frame, floorOf(opening, width), 0.06, 0x9a948a);
    for (let s = opening; s < width - 0.1; s += 0.62) {
      const hang = 0.5 + 0.95 * Math.abs(Math.sin(s * 5.3) * Math.cos(s * 2.1));
      const leaves = [
        [s, -hang],
        [s + 0.62, -hang * 0.7],
        [s + 0.62, 0.3],
        [s, 0.22],
      ];
      clad(wall, leaves, surfaces.foliage, 0x5d7d3c, 0.16);
    }
    addRailing(
      frame,
      [
        [0.08, depth - 1.5],
        [0.08, 0.1],
        [width - 0.08, 0.1],
        [width - 0.08, depth - 1.5],
      ],
      0.06,
      BLACK,
    );
    for (const s of [0.1, 3.2, 5.2, 7.5, width - 0.1])
      addBar(wall, [s - 0.07, s + 0.07], [0, 1.25], [-0.16, -0.02], 0x8b7a5c, surfaces.timber);
    addFlowers(wall, [0.5, 2.2], 1, { every: 0.8 });
    addFlowers(wall, [4.1, 9.8], 1, { every: 0.72 });
    addTerraceFurniture(frame);
  }

  /** Set out the terrace: green parasols over picnic tables, a lamp post, and the pub's hanging sign. */
  function addTerraceFurniture(frame) {
    for (const place of [
      [2.2, 3.6],
      [4, 1.9],
      [6.3, 4.2],
      [7.5, 1.9],
      [9, 3.6],
    ]) {
      addParasol(frame, place, PARASOL);
      addPicnicTable(frame, place, 0x7a4a33);
    }
    const post = ([u, v], half, [low, high], color) =>
      addMass(frame, [u - half, u + half, v - half, v + half], [low, high], surfaces.plain, color);
    const lamp = [2.6, 6.4];
    post(lamp, 0.06, [0, 3.6], BLACK);
    post(lamp, 0.17, [3.6, 4.1], 0xe6e3d2);
    post(lamp, 0.22, [4.1, 4.2], BLACK);
    post([1.35, 0.95], 0.07, [0, 2.5], COLOR.white);
    addHangingSign(createWall(frame, [0.85, 0.95], [1.85, 0.95]));
  }

  /** Hang the pub's sign: a plain white swan on dark green, in a black frame. */
  function addHangingSign(wall) {
    const [low, high] = [2.35, 3.85];
    addBar(wall, [0, 1], [low, high], [-0.06, 0.06], BLACK);
    addPatch(wall, [0.07, low + 0.07, 0.86, high - low - 0.14], surfaces.plain, 0x1d4a40, 0.08);
    const shape = (points) =>
      clad(
        wall,
        points.map(([s, y]) => [s, low + y]),
        surfaces.plain,
        0xf4f4f0,
        0.1,
      );
    shape(
      Array.from({ length: 12 }, (_, i) => {
        const angle = (i / 12) * Math.PI * 2;
        return [0.5 + Math.cos(angle) * 0.32, 0.4 + Math.sin(angle) * 0.17];
      }),
    );
    const neck = [
      [0.26, 0.42],
      [0.2, 0.62],
      [0.27, 0.8],
      [0.4, 0.94],
      [0.4, 1.1],
      [0.28, 1.16],
    ];
    neck.slice(1).forEach(([s1, y1], i) => {
      const [s0, y0] = neck[i];
      const length = Math.hypot(s1 - s0, y1 - y0);
      const [acrossS, acrossY] = [((y1 - y0) / length) * 0.055, ((s0 - s1) / length) * 0.055];
      shape([
        [s0 - acrossS, y0 - acrossY],
        [s0 + acrossS, y0 + acrossY],
        [s1 + acrossS, y1 + acrossY],
        [s1 - acrossS, y1 - acrossY],
      ]);
    });
    addPatch(wall, [0.17, low + 1.08, 0.11, 0.06], surfaces.plain, 0xd98032, 0.1);
  }

  /** Lay the gravel shore round the terrace and down its slipway, into the water, as slopes between [x, height, z] corners. */
  function addShore() {
    const slope = (corners, color) => {
      const [[ax, , az], [bx, , bz], [cx, , cz]] = corners;
      const isFacingDown = (bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0;
      const facingUp = isFacingDown ? [...corners].reverse() : corners;
      addPanel(
        surfaces.plain,
        facingUp,
        facingUp.map(([x, , z]) => [x, z]),
        color,
      );
      return facingUp;
    };
    const [DRY, DAMP, WET] = [0x968a70, 0x7d725c, 0x635d4d];
    const [wallLeft, wallRight] = [
      [-99.6, 0.95, -1866.9],
      [-89.3, 0.85, -1867],
    ];
    const [edgeLeft, edgeRight] = [
      [-100, 0.05, -1863.8],
      [-89, 0.05, -1863.8],
    ];
    const [cornerRight, middleRight, farRight, tipRight] = [
      [-89.5, 0.75, -1871.5],
      [-78.5, 0.7, -1869.8],
      [-67.9, 0.55, -1868],
      [-80, 0.1, -1865.4],
    ];
    const [slipLeft, slipEdge] = [
      [-103.8, 0.6, -1866.5],
      [-104, 0.02, -1862.6],
    ];
    const strand = [slope([wallLeft, wallRight, edgeRight, edgeLeft], DAMP)];
    slope([edgeLeft, edgeRight, [-88.8, -0.7, -1861.4], [-100, -0.7, -1861.4]], WET);
    strand.push(
      slope([wallRight, cornerRight, middleRight, tipRight], DAMP),
      slope([middleRight, farRight, [-67.6, -0.3, -1865.2], tipRight], DAMP),
      slope([wallRight, tipRight, edgeRight], DAMP),
    );
    slope([edgeRight, tipRight, [-79.5, -0.7, -1862.8], [-88.8, -0.7, -1861.4]], WET);
    slope([tipRight, [-67.6, -0.3, -1865.2], [-79.5, -0.7, -1862.8]], WET);
    slope([[-103.9, 1.25, -1873.8], [-99.7, 1.25, -1873.1], wallLeft, slipLeft], DRY);
    slope([slipLeft, wallLeft, edgeLeft, slipEdge], DAMP);
    slope([slipEdge, edgeLeft, [-100, -0.7, -1861.4], [-105, -0.7, -1860.2]], WET);
    const random = seededRandom(1784);
    for (const corners of strand)
      for (const triangle of corners
        .slice(2)
        .map((_, i) => [corners[0], corners[i + 1], corners[i + 2]]))
        strewGravel(triangle, random);
  }

  /** Strew worn patches of paler and darker gravel, and loose stones, over a triangle of the shore given by its [x, height, z] corners. */
  function strewGravel([a, b, c], random) {
    const [ux, uy, uz] = b.map((value, i) => value - a[i]);
    const [vx, vy, vz] = c.map((value, i) => value - a[i]);
    const twice = ux * vz - uz * vx;
    const heightAt = (x, z) => {
      const [dx, dz] = [x - a[0], z - a[2]];
      return a[1] + ((dx * vz - dz * vx) * uy + (dz * ux - dx * uz) * vy) / twice;
    };
    const somewhere = () => {
      const [along, across] = [Math.sqrt(random()), random()];
      const point = (axis) => lerp(a[axis], lerp(b[axis], c[axis], across), along);
      return [point(0), point(2)];
    };
    const ringAt = ([x, z], radius, lift, stretch) =>
      Array.from({ length: 6 }, (_, i) => {
        const turn = (-i / 6) * Math.PI * 2;
        const reach = radius * lerp(0.65, 1.15, random());
        const [px, pz] = [x + Math.cos(turn) * reach * stretch, z + Math.sin(turn) * reach];
        return [px, heightAt(px, pz) + lift, pz];
      });
    const lay = (corners, color) =>
      addPanel(
        surfaces.plain,
        corners,
        corners.map(([x, , z]) => [x, z]),
        color,
      );
    const pick = (colors) => colors[Math.floor(random() * colors.length)];
    const area = Math.abs(twice) / 2;
    for (let i = 0; i < area * 0.55; i++) {
      const radius = lerp(0.15, 0.6, random() ** 2);
      lay(ringAt(somewhere(), radius, 0.02 + (i % 4) * 0.006, 2.1), pick(GRAVEL_PATCHES));
    }
    for (let i = 0; i < area * 4; i++) {
      const [place, radius] = [somewhere(), lerp(0.035, 0.15, random() ** 3)];
      const [ring, color] = [ringAt(place, radius, -0.02, 1.2), pick(STONES)];
      const top = [place[0], heightAt(...place) + radius * 0.75, place[1]];
      ring.forEach((corner, k) => lay([corner, ring[(k + 1) % ring.length], top], color));
    }
  }

  /** Grow ivy over parts of a wall, by the metres along it that each part spans and its heights there. */
  function growIvy(wall, parts) {
    const LEAF = 0.55;
    for (const [from, to, low, high] of parts) {
      const count = Math.max(2, Math.round((to - from) / LEAF));
      const topAt = (i) => {
        const inside = Math.min(1, 0.45 + Math.min(i, count - i) * 0.4);
        return lerp(low, high, inside * (0.86 + 0.14 * Math.sin(i * 1.7 + from)));
      };
      for (let i = 0; i < count; i++) {
        const [s0, s1] = [i, i + 1].map((step) => lerp(from, to, step / count));
        const leaves = [
          [s0, low],
          [s1, low],
          [s1, topAt(i + 1)],
          [s0, topAt(i)],
        ];
        clad(wall, leaves, surfaces.foliage, i % 3 ? 0x47602f : 0x5b7436, 0.08 + (i % 3) * 0.03);
      }
    }
  }

  /** Build a tall white house of sashes in rows, under a low hipped roof. */
  function addWhiteHouse(frame, rect, { eaves, crown, inset, columns, sideColumns, rows }) {
    addMass(frame, rect, [0, eaves], surfaces.render, PUB_WHITE);
    addSlopedRoof(frame, rect, { eaves, crown, inset, color: HOUSE_TILE });
    const { front, right, left } = wallsOf(frame, rect);
    addBar(front, [0, front.length], [eaves - 0.25, eaves], [0, 0.12], COLOR.white);
    for (const foot of rows) {
      for (const s of columns) addOpening(front, "sash", [s, foot, 1, 1.75]);
      for (const wall of [right, left])
        for (const s of sideColumns) addOpening(wall, "sash", [s, foot, 0.9, 1.6]);
    }
  }

  /** Build the houses either side of the pub, and the brick garden wall before the one on the right. */
  function addNeighbours() {
    const stack = { color: LONDON_BRICK, potColor: POT_RED };
    const west = createFrame([-119.5, -1893], [8.7, -1.2]);
    addWhiteHouse(west, [0, 8.4, 0, 8.4], {
      eaves: 8.6,
      crown: 10.9,
      inset: 3.3,
      columns: [1.1, 3.7, 6.3],
      sideColumns: [1.6, 5.4],
      rows: [0.9, 3.7, 6.4],
    });
    addChimney(west, [0.3, 1.3, 3, 5], [8.4, 12.2], { ...stack, pots: 4 });
    addChimney(west, [7.1, 8.1, 4.4, 6], [8.4, 11.6], { ...stack, pots: 3 });
    const east = createFrame([-89.7, -1895.3], [13.3, -4.5]);
    addWhiteHouse(east, [0, 14, 0, 7.3], {
      eaves: 8.4,
      crown: 9.9,
      inset: 3.2,
      columns: [1.9, 5.3, 8.7, 12],
      sideColumns: [],
      rows: [3.3, 6],
    });
    cladStrip(createWall(east, [0, 7.3], [0, 0]), [0, 8.3], surfaces.brick, RED_BRICK, 0.02);
    addChimney(east, [6.4, 7.7, 3.2, 4.6], [9, 11.3], { ...stack, pots: 3 });
    const face = createWall(east, [0, 0], [14, 0]);
    for (const s of [1.9, 5.3, 12]) addOpening(face, "sash", [s, 0.6, 1, 1.9]);
    addOpening(face, "doors", [8.5, 0.05, 1.3, 2.4]);
    addMass(east, [8, 10.3, -1, 0], [2.6, 2.85], surfaces.plain, COLOR.white);
    for (const u of [8.1, 10.2])
      addMass(east, [u - 0.09, u + 0.09, -0.95, -0.77], [0, 2.6], surfaces.plain, COLOR.white);
    const garden = createFrame([-89.4, -1883.4], [17.6, 2.8]);
    for (const [from, to] of [
      [0, 9.1],
      [10.3, 17.8],
    ]) {
      addMass(garden, [from, to, 0, 0.3], [0, 1.4], surfaces.brick, 0x94694f);
      addMass(garden, [from - 0.05, to + 0.05, -0.05, 0.35], [1.4, 1.48], surfaces.brick, 0x80563f);
    }
    growIvy(createWall(garden, [0, 0], [17.8, 0]), [
      [0, 1.7, 0, 1.6],
      [3.4, 5, 0.75, 1.55],
      [6.8, 9.1, 0, 1.3],
      [10.3, 12.4, 0.2, 1.6],
      [14.4, 17.8, 0, 1.6],
    ]);
  }

  addPub();
  addRiversideTerrace();
  addShore();
  addNeighbours();
};

/**
 * Build the Barmy Arms with the walled yard, pavilion and planting before it, the brick cottages beside it, and plainer versions of the
 * timbered house and the cream block beyond, after a photograph taken from Eel Pie Island. Each stands on its mapped footprint: the
 * photograph's view was matched to their corners, and heights were read off it.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieBarmyArms = (kit) => {
  const { COLOR, surfaces, createFrame, createWall, wallsOf, clad, cladStrip, addPanel } = kit;
  const { addDeck, addMass, addBar, addBrace, addOpening, addTallPanes, addPatch, addSign } = kit;
  const { addSlopedRoof, addChimney, addParasol, addPicnicTable, addHedge, addTopiary } = kit;
  const [BLACK, WHITE_WALL, LEAD] = [0x1d1f20, 0xefeeea, 0x8b929a];
  const [DARK_TILE, BROWN_TILE, MOSS, SLATE] = [0x54423a, 0x5a4c42, 0x6d7048, 0x5a6068];
  const [BROWN_BRICK, RED_BRICK, POT_RED] = [0x8c6446, 0x9a5b42, 0xb5573a];
  const [BEECH, STRAW, BENCH, DAMP_STONE] = [0x9a4f28, 0xb79d63, 0x5a4634, 0x474334];

  /** Roof a range along the river between a hip at its left end, so many metres long or none, and an upright gable at its right. */
  function addHippedRange(frame, [u0, u1, v0, v1], { eaves, ridge, hip, color, gable }) {
    const [middle, over, foot] = [(v0 + v1) / 2, 0.2, eaves - 0.08];
    const top = u0 + hip;
    const left = hip ? u0 - over : u0;
    const slope = Math.hypot(ridge - eaves, middle - v0);
    const tile = (corners, alongs) =>
      addPanel(
        surfaces.roof,
        corners.map(([u, y, v]) => frame.at(u, y, v)),
        corners.map(([, y], i) => [alongs[i], y > foot ? slope : 0]),
        color,
      );
    const [peakLeft, peakRight] = [
      [top, ridge, middle],
      [u1, ridge, middle],
    ];
    const front = [[left, foot, v0 - over], [u1, foot, v0 - over], peakRight, peakLeft];
    tile(front, [0, u1 - left, u1 - left, top - left]);
    const back = [[u1, foot, v1 + over], [left, foot, v1 + over], peakLeft, peakRight];
    tile(back, [0, u1 - left, u1 - top, 0]);
    if (hip) {
      const end = [[left, foot, v1 + over], [left, foot, v0 - over], peakLeft];
      tile(end, [0, v1 - v0, (v1 - v0) / 2]);
    }
    const ends = [
      createWall(frame, [u1, v0], [u1, v1]),
      ...(hip ? [] : [createWall(frame, [u0, v1], [u0, v0])]),
    ];
    for (const end of ends) {
      const outline = [
        [0, eaves - 0.1],
        [end.length, eaves - 0.1],
        [end.length / 2, ridge],
      ];
      clad(end, outline, ...gable);
    }
  }

  /** Glaze an opening in rows of small panes between thin white bars. */
  function addSmallPanes(wall, [from, foot, width, height], [across, up]) {
    addTallPanes(wall, [from, foot, width, height], 1);
    const bar = 0.018;
    for (let i = 1; i < across; i++) {
      const s = from + (width * i) / across;
      addPatch(wall, [s - bar, foot, bar * 2, height], surfaces.plain, COLOR.white, 0.05);
    }
    for (let i = 1; i < up; i++) {
      const y = foot + (height * i) / up;
      addPatch(wall, [from, y - bar, width, bar * 2], surfaces.plain, COLOR.white, 0.05);
    }
  }

  /** Set a dormer into a roof's front slope: a flat lead top and cheeks, and a white small-paned window. */
  function addDormer(frame, [u, v, width], [foot, top], panes) {
    addMass(frame, [u, u + width, v, v + 2.2], [foot, top], surfaces.plain, LEAD);
    const face = createWall(frame, [u, v], [u + width, v]);
    const surround = [0.06, foot + 0.05, width - 0.12, top - foot - 0.12];
    addPatch(face, surround, surfaces.plain, COLOR.white, 0.02);
    addSmallPanes(face, [0.16, foot + 0.15, width - 0.32, top - foot - 0.32], [panes, 3]);
  }

  /** Hang a black shutter with a plain white motif: three small lozenges on a thin line. */
  function addShutter(wall, from, [foot, height]) {
    const middle = from + 0.23;
    addPatch(wall, [from, foot, 0.46, height], surfaces.plain, BLACK, 0.05);
    const line = [middle - 0.015, foot + 0.2, 0.03, height - 0.4];
    addPatch(wall, line, surfaces.plain, COLOR.white, 0.07);
    for (const [share, size] of [
      [0.2, 0.07],
      [0.5, 0.12],
      [0.8, 0.07],
    ]) {
      const y = foot + height * share;
      const lozenge = [
        [middle - size, y],
        [middle, y - size],
        [middle + size, y],
        [middle, y + size],
      ];
      clad(wall, lozenge, surfaces.plain, COLOR.white, 0.08);
    }
  }

  /** The pub's plot, from its left corner nearest the river: its pavilion and yard in front, and the house 7.4 m back. */
  const PLOT = createFrame([-413.8, -1809.8], [16.2, -13.3]);
  const HOUSE = { rect: [3.5, 17.5, 7.4, 15.4], front: 7.4, eaves: 6.8, ridge: 9.8 };

  /** Build the pub's house: white walls, three dormers, a tall chimney at each end, shuttered sashes and its name board. */
  function addHouse() {
    const { rect, front: v, eaves, ridge } = HOUSE;
    addMass(PLOT, rect, [0, eaves], surfaces.render, WHITE_WALL);
    addHippedRange(PLOT, rect, {
      eaves,
      ridge,
      hip: 2.6,
      color: DARK_TILE,
      gable: [surfaces.render, WHITE_WALL, 0.02],
    });
    for (const [u, width, panes] of [
      [5.6, 1.35, 3],
      [9.65, 1.7, 4],
      [14.2, 1.35, 3],
    ])
      addDormer(PLOT, [u, v + 0.35, width], [6.95, 8.15], panes);
    const stack = { pots: 1, color: WHITE_WALL, surface: surfaces.render };
    addChimney(PLOT, [3.25, 3.95, 8, 9.3], [0, 9.7], { ...stack, potColor: POT_RED });
    addChimney(PLOT, [17.1, 17.95, 9.9, 11.4], [6, 10.6], { ...stack, potColor: 0x5a3a30 });
    const wall = createWall(PLOT, [rect[0], v], [rect[1], v]);
    const [sill, height] = [4.1, 1.5];
    for (const s of [2.05, 6, 8.25, 11.7]) addOpening(wall, "sash", [s, sill, 0.9, height]);
    for (const s of [1.42, 3.12, 7.05, 7.62, 9.32, 11.07, 12.77])
      addShutter(wall, s, [sill - 0.05, height + 0.1]);
    addPatch(wall, [6.7, 5.72, 6, 0.8], surfaces.plain, 0x1f3f38, 0.05);
    addSign(wall, [6.85, 5.82, 5.7, 0.6], "BARMY ARMS", {
      board: "#a98a3c",
      ink: "#1c1a14",
      font: "700 SIZE Georgia, serif",
    });
    addSmallPanes(wall, [1.05, 1.5, 2.3, 1.55], [8, 4]);
    addBar(wall, [0.7, 3.6], [3.4, 3.56], [0, 0.4], LEAD);
    for (const [s, width] of [
      [10.5, 1.5],
      [12.3, 1.3],
    ])
      addSmallPanes(wall, [s, 1.3, width, 1.5], [4, 4]);
    addPubBay();
    addPubDoor(wall);
  }

  /** Build the pub's small-paned bay under its pointed lead roof. */
  function addPubBay() {
    const { front: v } = HOUSE;
    const [middle, half, reach, eaves] = [10.3, 1.05, 0.95, 3.1];
    const corners = [
      [middle - half, v],
      [middle - half * 0.55, v - reach],
      [middle + half * 0.55, v - reach],
      [middle + half, v],
    ];
    corners.slice(1).forEach((to, i) => {
      const side = createWall(PLOT, corners[i], to);
      cladStrip(side, [0, eaves], surfaces.render, WHITE_WALL);
      addSmallPanes(side, [0.12, 1.5, side.length - 0.24, 1.45], [3, 4]);
      const roof = [
        side.at(-0.08, eaves, 0.12),
        side.at(side.length + 0.08, eaves, 0.12),
        PLOT.at(middle, 4, v),
      ];
      const uvs = [
        [0, 0],
        [1, 0],
        [0.5, 1],
      ];
      addPanel(surfaces.plain, roof, uvs, LEAD);
    });
  }

  /** Build the pub's dark door under a flat black canopy, and its steps with chequered risers. */
  function addPubDoor(wall) {
    const { front: v } = HOUSE;
    addPatch(wall, [8.3, 0.75, 1.1, 2.35], surfaces.plain, BLACK, 0.04);
    addTallPanes(wall, [8.45, 1.75, 0.8, 1.05], 2, BLACK);
    addBar(wall, [7.95, 9.75], [3.2, 3.36], [0, 0.75], BLACK);
    const [left, right, check] = [11.45, 13.2, 0.125];
    for (let step = 0; step < 4; step++) {
      const [near, top] = [v - 0.75 - step * 0.35, 0.76 - step * 0.19];
      const tread = [left, right, near, near + (step ? 0.35 : 0.75)];
      addMass(PLOT, tread, [0, top], surfaces.plain, 0xd8d3c6);
      const riser = createWall(PLOT, [left, near], [right, near]);
      for (let i = step % 2; i < 14; i += 2)
        addPatch(riser, [i * check, top - 0.19, check, 0.19], surfaces.plain, BLACK, 0.01);
    }
  }

  /** Build the lower white wing at the pub's right, under a parapet that slopes away, with a mossy lean-to roof along it. */
  function addWing() {
    const [from, to, near, back, high, low] = [17.5, 21, 7.4, 14, 6.8, 5.9];
    const width = to - from;
    const outline = [
      [0, 0],
      [width, 0],
      [width, low],
      [0, high],
    ];
    const mirrored = outline.map(([s, y]) => [width - s, y]).reverse();
    const front = createWall(PLOT, [from, near], [to, near]);
    clad(front, outline, surfaces.render, WHITE_WALL);
    clad(createWall(PLOT, [to, back], [from, back]), mirrored, surfaces.render, WHITE_WALL);
    cladStrip(createWall(PLOT, [to, near], [to, back]), [0, low], surfaces.render, WHITE_WALL);
    const roof = [
      PLOT.at(from, high, near),
      PLOT.at(to, low, near),
      PLOT.at(to, low, back),
      PLOT.at(from, high, back),
    ];
    addPanel(surfaces.plain, roof, outline, LEAD);
    addOpening(front, "sash", [1.6, 4.05, 0.8, 1.55]);
    addSmallPanes(front, [0.9, 1.5, 1.1, 1.3], [3, 3]);
    const leanTo = [
      front.at(-0.3, 3.3, 0.7),
      front.at(width + 0.1, 3.3, 0.7),
      front.at(width + 0.1, 3.8, 0),
      front.at(-0.3, 3.8, 0),
    ];
    const uvs = [
      [0, 0],
      [width + 0.4, 0],
      [width + 0.4, 0.9],
      [0, 0.9],
    ];
    addPanel(surfaces.roof, leanTo, uvs, MOSS);
    addChimney(PLOT, [19.3, 20, 11, 11.8], [5.9, 7.2], {
      pots: 0,
      color: WHITE_WALL,
      surface: surfaces.render,
    });
  }

  /** Build the white pavilion at the front left, under a hipped mossy roof, and the walled yard with its black gates at the right. */
  function addPavilionAndYard() {
    const rect = [0, 4.1, 0, 5];
    addMass(PLOT, rect, [0, 2.3], surfaces.render, WHITE_WALL);
    const roof = { eaves: 2.25, crown: 3.4, inset: 2.05, color: MOSS };
    addSlopedRoof(PLOT, [-0.1, 4.2, -0.1, 5.1], roof);
    addSmallPanes(wallsOf(PLOT, rect).front, [0.65, 0.75, 2.8, 1.15], [14, 5]);
    const [from, to] = [16.5, 21];
    addMass(PLOT, [from, to, 2.2, 2.45], [0, 2.8], surfaces.brick, WHITE_WALL);
    addMass(PLOT, [from, from + 0.25, 2.45, 7.4], [0, 2.8], surfaces.brick, WHITE_WALL);
    addMass(PLOT, [to - 0.25, to, 0, 7.4], [0, 2.2], surfaces.brick, WHITE_WALL);
    addMass(PLOT, [from, to - 0.3, 0, 0.08], [0, 1.7], surfaces.timber, BLACK);
    addMass(PLOT, [to - 0.3, to + 0.1, -0.1, 0.3], [0, 2], surfaces.render, WHITE_WALL);
  }

  /** Set out what stands before the pub: black parasols, tables, and low dark planters with clipped green hedges. */
  function addPubFront() {
    for (const place of [
      [6.4, 3.2],
      [8.6, 4.4],
      [9.6, 2.4],
      [14.8, 3],
      [15.2, 4.9],
    ]) {
      addParasol(PLOT, place, BLACK);
      addPicnicTable(PLOT, place, BENCH);
    }
    for (const [u0, u1] of [
      [2.6, 10.8],
      [13.2, 16.2],
    ]) {
      addMass(PLOT, [u0, u1, -1.6, -0.7], [0, 0.5], surfaces.timber, 0x2b2d2e);
      addHedge(PLOT, [u0 + 0.05, u1 - 0.05], [-1.55, -0.75], 1.05, 0x3f5a2c);
    }
  }

  /** Set a small-paned window in a white surround with a shallow arched head. */
  function addArchedPanes(wall, [from, foot, width, height], panes) {
    const [edge, rise] = [0.09, 0.12];
    const surround = [
      [from - edge, foot - edge],
      [from + width + edge, foot - edge],
      [from + width + edge, foot + height + edge],
      [from + width / 2, foot + height + edge + rise],
      [from - edge, foot + height + edge],
    ];
    clad(wall, surround, surfaces.plain, COLOR.white, 0.02);
    addSmallPanes(wall, [from, foot, width, height], panes);
  }

  /** Build the long brick cottages under one big tiled roof: two rows of white windows, two dormers and a chimney. */
  function addCottages() {
    const frame = createFrame([-437.8, -1811.1], [11.9, -10.7]);
    const [width, depth, eaves, ridge, seam] = [16, 8.7, 5.6, 9.1, 9.6];
    const rect = [0, width, 0, depth];
    addMass(frame, [0, seam, 0, depth], [0, eaves], surfaces.brick, BROWN_BRICK);
    addMass(frame, [seam, width, 0, depth], [0, eaves], surfaces.brick, RED_BRICK);
    addHippedRange(frame, rect, {
      eaves,
      ridge,
      hip: 3.1,
      color: BROWN_TILE,
      gable: [surfaces.brick, RED_BRICK, 0.02],
    });
    for (const u of [6.6, 12.1]) addDormer(frame, [u, 1.25, 1.35], [6.75, 7.9], 3);
    addChimney(frame, [4.5, 5.85, 3.8, 4.9], [8, 10.2], {
      pots: 2,
      color: BROWN_BRICK,
      potColor: POT_RED,
    });
    const { front } = wallsOf(frame, rect);
    for (const s of [2.35, 6.3]) {
      addArchedPanes(front, [s, 4.1, 1.45, 0.95], [6, 2]);
      addArchedPanes(front, [s + 0.05, 1.1, 1.35, 1.55], [4, 4]);
    }
    for (const s of [10.25, 12.2, 14.15]) addArchedPanes(front, [s, 3.9, 1.05, 1.5], [3, 4]);
    for (const s of [12.2, 14.15]) addArchedPanes(front, [s, 1.05, 1.05, 1.55], [3, 4]);
    addBar(front, [seam, width], [3.2, 3.3], [0, 0.07], RED_BRICK, surfaces.brick);
    for (const [s, door] of [
      [0.85, COLOR.white],
      [9.95, 0x6e6a58],
    ]) {
      addPatch(front, [s - 0.12, 0, 1.24, 2.45], surfaces.plain, COLOR.white, 0.03);
      addPatch(front, [s, 0, 1, 2.1], surfaces.plain, door, 0.05);
      addTallPanes(front, [s + 0.15, 1.15, 0.7, 0.8], 2);
      addBar(front, [s - 0.25, s + 1.25], [2.45, 2.58], [0, 0.35], COLOR.white);
    }
  }

  /** Build the black-and-white timbered house further left, simply. */
  function addTimberedHouse() {
    const frame = createFrame([-451.6, -1805.4], [5.5, -2.9]);
    const [rect, eaves, ridge] = [[0, 6.2, 0, 9], 4.9, 8.2];
    addMass(frame, rect, [0, eaves], surfaces.render, WHITE_WALL);
    const gable = [surfaces.render, WHITE_WALL, 0.02];
    addHippedRange(frame, rect, { eaves, ridge, hip: 0, color: DARK_TILE, gable });
    const { front, right } = wallsOf(frame, rect);
    for (const wall of [front, right]) {
      for (const y of [0.15, 2.5, eaves - 0.15])
        addBrace(wall, [0, y], [wall.length, y], BLACK, 0.2);
      const bays = Math.round(wall.length / 1.5);
      for (let i = 0; i <= bays; i++) {
        const s = 0.08 + (i / bays) * (wall.length - 0.16);
        addBrace(wall, [s, 0], [s, eaves], BLACK, 0.16);
      }
      for (const s of [1.85, 4.05]) {
        addSmallPanes(wall, [s, 3.1, 0.85, 1.1], [3, 3]);
        addSmallPanes(wall, [s, 0.9, 0.85, 1.2], [3, 3]);
      }
    }
    addChimney(frame, [2.2, 3.6, 4, 5], [6.5, 9.8], {
      pots: 3,
      color: RED_BRICK,
      potColor: POT_RED,
    });
  }

  /** Build the cream rendered block with its slate roof beyond the pub, simply. */
  function addCreamBlock() {
    const frame = createFrame([-400.4, -1846.5], [7.2, -5.3]);
    const [rect, cream, eaves] = [[0, 8.9, 0, 11], 0xe3d6a2, 8.6];
    addMass(frame, rect, [0, eaves], surfaces.render, cream);
    const gable = [surfaces.render, cream, 0.02];
    addHippedRange(frame, rect, { eaves, ridge: 12.4, hip: 0, color: SLATE, gable });
    const { front, left } = wallsOf(frame, rect);
    for (const wall of [front, left])
      for (const y of [0.9, 3.7, 6.4])
        for (const share of [0.12, 0.44, 0.76])
          addOpening(wall, "sash", [wall.length * share, y, 0.95, 1.4]);
  }

  /** The Embankment's edge upstream of the river steps: metres along it, and back from it. */
  const PROMENADE = createFrame([-416.3, -1782.5], [19.3, -9.4]);

  /** Grow a clump of tall straw-coloured grass, as blades fanned out from its foot. */
  function addGrass([u, v], height) {
    const [blades, wide] = [26, 0.045];
    const uvs = [
      [0, 0],
      [0.1, 0],
      [0.05, 1],
    ];
    for (let i = 0; i < blades; i++) {
      const lean = 0.12 + 0.5 * ((i * 0.618) % 1);
      const [du, dv] = [Math.cos(i * 2.4), Math.sin(i * 2.4)];
      const [footU, footV] = [u + du * 0.12, v + dv * 0.12];
      const [left, right] = [-wide, wide].map((side) =>
        PROMENADE.at(footU + dv * side, 0, footV - du * side),
      );
      const tip = PROMENADE.at(u + du * lean, height * (1.05 - lean * 0.5), v + dv * lean);
      addPanel(surfaces.plain, [left, right, tip], uvs, STRAW);
      addPanel(surfaces.plain, [right, left, tip], uvs, STRAW);
    }
  }

  /** Plant the beds along the Embankment: clipped russet beech hedges with grasses before them, and benches facing the river. */
  function addBeds() {
    for (const [from, to] of [
      [-5, 3.3],
      [5.6, 18.4],
      [27.8, 31],
    ]) {
      const bed = [
        [from - 0.2, 7.6],
        [to + 0.2, 7.6],
        [to + 0.2, 10.2],
        [from - 0.2, 10.2],
      ];
      addDeck(PROMENADE, bed, 0.06, 0x5d4a36);
      addHedge(PROMENADE, [from, to], [9.1, 10], 1, BEECH);
      addHedge(PROMENADE, [from, to], [7.7, 8], 0.3, 0x5a6a34);
      for (let u = from + 0.7, i = 0; u < to - 0.4; u += 1.15 + (i % 3) * 0.35, i++)
        addGrass([u, 8.55 + (i % 2) * 0.2], 0.75 + (i % 4) * 0.12);
    }
    for (const u of [9.2, 12, 29.3]) {
      addMass(PROMENADE, [u, u + 1.9, 7, 7.45], [0.4, 0.47], surfaces.timber, BENCH);
      addMass(PROMENADE, [u, u + 1.9, 7.45, 7.52], [0.55, 0.9], surfaces.timber, BENCH);
      for (const end of [0.15, 1.65])
        addMass(PROMENADE, [u + end, u + end + 0.1, 7.05, 7.5], [0, 0.4], surfaces.plain, BLACK);
    }
  }

  /** Build the old river steps in the wall's recess: two flights up to the right with a landing between, dark with damp. */
  function addRiverSteps() {
    const recess = createFrame([-398, -1793.7], [5.6, -3.1]);
    const [tread, rise, foot] = [0.3, 0.2, -3.4];
    const block = (from, to, top) =>
      addMass(recess, [from, to, -0.95, 0], [foot, top], surfaces.render, DAMP_STONE);
    for (const { from, count, low } of [
      { from: 0.7, count: 7, low: -2.5 },
      { from: 4, count: 6, low: -1.1 },
    ])
      for (let i = 0; i < count; i++)
        block(from + i * tread, from + (i + 1) * tread, low + i * rise);
    block(2.8, 4, -1.15);
    block(5.8, 6.4, 0.02);
    for (const s of [2.9, 3.8, 5.5]) addTopiary(recess.at(s, -1.2, -0.1), 0.16, 0x4f6a30);
  }

  addHouse();
  addWing();
  addPavilionAndYard();
  addPubFront();
  addCottages();
  addTimberedHouse();
  addCreamBlock();
  addBeds();
  addRiverSteps();
};
