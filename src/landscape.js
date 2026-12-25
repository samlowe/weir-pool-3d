/* Ground, river banks, trees and reeds. */
WeirPool.createLandscape = () => {
  const { world, util } = WeirPool;
  const { LEVELS, BANK_PROFILES, bounds, width, depth, DOWNSTREAM_SEAM } = world;
  const {
    toPoints,
    pointInPolygon,
    seededRandom,
    canvasTexture,
    mergeParts,
    rodBetween,
    lerp,
    clamp,
  } = util;
  const group = new THREE.Group();
  const random = seededRandom(5);
  /** Chance for the reach below the seam, kept apart so that adding to it never reshuffles the planting above. */
  const downstreamRandom = seededRandom(83);
  const woods = MAP_DATA.woods.map(toPoints);
  const downstreamWoods = MAP_DATA.downstream.woods.map(toPoints);
  const upstreamWaters = [world.tidalWater, world.upperWater, ...world.locks];
  const waters = [...upstreamWaters, world.downstreamWater, world.beyondWater];
  const [, , skiffLock] = world.locks;
  const isWater = (x, z) => waters.some((polygon) => pointInPolygon(x, z, polygon));
  const [weirEndX, weirEndZ] = world.weir[world.weir.length - 1];
  const townStart = world.tidalWater.findIndex(
    ([x, z]) => Math.hypot(x - weirEndX, z - weirEndZ) < 0.5,
  );
  const townEnd = world.tidalWater.findIndex(([x], i) => i > townStart && x < -460);

  /** Tell whether a stretch of bank passes the lifeboat slipway or the boat rollers, where it must be cut finely to end neatly. */
  const isNearSlipway = (ax, az, bx, bz) =>
    [0, 0.25, 0.5, 0.75, 1].some((t) =>
      [world.isOnSlipway, world.isOnRollers].some((isOn, i) =>
        isOn(lerp(ax, bx, t), lerp(az, bz, t), i ? 1.5 : 6),
      ),
    );

  const ANGLERS_CAR_PARK = [
    [-195, 90],
    [-179, 90],
    [-179, 112],
    [-195, 112],
  ];
  const stationYard = extendLine([world.SLIPWAY.top, world.SLIPWAY.bottom], 13).slice(0, 2);

  /** Let two steps of earth bank that meet share an outward direction, or taper to nothing where the bank meets a wall or gap. */
  function joinSteps(step, next) {
    const [sumX, sumZ] = [step.outX + next.outX, step.outZ + next.outZ];
    const size = Math.hypot(sumX, sumZ);
    const isJoined = step.kind === "earth" && next.kind === "earth" && size > 0.2;
    step.end = next.start = isJoined ? [sumX / size, sumZ / size] : [0, 0];
  }

  /**
   * Divide a stretch of water's edge into short steps, deciding where it is walled, earth or open.
   * @param {number[][]} polygon The water's outline.
   * @param {(i: number, x: number, z: number) => boolean} isWalledAt Whether an edge is walled, from its number and a point on it.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} [limits] Where the outline is only cut off, not a bank.
   * @returns {Array<{x0: number, z0: number, x1: number, z1: number, start: number[], end: number[], kind: string, along: number, length: number,
   *   isBeach: boolean, isBuiltApart: boolean}>} Steps with outward directions at each end; those of an earth step are zero where the bank must taper into
   *   a wall or gap. Those along the footbridge beach and the quay below the barge lock still count as earth, so that chance falls on the
   *   banks either side as before. isBuiltApart marks the walls about the lock's entrance, which lock-entrance.js draws.
   */
  function traceBank(polygon, isWalledAt, limits = bounds) {
    const winding = Math.sign(
      polygon.reduce(
        (sum, [x, z], i) =>
          sum + x * polygon[(i + 1) % polygon.length][1] - polygon[(i + 1) % polygon.length][0] * z,
        0,
      ),
    );
    const steps = [];
    let along = 0;
    polygon.forEach(([ax, az], i) => {
      const [bx, bz] = polygon[(i + 1) % polygon.length];
      const length = Math.hypot(bx - ax, bz - az);
      if (length < 1e-3) return;
      const [outX, outZ] = [((bz - az) / length) * winding, (-(bx - ax) / length) * winding];
      const count = Math.max(1, Math.round(length / (isNearSlipway(ax, az, bx, bz) ? 0.3 : 4)));
      for (let s = 0; s < count; s++) {
        const [x0, z0, x1, z1] = [
          lerp(ax, bx, s / count),
          lerp(az, bz, s / count),
          lerp(ax, bx, (s + 1) / count),
          lerp(az, bz, (s + 1) / count),
        ];
        const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const onEdge =
          mx < limits.minX + 1 ||
          mx > limits.maxX - 1 ||
          mz < limits.minZ + 1 ||
          mz > limits.maxZ - 1;
        const isFerryKerb = util.closestOnPolyline(mx, mz, world.FERRY_SLIP.shore).distance < 0.05;
        const isIslandEdge = world.isLockIslandEdge(mx, mz);
        const kind =
          onEdge ||
          isFerryKerb ||
          world.isMallardWall(mx, mz) ||
          world.isOnSlipway(mx, mz, 0.4) ||
          (world.isOnRollers(mx, mz, 0.15) && !isIslandEdge) ||
          isWater(mx + outX * 1.2, mz + outZ * 1.2)
            ? "open"
            : isWalledAt(i, mx, mz) || isIslandEdge || world.isTestReachWall(mx, mz)
              ? "wall"
              : "earth";
        const isBeach = WeirPool.footbridgeBeach.isEdge(mx, mz);
        steps.push({
          x0,
          z0,
          x1,
          z1,
          outX,
          outZ,
          kind,
          along,
          length: length / count,
          isBeach,
          isBuiltApart: world.isLockEntranceWall(mx, mz),
        });
        along += length / count;
      }
    });
    steps.forEach((step, i) => joinSteps(step, steps[(i + 1) % steps.length]));
    return steps;
  }

  /** Join the banks of two reaches where one's steps end at the other's. */
  function joinReaches(...reaches) {
    const isMeeting = (step, next) =>
      Math.hypot(step.x1 - next.x0, step.z1 - next.z0) < 0.01 && next.kind !== "open";
    for (const [steps, others] of [reaches, reaches.slice().reverse()])
      for (const step of steps) {
        const next = step.kind !== "open" && others.find((other) => isMeeting(step, other));
        if (next) joinSteps(step, next);
      }
  }

  const upstreamBanks = [
    {
      profile: BANK_PROFILES.tidal,
      level: LEVELS.tidal,
      steps: traceBank(world.tidalWater, (i) => i >= townStart && i < townEnd),
    },
    {
      profile: BANK_PROFILES.upper,
      level: LEVELS.upper,
      steps: traceBank(world.upperWater, () => false),
    },
    { profile: null, level: LEVELS.lock, steps: traceBank(skiffLock, () => true) },
  ];
  const beyondLimits = {
    minX: -Infinity,
    maxX: Infinity,
    minZ: Math.min(...world.beyondWater.map(([, z]) => z)),
    maxZ: Infinity,
  };
  const [downstreamBank, beyondBank] = [
    traceBank(world.downstreamWater, (i, x, z) => world.isGardenWall(x, z)),
    traceBank(world.beyondWater, () => false, beyondLimits),
  ].map((steps) => ({ profile: BANK_PROFILES.tidal, level: LEVELS.tidal, steps }));
  joinReaches(upstreamBanks[0].steps, downstreamBank.steps);
  joinReaches(downstreamBank.steps, beyondBank.steps);
  const banks = [...upstreamBanks, downstreamBank, beyondBank];

  /** Trace points onto a map canvas drawn at a scale in pixels per metre. */
  function traceOnMap(context, points, scale) {
    context.beginPath();
    for (const [x, z] of points)
      context.lineTo((x - bounds.minX) * scale, (z - bounds.minZ) * scale);
  }

  /** Mottle a [left, top, width, height] stretch of the grass, in pixels, with patches of other greens. */
  function paintBlotches(context, [left, top, w, h], count, chance) {
    const greens = ["#7b9049", "#5e7738", "#8b9654", "#657c3d", "#97995c"];
    context.save();
    context.translate(left, top);
    context.globalAlpha = 0.22;
    for (let i = 0; i < count; i++) {
      context.fillStyle = greens[i % greens.length];
      context.beginPath();
      context.ellipse(
        chance() * w,
        chance() * h,
        5 + chance() * 46,
        4 + chance() * 22,
        chance() * 3,
        0,
        7,
      );
      context.fill();
    }
    context.restore();
  }

  /** Paint grass, paths and roads, then erase the river and its sloping banks. */
  function createGroundTexture() {
    const scale = 2;
    return canvasTexture(width * scale, depth * scale, (context, w, h) => {
      const fillAll = (polygons) => {
        for (const polygon of polygons) {
          traceOnMap(context, polygon, scale);
          context.fill();
        }
      };
      context.fillStyle = "#6d8442";
      context.fillRect(0, 0, w, h);
      const seam = (DOWNSTREAM_SEAM - bounds.minZ) * scale;
      const blotches = Math.round((2600 * seam) / (h - seam));
      paintBlotches(context, [0, 0, w, seam], blotches, downstreamRandom);
      paintBlotches(context, [0, seam, w, h - seam], 2600, random);
      context.fillStyle = context.strokeStyle = "#56603a";
      fillAll([...woods, ...downstreamWoods]);
      context.lineCap = context.lineJoin = "round";
      const stroke = (points, color, metres) => {
        context.strokeStyle = color;
        context.lineWidth = metres * scale;
        traceOnMap(context, points, scale);
        context.stroke();
      };
      stroke(
        world.tidalWater.slice(townStart, townEnd).filter(([x]) => x > -124),
        "#b9ac90",
        9,
      );
      for (const path of [...MAP_DATA.paths, ...MAP_DATA.downstream.paths])
        stroke(toPoints(path.points), path.road ? "#74736f" : "#b9ac90", path.road ? 5.5 : 2.4);
      stroke(stationYard, "#a9a69c", 11);
      context.fillStyle = "#74736f";
      fillAll([ANGLERS_CAR_PARK]);

      context.globalCompositeOperation = "destination-out";
      fillAll([
        ...waters,
        world.ferryForeshore,
        WeirPool.footbridgeBeach.outline,
        world.rollerOutline(0, 12),
      ]);
      stroke(world.weir, "#000", 2);
      context.lineCap = "butt";
      stroke([world.SLIPWAY.top, world.SLIPWAY.bottom], "#000", world.SLIPWAY.width);
      for (const { profile, steps } of banks) {
        if (!profile) continue;
        const [reach] = profile[0];
        for (const { x0, z0, x1, z1, start, end, kind, isBeach, isBuiltApart } of steps) {
          if (kind === "earth" && !isBeach && !isBuiltApart)
            fillAll([
              [
                [x0, z0],
                [x1, z1],
                [x1 + end[0] * reach, z1 + end[1] * reach],
                [x0 + start[0] * reach, z0 + start[1] * reach],
              ],
            ]);
        }
      }
    });
  }

  /** Outline the plain land past the downstream edge, from there to a distance, going round the river and its banks. */
  function landBeyond(far) {
    const [reach] = BANK_PROFILES.tidal[0];
    const isCutAcross = ({ z0, z1 }) => z0 === bounds.minZ && z1 === bounds.minZ;
    /** Find the top of the bank at one end of a step, following it along to the edge if that is where the step ends. */
    const topOfBank = ({ x0, z0, x1, z1 }, [x, z], [outX, outZ]) => {
      const [topX, topZ] = [x + outX * reach, z + outZ * reach];
      if (z !== bounds.minZ) return [topX, topZ];
      return [topX + ((x1 - x0) / (z1 - z0)) * (z - topZ), z];
    };
    const rim = beyondBank.steps
      .filter((step) => !isCutAcross(step))
      .flatMap((step) => [
        topOfBank(step, [step.x0, step.z0], step.start),
        topOfBank(step, [step.x1, step.z1], step.end),
      ])
      .filter(([x, z], i, all) => !i || Math.hypot(x - all[i - 1][0], z - all[i - 1][1]) > 0.05);
    const [west, east, north] = [bounds.minX - far, bounds.maxX + far, bounds.minZ - far];
    return [[west, bounds.minZ], ...rim, [east, bounds.minZ], [east, north], [west, north]];
  }

  /** Lay the ground, cut away over water, with plain land continuing beyond the map. */
  function addGround() {
    const centreX = (bounds.minX + bounds.maxX) / 2;
    const centreZ = (bounds.minZ + bounds.maxZ) / 2;
    const texture = createGroundTexture();
    texture.premultiplyAlpha = false;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth)
        .rotateX(-Math.PI / 2)
        .translate(centreX, LEVELS.ground, centreZ),
      new THREE.MeshStandardMaterial({
        map: texture,
        alphaTest: 0.5,
        roughness: 1,
        envMapIntensity: 0.4,
      }),
    );
    ground.receiveShadow = true;
    group.add(ground);

    const far = 1400;
    const [sideLength, sideCentre] = [far - bounds.minZ, (far + bounds.minZ) / 2];
    const surround = [
      [far, sideLength, bounds.minX - far / 2, sideCentre],
      [far, sideLength, bounds.maxX + far / 2, sideCentre],
      [width, far, centreX, bounds.maxZ + far / 2],
    ].map(([w, d, x, z]) => ({
      geometry: new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, LEVELS.ground, z),
    }));
    const shape = new THREE.Shape(landBeyond(far).map(([x, z]) => new THREE.Vector2(x, -z)));
    surround.push({
      geometry: new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, LEVELS.ground, 0),
    });
    group.add(
      new THREE.Mesh(
        mergeParts(surround),
        new THREE.MeshStandardMaterial({ color: 0x6d8442, roughness: 1 }),
      ),
    );
  }

  /** Paint a tiling brick and stone river wall, dark and weedy towards the bottom. */
  function createWallTexture() {
    return canvasTexture(
      512,
      256,
      (context) => {
        for (let row = 0; row < 16; row++) {
          for (let column = -1; column < 16; column++) {
            const damp = clamp((row - 8) / 5, 0, 1);
            const shade = lerp(150, 74, damp) + random() * 30;
            context.fillStyle = `rgb(${shade},${shade * lerp(0.9, 1.0, damp)},${shade * lerp(0.76, 0.7, damp)})`;
            context.fillRect(column * 32 + (row % 2) * 16 + 1, row * 16 + 1, 30, 14);
          }
        }
      },
      { repeat: true },
    );
  }

  /** Build walls along the town side and sloping earth banks along the islands and Ham side. */
  function addBanks() {
    const walls = { positions: [], uvs: [], indices: [] };
    const earth = { positions: [], uvs: [], indices: [] };
    const coping = [];
    /** Append one strip of quads between matching rows of points. */
    const addStrip = (target, rows, us, vs) => {
      const base = target.positions.length / 3;
      rows.forEach(([from, to], row) => {
        target.positions.push(...from, ...to);
        target.uvs.push(us[0], vs[row], us[1], vs[row]);
        if (row)
          target.indices.push(
            base + row * 2 - 2,
            base + row * 2 - 1,
            base + row * 2,
            base + row * 2 - 1,
            base + row * 2 + 1,
            base + row * 2,
          );
      });
    };
    for (const { profile, level, steps } of banks) {
      for (const {
        x0,
        z0,
        x1,
        z1,
        start,
        end,
        kind,
        along,
        length,
        isBeach,
        isBuiltApart,
      } of steps) {
        if (isBeach || isBuiltApart) continue;
        const us = [along / 6, (along + length) / 6];
        if (kind === "wall") {
          addStrip(
            walls,
            [LEVELS.ground, level - 1.1].map((y) => [
              [x0, y, z0],
              [x1, y, z1],
            ]),
            us,
            [1, 0],
          );
          coping.push({ geometry: rodBetweenFlat(x0, z0, x1, z1), color: 0xb5afa0 });
        } else if (kind === "earth") {
          const rows = profile.map(([out, y]) => [
            [x0 + start[0] * out, y, z0 + start[1] * out],
            [x1 + end[0] * out, y, z1 + end[1] * out],
          ]);
          addStrip(
            earth,
            rows,
            us,
            profile.map((_, row) => 1 - row / (profile.length - 1)),
          );
        }
      }
    }
    const wallTexture = createWallTexture();
    const mud = canvasTexture(
      256,
      256,
      (context, w, h) => {
        const gradient = context.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, "#6d8442");
        gradient.addColorStop(0.3, "#66753c");
        gradient.addColorStop(0.55, "#7d7350");
        gradient.addColorStop(0.75, "#675b41");
        gradient.addColorStop(1, "#443d2e");
        context.fillStyle = gradient;
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 1500; i++) {
          context.fillStyle = `rgba(${random() < 0.5 ? "30,28,18" : "190,175,130"},${random() * 0.25})`;
          context.fillRect(random() * w, random() * h, 2 + random() * 7, 2 + random() * 4);
        }
      },
      { repeat: true },
    );
    for (const [raw, map] of [
      [walls, wallTexture],
      [earth, mud],
    ]) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(raw.positions, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(raw.uvs, 2));
      geometry.setIndex(raw.indices);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({
          map,
          roughness: 0.95,
          side: THREE.DoubleSide,
          envMapIntensity: 0.5,
        }),
      );
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    group.add(
      new THREE.Mesh(
        mergeParts(coping),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
      ),
    );
  }

  /** Build one coping stone between two points on the wall top. */
  function rodBetweenFlat(x0, z0, x1, z1) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    return util.boxAt(
      0.55,
      0.2,
      length + 0.1,
      (x0 + x1) / 2,
      LEVELS.ground + 0.08,
      (z0 + z1) / 2,
      Math.atan2(x1 - x0, z1 - z0),
    );
  }

  /** Draw one tile of the foliage atlas: a spray of small leaves, hanging willow strands, or reeds. */
  const FOLIAGE_PAINTERS = [
    /** Paint a broad-leaved spray. */
    (context, size) => {
      for (let i = 0; i < 620; i++) {
        const angle = random() * Math.PI * 2;
        const radius = Math.pow(random(), 0.6) * size * (0.36 + 0.1 * Math.sin(angle * 5));
        paintLeaf(
          context,
          size / 2 + Math.cos(angle) * radius,
          size / 2 + Math.sin(angle) * radius,
          5 + random() * 8,
          3 + random() * 3.5,
          random() * 6.28,
        );
      }
    },
    /** Paint hanging willow strands. */
    (context, size) => {
      for (let strand = 0; strand < 26; strand++) {
        const x = size * (0.08 + 0.84 * random());
        const length = size * (0.55 + random() * 0.42);
        const sway = (random() - 0.5) * 40;
        for (let y = 8; y < length; y += 6)
          paintLeaf(
            context,
            x + sway * (y / size) ** 2 + (random() - 0.5) * 12,
            y,
            9 + random() * 5,
            2.4,
            1.57 + (random() - 0.5) * 0.9,
          );
      }
    },
    /** Paint reed blades with a few seed heads. */
    (context, size) => {
      for (let blade = 0; blade < 60; blade++) {
        const x = size * (0.1 + 0.8 * random());
        const height = size * (0.45 + random() * 0.5);
        const shade = 0.6 + random() * 0.4;
        context.strokeStyle = `rgb(${245 * shade},${240 * shade},${190 * shade})`;
        context.lineWidth = 5 + random() * 4;
        context.beginPath();
        context.moveTo(x, size);
        context.quadraticCurveTo(x, size - height * 0.6, x + (random() - 0.5) * 90, size - height);
        context.stroke();
      }
    },
    /** Paint a loose, twiggy spray for shrubs and birches. */
    (context, size) => {
      for (let twig = 0; twig < 34; twig++) {
        const angle = random() * Math.PI * 2;
        const reach = size * (0.25 + random() * 0.22);
        for (let step = 0.1; step < 1; step += 0.06)
          paintLeaf(
            context,
            size / 2 + Math.cos(angle) * reach * step + (random() - 0.5) * 22,
            size / 2 + Math.sin(angle) * reach * step + (random() - 0.5) * 22,
            6 + random() * 6,
            3.6,
            angle + random() - 0.5,
          );
      }
    },
  ];

  /** Paint one pale leaf, to be tinted by the plant it belongs to. */
  function paintLeaf(context, x, y, length, breadth, angle) {
    const shade = 0.68 + random() * 0.42;
    context.fillStyle = `rgb(${232 * shade},${238 * shade},${206 * shade})`;
    context.beginPath();
    context.ellipse(x, y, length, breadth, angle, 0, 7);
    context.fill();
  }

  /** Paint the two-by-two foliage atlas, clipping each tile so its neighbours stay clear. */
  function createFoliageAtlas() {
    const tile = 384;
    return canvasTexture(tile * 2, tile * 2, (context) => {
      FOLIAGE_PAINTERS.forEach((paint, i) => {
        context.save();
        context.translate((i % 2) * tile, Math.floor(i / 2) * tile);
        context.beginPath();
        context.rect(3, 3, tile - 6, tile - 6);
        context.clip();
        paint(context, tile);
        context.restore();
      });
    });
  }

  const TILE = { leaves: 0, strands: 1, reeds: 2, twigs: 3 };

  /** Build a textured foliage card, with one soft normal over the whole card and brightness fading towards its foot. */
  function foliageCard({
    position,
    width: cardWidth,
    height,
    tilt = 0,
    roll = 0,
    spin,
    tile,
    normal,
    light,
    warmth = 0,
  }) {
    const geometry = new THREE.PlaneGeometry(cardWidth, height);
    const { uv } = geometry.attributes;
    for (let k = 0; k < 4; k++)
      uv.setXY(k, (uv.getX(k) + (tile % 2)) / 2, (uv.getY(k) + 1 - Math.floor(tile / 2)) / 2);
    geometry
      .rotateZ(roll)
      .rotateX(tilt)
      .rotateY(spin)
      .translate(position.x, position.y, position.z);
    for (let k = 0; k < 4; k++) geometry.attributes.normal.setXYZ(k, normal.x, normal.y, normal.z);
    return {
      geometry,
      color: new THREE.Color(light * (1 + warmth), light, light * (1 - warmth * 0.6)),
    };
  }

  /**
   * Scatter leaf cards through a crown one unit tall.
   * @param {object} shape Card count and size, crown centre height, horizontal and vertical radius, and lumpiness of the outline.
   */
  function crownParts({
    cards,
    size,
    centre,
    radius,
    tall,
    lumps = 0.25,
    tile = TILE.leaves,
    seed = 0,
  }) {
    const parts = [];
    for (let i = 0; i < cards; i++) {
      const up = 1 - ((i + 0.5) / cards) * 1.86;
      const ring = Math.sqrt(1 - up * up);
      const angle = i * 2.39996;
      const bump = Math.sin(angle * 2 + seed + up * 3) * Math.cos(up * 5 + angle * 3 + seed * 2);
      const reach = (0.62 + random() * 0.38) * (1 + bump * lumps);
      const position = new THREE.Vector3(
        Math.cos(angle) * ring * radius * reach,
        centre + up * tall * reach,
        Math.sin(angle) * ring * radius * reach,
      );
      const normal = new THREE.Vector3(
        Math.cos(angle) * ring,
        up * 0.7 + 0.45,
        Math.sin(angle) * ring,
      ).normalize();
      const light =
        lerp(0.5, 1.05, clamp((up + 0.8) / 1.5, 0, 1)) *
        lerp(0.72, 1.08, clamp((reach - 0.6) / 0.5, 0, 1)) *
        (0.9 + random() * 0.2);
      const scale = size * (0.75 + random() * 0.5);
      parts.push(
        foliageCard({
          position,
          width: scale,
          height: scale,
          tilt: (random() - 0.5) * 2.2,
          roll: random() * 6,
          spin: random() * 6.28,
          tile,
          normal,
          light,
          warmth: (random() - 0.5) * 0.22,
        }),
      );
    }
    return parts;
  }

  /** Build the trailing curtains of a weeping willow. */
  function willowParts() {
    const parts = crownParts({
      cards: 34,
      size: 0.34,
      centre: 0.72,
      radius: 0.36,
      tall: 0.24,
      lumps: 0.15,
    });
    for (let i = 0; i < 46; i++) {
      const angle = i * 2.39996;
      const reach = 0.24 + 0.26 * Math.sqrt((i + 0.5) / 46);
      const height = 0.26 + random() * 0.46;
      const top = 0.86 - reach * 0.55;
      const position = new THREE.Vector3(
        Math.cos(angle) * reach,
        top - height / 2,
        Math.sin(angle) * reach,
      );
      const normal = new THREE.Vector3(Math.cos(angle), 0.7, Math.sin(angle)).normalize();
      parts.push(
        foliageCard({
          position,
          width: 0.26,
          height,
          spin: Math.PI / 2 - angle + (random() - 0.5) * 0.9,
          tile: TILE.strands,
          normal,
          light: 0.72 + random() * 0.35,
          warmth: random() * 0.12,
        }),
      );
    }
    return parts;
  }

  /** Build a clump of reeds from crossed cards standing on the ground. */
  function reedParts() {
    return Array.from({ length: 5 }, (_, i) => {
      const angle = (i / 5) * Math.PI;
      const position = new THREE.Vector3(
        Math.cos(angle * 2) * 0.35,
        0.5,
        Math.sin(angle * 2) * 0.35,
      );
      return foliageCard({
        position,
        width: 1.2,
        height: 0.85 + random() * 0.3,
        spin: angle,
        tile: TILE.reeds,
        normal: new THREE.Vector3(0, 1, 0),
        light: 0.9 + random() * 0.2,
      });
    });
  }

  /** Build a trunk and boughs that sample a solid patch of the foliage atlas, so a tree is a single mesh. */
  function trunkParts(rods, bark = [0.5, 0.29, 0.42]) {
    return rods.map(([start, end, radius, endRadius]) => {
      const geometry = rodBetween(start, end, radius, 5, endRadius);
      const { uv } = geometry.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25, 0.75);
      return { geometry, color: new THREE.Color(...bark) };
    });
  }

  /** Each species: its model, height range in metres, girth, and foliage hue, saturation and lightness ranges. */
  function createSpecies() {
    const boughs = [
      [[0, -0.03, 0], [0.01, 0.5, 0], 0.026, 0.015],
      [[0, 0.26, 0], [0.15, 0.52, 0.06], 0.014, 0.006],
      [[0, 0.3, 0], [-0.14, 0.56, -0.07], 0.013, 0.006],
    ];
    const model = (...parts) => mergeParts(parts.flat());
    return {
      oak: {
        model: model(
          crownParts({
            cards: 88,
            size: 0.27,
            centre: 0.6,
            radius: 0.4,
            tall: 0.37,
            lumps: 0.3,
            seed: 1,
          }),
          trunkParts(boughs),
        ),
        height: [9, 16],
        hue: [0.23, 0.3],
        saturation: 0.42,
        lightness: [0.27, 0.38],
      },
      ash: {
        model: model(
          crownParts({
            cards: 80,
            size: 0.24,
            centre: 0.61,
            radius: 0.29,
            tall: 0.39,
            lumps: 0.4,
            tile: TILE.twigs,
            seed: 4,
          }),
          trunkParts(boughs),
        ),
        height: [11, 18],
        hue: [0.21, 0.27],
        saturation: 0.4,
        lightness: [0.3, 0.42],
      },
      poplar: {
        model: model(
          crownParts({
            cards: 84,
            size: 0.15,
            centre: 0.54,
            radius: 0.105,
            tall: 0.47,
            lumps: 0.2,
            seed: 7,
          }),
          trunkParts([[[0, -0.03, 0], [0, 0.5, 0], 0.016, 0.008]]),
        ),
        height: [18, 25],
        hue: [0.25, 0.3],
        saturation: 0.36,
        lightness: [0.26, 0.33],
      },
      pine: {
        model: model(
          crownParts({
            cards: 46,
            size: 0.26,
            centre: 0.78,
            radius: 0.3,
            tall: 0.2,
            lumps: 0.55,
            tile: TILE.twigs,
            seed: 6,
          }),
          trunkParts(
            [
              [[0, -0.03, 0], [-0.03, 0.8, 0], 0.024, 0.012],
              [[-0.01, 0.5, 0], [0.2, 0.68, 0.05], 0.009, 0.004],
              [[-0.02, 0.6, 0], [-0.2, 0.76, -0.06], 0.009, 0.004],
            ],
            [0.62, 0.42, 0.4],
          ),
        ),
        height: [15, 20],
        hue: [0.27, 0.32],
        saturation: 0.26,
        lightness: [0.17, 0.22],
      },
      willow: {
        model: model(
          willowParts(),
          trunkParts([
            [[0, -0.03, 0], [0.03, 0.4, 0], 0.04, 0.03],
            [[0.03, 0.38, 0], [0.18, 0.7, 0.05], 0.025, 0.01],
            [[0.03, 0.38, 0], [-0.15, 0.7, -0.06], 0.025, 0.01],
          ]),
        ),
        height: [8, 12],
        hue: [0.21, 0.24],
        saturation: 0.36,
        lightness: [0.36, 0.44],
      },
      distant: {
        model: model(
          crownParts({
            cards: 20,
            size: 0.5,
            centre: 0.58,
            radius: 0.33,
            tall: 0.36,
            lumps: 0.3,
            seed: 2,
          }),
          trunkParts([[[0, -0.03, 0], [0, 0.4, 0], 0.026, 0.02]]),
        ),
        height: [9, 17],
        hue: [0.23, 0.3],
        saturation: 0.38,
        lightness: [0.27, 0.38],
      },
      shrub: {
        model: model(
          crownParts({
            cards: 24,
            size: 0.62,
            centre: 0.36,
            radius: 0.52,
            tall: 0.42,
            lumps: 0.35,
            tile: TILE.twigs,
            seed: 3,
          }),
        ),
        height: [1.4, 3.6],
        hue: [0.21, 0.31],
        saturation: 0.4,
        lightness: [0.27, 0.4],
      },
      reeds: {
        model: model(reedParts()),
        height: [1.1, 2],
        hue: [0.16, 0.24],
        saturation: 0.34,
        lightness: [0.34, 0.46],
      },
    };
  }

  /**
   * Rasterise the map at one cell per metre, so planting can be decided by looking up a cell.
   * @returns {{upstream: object, downstream: object}} What is known above the seam, blind to anything below it, and of the whole
   *   map: each has isBlocked and isWood, to test a point.
   */
  function createPlantingMaps() {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = depth;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.globalCompositeOperation = "lighter";
    context.lineJoin = context.lineCap = "round";
    const draw = (points, color, margin, isFilled) => {
      context.fillStyle = context.strokeStyle = color;
      context.lineWidth = margin * 2;
      traceOnMap(context, points, 1);
      if (isFilled) {
        context.closePath();
        context.fill();
      }
      context.stroke();
    };
    for (const wood of woods) draw(wood, "#0f0", 0.5, true);
    for (const water of upstreamWaters) draw(water, "#f00", 3, true);
    draw(world.ferryForeshore, "#f00", 1.5, true);
    for (const ground of [...Object.values(world.LOCK_ISLANDS), world.rollerOutline(-6, 14)])
      draw(ground, "#f00", 1.5, true);
    for (const building of MAP_DATA.buildings) draw(toPoints(building.points), "#f00", 5, true);
    draw(WeirPool.RIVERSIDE_GARDEN, "#f00", 1, true);
    draw(WeirPool.MANOR_ROAD_GROUNDS, "#f00", 1, true);
    for (const ground of Object.values(WeirPool.SLIPWAY_GROUNDS)) draw(ground, "#f00", 2, true);
    for (const ground of Object.values(WeirPool.TWICKENHAM_ROAD_GROUNDS))
      draw(ground, "#f00", 2, true);
    draw(WeirPool.TEST_REACH_GROUNDS, "#f00", 1, true);
    for (const path of MAP_DATA.paths)
      draw(toPoints(path.points), "#f00", path.road ? 4.5 : 2, false);
    for (const bridge of [MAP_DATA.suspensionBridge, MAP_DATA.girderBridge])
      draw(extendLine(toPoints(bridge), 22), "#f00", 6, false);
    draw([...stationYard, world.SLIPWAY.bottom], "#f00", 11, false);
    /** Read back what has been drawn so far. */
    const readMap = () => {
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      /** Find the red, green or blue channel of the cell under a point. */
      const cell = (x, z, channel) =>
        data[
          (Math.floor(clamp(z - bounds.minZ, 0, depth - 1)) * canvas.width +
            Math.floor(clamp(x - bounds.minX, 0, width - 1))) *
            4 +
            channel
        ];
      return { isBlocked: (x, z) => cell(x, z, 0) > 60, isWood: (x, z) => cell(x, z, 1) > 127 };
    };
    const upstream = readMap();
    for (const wood of downstreamWoods) draw(wood, "#0f0", 0.5, true);
    draw(world.downstreamWater, "#f00", 3, true);
    for (const building of MAP_DATA.downstream.buildings)
      draw(toPoints(building.points), "#f00", 5, true);
    for (const ground of [WeirPool.MALLARD_PLACE_GROUNDS, ...WeirPool.STRAWBERRY_VALE_GROUNDS])
      draw(ground, "#f00", 1, true);
    for (const path of MAP_DATA.downstream.paths)
      draw(toPoints(path.points), "#f00", path.road ? 4.5 : 2, false);
    return { upstream, downstream: readMap() };
  }

  /** Lengthen the first segment of a line backwards. */
  function extendLine(points, metres) {
    const [[ax, az], [bx, bz]] = points;
    const length = Math.hypot(bx - ax, bz - az);
    return [[ax - ((bx - ax) / length) * metres, az - ((bz - az) / length) * metres], ...points];
  }

  /** Tell whether a point is among the gardens and houses where trees are few: about the locks, or on the Middlesex side downstream. */
  function isBuiltUp(x, z) {
    if (z < DOWNSTREAM_SEAM) return x < lerp(-573, -650, (z - DOWNSTREAM_SEAM) / -240);
    return x > -486 && x < 486 && z > -333;
  }

  /**
   * Perhaps grow a tree somewhere in a 7 m square: likely in mapped woods, seldom among houses, and less often away from the river.
   * It always draws on chance the same number of times.
   * @returns {object|null} The tree, or null.
   */
  function growTree(map, x, z, chance) {
    const [px, pz] = [x + chance() * 6.5, z + chance() * 6.5];
    const [growthRoll, thinRoll, speciesRoll] = [chance(), chance(), chance()];
    const reach = -world.clearance(px, pz);
    const likelihood = map.isWood(px, pz)
      ? reach < 90
        ? 0.8
        : 0.34
      : isBuiltUp(px, pz)
        ? 0.06
        : reach < 45
          ? 0.55
          : 0.12;
    if (growthRoll > likelihood || (reach > 210 && thinRoll < 0.55) || map.isBlocked(px, pz))
      return null;
    const copse = Math.sin(px * 0.031 + 1.3) * Math.cos(pz * 0.027 + 0.4);
    const species =
      reach > 95
        ? "distant"
        : speciesRoll < 0.45 + copse * 0.35
          ? "oak"
          : speciesRoll < 0.96
            ? "ash"
            : "poplar";
    return { species, x: px, z: pz, y: LEVELS.ground };
  }

  /** Choose where trees grow between two z limits. */
  function placeTrees(map, [fromZ, toZ], chance) {
    const trees = [];
    for (let x = bounds.minX; x < bounds.maxX; x += 7)
      for (let z = fromZ; z < toZ; z += 7) {
        const tree = growTree(map, x, z, chance);
        if (tree) trees.push(tree);
      }
    return trees;
  }

  /** Line up the poplars that stand in rows about the weir. */
  function placePoplars(map) {
    const trees = [];
    for (const [ax, az, bx, bz, count] of [
      [108, 121, 168, 128, 11],
      [20, 92, 58, 104, 4],
      [-330, -66, -296, -48, 5],
    ]) {
      for (let i = 0; i < count; i++) {
        const [px, pz] = [
          lerp(ax, bx, i / (count - 1)) + random() * 2,
          lerp(az, bz, i / (count - 1)) + random() * 3,
        ];
        if (!map.isBlocked(px, pz))
          trees.push({ species: "poplar", x: px, z: pz, y: LEVELS.ground });
      }
    }
    return trees;
  }

  /** Line both banks past the modelled area with trees, simpler ones further off, so that the river goes out of sight among them. */
  function placeTreesBeyond(chance) {
    const [spacing, rows, detailedTo] = [9, [7, 17], bounds.minZ - 110];
    const trees = [];
    let due = 0;
    for (const { x0, z0, outX, outZ, kind, length } of beyondBank.steps) {
      if (kind === "open") continue;
      due -= length;
      if (due > 0) continue;
      due += spacing;
      for (const row of rows) {
        const out = row + chance() * 7;
        const [x, z] = [x0 + outX * out + chance() * 3, z0 + outZ * out + chance() * 3];
        const isWet = [0, 5].some((margin) => isWater(x - outX * margin, z - outZ * margin));
        const species = z < detailedTo ? "distant" : chance() < 0.5 ? "oak" : "ash";
        if (!isWet) trees.push({ species, x, z, y: LEVELS.ground });
      }
    }
    return trees;
  }

  /** Dress natural banks with shrubs up the slope, reeds in patches along the waterline and willows leaning over. */
  function placeBankPlants(map, dressedBanks, chance) {
    const plants = [];
    for (const { profile, level, steps } of dressedBanks) {
      if (!profile) continue;
      const isTidal = level === LEVELS.tidal;
      for (const { x0, z0, x1, z1, start, end, kind, along, length } of steps) {
        if (kind !== "earth" || world.isLockIslandBank((x0 + x1) / 2, (z0 + z1) / 2)) continue;
        const at = (t, out) => [
          lerp(x0, x1, t) + lerp(start[0], end[0], t) * out,
          lerp(z0, z1, t) + lerp(start[1], end[1], t) * out,
        ];
        const isReedy = Math.sin(along * 0.07) + Math.sin(along * 0.023 + 2) > 0.25;
        const [crestOut] = profile[0];
        for (let step = 0; step < length; step += 1.3) {
          const t = (step + chance()) / Math.max(length, 1.3);
          const [roll, slope] = [chance(), chance()];
          if (isReedy && roll < 0.8) {
            const [x, z] = at(t, isTidal ? -0.2 - chance() * 0.6 : -0.3 - chance() * 0.4);
            plants.push({ species: "reeds", x, z, y: level - 0.15 });
          }
          if (roll > (isReedy ? 0.75 : 0.42)) {
            const [x, z] = at(t, crestOut * (0.35 + slope));
            plants.push({
              species: "shrub",
              x,
              z,
              y: lerp(isTidal ? 1.1 : 2.2, LEVELS.ground, clamp(slope * 1.4, 0, 1)) - 0.3,
            });
          }
        }
        if (chance() < 0.075) {
          const [x, z] = at(0.5, 3.4);
          if (!map.isBlocked(x, z) || world.clearance(x, z) > -9)
            plants.push({ species: "willow", x, z, y: LEVELS.ground });
        }
      }
    }
    const isCrowdingRollers = ({ species, x, z }) =>
      world.isOnRollers(x, z, species === "willow" ? 6 : 1.8);
    const isOnGardenBank = ({ x, z }) =>
      pointInPolygon(x, z, WeirPool.TWICKENHAM_ROAD_GROUNDS.winterLawn);
    return plants.filter(
      (plant) =>
        !isCrowdingRollers(plant) &&
        !isOnGardenBank(plant) &&
        (plant.species !== "willow" ||
          (!isNearCrossing(plant.x, plant.z) && !isWater(plant.x, plant.z))),
    );
  }

  /** Tell whether a point is close enough to a footbridge or lock gate for a tree to foul it. */
  function isNearCrossing(x, z) {
    return [MAP_DATA.suspensionBridge, MAP_DATA.girderBridge, ...MAP_DATA.lockGates].some(
      (bridge) => util.closestOnPolyline(x, z, toPoints(bridge)).distance < 9,
    );
  }

  const isClearedForBeach = ({ species, x, z }) =>
    WeirPool.footbridgeBeach.isClearedOf(species, x, z);

  /** Draw plants as instanced meshes, grouped by species and map cell so that unseen cells are skipped. */
  function addPlants(plants, species, material, chance) {
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color();
    const cells = new Map();
    for (const plant of plants) {
      const cellSize = plant.species === "distant" ? 400 : 220;
      const key = `${plant.species}:${Math.floor((plant.x + 40) / cellSize)}:${Math.floor(plant.z / cellSize)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(plant);
    }
    for (const members of cells.values()) {
      const kind = species[members[0].species];
      const mesh = new THREE.InstancedMesh(kind.model, material, members.length);
      let planted = 0;
      for (const plant of members) {
        const height = plant.height ?? lerp(...kind.height, chance());
        const girth = height * (0.85 + chance() * 0.35);
        const spin = chance() * Math.PI * 2;
        const isTurning = chance() < 0.025 && !plant.staysGreen;
        color.setHSL(
          isTurning ? 0.12 : lerp(...kind.hue, chance()),
          kind.saturation,
          lerp(...kind.lightness, chance()),
        );
        if (WeirPool.isClearedForObelisk(plant.species, plant.x, plant.z, girth)) continue;
        if (!plant.belongsToBeach && isClearedForBeach(plant)) continue;
        if (WeirPool.isClearedForLockEntrance(plant.species, plant.x, plant.z)) continue;
        turn.setFromAxisAngle(up, spin);
        mesh.setMatrixAt(
          planted,
          matrix.compose(
            new THREE.Vector3(plant.x, plant.y, plant.z),
            turn,
            new THREE.Vector3(girth, height, girth),
          ),
        );
        mesh.setColorAt(planted++, color);
      }
      mesh.count = planted;
      mesh.computeBoundingSphere();
      mesh.castShadow = members[0].species !== "distant" && members[0].species !== "reeds";
      group.add(mesh);
    }
  }

  /** Create the shared foliage material and plant everything. */
  function addVegetation() {
    const foliage = util.lightBothSides(
      new THREE.MeshStandardMaterial({
        map: createFoliageAtlas(),
        vertexColors: true,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.95,
        envMapIntensity: 0.8,
      }),
    );
    const { upstream, downstream } = createPlantingMaps();
    const upstreamPlants = [
      ...placeTrees(upstream, [DOWNSTREAM_SEAM, bounds.maxZ], random),
      ...placePoplars(upstream),
      ...placeBankPlants(upstream, upstreamBanks, random),
      ...WeirPool.lockIslandPlants(),
      ...WeirPool.manorRoadPlants(),
      ...WeirPool.twickenhamRoadPlants(),
      ...WeirPool.testReachPlants(),
    ];
    const species = createSpecies();
    addPlants(upstreamPlants, species, foliage, random);
    const nearBeyond = beyondBank.steps.filter(({ z0 }) => z0 > bounds.minZ - 140);
    const downstreamPlants = [
      ...placeTrees(downstream, [bounds.minZ, DOWNSTREAM_SEAM], downstreamRandom),
      ...placeBankPlants(
        downstream,
        [downstreamBank, { ...beyondBank, steps: nearBeyond }],
        downstreamRandom,
      ),
      ...placeTreesBeyond(downstreamRandom),
      ...WeirPool.mallardPlacePlants(),
      ...WeirPool.strawberryValePlants(),
    ];
    addPlants(downstreamPlants, species, foliage, downstreamRandom);
    addPlants(WeirPool.footbridgeBeachPlants(), species, foliage, seededRandom(1887));
    addPlants(WeirPool.lockEntrancePlants(), species, foliage, seededRandom(1904));
  }

  addGround();
  addBanks();
  addVegetation();
  return group;
};
