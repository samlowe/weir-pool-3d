/*
 * The grid of square tiles that the ground and the clearance around the river are to be stored in: which tile is where, and
 * which are needed. Tiles are named by column and row, counted east and south from today's north-west corner, so
 * those further north or west are negative. Rectangles are given as minX, maxX, minZ and maxZ in metres.
 */
WeirPool.tiles = (() => {
  const { clamp, pointInPolygon } = WeirPool.util;

  /** Width of a tile in metres, a whole number of cells of the water's 2.5 m grid. */
  const SIZE = 160;
  /** The north-west corner of the tile at column 0 and row 0. */
  const ORIGIN = { x: -760, z: -860 };
  /** Metres of ground wanted around water. */
  const WATER_MARGIN = 120;

  /** Find the tile that holds a map position. One on the edge between two belongs to the one further east or south. */
  const at = (x, z) => ({
    column: Math.floor((x - ORIGIN.x) / SIZE),
    row: Math.floor((z - ORIGIN.z) / SIZE),
  });

  /** Name a tile, for use in a map or set. */
  const key = ({ column, row }) => `${column},${row}`;

  /** Find the square that a tile covers. */
  const boundsOf = ({ column, row }) => ({
    minX: ORIGIN.x + column * SIZE,
    maxX: ORIGIN.x + (column + 1) * SIZE,
    minZ: ORIGIN.z + row * SIZE,
    maxZ: ORIGIN.z + (row + 1) * SIZE,
  });

  /** List the tiles that overlap a rectangle, row by row. Those that only touch its edge are left out. */
  function covering({ minX, maxX, minZ, maxZ }) {
    const first = at(minX, minZ);
    const last = {
      column: Math.ceil((maxX - ORIGIN.x) / SIZE) - 1,
      row: Math.ceil((maxZ - ORIGIN.z) / SIZE) - 1,
    };
    const tiles = [];
    for (let row = first.row; row <= last.row; row++)
      for (let column = first.column; column <= last.column; column++) tiles.push({ column, row });
    return tiles;
  }

  /** Find the rectangle around some points, given as [x, z] pairs. */
  function around(points) {
    const [xs, zs] = [0, 1].map((axis) => points.map((point) => point[axis]));
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  }

  /** Widen a rectangle by some metres all round. */
  const grow = ({ minX, maxX, minZ, maxZ }, margin) => ({
    minX: minX - margin,
    maxX: maxX + margin,
    minZ: minZ - margin,
    maxZ: maxZ + margin,
  });

  /** Find the part that two rectangles share. */
  const overlapOf = (a, b) => ({
    minX: Math.max(a.minX, b.minX),
    maxX: Math.min(a.maxX, b.maxX),
    minZ: Math.max(a.minZ, b.minZ),
    maxZ: Math.min(a.maxZ, b.maxZ),
  });

  /** Tell whether two rectangles overlap, and do not only touch. */
  const isOverlapping = (a, b) =>
    a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

  /** Tell whether any of a line from one point to another lies in a rectangle, by clipping it to each pair of sides in turn. */
  function isCrossing([ax, az], [bx, bz], { minX, maxX, minZ, maxZ }) {
    let [from, to] = [0, 1];
    for (const [start, run, low, high] of [
      [ax, bx - ax, minX, maxX],
      [az, bz - az, minZ, maxZ],
    ]) {
      if (run === 0) {
        if (start < low || start > high) return false;
        continue;
      }
      const [first, second] = [(low - start) / run, (high - start) / run];
      from = Math.max(from, Math.min(first, second));
      to = Math.min(to, Math.max(first, second));
    }
    return from <= to;
  }

  /** Square of the distance from a point to a rectangle, in metres. */
  const squareToRectangle = ([x, z], { minX, maxX, minZ, maxZ }) =>
    (x - clamp(x, minX, maxX)) ** 2 + (z - clamp(z, minZ, maxZ)) ** 2;

  /** Square of the distance from a point to a line between two others, in metres. */
  function squareToLine([x, z], [ax, az], [bx, bz]) {
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
  }

  /** List the corners of a rectangle. */
  const cornersOf = ({ minX, maxX, minZ, maxZ }) => [
    [minX, minZ],
    [maxX, minZ],
    [maxX, maxZ],
    [minX, maxZ],
  ];

  /**
   * Tell whether a line comes within a distance of a rectangle. If they do not cross, they are closest at an end of
   * the line or a corner of the rectangle.
   */
  function isLineNear(a, b, rectangle, margin) {
    const isFar =
      Math.max(a[0], b[0]) < rectangle.minX - margin ||
      Math.min(a[0], b[0]) > rectangle.maxX + margin ||
      Math.max(a[1], b[1]) < rectangle.minZ - margin ||
      Math.min(a[1], b[1]) > rectangle.maxZ + margin;
    if (isFar) return false;
    const square = margin * margin;
    return (
      isCrossing(a, b, rectangle) ||
      [a, b].some((end) => squareToRectangle(end, rectangle) <= square) ||
      cornersOf(rectangle).some((corner) => squareToLine(corner, a, b) <= square)
    );
  }

  /** Tell whether any of a rectangle lies in a polygon of [x, z] pairs or within a distance of it. */
  const isPolygonNear = (polygon, rectangle, margin) =>
    polygon.some((point, i) =>
      isLineNear(point, polygon[(i + 1) % polygon.length], rectangle, margin),
    ) || pointInPolygon(rectangle.minX, rectangle.minZ, polygon);

  /**
   * List the tiles of a rectangle that are needed: those near water, and any others asked for. Only the part of a tile that
   * lies in the rectangle counts.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} rectangle The area to look in.
   * @param {object} wanted What to have tiles for.
   * @param {Array<number[][]>} wanted.waters Outlines of water as [x, z] pairs. Tiles within WATER_MARGIN of one, or
   *   inside it, are needed.
   * @param {object[]} [wanted.extraGround] Rectangles whose tiles are needed however far they are from water.
   * @returns {Array<{column: number, row: number}>} The tiles, row by row.
   */
  function neededIn(rectangle, { waters, extraGround = [] }) {
    return covering(rectangle).filter((tile) => {
      const ground = overlapOf(boundsOf(tile), rectangle);
      return (
        extraGround.some((extra) => isOverlapping(extra, ground)) ||
        waters.some((water) => isPolygonNear(water, ground, WATER_MARGIN))
      );
    });
  }

  return {
    SIZE,
    ORIGIN,
    WATER_MARGIN,
    at,
    key,
    boundsOf,
    covering,
    neededIn,
    around,
    grow,
    overlapOf,
  };
})();
