/*
 * The river's flow over the weir and down the tidal river: how fast the water runs at each place for a flow in cumecs
 * (cubic metres a second).
 *
 * The pattern is worked out once, on a metre-wide grid, by finding the levels that carry the water from the weir to the
 * downstream edge. It runs fast in deep midstream and in narrows and slowly by the banks, and goes round pontoons and
 * moored boats, leaving slack water behind them. Only its speed then changes with the flow.
 */
WeirPool.riverFlow = (() => {
  const { world, util } = WeirPool;
  const { clamp, lerp, smoothstep, closestOnPolyline } = util;

  /**
   * Flows in cumecs. The most is a little over the 507 of February 2014, the highest daily peak from 1990 to 2026 at the
   * Environment Agency's Kingston gauge, just upstream. The usual one is that of a dry spell. Above the strong one, rowers and trippers stay ashore.
   */
  const FLOW = { most: 600, usual: 5, strong: 100 };
  /** The flow that the pattern's speeds are worked out for. */
  const PATTERN_FLOW = 100;
  /** Depth in metres at the bank and in mid-river, and how far out from the bank the bed goes on falling. */
  const BED = { edge: 0.8, middle: 3.4, reach: 14 };
  /** How the river deepens as it rises, which takes up part of a greater flow: the share it adds at a flow, and the curve of it. */
  const RISE = { share: 0.5, at: 300, curve: 0.7 };
  /** Slack water downstream of anything in the way: how far it reaches in metres, and the share of the current left close behind. */
  const LEE = { reach: 16, share: 0.1 };
  const OBSTACLE_MARGIN = 0.2;
  /** Metres from the weir between which its water joins the river, just clear of the weir's own bank in the clearance field. */
  const INFLOW = { from: 3, to: 6 };
  const SOLVER = { most: 400, accuracy: 1e-2, reach: 8 };
  /** Speed in m/s that the pattern never quite reaches, however tight the squeeze between moored boats. */
  const FASTEST = 1.4;
  /** Share of the weir's surface jets that carries a hull along. */
  const JET_SHARE = 0.25;
  /** How the weir's white water grows with the flow: 1 at the usual flow. */
  const VIGOUR = { least: 0.6, curve: 0.3 };
  /** Wave height multiplier added for each m/s of current. */
  const CHOP_PER_SPEED = 0.5;

  const { columns, rows } = world.field;
  const { minX, minZ } = world.bounds;
  const WET = 1;
  /** The four neighbours of a cell, as steps through the grid. */
  const SIDES = [-1, 1, -columns, columns];

  const middleOf = (cell) => [
    minX + (cell % columns) + 0.5,
    minZ + Math.floor(cell / columns) + 0.5,
  ];

  /**
   * Find the cells of open water that are joined to the downstream edge, leaving out obstacles.
   * @returns {{wet: Uint8Array, cells: Int32Array, reaches: Int32Array}} A mark for each cell of the grid that is one; the cells, in
   *   order; and the number of the reach that each cell of the grid is in, counting up from the downstream edge. Water only
   *   passes between neighbouring reaches.
   */
  function findWetCells() {
    const wet = new Uint8Array(columns * rows);
    const isOpen = (cell) =>
      world.field.values[cell] > 0 &&
      world.testReachRoom(...middleOf(cell)).distance > OBSTACLE_MARGIN;
    const found = [];
    const away = new Int32Array(columns * rows);
    for (let cell = columns; cell < columns * 2; cell++)
      if (isOpen(cell)) {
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
      reaches: away.map((steps) => Math.floor(steps / SOLVER.reach)),
    };
  }

  /** Measure the depth of water in every cell, from its distance to the bank. */
  function measureDepths(cells) {
    const depths = new Float32Array(columns * rows);
    for (const cell of cells)
      depths[cell] = lerp(BED.edge, BED.middle, smoothstep(0, BED.reach, world.bankRoom[cell]));
    return depths;
  }

  /** Share the flow over the weir out among the cells at its foot, by how hard it discharges there. */
  function findInflow(cells) {
    const inflow = new Float64Array(columns * rows);
    const [xs, zs] = [0, 1].map((axis) => world.weir.map((corner) => corner[axis]));
    let total = 0;
    for (const cell of cells) {
      const [x, z] = middleOf(cell);
      if (
        x < Math.min(...xs) - INFLOW.to ||
        x > Math.max(...xs) + INFLOW.to ||
        z < Math.min(...zs) - INFLOW.to ||
        z > Math.max(...zs) + INFLOW.to
      )
        continue;
      const { distance, along } = closestOnPolyline(x, z, world.weir);
      if (distance < INFLOW.from || distance > INFLOW.to) continue;
      inflow[cell] = world.weirStrength(along);
      total += inflow[cell];
    }
    for (const cell of cells) inflow[cell] *= PATTERN_FLOW / total;
    return inflow;
  }

  /** Find how easily a metre's width of water of some depth flows, by Manning's rule that deeper water runs faster. */
  const easeAt = (depth) => depth ** (5 / 3);

  /** Tell whether a cell of water is on the downstream edge, and how easily it flows out, over the half metre to the edge itself. */
  const isAtEdge = (cell) => cell < columns * 2;
  const outletEase = (depth) => easeAt(depth) * 2;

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
   *   (the last, unused entry if dry), the ease of flow out past the downstream edge, the sum of them all, and the inflow.
   */
  function listEquations({ wet, cells }, ease, depths, inflow) {
    const spare = cells.length;
    const entryOf = new Int32Array(columns * rows).fill(spare);
    cells.forEach((cell, i) => (entryOf[cell] = i));
    const [east, south, outlet, total, left] = Array.from(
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
      outlet[i] = isAtEdge(cell) ? outletEase(depths[cell]) : 0;
      total[i] = east[i] + ease.east[cell - 1] + south[i] + ease.south[cell - columns] + outlet[i];
    });
    return { east, south, below, above, outlet, total, left };
  }

  /**
   * Prepare to correct the levels of whole reaches at once, as if each were a single pool in a chain, which settles the
   * long slope of the river quickly.
   * @returns {(left: Float64Array) => Float64Array} A function from the water left over in each cell to a correction for
   *   each reach.
   */
  function createReachSolver(reachOf, { east, south, below, outlet }) {
    const count = reachOf.reduce((most, reach) => Math.max(most, reach), 0) + 1;
    const [diagonal, link, factor, change] = Array.from(
      { length: 4 },
      () => new Float64Array(count),
    );
    /** Join two reaches by the water that passes between a cell of each. */
    function join(a, b, ease) {
      if (!ease || a === b) return;
      diagonal[a] += ease;
      diagonal[b] += ease;
      link[Math.max(a, b)] += ease;
    }
    reachOf.forEach((reach, i) => {
      diagonal[reach] += outlet[i];
      join(reach, reachOf[i + 1], east[i]);
      join(reach, reachOf[below[i]], south[i]);
    });
    for (let i = 1; i < count; i++) {
      factor[i] = link[i] / diagonal[i - 1];
      diagonal[i] -= factor[i] * link[i];
    }
    return (left) => {
      change.fill(0);
      for (let i = 0; i < reachOf.length; i++) change[reachOf[i]] += left[i];
      for (let i = 1; i < count; i++) change[i] += factor[i] * change[i - 1];
      change[count - 1] /= diagonal[count - 1];
      for (let i = count - 2; i >= 0; i--)
        change[i] = (change[i] + link[i + 1] * change[i + 1]) / diagonal[i];
      return change;
    };
  }

  /**
   * Find the water levels that carry the inflow away to the downstream edge, by conjugate gradients, preconditioned
   * cell by cell (incomplete Cholesky) and reach by reach.
   * @returns {Float64Array} The level in each cell of the grid, in units that only their differences matter for.
   */
  function solveLevels({ cells, reaches }, equations) {
    const { east, south, below, above, total, left } = equations;
    const count = cells.length;
    const [levels, step, eased, pushed, pivot] = Array.from(
      { length: 5 },
      () => new Float64Array(count + 1),
    );
    const reachOf = cells.map((cell) => reaches[cell]);
    const correctReaches = createReachSolver(reachOf, equations);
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
          (eased[i] + (east[i] * eased[i + 1] + south[i] * eased[below[i]]) * pivot[i]) * pivot[i];
      const change = correctReaches(left);
      let product = 0;
      for (let i = 0; i < count; i++) {
        eased[i] += change[reachOf[i]];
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
    const target = product * SOLVER.accuracy ** 2;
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

  /** Turn water levels into velocities in m/s, as x and z for each cell. */
  function findVelocities(cells, { east, south }, depths, levels) {
    const velocities = new Float32Array(columns * rows * 2);
    for (const c of cells) {
      const flowTo = (ease, from, to) => ease * (levels[from] - levels[to]);
      const outflow = isAtEdge(c) ? -outletEase(depths[c]) * levels[c] : 0;
      velocities[c * 2] =
        (flowTo(east[c], c, c + 1) + flowTo(east[c - 1], c - 1, c)) / 2 / depths[c];
      velocities[c * 2 + 1] =
        (flowTo(south[c], c, c + columns) +
          (outflow || flowTo(south[c - columns], c - columns, c))) /
        2 /
        depths[c];
    }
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
      if (!wet[at]) return metres;
    }
    return Infinity;
  }

  /** Slow the water in the lee of anything that stands in the current. */
  function addLees({ wet, cells }, velocities) {
    const sheltered = velocities.slice();
    for (const cell of cells) {
      const [x, z] = middleOf(cell);
      if (closestOnPolyline(x, z, world.weir).distance < LEE.reach + INFLOW.to) continue;
      const metres = metresToShelter(cell, wet, velocities);
      if (metres === Infinity) continue;
      const share = lerp(LEE.share, 1, smoothstep(0, LEE.reach, metres - 1));
      sheltered[cell * 2] *= share;
      sheltered[cell * 2 + 1] *= share;
    }
    return sheltered;
  }

  /** Work out the pattern of the current at the flow it is worked out for. */
  function createPattern() {
    const water = findWetCells();
    const depths = measureDepths(water.cells);
    const ease = measureEase(water, depths);
    const equations = listEquations(water, ease, depths, findInflow(water.cells));
    const levels = solveLevels(water, equations);
    const velocities = findVelocities(water.cells, ease, depths, levels);
    return addLees(water, capSpeeds(water.cells, velocities));
  }

  /** Average the current across the downstream edge, for the river beyond. */
  function averageOutflow() {
    const total = { x: 0, z: 0, count: 0 };
    for (let cell = columns; cell < columns * 2; cell++) {
      if (!pattern[cell * 2 + 1]) continue;
      total.x += pattern[cell * 2];
      total.z += pattern[cell * 2 + 1];
      total.count++;
    }
    return { x: total.x / total.count, z: total.z / total.count };
  }

  const pattern = createPattern();
  const outflow = averageOutflow();
  let cumecs = FLOW.usual;

  /** Find how fast the river runs now, as a multiple of the pattern's speeds. */
  function scale() {
    const deepening = 1 + RISE.share * (cumecs / RISE.at) ** RISE.curve;
    const patternDeepening = 1 + RISE.share * (PATTERN_FLOW / RISE.at) ** RISE.curve;
    return ((cumecs / PATTERN_FLOW) * patternDeepening) / deepening;
  }

  /** Find how vigorous the weir is now, as a multiple of its usual white water. */
  const weirVigour = () =>
    VIGOUR.least + (1 - VIGOUR.least) * (cumecs / FLOW.usual) ** VIGOUR.curve;

  /**
   * Find the river's current at a point, leaving out the weir's surface jets.
   * @returns {{x: number, z: number}} Metres per second; none on land or in the locks.
   */
  function streamAt(x, z) {
    const u = clamp(x - minX - 0.5, 0, columns - 1.001);
    const v = clamp(z - minZ - 0.5, 1, rows - 1.001);
    const [column, row] = [Math.floor(u), Math.floor(v)];
    const at = (row * columns + column) * 2;
    const below = at + columns * 2;
    const speed = scale();
    const read = (axis) =>
      speed *
      lerp(
        lerp(pattern[at + axis], pattern[at + 2 + axis], u - column),
        lerp(pattern[below + axis], pattern[below + 2 + axis], u - column),
        v - row,
      );
    return { x: read(0), z: read(1) };
  }

  /**
   * Find the current that carries a floating hull along at a point: the river's, and the weir's jets near its foot.
   * @returns {{x: number, z: number}} Metres per second.
   */
  function currentAt(x, z) {
    const stream = streamAt(x, z);
    const { flowX, flowZ } = world.turbulence(x, z);
    const jet = JET_SHARE * weirVigour();
    return { x: stream.x + flowX * jet, z: stream.z + flowZ * jet };
  }

  /**
   * Find the wave height multiplier at a point, matching the vertex shader in water.js.
   * @param {number} x Map position.
   * @param {number} z Map position.
   * @param {number} [weirChop] The multiplier that the weir causes there at its usual flow, if already known.
   */
  function chopAt(x, z, weirChop = world.turbulence(x, z).chop) {
    const stream = streamAt(x, z);
    return 1 + (weirChop - 1) * weirVigour() + Math.hypot(stream.x, stream.z) * CHOP_PER_SPEED;
  }

  /** Set the flow in cumecs, kept within what the river can carry. */
  function setCumecs(wanted) {
    cumecs = clamp(wanted, 0, FLOW.most);
  }

  return {
    FLOW,
    CHOP_PER_SPEED,
    pattern: { values: pattern, columns, rows, outflow },
    cumecs: () => cumecs,
    setCumecs,
    scale,
    weirVigour,
    currentAt,
    chopAt,
    isStrong: () => cumecs > FLOW.strong,
  };
})();
