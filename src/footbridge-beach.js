/* The shingle beach at the island end of the suspension footbridge: its shape, surface, plants and what the river has left on it. */

/**
 * The shape of the beach, which other parts of the scene ask about.
 *
 * It lies on OpenStreetMap's river edge, from just downstream of the raised walkway, under the bridge and upstream nearly to
 * the weir. The ground is one height field from the wooded bank to the river bed, whatever the water level, so that a tide
 * could rise and fall over it; only shallowsAt and the look of the surface depend on where the water is now.
 */
WeirPool.footbridgeBeach = (() => {
  const { world, util } = WeirPool;
  const { LEVELS, BANK_PROFILES, tidalWater } = world;
  const { lerp, smoothstep, closestOnPolyline, pointInPolygon } = util;

  /** Where the beach takes over from the ordinary bank and gives way to it again, on the mapped river edge. */
  const ENDS = [
    [-130.55, -60.45],
    [-72.62, -32.8],
  ];
  /** The top of the wooded bank behind the beach, where level ground begins. */
  const CREST = [
    [-129.5, -62.6],
    [-127.3, -61.3],
    [-125.9, -60.7],
    [-124, -59.6],
    [-122.6, -60.9],
    [-121.4, -61.5],
    [-119.6, -60.7],
    [-117, -59.6],
    [-114, -57.6],
    [-104.7, -54.8],
    [-93.6, -49.6],
    [-85.2, -44.4],
    [-78.9, -40.5],
    [-75.3, -37],
    [-72.2, -35.2],
  ];
  /** Rise in metres for each metre up the open shingle, and fall for each metre out under the water, down to the bed. */
  const SLOPE = { shingle: 0.17, bed: 0.2, lowest: -1.3 };
  /** Metres across the short earth bank between the shingle and the level ground, and its largest share of a narrow beach. */
  const BANK = { run: 2.2, share: 0.8 };
  /** Metres over which each end of the beach takes on the shape of the bank beyond it. */
  const TAPER = 4;
  /** How far the surface lies below the banks and ground that it runs on beneath, so that they never flicker. */
  const TUCK = 0.03;
  /** Metres of water off the beach that are shallow enough to look sandy and to slow a boat heading in. */
  const SHALLOWS = 3.2;
  const REGION = { minX: -140, maxX: -62, minZ: -72, maxZ: -18 };

  /** The river's edge from the corner before the beach to the corner after it. */
  const shoreline = tidalWater.slice(cornerNear(-134.4, -62.3), cornerNear(-70.1, -26.9) + 1);
  const [from, to] = ENDS.map(([x, z]) => closestOnPolyline(x, z, shoreline).along);
  const shore = [
    ENDS[0],
    ...shoreline.filter((corner) => {
      const { along } = closestOnPolyline(...corner, shoreline);
      return along > from && along < to;
    }),
    ENDS[1],
  ];
  const outline = [...shore, ...CREST.slice().reverse()];

  /** Find the corner of the river's outline nearest to a point. */
  function cornerNear(px, pz) {
    const distances = tidalWater.map(([x, z]) => Math.hypot(x - px, z - pz));
    return distances.indexOf(Math.min(...distances));
  }

  const isInRegion = (x, z) =>
    x > REGION.minX && x < REGION.maxX && z > REGION.minZ && z < REGION.maxZ;

  /** Height of the ordinary tidal bank at a distance inland from the river's edge. */
  function ordinaryBank(inland) {
    const rows = BANK_PROFILES.tidal;
    const next = rows.findIndex(([out]) => out <= inland);
    if (next === 0) return rows[0][1];
    if (next < 0) return rows[rows.length - 1][1];
    const [[aboveOut, above], [belowOut, below]] = [rows[next - 1], rows[next]];
    return lerp(below, above, (inland - belowOut) / (aboveOut - belowOut));
  }

  /**
   * Locate a point relative to the beach.
   * @returns {{inland: number, along: number, toCrest: number, bank: number, body: number}} Metres inland from the river's
   *   edge, negative in the water; metres along it from the downstream end; metres short of the crest; how far up the earth
   *   bank it is, from 0 on open shingle to 1 on level ground; and from 0 where an end meets the ordinary bank to 1 on the beach proper.
   */
  function locate(x, z) {
    const edge = closestOnPolyline(x, z, shoreline);
    const isAfloat = pointInPolygon(x, z, tidalWater);
    const isShort = isAfloat || pointInPolygon(x, z, outline);
    const inland = isAfloat ? -edge.distance : edge.distance;
    const toCrest = isShort ? closestOnPolyline(x, z, CREST).distance : 0;
    const run = Math.min(BANK.run, BANK.share * (Math.max(inland, 0) + toCrest));
    return {
      inland,
      along: edge.along - from,
      toCrest,
      bank: isAfloat ? 0 : smoothstep(run, 0, toCrest),
      body: smoothstep(0, TAPER, Math.min(edge.along - from, to - edge.along)),
    };
  }

  /** Height of the ground at a point on, beside or off the beach. */
  function heightAt(x, z) {
    const { inland, bank, body } = locate(x, z);
    const slope = inland > 0 ? SLOPE.shingle * inland : Math.max(SLOPE.lowest, SLOPE.bed * inland);
    const swell = (Math.sin(x * 0.9 + z * 0.35) + Math.sin(z * 1.15 - x * 0.45)) * 0.026;
    const beach = lerp(slope + swell, LEVELS.ground - TUCK, bank);
    const ground = lerp(ordinaryBank(inland) - TUCK, beach, body);
    return Math.min(ground, LEVELS.ground - TUCK);
  }

  /** How shallow the water off the beach is, from 0 out in the river to 1 at the water's edge and on dry land. */
  function shallowsAt(x, z) {
    if (!isInRegion(x, z)) return 0;
    const { inland, body } = locate(x, z);
    return smoothstep(-SHALLOWS, -0.2, inland) * body;
  }

  /** Test whether a point on the river's edge belongs to the beach. */
  const isEdge = (x, z) => closestOnPolyline(x, z, shore).distance < 0.05;

  /** Tell whether a plant that grew by chance has to make way for the beach. Its ends are left overgrown. */
  function isClearedOf(species, x, z) {
    if (!isInRegion(x, z)) return false;
    const { inland, toCrest, body } = locate(x, z);
    if (body < 0.3) return false;
    const margin = species === "reeds" ? 1.5 : 0;
    const spread = species === "shrub" ? 0.8 : 1.6;
    const isBehind = inland > 0 && toCrest === 0;
    return isBehind ? closestOnPolyline(x, z, CREST).distance < spread : inland > -margin;
  }

  return {
    shore,
    shoreline,
    outline,
    CREST,
    locate,
    heightAt,
    shallowsAt,
    isEdge,
    isClearedOf,
    region: REGION,
  };
})();

