/*
 * What the river's shaders need to know about each place, on the graphics card: the clearance, the shallows off the beach
 * and the pattern of the current. Active reaches claim layers from a fixed-size rolling pool so GPU memory and WebGL 2 array
 * layers stay bounded regardless of total river length.
 */
WeirPool.createWaterField = (renderer) => {
  const { world, tiles, reaches, riverFlow, footbridgeBeach, util } = WeirPool;
  const { outflow } = riverFlow;
  /** Cells of a metre along the side of a layer. Its border of one cell is shared with the tiles around it. */
  const SPAN = tiles.SIZE + 2;
  const CHANNELS = 4;
  /** Numbers in a layer. */
  const LAYER_LENGTH = SPAN * SPAN * CHANNELS;
  /** Fixed rolling layer pool size (well below WebGL 2's 256-layer minimum while holding the 7-reach S-bend). */
  const POOL_LAYERS = 160;
  /**
   * Metres past the downstream end of the last reach to have tiles for. The lifeboat's wake carries on up to 160 m from it, and it
   * has to stop short of the end.
   */
  const BEYOND_REACH = 150;
  /** Marks a square of the grid that has no tile. */
  const NO_LAYER = 255;
  /** The greatest number that a half float holds. */
  const HALF_LIMIT = 65504;

  const lockArea = tiles.grow(tiles.around(world.lockPools.flatMap(({ outline }) => outline)), 4);
  const allReaches = reaches.all();
  const lastReachId = allReaches[allReaches.length - 1].id;
  const pastEnd = tiles.grow(tiles.around(world.beyondCut), BEYOND_REACH);

  /** Key a grid tile uniquely by its column and row. */
  const tileKey = ({ column, row }) => `${column}:${row}`;

  /** Tell whether a position is strictly inside a rectangle. */
  const isInside = ({ minX, maxX, minZ, maxZ }, x, z) =>
    x > minX && x < maxX && z > minZ && z < maxZ;

  /** Tell whether a position is past the end of the last reach. The land between reaches counts too, but has no current either way. */
  const isBeyond = (x, z) => z < reaches.find("weir").bounds.minZ && !reaches.at(x, z);

  /** Tell whether a tile lies inside any defined reach. */
  function isInAnyReach(tile) {
    const { minX, minZ } = tiles.boundsOf(tile);
    return reaches.at(minX, minZ) !== undefined;
  }

  /** Precompute the exact set of tiles owned by each reach (1:1 tile ownership). */
  const tilesByReach = new Map();
  for (const reach of allReaches) {
    const owned = tiles.neededIn(reach.bounds, { waters: world.tidalWaters });
    if (reach.id === lastReachId) {
      owned.push(
        ...tiles.neededIn(pastEnd, { waters: [world.beyondWater] }).filter((t) => !isInAnyReach(t)),
      );
    }
    tilesByReach.set(reach.id, owned);
  }

  /** Stand in for the beach's shallows where a tile is nowhere near the beach. */
  const noShallows = () => 0;

  /** Write what is stored for a place: clearance or the like, shallows, and the pattern's current east and south in m/s. */
  function writePlace(place, x, z, shallowsAt) {
    place[0] = isInside(lockArea, x, z) ? world.surfaceRoom(x, z) : world.clearance(x, z);
    place[1] = shallowsAt(x, z);
    const isPastEnd = isBeyond(x, z);
    place[2] = isPastEnd ? outflow.x : (riverFlow.pattern.read(x, z, 0) ?? 0);
    place[3] = isPastEnd ? outflow.z : (riverFlow.pattern.read(x, z, 1) ?? 0);
  }

  /**
   * Prepare to write what is stored for the cells of a tile. Most are copied from the tiles that the clearance and the current are kept
   * in, which is far quicker than looking each place up.
   * @returns {(place: Float64Array, column: number, row: number) => void} Writes a cell, by its place in the layer.
   */
  function createCellWriter(tile) {
    const { minX, minZ, maxX, maxZ } = tiles.boundsOf(tile);
    const clearances = world.clearanceTileAt(tile);
    const currents = riverFlow.pattern.tileAt(tile);
    const isByLocks =
      minX < lockArea.maxX && maxX > lockArea.minX && minZ < lockArea.maxZ && maxZ > lockArea.minZ;
    const isPlain = clearances && currents !== undefined && !isBeyond(minX, minZ);
    const beach = footbridgeBeach.region;
    const isByBeach =
      minX - 1 < beach.maxX &&
      maxX + 1 > beach.minX &&
      minZ - 1 < beach.maxZ &&
      maxZ + 1 > beach.minZ;
    const shallowsAt = isByBeach ? footbridgeBeach.shallowsAt : noShallows;
    const last = SPAN - 1;
    return (place, column, row) => {
      const [x, z] = [minX + column - 0.5, minZ + row - 0.5];
      if (!isPlain || !column || !row || column === last || row === last) {
        writePlace(place, x, z, shallowsAt);
        return;
      }
      const cell = row * SPAN + column;
      place[0] = isByLocks && isInside(lockArea, x, z) ? world.surfaceRoom(x, z) : clearances[cell];
      place[1] = shallowsAt(x, z);
      place[2] = currents ? currents[cell * 2] : 0;
      place[3] = currents ? currents[cell * 2 + 1] : 0;
    };
  }

  /**
   * Build the tables that turn the sign and exponent of a 32-bit float into a half float, as THREE.DataUtils.toHalfFloat does.
   * @returns {{base: Uint16Array, shift: Uint8Array}} For each of the 512 values of the top nine bits, the half float to start
   *   from and how far to shift the mantissa before adding it.
   */
  function createHalfTables() {
    const base = new Uint16Array(512);
    const shift = new Uint8Array(512);
    for (let i = 0; i < 256; i++) {
      const exponent = i - 127;
      let [start, drop] = [0x7c00, 13];
      if (exponent < -27) [start, drop] = [0, 24];
      else if (exponent < -14) [start, drop] = [0x0400 >> (-exponent - 14), -exponent - 1];
      else if (exponent <= 15) start = (exponent + 15) << 10;
      else if (exponent < 128) drop = 24;
      base[i] = start;
      base[i | 0x100] = start | 0x8000;
      shift[i] = shift[i | 0x100] = drop;
    }
    return { base, shift };
  }

  const halfTables = createHalfTables();
  const cellPlace = new Float64Array(CHANNELS);
  const layerFloats = new Float32Array(LAYER_LENGTH);
  const layerBits = new Uint32Array(layerFloats.buffer);

  /** Turn the floats of a whole layer into half floats, dropping the bits that do not fit. */
  function packHalfFloats(values) {
    const { base, shift } = halfTables;
    for (let i = 0; i < LAYER_LENGTH; i++) {
      const bits = layerBits[i];
      const top = bits >>> 23;
      values[i] = base[top] + ((bits & 0x007fffff) >>> shift[top]);
    }
  }

  /** Write a tile's layer of the texture into an array that holds nothing else. */
  function writeLayer(tile, values) {
    const writeCell = createCellWriter(tile);
    let at = 0;
    for (let r = 0; r < SPAN; r++)
      for (let c = 0; c < SPAN; c++) {
        writeCell(cellPlace, c, r);
        for (let k = 0; k < CHANNELS; k++)
          layerFloats[at++] = util.clamp(cellPlace[k], -HALF_LIMIT, HALF_LIMIT);
      }
    packHalfFloats(values);
  }

  /** Create the fixed-size rolling array texture and allocate it on the GPU immediately. */
  function createPoolTexture() {
    const values = new Uint16Array(LAYER_LENGTH * POOL_LAYERS);
    const texture = new THREE.DataArrayTexture(values, SPAN, SPAN, POOL_LAYERS);
    texture.format = THREE.RGBAFormat;
    texture.type = THREE.HalfFloatType;
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    util.releaseAfterUpload(texture);
    renderer.initTexture(texture);
    return texture;
  }

  /**
   * Make the small index texture covering every defined reach's tile grid, initialized to NO_LAYER.
   * @returns {{index: THREE.DataTexture, indexBytes: Uint8Array, first: {column: number, row: number}, across: number, area: THREE.Vector4}}
   */
  function createIndexTexture() {
    const allTiles = [...tilesByReach.values()].flat();
    const [columns, rows] = ["column", "row"].map((axis) => allTiles.map((tile) => tile[axis]));
    const first = { column: Math.min(...columns), row: Math.min(...rows) };
    const across = Math.max(...columns) - first.column + 1;
    const down = Math.max(...rows) - first.row + 1;
    const indexBytes = new Uint8Array(across * down).fill(NO_LAYER);
    const index = new THREE.DataTexture(indexBytes, across, down, THREE.RedFormat);
    index.unpackAlignment = 1;
    index.needsUpdate = true;
    const { minX, minZ } = tiles.boundsOf(first);
    return { index, indexBytes, first, across, area: new THREE.Vector4(minX, minZ, across, down) };
  }

  const { index, indexBytes, first, across, area } = createIndexTexture();
  const fieldTiles = createPoolTexture();
  const beyondCurrent = new THREE.Vector2();
  const freeSlots = Array.from({ length: POOL_LAYERS }, (_, i) => POOL_LAYERS - 1 - i);
  const tileToSlot = new Map();
  const reachSlots = new Map();
  const patchValues = new Uint16Array(LAYER_LENGTH);
  const patchTexture = new THREE.DataTexture(
    patchValues,
    SPAN,
    SPAN,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
  );
  const patchOrigin = new THREE.Vector3();
  const patchCorner = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(SPAN - 1, SPAN - 1, 0));

  /** Upload one tile's HalfFloat data into a specific layer of the rolling pool texture. */
  function uploadLayer(tile, slot) {
    writeLayer(tile, patchValues);
    renderer.copyTextureToTexture3D(patchCorner, patchOrigin.setZ(slot), patchTexture, fieldTiles);
  }

  /**
   * Claim pool layers for a reach, upload them one layer per yield, and refresh touching border tiles of any adjacent
   * already-claimed reaches (both upstream and downstream).
   * @param {string} id The reach's id.
   * @yields {undefined} After each uploaded or refreshed layer.
   */
  function* claimReach(id) {
    const reach = reaches.find(id);
    if (!reach) return;
    const wanted = tilesByReach.get(id) ?? [];
    if (!reachSlots.has(id)) {
      const claimed = [];
      reachSlots.set(id, claimed);
      let didWarnShortage = false;
      for (const tile of wanted) {
        const key = tileKey(tile);
        if (tileToSlot.has(key)) continue;
        if (!freeSlots.length) {
          if (!didWarnShortage) {
            console.error(`waterField pool exhausted (${POOL_LAYERS} layers) while claiming ${id}`);
            didWarnShortage = true;
          }
          continue;
        }
        const slot = freeSlots.pop();
        uploadLayer(tile, slot);
        tileToSlot.set(key, slot);
        indexBytes[(tile.row - first.row) * across + tile.column - first.column] = slot;
        claimed.push({ tile, key, slot });
        yield;
      }
      index.needsUpdate = true;
    }
    const { minX, maxX, minZ, maxZ } = tiles.grow(reach.bounds, 1);
    for (const [otherId, entries] of reachSlots.entries()) {
      if (otherId === id) continue;
      for (const { tile, slot } of entries) {
        const square = tiles.boundsOf(tile);
        const isBeside =
          square.minX < maxX && square.maxX > minX && square.minZ < maxZ && square.maxZ > minZ;
        if (!isBeside) continue;
        uploadLayer(tile, slot);
        yield;
      }
    }
    if (id === lastReachId) beyondCurrent.set(outflow.x, outflow.z);
  }

  /**
   * Release all rolling-pool layers owned by a reach and clear their entries in tileIndex.
   * @param {string} id The reach's id.
   */
  function releaseReach(id) {
    const entries = reachSlots.get(id);
    if (!entries) return;
    for (const { tile, key, slot } of entries) {
      indexBytes[(tile.row - first.row) * across + tile.column - first.column] = NO_LAYER;
      tileToSlot.delete(key);
      freeSlots.push(slot);
    }
    reachSlots.delete(id);
    index.needsUpdate = true;
  }

  util.finishSteps(claimReach("weir"));

  return {
    /** What a material that uses the shader code needs among its uniforms. */
    uniforms: {
      fieldTiles: { value: fieldTiles },
      tileIndex: { value: index },
      tileGrid: { value: area },
      outflow: { value: beyondCurrent },
    },
    claimReach,
    fillReach: claimReach,
    releaseReach,
    /** Number of tiles owned by a reach. */
    tileCountFor: (id) => tilesByReach.get(id)?.length ?? 0,
    /** Number of free layers currently available in the rolling pool. */
    freeSlotCount: () => freeSlots.length,
    /** Number of layers currently claimed across active reaches. */
    activeSlotCount: () => POOL_LAYERS - freeSlots.length,
    /** Whether a reach currently holds layers in the rolling pool. */
    isClaimed: (id) => reachSlots.has(id),
    /**
     * Shader code for a function fieldAt, which gives the clearance, shallows and pattern of the current at a map position.
     * All water that is drawn has tiles, but for the far end of the river past the last reach. So where there are none it
     * gives the current there, and land for everything else, which only wakes ask about.
     */
    glsl: /* glsl */ `
      uniform highp sampler2DArray fieldTiles;
      uniform highp sampler2D tileIndex; // one texel per grid square: its layer, or ${NO_LAYER} for none
      uniform vec4 tileGrid; // west, north, columns, rows
      uniform vec2 outflow;
      vec4 fieldAt(vec2 p) {
        const float TILE_SIZE = ${tiles.SIZE.toFixed(1)};
        vec4 none = vec4(-99.0, 0.0, outflow);
        vec2 cell = (p - tileGrid.xy) / TILE_SIZE, tile = floor(cell);
        if (any(lessThan(tile, vec2(0.0))) || any(greaterThanEqual(tile, tileGrid.zw))) return none;
        float layer = floor(texelFetch(tileIndex, ivec2(tile), 0).r * 255.0 + 0.5);
        if (layer > ${(NO_LAYER - 1).toFixed(1)}) return none;
        vec2 uv = ((p - tileGrid.xy) - tile * TILE_SIZE + 1.0) / (TILE_SIZE + 2.0);
        return textureLod(fieldTiles, vec3(uv, layer), 0.0);
      }`,
  };
};
