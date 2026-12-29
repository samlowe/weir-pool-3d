/* Finds a way for the lifeboat round pontoons and banks, from wherever it lies to its usual course. */

/**
 * Search the water around two points for a comfortable way between them, on a grid of metre squares. A long way is searched
 * for in bigger squares, which keeps it quick, and stays further out from the banks, so that it can be taken at speed.
 * @param {{x: number, z: number}} from Where the lifeboat lies.
 * @param {{x: number, z: number}} to Where it should come out, in open water.
 * @param {(x: number, z: number) => number} roomAt Metres of open water around a point.
 * @param {number} spacing Metres between the points returned.
 * @returns {Array<{x: number, z: number}>|null} Evenly spaced points, or null if there is no way through.
 */
WeirPool.findWayOut = (from, to, roomAt, spacing) => {
  const { lerp } = WeirPool.util;
  const LEAST_ROOM = 1.25;
  const LEAST_ROOM_KEPT = 3;
  /** Water in which the ends of the hull are near a bank, in metres of room, and how much further it is worth going to keep out of it. */
  const TIGHT = { room: 4, worth: 4 };
  const LONG_WAY = 150;
  const isLong = Math.hypot(to.x - from.x, to.z - from.z) > LONG_WAY;
  const SQUARE = isLong ? 2 : 1;
  const EASY_ROOM = isLong ? 18 : 6;
  const MAX_SQUARES = 60000;
  const STEPS = [-1, 0, 1].flatMap((dx) =>
    [-1, 0, 1]
      .filter((dz) => dx || dz)
      .map((dz) => ({ dx, dz, length: Math.hypot(dx, dz) * SQUARE })),
  );

  const keyOf = (column, row) => (column + 5000) * 10000 + row + 5000;
  const goal = {
    column: Math.round((to.x - from.x) / SQUARE),
    row: Math.round((to.z - from.z) / SQUARE),
  };
  const remaining = (column, row) => Math.hypot(goal.column - column, goal.row - row) * SQUARE;
  const squares = new Map();
  const heap = [];

  /** Add a square to the search's queue, which is kept as a binary heap by estimated cost. */
  function enqueue(square) {
    let i = heap.push(square) - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].estimate <= square.estimate) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = square;
  }

  /** Take the most promising square from the queue. */
  function dequeue() {
    const best = heap[0];
    const last = heap.pop();
    if (!heap.length) return best;
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && heap[child + 1].estimate < heap[child].estimate) child++;
      if (heap[child].estimate >= last.estimate) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
    return best;
  }

  /** Walk back from a square to the start, returning map positions in order of travel. */
  function trace(square) {
    const points = [];
    for (let at = square; at; at = at.before)
      points.push({ x: from.x + at.column * SQUARE, z: from.z + at.row * SQUARE });
    return points.reverse();
  }

  /** Round off the corners that the grid leaves, without straying into tight water. */
  function smooth(points) {
    for (let pass = 0; pass < 12; pass++)
      for (let i = 1; i < points.length - 1; i++) {
        const [before, here, after] = [points[i - 1], points[i], points[i + 1]];
        const x = lerp(here.x, (before.x + after.x) / 2, 0.6);
        const z = lerp(here.z, (before.z + after.z) / 2, 0.6);
        if (roomAt(x, z) >= Math.min(LEAST_ROOM_KEPT, roomAt(here.x, here.z))) points[i] = { x, z };
      }
    return points;
  }

  /** Space points evenly along a line. */
  function respace(points) {
    const spaced = [];
    let due = spacing;
    for (let i = 1; i < points.length; i++) {
      const [before, here] = [points[i - 1], points[i]];
      const length = Math.hypot(here.x - before.x, here.z - before.z);
      for (; due <= length; due += spacing)
        spaced.push({
          x: lerp(before.x, here.x, due / length),
          z: lerp(before.z, here.z, due / length),
        });
      due -= length;
    }
    return spaced;
  }

  const start = { column: 0, row: 0, cost: 0, estimate: remaining(0, 0), before: null };
  squares.set(keyOf(0, 0), start);
  enqueue(start);
  while (heap.length && squares.size < MAX_SQUARES) {
    const here = dequeue();
    if (here.isDone) continue;
    here.isDone = true;
    if (here.column === goal.column && here.row === goal.row) return respace(smooth(trace(here)));
    for (const { dx, dz, length } of STEPS) {
      const [column, row] = [here.column + dx, here.row + dz];
      const key = keyOf(column, row);
      const known = squares.get(key);
      if (known?.isDone) continue;
      const room = known?.room ?? roomAt(from.x + column * SQUARE, from.z + row * SQUARE);
      if (room < LEAST_ROOM) continue;
      const crowding =
        1 +
        2.5 * Math.max(0, 1 - room / EASY_ROOM) +
        TIGHT.worth * Math.max(0, 1 - room / TIGHT.room);
      const cost = here.cost + length * crowding;
      if (known && known.cost <= cost) continue;
      if (known) known.isDone = true;
      const estimate = cost + remaining(column, row);
      const square = { column, row, cost, estimate, room, before: here };
      squares.set(key, square);
      enqueue(square);
    }
  }
  return null;
};

/**
 * Tell whether water is shut in, such as a flooded dock behind its gate, so that no boat could come or go.
 * @param {{x: number, z: number}} from A place in it.
 * @param {(x: number, z: number) => number} roomAt Metres of open water around a point.
 * @returns {boolean} True if there is less water about it than any stretch of river has.
 */
WeirPool.isShutIn = (from, roomAt) => {
  const LEAST_ROOM = 1.25;
  const RIVER_AREA = 1500;
  const reached = new Set(["0,0"]);
  const due = [[0, 0]];
  while (due.length && reached.size < RIVER_AREA) {
    const [column, row] = due.pop();
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const [x, z] = [column + dx, row + dz];
      const key = `${x},${z}`;
      if (reached.has(key) || roomAt(from.x + x, from.z + z) < LEAST_ROOM) continue;
      reached.add(key);
      due.push([x, z]);
    }
  }
  return reached.size < RIVER_AREA;
};
