/*
 * River banks: dividing the edges of the water into walls, earth slopes and gaps, and building them. A bank, once traced, is an
 * object with the profile of its slopes (from world.BANK_PROFILES, or null if it is all walls), the level of its water, and
 * its steps.
 */
WeirPool.banks = (() => {
  const { world, util } = WeirPool;
  const { LEVELS } = world;
  const { settingsFor } = WeirPool.surfaceEffects;
  const { lerp, clamp, canvasTexture, mergeParts, boxAt } = util;
  const NOWHERE = { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
  /** Metres between a point on the water's edge and the point behind it that is tested for more water. */
  const LOOK_BEHIND = 1.2;

  /** Let two steps of earth bank that meet share an outward direction, or taper to nothing where the bank meets a wall or gap. */
  function joinSteps(step, next) {
    const [sumX, sumZ] = [step.outX + next.outX, step.outZ + next.outZ];
    const size = Math.hypot(sumX, sumZ);
    const isJoined = step.kind === "earth" && next.kind === "earth" && size > 0.2;
    step.end = next.start = isJoined ? [sumX / size, sumZ / size] : [0, 0];
  }

  /** Find which way round an outline runs, as 1 or -1. */
  const windingOf = (polygon) =>
    Math.sign(
      polygon.reduce(
        (sum, [x, z], i) =>
          sum + x * polygon[(i + 1) % polygon.length][1] - polygon[(i + 1) % polygon.length][0] * z,
        0,
      ),
    );

  /**
   * Divide a stretch of water's edge into short steps, deciding where it is walled, earth or open.
   * @param {number[][]} polygon The outline of the water, or of an island in it, as [x, z] pairs.
   * @param {object} [options] What is known about it.
   * @param {boolean} [options.isIsland] Whether the land is inside the outline.
   * @param {Array<{edge: number}>} [options.cuts] Edges where the outline is only cut off, not a bank, by the number of their first point.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} [options.limits] A rectangle whose sides cut the outline off too.
   * @param {(x: number, z: number) => boolean} [options.isWater] Whether a point is in any water. There is no bank between two waters.
   * @param {(i: number, x: number, z: number) => boolean} [options.isWalledAt] Whether an edge is walled, from its number and a point on it.
   * @param {(x: number, z: number) => boolean} [options.isOpenAt] Whether a point on the edge has something else for a bank, or none.
   * @param {(ax: number, az: number, bx: number, bz: number) => boolean} [options.isIntricate] Whether an edge must be cut finely.
   * @param {(x: number, z: number) => object} [options.describeStep] More to record about a step, from its middle, such as
   *   isBuiltElsewhere, which leaves its bank to be drawn by something else.
   * @returns {Array<{x0: number, z0: number, x1: number, z1: number, outX: number, outZ: number, start: number[], end: number[],
   *   kind: string, along: number, length: number}>} Steps, whose kind is "wall", "earth" or "open", with the direction towards
   *   land and the same at each end; those at the ends of an earth step are zero where the bank must taper into a wall or gap.
   */
  function traceBank(
    polygon,
    {
      isIsland = false,
      cuts = [],
      limits = NOWHERE,
      isWater = () => false,
      isWalledAt = () => false,
      isOpenAt = () => false,
      isIntricate = () => false,
      describeStep = () => ({}),
    } = {},
  ) {
    const landSide = windingOf(polygon) * (isIsland ? -1 : 1);
    const cutEdges = new Set(cuts.map(({ edge }) => edge));
    const isOnLimit = (x, z) =>
      x < limits.minX + 1 || x > limits.maxX - 1 || z < limits.minZ + 1 || z > limits.maxZ - 1;
    const steps = [];
    let along = 0;
    polygon.forEach(([ax, az], i) => {
      const [bx, bz] = polygon[(i + 1) % polygon.length];
      const length = Math.hypot(bx - ax, bz - az);
      if (length < 1e-3) return;
      const [outX, outZ] = [((bz - az) / length) * landSide, (-(bx - ax) / length) * landSide];
      const count = Math.max(1, Math.round(length / (isIntricate(ax, az, bx, bz) ? 0.3 : 4)));
      for (let s = 0; s < count; s++) {
        const [x0, z0, x1, z1] = [
          lerp(ax, bx, s / count),
          lerp(az, bz, s / count),
          lerp(ax, bx, (s + 1) / count),
          lerp(az, bz, (s + 1) / count),
        ];
        const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const isOpen =
          cutEdges.has(i) ||
          isOnLimit(mx, mz) ||
          isOpenAt(mx, mz) ||
          isWater(mx + outX * LOOK_BEHIND, mz + outZ * LOOK_BEHIND);
        const kind = isOpen ? "open" : isWalledAt(i, mx, mz) ? "wall" : "earth";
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
          ...describeStep(mx, mz),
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

  /**
   * Trace only the edges of a neighbouring water outline that touch a shared reach cut and join them to steps.
   * Allows a reach to join its bank slopes cleanly at a cut without tracing or loading the neighbouring reach's design.
   * @param {object[]} steps Steps of the reach being built.
   * @param {number[][]} neighbourOutline Water polygon of the neighbouring reach (or stub).
   * @param {object} options Cut and bank classification options.
   * @param {Array<{edge: number}>} [options.cuts] Cut edges on neighbourOutline.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} [options.limits] Optional bounding limits.
   * @param {(x: number, z: number) => boolean} options.isWater Water test covering the cut.
   * @param {(i: number, x: number, z: number) => boolean} [options.isWalledAt] Whether a boundary edge is walled.
   * @param {number[][]} options.cutPoints Two [x, z] endpoints of the shared cut.
   * @returns {object[]} The traced boundary steps from neighbourOutline (for seam slope outlines).
   */
  function joinAtCut(
    steps,
    neighbourOutline,
    { cuts = [], limits = NOWHERE, isWater, isWalledAt = () => false, cutPoints },
  ) {
    const landSide = windingOf(neighbourOutline);
    const cutEdges = new Set(cuts.map(({ edge }) => edge));
    const isOnLimit = (x, z) =>
      x < limits.minX + 1 || x > limits.maxX - 1 || z < limits.minZ + 1 || z > limits.maxZ - 1;
    const isNearCut = (x, z) => cutPoints.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 16);
    const boundarySteps = [];
    neighbourOutline.forEach(([ax, az], i) => {
      const [bx, bz] = neighbourOutline[(i + 1) % neighbourOutline.length];
      if (!isNearCut(ax, az) && !isNearCut(bx, bz)) return;
      const length = Math.hypot(bx - ax, bz - az);
      if (length < 1e-3) return;
      const [outX, outZ] = [((bz - az) / length) * landSide, (-(bx - ax) / length) * landSide];
      const count = Math.max(1, Math.round(length / 4));
      for (let s = 0; s < count; s++) {
        const [x0, z0, x1, z1] = [
          lerp(ax, bx, s / count),
          lerp(az, bz, s / count),
          lerp(ax, bx, (s + 1) / count),
          lerp(az, bz, (s + 1) / count),
        ];
        const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const isOpen =
          cutEdges.has(i) ||
          isOnLimit(mx, mz) ||
          isWater(mx + outX * LOOK_BEHIND, mz + outZ * LOOK_BEHIND);
        const kind = isOpen ? "open" : isWalledAt(i, mx, mz) ? "wall" : "earth";
        boundarySteps.push({
          x0,
          z0,
          x1,
          z1,
          outX,
          outZ,
          start: kind === "earth" ? [outX, outZ] : [0, 0],
          end: kind === "earth" ? [outX, outZ] : [0, 0],
          kind,
          along: 0,
          length: length / count,
        });
      }
    });
    for (let i = 0; i < boundarySteps.length; i++) {
      const step = boundarySteps[i];
      const next = boundarySteps.find(
        (other) => other !== step && Math.hypot(step.x1 - other.x0, step.z1 - other.z0) < 0.01,
      );
      if (next) joinSteps(step, next);
    }
    joinReaches(steps, boundarySteps);
    return boundarySteps;
  }

  /** Outline the ground that earth slopes take the place of, a piece for each step, to be erased from the painted ground. */
  function slopeOutlines(banks) {
    return banks
      .filter(({ profile }) => profile)
      .flatMap(({ profile, steps }) => {
        const [reach] = profile[0];
        return steps
          .filter(({ kind, isBuiltElsewhere }) => kind === "earth" && !isBuiltElsewhere)
          .map(({ x0, z0, x1, z1, start, end }) => [
            [x0, z0],
            [x1, z1],
            [x1 + end[0] * reach, z1 + end[1] * reach],
            [x0 + start[0] * reach, z0 + start[1] * reach],
          ]);
      });
  }

  /** Paint a tiling brick and stone river wall, dark and weedy towards the bottom. */
  function createWallTexture(chance) {
    return canvasTexture(
      512,
      256,
      (context) => {
        for (let row = 0; row < 16; row++) {
          for (let column = -1; column < 16; column++) {
            const damp = clamp((row - 8) / 5, 0, 1);
            const shade = lerp(150, 74, damp) + chance() * 30;
            context.fillStyle = `rgb(${shade},${shade * lerp(0.9, 1.0, damp)},${shade * lerp(0.76, 0.7, damp)})`;
            context.fillRect(column * 32 + (row % 2) * 16 + 1, row * 16 + 1, 30, 14);
          }
        }
      },
      { repeat: true },
    );
  }

  /** Share of the way down the picture of an earth slope at which the water's edge comes. */
  const WATERLINE = 0.76;

  /** Find how far down the picture of an earth slope a height comes, so that its wet mud is at the water's edge of any bank. */
  function shareDownSlope(y, profile, level) {
    const [top, bed] = [profile[0][1], profile[profile.length - 1][1]];
    return y > level
      ? ((top - y) / (top - level)) * WATERLINE
      : lerp(WATERLINE, 1, (level - y) / (level - bed));
  }

  /** Wet the foot of a painted earth slope unevenly with dark mud, and let turf hang raggedly over its top. */
  function paintMargins(context, w, h) {
    const chance = util.seededRandom(2203);
    /** Find how far up or down an edge strays at a point across the picture, from -1 to 1, the same at both sides of it. */
    const strayAt = (x, phase) =>
      [3, 7, 13].reduce(
        (sum, waves, i) =>
          sum + Math.sin((x / w) * Math.PI * 2 * waves + phase * (i + 1)) / (i + 1.6),
        0,
      ) / 1.4;
    for (let x = 0; x < w; x++) {
      const top = h * (WATERLINE - 0.22 + strayAt(x, 1.7) * 0.03 + (chance() - 0.5) * 0.02);
      const damp = context.createLinearGradient(0, top, 0, h * WATERLINE);
      damp.addColorStop(0, "rgba(38,33,21,0)");
      damp.addColorStop(0.35, "rgba(38,33,21,0.3)");
      damp.addColorStop(1, "rgba(38,33,21,0.62)");
      context.fillStyle = damp;
      context.fillRect(x, top, 1, h - top);
    }
    for (let blade = 0; blade < 700; blade++) {
      const x = chance() * w;
      const foot = h * (0.24 + strayAt(x, 4) * 0.09 + chance() * 0.1);
      const shade = 0.75 + chance() * 0.45;
      context.strokeStyle = `rgba(${104 * shade},${124 * shade},${60 * shade},0.45)`;
      context.lineWidth = 1 + chance();
      context.beginPath();
      context.moveTo(x, foot - h * (0.05 + chance() * 0.1));
      context.lineTo(x + (chance() - 0.5) * 5, foot);
      context.stroke();
    }
  }

  /** Paint a tiling earth slope, from grass at the top to mud at the bottom. */
  function createMudTexture(chance) {
    return canvasTexture(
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
          context.fillStyle = `rgba(${chance() < 0.5 ? "30,28,18" : "190,175,130"},${chance() * 0.25})`;
          context.fillRect(chance() * w, chance() * h, 2 + chance() * 7, 2 + chance() * 4);
        }
        paintMargins(context, w, h);
      },
      { repeat: true },
    );
  }

  /** Paint the pictures that banks are covered with. */
  const paintTextures = (chance) => ({
    wall: createWallTexture(chance),
    earth: createMudTexture(chance),
  });

  /**
   * Copy the pictures that banks are covered with, so that they can be posted to the Worker.
   * @param {{wall: THREE.Material, earth: THREE.Material}} materials From createMaterials.
   * @returns {{wall: ImageData, earth: ImageData}} The pictures, for restoreTextures.
   */
  function copyPictures({ wall, earth }) {
    const [wallPicture, earthPicture] = [wall, earth].map(({ map: { image } }) =>
      image.getContext("2d").getImageData(0, 0, image.width, image.height),
    );
    return { wall: wallPicture, earth: earthPicture };
  }

  /** Make textures again from pictures that copyPictures took. */
  function restoreTextures(pictures) {
    const [wall, earth] = [pictures.wall, pictures.earth].map((picture) =>
      canvasTexture(
        picture.width,
        picture.height,
        (context) => context.putImageData(picture, 0, 0),
        { repeat: true },
      ),
    );
    return { wall, earth };
  }

  /**
   * Create the materials that banks are built of, which any number of reaches can share.
   * @param {{wall: THREE.Texture, earth: THREE.Texture}} textures From paintTextures or restoreTextures.
   * @returns {{wall: THREE.Material, earth: THREE.Material, coping: THREE.Material}} The materials.
   */
  function createMaterials(textures) {
    const [wall, earth] = [
      [textures.wall, "brick"],
      [textures.earth, "earth"],
    ].map(([texture, kind]) => {
      const map = WeirPool.util.keepImage(texture);
      map.userData.shared = true;
      const material = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.95,
        side: THREE.DoubleSide,
        envMapIntensity: 0.5,
        ...settingsFor(kind),
      });
      material.userData.shared = true;
      return material;
    });
    const coping = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      ...settingsFor("plain"),
    });
    coping.userData.shared = true;
    return { wall, earth, coping };
  }

  /** Append one strip of quads between matching rows of points. */
  function addStrip(target, rows, us, vs) {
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
  }

  /** Build one coping stone between two points on the wall top. */
  function copingStone({ x0, z0, x1, z1 }) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    return boxAt(
      0.55,
      0.2,
      length + 0.1,
      (x0 + x1) / 2,
      LEVELS.ground + 0.08,
      (z0 + z1) / 2,
      Math.atan2(x1 - x0, z1 - z0),
    );
  }

  /** Build a mesh from strips of quads. */
  function createStripMesh({ positions, uvs, indices }, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Build walls and sloping earth along banks.
   * @param {Array<{profile: number[][], level: number, steps: object[]}>} banks The banks, traced by traceBank.
   * @param {object} materials From createMaterials.
   * @returns {THREE.Mesh[]} Meshes of the walls, the earth and the walls' coping, leaving out any that there is none of.
   */
  function createMeshes(banks, materials) {
    const emptyStrips = () => ({ positions: [], uvs: [], indices: [] });
    const [walls, earth, coping] = [emptyStrips(), emptyStrips(), []];
    for (const { profile, level, steps } of banks) {
      for (const step of steps) {
        const { x0, z0, x1, z1, start, end, kind, along, length, isBuiltElsewhere } = step;
        if (isBuiltElsewhere) continue;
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
          coping.push({ geometry: copingStone(step), color: 0xb5afa0 });
        } else if (kind === "earth") {
          const rows = profile.map(([out, y]) => [
            [x0 + start[0] * out, y, z0 + start[1] * out],
            [x1 + end[0] * out, y, z1 + end[1] * out],
          ]);
          addStrip(
            earth,
            rows,
            us,
            profile.map(([, y]) => 1 - shareDownSlope(y, profile, level)),
          );
        }
      }
    }
    const meshes = [];
    if (walls.indices.length) meshes.push(createStripMesh(walls, materials.wall));
    if (earth.indices.length) meshes.push(createStripMesh(earth, materials.earth));
    if (coping.length) meshes.push(new THREE.Mesh(mergeParts(coping), materials.coping));
    return meshes;
  }

  return {
    traceBank,
    joinReaches,
    joinAtCut,
    slopeOutlines,
    paintTextures,
    copyPictures,
    restoreTextures,
    createMaterials,
    createMeshes,
  };
})();
