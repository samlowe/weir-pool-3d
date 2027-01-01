/*
 * Works out how much open water there is around every place on the river. Each reach's water and whatever stands in it are
 * drawn on a canvas, the distance from every metre of it to land is measured, and the result is kept as tiles.
 */
WeirPool.clearanceField = (() => {
  const { util, tiles: grid } = WeirPool;
  const { clamp, lerp } = util;

  /**
   * Metres of the neighbouring reaches to draw around a reach, so that distances near its edges come out right. Nothing that
   * uses clearance looks further inland than 210 m.
   */
  const APRON = 240;
  /**
   * Metres from the edge between two reaches within which water in one may be nearest to a bank in the other. No stretch
   * of the river between reaches is twice as wide as this.
   */
  const JOIN_REACH = 60;
  /** Width in metres of the cells that the whole river is measured in, for places far from water. */
  const COARSE_CELL = 10;

  /**
   * Create a canvas over a rectangle of the map, all black, for drawing water in white.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} area What it covers, in metres.
   * @param {number} scale Pixels per metre.
   * @returns {{canvas: HTMLCanvasElement|OffscreenCanvas, context: CanvasRenderingContext2D, trace: Function, square: Function}} The canvas; trace
   *   begins a path through map positions; and square fills a square around one, given half its width in metres.
   */
  function createSheet({ minX, maxX, minZ, maxZ }, scale) {
    const canvas = util.createCanvas((maxX - minX) * scale, (maxZ - minZ) * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.fillStyle = "#000";
    context.fillRect(0, 0, canvas.width, canvas.height);
    return {
      canvas,
      context,
      trace(points) {
        context.beginPath();
        for (const [x, z] of points) context.lineTo((x - minX) * scale, (z - minZ) * scale);
      },
      square([x, z], half) {
        const size = half * 2 * scale;
        context.fillRect((x - minX - half) * scale, (z - minZ - half) * scale, size, size);
      },
    };
  }

  /** Stands for the distance to something that there is none of. It is squared, and must stay a whole number exactly. */
  const NOWHERE = 30000;

  /**
   * Count the cells from every cell to the nearest marked one straight up or down from it.
   * @param {Uint8Array} marks One for each cell, row by row.
   * @param {number} mark What the cells to look for are marked with.
   * @param {number} columns Cells in a row.
   * @returns {Uint16Array} The counts, or NOWHERE for a column without any.
   */
  function countDownColumns(marks, mark, columns) {
    const counts = new Uint16Array(marks.length);
    for (let i = 0; i < columns; i++) counts[i] = marks[i] === mark ? 0 : NOWHERE;
    for (let i = columns; i < marks.length; i++) {
      const above = counts[i - columns];
      counts[i] = marks[i] === mark ? 0 : above === NOWHERE ? NOWHERE : above + 1;
    }
    for (let i = marks.length - columns - 1; i >= 0; i--) {
      const below = counts[i + columns] + 1;
      if (below < counts[i]) counts[i] = below;
    }
    return counts;
  }

  /**
   * Prepare to find the squares of the distances to the nearest marked cell, in cells, a row at a time (Felzenszwalb and Huttenlocher).
   * @param {Uint8Array} marks As for countDownColumns.
   * @param {number} mark As for countDownColumns.
   * @param {number} columns Cells in a row.
   * @returns {(row: number, squares: Float64Array) => void} Fills in the squares for a row.
   */
  function createRowMeasurer(marks, mark, columns) {
    const counts = countDownColumns(marks, mark, columns);
    const line = new Float64Array(columns);
    const sites = new Int32Array(columns);
    const edges = new Float64Array(columns + 1);
    return (row, squares) => {
      const start = row * columns;
      let last = -1;
      for (let q = 0; q < columns; q++) {
        const count = counts[start + q];
        if (count === NOWHERE) continue;
        line[q] = count * count;
        let crossing = -Infinity;
        while (last >= 0) {
          const p = sites[last];
          crossing = (line[q] + q * q - (line[p] + p * p)) / (2 * (q - p));
          if (crossing > edges[last]) break;
          last--;
          crossing = -Infinity;
        }
        last++;
        sites[last] = q;
        edges[last] = crossing;
      }
      if (last < 0) {
        squares.fill(NOWHERE * NOWHERE);
        return;
      }
      edges[last + 1] = Infinity;
      for (let q = 0, i = 0; q < columns; q++) {
        while (edges[i + 1] < q) i++;
        const offset = q - sites[i];
        squares[q] = offset * offset + line[sites[i]];
      }
    };
  }

  /** Mark each cell of a map canvas that is dry, or has an obstacle, with 1. */
  function markDry({ canvas, context }) {
    const pixels = new Uint32Array(
      context.getImageData(0, 0, canvas.width, canvas.height).data.buffer,
    );
    const marks = new Uint8Array(pixels.length);
    for (let i = 0; i < marks.length; i++) marks[i] = (pixels[i] & 255) < 128 ? 1 : 0;
    return marks;
  }

  /**
   * Measure a rectangle of the map: metres of open water around each cell, negative on land. Only the rows asked for are worked
   * out, and the others are left at nought.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} area The rectangle, a whole number of cells each way.
   * @param {(sheet: object) => void} drawWater Draws the water in white on a sheet from createSheet.
   * @param {(sheet: object) => void} [drawObstacles] Draws whatever stands in the water in black.
   * @param {object} [options] How to measure it.
   * @param {number} [options.cell] Width of a cell in metres.
   * @param {{minZ: number, maxZ: number}} [options.wanted] The rows wanted, if not all: those between these positions, and one either side.
   * @returns {{values: Float32Array, measureBankRoom: () => Float32Array, columns: number, rows: number, minX: number, minZ: number}} The
   *   clearance; a function to find the metres from each cell of water to the bank, looking past obstacles; the size of both in cells; and the
   *   rectangle's north-west corner.
   */
  function measure(
    area,
    drawWater,
    drawObstacles = () => {},
    { cell = 1, wanted: { minZ, maxZ } = area } = {},
  ) {
    const sheet = createSheet(area, 1 / cell);
    const { width: columns, height: rows } = sheet.canvas;
    const first = Math.max(0, Math.floor((minZ - area.minZ) / cell) - 1);
    const end = Math.min(rows, Math.ceil((maxZ - area.minZ) / cell) + 1);
    drawWater(sheet);
    const banks = markDry(sheet);
    drawObstacles(sheet);
    const dry = markDry(sheet);
    const measureToLand = createRowMeasurer(dry, 1, columns);
    const measureToWater = createRowMeasurer(dry, 0, columns);
    const values = new Float32Array(columns * rows);
    const [toLand, toWater] = [new Float64Array(columns), new Float64Array(columns)];
    for (let row = first; row < end; row++) {
      measureToLand(row, toLand);
      measureToWater(row, toWater);
      for (let c = 0, i = row * columns; c < columns; c++, i++)
        values[i] = (dry[i] ? -Math.sqrt(toWater[c]) : Math.sqrt(toLand[c])) * cell;
    }

    /** Measure the distance from each cell to the bank, in the same rows. */
    function measureBankRoom() {
      const measureToBank = createRowMeasurer(banks, 1, columns);
      const bankRoom = new Float32Array(columns * rows);
      const toBank = new Float64Array(columns);
      for (let row = first; row < end; row++) {
        measureToBank(row, toBank);
        for (let c = 0, i = row * columns; c < columns; c++, i++)
          bankRoom[i] = Math.sqrt(toBank[c]) * cell;
      }
      return bankRoom;
    }

    return { values, measureBankRoom, columns, rows, minX: area.minX, minZ: area.minZ };
  }

  /**
   * Compute the coarse grid rectangle covering areas with an apron.
   * @param {Array<{minX: number, maxX: number, minZ: number, maxZ: number}>} areas Rectangles to cover.
   * @returns {{minX: number, maxX: number, minZ: number, maxZ: number, columns: number, rows: number}} Grid area and dimensions.
   */
  function coarseAreaOf(areas) {
    const [west, north] = ["minX", "minZ"].map((side) =>
      Math.floor(Math.min(...areas.map((area) => area[side])) / COARSE_CELL),
    );
    const [east, south] = ["maxX", "maxZ"].map((side) =>
      Math.ceil(Math.max(...areas.map((area) => area[side])) / COARSE_CELL),
    );
    const [minX, maxX, minZ, maxZ] = [west, east, north, south].map((edge) => edge * COARSE_CELL);
    const area = grid.grow({ minX, maxX, minZ, maxZ }, APRON);
    return {
      ...area,
      columns: (area.maxX - area.minX) / COARSE_CELL,
      rows: (area.maxZ - area.minZ) / COARSE_CELL,
    };
  }

  /** Width in metres of the squares that the banks past the last reach are sorted into. */
  const BANK_SQUARE = 40;

  /** Square of the distance from a point to a stretch of bank, in metres. */
  function squareToBank(x, z, [[ax, az], [bx, bz]]) {
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
  }

  /** Build a reader of the metres of water around a point past the downstream edge of the modelled area; negative on land. */
  function readBeyond({ water, islands, banks }) {
    const banksBySquare = new Map();

    /**
     * List the stretches of bank past the last reach that may be the nearest to a point, out of all of them, which are too many to
     * search each time. They are found once for each square of the map that is asked about.
     */
    function banksNear(x, z) {
      const [column, row] = [Math.floor(x / BANK_SQUARE), Math.floor(z / BANK_SQUARE)];
      const square = `${column},${row}`;
      if (!banksBySquare.has(square)) {
        const middle = [(column + 0.5) * BANK_SQUARE, (row + 0.5) * BANK_SQUARE];
        const distances = banks.map((bank) => Math.sqrt(squareToBank(...middle, bank)));
        const furthest = Math.min(...distances) + BANK_SQUARE * Math.SQRT2 + 1;
        banksBySquare.set(
          square,
          banks.filter((_, i) => distances[i] <= furthest),
        );
      }
      return banksBySquare.get(square);
    }

    return (x, z) => {
      let nearest = Infinity;
      for (const bank of banksNear(x, z)) nearest = Math.min(nearest, squareToBank(x, z, bank));
      const isAfloat =
        util.pointInPolygon(x, z, water) &&
        !islands.some((island) => util.pointInPolygon(x, z, island));
      return Math.sqrt(nearest) * (isAfloat ? 1 : -1);
    };
  }

  /**
   * Build a reader of the clearance in places that no reach has a tile for. The page and the Worker both use it, so that a reach is
   * planted alike by either.
   * @param {object} untiled Plain data that can be posted to a Worker:
   * @param {object|null} untiled.inland The whole river measured roughly, from measureCoarsely, or null with only the weir's reach.
   * @param {object} untiled.beyond The river past the last reach: the area about it, and its water, islands and stretches of bank.
   * @returns {(x: number, z: number) => number} A function that gives the clearance at a map position.
   */
  function readUntiled({ inland, beyond }) {
    const readPastLastReach = readBeyond(beyond);
    if (!inland) return readPastLastReach;
    const readInland = readCoarsely(inland);
    const { minX, maxX, minZ, maxZ } = beyond.area;
    return (x, z) =>
      x > minX && x < maxX && z > minZ && z < maxZ ? readPastLastReach(x, z) : readInland(x, z);
  }

  /** Build a bilinear reader over a coarse 10 m clearance grid. */
  function readCoarsely({ values, columns, rows, minX, minZ }) {
    return (x, z) => {
      const u = clamp((x - minX) / COARSE_CELL - 0.5, 0, columns - 1.001);
      const v = clamp((z - minZ) / COARSE_CELL - 0.5, 0, rows - 1.001);
      const [c, r] = [Math.floor(u), Math.floor(v)];
      const i = r * columns + c;
      const top = lerp(values[i], values[i + 1], u - c);
      return lerp(top, lerp(values[i + columns], values[i + columns + 1], u - c), v - r);
    };
  }

  /**
   * Measure the whole river roughly, for places far inland where only the sign and rough size of the clearance matter.
   * @param {Array<{minX: number, maxX: number, minZ: number, maxZ: number}>} areas The rectangles to take in.
   * @param {(sheet: object) => void} drawWater As for measure.
   * @param {Float32Array} [bakedValues] Optional pre-baked coarse grid values to reuse instead of rasterising.
   * @returns {{values: Float32Array, columns: number, rows: number, minX: number, minZ: number}} The grid, for readUntiled.
   */
  function measureCoarsely(areas, drawWater, bakedValues = null) {
    const area = coarseAreaOf(areas);
    const values = bakedValues ?? measure(area, drawWater, undefined, { cell: COARSE_CELL }).values;
    return {
      values,
      columns: area.columns,
      rows: area.rows,
      minX: area.minX,
      minZ: area.minZ,
    };
  }

  /**
   * Correct the clearance of a reach that was measured without the one it joins, and so could not see the banks there. Only
   * cells of water change, and only to come down to the true value. Land stays exactly as it was, as planting depends on it.
   * @param {object} raster The reach as returned by measure, whose clearance is changed.
   * @param {object} join The water about the edge between the two reaches:
   * @param {object} join.area The rectangle to correct, in whole metres.
   * @param {Function} join.drawWater As for measure, with both reaches.
   * @param {Function} join.drawObstacles As for measure, with both reaches.
   */
  function seeAcrossJoin(raster, { area, drawWater, drawObstacles }) {
    const whole = measure(grid.grow(area, JOIN_REACH), drawWater, drawObstacles, {
      wanted: area,
    });
    for (let z = area.minZ; z < area.maxZ; z++)
      for (let x = area.minX; x < area.maxX; x++) {
        const i = (z - raster.minZ) * raster.columns + x - raster.minX;
        const actual = whole.values[(z - whole.minZ) * whole.columns + x - whole.minX];
        if (raster.values[i] > 0 && actual > 0)
          raster.values[i] = Math.min(raster.values[i], actual);
      }
  }

  /**
   * Measure a single reach descriptor (including its optional join correction) and return its raster.
   * @param {object} descriptor Reach descriptor with area, answersFor, drawWater, drawObstacles, and optional join.
   * @returns {object} Measured raster with values, measureBankRoom, columns, rows, minX, minZ.
   */
  function measureReach({ area, answersFor, drawWater, drawObstacles, join }) {
    const isBounded = Number.isFinite(answersFor.minZ) && Number.isFinite(answersFor.maxZ);
    const raster = measure(area, drawWater, drawObstacles, {
      wanted: isBounded ? answersFor : area,
    });
    if (join) seeAcrossJoin(raster, join);
    return raster;
  }

  /**
   * Create a lazy, per-reach clearance field that loads reaches from pre-baked tiles or measures them on demand.
   * @param {object[]} reaches The reach descriptors.
   * @param {{eagerIds?: string[]}} [options] Reach ids to load immediately at startup; defaults to all reaches.
   * @returns {object} Field lookup, lazy ensure/release, export, and takeRaster functions.
   */
  function create(reaches, { eagerIds = null } = {}) {
    const field = WeirPool.createTiledField(1);
    const descriptors = new Map(reaches.map((reach) => [reach.id, reach]));
    const rasters = new Map();
    const span = grid.SIZE + 2;

    /** Load a reach into the field from pre-baked tiles if valid, otherwise measure it at runtime. */
    function ensure(id) {
      if (field.has(id)) return true;
      const desc = descriptors.get(id);
      if (!desc) return false;
      const bakedFields = WeirPool.bakedFields;
      const baked = WeirPool.BAKED_FIELDS?.[id];
      if (bakedFields?.isClearanceValid(id, baked)) {
        try {
          const { columns, rows, minX, minZ, tiles } = baked.clearance;
          const decoded = tiles.map(([col, row, text]) => [
            col,
            row,
            bakedFields.decodeClearance(text, span, span, 1),
          ]);
          field.addTiles(id, { area: desc.answersFor, columns, rows, minX, minZ }, decoded);
          bakedFields.recordSource(id, "clearance", "baked");
          return true;
        } catch (error) {
          console.warn(`Malformed baked clearance for ${id}, recomputing:`, error.message);
        }
      }
      const raster = measureReach(desc);
      field.add(raster, desc.answersFor, desc.tiles, id);
      rasters.set(id, raster);
      bakedFields?.recordSource(id, "clearance", baked ? "worked out (stale)" : "worked out");
      return true;
    }

    /** Release a reach's clearance tiles and any cached raster. */
    function release(id) {
      if (id === "weir") return;
      field.remove(id);
      rasters.delete(id);
    }

    /** Hand over a reach's raster (measuring lazily if not cached), once only, so memory is freed after flow solving. */
    function takeRaster(id) {
      let raster = rasters.get(id);
      if (raster) {
        rasters.delete(id);
      } else {
        const desc = descriptors.get(id);
        if (!desc) return null;
        raster = measureReach(desc);
      }
      const { measureBankRoom, ...rest } = raster;
      return { ...rest, bankRoom: measureBankRoom() };
    }

    const toLoad = eagerIds ?? reaches.map(({ id }) => id);
    for (const id of toLoad) ensure(id);

    return {
      at: field.read,
      tileAt: field.tileAt,
      has: field.has,
      ensure,
      release,
      exportPart: field.exportPart,
      takeRaster,
    };
  }

  return {
    APRON,
    JOIN_REACH,
    COARSE_CELL,
    createSheet,
    measure,
    measureReach,
    coarseAreaOf,
    readUntiled,
    measureCoarsely,
    create,
  };
})();