/** Where the path down from the island's track meets the top of the beach's bank, and the unit direction down it. */
WeirPool.FOOTBRIDGE_BEACH_STEPS = { top: [-86.55, -45.23], down: [-0.369, 0.929], width: 1.35 };

/**
 * Choose the shrubs and trees that close in the beach: a thicket along its back, a rounded bush at the top of the shingle,
 * and willows over the water at the upstream end.
 * @returns {object[]} Plants for landscape.js.
 */
WeirPool.footbridgeBeachPlants = () => {
  const { world, util, footbridgeBeach, FOOTBRIDGE_BEACH_STEPS } = WeirPool;
  const { CREST, heightAt } = footbridgeBeach;
  const { closestOnPolyline, toPoints } = util;
  const random = util.seededRandom(1889);
  const { top, down } = FOOTBRIDGE_BEACH_STEPS;
  const waysThrough = [
    [top, [top[0] + down[0] * 4, top[1] + down[1] * 4]],
    [world.ISLAND_GANGWAY.ground, world.ISLAND_GANGWAY.bank],
    toPoints(MAP_DATA.suspensionBridge),
    ...MAP_DATA.paths.map(({ points }) => toPoints(points)),
  ];
  const isClear = (x, z, room) =>
    waysThrough.every((way) => closestOnPolyline(x, z, way).distance > room);
  const plant = (species, x, z, height) => ({
    species,
    x,
    z,
    y: heightAt(x, z) - 0.12,
    height,
    belongsToBeach: true,
  });
  const thicket = util.walkPolyline(CREST, 1.15, 0.4).flatMap(({ x, z, angle }) => {
    const [inlandX, inlandZ] = [Math.cos(angle), -Math.sin(angle)];
    const isOverhung = Math.sin(x * 0.42) + Math.sin(x * 0.17 + 1) > -0.3;
    return [-1.7, -0.7, 1.1].flatMap((row) => {
      const out = row + random() * 1.3;
      const [px, pz] = [x + inlandX * out, z + inlandZ * out];
      const height = 1.2 + random() * 1.5 + out * 0.3;
      const isWanted = random() < (row > -1 ? 0.8 : isOverhung ? 0.65 : 0);
      return isWanted && isClear(px, pz, 0.8 + height * 0.42)
        ? [plant("shrub", px, pz, height)]
        : [];
    });
  });
  return [
    ...thicket,
    plant("shrub", -112.4, -53.2, 2.3),
    plant("shrub", -110.6, -53.6, 1.2),
    plant("ash", -108.8, -57.2, 10.5),
    plant("ash", -98.6, -54.3, 12),
    plant("oak", -90.6, -50.4, 9),
    plant("ash", -80.6, -44.4, 9.5),
    plant("willow", -77.2, -38.2, 6.6),
    plant("willow", -72.6, -34.6, 5.4),
  ];
};

