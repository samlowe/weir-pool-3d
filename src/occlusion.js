/*
 * Ambient occlusion baked while the scenery is built: less of the sky's light reaches the foot of a wall, the top of one under its
 * eaves, the inside of a tree's crown and the ground about them all. It costs nothing to draw but the few triangles that walls are cut
 * into, as large ones have too few corners for a shade that is only near an edge.
 *
 * Every function here leaves things as they are if the ambientOcclusion effect in src/effects.js is not allowed.
 */
WeirPool.occlusion = (() => {
  const { clamp, lerp, smoothstep, finishSteps } = WeirPool.util;
  const isAllowed = () => WeirPool.effects.isAllowed("ambientOcclusion");

  /** How much light the foot of a wall loses, and how many metres above the floor it is back to normal. */
  const FOOT = { strength: 0.42, reach: 1.5 };
  /** The same for the top of a wall below something that juts out over it. */
  const EAVES = { strength: 0.42, reach: 1 };
  /** Share of that shade given to a wall whose roof only starts from its top. */
  const FLUSH_SHARE = 0.6;
  /** Metres from a wall to where the floor and the eaves beside it are looked for. */
  const BESIDE = 0.3;
  /** Smallest wall worth shading, and the narrowest worth cutting, in metres. */
  const LEAST_WALL = { width: 0.6, height: 0.3, cutWidth: 1.2 };
  /** Square metres of the smallest triangle that a wall may start with, below which it is some small part of one. */
  const LEAST_PIECE = 0.05;
  /** Square metres of the smallest floor or roof that shades a wall. */
  const LEAST_COVER = 0.4;
  /** Width in metres past which a floor is open country, not part of a building. */
  const MOST_COVER = 150;
  /** Metres that a wall may be sunk in the floor beside it, which is less than any balcony is up. */
  const SUNK = 2.4;
  /** Width in metres of the squares that floors and roofs are looked up by. */
  const CELL = 3;
  /** Triangles looked at in each step. */
  const TRIANGLES_PER_STEP = 20000;

  /** Colour of the shade painted on the ground, as red, green and blue. */
  const GROUND_SHADE = "20,23,14";
  /** Widths in metres of the strokes laid over each other along the feet of walls, and how dark each is. */
  const STROKES = { widths: [4.4, 3.2, 2.1, 1.1], opacity: 0.11 };
  /** Width in metres of the squares that the feet of walls are painted by. */
  const PAINTED_SQUARE = 60;
  /** Metres from a reach's edge within which nothing is shaded, as the reach on the other side would not show the rest of it. */
  const EDGE = 2;
  /** How dark the ground is under the middle of a tree, and the smallest one that shades it, in metres from its trunk. */
  const TREE = { opacity: 0.26, leastRadius: 0.8 };

  /** Feet of the walls shaded by shade(), as [x0, z0, x1, z1], waiting for the ground to be painted. */
  let waitingFeet = [];

  /** Find how much of its light a point keeps, so many metres from an edge that shades it. */
  const lightAt = (metres, { strength, reach }) =>
    1 - strength * (1 - clamp(metres / reach, 0, 1)) ** 2;

  /** Tell whether a mesh stands still, is solid and can be measured. */
  const isSolid = ({ isMesh, isInstancedMesh, isSkinnedMesh, geometry, material }) =>
    isMesh &&
    !isInstancedMesh &&
    !isSkinnedMesh &&
    !Array.isArray(material) &&
    !material.transparent &&
    geometry.attributes.position?.usage === THREE.StaticDrawUsage;

  /** Tell whether a solid mesh has colours of its own at each corner of each triangle, for shades to be worked into. */
  const canShade = ({ geometry: { attributes, index, groups }, material }) =>
    !index &&
    !groups.length &&
    material.vertexColors &&
    attributes.color?.array instanceof Float32Array &&
    Object.values(attributes).every((attribute) => !attribute.isInterleavedBufferAttribute);

  const IDENTITY = new THREE.Matrix4();

  /** List where the corners of a mesh are in the world, one triangle after another. */
  function placeCorners(mesh) {
    mesh.updateWorldMatrix(true, false);
    const { index, attributes } = mesh.geometry;
    const { position } = attributes;
    const isInPlace = !index && mesh.matrixWorld.equals(IDENTITY);
    if (isInPlace && position.array instanceof Float32Array && position.itemSize === 3)
      return position.array;
    const { count } = index ?? position;
    const placed = new Float32Array(count * 3);
    const point = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      point.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      placed.set([point.x, point.y, point.z], i * 3);
    }
    return placed;
  }

  /** Measure a triangle: twice its area, and the unit normal of its face. */
  function measureTriangle(corners, start) {
    const [ax, ay, az] = [corners[start], corners[start + 1], corners[start + 2]];
    const [bx, by, bz] = [
      corners[start + 3] - ax,
      corners[start + 4] - ay,
      corners[start + 5] - az,
    ];
    const [cx, cy, cz] = [
      corners[start + 6] - ax,
      corners[start + 7] - ay,
      corners[start + 8] - az,
    ];
    const [x, y, z] = [by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx];
    const size = Math.hypot(x, y, z) || 1e-9;
    return { size, x: x / size, y: y / size, z: z / size };
  }

  /** Number the square that a point is in. */
  const cellAt = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

  /** Start a record of floors and roofs, to look up by place. */
  function createCovers() {
    const cells = new Map();
    /** Three corners of each cover as x, y and z, then whether it slopes and its least and greatest heights. */
    const covers = [];

    /** Keep a triangle, in every square that it may be in, unless it is far larger than any building. */
    function add(corners, start, isSloped) {
      const number = covers.length;
      const cover = [...corners.subarray(start, start + 9), isSloped];
      cover.push(Math.min(cover[1], cover[4], cover[7]), Math.max(cover[1], cover[4], cover[7]));
      const [lowX, highX] = [Math.min, Math.max].map((end) => end(cover[0], cover[3], cover[6]));
      const [lowZ, highZ] = [Math.min, Math.max].map((end) => end(cover[2], cover[5], cover[8]));
      if (Math.max(highX - lowX, highZ - lowZ) > MOST_COVER) return;
      covers.push(cover);
      for (let x = Math.floor(lowX / CELL); x <= Math.floor(highX / CELL); x++)
        for (let z = Math.floor(lowZ / CELL); z <= Math.floor(highZ / CELL); z++) {
          const key = x * 65536 + z;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(number);
        }
    }

    /** Find the height of a cover over a point, or nothing if it is not over it. */
    function heightOver([ax, ay, az, bx, by, bz, cx, cy, cz], x, z) {
      const whole = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / whole;
      const b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / whole;
      if (a < 0 || b < 0 || a + b > 1) return undefined;
      return a * ay + b * by + (1 - a - b) * cy;
    }

    /**
     * Look for covers over a point between two heights.
     * @returns {number|undefined} The height of the highest, or of the lowest, if there are any.
     */
    function find(x, z, [low, high], { isLowest = false, isSloped = false } = {}) {
      let found;
      for (const number of cells.get(cellAt(x, z)) ?? []) {
        const cover = covers[number];
        if (cover[10] > high || cover[11] < low || (isSloped && !cover[9])) continue;
        const height = heightOver(cover, x, z);
        if (height === undefined || height < low || height > high) continue;
        if (found === undefined || (isLowest ? height < found : height > found)) found = height;
      }
      return found;
    }

    return { add, find };
  }

  /** Tell whether two neighbouring triangles of a mesh share an edge. */
  function areJoined(corners, start, next) {
    let shared = 0;
    for (let a = start; a < start + 9; a += 3)
      for (let b = next; b < next + 9; b += 3)
        if (
          Math.abs(corners[a] - corners[b]) +
            Math.abs(corners[a + 1] - corners[b + 1]) +
            Math.abs(corners[a + 2] - corners[b + 2]) <
          1e-3
        )
          shared++;
    return shared >= 2;
  }

  /**
   * Take a wall from a mesh: a run of upright triangles in one plane, each joined to the last.
   * @param {Float32Array} corners The mesh's corners, from placeCorners.
   * @param {number} first Number of its first triangle.
   * @returns {{last: number, isWall: boolean, width: number, low: number, high: number, at: function(number, number): number[]}} The
   *   number of the triangle after its last, whether it is an upright wall worth shading, its size and heights, and at(), which gives
   *   the [x, z] of a point on it, from its share of the way along and how many metres out from it.
   */
  function takeWall(corners, first) {
    const face = measureTriangle(corners, first * 9);
    let last = first + 1;
    if (Math.abs(face.y) > 0.35 || face.size < LEAST_PIECE * 2) return { last, isWall: false };
    for (; last * 9 < corners.length; last++) {
      if (!areJoined(corners, (last - 1) * 9, last * 9)) break;
      const next = measureTriangle(corners, last * 9);
      if (next.x * face.x + next.y * face.y + next.z * face.z < 0.999) break;
    }
    const level = Math.hypot(face.x, face.z);
    const [outX, outZ] = [face.x / level, face.z / level];
    let [low, high, from, to] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = first * 9; i < last * 9; i += 3) {
      const along = corners[i + 2] * outX - corners[i] * outZ;
      low = Math.min(low, corners[i + 1]);
      high = Math.max(high, corners[i + 1]);
      from = Math.min(from, along);
      to = Math.max(to, along);
    }
    const width = to - from;
    const depth = corners[first * 9] * outX + corners[first * 9 + 2] * outZ;
    return {
      last,
      isWall: width >= LEAST_WALL.width && high - low >= LEAST_WALL.height,
      width,
      low,
      high,
      at: (share, out) => {
        const along = lerp(from, to, share);
        return [outX * (depth + out) - outZ * along, outZ * (depth + out) + outX * along];
      },
    };
  }

  /** Look for something at three places along a wall, and give the middle height of it if it is at two or more. */
  function findAlong(wall, out, find) {
    const heights = [0.2, 0.5, 0.8]
      .map((share) => find(...wall.at(share, out)))
      .filter((height) => height !== undefined)
      .sort((a, b) => a - b);
    return heights.length < 2 ? undefined : heights[1];
  }

  /**
   * Find what takes light from a wall.
   * @returns {{floor: (number|undefined), roof: (number|undefined), roofShare: number, isOnGround: boolean}} Heights of the floor at
   *   its foot and the roof over its top, if they are near, the share of the full shade that the roof casts, and whether the floor is
   *   the painted ground.
   */
  function findShades(wall, covers) {
    const { low, high } = wall;
    const ground = WeirPool.world.LEVELS.ground;
    const laid = findAlong(wall, BESIDE, (x, z) =>
      covers.find(x, z, [low - FOOT.reach, Math.min(low + SUNK, high)]),
    );
    const isByGround =
      low > ground - SUNK &&
      low < ground + FOOT.reach &&
      high > ground &&
      WeirPool.world.clearance(...wall.at(0.5, BESIDE)) < 0;
    const isOnGround = isByGround && !(laid > ground);
    const roofs = [high - 0.6, high + EAVES.reach];
    const eaves = findAlong(wall, BESIDE, (x, z) => covers.find(x, z, roofs, { isLowest: true }));
    const flush =
      eaves === undefined
        ? findAlong(wall, -BESIDE, (x, z) =>
            covers.find(x, z, [high - 0.1, high + 0.8], { isLowest: true, isSloped: true }),
          )
        : undefined;
    return {
      floor: isOnGround ? ground : laid,
      roof: eaves ?? (flush === undefined ? undefined : high),
      roofShare: eaves === undefined ? FLUSH_SHARE : 1,
      isOnGround: isOnGround && low < ground + 0.3,
    };
  }

  /** Cut a polygon at a height, given corners that each start with their height, and give the parts below and above. */
  function cutAt(polygon, height) {
    const [below, above] = [[], []];
    polygon.forEach((corner, i) => {
      const next = polygon[(i + 1) % polygon.length];
      if (corner[0] <= height) below.push(corner);
      if (corner[0] >= height) above.push(corner);
      if ((corner[0] - height) * (next[0] - height) < 0) {
        const share = (height - corner[0]) / (next[0] - corner[0]);
        const cut = corner.map((value, k) => lerp(value, next[k], share));
        below.push(cut);
        above.push(cut);
      }
    });
    return [below, above].filter((part) => part.length > 2);
  }

  /** Read a corner of a geometry as one list: its height in the world, then the values of each attribute in turn. */
  function readCorner(attributes, vertex, height) {
    const values = [height];
    for (const { array, itemSize } of attributes)
      for (let k = 0; k < itemSize; k++) values.push(array[vertex * itemSize + k]);
    return values;
  }

  /** Lengthen a geometry's attributes by some corners from readCorner. */
  function appendCorners(geometry, added) {
    let offset = 1;
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const { array, itemSize, count, normalized } = attribute;
      const longer = new array.constructor((count + added.length) * itemSize);
      longer.set(array);
      added.forEach((corner, i) => {
        for (let k = 0; k < itemSize; k++) longer[(count + i) * itemSize + k] = corner[offset + k];
      });
      offset += itemSize;
      geometry.setAttribute(name, new THREE.BufferAttribute(longer, itemSize, normalized));
    }
  }

  /**
   * Shade the walls of one mesh, cutting the wide ones where the shade starts to fade.
   * @param {THREE.Mesh} mesh One that canShade accepts.
   * @param {Float32Array} corners Its corners, from placeCorners.
   * @param {object} covers The floors and roofs about it.
   * @param {number[][]} feet Gains the foot of each wall that stands on the ground.
   * @yields {undefined} Every so many triangles.
   */
  function* shadeWalls({ geometry }, corners, covers, feet) {
    const attributes = Object.values(geometry.attributes);
    const { color } = geometry.attributes;
    const colorAt = 1 + attributes.slice(0, attributes.indexOf(color)).reduce(sumSizes, 0);
    const added = [];
    let due = TRIANGLES_PER_STEP;
    for (let first = 0, wall; first * 9 < corners.length; first = wall.last) {
      wall = takeWall(corners, first);
      if (first > due) {
        due += TRIANGLES_PER_STEP;
        yield;
      }
      if (!wall.isWall) continue;
      const { floor, roof, roofShare, isOnGround } = findShades(wall, covers);
      if (floor === undefined && roof === undefined) continue;
      if (isOnGround) feet.push([...wall.at(0, 0), ...wall.at(1, 0)]);
      const shadeOf = (height) =>
        (floor === undefined ? 1 : lightAt(height - floor, FOOT)) *
        (roof === undefined ? 1 : lerp(1, lightAt(roof - height, EAVES), roofShare));
      const cuts = [
        ...(floor === undefined ? [] : [floor + FOOT.reach * 0.3, floor + FOOT.reach]),
        ...(roof === undefined ? [] : [roof - EAVES.reach]),
      ].filter((height) => height > wall.low + 0.1 && height < wall.high - 0.1);
      if (!cuts.length || wall.width < LEAST_WALL.cutWidth) {
        for (let i = first * 9; i < wall.last * 9; i += 3) {
          const light = shadeOf(corners[i + 1]);
          for (let k = 0; k < 3; k++) color.array[(i / 3) * color.itemSize + k] *= light;
        }
        continue;
      }
      for (let triangle = first; triangle < wall.last; triangle++) {
        let parts = [
          [0, 1, 2].map((k) =>
            readCorner(attributes, triangle * 3 + k, corners[triangle * 9 + k * 3 + 1]),
          ),
        ];
        for (const height of cuts) parts = parts.flatMap((part) => cutAt(part, height));
        for (const corner of new Set(parts.flat()))
          for (let k = 0; k < 3; k++) corner[colorAt + k] *= shadeOf(corner[0]);
        const [kept, ...rest] = parts.flatMap((part) =>
          part.slice(2).map((corner, i) => [part[0], part[i + 1], corner]),
        );
        writeTriangle(attributes, triangle * 3, kept);
        for (const corner of rest.flat()) added.push(corner);
      }
    }
    if (added.length) appendCorners(geometry, added);
  }

  /** Add up how many values attributes have for each corner. */
  const sumSizes = (sum, { itemSize }) => sum + itemSize;

  /** Write three corners from readCorner over those of a triangle. */
  function writeTriangle(attributes, vertex, triangle) {
    let offset = 1;
    for (const { array, itemSize } of attributes) {
      triangle.forEach((corner, i) => {
        for (let k = 0; k < itemSize; k++) array[(vertex + i) * itemSize + k] = corner[offset + k];
      });
      offset += itemSize;
    }
  }

  /**
   * Shade the walls of buildings that stand together, near the ground or any other floor at their feet and under eaves, a step at a time.
   * @param {THREE.Object3D[]} objects Meshes, or groups of them, in their places. Only solid ones with a colour for each corner change.
   * @yields {undefined} After each piece of work.
   * @returns {number[][]} The feet of those walls that stand on the ground, as [x0, z0, x1, z1].
   */
  function* shadeInSteps(objects) {
    if (!isAllowed()) return [];
    const feet = [];
    const uses = new Map();
    const placed = new Map();
    for (const object of objects)
      object.traverse((mesh) => {
        if (!isSolid(mesh)) return;
        placed.set(mesh, placeCorners(mesh));
        uses.set(mesh.geometry, (uses.get(mesh.geometry) ?? 0) + 1);
      });
    yield;
    const covers = createCovers();
    for (const corners of placed.values()) {
      for (let start = 0; start < corners.length; start += 9) {
        const { size, y } = measureTriangle(corners, start);
        if (size > LEAST_COVER * 2 && Math.abs(y) > 0.5)
          covers.add(corners, start, Math.abs(y) < 0.97);
      }
    }
    yield;
    for (const [mesh, corners] of placed)
      if (canShade(mesh) && uses.get(mesh.geometry) === 1)
        yield* shadeWalls(mesh, corners, covers, feet);
    return feet;
  }

  /**
   * Shade the walls of some scenery at once, keeping their feet for takeFeet.
   * @param {THREE.Object3D} object As for shadeInSteps.
   * @returns {THREE.Object3D} The same object.
   */
  function shade(object) {
    for (const foot of finishSteps(shadeInSteps([object]))) waitingFeet.push(foot);
    return object;
  }

  /** Hand over the feet of all the walls that shade() has shaded so far. */
  function takeFeet() {
    const feet = waitingFeet;
    waitingFeet = [];
    return feet;
  }

  /** Paint soft shade along the feet of walls, as one shape so that it is no darker where they meet. */
  function footShade(feet) {
    const margin = STROKES.widths[0] / 2;
    const xs = feet.flatMap(([x0, , x1]) => [x0, x1]);
    const zs = feet.flatMap(([, z0, , z1]) => [z0, z1]);
    return {
      box: {
        minX: Math.min(...xs) - margin,
        maxX: Math.max(...xs) + margin,
        minZ: Math.min(...zs) - margin,
        maxZ: Math.max(...zs) + margin,
      },
      paint: (context, { minX, minZ }, scale) => {
        context.strokeStyle = `rgba(${GROUND_SHADE},${STROKES.opacity})`;
        context.lineCap = context.lineJoin = "round";
        context.beginPath();
        for (const [x0, z0, x1, z1] of feet) {
          context.moveTo((x0 - minX) * scale, (z0 - minZ) * scale);
          context.lineTo((x1 - minX) * scale, (z1 - minZ) * scale);
        }
        for (const width of STROKES.widths) {
          context.lineWidth = width * scale;
          context.stroke();
        }
      },
    };
  }

  /** Paint soft shade under a tree. */
  function treeShade(x, z, radius) {
    return {
      box: { minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius },
      paint: (context, { minX, minZ }, scale) => {
        const [left, top, reach] = [(x - minX) * scale, (z - minZ) * scale, radius * scale];
        const shadeOf = context.createRadialGradient(left, top, 0, left, top, reach);
        for (const [stop, share] of [
          [0, 1],
          [0.45, 0.7],
          [0.75, 0.25],
          [1, 0],
        ])
          shadeOf.addColorStop(stop, `rgba(${GROUND_SHADE},${TREE.opacity * share})`);
        context.fillStyle = shadeOf;
        context.fillRect(left - reach, top - reach, reach * 2, reach * 2);
      },
    };
  }

  /** Describe the shade under each plant of an instanced mesh that stands on the ground and is large enough. */
  function shadesUnder(mesh) {
    const { geometry } = mesh;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const spread = (max.x - min.x + max.z - min.z) / 4;
    const matrix = new THREE.Matrix4();
    const ground = WeirPool.world.LEVELS.ground;
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, matrix);
      const { elements } = matrix;
      const radius = spread * Math.hypot(elements[0], elements[2]);
      const isRooted = Math.abs(elements[13] - ground) < 0.4 && radius > TREE.leastRadius;
      return isRooted ? treeShade(elements[12], elements[14], radius) : null;
    }).filter(Boolean);
  }

  /** Sort the feet of walls by square, leaving out repeats, as windows and doors stand on the same line as their wall. */
  function gatherFeet(feet) {
    const squares = new Map();
    const seen = new Set();
    for (const foot of feet) {
      const key = foot.map((metres) => Math.round(metres * 4)).join();
      if (seen.has(key)) continue;
      seen.add(key);
      const square = [foot[0], foot[1]].map((metres) => Math.floor(metres / PAINTED_SQUARE)).join();
      if (!squares.has(square)) squares.set(square, []);
      squares.get(square).push(foot);
    }
    return [...squares.values()];
  }

  /**
   * Describe the shade on the ground about buildings and trees, for a painting from src/ground.js.
   * @param {object} bounds The rectangle that is painted, with minX, maxX, minZ and maxZ.
   * @param {number[][]} feet Feet of walls, from shadeInSteps or takeFeet.
   * @param {THREE.InstancedMesh[]} plants From createPlants in src/planting.js.
   * @returns {object[]} Shapes to paint over everything but the water.
   */
  function describeGroundShades({ minX, maxX, minZ, maxZ }, feet, plants) {
    if (!isAllowed()) return [];
    const isInside = (x, z) =>
      x > minX + EDGE && x < maxX - EDGE && z > minZ + EDGE && z < maxZ - EDGE;
    const footings = feet.filter(([x0, z0, x1, z1]) => isInside(x0, z0) && isInside(x1, z1));
    return [
      ...plants
        .flatMap(shadesUnder)
        .filter(({ box }) => isInside(box.minX, box.minZ) && isInside(box.maxX, box.maxZ)),
      ...gatherFeet(footings).map(footShade),
    ];
  }

  /** Darken the inside and the underside of one model of a plant one unit tall. */
  function shadeCrown(geometry) {
    const { position, color } = geometry.attributes;
    let spread = 0;
    for (let i = 0; i < position.count; i++)
      spread = Math.max(spread, Math.hypot(position.getX(i), position.getZ(i)));
    for (let i = 0; i < position.count; i++) {
      const height = position.getY(i);
      const away = Math.hypot(position.getX(i), position.getZ(i)) / spread;
      const outer = clamp(Math.max(away, (height - 0.55) / 0.45), 0, 1);
      const light =
        lerp(0.72, 1.06, smoothstep(0.1, 0.75, height)) *
        lerp(0.74, 1.04, smoothstep(0, 0.7, outer));
      color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light);
    }
  }

  /**
   * Darken the insides and undersides of plants.
   * @param {object} species From createSpecies in src/planting.js.
   * @returns {object} The same species.
   */
  function shadeSpecies(species) {
    if (!isAllowed()) return species;
    const models = Object.values(species).flatMap(({ model }) => [model, ...model.userData.lods]);
    for (const model of new Set(models)) shadeCrown(model);
    return species;
  }

  return { shade, shadeInSteps, takeFeet, describeGroundShades, shadeSpecies };
})();
