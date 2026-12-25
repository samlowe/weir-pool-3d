/*
 * Works out the pattern of the current through one reach of the river, on a metre-wide grid, by finding the water levels
 * that carry a flow from where it joins to the reach's downstream end.
 */
WeirPool.solveReachFlow = (() => {
  const { lerp, smoothstep } = WeirPool.util;

  /** Depth in metres at the bank and in mid-river, and how far out from the bank the bed goes on falling. */
  const BED = { edge: 0.8, middle: 3.4, reach: 14 };
  /** Slack water downstream of anything in the way: how far it reaches in metres, and the share of the current left close behind. */
  const LEE = { reach: 16, share: 0.1 };
  const SOLVER = { most: 400, accuracy: 1e-2, reach: 8 };
  /** Speed in m/s that the pattern never quite reaches, however tight the squeeze between moored boats. */
  const FASTEST = 1.4;
  /** Metres below the cut from the reach above over which the current turns to its own way. */
  const JOINING_REACH = 40;
  const WET = 1;
  /** The way out through each side of a reach, in cells east and south. */
  const OUTWARDS = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };

  /** Find how easily a metre's width of water of some depth flows, by Manning's rule that deeper water runs faster. */
  const easeAt = (depth) => depth ** (5 / 3);
  /** Find how easily water flows out over a cut, which is half a metre from the middle of the cells beside it. */
  const outletEase = (depth) => easeAt(depth) * 2;

  /**
   * Work out the current through a reach.
   * @param {object} problem What to solve.
   * @param {object} problem.raster The reach as measured by src/clearance-field.js, which is not kept.
   * @param {{columns: number, rows: number, minX: number, minZ: number}} problem.area The part of the raster to solve, in cells.
   *   Those round its edge are never water.
   * @param {(x: number, z: number) => boolean} problem.isClear Tells whether an open position is clear of obstacles that are not in the raster.
   * @param {(x: number, z: number) => number} problem.inflowAt How much water joins at a position, compared to others.
   * @param {number} problem.flow How much joins in all, in cumecs.
   * @param {object} [problem.inlet] The cut that the water joins over, if it comes from another reach.
   * @param {object} problem.outlet The cut that it leaves over. Each has a side of the area ("north", "south", "east" or "west"),
   *   and the range of x or z along it, from and to, if it is not the whole side.
   * @param {(x: number, z: number) => boolean} [problem.isTurbulent] Tells where the water is too rough for slack water to form in the lee of anything.
   * @param {number} [problem.accuracy] The error at which to stop, as a share of the first guess's.
   * @returns {{velocities: object, leaving: Map<number, number>, outflow: {x: number, z: number}}} Velocities in m/s, as a grid for
   *   src/tiled-field.js with x and z for each cell, and carried on by a cell past the cuts; the cumecs that leave over each metre of the
   *   outlet, by the x or z of its middle; and the average velocity over the outlet.
   */
  function solve({
    raster,
    area,
    isClear,
    inflowAt,
    flow,
    inlet: inletCut,
    outlet: outletCut,
    isTurbulent = () => false,
    accuracy = SOLVER.accuracy,
  }) {
    const { columns, rows, minX, minZ } = area;
    /** The four neighbours of a cell, as steps through the grid. */
    const SIDES = [-1, 1, -columns, columns];
    const outlet = describeCut(outletCut);
    const inlet = inletCut && describeCut(inletCut);
    const cuts = inlet ? [outlet, inlet] : [outlet];

    const middleOf = (cell) => [
      minX + (cell % columns) + 0.5,
      minZ + Math.floor(cell / columns) + 0.5,
    ];

    /** Find the cell of the raster that a cell of the area is. */
    const inRaster = (cell) =>
      (Math.floor(cell / columns) + minZ - raster.minZ) * raster.columns +
      (cell % columns) +
      minX -
      raster.minX;

    /**
     * Describe a cut across the river along a side of the area.
     * @returns {{isBeside: Function, along: Function, metresTo: Function, axis: number, outwards: number, past: number}} Tests whether a
     *   cell is beside the cut, and gives how far along it one is, as an x or z, and how far from it; the axis that runs over
     *   the cut (0 for x, 1 for z), and the way out along it (1 or -1); and the step from a cell beside it to the one past it.
     */
    function describeCut({ side, from = -Infinity, to = Infinity }) {
      const [stepX, stepZ] = OUTWARDS[side];
      const last = stepX + stepZ < 0 ? 1 : (stepX ? columns : rows) - 2;
      const along = (cell) => middleOf(cell)[stepX ? 1 : 0];
      const over = (cell) => (stepX ? cell % columns : Math.floor(cell / columns));
      return {
        isBeside: (cell) => over(cell) === last && along(cell) > from && along(cell) < to,
        along,
        metresTo: (cell) => Math.abs(over(cell) - last) + 0.5,
        axis: stepX ? 0 : 1,
        outwards: stepX + stepZ,
        past: stepX + stepZ * columns,
      };
    }

    /**
     * Find the cells of open water that are joined to the outlet, leaving out obstacles.
     * @returns {{wet: Uint8Array, cells: Int32Array, stretches: Int32Array}} A mark for each cell of the grid that is one; the cells, in
     *   order; and the number of the stretch that each cell of the grid is in, counting up from the outlet. Water only
     *   passes between neighbouring stretches.
     */
    function findWetCells() {
      const wet = new Uint8Array(columns * rows);
      const isOpen = (cell) => raster.values[inRaster(cell)] > 0 && isClear(...middleOf(cell));
      const found = [];
      const away = new Int32Array(columns * rows);
      for (let cell = columns; cell < columns * (rows - 1); cell++)
        if (outlet.isBeside(cell) && isOpen(cell)) {
          wet[cell] = WET;
          found.push(cell);
        }
      for (let i = 0; i < found.length; i++)
        for (const side of SIDES) {
          const cell = found[i] + side;
          const column = cell % columns;
          const isInside =
            cell >= columns && cell < columns * (rows - 1) && column > 0 && column < columns - 1;
          if (!isInside || wet[cell] || !isOpen(cell)) continue;
          wet[cell] = WET;
          away[cell] = away[found[i]] + 1;
          found.push(cell);
        }
      return {
        wet,
        cells: Int32Array.from(found).sort(),
        stretches: away.map((steps) => Math.floor(steps / SOLVER.reach)),
      };
    }

    /** Measure the depth of water in every cell, from its distance to the bank. */
    function measureDepths(cells) {
      const depths = new Float32Array(columns * rows);
      for (const cell of cells)
        depths[cell] = lerp(
          BED.edge,
          BED.middle,
          smoothstep(0, BED.reach, raster.bankRoom[inRaster(cell)]),
        );
      return depths;
    }

    /** Share the inflow out among the cells of water where it joins. */
    function findInflow(cells) {
      const inflow = new Float64Array(columns * rows);
      let total = 0;
      for (const cell of cells) {
        inflow[cell] = inflowAt(...middleOf(cell));
        total += inflow[cell];
      }
      if (!total) throw new Error("No water joins this reach of the river");
      for (const cell of cells) inflow[cell] *= flow / total;
      return inflow;
    }

    /** Find how easily water passes from each cell to the next one along (east) and down (south): not at all through an edge. */
    function measureEase({ wet, cells }, depths) {
      const east = new Float64Array(columns * rows);
      const south = new Float64Array(columns * rows);
      const between = (a, b) => (wet[b] ? easeAt((depths[a] + depths[b]) / 2) : 0);
      for (const cell of cells) {
        east[cell] = between(cell, cell + 1);
        south[cell] = between(cell, cell + columns);
      }
      return { east, south };
    }

    /**
     * Set out the equations for the water levels as a list with an entry for each cell of water, which is far quicker to work through than the
     * whole grid. The cell to the east of an entry is the next one, if water passes that way at all.
     * @returns {object} For each entry: the ease of flow to the cells east and south, the entries of the cells south and north
     *   (the last, unused entry if dry), the ease of flow out over the downstream cut, the sum of them all, and the inflow.
     */
    function listEquations({ wet, cells }, ease, depths, inflow) {
      const spare = cells.length;
      const entryOf = new Int32Array(columns * rows).fill(spare);
      cells.forEach((cell, i) => (entryOf[cell] = i));
      const [east, south, out, total, left] = Array.from(
        { length: 5 },
        () => new Float64Array(spare + 1),
      );
      const [below, above] = [columns, -columns].map((side) =>
        cells.map((cell) => (wet[cell + side] ? entryOf[cell + side] : spare)),
      );
      cells.forEach((cell, i) => {
        east[i] = ease.east[cell];
        south[i] = ease.south[cell];
        left[i] = inflow[cell];
        out[i] = outlet.isBeside(cell) ? outletEase(depths[cell]) : 0;
        total[i] = east[i] + ease.east[cell - 1] + south[i] + ease.south[cell - columns] + out[i];
      });
      return { east, south, below, above, out, total, left };
    }

    /**
     * Prepare to correct the levels of whole stretches at once, as if each were a single pool in a chain, which settles the
     * long slope of the river quickly.
     * @returns {(left: Float64Array) => Float64Array} A function from the water left over in each cell to a correction for
     *   each stretch.
     */
    function createStretchSolver(stretchOf, { east, south, below, out }) {
      const count = stretchOf.reduce((most, stretch) => Math.max(most, stretch), 0) + 1;
      const [diagonal, link, factor, change] = Array.from(
        { length: 4 },
        () => new Float64Array(count),
      );
      /** Join two stretches by the water that passes between a cell of each. */
      function join(a, b, ease) {
        if (!ease || a === b) return;
        diagonal[a] += ease;
        diagonal[b] += ease;
        link[Math.max(a, b)] += ease;
      }
      stretchOf.forEach((stretch, i) => {
        diagonal[stretch] += out[i];
        join(stretch, stretchOf[i + 1], east[i]);
        join(stretch, stretchOf[below[i]], south[i]);
      });
      for (let i = 1; i < count; i++) {
        factor[i] = link[i] / diagonal[i - 1];
        diagonal[i] -= factor[i] * link[i];
      }
      return (left) => {
        change.fill(0);
        for (let i = 0; i < stretchOf.length; i++) change[stretchOf[i]] += left[i];
        for (let i = 1; i < count; i++) change[i] += factor[i] * change[i - 1];
        change[count - 1] /= diagonal[count - 1];
        for (let i = count - 2; i >= 0; i--)
          change[i] = (change[i] + link[i + 1] * change[i + 1]) / diagonal[i];
        return change;
      };
    }

    /**
     * Find the water levels that carry the inflow away to the downstream cut, by conjugate gradients, preconditioned
     * cell by cell (incomplete Cholesky) and stretch by stretch.
     * @returns {Float64Array} The level in each cell of the grid, in units that only their differences matter for.
     */
    function solveLevels({ cells, stretches }, equations) {
      const { east, south, below, above, total, left } = equations;
      const count = cells.length;
      const [levels, step, eased, pushed, pivot] = Array.from(
        { length: 5 },
        () => new Float64Array(count + 1),
      );
      const stretchOf = cells.map((cell) => stretches[cell]);
      const correctStretches = createStretchSolver(stretchOf, equations);
      for (let i = 0; i < count; i++) {
        const north = above[i];
        const w = i ? east[i - 1] * pivot[i - 1] : 0;
        const n = south[north] * pivot[north];
        pivot[i] = 1 / Math.sqrt(total[i] - w * w - n * n);
      }

      /** Apply the preconditioner to the water left over in each cell, and return the product of the two. */
      function ease() {
        let west = 0;
        for (let i = 0; i < count; i++) {
          const north = above[i];
          eased[i] = (left[i] + west + south[north] * pivot[north] * eased[north]) * pivot[i];
          west = east[i] * pivot[i] * eased[i];
        }
        for (let i = count - 1; i >= 0; i--)
          eased[i] =
            (eased[i] + (east[i] * eased[i + 1] + south[i] * eased[below[i]]) * pivot[i]) *
            pivot[i];
        const change = correctStretches(left);
        let product = 0;
        for (let i = 0; i < count; i++) {
          eased[i] += change[stretchOf[i]];
          product += eased[i] * left[i];
        }
        return product;
      }

      /** Find the net flow out of every cell that the step would cause, and return the product of the two. */
      function push() {
        let product = 0;
        let west = 0;
        for (let i = 0; i < count; i++) {
          const north = above[i];
          pushed[i] =
            total[i] * step[i] -
            west -
            east[i] * step[i + 1] -
            south[i] * step[below[i]] -
            south[north] * step[north];
          west = east[i] * step[i];
          product += pushed[i] * step[i];
        }
        return product;
      }

      let product = ease();
      const target = product * accuracy ** 2;
      step.set(eased);
      for (let pass = 0; pass < SOLVER.most && product > target; pass++) {
        const share = product / push();
        for (let i = 0; i < count; i++) {
          levels[i] += share * step[i];
          left[i] -= share * pushed[i];
        }
        const before = product;
        product = ease();
        const kept = product / before;
        for (let i = 0; i < count; i++) step[i] = eased[i] + kept * step[i];
      }
      const grid = new Float64Array(columns * rows);
      cells.forEach((cell, i) => (grid[cell] = levels[i]));
      return grid;
    }

    /** Measure how much water passes over a cut in each cell beside it, in cumecs. */
    function measureCrossing(cut, water, depths, levels, inflow) {
      return new Map(
        Array.from(water.cells.filter(cut.isBeside), (cell) => [
          cell,
          cut === outlet ? outletEase(depths[cell]) * levels[cell] : inflow[cell],
        ]),
      );
    }

    /** Turn water levels into velocities in m/s, as x and z for each cell. */
    function findVelocities(cells, { east, south }, depths, levels, crossings) {
      const velocities = new Float32Array(columns * rows * 2);
      const flowTo = (ease, from, to) => ease * (levels[from] - levels[to]);
      const flowThrough = (c, ease, step) =>
        flowTo(ease[c], c, c + step) + flowTo(ease[c - step], c - step, c);
      for (const c of cells) {
        velocities[c * 2] = flowThrough(c, east, 1) / 2 / depths[c];
        velocities[c * 2 + 1] = flowThrough(c, south, columns) / 2 / depths[c];
      }
      cuts.forEach((cut, i) => {
        const way = cut === outlet ? cut.outwards : -cut.outwards;
        const [ease, step] = cut.axis ? [south, columns] : [east, 1];
        for (const [c, crossing] of crossings[i])
          velocities[c * 2 + cut.axis] =
            (flowThrough(c, ease, step) + way * crossing) / 2 / depths[c];
      });
      return velocities;
    }

    /**
     * Turn the current gradually to its own way where it joins from the reach above. That was solved as if the river ended at the
     * cut, so the water leaves it at right angles.
     */
    function turnFromInlet(cells, velocities) {
      if (!inlet) return velocities;
      for (const c of cells)
        velocities[c * 2 + 1 - inlet.axis] *= smoothstep(0, JOINING_REACH, inlet.metresTo(c));
      return velocities;
    }

    /** Hold back the fastest water, all but leaving the rest as it is. */
    function capSpeeds(cells, velocities) {
      for (const c of cells) {
        const speed = Math.hypot(velocities[c * 2], velocities[c * 2 + 1]);
        const share = (1 + (speed / FASTEST) ** 4) ** -0.25;
        velocities[c * 2] *= share;
        velocities[c * 2 + 1] *= share;
      }
      return velocities;
    }

    /** Metres upstream of a cell, following the current, to whatever shelters it; Infinity if nothing does within reach. */
    function metresToShelter(cell, wet, velocities) {
      let [x, z] = [(cell % columns) + 0.5, Math.floor(cell / columns) + 0.5];
      let at = cell;
      for (let metres = 1; metres <= LEE.reach; metres++) {
        const [flowX, flowZ] = [velocities[at * 2], velocities[at * 2 + 1]];
        const speed = Math.hypot(flowX, flowZ);
        if (speed < 1e-6) return Infinity;
        x -= flowX / speed;
        z -= flowZ / speed;
        at = Math.floor(z) * columns + Math.floor(x);
        if (!wet[at]) return inlet?.isBeside(at - inlet.past) ? Infinity : metres;
      }
      return Infinity;
    }

    /** Slow the water in the lee of anything that stands in the current. */
    function addLees({ wet, cells }, velocities) {
      const sheltered = velocities.slice();
      for (const cell of cells) {
        if (isTurbulent(...middleOf(cell))) continue;
        const metres = metresToShelter(cell, wet, velocities);
        if (metres === Infinity) continue;
        const share = lerp(LEE.share, 1, smoothstep(0, LEE.reach, metres - 1));
        sheltered[cell * 2] *= share;
        sheltered[cell * 2 + 1] *= share;
      }
      return sheltered;
    }

    /** Carry the current on by a cell past the cuts, so that it does not drop towards them. */
    function carryOver(velocities, crossings) {
      cuts.forEach(({ past }, i) => {
        for (const c of crossings[i].keys())
          velocities.copyWithin((c + past) * 2, c * 2, c * 2 + 2);
      });
      return velocities;
    }

    /** Average the current over the outlet. */
    function averageOutflow(velocities, crossing) {
      const total = { x: 0, z: 0, count: 0 };
      for (const cell of crossing.keys()) {
        if (!velocities[cell * 2 + outlet.axis]) continue;
        total.x += velocities[cell * 2];
        total.z += velocities[cell * 2 + 1];
        total.count++;
      }
      return { x: total.x / total.count, z: total.z / total.count };
    }

    const water = findWetCells();
    const depths = measureDepths(water.cells);
    const ease = measureEase(water, depths);
    const inflow = findInflow(water.cells);
    const levels = solveLevels(water, listEquations(water, ease, depths, inflow));
    const crossings = cuts.map((cut) => measureCrossing(cut, water, depths, levels, inflow));
    const even = findVelocities(water.cells, ease, depths, levels, crossings);
    const joined = turnFromInlet(water.cells, even);
    const values = carryOver(addLees(water, capSpeeds(water.cells, joined)), crossings);
    return {
      velocities: { ...area, values },
      leaving: new Map(Array.from(crossings[0], ([cell, cumecs]) => [outlet.along(cell), cumecs])),
      outflow: averageOutflow(values, crossings[0]),
    };
  }

  return solve;
})();
