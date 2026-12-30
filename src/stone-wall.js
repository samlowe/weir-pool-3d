/*
 * Old river walls of rough stone: uneven courses that bulge a little, stained by the damp and green towards the water, under worn coping
 * stones with grass in their joints and ivy trailing over them. How dark, mossy and overgrown one is depends on where it stands.
 */
WeirPool.stoneWall = (() => {
  const { util, world } = WeirPool;
  const { settingsFor } = WeirPool.surfaceEffects;
  const { lerp, clamp, smoothstep } = util;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  /** Metres that one repeat of the stonework covers, along and up. */
  const TILE = [5.2, 3.9];
  const FOOT = TIDAL - 1.1;
  const COLUMN = 0.5;
  const ROWS = 8;
  const LEAVES = [0x4f6a2c, 0x3c5524, 0x65803a, 0x77793a, 0x2f4620, 0x8a8445];
  const COPING = [0xa79f8b, 0x989080, 0xb3aa93, 0x8b8671, 0x9f957c];

  /** Pick a steady random number from 0 to 1 for a whole-numbered place. */
  function chanceAt(i, j) {
    const wave = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return wave - Math.floor(wave);
  }

  /** Read a smooth field of noise from 0 to 1, whose lumps are about one unit across. */
  function noise(x, y) {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [s, t] = [smoothstep(0, 1, x - i), smoothstep(0, 1, y - j)];
    return lerp(
      lerp(chanceAt(i, j), chanceAt(i + 1, j), s),
      lerp(chanceAt(i, j + 1), chanceAt(i + 1, j + 1), s),
      t,
    );
  }

  /** Divide a length into uneven parts of about a given size, as the place of each join from 0 to the length. */
  function divide(length, size, random) {
    const parts = Array.from({ length: Math.round(length / size) }, () => 0.55 + random() * 0.9);
    const total = parts.reduce((sum, part) => sum + part, 0);
    let place = 0;
    return [0, ...parts.map((part) => (place += (part / total) * length))];
  }

  /** Paint one stone with rough edges, its own tone, a lit top and shaded foot, and pits in its face. */
  function paintStone(context, [x0, x1, y0, y1], random) {
    const tone = 128 + random() * 84;
    const warmth = random();
    const [w, h] = [x1 - x0, y1 - y0];
    const wobble = () => (random() - 0.5) * 3.4;
    const cut = Math.min(w, h) * 0.2;
    const outline = [
      [x0 + cut, y0],
      [x0 + w / 2, y0],
      [x1 - cut, y0],
      [x1, y0 + cut],
      [x1, y1 - cut],
      [x1 - cut, y1],
      [x0 + w / 2, y1],
      [x0 + cut, y1],
      [x0, y1 - cut],
      [x0, y0 + cut],
    ].map(([x, y]) => [x + wobble(), y + wobble()]);
    context.fillStyle = `rgb(${tone},${tone * lerp(0.96, 0.88, warmth)},${tone * lerp(0.86, 0.68, warmth)})`;
    context.beginPath();
    for (const [x, y] of outline) context.lineTo(x, y);
    context.fill();
    context.fillStyle = "rgba(255,246,220,0.2)";
    context.fillRect(x0 + cut, y0 + 1, w - 2 * cut, 2);
    context.fillStyle = "rgba(40,32,20,0.26)";
    context.fillRect(x0 + cut, y1 - 3, w - 2 * cut, 2.5);
    for (let i = 0; i < (w * h) / 60; i++) {
      context.fillStyle = random() < 0.6 ? "rgba(60,48,30,0.2)" : "rgba(255,248,225,0.18)";
      context.fillRect(x0 + random() * w, y0 + random() * h, 1 + random() * 4, 1 + random() * 2.5);
    }
  }

  /** Paint a tile of rough courses, whose stones run over its sides so that it repeats without a seam. */
  function createTexture(random) {
    return util.canvasTexture(
      512,
      512,
      (context, w, h) => {
        context.fillStyle = "#544a39";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 2500; i++) {
          context.fillStyle = random() < 0.5 ? "rgba(40,34,24,0.3)" : "rgba(170,155,120,0.25)";
          context.fillRect(random() * w, random() * h, 3, 2);
        }
        const courses = divide(h, 29, random);
        for (let row = 1; row < courses.length; row++) {
          const joints = divide(w, 48, random);
          const shift = random() * w;
          for (let i = 1; i < joints.length; i++) {
            const [x0, x1] = [joints[i - 1] + shift + 2, joints[i] + shift - 2];
            const drop = random() * 3;
            const seed = Math.floor(random() * 1e6);
            for (const lap of [0, -w])
              paintStone(
                context,
                [x0 + lap, x1 + lap, courses[row - 1] + 1 + drop, courses[row] - 2],
                util.seededRandom(seed),
              );
          }
        }
      },
      { repeat: true },
    );
  }

  /** Tint the wall at a place along it and a height: pale and streaked above, brown and then green with weed towards the water. */
  function tintAt(x, z, y, { tint, isMossyAt }) {
    const along = x + z;
    const patch = noise(along / 3.1, y / 1.4 + 9);
    const streak = noise(along * 1.7, 3) ** 2 * smoothstep(0.6, GROUND, y);
    const tone = lerp(0.58, 1, patch) * (1 - streak * 0.5);
    const moss = clamp(
      (noise(along / 2.3 + 40, y / 1.1) - (isMossyAt(x, z) ? 0.34 : 0.62)) * 2.2,
      0,
      0.75,
    );
    const damp = 1 - smoothstep(0.35, 1 + noise(along / 1.3, 17) * 0.8, y - TIDAL);
    return [
      [0.56, 0.42],
      [0.62, 0.47],
      [0.42, 0.28],
    ].map(([mossy, wet], k) => tint[k] * lerp(lerp(tone, tone * mossy, moss), wet * tone, damp));
  }

  /** Tell how far the face stands out at a place, so that it bulges and leans like an old one. */
  const bulgeAt = (x, z, y) =>
    0.13 * noise((x + z) / 1.9, y / 0.8) + 0.05 * noise((x - z) * 1.3, y * 2.5);

  /** Find whether a step of the wall runs straight on into another at one of its ends. */
  function isStraightOn(steps, step, [x, z]) {
    return steps.some(
      (other) =>
        other !== step &&
        other.outX * step.outX + other.outZ * step.outZ > 0.97 &&
        [
          [other.x0, other.z0],
          [other.x1, other.z1],
        ].some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 0.05),
    );
  }

  /** Build the face of the wall as a grid that bulges, held to its line where it turns a corner. */
  function faceMesh(steps, look, random) {
    const [positions, uvs, colors, indices] = [[], [], [], []];
    for (const step of steps) {
      const { x0, z0, x1, z1, outX, outZ, length, along } = step;
      const columns = Math.max(1, Math.round(length / COLUMN));
      const isHeld = [!isStraightOn(steps, step, [x0, z0]), !isStraightOn(steps, step, [x1, z1])];
      const base = positions.length / 3;
      for (let i = 0; i <= columns; i++) {
        const share = i / columns;
        const isFixed = (i === 0 && isHeld[0]) || (i === columns && isHeld[1]);
        for (let row = 0; row <= ROWS; row++) {
          const y = lerp(FOOT, GROUND, row / ROWS);
          const [x, z] = [lerp(x0, x1, share), lerp(z0, z1, share)];
          const bulge = isFixed ? 0 : bulgeAt(x, z, y);
          positions.push(x - outX * bulge, y, z - outZ * bulge);
          uvs.push((along + share * length) / TILE[0], (y - FOOT) / TILE[1]);
          colors.push(...tintAt(x, z, y, look));
          if (!i || !row) continue;
          const corner = base + i * (ROWS + 1) + row;
          const [below, before] = [corner - 1, corner - ROWS - 1];
          indices.push(before - 1, below, corner, before - 1, corner, before);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        map: createTexture(random),
        vertexColors: true,
        roughness: 0.96,
        side: THREE.DoubleSide,
        envMapIntensity: 0.5,
        ...settingsFor("stone"),
      }),
    );
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Darken a colour by a share for each of its parts. */
  const tinted = (color, tint) =>
    new THREE.Color(color).multiply(new THREE.Color(...tint)).getHex();

  /** Lay worn coping stones of uneven lengths along a step of the wall, none quite level or in line. */
  function copingParts({ x0, z0, x1, z1, length }, tint, random) {
    const angle = Math.atan2(x1 - x0, z1 - z0);
    const joins = divide(length, 1.05, random);
    return joins.slice(1).map((to, i) => {
      const middle = (joins[i] + to) / 2 / length;
      return {
        geometry: util.boxAt(
          0.56 + random() * 0.08,
          0.2,
          to - joins[i] - 0.015,
          lerp(x0, x1, middle),
          GROUND + 0.065 + random() * 0.025,
          lerp(z0, z1, middle),
          angle + (random() - 0.5) * 0.02,
        ),
        color: tinted(COPING[Math.floor(random() * COPING.length)], tint),
      };
    });
  }

  /** Gather triangles by colour, to be turned into parts together. */
  function createLeafPile() {
    const pile = new Map(LEAVES.map((color) => [color, []]));
    return {
      add: (color, ...corners) => pile.get(color).push(...corners.flat()),
      parts: () =>
        [...pile]
          .filter(([, positions]) => positions.length)
          .map(([color, positions]) => {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
            geometry.computeVertexNormals();
            return { geometry, color };
          }),
    };
  }

  /** Trail ivy over the coping and down the face, thinning towards its ragged lower edge. */
  function trailIvy(pile, { x0, z0, x1, z1, outX, outZ, length }, ivyAt, random) {
    const [dx, dz] = [(x1 - x0) / length, (z1 - z0) / length];
    for (let i = 0; i < length * 190; i++) {
      const along = random() * length;
      const [x, z] = [x0 + dx * along, z0 + dz * along];
      const cover = noise((x + z) / 2.4, 71) + ivyAt(x, z) - 1;
      if (cover <= 0) continue;
      const hang = (cover * 2.3 + 0.12) * (0.55 + noise((x + z) * 2.1, 5) * 0.9);
      const down = random() ** 1.5 * hang - 0.16;
      const y = GROUND - down;
      const off = down < 0.05 ? 0.3 - random() * 0.5 : 0.17 + random() * 0.16;
      const size = 0.045 + random() * 0.06;
      const turn = (random() - 0.5) * 1.3;
      /** Find a corner of the leaf by metres along the wall and up it, tilted to catch the light. */
      const corner = (s, up) => [
        x - outX * (off - up * 0.55 + s * turn) + dx * s,
        y + up,
        z - outZ * (off - up * 0.55 + s * turn) + dz * s,
      ];
      const [left, right] = [corner(-size, size * 0.3), corner(size, size * 0.3)];
      const color = LEAVES[Math.floor(random() ** 1.4 * LEAVES.length)];
      pile.add(color, corner(0, -size), right, left, left, right, corner(0, size));
    }
  }

  /** Grow tufts of grass along the back of the coping and out of its joints. */
  function growTufts(pile, { x0, z0, x1, z1, outX, outZ, length }, random) {
    const [dx, dz] = [(x1 - x0) / length, (z1 - z0) / length];
    for (let i = 0; i < length * 0.9; i++) {
      const along = random() * length;
      const inland = random() < 0.7 ? 0.32 : -0.29;
      const [x, z] = [x0 + dx * along + outX * inland, z0 + dz * along + outZ * inland];
      if (noise((x + z) / 3, 23) < 0.42) continue;
      const foot = inland > 0 ? GROUND + 0.03 : GROUND - 0.1;
      const blades = 5 + Math.floor(random() * 6);
      for (let b = 0; b < blades; b++) {
        const [bx, bz] = [x + (random() - 0.5) * 0.3 * dx, z + (random() - 0.5) * 0.3 * dz];
        const [leanX, leanZ] = [(random() - 0.5) * 0.22, (random() - 0.5) * 0.22];
        pile.add(
          LEAVES[random() < 0.5 ? 2 : 5],
          [bx - dx * 0.02, foot, bz - dz * 0.02],
          [bx + dx * 0.02, foot, bz + dz * 0.02],
          [bx + leanX, foot + 0.16 + random() * 0.24, bz + leanZ],
        );
      }
    }
  }

  /**
   * Build the walls among some steps of a river's banks.
   * @param {object[]} steps Steps from WeirPool.banks.traceBank, of which only those that are walls are built.
   * @param {object} look How this wall looks.
   * @param {string} look.name What to name the meshes after.
   * @param {number} look.seed What chance goes by.
   * @param {number[]} [look.tint] How much of the stone's red, green and blue to keep, from 0 to 1.
   * @param {(x: number, z: number) => boolean} [look.isMossyAt] Whether the wall is mossy at a place.
   * @param {(x: number, z: number) => number} [look.ivyAt] How much ivy there is at a place, from 0 for none to 1 for all over.
   * @returns {THREE.Mesh[]} The face of the wall, its coping, and what grows on it; nothing if none of the steps are walls.
   */
  function build(steps, { name, seed, tint = [1, 1, 1], isMossyAt = () => true, ivyAt = () => 0 }) {
    const walls = steps.filter(({ kind }) => kind === "wall");
    if (!walls.length) return [];
    const random = util.seededRandom(seed);
    const pile = createLeafPile();
    for (const step of walls) {
      trailIvy(pile, step, ivyAt, random);
      growTufts(pile, step, random);
    }
    const coping = new THREE.Mesh(
      util.mergeParts(walls.flatMap((step) => copingParts(step, tint, random))),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
        ...settingsFor("plain"),
      }),
    );
    const face = faceMesh(walls, { tint, isMossyAt }, random);
    const meshes = [face, coping];
    const leaves = pile.parts();
    if (leaves.length)
      meshes.push(
        new THREE.Mesh(
          util.mergeParts(leaves),
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 1,
            side: THREE.DoubleSide,
          }),
        ),
      );
    ["face", "coping", "growth"].slice(0, meshes.length).forEach((part, i) => {
      meshes[i].name = `${name}-${part}`;
      meshes[i].receiveShadow = true;
    });
    coping.castShadow = true;
    return meshes;
  }

  return { build, divide };
})();
