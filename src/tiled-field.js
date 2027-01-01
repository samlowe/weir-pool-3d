/*
 * Numbers known for every metre of the river, kept as square tiles. Each tile has a border of one cell copied from its
 * neighbours, so that a value between cells never needs a second tile. Supports per-reach insertion, lookup, export,
 * and eviction.
 */
WeirPool.createTiledField = (() => {
  const { tiles, util } = WeirPool;
  const { clamp, lerp } = util;
  /** Cells along the side of a stored tile, with its border. */
  const SPAN = tiles.SIZE + 2;

  /**
   * Copy a tile and its border out of a grid of cells a metre wide. Past the grid's own edge, the nearest cell is repeated.
   * @returns {Float32Array} The values, row by row.
   */
  function cutTile({ values, columns, rows, minX, minZ }, channels, tile) {
    const ground = tiles.boundsOf(tile);
    const [firstColumn, firstRow] = [ground.minX - minX - 1, ground.minZ - minZ - 1];
    const cut = new Float32Array(SPAN * SPAN * channels);
    for (let r = 0; r < SPAN; r++) {
      const row = clamp(firstRow + r, 0, rows - 1) * columns;
      for (let c = 0; c < SPAN; c++) {
        const from = (row + clamp(firstColumn + c, 0, columns - 1)) * channels;
        const to = (r * SPAN + c) * channels;
        for (let k = 0; k < channels; k++) cut[to + k] = values[from + k];
      }
    }
    return cut;
  }

  /**
   * Create a field that is filled in and evicted reach by reach.
   * @param {number} channels How many numbers are kept for each cell.
   */
  return (channels) => {
    const parts = [];

    /** Insert pre-cut tiles for a reach, replacing any existing entry with the same id. */
    function addTiles(id, { area, columns, rows, minX, minZ }, tileEntries) {
      if (id) remove(id);
      if (!tileEntries.length) return;
      const first = {
        column: Math.min(...tileEntries.map(([column]) => column)),
        row: Math.min(...tileEntries.map(([, row]) => row)),
      };
      const across = Math.max(...tileEntries.map(([column]) => column)) - first.column + 1;
      const down = Math.max(...tileEntries.map(([, row]) => row)) - first.row + 1;
      const kept = Array.from({ length: across * down });
      for (const [column, row, values] of tileEntries)
        kept[(row - first.row) * across + column - first.column] = values;
      const start = tiles.boundsOf(first);
      parts.push({
        id,
        area,
        kept,
        first,
        across,
        columns,
        rows,
        minX,
        minZ,
        eastOfTiles: minX - start.minX,
        southOfTiles: minZ - start.minZ,
      });
    }

    /**
     * Cut a reach's grid into tiles and keep them. The grid itself is not kept.
     * @param {object} grid The reach's values, row by row, in cells a metre wide.
     * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} area The positions that this reach answers for.
     * @param {Array<{column: number, row: number}>} wanted The tiles to keep.
     * @param {string} [id] Optional reach identifier for lookup, export, and eviction.
     */
    function add(grid, area, wanted, id = null) {
      const tileEntries = wanted.map((tile) => [
        tile.column,
        tile.row,
        cutTile(grid, channels, tile),
      ]);
      addTiles(
        id,
        { area, columns: grid.columns, rows: grid.rows, minX: grid.minX, minZ: grid.minZ },
        tileEntries,
      );
    }

    /** Tell whether tiles for a reach id are currently loaded. */
    const has = (id) => parts.some((part) => part.id === id);

    /** Remove a reach's stored tiles so its CPU memory is freed on eviction. */
    function remove(id) {
      for (let i = parts.length - 1; i >= 0; i--) {
        if (parts[i].id === id) parts.splice(i, 1);
      }
    }

    /** Export a reach's stored tiles and grid metadata for baking. */
    function exportPart(id) {
      const part = parts.find((each) => each.id === id);
      if (!part) return null;
      const tileEntries = [];
      for (let i = 0; i < part.kept.length; i++) {
        const values = part.kept[i];
        if (!values) continue;
        const column = part.first.column + (i % part.across);
        const row = part.first.row + Math.floor(i / part.across);
        tileEntries.push([column, row, values]);
      }
      return {
        columns: part.columns,
        rows: part.rows,
        minX: part.minX,
        minZ: part.minZ,
        tiles: tileEntries,
      };
    }

    /** Find the reach that answers for a position. */
    function partAt(x, z) {
      for (const part of parts) {
        const { minX, maxX, minZ, maxZ } = part.area;
        if (x >= minX && x < maxX && z >= minZ && z < maxZ) return part;
      }
      return undefined;
    }

    /**
     * Read the field at a position, smoothly between the middles of cells.
     * @param {number} x Map position.
     * @param {number} z Map position.
     * @param {number} [channel] Which of the numbers kept there to read.
     * @returns {number|undefined} The value, or undefined where there is no tile.
     */
    function read(x, z, channel = 0) {
      const part = partAt(x, z);
      if (!part) return undefined;
      const u = clamp(x - part.minX - 0.5, 0, part.columns - 1.001);
      const v = clamp(z - part.minZ - 0.5, 0, part.rows - 1.001);
      const tileColumn = Math.floor((u + 0.5 + part.eastOfTiles) / tiles.SIZE);
      const tileRow = Math.floor((v + 0.5 + part.southOfTiles) / tiles.SIZE);
      if (tileColumn < 0 || tileColumn >= part.across) return undefined;
      const values = part.kept[tileRow * part.across + tileColumn];
      if (!values) return undefined;
      const c = Math.floor(u);
      const r = Math.floor(v);
      const column = c + part.eastOfTiles - tileColumn * tiles.SIZE + 1;
      const row = r + part.southOfTiles - tileRow * tiles.SIZE + 1;
      const i = (row * SPAN + column) * channels + channel;
      const below = i + SPAN * channels;
      const top = lerp(values[i], values[i + channels], u - c);
      const bottom = lerp(values[below], values[below + channels], u - c);
      return lerp(top, bottom, v - r);
    }

    /**
     * Find a stored tile, for reading many cells at once. Away from its border, each cell has what read gives for the cell's middle.
     * @param {{column: number, row: number}} tile Which one.
     * @returns {Float32Array|null|undefined} Its cells with their border, row by row; null if the reach that answers for and covers
     *   all of it has no such tile, so that read gives undefined throughout; or undefined if no single reach does.
     */
    function tileAt(tile) {
      const { minX, maxX, minZ, maxZ } = tiles.boundsOf(tile);
      const part = partAt(minX, minZ);
      if (!part || partAt(maxX - 1, maxZ - 1) !== part) return undefined;
      const { minX: west, minZ: north, columns, rows } = part;
      if (minX < west || maxX >= west + columns || minZ < north || maxZ >= north + rows)
        return undefined;
      const across = Math.round((minX - west + part.eastOfTiles) / tiles.SIZE);
      const down = Math.round((minZ - north + part.southOfTiles) / tiles.SIZE);
      if (across < 0 || across >= part.across) return null;
      return part.kept[down * part.across + across] ?? null;
    }

    return { add, addTiles, has, remove, exportPart, read, tileAt };
  };
})();
