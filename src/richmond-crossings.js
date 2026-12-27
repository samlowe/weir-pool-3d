/* Local coordinates are metres towards the Richmond bank (s) and upstream (t).
 * The models and the clearance field share the same pier and gate positions. */
WeirPool.richmondCrossings = (() => {
  /** Lay out an ordered set of arches between support centres. */
  function crossing(kind, centre, width, supports, direction) {
    const [x, z] = centre;
    const frame = WeirPool.util.frameBetween(centre, [x + direction, z - 1]);
    const point = (s, t = 0) => {
      const [px, , pz] = frame.at(t, 0, s);
      return [px, pz];
    };
    const extent = width / 2 + 4;
    const plot = [point(-76, extent), point(76, extent), point(76, -extent), point(-76, -extent)];
    return { kind, centre, width, supports, frame, point, plot };
  }

  const rail = crossing("rail", [453, -3338], 9, [-45.75, -15.25, 15.25, 45.75], 0.833);
  const road = crossing("road", [399, -3382], 21.3, [-45.6, -15.7, 15.7, 45.6], 0.833);
  const lock = crossing("lock", [197, -3582], 6, [-52, -34.5, -11.5, 11.5, 34.5, 54], 1);
  const all = [rail, road, lock];
  const walls = [39, 50.9];
  const piles = [46, 54, 62, 70, 78, 86, 94];

  /** Trace solid parts at water level, leaving the raised central sluices open to passing traffic. */
  function draw({ context, trace }) {
    const bar = (a, b, width) => {
      context.lineWidth = width;
      trace([a, b]);
      context.stroke();
    };
    context.strokeStyle = "#000";
    for (const { supports, point, width } of all) {
      const end = width / 2 + 2;
      for (const s of supports.slice(1, -1)) bar(point(s, -end), point(s, end), 4.2);
      for (const s of [supports[0], supports.at(-1)])
        bar(point(s - Math.sign(s)), point(Math.sign(s) * 72), width);
    }
    for (const s of walls) bar(lock.point(s, -44), lock.point(s, 44), 4);
    for (const t of [-38.1, 38.1]) bar(lock.point(walls[0], t), lock.point(walls[1], t), 1);
    for (const t of piles) bar(lock.point(51, t), lock.point(56, t), 0.9);
  }

  return { all, lock, walls, piles, draw };
})();
