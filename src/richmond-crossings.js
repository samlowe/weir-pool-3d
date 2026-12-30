/* Local coordinates are metres towards the Richmond bank (s) and upstream (t).
 * The models and the clearance field share the same pier and gate positions. */
WeirPool.richmondCrossings = (() => {
  /** Lay out an ordered set of arches between support centres. */
  function crossing({ kind, centre, width, supports, direction, deck, end, spread }) {
    const [x, z] = centre;
    const frame = WeirPool.util.frameBetween(centre, [x + direction, z - 1]);
    const point = (s, t = 0) => {
      const [px, , pz] = frame.at(t, 0, s);
      return [px, pz];
    };
    const extent = width / 2 + spread;
    const plot = [
      point(-end, extent),
      point(end, extent),
      point(end, -extent),
      point(-end, -extent),
    ];
    return { kind, centre, width, supports, deck, end, frame, point, plot };
  }

  const rail = crossing({
    kind: "rail",
    centre: [453, -3338],
    width: 9,
    supports: [-45.75, -15.25, 15.25, 45.75],
    direction: 0.833,
    deck: 9.1,
    end: 240,
    spread: 11,
  });
  const road = crossing({
    kind: "road",
    centre: [399, -3382],
    width: 21.3,
    supports: [-45.6, -15.7, 15.7, 45.6],
    direction: 0.833,
    deck: 9.6,
    end: 190,
    spread: 11,
  });
  const lock = crossing({
    kind: "lock",
    centre: [197, -3582],
    width: 6,
    supports: [-52, -34.5, -11.5, 11.5, 34.5, 54],
    direction: 1,
    deck: 9,
    end: 76,
    spread: 4,
  });
  const all = [rail, road, lock];
  const walls = [39, 50.9];
  /** Both leaves share one closed mitre upstream of the hinge line. */
  function gatePair(t) {
    const mitre = lock.point((walls[0] + walls[1]) / 2, t + 1.05);
    return [walls[0] + 2, walls[1] - 2].map((s) => ({ hinge: lock.point(s, t), mitre }));
  }
  const gates = [...gatePair(-38.1), ...gatePair(38.1)];
  // Footprints along the footbridge (s) and upstream of it (from, to).
  const landing = { s: 35.9, width: 2.2, from: 8, to: 44 };
  const slip = { s: -43.25, width: 17.5, from: -6, to: 19 };
  const piles = [46, 54, 62, 70, 78, 86, 94];
  /** Where a bird can stand on the iron cap of each pile, as src/richmond-lock.js builds them. */
  const perches = piles.map((t) => {
    const [x, z] = lock.point(51, t);
    return { x, y: 4.43, z };
  });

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
    for (const { s, width, from, to } of [landing, slip])
      bar(lock.point(s, from), lock.point(s, to), width);
    bar(lock.point(-53.2, 14.5), lock.point(-67, 14.5), 2.2);
    for (const s of walls) bar(lock.point(s, -44), lock.point(s, 44), 4);
    // Allow for metre-wide clearance cells at the join between leaves.
    for (const { hinge, mitre } of gates) bar(hinge, mitre, 1.6);
    for (const t of piles) bar(lock.point(51, t), lock.point(56, t), 0.9);
  }

  return { all, lock, walls, gates, piles, perches, landing, slip, draw };
})();
