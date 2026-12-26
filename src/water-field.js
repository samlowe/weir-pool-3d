/*
 * What the river's shaders need to know about each place, on the graphics card: the clearance, the shallows off the beach
 * and the pattern of the current. The parts of the map near water are stored as tiles, one to a layer of a texture.
 */
WeirPool.createWaterField = () => {
  const { world, tiles, reaches, riverFlow, footbridgeBeach } = WeirPool;
  const { outflow } = riverFlow;
  /** Cells of a metre along the side of a layer. Its border of one cell is shared with the tiles around it. */
  const SPAN = tiles.SIZE + 2;
  const CHANNELS = 4;
  /**
   * Metres past the downstream end of the last reach to have tiles for. The lifeboat's wake carries on up to 160 m from it, and it
   * has to stop short of the end.
   */
  const BEYOND_REACH = 150;
  /** Marks a square of the grid that has no tile. */
  const NO_LAYER = 255;

  const lockArea = tiles.grow(tiles.around(world.lockPools.flatMap(({ outline }) => outline)), 4);

  /** Tell whether a position is strictly inside a rectangle. */
  const isInside = ({ minX, maxX, minZ, maxZ }, x, z) =>
    x > minX && x < maxX && z > minZ && z < maxZ;

  /** Tell whether a position is past the end of the last reach. The land between reaches counts too, but has no current either way. */
  const isBeyond = (x, z) => z < reaches.find("weir").bounds.minZ && !reaches.at(x, z);

  /** List the tiles needed: those of each reach that are near water, and those just past the end of the last one. */
  function listTiles() {
    const isInReach = (tile) => {
      const { minX, minZ } = tiles.boundsOf(tile);
      return reaches.at(minX, minZ) !== undefined;
    };
    const pastEnd = tiles.grow(tiles.around(world.beyondCut), BEYOND_REACH);
    return [
      ...reaches
        .all()
        .flatMap(({ bounds }) => tiles.neededIn(bounds, { waters: world.tidalWaters })),
      ...tiles
        .neededIn(pastEnd, { waters: [world.beyondWater] })
        .filter((tile) => !isInReach(tile)),
    ];
  }

  /** Write what is stored for a place: clearance or the like, shallows, and the pattern's current east and south in m/s. */
  function writePlace(place, x, z) {
    place[0] = isInside(lockArea, x, z) ? world.surfaceRoom(x, z) : world.clearance(x, z);
    place[1] = footbridgeBeach.shallowsAt(x, z);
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
    const isPlain = clearances && currents && !isByLocks && !isBeyond(minX, minZ);
    const last = SPAN - 1;
    return (place, column, row) => {
      const [x, z] = [minX + column - 0.5, minZ + row - 0.5];
      if (!isPlain || !column || !row || column === last || row === last) {
        writePlace(place, x, z);
        return;
      }
      const cell = row * SPAN + column;
      place[0] = clearances[cell];
      place[1] = footbridgeBeach.shallowsAt(x, z);
      place[2] = currents[cell * 2];
      place[3] = currents[cell * 2 + 1];
    };
  }

  /** Fill a texture with a layer for each tile, so that ripples stop at banks and boats and go with the current. */
  function createTileTexture(wanted) {
    const values = new Uint16Array(SPAN * SPAN * CHANNELS * wanted.length);
    const place = new Float64Array(CHANNELS);
    let at = 0;
    for (const tile of wanted) {
      const writeCell = createCellWriter(tile);
      for (let r = 0; r < SPAN; r++)
        for (let c = 0; c < SPAN; c++) {
          writeCell(place, c, r);
          for (let k = 0; k < CHANNELS; k++) values[at++] = THREE.DataUtils.toHalfFloat(place[k]);
        }
    }
    const texture = new THREE.DataArrayTexture(values, SPAN, SPAN, wanted.length);
    texture.format = THREE.RGBAFormat;
    texture.type = THREE.HalfFloatType;
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return WeirPool.util.releaseAfterUpload(texture);
  }

  /**
   * Make a small texture that gives the layer of each square of the grid.
   * @returns {{index: THREE.DataTexture, area: THREE.Vector4}} The texture, and what it covers: its north-west corner in metres,
   *   and its columns and rows.
   */
  function createIndexTexture(wanted) {
    const [columns, rows] = ["column", "row"].map((axis) => wanted.map((tile) => tile[axis]));
    const first = { column: Math.min(...columns), row: Math.min(...rows) };
    const across = Math.max(...columns) - first.column + 1;
    const down = Math.max(...rows) - first.row + 1;
    const layers = new Uint8Array(across * down).fill(NO_LAYER);
    wanted.forEach(({ column, row }, layer) => {
      layers[(row - first.row) * across + column - first.column] = layer;
    });
    const index = new THREE.DataTexture(layers, across, down, THREE.RedFormat);
    index.unpackAlignment = 1;
    index.needsUpdate = true;
    const { minX, minZ } = tiles.boundsOf(first);
    return { index, area: new THREE.Vector4(minX, minZ, across, down) };
  }

  const wanted = listTiles();
  const { index, area } = createIndexTexture(wanted);

  return {
    /** What a material that uses the shader code needs among its uniforms. */
    uniforms: {
      fieldTiles: { value: createTileTexture(wanted) },
      tileIndex: { value: index },
      tileGrid: { value: area },
      outflow: { value: new THREE.Vector2(outflow.x, outflow.z) },
    },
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