/** Build the beach: its surface, the stones, wood and steps on it, and the plants that landscape.js has no model for. */
WeirPool.createFootbridgeBeach = () => {
  const { world, util, footbridgeBeach, FOOTBRIDGE_BEACH_STEPS } = WeirPool;
  const { LEVELS } = world;
  const { shoreline, outline, CREST, locate, heightAt } = footbridgeBeach;
  const {
    seededRandom,
    canvasTexture,
    mergeParts,
    boxAt,
    rodBetween,
    lerp,
    clamp,
    smoothstep,
    closestOnPolyline,
    pointInPolygon,
    walkPolyline,
  } = util;

  const AREA = { minX: -134, minZ: -65, width: 66, depth: 42 };
  const CELL = 0.5;
  /** How far the surface runs on beneath the ground around it, and out under the water. */
  const OVERLAP = 1;
  const UNDER_WATER = 4.5;
  /** Metres of beach covered by one tile of the shingle texture. */
  const TILE = 2.6;
  /** Heights above the water at which the last tide, and a higher one before it, dropped their litter. */
  const STRANDLINES = [0.52, 1.02];
  const COLORS = {
    stones: [0xb39d7c, 0x94836b, 0xc4b394, 0x7d7263, 0xa58d68],
    boulder: 0x8d877a,
    root: 0x4d3d2c,
    driftwood: 0x9a8d78,
    branch: 0x6f5f4a,
    willow: 0x6b6046,
    tread: 0xb9ae98,
    timber: 0x7c6748,
  };

  const random = seededRandom(1888);
  const group = new THREE.Group();

  /** Add one mesh that receives shadows, and casts them unless told not to. */
  function addMesh(name, geometry, material, castShadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `footbridge-beach-${name}`;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  /** Uneven patches across the beach, from -1 to 1, several metres across. */
  const patches = (x, z) =>
    (Math.sin(x * 0.53 + Math.sin(z * 0.41) * 1.7) + Math.sin(z * 0.77 - x * 0.31 + 2)) / 2;

  /** Find the beach position at a distance along its water's edge and metres inland from there. */
  function placeOn(along, inland) {
    const start = closestOnPolyline(...footbridgeBeach.shore[0], shoreline).along;
    const [{ x, z, angle }] = walkPolyline(shoreline, Infinity, start + along);
    return [x + Math.cos(angle) * inland, z - Math.sin(angle) * inland];
  }

  /** Raise a map position to a height above the ground there. */
  const onGround = ([x, z], rise = 0) => [x, heightAt(x, z) + rise, z];

  /* ---------- Surface ---------- */

  /** Paint a seamless tile of packed river gravel, each stone with a shadow below it and a lit upper side. */
  function createShingleTexture() {
    const size = 512;
    const stones = ["#b89d76", "#cbb48f", "#a58b67", "#d9c9aa", "#907b60", "#9d9182", "#c2a57b"];
    return canvasTexture(
      size,
      size,
      (context) => {
        /** Fill an ellipse, repeating it over whichever edges of the tile it crosses. */
        const ellipse = (x, y, length, breadth, angle, color) => {
          context.fillStyle = color;
          for (const dx of [-size, 0, size])
            for (const dy of [-size, 0, size]) {
              const [px, py] = [x + dx, y + dy];
              if (px < -length || py < -length || px > size + length || py > size + length)
                continue;
              context.beginPath();
              context.ellipse(px, py, length, breadth, angle, 0, 7);
              context.fill();
            }
        };
        context.fillStyle = "#6f5c41";
        context.fillRect(0, 0, size, size);
        const count = 10500;
        for (let i = 0; i < count; i++) {
          const [x, y] = [random() * size, random() * size];
          const length = 1.7 + (i / count) ** 9 * 6.5 + random() * 2.3;
          const [breadth, angle] = [length * (0.6 + random() * 0.35), random() * 3.14];
          ellipse(x + 0.6, y + 1.1, length, breadth, angle, "rgba(52,39,24,0.55)");
          ellipse(x, y, length, breadth, angle, stones[Math.floor(random() * stones.length)]);
          ellipse(
            x - length * 0.15,
            y - breadth * 0.3,
            length * 0.6,
            breadth * 0.45,
            angle,
            "rgba(255,244,218,0.22)",
          );
        }
      },
      { repeat: true },
    );
  }

  /**
   * Describe the look of the surface at a point.
   * @returns {{tint: number[], shingle: number[]}} What to multiply the texture by, and how fine the stones are, how wet, and
   *   how far they give way to bare earth, each from 0 to 1.
   */
  function lookAt(x, y, z) {
    const { bank, body } = locate(x, z);
    const rise = y - LEVELS.tidal;
    const patch = patches(x, z);
    const wetness = 1 - smoothstep(0.1, 0.3, rise + patch * 0.06);
    const earth = Math.max(smoothstep(0.12, 0.55, bank + patch * 0.1), 1 - body);
    const litter = Math.max(
      ...STRANDLINES.map((height, i) => (1 - 0.5 * i) * Math.exp(-(((rise - height) / 0.07) ** 2))),
    );
    const dryness = smoothstep(0.2, 1.2, rise);
    const shade = lerp(lerp(0.8, 1.06, dryness), 0.36, wetness) * (1 - 0.3 * litter) + patch * 0.05;
    const grassiness = earth * smoothstep(1.7, 2.6, rise);
    return {
      tint: [
        shade * lerp(1, 0.72, grassiness),
        shade * lerp(lerp(1, 0.93, wetness), 1, grassiness),
        shade * lerp(lerp(1, 0.84, wetness), 0.6, grassiness),
      ],
      shingle: [clamp(0.15 + dryness * 0.75 + patch * 0.45, 0, 1), wetness, earth],
    };
  }

  /** Blend two sizes of stone by height and in patches, which hides the tiling, and let the wet edge shine. */
  function createShingleMaterial() {
    const material = new THREE.MeshStandardMaterial({
      map: createShingleTexture(),
      vertexColors: true,
      roughness: 1,
      envMapIntensity: 0.4,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = `attribute vec3 shingle;\nvarying vec3 vShingle;\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvShingle = shingle;",
      );
      shader.fragmentShader = `varying vec3 vShingle;\n${shader.fragmentShader}`
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
          vec3 coarse = texture2D(map, vMapUv).rgb;
          vec3 fine = texture2D(map, mat2(1.36, 1.02, -1.02, 1.36) * vMapUv + 0.37).rgb;
          vec3 stones = mix(coarse, fine, smoothstep(0.3, 0.7, vShingle.x + (fine.g - coarse.g) * 0.6));
          vec3 soil = vec3(0.23, 0.165, 0.095) * (0.55 + fine.g * 1.3);
          diffuseColor.rgb *= mix(stones, soil, smoothstep(0.3, 0.7, vShingle.z + (0.35 - coarse.g) * 0.5));`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "float roughnessFactor = roughness * (1.0 - 0.5 * vShingle.y);",
        );
    };
    return material;
  }

  /** Tell whether the surface is needed at a point: on the beach, just beneath the ground around it, or in the shallows. */
  function isSurface(x, z) {
    const nearOutline = closestOnPolyline(x, z, [...outline, outline[0]]).distance;
    const reach = pointInPolygon(x, z, world.tidalWater) ? UNDER_WATER : OVERLAP;
    return pointInPolygon(x, z, outline) || nearOutline < reach;
  }

  /** Mesh the ground as one unbroken height field, from beneath the level ground out under the water. */
  function addSurface() {
    const [columns, rows] = [AREA.width / CELL, AREA.depth / CELL];
    const nodes = Array.from({ length: (rows + 1) * (columns + 1) }, (_, i) => [
      AREA.minX + (i % (columns + 1)) * CELL,
      AREA.minZ + Math.floor(i / (columns + 1)) * CELL,
    ]);
    const isWanted = nodes.map(([x, z]) => isSurface(x, z));
    const [arrays, indices, places] = [
      { position: [], uv: [], color: [], shingle: [] },
      [],
      new Map(),
    ];
    const place = (i) => {
      if (!places.has(i)) {
        const [x, z] = nodes[i];
        const y = heightAt(x, z);
        const { tint, shingle } = lookAt(x, y, z);
        places.set(i, places.size);
        arrays.position.push(x, y, z);
        arrays.uv.push(x / TILE, -z / TILE);
        arrays.color.push(...tint);
        arrays.shingle.push(...shingle);
      }
      return places.get(i);
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const a = r * (columns + 1) + c;
        const corners = [a, a + 1, a + columns + 1, a + columns + 2];
        if (!corners.some((i) => isWanted[i])) continue;
        const [nw, ne, sw, se] = corners.map(place);
        indices.push(nw, sw, ne, ne, sw, se);
      }
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(arrays))
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, name === "uv" ? 2 : 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    addMesh("surface", geometry, createShingleMaterial(), false);
  }

  /* ---------- Stones, wood and steps ---------- */

  /** Add a rounded stone, sunk partly into the ground. */
  function addStone(parts, x, z, size, color, detail = 0) {
    const geometry = new THREE.IcosahedronGeometry(1, detail);
    const { position, normal } = geometry.attributes;
    const [lean, seed] = [random() * 3, random() * 9];
    for (let i = 0; i < position.count; i++) {
      const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
      const lump = 1 + 0.16 * Math.sin(px * 3 + seed) * Math.cos(pz * 2.6 + py * 2 + seed);
      normal.setXYZ(i, px, py, pz);
      position.setXYZ(i, px * lump, py * lump, pz * lump);
    }
    geometry
      .scale(size * (0.9 + random() * 0.4), size * (0.45 + random() * 0.25), size * 0.8)
      .rotateY(lean)
      .translate(x, heightAt(x, z) + size * 0.12, z);
    parts.push({
      geometry,
      color: new THREE.Color(color).multiplyScalar(
        (heightAt(x, z) - LEVELS.tidal < 0.15 ? 0.5 : 0.85) + random() * 0.25,
      ),
    });
  }

  /** Scatter the larger stones: thinly over the shingle, more thickly along the foot of the bank and the water's edge. */
  function addStones(parts) {
    for (let i = 0; i < 330; i++) {
      const along = 5 + random() * 60;
      const kind = random();
      const inland = kind < 0.3 ? random() * 1.6 - 0.5 : random() * 11;
      const [x, z] = placeOn(along, inland);
      const { bank, body } = locate(x, z);
      const isAtFoot = bank > 0.02 && bank < 0.5;
      if (body < 0.5 || bank > 0.6 || (kind > 0.62 && !isAtFoot)) continue;
      const size = (isAtFoot ? 0.09 : 0.05) + random() ** 3 * (isAtFoot ? 0.2 : 0.11);
      addStone(parts, x, z, size, COLORS.stones[i % COLORS.stones.length]);
    }
    for (const [x, z, size] of [
      [-88.6, -43.9, 0.42],
      [-89.7, -44.4, 0.3],
      [-85.6, -42.1, 0.36],
      [-84.7, -41.6, 0.5],
      [-83.4, -40.9, 0.33],
      [-81.6, -39.6, 0.45],
      [-103.2, -52, 0.28],
      [-79.2, -36.5, 0.38],
      [-78, -35.4, 0.3],
    ])
      addStone(parts, x, z, size, COLORS.boulder, 1);
  }

  /** Lay a crooked, tapering length of wood through map positions, each with its height above the ground. */
  function addWood(parts, points, radius, color, thinness = 0.35) {
    const last = points.length - 1;
    points.slice(1).forEach(([x, z, rise], i) => {
      const [fromX, fromZ, fromRise] = points[i];
      const radiusAt = (step) => radius * lerp(1, thinness, step / last);
      parts.push({
        geometry: rodBetween(
          onGround([fromX, fromZ], fromRise),
          onGround([x, z], rise),
          radiusAt(i),
          radius > 0.05 ? 6 : 4,
          radiusAt(i + 1),
        ),
        color,
      });
    });
  }

  /** Strew driftwood along the strandlines and lay a fallen, forked branch below the bank. */
  function addDriftwood(parts) {
    for (let i = 0; i < 26; i++) {
      const height = STRANDLINES[i % 3 ? 0 : 1];
      const [x, z] = placeOn(10 + random() * 50, height / 0.17 + (random() - 0.5) * 0.8);
      if (locate(x, z).bank > 0.1) continue;
      const [turn, length] = [random() * 6.3, 0.35 + random() ** 2 * 1.5];
      const radius = 0.012 + length * 0.018;
      const at = (t, sway) => [
        x + Math.cos(turn) * t * length + Math.sin(turn) * sway * length,
        z + Math.sin(turn) * t * length - Math.cos(turn) * sway * length,
        radius * 0.7,
      ];
      addWood(parts, [at(0, 0), at(0.5, 0.1), at(1, 0)], radius, COLORS.driftwood, 0.6);
    }
    addWood(
      parts,
      [
        [-106.2, -53.6, 0.35],
        [-107.6, -52, 0.32],
        [-109.2, -50.8, 0.2],
        [-111, -50.2, 0.35],
        [-112.7, -49.3, 0.12],
      ],
      0.15,
      COLORS.branch,
      0.2,
    );
    for (const limb of [
      [
        [-107.6, -52, 0.32],
        [-108.6, -52.6, 0.9],
        [-110.2, -53, 1.25],
      ],
      [
        [-109.2, -50.8, 0.2],
        [-109.7, -49.5, 0.5],
        [-110.8, -48.6, 0.25],
      ],
      [
        [-111, -50.2, 0.35],
        [-111.7, -51, 0.85],
        [-112.9, -51.4, 1],
      ],
    ])
      addWood(parts, limb, 0.065, COLORS.branch, 0.2);
  }

  /** Run bare roots down the earth bank, half buried. */
  function addRoots(parts) {
    for (const { x, z, angle } of walkPolyline(CREST, 5.3, 13)) {
      const [downX, downZ] = [-Math.cos(angle), Math.sin(angle)];
      for (let root = 0; root < 4; root++) {
        let [px, pz] = [x + (random() - 0.5) * 1.8, z + (random() - 0.5) * 1.8];
        const points = [[px, pz, 0]];
        for (let step = 0; step < 3; step++) {
          const sway = (random() - 0.5) * 0.9;
          px += downX * 0.48 - downZ * sway;
          pz += downZ * 0.48 + downX * sway;
          points.push([px, pz, step < 2 ? 0 : -0.08]);
        }
        const isOnSteps =
          Math.hypot(px - FOOTBRIDGE_BEACH_STEPS.top[0], pz - FOOTBRIDGE_BEACH_STEPS.top[1]) < 3.2;
        if (!isOnSteps && locate(px, pz).body > 0.5)
          addWood(parts, points, 0.03 + random() * 0.03, COLORS.root);
      }
    }
  }

  /** Set stone treads on timber edging where the path comes down the bank, each tread level with the ground at its back. */
  function addSteps(parts) {
    const {
      top: [x, z],
      down: [dirX, dirZ],
      width,
    } = FOOTBRIDGE_BEACH_STEPS;
    const angle = Math.atan2(dirX, dirZ);
    const tread = 0.42;
    const block = (from, depth, topY, across, color, height = 0.55) => {
      const middle = from + depth / 2;
      parts.push({
        geometry: boxAt(
          across,
          height,
          depth,
          x + dirX * middle,
          topY - height / 2,
          z + dirZ * middle,
          angle,
        ),
        color,
      });
    };
    for (let step = 0; step < 6; step++) {
      const back = 0.1 + step * tread;
      const topY = heightAt(x + dirX * back, z + dirZ * back) + 0.035;
      block(back, tread, topY, width, COLORS.tread);
      block(back + tread - 0.05, 0.08, topY - 0.07, width + 0.2, COLORS.timber, 0.4);
    }
  }

  /**
   * Grow half-bare, shrubby willows from the bank at the upstream end, their stems arching out over the water.
   * @returns {object[]} Places for sprays of twigs, each with a position, the way its stem leans and a size.
   */
  function addLeaningWillows(parts) {
    const sprays = [];
    for (const [x, z, reach, stems] of [
      [-82.4, -39.6, 6.8, 6],
      [-78.4, -36.8, 6.4, 6],
      [-74.6, -34.6, 4.6, 5],
    ]) {
      for (let stem = 0; stem < stems; stem++) {
        const foot = onGround([x + (random() - 0.5) * 0.9, z + (random() - 0.5) * 0.7], -0.2);
        const turn = -0.75 + (stem / (stems - 1)) * 1.25 + (random() - 0.5) * 0.25;
        const [length, rise] = [reach * (0.65 + random() * 0.35), 2 + random() * 1.7];
        const at = (t, spread = 0) => [
          foot[0] + Math.sin(turn + spread) * length * t,
          foot[1] + rise * Math.sin(t * 2.5) * 1.15 + t * 0.2,
          foot[2] + Math.cos(turn + spread) * length * t,
        ];
        const stops = [0, 0.22, 0.45, 0.7, 1];
        const thickness = 0.05 + random() * 0.04;
        stops.slice(1).forEach((t, i) =>
          parts.push({
            geometry: rodBetween(
              at(stops[i]),
              at(t),
              thickness * (1 - stops[i] * 0.85),
              5,
              thickness * (1 - t * 0.85),
            ),
            color: COLORS.willow,
          }),
        );
        for (const t of [0.4, 0.55, 0.7, 0.85, 1])
          for (const spread of [-0.17, 0.14])
            sprays.push({ at: at(t, spread * random()), turn, size: 1 + random() * 0.7 });
      }
    }
    return sprays;
  }

  /* ---------- Litter, grass and twigs ---------- */

  const SPRIGS = { grass: 0, weed: 1, litter: 2, twigs: 3 };

  /** Paint four tiles side by side: a tuft of long grass, a low leafy weed, a strip of strandline litter, and bare twigs. */
  function createSprigTexture() {
    const tile = 256;
    const line = (context, points, width, color) => {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      points.forEach(([x, y]) => context.lineTo(x, y));
      context.stroke();
    };
    const tone = ([r, g, b], shade) => `rgb(${r * shade},${g * shade},${b * shade})`;
    const painters = [
      (context) => {
        for (let blade = 0; blade < 75; blade++) {
          const [root, height] = [tile * (0.36 + random() * 0.28), tile * (0.35 + random() * 0.6)];
          const lean = clamp((root / tile - 0.5) * 420 + (random() - 0.5) * 110, -105, 105);
          context.strokeStyle = tone([226, 222, 160], 0.55 + random() * 0.45);
          context.lineWidth = 2.5 + random() * 2;
          context.beginPath();
          context.moveTo(root, tile);
          context.quadraticCurveTo(
            root + lean * 0.2,
            tile - height * 0.7,
            root + lean,
            tile - height,
          );
          context.stroke();
        }
      },
      (context) => {
        for (let leaf = 0; leaf < 230; leaf++) {
          const [turn, reach] = [random() * 6.28, random() ** 0.7 * tile * 0.42];
          context.fillStyle = tone([196, 214, 140], 0.5 + random() * 0.5);
          context.beginPath();
          context.ellipse(
            tile / 2 + Math.cos(turn) * reach,
            tile / 2 + Math.sin(turn) * reach,
            7 + random() * 8,
            4 + random() * 3,
            turn,
            0,
            7,
          );
          context.fill();
        }
      },
      (context) => {
        const across = () => tile * clamp(0.5 + (random() + random() + random() - 1.5) * 0.6, 0, 1);
        for (let leaf = 0; leaf < 190; leaf++) {
          context.fillStyle = tone(
            [
              [150, 112, 66],
              [112, 82, 50],
              [176, 140, 84],
            ][leaf % 3],
            0.6 + random() * 0.4,
          );
          context.beginPath();
          context.ellipse(
            random() * tile,
            across(),
            5 + random() * 5,
            2.5 + random() * 3,
            random() * 3.14,
            0,
            7,
          );
          context.fill();
        }
        for (let twig = 0; twig < 85; twig++) {
          const [x, y, turn] = [random() * tile, across(), (random() - 0.5) * 1.6];
          const length = 10 + random() * 34;
          line(
            context,
            [
              [x, y],
              [x + Math.cos(turn) * length * 0.5, y + Math.sin(turn) * length * 0.5 + 3],
              [x + Math.cos(turn) * length, y + Math.sin(turn) * length],
            ],
            2 + random() * 2.5,
            tone([104, 84, 60], 0.5 + random() * 0.7),
          );
        }
      },
      (context) => {
        const shoot = (x, y, turn, length, width) => {
          const at = (t, side = 0) => [
            x + Math.sin(turn + t * 0.25) * length * t + Math.cos(turn) * side,
            y - Math.cos(turn + t * 0.25) * length * t + Math.sin(turn) * side,
          ];
          const shade = 0.55 + random() * 0.45;
          line(context, [at(0), at(0.35), at(0.7), at(1)], width, tone([206, 190, 150], shade));
          for (let bud = 0.3; bud < 1; bud += 14 / length) {
            if (random() < 0.4) continue;
            context.fillStyle = tone([184, 212, 124], shade);
            context.beginPath();
            const side = random() < 0.5 ? -4 : 4;
            context.ellipse(...at(bud, side), 8, 3, turn - 1.57 + side * 0.15, 0, 7);
            context.fill();
          }
        };
        for (const lean of [-0.12, 0.02, 0.1]) shoot(tile / 2, tile, lean, tile * 0.93, 4.5);
        for (let twig = 0; twig < 24; twig++) {
          const height = 0.08 + (twig / 24) * 0.75;
          const turn = (twig % 2 ? 1 : -1) * (0.4 + random() * 0.55);
          shoot(tile / 2, tile * (1 - height), turn, tile * (0.2 + random() * 0.25), 2.8);
        }
      },
    ];
    return canvasTexture(tile * painters.length, tile, (context) => {
      painters.forEach((paint, i) => {
        context.save();
        context.translate(i * tile, 0);
        context.beginPath();
        context.rect(2, 0, tile - 4, tile);
        context.clip();
        paint(context);
        context.restore();
      });
    });
  }

  /** Point a card's texture coordinates at one tile, and give it one soft upward light. */
  function dressCard(geometry, tile) {
    const { uv, normal } = geometry.attributes;
    for (let k = 0; k < uv.count; k++) {
      uv.setX(k, (tile + 0.01 + uv.getX(k) * 0.98) / Object.keys(SPRIGS).length);
      normal.setXYZ(k, 0, 1, 0);
    }
    return geometry;
  }

  /** Lay strips of twigs and leaves along the strandlines, following the ground. */
  function addLitter(parts) {
    for (const [i, height] of STRANDLINES.entries()) {
      const spots = [];
      for (let along = 9; along < 62; along += 0.75) {
        const wander = Math.sin(along * 0.8 + i * 2) * 0.22 + Math.sin(along * 0.29) * 0.25;
        const [x, z] = placeOn(along, height / 0.17 + wander);
        spots.push({ x, z, isBare: locate(x, z).bank > 0.05 || random() < (i ? 0.5 : 0.14) });
      }
      const width = i ? 0.4 : 0.55;
      spots.slice(1).forEach((end, k) => {
        const start = spots[k];
        const length = Math.hypot(end.x - start.x, end.z - start.z);
        if (end.isBare || length > 1.6) return;
        const [outX, outZ] = [
          ((end.z - start.z) / length) * width,
          (-(end.x - start.x) / length) * width,
        ];
        const geometry = new THREE.PlaneGeometry(1, 1);
        const { position, uv } = geometry.attributes;
        [
          [start, 1],
          [end, 1],
          [start, -1],
          [end, -1],
        ].forEach(([spot, side], corner) => {
          const [x, z] = [spot.x + outX * side, spot.z + outZ * side];
          position.setXYZ(corner, x, heightAt(x, z) + 0.03, z);
          uv.setXY(corner, ((k % 3) + (corner % 2)) / 3, side > 0 ? 1 : 0);
        });
        parts.push({ geometry: dressCard(geometry, SPRIGS.litter), color: 0xffffff });
      });
    }
  }

  /** Dot the upper shingle with isolated tufts of long grass and flat patches of weed. */
  function addTufts(parts) {
    const color = new THREE.Color();
    const grow = (tile, [x, z], size, tilts) => {
      const base = heightAt(x, z);
      const tint = color
        .setHSL(lerp(0.15, 0.24, random()), 0.4, lerp(0.42, 0.55, random()))
        .getHex();
      tilts.forEach((tilt, i) => {
        const card = new THREE.PlaneGeometry(size * 1.25, size)
          .translate(0, size * 0.47, 0)
          .rotateX(tilt)
          .rotateY((i / tilts.length) * Math.PI * (tilt ? 2 : 1) + random() * 0.4)
          .translate(x, base, z);
        parts.push({ geometry: dressCard(card, tile), color: tint });
      });
    };
    for (const [along, inland, size] of [
      [15.5, 5.2, 0.95],
      [17.2, 5.8, 1.15],
      [18, 5.1, 0.8],
      [23, 7, 0.7],
      [30.5, 6.4, 0.85],
      [41, 7.1, 0.75],
      [47.5, 6.2, 0.6],
    ])
      grow(SPRIGS.grass, placeOn(along, inland), size, [0, 0, 0]);
    for (let i = 0; i < 85; i++) {
      const spot = placeOn(8 + random() * 54, 4.4 + random() * 6);
      const { bank, body } = locate(...spot);
      if (bank < 0.97 && body > 0.6)
        grow(SPRIGS.weed, spot, 0.22 + random() * 0.3, [-1.25, -1.1, -1.3]);
    }
  }

  /** Grow sprays of twigs from the leaning willows, reaching outwards and drooping at all angles. */
  function addSprays(parts, sprays) {
    const upright = new THREE.Vector3(0, 1, 0);
    for (const { at, turn, size } of sprays)
      for (let card = 0; card < 2; card++) {
        const way = turn + (random() - 0.5) * 2.6;
        const direction = new THREE.Vector3(
          Math.sin(way),
          0.45 - random() * 1.5,
          Math.cos(way),
        ).normalize();
        const geometry = new THREE.PlaneGeometry(size * 0.8, size)
          .translate(0, size * 0.48, 0)
          .rotateY(random() * 6.28)
          .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(upright, direction))
          .translate(...at);
        parts.push({
          geometry: dressCard(geometry, SPRIGS.twigs),
          color: new THREE.Color().setHSL(0.17 + random() * 0.07, 0.3, 0.42 + random() * 0.16),
        });
      }
  }

  const [solids, sprigs] = [[], []];
  addSurface();
  addStones(solids);
  addDriftwood(solids);
  addRoots(solids);
  addSteps(solids);
  addSprays(sprigs, addLeaningWillows(solids));
  addLitter(sprigs);
  addTufts(sprigs);
  addMesh(
    "solids",
    mergeParts(solids),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 }),
  );
  addMesh(
    "sprigs",
    mergeParts(sprigs),
    util.lightBothSides(
      new THREE.MeshStandardMaterial({
        map: createSprigTexture(),
        vertexColors: true,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.95,
        envMapIntensity: 0.6,
      }),
    ),
  );
  return group;
};
