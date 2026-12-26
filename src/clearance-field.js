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
   * @returns {{canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, trace: Function, square: Function}} The canvas; trace
   *   begins a path through map positions; and square fills a square around one, given half its width in metres.
   */
  function createSheet({ minX, maxX, minZ, maxZ }, scale) {
    const canvas = document.createElement("canvas");
    canvas.width = (maxX - minX) * scale;
    canvas.height = (maxZ - minZ) * scale;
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

  /** One-dimensional squared distance transform (Felzenszwalb and Huttenlocher). */
  function distancePass(values, start, stride, count, scratch) {
    const { line, sites, edges } = scratch;
    for (let i = 0; i < count; i++) line[i] = values[start + i * stride];
    let last = 0;
    sites[0] = 0;
    edges[0] = -Infinity;
    edges[1] = Infinity;
    for (let q = 1; q < count; q++) {
      let crossing;
      do {
        const p = sites[last];
        crossing = (line[q] + q * q - (line[p] + p * p)) / (2 * (q - p));
      } while (crossing <= edges[last] && --last >= 0);
      last++;
      sites[last] = q;
      edges[last] = crossing;
      edges[last + 1] = Infinity;
    }
    last = 0;
    for (let q = 0; q < count; q++) {
      while (edges[last + 1] < q) last++;
      const offset = q - sites[last];
      values[start + q * stride] = offset * offset + line[sites[last]];
    }
  }

  /** Square of the distance from every cell to the nearest cell accepted by a test, in cells. */
  function distanceTo(test, columns, rows) {
    const values = new Float64Array(columns * rows);
    for (let i = 0; i < values.length; i++) values[i] = test(i) ? 0 : 1e9;
    const size = Math.max(columns, rows) + 1;
    const scratch = {
      line: new Float64Array(size),
      sites: new Int32Array(size),
      edges: new Float64Array(size + 1),
    };
    for (let c = 0; c < columns; c++) distancePass(values, c, columns, rows, scratch);
    for (let r = 0; r < rows; r++) distancePass(values, r * columns, 1, columns, scratch);
    return values;
  }

  /** Read a map canvas into a test of whether each cell is dry, or marked as an obstacle. */
  function isDryIn(context) {
    const { width: columns, height: rows } = context.canvas;
    const pixels = context.getImageData(0, 0, columns, rows).data;
    return (i) => pixels[i * 4] < 128;
  }

  /**
   * Measure a rectangle of the map: metres of open water around each cell, negative on land.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} area The rectangle, a whole number of cells each way.
   * @param {(sheet: object) => void} drawWater Draws the water in white on a sheet from createSheet.
   * @param {(sheet: object) => void} [drawObstacles] Draws whatever stands in the water in black.
   * @param {number} [cell] Width of a cell in metres.
   * @returns {{values: Float32Array, bankRoom: Float32Array, columns: number, rows: number, minX: number, minZ: number}} The
   *   clearance; the metres from each cell of water to the bank, looking past obstacles; the size of both in cells; and the
   *   rectangle's north-west corner.
   */
  function measure(area, drawWater, drawObstacles = () => {}, cell = 1) {
    const sheet = createSheet(area, 1 / cell);
    const { canvas, context } = sheet;
    const { width: columns, height: rows } = canvas;
    drawWater(sheet);
    const toBank = distanceTo(isDryIn(context), columns, rows);
    drawObstacles(sheet);
    const isDry = isDryIn(context);
    const toLand = distanceTo(isDry, columns, rows);
    const toWater = distanceTo((i) => !isDry(i), columns, rows);
    const values = new Float32Array(columns * rows);
    for (let i = 0; i < values.length; i++)
      values[i] = (Math.sqrt(toLand[i]) - Math.sqrt(toWater[i])) * cell;
    const bankRoom = Float32Array.from(toBank, (square) => Math.sqrt(square) * cell);
    return { values, bankRoom, columns, rows, minX: area.minX, minZ: area.minZ };
  }

  /**
   * Measure the whole river roughly, for places far inland where only the sign and rough size of the clearance matter.
   * @param {Array<{minX: number, maxX: number, minZ: number, maxZ: number}>} areas The rectangles to take in. Places past their edges
   *   take the value there.
   * @param {(sheet: object) => void} drawWater As for measure.
   * @returns {(x: number, z: number) => number} A function that gives the clearance at a map position.
   */
  function measureCoarsely(areas, drawWater) {
    const [west, north] = ["minX", "minZ"].map((side) =>
      Math.floor(Math.min(...areas.map((area) => area[side])) / COARSE_CELL),
    );
    const [east, south] = ["maxX", "maxZ"].map((side) =>
      Math.ceil(Math.max(...areas.map((area) => area[side])) / COARSE_CELL),
    );
    const [minX, maxX, minZ, maxZ] = [west, east, north, south].map((edge) => edge * COARSE_CELL);
    const area = grid.grow({ minX, maxX, minZ, maxZ }, APRON);
    const { values, columns, rows } = measure(area, drawWater, undefined, COARSE_CELL);
    return (x, z) => {
      const u = clamp((x - area.minX) / COARSE_CELL - 0.5, 0, columns - 1.001);
      const v = clamp((z - area.minZ) / COARSE_CELL - 0.5, 0, rows - 1.001);
      const [c, r] = [Math.floor(u), Math.floor(v)];
      const i = r * columns + c;
      const top = lerp(values[i], values[i + 1], u - c);
      return lerp(top, lerp(values[i + columns], values[i + columns + 1], u - c), v - r);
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
    const whole = measure(grid.grow(area, JOIN_REACH), drawWater, drawObstacles);
    for (let z = area.minZ; z < area.maxZ; z++)
      for (let x = area.minX; x < area.maxX; x++) {
        const i = (z - raster.minZ) * raster.columns + x - raster.minX;
        const actual = whole.values[(z - whole.minZ) * whole.columns + x - whole.minX];
        if (raster.values[i] > 0 && actual > 0)
          raster.values[i] = Math.min(raster.values[i], actual);
      }
  }

  /**
   * Measure every reach and keep the results as tiles.
   * @param {object[]} reaches The reaches, each with:
   * @param {string} reaches[].id Its name.
   * @param {object} reaches[].area The rectangle to measure.
   * @param {object} reaches[].answersFor The rectangle of positions to use its tiles for, unless an earlier reach does.
   * @param {Array<{column: number, row: number}>} reaches[].tiles The tiles to keep.
   * @param {Function} reaches[].drawWater As for measure.
   * @param {Function} reaches[].drawObstacles As for measure.
   * @param {object} [reaches[].join] The water by a reach that this one was measured without, as for seeAcrossJoin.
   * @returns {{at: Function, takeRaster: Function}} Gives the clearance at a position, or undefined where there is no tile; and
   *   hands over what was measured for a reach, as returned by measure.
   */
  function create(reaches) {
    const field = WeirPool.createTiledField(1);
    const rasters = new Map();
    for (const { id, area, answersFor, tiles, drawWater, drawObstacles, join } of reaches) {
      const raster = measure(area, drawWater, drawObstacles);
      if (join) seeAcrossJoin(raster, join);
      field.add(raster, answersFor, tiles);
      rasters.set(id, raster);
    }

    /** Hand over a reach's raster, once only, so that its memory is freed when the taker has finished with it. */
    function takeRaster(id) {
      const raster = rasters.get(id);
      rasters.delete(id);
      return raster;
    }

    return { at: field.read, takeRaster };
  }

  return { APRON, JOIN_REACH, createSheet, measureCoarsely, create };
})();
