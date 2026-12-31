/*
 * Builds the world without drawing it, and compares it with a baseline saved earlier. It only uses what the game's own
 * scripts share, so it goes on working as their insides change. See docs/plans/done/tiled-world.md.
 *
 * A snapshot holds sections by name, each of a type that decides how it is compared:
 * - "text": short values by label, shown in full where they differ
 * - "hashes": hashes by label, usually of an 80 m block of the map, so that a difference can be found
 * - "numbers": rows of numbers, exactly as 32-bit floats, to tell how far off they are
 * - "ground": colours of the painted ground, compared with some tolerance
 */
window.worldCheck = (() => {
  /** The map as it was before it was cut into tiles, in metres. */
  const MAP = { minX: -760, maxX: 420, minZ: -860, maxZ: 420 };
  /** How far past the downstream edge clearance is compared. */
  const BEYOND_Z = -1000;
  /** About the locks, where the look of the surface depends on their gates. */
  const LOCKS = { minX: -460, maxX: -230, minZ: -300, maxZ: -90 };
  const BLOCK = 80;
  /** River flows to compare the current at, in cumecs. */
  const FLOWS = [5, 300];
  /** Samples of the ground are taken at the middle of its half-metre pixels. */
  const GROUND = { step: 4, inset: 0.25, tolerance: 3 };
  /** Where a sample of the ground came from. */
  const SOURCE = { none: 0, painted: 1, plain: 2 };
  const NOT_NEEDED = ["src/usage.js", "src/resume.js", "src/main.js"];
  const MOST_LISTED = 6;

  /** The handling of each craft as given in src/river-traffic.js, as far as its routes depend on it. */
  const CRAFT = {
    eight: {
      halfLength: 9,
      halfWidth: 3.8,
      bankMargin: 2.2,
      cruise: 4.5,
      acceleration: 0.35,
      braking: 0.9,
      turnRate: 0.12,
    },
    scull: {
      halfLength: 4.1,
      halfWidth: 2.8,
      cruise: 3.5,
      acceleration: 0.4,
      braking: 0.9,
      turnRate: 0.25,
    },
    coach: {
      halfLength: 2.6,
      halfWidth: 1.1,
      cruise: 4.5,
      acceleration: 0.8,
      braking: 1.2,
      turnRate: 0.6,
    },
    paddleboarder: {
      halfLength: 1.6,
      halfWidth: 0.9,
      cruise: 1.2,
      acceleration: 0.3,
      braking: 0.6,
      turnRate: 0.8,
    },
    belle: {
      halfLength: 12.5,
      halfWidth: 3,
      cruise: 2.5,
      acceleration: 0.15,
      braking: 0.35,
      turnRate: 0.075,
    },
  };

  /** Load a script and wait until it has run. */
  const loadScript = (source) =>
    new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `../${source}`;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Could not load ${source}`));
      document.head.append(script);
    });

  /** Load the scripts that index.html lists, plus all lazy-loaded reach scripts and bakes for a full-river check. */
  async function loadGame() {
    if (!location.protocol.startsWith("http"))
      throw new Error("This page must be served over http, not opened as a file.");
    const page = await (await fetch("../index.html")).text();
    const sources = [
      ...new DOMParser().parseFromString(page, "text/html").querySelectorAll("script[src]"),
    ].map((script) => script.getAttribute("src"));
    const isLocal = (source) => !/^(\w+:)?\/\//.test(source);
    const loaded = new Set();
    const loadOnce = async (source) => {
      if (loaded.has(source)) return;
      loaded.add(source);
      await loadScript(source);
    };
    for (const source of sources)
      if (isLocal(source) && !NOT_NEEDED.includes(source)) await loadOnce(source);
    if (WeirPool.bakedFields) WeirPool.bakedFields.keepRaw = true;
    for (const source of WeirPool.SHARED_SCENERY_SCRIPTS ?? []) await loadOnce(source);
    for (const entry of Object.values(WeirPool.REACH_MANIFEST ?? {})) {
      if (entry.bakedField) await loadOnce(entry.bakedField);
      for (const source of [...entry.deps, ...entry.scripts, ...(entry.mainThreadActors ?? [])])
        await loadOnce(source);
    }
    for (const { id } of WeirPool.reaches.all()) {
      WeirPool.world.ensureReach?.(id);
      WeirPool.util.finishSteps(WeirPool.riverFlow.ensureReach?.(id) ?? (function* () {})());
      WeirPool.world.setReachSimulated?.(id, true);
    }
  }

  const loading = loadGame();

  /** Start a 64-bit hash of numbers, each taken as a 32-bit float. Minus zero counts as zero. */
  function createHash() {
    const float = new Float32Array(1);
    const bits = new Uint32Array(float.buffer);
    let [a, b] = [0xdeadbeef, 0x41c6ce57];
    const hash = {
      add(value) {
        float[0] = value + 0;
        a = Math.imul(a ^ bits[0], 2654435761);
        b = Math.imul(b ^ bits[0], 1597334677);
        a ^= a >>> 15;
        b ^= b >>> 13;
        return hash;
      },
      addAll(values) {
        for (const value of values) hash.add(value);
        return hash;
      },
      /** Finish mixing, and give the hash as two whole numbers. */
      words() {
        const mix = (x, y) => {
          const mixed = Math.imul(x ^ (x >>> 16), 2246822507);
          return (mixed ^ Math.imul(y ^ (y >>> 13), 3266489909)) >>> 0;
        };
        return [mix(a, b), mix(b, a)];
      },
      text: () => toText(hash.words()),
    };
    return hash;
  }

  /** Write the two whole numbers of a hash as text. */
  const toText = (words) => words.map((word) => word.toString(16).padStart(8, "0")).join("");

  /** Name the block of the map that holds a position. */
  const blockAt = (x, z) =>
    [
      MAP.minX + Math.floor((x - MAP.minX) / BLOCK) * BLOCK,
      MAP.minZ + Math.floor((z - MAP.minZ) / BLOCK) * BLOCK,
    ].join(", ");

  /** Write an array's bytes as text. */
  function toBase64(array) {
    const bytes = new Uint8Array(array.buffer);
    let text = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  }

  /** Read back bytes written as text. */
  const fromBase64 = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

  /**
   * Hash what is found at the middle of every cell of the map, block by block.
   * @param {number} cell Size of a cell in metres, which must divide a block.
   * @param {(x: number, z: number) => number[]} sampleAt Gives the numbers to hash at a position.
   */
  function hashMap(cell, sampleAt) {
    const hashes = {};
    for (let west = MAP.minX; west < MAP.maxX; west += BLOCK)
      for (let north = MAP.minZ; north < MAP.maxZ; north += BLOCK) {
        const hash = createHash();
        for (let z = north + cell / 2; z < Math.min(north + BLOCK, MAP.maxZ); z += cell)
          for (let x = west + cell / 2; x < Math.min(west + BLOCK, MAP.maxX); x += cell)
            hash.addAll(sampleAt(x, z));
        hashes[blockAt(west, north)] = hash.text();
      }
    return { type: "hashes", labels: "blocks from", hashes };
  }

  /** Keep rows of numbers exactly. */
  function keepNumbers(rows, width, grid = null) {
    const values = new Float32Array(rows.length * width);
    rows.forEach((row, i) => values.set(row, i * width));
    return { type: "numbers", width, grid, values: toBase64(values) };
  }

  /** Keep what is found at regular steps over a rectangle, starting from its north-west corner. */
  function keepSamples({ minX, maxX, minZ, maxZ }, step, sampleAt) {
    const columns = Math.floor((maxX - minX) / step) + 1;
    const count = columns * (Math.floor((maxZ - minZ) / step) + 1);
    const grid = { minX, minZ, step, columns };
    const rows = Array.from({ length: count }, (_, i) => {
      const { x, z } = gridPosition(grid, i);
      return sampleAt(x, z);
    });
    return keepNumbers(rows, rows[0].length, grid);
  }

  /** Find the map position of a sample from its number. */
  const gridPosition = ({ minX, minZ, step, columns }, i) => ({
    x: minX + (i % columns) * step,
    z: minZ + Math.floor(i / columns) * step,
  });

  /** Clearance, its direction, and the distance used for the look of the surface. */
  function describeClearance() {
    const { world } = WeirPool;
    const clearanceAt = (x, z) => [world.clearance(x, z)];
    const directionAt = (x, z) => {
      const direction = world.clearanceDirection(x, z);
      return [direction.x, direction.z];
    };
    const surfaceAt = (x, z) => [world.surfaceRoom(x, z)];
    return {
      "Clearance, every cell": hashMap(1, clearanceAt),
      "Clearance, between cells": keepSamples(MAP, 7.3, clearanceAt),
      "Clearance, past the downstream edge": keepSamples(
        { ...MAP, minZ: BEYOND_Z, maxZ: MAP.minZ + 5 },
        3.7,
        clearanceAt,
      ),
      "Direction of clearance": keepSamples({ ...MAP, minZ: BEYOND_Z }, 9.1, directionAt),
      "Surface room": keepSamples(MAP, 8.3, surfaceAt),
      "Surface room about the locks": keepSamples(LOCKS, 1.7, surfaceAt),
    };
  }

  /** The current and the height of the waves at each flow, leaving the flow as it was found. */
  function describeFlow() {
    const { riverFlow, reaches, util } = WeirPool;
    if (riverFlow.solveDownTo) util.finishSteps(riverFlow.solveDownTo(reaches.all().at(-1).id));
    const currentAt = (x, z) => {
      const current = riverFlow.currentAt(x, z);
      return [current.x, current.z];
    };
    const chopAt = (x, z) => [riverFlow.chopAt(x, z)];
    const usual = riverFlow.cumecs();
    const sections = {};
    for (const flow of FLOWS) {
      riverFlow.setCumecs(flow);
      sections[`Current at ${flow} cumecs`] = hashMap(2, currentAt);
      sections[`Current at ${flow} cumecs, between cells`] = keepSamples(MAP, 10.7, currentAt);
      sections[`Chop at ${flow} cumecs`] = hashMap(2, chopAt);
      sections[`Chop at ${flow} cumecs, between cells`] = keepSamples(MAP, 10.7, chopAt);
    }
    riverFlow.setCumecs(usual);
    return sections;
  }

  /** Hash a geometry's shape, to tell models apart. */
  const hashShape = ({ attributes: { position } }) => createHash().addAll(position.array).text();

  /** Tell whether a mesh is a piece of the ground: flat, and at ground level. */
  function isGround(mesh) {
    if (mesh.isInstancedMesh) return false;
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++)
      if (Math.abs(position.getY(i) - WeirPool.world.LEVELS.ground) > 1e-4) return false;
    return true;
  }

  /** List the meshes in a group, placed in the world. */
  function listMeshes(group) {
    const meshes = [];
    group.updateMatrixWorld(true);
    group.traverse((object) => object.isMesh && meshes.push(object));
    return meshes;
  }

  /**
   * Hash every instance of the instanced meshes by block, and count them by model, however they are shared out among meshes.
   * @returns {{counts: Object<string, number>, hashes: Object<string, string>}} Counts, and hashes by block.
   */
  function hashInstances(meshes) {
    const counts = {};
    const blocks = {};
    const matrix = new THREE.Matrix4();
    const shapes = new Map();
    for (const mesh of meshes) {
      const { geometry, instanceColor } = mesh;
      if (!shapes.has(geometry)) shapes.set(geometry, hashShape(geometry));
      const shape = shapes.get(geometry);
      const model = `${geometry.attributes.position.count} vertices (${shape})`;
      counts[model] = (counts[model] ?? 0) + mesh.count;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const { elements } = matrix.premultiply(mesh.matrixWorld);
        const color = instanceColor ? instanceColor.array.subarray(i * 3, i * 3 + 3) : [];
        const text = shape + createHash().addAll(elements).addAll(color).text();
        (blocks[blockAt(elements[12], elements[14])] ??= []).push({
          x: elements[12],
          z: elements[14],
          text,
        });
      }
    }
    const inOrder = (a, b) => a.x - b.x || a.z - b.z || (a.text < b.text ? -1 : 1);
    const hashes = {};
    for (const [block, found] of Object.entries(blocks)) {
      const hash = createHash();
      for (const { text } of found.sort(inOrder))
        for (const letter of text) hash.add(letter.charCodeAt(0));
      hashes[block] = `${hash.text()} (${found.length})`;
    }
    return { counts, hashes };
  }

  /**
   * Hash the triangles of plain meshes by block, however they are shared out among meshes and in whatever order. Each has
   * its corners, normals, texture positions and colours.
   */
  function hashTriangles(meshes) {
    const blocks = {};
    const point = new THREE.Vector3();
    for (const { geometry, material, matrixWorld } of meshes) {
      const { index, attributes } = geometry;
      const { position, normal, uv, color } = attributes;
      const count = (index ?? position).count;
      const tint = material.color?.getHex() ?? 0;
      for (let start = 0; start < count; start += 3) {
        const hash = createHash().add(tint);
        let [middleX, middleZ] = [0, 0];
        for (let i = start; i < start + 3; i++) {
          const vertex = index ? index.array[i] : i;
          point.fromBufferAttribute(position, vertex).applyMatrix4(matrixWorld);
          hash.add(point.x).add(point.y).add(point.z);
          middleX += point.x / 3;
          middleZ += point.z / 3;
          for (const attribute of [normal, uv, color])
            for (let k = 0; k < (attribute?.itemSize ?? 0); k++)
              hash.add(attribute.array[vertex * attribute.itemSize + k]);
        }
        const block = (blocks[blockAt(middleX, middleZ)] ??= { words: [0, 0], count: 0 });
        block.words = hash.words().map((word, i) => (word + block.words[i]) >>> 0);
        block.count++;
      }
    }
    return Object.fromEntries(
      Object.entries(blocks).map(([block, { words, count }]) => [
        block,
        `${toText(words)} (${count} triangles)`,
      ]),
    );
  }

  const byBlock = (hashes) => ({ type: "hashes", labels: "blocks from", hashes });

  /** Everything the landscape is made of: plants, the painted ground, and the banks and walls. */
  function describeLandscape() {
    const meshes = listMeshes(WeirPool.createLandscape({ isBatched: false }));
    const plants = hashInstances(meshes.filter((mesh) => mesh.isInstancedMesh));
    const solid = meshes.filter((mesh) => !mesh.isInstancedMesh);
    return {
      "Plants of each kind": { type: "text", values: plants.counts },
      Plants: byBlock(plants.hashes),
      Banks: byBlock(hashTriangles(solid.filter((mesh) => !isGround(mesh)))),
      Ground: keepGround(createGroundSampler(solid.filter(isGround))),
    };
  }

  /** The built structures, and the boats moored among them. */
  function describeStructures() {
    const meshes = listMeshes(WeirPool.createStructures().group);
    const instances = hashInstances(meshes.filter((mesh) => mesh.isInstancedMesh));
    const { mooredBoats, mooredNarrowboats } = WeirPool.world;
    const boats = [...mooredBoats, ...mooredNarrowboats].map((boat, i) => [
      `boat ${i + 1}`,
      Object.entries(boat)
        .map(([name, value]) => `${name} ${value}`)
        .join(", "),
    ]);
    return {
      Structures: byBlock(hashTriangles(meshes.filter((mesh) => !mesh.isInstancedMesh))),
      "Repeated models among structures": { type: "text", values: instances.counts },
      "Moored boats and repeated models": byBlock(instances.hashes),
      "Moored boats": { type: "text", values: Object.fromEntries(boats) },
    };
  }

  /** The routes of the other craft, the autopilot's course and the places in the menu. */
  function describeRoutes() {
    const { rowing, paddling, turning, lock } = WeirPool.createRiverRoutes();
    const routes = {
      "eight's laps": rowing("eight", CRAFT.eight),
      "coach's laps": rowing("eight", CRAFT.coach),
      "sculler's laps": rowing("scull", CRAFT.scull),
      "paddle on the left bank": paddling(-1, CRAFT.paddleboarder),
      "paddle on the right bank": paddling(1, CRAFT.paddleboarder),
      "Belle turning": turning(CRAFT.belle),
      "Belle into the lock": lock(true, CRAFT.belle),
      "Belle out of the lock": lock(false, CRAFT.belle),
    };
    const sections = {};
    const facts = {};
    for (const [name, route] of Object.entries(routes)) {
      const { x, z, heading, starboard, port, speed, ...others } = route;
      const columns = [x, z, heading, starboard, port, speed];
      sections[`Route: ${name}`] = keepNumbers(
        Array.from(x, (_, i) => columns.map((column) => column[i])),
        columns.length,
      );
      for (const [fact, value] of Object.entries(others)) facts[`${name}, ${fact}`] = String(value);
    }
    const dynamics = WeirPool.createDynamics();
    const places = WeirPool.createPlaces(dynamics.start).PLACES.map(({ id, x, z, heading }) => [
      id,
      `x ${x}, z ${z}, heading ${heading}`,
    ]);
    return {
      ...sections,
      "Facts about the routes": { type: "text", values: facts },
      "Autopilot's course": keepNumbers(
        dynamics.route.map(({ x, z }) => [x, z]),
        2,
      ),
      Places: { type: "text", values: Object.fromEntries(places) },
    };
  }

  /** List the triangles of a ground mesh, seen from above, each with its corners' positions and texture positions. */
  function flattenTriangles({ geometry: { index, attributes }, matrixWorld }) {
    const { position, uv } = attributes;
    const point = new THREE.Vector3();
    const corners = Array.from({ length: (index ?? position).count }, (_, i) => {
      const vertex = index ? index.array[i] : i;
      point.fromBufferAttribute(position, vertex).applyMatrix4(matrixWorld);
      return { x: point.x, z: point.z, u: uv?.getX(vertex) ?? 0, v: uv?.getY(vertex) ?? 0 };
    });
    return Array.from({ length: corners.length / 3 }, (_, i) => corners.slice(i * 3, i * 3 + 3));
  }

  /** Find the texture position at a point of a triangle, or null if the point is outside it. */
  function textureAt([a, b, c], x, z) {
    const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    if (!area) return null;
    const shareB = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
    const shareC = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
    const shareA = 1 - shareB - shareC;
    if (Math.min(shareA, shareB, shareC) < -1e-9) return null;
    return new THREE.Vector2(
      a.u * shareA + b.u * shareB + c.u * shareC,
      a.v * shareA + b.v * shareB + c.v * shareC,
    );
  }

  /** Read a texture's canvas into a function giving the red, green, blue and alpha of the pixel at a texture position. */
  function createPixelReader(texture) {
    const { width, height } = texture.image;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(texture.image, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    texture.updateMatrix();
    return (at) => {
      texture.transformUv(at);
      const column = Math.min(width - 1, Math.floor(at.x * width));
      const row = Math.min(height - 1, Math.floor(at.y * height));
      const pixel = (row * width + column) * 4;
      return data.subarray(pixel, pixel + 4);
    };
  }

  /**
   * Prepare to sample the ground, however it is cut up. Painted pieces are looked through before plain ones.
   * @param {THREE.Mesh[]} meshes The flat pieces of ground.
   * @returns {(x: number, z: number) => number[]} Gives the red, green, blue and alpha of the ground at a position, from 0
   *   to 255, and its source.
   */
  function createGroundSampler(meshes) {
    const pieces = meshes
      .map((mesh) => {
        const { map, color } = mesh.material;
        const plain = [16, 8, 0].map((shift) => (color.getHex() >> shift) & 255);
        const readPixel = map && createPixelReader(map);
        return {
          box: new THREE.Box3().setFromObject(mesh),
          triangles: flattenTriangles(mesh),
          source: map ? SOURCE.painted : SOURCE.plain,
          colorAt: (at) => (map ? readPixel(at) : [...plain, 255]),
        };
      })
      .sort((a, b) => a.source - b.source);
    return (x, z) => {
      for (const { box, triangles, source, colorAt } of pieces) {
        if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
        for (const triangle of triangles) {
          const at = textureAt(triangle, x, z);
          if (at) return [...colorAt(at), source];
        }
      }
      return [0, 0, 0, 0, SOURCE.none];
    };
  }

  /** The samples of the ground, as a grid. */
  const groundGrid = {
    minX: MAP.minX + GROUND.inset,
    minZ: MAP.minZ + GROUND.inset,
    step: GROUND.step,
    columns: (MAP.maxX - MAP.minX) / GROUND.step,
  };

  /** Keep samples of the ground over the whole map. */
  function keepGround(sampleGround) {
    const count = (groundGrid.columns * (MAP.maxZ - MAP.minZ)) / GROUND.step;
    const samples = new Uint8Array(count * 5);
    for (let i = 0; i < count; i++) {
      const { x, z } = gridPosition(groundGrid, i);
      samples.set(sampleGround(x, z), i * 5);
    }
    return { type: "ground", samples: toBase64(samples) };
  }

  /**
   * Describe the whole world. It can be called again, and gives the same each time.
   * @returns {Promise<object>} The browser and the sections by name, ready to be written as JSON.
   */
  async function snapshot() {
    await loading;
    return {
      browser: navigator.userAgent,
      sections: {
        ...describeClearance(),
        ...describeFlow(),
        ...describeRoutes(),
        ...describeStructures(),
        ...describeLandscape(),
      },
    };
  }

  /** List a few things, and say how many more there are. */
  const listSome = (things) =>
    things.slice(0, MOST_LISTED).join("; ") +
    (things.length > MOST_LISTED ? `; and ${things.length - MOST_LISTED} more` : "");

  /** List the labels of two sets of values that do not have the same value in both. */
  const differingLabels = (before, after) =>
    [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
      (label) => before[label] !== after[label],
    );

  /** Compare short values, and show those that differ. */
  function compareText(before, after) {
    const differing = differingLabels(before.values, after.values);
    const shown = differing.map(
      (label) =>
        `${label}: ${before.values[label] ?? "missing"} -> ${after.values[label] ?? "missing"}`,
    );
    return {
      isMatch: !differing.length,
      detail: differing.length ? listSome(shown) : `${Object.keys(after.values).length} the same`,
    };
  }

  /** Compare hashes, and say which differ. */
  function compareHashes(before, after) {
    const differing = differingLabels(before.hashes, after.hashes);
    const count = Object.keys(after.hashes).length;
    return {
      isMatch: !differing.length,
      detail: differing.length
        ? `${differing.length} of ${count} differ: ${after.labels} (x, z) ${listSome(differing)}`
        : `${count} the same`,
    };
  }

  /** Compare numbers exactly, and say how far off the worst is. */
  function compareNumbers(before, after) {
    const [was, is] = [before, after].map(
      ({ values }) => new Float32Array(fromBase64(values).buffer),
    );
    if (was.length !== is.length)
      return {
        isMatch: false,
        detail: `${was.length / before.width} rows -> ${is.length / after.width}`,
      };
    let [differing, worst, worstAt] = [0, 0, 0];
    for (let i = 0; i < is.length; i++) {
      if (Object.is(was[i] + 0, is[i] + 0)) continue;
      differing++;
      const error = Math.abs(was[i] - is[i]);
      if (error <= worst) continue;
      worst = error;
      worstAt = i;
    }
    const row = Math.floor(worstAt / after.width);
    const { x, z } = after.grid ? gridPosition(after.grid, row) : {};
    const place = after.grid ? `x ${x.toFixed(1)}, z ${z.toFixed(1)}` : `row ${row}`;
    return {
      isMatch: !differing,
      detail: differing
        ? `${differing} of ${is.length} differ, by up to ${worst} (${was[worstAt]} -> ${is[worstAt]} at ${place})`
        : `${is.length} the same`,
    };
  }

  /** Tell which tiles have to have painted ground, by their names. */
  function listPaintedTiles() {
    const { world, tiles } = WeirPool;
    const waters = [world.tidalWater, world.upperWater, ...world.locks, world.downstreamWater];
    return new Set(tiles.neededIn(MAP, { waters }).map(tiles.key));
  }

  /**
   * Compare samples of the ground. Colour counts for less where the ground is nearly transparent. Ground that was painted
   * may become plain land only where no tile is needed, and how much has is mentioned.
   */
  function compareGround(before, after) {
    const { tiles } = WeirPool;
    const painted = listPaintedTiles();
    const [was, is] = [before, after].map(({ samples }) => fromBase64(samples));
    const differing = [];
    let [worst, plain] = [0, 0];
    for (let i = 0; i < is.length; i += 5) {
      const { x, z } = gridPosition(groundGrid, i / 5);
      const isNowPlain = was[i + 4] === SOURCE.painted && is[i + 4] === SOURCE.plain;
      if (isNowPlain && !painted.has(tiles.key(tiles.at(x, z)))) {
        plain++;
        continue;
      }
      const [alphaBefore, alphaAfter] = [was[i + 3], is[i + 3]];
      let error = Math.abs(alphaBefore - alphaAfter);
      for (let k = 0; k < 3; k++)
        error = Math.max(error, Math.abs(was[i + k] * alphaBefore - is[i + k] * alphaAfter) / 255);
      worst = Math.max(worst, error);
      if (error > GROUND.tolerance || was[i + 4] !== is[i + 4]) differing.push(`${x}, ${z}`);
    }
    const count = is.length / 5;
    return {
      isMatch: !differing.length && was.length === is.length,
      detail:
        (differing.length
          ? `${differing.length} of ${count} differ, by up to ${worst.toFixed(1)} of 255: at (x, z) ${listSome(differing)}`
          : `${count - plain} the same to within ${worst.toFixed(1)} of 255`) +
        (plain ? `; ${plain} far from water are now plain land` : ""),
    };
  }

  const COMPARISONS = {
    text: compareText,
    hashes: compareHashes,
    numbers: compareNumbers,
    ground: compareGround,
  };

  /**
   * Compare a snapshot with a baseline.
   * @param {object} baseline An earlier snapshot.
   * @param {object} [current] The snapshot to compare with it; if left out, one is made.
   * @returns {Promise<Array<{name: string, isMatch: boolean, detail: string}>>} The outcome for each section.
   */
  async function compare(baseline, current) {
    const { browser, sections } = current ?? (await snapshot());
    await loading;
    const names = new Set([...Object.keys(baseline.sections), ...Object.keys(sections)]);
    const isSameBrowser = baseline.browser === browser;
    return [
      {
        name: "Browser",
        isMatch: isSameBrowser,
        detail: isSameBrowser ? browser : `${baseline.browser} -> ${browser}`,
      },
      ...[...names].map((name) => {
        const [before, after] = [baseline.sections[name], sections[name]];
        if (!before || !after)
          return {
            name,
            isMatch: false,
            detail: `Only in the ${before ? "baseline" : "new world"}`,
          };
        return { name, ...COMPARISONS[after.type](before, after) };
      }),
    ];
  }

  return { snapshot, compare, ready: loading };
})();

/** Attach the page's button, file input and list of results. */
(() => {
  const { snapshot, compare, ready } = window.worldCheck;
  const element = (id) => document.getElementById(id);

  /** Do something slow, saying so first, and show the outcome or the error. */
  async function run(message, action) {
    element("status").textContent = message;
    element("results").replaceChildren();
    await new Promise((resolve) => setTimeout(resolve, 50));
    try {
      element("status").textContent = await action();
    } catch (error) {
      element("status").textContent = error.message;
    }
  }

  /** Download a snapshot as a file. */
  async function saveBaseline() {
    const file = new Blob([JSON.stringify(await snapshot())], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "world-baseline.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    return "Baseline saved.";
  }

  /** Compare the world with a baseline from a file, and list the results, failures first. */
  async function showComparison(file) {
    const results = await compare(JSON.parse(await file.text()));
    results.sort((a, b) => a.isMatch - b.isMatch);
    element("results").replaceChildren(
      ...results.map(({ name, isMatch, detail }) => {
        const item = document.createElement("li");
        item.className = isMatch ? "pass" : "fail";
        item.textContent = `${name}: ${detail}`;
        return item;
      }),
    );
    const failures = results.filter(({ isMatch }) => !isMatch).length;
    return failures
      ? `${failures} of ${results.length} checks failed.`
      : `All ${results.length} checks passed.`;
  }

  element("save").addEventListener("click", () => run("Building the world…", saveBaseline));
  element("baseline").addEventListener("change", ({ target }) => {
    const [file] = target.files;
    target.value = "";
    if (file) run("Building the world…", () => showComparison(file));
  });
  run("Loading the river…", async () => {
    await ready;
    element("save").disabled = element("baseline").disabled = false;
    return "Ready.";
  });
})();
