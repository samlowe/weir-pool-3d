/* Teddington's man-made lock island: its lawns, lock gates and quays, and the boat rollers joining it to the natural island. */

/** Island axes for laying out the lock island: along runs upstream beside the barge lock's edge and across runs south from it. */
WeirPool.lockIslandFrame = (() => {
  const [origin, dir] = [
    [-385.9, -264.9],
    [0.8126, 0.583],
  ];
  return {
    dir,
    /** Find the world [x, z] of a point given in metres along and across the island. */
    toWorld: (along, across) => [
      origin[0] + dir[0] * along - dir[1] * across,
      origin[1] + dir[1] * along + dir[0] * across,
    ],
    /** Find how far along and across the island a world point lies. */
    toLocal: ([x, z]) => [
      (x - origin[0]) * dir[0] + (z - origin[1]) * dir[1],
      (z - origin[1]) * dir[0] - (x - origin[0]) * dir[1],
    ],
  };
})();

/** List the corners of the main island's straight river front, from the lawn's downstream end to the launch lock. */
WeirPool.lockIslandRiverFront = () =>
  WeirPool.world.LOCK_ISLANDS.main.filter((corner) => {
    const [along, across] = WeirPool.lockIslandFrame.toLocal(corner);
    return along > 8 && along < 144 && across > 19;
  });

/**
 * List the island's trees, garden shrubs and long planted border, for the landscape to draw with its own foliage.
 * @returns {Array<{species: string, x: number, y: number, z: number, height: number}>} Plants with their heights in metres.
 */
WeirPool.lockIslandPlants = () => {
  const { world, util, lockIslandFrame } = WeirPool;
  const random = util.seededRandom(61);
  const place = (species, [x, z], height, sunk = 0) => ({
    species,
    x,
    z,
    y: world.LEVELS.ground - sunk,
    height,
  });
  const mapped = [
    ["oak", [-391, -250.5], 11],
    ["oak", [-399.5, -256.8], 3.4],
    ["oak", [-383.5, -245], 8.5],
    ["oak", [-342.7, -221.8], 10],
    ["oak", [-256.5, -161], 9.5],
    ["shrub", [-362.1, -227.9], 3],
    ["shrub", [-323.7, -205.4], 3],
    ["shrub", [-337.7, -207.9], 1.5],
  ].map(([species, at, height]) => place(species, at, height));
  const riverFront = world.LOCK_ISLAND_BANK.edge;
  const [[startX, startZ], [endX, endZ]] = world.LOCK_ISLAND_PONTOON.access;
  const pathToPontoon = [
    [startX * 2 - endX, startZ * 2 - endZ],
    [endX, endZ],
  ];
  const border = [3.3, 4.8]
    .flatMap((inland, row) =>
      util
        .walkPolyline(riverFront, 1.45, 1 + row * 0.7)
        .map(({ x, z, angle }) =>
          place(
            "shrub",
            [
              x + Math.cos(angle) * inland + random() * 0.5,
              z - Math.sin(angle) * inland - random() * 0.5,
            ],
            (row ? 1.25 : 0.95) + random() * 0.75,
            0.15,
          ),
        ),
    )
    .filter(({ x, z }) => util.closestOnPolyline(x, z, pathToPontoon).distance > 1.7);
  const beds = [
    [118, 14.5, 9, 4],
    [131.5, 9, 6, 1.7],
  ].flatMap(([along, across, count, radius]) =>
    Array.from({ length: count }, (_, i) =>
      place(
        "shrub",
        lockIslandFrame.toWorld(
          along + Math.cos(i * 2.4) * radius * Math.sqrt(random()),
          across + Math.sin(i * 2.4) * radius * Math.sqrt(random()),
        ),
        1 + random() * 0.9,
        0.15,
      ),
    ),
  );
  const weeds = [
    [0.35, 0.05, 0.8, 0.85],
    [-0.5, 1.15, 0.85, 0.6],
    [-1.3, 2.1, 1.1, 0.5],
    [-2.1, 2.6, 1.3, 0.45],
  ]
    .flatMap(([out, y, spacing, tall], row) =>
      util.walkPolyline(riverFront, spacing, 2.5 + row * 0.3).map(({ x, z, angle }) => {
        const reach = out + (random() - 0.5) * 0.5;
        const spot = [x - Math.cos(angle) * reach, z + Math.sin(angle) * reach];
        const isLeafy = row > 0 && random() < 0.3;
        return {
          ...place(
            isLeafy ? "shrub" : "reeds",
            spot,
            tall * (0.7 + random() * 0.7) * (isLeafy ? 1.3 : 1),
          ),
          y: y - 0.18,
        };
      }),
    )
    .filter(({ x, z }) => util.closestOnPolyline(x, z, pathToPontoon).distance > 1.1);
  return [...mapped, ...border, ...beds, ...weeds];
};

/** How far the control pedestals stand beyond a gate's heel, and to one side of the line of the gate. */
const LOCK_CONTROL = { beyond: 0.75, aside: 1.2, top: 1.135 };

/**
 * List the control pedestals, one by the heel of every mitre gate.
 * @returns {Array<{at: number[], inboard: number[], reach: number, side: number, gate: number[][]}>} Each pedestal's map
 *   position, the unit map direction from the operator's side towards it, its distance from the middle of the gate,
 *   which side of that line it is on (1 or -1), and the gate it works.
 */
WeirPool.lockControlPosts = () => {
  const { world } = WeirPool;
  return world.lockGates
    .filter((gate) => gate.length === 3)
    .flatMap((gate) => {
      const [first, , last] = gate;
      const middle = [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2];
      const slot = world.tidalGates.includes(gate) ? world.GATE_RECESS.depth + 0.1 : 0;
      return [
        [first, 1],
        [last, -1],
      ].map(([heel, side]) => {
        const length = Math.hypot(heel[0] - middle[0], heel[1] - middle[1]);
        const [dx, dz] = [(heel[0] - middle[0]) / length, (heel[1] - middle[1]) / length];
        const reach = length + slot + LOCK_CONTROL.beyond;
        const [outX, outZ] = [-dz * side, dx * side];
        return {
          at: [
            middle[0] + dx * reach + outX * LOCK_CONTROL.aside,
            middle[1] + dz * reach + outZ * LOCK_CONTROL.aside,
          ],
          inboard: [-outX, -outZ],
          reach,
          side,
          gate,
        };
      });
    });
};
WeirPool.LOCK_CONTROL = LOCK_CONTROL;

/** Where two paddlers carry a kayak up the rollers' steps: their places along the slope, and across it. */
WeirPool.LOCK_PORTAGE = { along: [-1.3, 1.1], across: 1.05 };

/** Find the height of the rollers' slope at a distance along them. */
WeirPool.lockRollerHeight = (along) => {
  const { profile } = WeirPool.world.ROLLERS;
  const { clamp, lerp } = WeirPool.util;
  const end = Math.max(
    1,
    profile.findIndex(([reach]) => reach >= along),
  );
  const [[from, low], [to, high]] = [profile[end - 1], profile[end]];
  return lerp(low, high, clamp((along - from) / (to - from), 0, 1));
};

/**
 * Build the man-made lock island, the spurs either side of the skiff lock, all the lock gates and the boat rollers.
 * @returns {THREE.Group} Static scenery, merged by material.
 */
WeirPool.createLockIslands = () => {
  const { world, util, lockIslandFrame } = WeirPool;
  const { LEVELS, LOCK_ISLANDS, ROLLERS } = world;
  const { seededRandom, canvasTexture, mergeParts, lerp, toPoints } = util;
  const rollerHeight = WeirPool.lockRollerHeight;
  const GROUND = LEVELS.ground;
  const random = seededRandom(97);
  const group = new THREE.Group();

  const COLOR = {
    gate: 0x3f362c,
    gateBeam: 0x5a4c3b,
    wetGate: 0x2f301f,
    wetGateBeam: 0x43422c,
    white: 0xe9eae4,
    deck: 0x8d877b,
    steel: 0x8b9290,
    dark: 0x25292b,
    cabinet: 0x47625c,
    timber: 0x75603f,
    greyTimber: 0x857b69,
    concrete: 0xb9b2a2,
    green: 0x1f5a3c,
    red: 0xb8201f,
    yellow: 0xd8b32c,
    lamp: 0xf5efd8,
    roller: 0x9a6a48,
    wetTimber: 0x4a4334,
    wornWhite: 0xcfcec3,
    rust: 0x5e4a3a,
    mesh: 0x4b4541,
    float: 0x6f6a5c,
    pile: 0x262c44,
    brick: 0x9c5a40,
    tile: 0x7d4a38,
  };

  /** World-space triangle lists for panels, one per material; loose solids gather in props and soft planting in leaves. */
  const surfaces = Object.fromEntries(
    ["brick", "tiles", "openings", "concrete", "chambers"].map((name) => [
      name,
      { positions: [], normals: [], uvs: [], colors: [] },
    ]),
  );
  const props = [];
  const leaves = [];
  const tint = new THREE.Color();

  /** Add a flat convex panel to a surface, its corners anticlockwise as seen from the visible side. */
  function addPanel(surface, corners, uvs, color = 0xffffff) {
    const [a, b, c] = corners.map((corner) => new THREE.Vector3(...corner));
    const normal = b.sub(a).cross(c.sub(a)).normalize();
    tint.set(color);
    for (let i = 2; i < corners.length; i++) {
      for (const index of [0, i - 1, i]) {
        surface.positions.push(...corners[index]);
        surface.normals.push(normal.x, normal.y, normal.z);
        surface.uvs.push(...uvs[index]);
        surface.colors.push(tint.r, tint.g, tint.b);
      }
    }
  }

  /**
   * Create level axes: at() turns metres along, up from a base height and across to the right of travel into a world position.
   * @returns {{at: (along: number, y: number, across: number) => number[], angle: number}} angle turns a solid's x axis to face along.
   */
  function createFrame([x, z], [dx, dz], base = GROUND) {
    return {
      at: (along, y, across) => [
        x + dx * along - dz * across,
        base + y,
        z + dz * along + dx * across,
      ],
      angle: Math.atan2(-dz, dx),
    };
  }

  /** Create axes running from one map point to another. */
  function frameBetween([ax, az], [bx, bz], base) {
    const length = Math.hypot(bx - ax, bz - az);
    return { ...createFrame([ax, az], [(bx - ax) / length, (bz - az) / length], base), length };
  }

  /** Add a box centred on a position in a frame, sized along, up and across. */
  const addBox = (frame, [length, height, breadth], [along, y, across], color, turn = 0) =>
    props.push({
      geometry: util.boxAt(
        length,
        height,
        breadth,
        ...frame.at(along, y, across),
        frame.angle + turn,
      ),
      color,
    });

  /** Add a round bar between two positions in a frame. */
  const addRod = (frame, from, to, radius, color, sides = 5, endRadius = radius) =>
    props.push({
      geometry: util.rodBetween(frame.at(...from), frame.at(...to), radius, sides, endRadius),
      color,
    });

  /** Stand a turned solid, modelled about its own foot, at a position in a frame. */
  const addTurned = (frame, geometry, at, color) =>
    props.push({ geometry: geometry.rotateY(frame.angle).translate(...frame.at(...at)), color });

  const island = createFrame(lockIslandFrame.toWorld(0, 0), lockIslandFrame.dir);

  /** Add a leafy mound, with specks of blossom if colours are given. */
  function addLeaves(frame, [along, y, across], radius, color, blossom = []) {
    leaves.push({
      geometry: new THREE.IcosahedronGeometry(radius, 1)
        .scale(1, 0.75, 1)
        .translate(...frame.at(along, y, across)),
      color,
    });
    for (let i = 0; i < blossom.length * 7; i++) {
      const [turn, rise] = [i * 2.4, 0.15 + random() * 0.8];
      const reach = radius * Math.sqrt(1 - rise * rise) * 1.02;
      props.push({
        geometry: new THREE.TetrahedronGeometry(radius * 0.16 + 0.02)
          .rotateY(turn)
          .translate(
            ...frame.at(
              along + Math.cos(turn) * reach,
              y + rise * radius * 0.8,
              across + Math.sin(turn) * reach,
            ),
          ),
        color: blossom[i % blossom.length],
      });
    }
  }

  /** Run a tubular railing through points given as [along, height, across]. */
  function addRailing(
    frame,
    points,
    color,
    { heights = [0.5, 1.02], spacing = 2.2, radius = 0.032 } = {},
  ) {
    for (let i = 1; i < points.length; i++) {
      const [from, to] = [points[i - 1], points[i]];
      const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / spacing));
      for (const height of heights)
        addRod(
          frame,
          [from[0], from[1] + height, from[2]],
          [to[0], to[1] + height, to[2]],
          radius,
          color,
          4,
        );
      for (let post = i > 1 ? 1 : 0; post <= count; post++) {
        const [along, y, across] = from.map((value, axis) => lerp(value, to[axis], post / count));
        addRod(
          frame,
          [along, y, across],
          [along, y + heights[heights.length - 1] + 0.02, across],
          radius * 1.25,
          color,
          4,
        );
      }
    }
  }

  /* ---------- Ground ---------- */

  const GROUND_MAP = { from: -24, to: 250, near: -4, far: 47.4, pixels: 4096 };

  /** Paint lawns, paths, tarmac and beds in island axes. */
  function createGroundTexture() {
    const scale = GROUND_MAP.pixels / (GROUND_MAP.to - GROUND_MAP.from);
    const { toLocal } = lockIslandFrame;
    return canvasTexture(
      GROUND_MAP.pixels,
      Math.round((GROUND_MAP.far - GROUND_MAP.near) * scale),
      (context) => {
        context.setTransform(
          scale,
          0,
          0,
          scale,
          -GROUND_MAP.from * scale,
          -GROUND_MAP.near * scale,
        );
        context.lineJoin = context.lineCap = "round";
        const trace = (points) => {
          context.beginPath();
          for (const point of points) context.lineTo(...point);
        };
        const fill = (points, color) => {
          trace(points);
          context.fillStyle = color;
          context.fill();
        };
        const line = (points, color, breadth, isClosed = false) => {
          trace(points);
          if (isClosed) context.closePath();
          context.strokeStyle = color;
          context.lineWidth = breadth;
          context.stroke();
        };
        /** Freckle a region with small patches of colour. */
        const speckle = (points, colors, count, size, alpha) => {
          context.save();
          trace(points);
          context.clip();
          context.globalAlpha = alpha;
          const [xs, ys] = [points.map(([a]) => a), points.map(([, c]) => c)];
          for (let i = 0; i < count; i++) {
            context.fillStyle = colors[i % colors.length];
            context.beginPath();
            context.ellipse(
              lerp(Math.min(...xs), Math.max(...xs), random()),
              lerp(Math.min(...ys), Math.max(...ys), random()),
              size * (0.4 + random()),
              size * (0.3 + random() * 0.5),
              random() * 3,
              0,
              7,
            );
            context.fill();
          }
          context.restore();
        };
        const LAWN = ["#8b9a4c", "#6c8238", "#9da05a", "#7a8c42"];
        const main = LOCK_ISLANDS.main.map(toLocal);
        fill(
          [
            [-24, -4],
            [250, -4],
            [250, 47.4],
            [-24, 47.4],
          ],
          "#8e8175",
        );
        speckle(
          [
            [-24, -4],
            [250, -4],
            [250, 47.4],
            [-24, 47.4],
          ],
          ["#a3968a", "#776b61", "#998a7d"],
          7000,
          0.3,
          0.2,
        );

        const lawn = [
          [-22, 5],
          [8, 5.2],
          [128, 5.2],
          [134, 7.4],
          [136, 27],
          [130, 30],
          [14, 30],
          [-22, 26],
        ];
        fill(lawn, "#7c8f43");
        context.save();
        trace(lawn);
        context.clip();
        for (let across = 5; across < 30; across += 2.6)
          line(
            [
              [-22, across],
              [137, across + 1],
            ],
            "rgba(150,162,84,0.28)",
            1.3,
          );
        context.restore();
        speckle(lawn, LAWN, 2600, 1.1, 0.25);
        const nose = [
          [-24, -4],
          [-1.5, -4],
          [-1.5, 3],
          [9, 5.4],
          [13, 30],
          [-24, 30],
        ];
        fill(nose, "#7c8f43");
        speckle(nose, LAWN, 900, 1.1, 0.25);
        line(
          main.filter(([along]) => along < -11).map(([along, across]) => [along * 0.88, across]),
          "#4d4a30",
          3.2,
        );
        fill(
          [
            [-3, 0.5],
            [196, 0.5],
            [196, 2.7],
            [-3, 2.7],
          ],
          "#7f9147",
        );
        speckle(
          [
            [-3, 0.5],
            [196, 0.5],
            [196, 2.7],
            [-3, 2.7],
          ],
          LAWN,
          900,
          0.6,
          0.35,
        );
        for (const along of [2, 88, 141, 194])
          fill(
            [
              [along - 3, 0],
              [along + 3, 0],
              [along + 3, 3],
              [along - 3, 3],
            ],
            "#9c9184",
          );
        line(
          [
            [-0.5, 4.1],
            [150, 4.1],
          ],
          "#9d8b7d",
          2.7,
        );

        const southEdge = main.filter(
          ([along, across]) => along > 14 && along < 139 && across > 20,
        );
        line(
          southEdge.map(([along, across]) => [along, across - 4.1]),
          "#4d5a2c",
          3.4,
        );
        line(
          southEdge.map(([along, across]) => [along, across - 6.2]),
          "#94895a",
          0.5,
        );
        line(
          [
            [126, 24.5],
            [126, 30],
          ],
          "#9d8b7d",
          2.2,
        );

        context.fillStyle = "#4f4a30";
        for (const [along, across, radius] of [
          [118, 14.5, 5.2],
          [90, 12, 1.5],
          [131.5, 9, 2.3],
        ]) {
          context.beginPath();
          context.arc(along, across, radius, 0, 7);
          context.fill();
        }
        for (const [points, color] of [
          [
            [
              [-243.8, -153.8],
              [-242.7, -152.8],
              [-243.6, -150.4],
              [-245.2, -150.4],
              [-265.4, -159.7],
              [-261.3, -166.4],
            ],
            "#879050",
          ],
          [
            [
              [-230.6, -150.3],
              [-224, -145.8],
              [-228.8, -137.6],
              [-235.7, -140.9],
            ],
            "#8e9152",
          ],
        ]) {
          const plot = points.map(toLocal);
          fill(plot, color);
          speckle(plot, LAWN, 160, 0.8, 0.3);
          line(plot, "#c0b6a4", 0.35, true);
        }
        line(
          [
            [148, 21.8],
            [200, 14.4],
          ],
          "#c3b8a6",
          0.12,
        );
        line(
          [
            [137, 4],
            [142, 4.6],
            [166, 6.6],
          ],
          "#776c63",
          0.12,
        );

        const spur = LOCK_ISLANDS.spur.map(toLocal);
        fill(spur, "#a58f7b");
        speckle(spur, ["#b7a48f", "#8f7c6b", "#938a5e"], 900, 0.6, 0.35);
        const rollerSpur = LOCK_ISLANDS.rollerSpur.map(toLocal);
        fill(rollerSpur, "#a48c6d");
        speckle(rollerSpur, ["#b59e7d", "#8c7a55", "#7f8148", "#947d62"], 1300, 0.9, 0.4);
        for (const [inset, color, breadth] of [
          [1, "#c4b59d", 1.3],
          [2.9, "#7d6c57", 0.7],
          [4.3, "#bca98d", 0.8],
        ]) {
          line(
            [
              [-247.8, -126.5],
              [-246.7, -120.9],
              [-243.4, -116.2],
              [-229.9, -108.2],
              [-219.1, -108.6],
            ].map(([x, z]) => toLocal([x + inset * 0.6, z - inset * 0.8])),
            color,
            breadth,
          );
        }

        const [discAlong, discAcross] = toLocal([-292.6, -151.6]);
        context.fillStyle = "#dad5c6";
        context.beginPath();
        context.ellipse(discAlong, discAcross, 6, 5.6, 0, 0, 7);
        context.fill();
        line(
          [
            [discAlong + 5.7, discAcross - 6],
            [discAlong + 5.7, discAcross + 5],
          ],
          "#8b8172",
          0.12,
        );
        for (const outline of [main, spur, rollerSpur]) line(outline, "#c2b9a6", 1.7, true);
      },
    );
  }

  /** Set the main island's outline back to the top of its grassy river bank, meeting the walls at either end. */
  function outlineWithBank() {
    const { edge } = world.LOCK_ISLAND_BANK;
    const [setBack, taper] = [2.3, 4];
    const inland = edge.slice(1).map(([x, z], i) => {
      const { length, angle } = {
        length: Math.hypot(x - edge[i][0], z - edge[i][1]),
        angle: Math.atan2(x - edge[i][0], z - edge[i][1]),
      };
      return { length, x: Math.cos(angle), z: -Math.sin(angle) };
    });
    const crest = edge.map(([x, z], i) => {
      if (i === 0 || i === edge.length - 1) {
        const [run, next] = i ? [inland[i - 1], edge[i - 1]] : [inland[0], edge[1]];
        const step = run.length / Math.max(1, Math.round(run.length / taper));
        return [
          x + ((next[0] - x) * step) / run.length + run.x * setBack,
          z + ((next[1] - z) * step) / run.length + run.z * setBack,
        ];
      }
      const [sumX, sumZ] = [inland[i - 1].x + inland[i].x, inland[i - 1].z + inland[i].z];
      const size = Math.hypot(sumX, sumZ);
      return [x + (sumX / size) * setBack, z + (sumZ / size) * setBack];
    });
    const [first, last] = [edge[0], edge[edge.length - 1]].map((corner) =>
      LOCK_ISLANDS.main.indexOf(corner),
    );
    return [...LOCK_ISLANDS.main.slice(0, first + 1), ...crest, ...LOCK_ISLANDS.main.slice(last)];
  }

  /** Lay the painted ground over the main island and both spurs. */
  function addGround() {
    const { from, to, near, far } = GROUND_MAP;
    const parts = Object.values({ ...LOCK_ISLANDS, main: outlineWithBank() }).map((outline) => {
      const geometry = new THREE.ShapeGeometry(
        new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))),
      )
        .rotateX(-Math.PI / 2)
        .translate(0, GROUND + 0.08, 0);
      const { position, uv } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const [along, across] = lockIslandFrame.toLocal([position.getX(i), position.getZ(i)]);
        uv.setXY(i, (along - from) / (to - from), 1 - (across - near) / (far - near));
      }
      return { geometry };
    });
    addMesh(
      "ground",
      mergeParts(parts),
      { map: createGroundTexture(), roughness: 0.97, envMapIntensity: 0.5 },
      false,
    );
  }

  /* ---------- Locks ---------- */

  /** Create a frame running upstream along the middle of the slot that an open gate's leaf folds back into. */
  function frameInSlot(gate, heel) {
    const { along, out } = world.openLeafWall(gate, heel);
    const start = [0, 1].map(
      (axis) => heel[axis] + along[axis] * (world.GATE_RECESS.from + 0.4) + out[axis] * 0.3,
    );
    return createFrame(start, along);
  }

  /**
   * Hang a pair of mitre gates with planked leaves, a railed walkway along the top, and powered rams at the heels.
   * @param {number[][]} points The heel, the meeting point and the other heel, on the map.
   * @param {{isOpen: boolean}} options isOpen folds the leaves back into the slots in the lock walls, pointing upstream.
   */
  function addMitreGates(points, { isOpen = false } = {}) {
    const [first, meeting, last] = points;
    const middle = [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2];
    const posts = WeirPool.lockControlPosts().filter(({ gate }) => gate === points);
    for (const [heel, side] of [
      [first, 1],
      [last, -1],
    ]) {
      const closed = frameBetween(heel, meeting);
      const leaf = isOpen ? { ...frameInSlot(points, heel), length: closed.length } : closed;
      const [bottom, damp, top] = [-3.6, -1.6, 0.05];
      const bands = [
        [bottom, damp, COLOR.wetGate, COLOR.wetGateBeam],
        [damp, top, COLOR.gate, COLOR.gateBeam],
      ];
      for (const [low, high, color] of bands)
        addBox(
          leaf,
          [leaf.length, high - low, 0.26],
          [leaf.length / 2, (high + low) / 2, 0],
          color,
        );
      for (const face of [-0.17, 0.17]) {
        for (const y of [-2.5, -1.55, -0.65, 0])
          addBox(
            leaf,
            [leaf.length, 0.22, 0.12],
            [leaf.length / 2, y, face],
            y < damp ? COLOR.wetGateBeam : COLOR.gateBeam,
          );
        for (const along of [0.15, leaf.length / 2, leaf.length - 0.15])
          for (const [low, high, , color] of bands)
            addBox(leaf, [0.24, high - low, 0.1], [along, (high + low) / 2, face], color);
      }
      addBox(leaf, [leaf.length + 0.5, 0.09, 0.85], [leaf.length / 2 - 0.1, 0.17, 0], COLOR.deck);
      for (const face of [-0.42, 0.42]) {
        addBox(
          leaf,
          [leaf.length + 0.5, 0.12, 0.05],
          [leaf.length / 2 - 0.1, 0.17, face],
          COLOR.white,
        );
        addRailing(
          leaf,
          [
            [0, 0.2, face],
            [leaf.length - 0.05, 0.2, face],
          ],
          COLOR.white,
          { spacing: 1.15, radius: 0.04 },
        );
      }
      const quay = frameBetween(middle, heel);
      const { reach: post } = posts.find((candidate) => candidate.side === side);
      const reach = post - LOCK_CONTROL.beyond;
      addBox(quay, [1.5, 0.5, 0.75], [reach + 1, 0.3, side * -0.9], COLOR.cabinet);
      addBox(quay, [0.45, 1.05, 0.4], [post, 0.55, side * LOCK_CONTROL.aside], COLOR.steel);
      addBox(
        quay,
        [0.5, 0.07, 0.5],
        [post, LOCK_CONTROL.top - 0.035, side * LOCK_CONTROL.aside],
        COLOR.dark,
      );
      addRailing(
        quay,
        [
          [reach + 0.35, 0.05, side * 0.55],
          [reach + 2.4, 0.05, side * 0.55],
        ],
        COLOR.white,
        { spacing: 1 },
      );
    }
  }

  /** Close the disused skiff lock's narrow openings with a single planked gate each. */
  function addSkiffGate([from, to]) {
    const leaf = frameBetween(from, to);
    addBox(leaf, [leaf.length, 3.5, 0.2], [leaf.length / 2, -1.75, 0], COLOR.gate);
    addBox(leaf, [3.4, 0.24, 0.28], [leaf.length / 2 - 0.6, 0.45, 0], COLOR.gateBeam);
    addBox(leaf, [0.35, 0.27, 0.3], [leaf.length / 2 - 2.2, 0.45, 0], COLOR.white);
  }

  /** Stand a black mooring bollard with a white cap. */
  function addBollard(frame, along, across) {
    addTurned(
      frame,
      new THREE.CylinderGeometry(0.13, 0.17, 0.55, 7),
      [along, 0.32, across],
      COLOR.dark,
    );
    addTurned(
      frame,
      new THREE.CylinderGeometry(0.19, 0.17, 0.12, 7),
      [along, 0.63, across],
      COLOR.white,
    );
  }

  /** Fix a ladder down a lock or river wall, just proud of its face. */
  function addLadder(frame, along, face, depth) {
    for (const side of [-0.2, 0.2])
      addBox(frame, [0.05, depth + 0.5, 0.06], [along + side, 0.25 - depth / 2, face], COLOR.steel);
    for (let y = 0; y > -depth; y -= 0.32)
      addBox(frame, [0.4, 0.04, 0.04], [along, y, face], COLOR.steel);
  }

  /** Hang all the gates and stand bollards along the lock sides. */
  function addLocks() {
    for (const gate of world.lockGates) {
      if (gate.length === 2) addSkiffGate(gate);
      else addMitreGates(gate, { isOpen: world.tidalGates.includes(gate) });
    }
    for (let along = 10; along < 190; along += 15) {
      if (Math.abs(along - 88) < 5) continue;
      addBollard(island, along, 0.95);
      addBollard(island, along + 7, -9.2);
    }
    const [launch] = world.locks;
    const north = frameBetween(launch[0], launch[1]);
    const south = frameBetween([-267.2, -144.1], [-287.7, -153.7]);
    for (const along of [7.6, 13, 19]) addBollard(north, along, -0.95);
    for (const along of [3, 9, 15]) addBollard(south, along, -0.95);
  }

  /** Shore up the walled ends of the river side with timber fenders and a walkway edge, and fit ladders for anyone in the water. */
  function addRiverWall() {
    const corners = WeirPool.lockIslandRiverFront();
    for (let i = 1; i < corners.length; i++) {
      if (
        world.isLockIslandBank(
          (corners[i - 1][0] + corners[i][0]) / 2,
          (corners[i - 1][1] + corners[i][1]) / 2,
        )
      )
        continue;
      const run = frameBetween(corners[i - 1], corners[i]);
      const count = Math.max(1, Math.round(run.length / 3));
      for (let post = 0; post < count; post++)
        addBox(
          run,
          [0.24, 4.2, 0.24],
          [(post + 0.5) * (run.length / count), -1.75, 0.13],
          COLOR.greyTimber,
        );
      for (const y of [-0.55, -1.5])
        addBox(run, [run.length, 0.18, 0.12], [run.length / 2, y, 0.1], COLOR.timber);
      if (run.length > 15) addLadder(run, run.length / 2, 0.3, 3.1);
    }
  }

  /** Stand one weathered mooring timber in the shallows, its white rounded head in a wider white collar, stayed back to the bank. */
  function addMooringTimber(frame, variation) {
    const { timberWidth } = world.LOCK_ISLAND_BANK;
    const [collarFrom, collarTo, top] = [1.55, 2.3, 2.95].map((height) => height + variation);
    const head = timberWidth * 0.74;
    addBox(
      frame,
      [timberWidth, collarFrom + 1.6, timberWidth],
      [0, (collarFrom - 1.6) / 2, 0],
      COLOR.wetTimber,
    );
    addBox(
      frame,
      [timberWidth + 0.05, collarTo - collarFrom, timberWidth + 0.05],
      [0, (collarFrom + collarTo) / 2, 0],
      COLOR.white,
    );
    addBox(frame, [head, top - collarTo, head], [0, (top + collarTo) / 2, 0], COLOR.wornWhite);
    addTurned(
      frame,
      new THREE.CylinderGeometry(head / 2, head / 2, head, 10, 1, false, 0, Math.PI)
        .rotateZ(Math.PI / 2)
        .rotateX(-Math.PI / 2)
        .rotateY(Math.PI / 2),
      [0, top, 0],
      COLOR.wornWhite,
    );
    addBox(
      frame,
      [0.13, collarTo + 1.4, 0.08],
      [-timberWidth / 2 - 0.06, (collarTo - 1.6) / 2, timberWidth / 2 - 0.02],
      COLOR.dark,
    );
    const [collar, anchor] = [
      [0.1, collarFrom + 0.06, -timberWidth / 2],
      [3.4, 1.98, -2.05],
    ];
    const stay = [0, 0.25, 0.5, 0.75, 1].map((t) =>
      collar.map(
        (value, axis) =>
          lerp(value, anchor[axis], t) - (axis === 1 ? Math.sin(t * Math.PI) * 0.16 : 0),
      ),
    );
    for (let i = 1; i < stay.length; i++) addRod(frame, stay[i - 1], stay[i], 0.028, COLOR.rust, 4);
  }

  /** Line the grassy river bank with mooring timbers, leaving a gap for the way down to the pontoon. */
  function addMooringTimbers() {
    const { edge, timbersOut } = world.LOCK_ISLAND_BANK;
    for (const { x, z, angle } of util.walkPolyline(edge, 5.6, 2.2)) {
      const spot = [x - Math.cos(angle) * timbersOut, z + Math.sin(angle) * timbersOut];
      if (util.closestOnPolyline(...spot, world.LOCK_ISLAND_PONTOON.access).distance > 1.1)
        addMooringTimber(
          createFrame(spot, [Math.sin(angle), Math.cos(angle)], 0),
          (random() - 0.5) * 0.16,
        );
    }
  }

  /** Hang a lifebuoy's red cabinet on the pontoon's railing. */
  function addLifebuoyCabinet(frame, along, across) {
    addBox(frame, [0.74, 0.78, 0.2], [along, 0.72, across], COLOR.red);
    addBox(frame, [0.6, 0.92, 0.17], [along, 0.72, across], COLOR.red);
    for (const face of [-0.12, 0.12])
      addBox(frame, [0.2, 0.2, 0.04], [along, 0.74, across + face], 0xd8322c);
  }

  /** Build the long floating pontoon below the bank: dark mesh decking, black railings, cleats, tall blue-black piles and its way down. */
  function addLayByPontoon() {
    const { centre, halfWidth, access } = world.LOCK_ISLAND_PONTOON;
    const deck = frameBetween(centre[0], centre[1], 0.6);
    const { length } = deck;
    const landward = -halfWidth + 0.09;
    addBox(deck, [length, 0.08, halfWidth * 2 - 0.3], [length / 2, -0.04, 0], COLOR.mesh);
    for (const side of [-1, 1])
      addBox(
        deck,
        [length, 0.2, 0.16],
        [length / 2, -0.09, side * (halfWidth - 0.08)],
        COLOR.greyTimber,
      );
    for (const end of [0.05, length - 0.05])
      addBox(deck, [0.1, 0.2, halfWidth * 2], [end, -0.09, 0], COLOR.greyTimber);
    for (let along = 1.25; along < length; along += 1.25)
      addBox(deck, [0.035, 0.012, halfWidth * 2 - 0.3], [along, 0.005, 0], COLOR.dark);
    for (let along = 0; along < length - 2; along += length / 9)
      addBox(
        deck,
        [length / 9 - 0.9, 0.7, halfWidth * 2 - 0.25],
        [along + length / 18, -0.5, 0],
        COLOR.float,
      );

    const landing = deck.length - 1.6;
    for (let from = 0.2; from < landing - 2; from += 8.3)
      addRailing(
        deck,
        [
          [from, 0, landward],
          [Math.min(from + 8.15, landing - 1), 0, landward],
        ],
        COLOR.dark,
        { heights: [0.52, 1.02], spacing: 2.05, radius: 0.026 },
      );
    for (const along of [6.4, 21.5, 36.5]) addLifebuoyCabinet(deck, along, landward + 0.02);
    addBox(deck, [0.55, 0.42, 0.03], [23.2, 0.8, landward + 0.04], COLOR.white);
    addBox(deck, [0.47, 0.1, 0.04], [23.2, 0.86, landward + 0.045], COLOR.red);
    for (let along = 2.5; along < length; along += 5.7) {
      addBox(deck, [0.07, 0.12, 0.07], [along, 0.05, halfWidth - 0.24], COLOR.dark);
      addBox(deck, [0.3, 0.05, 0.07], [along, 0.13, halfWidth - 0.24], COLOR.dark);
    }
    for (const along of [3.6, 17.9, 32.2, 46.5]) {
      const across = -halfWidth - 0.24;
      addRod(deck, [along, -2.6, across], [along, 2.85, across], 0.21, COLOR.pile, 14);
      addRod(deck, [along, 2.85, across], [along, 3.2, across], 0.225, COLOR.white, 14);
      addRod(deck, [along, 3.2, across], [along, 3.45, across], 0.24, COLOR.white, 14, 0.01);
      for (const side of [-1, 1])
        addRod(
          deck,
          [along + side * 0.62, -0.06, -halfWidth],
          [along + side * 0.24, -0.06, across - 0.26],
          0.05,
          COLOR.steel,
          4,
        );
      addRod(
        deck,
        [along - 0.26, -0.06, across - 0.26],
        [along + 0.26, -0.06, across - 0.26],
        0.05,
        COLOR.steel,
        4,
      );
    }

    const way = frameBetween(access[0], access[1], 0);
    const [head, foot] = [
      [-0.1, GROUND + 0.3],
      [way.length, 0.68],
    ];
    addBox(way, [0.7, 0.5, 1.4], [-0.35, GROUND, 0], COLOR.concrete);
    addBox(way, [0.4, 0.3, 1.4], [-0.85, GROUND, 0], COLOR.concrete);
    props.push({
      geometry: beamBetween(way.at(head[0], head[1], 0), way.at(foot[0], foot[1], 0), 1.15, 0.09),
      color: COLOR.mesh,
    });
    for (const side of [-0.57, 0.57]) {
      props.push({
        geometry: beamBetween(
          way.at(head[0], head[1] - 0.05, side),
          way.at(foot[0], foot[1] - 0.05, side),
          0.08,
          0.22,
        ),
        color: COLOR.steel,
      });
      addRailing(
        way,
        [
          [head[0], head[1], side],
          [foot[0], foot[1], side],
        ],
        COLOR.dark,
        { spacing: 1.7 },
      );
    }
  }

  /* ---------- Garden ---------- */

  /** Stand an old-fashioned lantern on a galvanised post. */
  function addLamp(along, across) {
    addRod(island, [along, 0, across], [along, 1.1, across], 0.085, COLOR.steel, 7);
    addRod(island, [along, 1.1, across], [along, 3.7, across], 0.05, COLOR.steel, 6);
    addTurned(
      island,
      new THREE.CylinderGeometry(0.21, 0.12, 0.42, 6),
      [along, 3.92, across],
      COLOR.lamp,
    );
    addTurned(island, new THREE.ConeGeometry(0.27, 0.24, 6), [along, 4.25, across], COLOR.dark);
  }

  /** Set down a slatted bench, facing north unless turned. */
  function addBench(frame, [along, across], color = COLOR.timber, facing = 1) {
    addBox(frame, [1.7, 0.06, 0.45], [along, 0.45, across], color);
    addBox(frame, [1.7, 0.36, 0.06], [along, 0.76, across + facing * 0.24], color);
    for (const side of [-0.75, 0.75])
      addBox(frame, [0.07, 0.62, 0.45], [along + side, 0.31, across], color);
  }

  /** Set down a picnic table with fixed benches. */
  function addPicnicTable(along, across) {
    addBox(island, [1.8, 0.07, 0.75], [along, 0.76, across], COLOR.timber);
    for (const side of [-0.72, 0.72])
      addBox(island, [1.8, 0.06, 0.28], [along, 0.46, across + side], COLOR.timber);
    for (const end of [-0.65, 0.65])
      for (const side of [-1, 1])
        addRod(
          island,
          [along + end, 0, across + side * 0.7],
          [along + end, 0.75, across + side * 0.2],
          0.05,
          COLOR.timber,
          4,
        );
  }

  /** Stand a lifebuoy on a post, facing the lock. */
  function addLifebuoy(frame, [along, across]) {
    addBox(frame, [0.1, 1.5, 0.1], [along, 0.75, across], COLOR.white);
    for (let i = 0; i < 4; i++) {
      for (const [from, color] of [
        [0, COLOR.red],
        [0.95, COLOR.white],
      ]) {
        const arc = new THREE.TorusGeometry(0.3, 0.075, 5, 4, from ? 0.62 : 0.95).rotateZ(
          i * (Math.PI / 2) + from,
        );
        addTurned(frame, arc, [along, 1.2, across - 0.12], color);
      }
    }
  }

  /** Fly the lime-green river flag beside the lawn. */
  function addFlagpole(along, across) {
    addRod(island, [along, 0, across], [along, 8, across], 0.07, COLOR.white, 7, 0.04);
    const flag = new THREE.PlaneGeometry(2.2, 1.3, 8, 1);
    const { position } = flag.attributes;
    for (let i = 0; i < position.count; i++) {
      const out = position.getX(i) + 1.1;
      position.setXYZ(i, out, position.getY(i) - out * 0.09, Math.sin(out * 3.4) * 0.12 * out);
    }
    flag.computeVertexNormals();
    const reverse = flag.clone();
    reverse.index.array.reverse();
    reverse.attributes.normal.array.forEach((value, i, normals) => (normals[i] = -value));
    for (const geometry of [flag, reverse])
      addTurned(island, geometry.rotateY(2.2), [along, 7.2, across], 0x9ccc2e);
  }

  /** Lay out the path railings, lamps, seats and flower beds along the lawn. */
  function addGarden() {
    addRailing(
      island,
      [
        [6, 0, 2.8],
        [84, 0, 2.8],
      ],
      COLOR.steel,
      { spacing: 2.6 },
    );
    addRailing(
      island,
      [
        [92, 0, 2.8],
        [137, 0, 2.8],
      ],
      COLOR.steel,
      { spacing: 2.6 },
    );
    addRailing(
      island,
      [
        [145, 0, 2.8],
        [188, 0, 2.8],
      ],
      COLOR.steel,
      { spacing: 2.6 },
    );
    for (let along = 10; along < 185; along += 21) addLamp(along, 2.4);
    for (const along of [24, 52, 78, 104]) addBench(island, [along, 6.2]);
    addPicnicTable(7, 8.6);
    addBench(island, [126, 12], COLOR.green);
    addLifebuoy(island, [40, 2.7]);
    addLifebuoy(island, [146, 2.7]);
    addFlagpole(133.6, 13);

    addBox(island, [0.35, 0.42, 9], [136.4, 0.25, 15.5], COLOR.timber);
    const blooms = [
      [0xd7263d, 0xf2c14e],
      [0xe05a9c, 0xffffff],
      [0x9a63c9, 0xf4e04d],
    ];
    for (let i = 0; i < 22; i++) {
      const [turn, radius] = [i * 2.4, 5 * Math.sqrt((i + 0.5) / 22)];
      addLeaves(
        island,
        [118 + Math.cos(turn) * radius, 0.12, 14.5 + Math.sin(turn) * radius],
        0.5 + random() * 0.25,
        0x6d8c3d,
        i % 2 ? blooms[i % 3] : [],
      );
    }
    for (let i = 0; i < 6; i++)
      addLeaves(
        island,
        [90 + Math.cos(i * 1.05) * 0.9, 0.1, 12 + Math.sin(i * 1.05) * 0.9],
        0.42,
        0x7a9440,
        blooms[i % 3],
      );
    for (let i = 0; i < 8; i++)
      addLeaves(
        island,
        [135.4, 0.2, 11.8 + i * 1.05],
        0.45,
        0x7a9145,
        i % 2 ? blooms[2] : blooms[0],
      );
  }

  /** Build the small brick store with its pyramid roof on the launch lock spur, and a handrail round the pale landing at its end. */
  function addSpurHut() {
    const building = MAP_DATA.buildings.find(({ landmark }) => landmark === "lockHut");
    const [a, , c] = toPoints(building.points);
    const hut = createFrame([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], [0.9, 0.436]);
    addBox(hut, [2.9, 2.3, 2.4], [0, 1.15, 0], COLOR.brick);
    addBox(hut, [3.3, 0.12, 2.8], [0, 2.33, 0], COLOR.white);
    addTurned(
      hut,
      new THREE.ConeGeometry(2.05, 1.1, 4).rotateY(Math.PI / 4).scale(1.1, 1, 0.95),
      [0, 2.9, 0],
      COLOR.tile,
    );
    addBox(hut, [0.85, 1.95, 0.08], [0.6, 1, -1.22], COLOR.cabinet);
    addBox(hut, [0.8, 0.7, 0.08], [-0.4, 1.4, 1.22], COLOR.dark);
    const edge = createFrame([0, 0], [1, 0]);
    const walk = world.LOCK_ISLANDS.spur.slice(1, 9).map(([x, z]) => {
      const [dx, dz] = [-286 - x, -149.5 - z];
      const length = Math.hypot(dx, dz);
      return [x + (dx / length) * 0.75, 0, z + (dz / length) * 0.75];
    });
    addRailing(edge, walk, COLOR.white, { spacing: 1.9 });
    addLifebuoy(hut, [-4.6, 2.2]);
  }

  /* ---------- Rollers ---------- */

  /** Shape a bar of rectangular section between two world positions, keeping its top level across. */
  function beamBetween(from, to, breadth, height) {
    const [start, end] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const forward = end.clone().sub(start);
    const geometry = new THREE.BoxGeometry(breadth, height, forward.length());
    const turn = new THREE.Matrix4().lookAt(end, start, new THREE.Vector3(0, 1, 0));
    return geometry.applyMatrix4(turn).translate(...start.lerp(end, 0.5).toArray());
  }

  /** Build the concrete slope over the neck between the islands, with its roller tracks, steps, handrails and side walls. */
  function addRollers() {
    const { origin, direction, width, profile, wallWidth } = ROLLERS;
    const slope = createFrame(origin, direction, 0);
    const tracks = [3.3, 5.8, 8.3];
    const { across: walkway } = WeirPool.LOCK_PORTAGE;
    for (let i = 1; i < profile.length; i++) {
      const [[a0, y0], [a1, y1]] = [profile[i - 1], profile[i]];
      const corners = [
        [a0, y0, width],
        [a1, y1, width],
        [a1, y1, -wallWidth],
        [a0, y0, -wallWidth],
      ];
      addPanel(
        surfaces.concrete,
        corners.map((corner) => slope.at(...corner)),
        corners.map(([along, , across]) => [along / 4, across / 4]),
        0xffffff,
      );
      for (const track of tracks) {
        for (const side of [-0.88, 0.88])
          props.push({
            geometry: beamBetween(
              slope.at(a0, y0 + 0.09, track + side),
              slope.at(a1, y1 + 0.09, track + side),
              0.17,
              0.2,
            ),
            color: COLOR.greyTimber,
          });
      }
      props.push({
        geometry: beamBetween(
          slope.at(a0, y0 + 0.05, walkway + 1),
          slope.at(a1, y1 + 0.05, walkway + 1),
          0.14,
          0.16,
        ),
        color: COLOR.concrete,
      });
    }
    for (let along = -8.6; along < 16; along += 0.82) {
      const y = rollerHeight(along) + 0.15;
      for (const track of tracks)
        addRod(slope, [along, y, track - 0.8], [along, y, track + 0.8], 0.085, COLOR.roller, 7);
    }
    for (let along = -4.9; along < 5.8; along += 0.75)
      addBox(
        slope,
        [0.14, 0.09, 1.8],
        [along, rollerHeight(along) + 0.04, walkway],
        COLOR.concrete,
      );

    const stations = [-9.5, -5.2, -0.4, 5.9, 7.9, 11.4, 14.5, 17];
    const floor = -1.4;
    for (const [inner, outward] of [
      [0, -1],
      [width, 1],
    ]) {
      const isNorth = outward < 0;
      const topAt = (along) =>
        along > (isNorth ? -10 : -0.5) && along < 11.6
          ? Math.max(GROUND + 0.2, rollerHeight(along) + 0.3)
          : rollerHeight(along) + 0.3;
      for (let i = 1; i < stations.length; i++) {
        const [a0, a1] = [stations[i - 1], stations[i]];
        if (isNorth && a1 <= -0.4) continue;
        const [t0, t1] = [topAt(a0), topAt(a1)];
        const outer = inner + outward * wallWidth;
        const faces = [
          [
            [a0, floor, inner],
            [a1, floor, inner],
            [a1, t1, inner],
            [a0, t0, inner],
          ],
          [
            [a1, floor, outer],
            [a0, floor, outer],
            [a0, t0, outer],
            [a1, t1, outer],
          ],
          [
            [a0, t0, inner],
            [a1, t1, inner],
            [a1, t1, outer],
            [a0, t0, outer],
          ],
        ];
        for (const [index, face] of faces.entries()) {
          const wound = isNorth ? face : face.slice().reverse();
          addPanel(
            surfaces.concrete,
            wound.map((corner) => slope.at(...corner)),
            wound.map(([along, y, across]) => [along / 4, (index === 2 ? across : y) / 4]),
            index === 2 ? 0xf4eee0 : 0xc9c2b2,
          );
        }
      }
    }
    const rail = (across) =>
      [-4.6, -0.4, 5.9, 7.9, 12.2].map((along) => [along, rollerHeight(along) + 0.05, across]);
    addRailing(slope, rail(walkway + 1), COLOR.white, { spacing: 2 });
    addCarriedKayak(slope);
    addKayak(
      slope,
      [2.2, rollerHeight(2.2) + 0.45, tracks[1]],
      4.6,
      0xb4703a,
      Math.atan2(2.95, 11.1),
      0.42,
    );
    addKayak(slope, [9.5, rollerHeight(9.5) + 0.35, tracks[2]], 3.8, 0x2f6fb0, -0.2);
  }

  /** Model a slender hull lying along a frame, pointed at both ends. */
  function addKayak(frame, at, length, color, pitch = 0, beam = 0.3) {
    for (const [scale, y, shade] of [
      [1, 0, color],
      [0.55, 0.12, COLOR.dark],
    ]) {
      const hull = new THREE.SphereGeometry(0.5, 12, 6).scale(
        length * scale,
        beam * (scale < 1 ? 0.7 : 1.1),
        beam * 2 * (scale < 1 ? 0.62 : 1),
      );
      addTurned(frame, hull.translate(0, y, 0).rotateZ(pitch), at, shade);
    }
  }

  /** Carry a kayak on the shoulders of the two paddlers on the steps. */
  function addCarriedKayak(slope) {
    const { along: carried, across } = WeirPool.LOCK_PORTAGE;
    const [low, high] = carried.map(rollerHeight);
    addKayak(
      slope,
      [-0.1, (low + high) / 2 + 1.56, across - 0.36],
      4.4,
      0xf2b21b,
      Math.atan2(high - low, carried[1] - carried[0]),
    );
  }

  /* ---------- Materials ---------- */

  /** Paint orange-red stock bricks in stretcher bond, covering 1.8 metres square. */
  const createBrickTexture = () =>
    canvasTexture(
      512,
      512,
      (context, w, h) => {
        context.fillStyle = "#9b8371";
        context.fillRect(0, 0, w, h);
        const [rows, columns] = [24, 8];
        for (let row = 0; row < rows; row++) {
          for (let column = -1; column < columns; column++) {
            const [tone, warmth] = [0.72 + random() * 0.36, random() * 22];
            context.fillStyle = `rgb(${172 * tone},${(78 + warmth) * tone},${(50 + warmth * 0.7) * tone})`;
            context.fillRect(
              (column + (row % 2) / 2) * (w / columns) + 1.5,
              row * (h / rows) + 1.5,
              w / columns - 3,
              h / rows - 3,
            );
          }
        }
      },
      { repeat: true },
    );

  /** Paint weathered red-brown clay tiles, covering 1.6 metres square. */
  const createTileTexture = () =>
    canvasTexture(
      512,
      512,
      (context, w, h) => {
        const size = [w / 10, h / 16];
        for (let row = 0; row < 16; row++) {
          for (let column = -1; column < 10; column++) {
            const [tone, warmth] = [0.7 + random() * 0.42, random() * 22];
            const x = (column + (row % 2) / 2) * size[0];
            context.fillStyle = `rgb(${142 * tone},${(80 + warmth) * tone},${(58 + warmth) * tone})`;
            context.fillRect(x, row * size[1], size[0], size[1]);
            context.fillStyle = "rgba(20,10,8,0.45)";
            context.fillRect(x, row * size[1], 1.5, size[1]);
          }
          context.fillStyle = "rgba(20,10,8,0.5)";
          context.fillRect(0, (row + 1) * size[1] - 4, w, 4);
        }
      },
      { repeat: true },
    );

  /** Paint worn concrete, covering four metres square. */
  const createConcreteTexture = () =>
    canvasTexture(
      512,
      512,
      (context, w, h) => {
        context.fillStyle = "#a89d8a";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 2600; i++) {
          context.fillStyle = pickTone();
          context.fillRect(random() * w, random() * h, 2 + random() * 16, 2 + random() * 7);
        }
        context.fillStyle = "rgba(60,52,40,0.35)";
        for (const seam of [0, w / 2]) context.fillRect(seam, 0, 2, h);
      },
      { repeat: true },
    );

  /** Pick a faint stain for concrete. */
  const pickTone = () =>
    `rgba(${["70,66,44", "205,196,176", "120,104,80", "88,92,58"][Math.floor(random() * 4)]},${0.05 + random() * 0.16})`;

  /** Paint dense small leaves in greys, to be tinted by each plant. */
  const createLeafTexture = () =>
    canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#55584b";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 1500; i++) {
          const tone = 95 + (i / 1500) * 105 + random() * 55;
          context.fillStyle = `rgb(${tone},${tone},${tone * 0.88})`;
          context.beginPath();
          context.ellipse(
            random() * w,
            random() * h,
            5 + random() * 4,
            2.5 + random() * 2,
            random() * 3.1,
            0,
            7,
          );
          context.fill();
        }
      },
      { repeat: true },
    );

  /** Turn a surface's lists into a geometry. */
  function toGeometry({ positions, normals, uvs, colors }) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, array, size] of [
      ["position", positions, 3],
      ["normal", normals, 3],
      ["uv", uvs, 2],
      ["color", colors, 3],
    ])
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, size));
    return geometry;
  }

  /** Add one shadowed mesh with its own material. */
  function addMesh(name, geometry, settings, isCasting = true) {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, ...settings }),
    );
    mesh.name = `lock-islands-${name}`;
    mesh.castShadow = isCasting;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  addGround();
  addLocks();
  const chamberWalls = WeirPool.addLockChambers({
    surfaces,
    addPanel,
    frameBetween,
    addBox,
    addRod,
    addLadder,
    COLOR,
  });
  WeirPool.addLockEntrance({
    surfaces,
    addPanel,
    createFrame,
    frameBetween,
    island,
    addBox,
    addRod,
    addTurned,
    addRailing,
    addLeaves,
    COLOR,
  });
  addRiverWall();
  addMooringTimbers();
  addLayByPontoon();
  addGarden();
  addSpurHut();
  addRollers();
  const openings = WeirPool.addLockKeepersBuilding({
    surfaces,
    addPanel,
    createFrame,
    addBox,
    addRod,
    addTurned,
    addLeaves,
    addBench,
    addLifebuoy,
    random,
  });
  addMesh("brick", toGeometry(surfaces.brick), { map: createBrickTexture(), roughness: 0.93 });
  addMesh("tiles", toGeometry(surfaces.tiles), {
    map: createTileTexture(),
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  addMesh("openings", toGeometry(surfaces.openings), { map: openings, roughness: 0.4 });
  addMesh("concrete", toGeometry(surfaces.concrete), {
    map: createConcreteTexture(),
    roughness: 0.95,
  });
  addMesh("chambers", toGeometry(surfaces.chambers), {
    map: chamberWalls,
    roughness: 0.95,
    envMapIntensity: 0.5,
  });
  addMesh("furniture", mergeParts(props), { roughness: 0.75 });
  addMesh("leaves", mergeParts(leaves), { map: createLeafTexture(), roughness: 1 });
  return group;
};
