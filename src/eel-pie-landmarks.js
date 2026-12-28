/* The buildings about Eel Pie Island that are built one by one, with one mesh for each material: those of the files loaded before this. */
WeirPool.eelPieLandmarks = (() => {
  const { toPoints } = WeirPool.util;
  /** Ids in OpenStreetMap of the buildings that are built here instead of being extruded with the ordinary ones. */
  const IDS = [
    ...WeirPool.EEL_PIE_BOATHOUSE_IDS,
    ...WeirPool.EEL_PIE_CLUB_IDS,
    ...WeirPool.EEL_PIE_SWAN_IDS,
    ...WeirPool.EEL_PIE_BARMY_ARMS_IDS,
    ...WeirPool.EEL_PIE_CHURCH_LANE_IDS,
    ...WeirPool.EEL_PIE_WHARF_IDS,
    392359870,
  ];
  /** Colours of the island's boarded chalets: the pastels that the council's appraisal of the conservation area describes. */
  const CHALET_COLORS = [0xdfe6e4, 0xe9e2c8, 0xb9cbd3, 0xc9d3b5, 0xe6cfc4, 0x8fa5a0, 0xd8d5cb];

  /** Fit a rectangle to an outline along its longest side, as a frame's origin and right, and the width and depth from there. */
  function fitRectangle(outline) {
    const sides = outline.map(([x, z], i) => {
      const [nextX, nextZ] = outline[(i + 1) % outline.length];
      return [nextX - x, nextZ - z];
    });
    const [dx, dz] = sides.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a));
    const length = Math.hypot(dx, dz);
    const [rx, rz] = [dx / length, dz / length];
    const across = outline.map(([x, z]) => x * rx + z * rz);
    const inland = outline.map(([x, z]) => x * rz - z * rx);
    const [u, v] = [Math.min(...across), Math.min(...inland)];
    return {
      origin: [u * rx + v * rz, u * rz - v * rx],
      right: [rx, rz],
      width: Math.max(...across) - u,
      depth: Math.max(...inland) - v,
    };
  }

  /** List the colours that a chalet's roof may be. */
  const chaletRoofs = ({ COLOR }) => [COLOR.tile, COLOR.slate, 0x5f665f];

  /** Build a boarded chalet of one floor over a footprint, its roof ridge along the longer way. */
  function addChalet(kit, points, { color, roof }) {
    const { surfaces, createFrame, createWall, addGabledRange, addOpening, COLOR } = kit;
    const fit = fitRectangle(toPoints(points));
    const isLong = fit.width > fit.depth;
    const [rx, rz] = fit.right;
    const frame = isLong
      ? createFrame([fit.origin[0] + rx * fit.width, fit.origin[1] + rz * fit.width], [rz, -rx])
      : createFrame(fit.origin, fit.right);
    const [width, depth] = isLong ? [fit.depth, fit.width] : [fit.width, fit.depth];
    addGabledRange(frame, {
      from: 0,
      width,
      front: 0,
      depth,
      eaves: 2.6,
      ridge: 2.6 + Math.min(2.4, width * 0.3),
      surface: surfaces.timber,
      color,
      roof,
      trim: COLOR.white,
    });
    const ends = [
      createWall(frame, [0, 0], [width, 0]),
      createWall(frame, [width, depth], [0, depth]),
    ];
    for (const wall of ends) {
      addOpening(wall, "casement", [width * 0.12, 0.9, width * 0.3, 1.2]);
      addOpening(wall, "doors", [width * 0.56, 0.05, Math.min(1.8, width * 0.3), 2.1]);
    }
    const flanks = [
      createWall(frame, [width, 0], [width, depth]),
      createWall(frame, [0, depth], [0, 0]),
    ];
    for (const wall of flanks)
      for (let s = 1; s < depth - 2; s += 3.4) addOpening(wall, "casement", [s, 1, 1.5, 1.1]);
  }

  /**
   * Build them all, a few at a time.
   * @param {object[]} chalets The island's small houses, each with its id and its map outline as flat points. Those on the Ham side that
   *   are built by hand are among them, so that the others keep the looks that chance gave them.
   * @yields {THREE.Group|undefined} The buildings, with one mesh for each material, at the end; and nothing wherever else the work may be
   *   broken off.
   */
  function* build(chalets) {
    const builtByHand = new Set(WeirPool.EEL_PIE_HAM_SIDE_IDS);
    const kit = WeirPool.createBuildingKit({ name: "eel-pie-landmarks", seed: 1957 });
    for (const add of [
      WeirPool.addEelPieBoathouses,
      WeirPool.addEelPieClubs,
      WeirPool.addEelPieSwan,
      WeirPool.addEelPieBarmyArms,
      WeirPool.addEelPieChurchLane,
      WeirPool.addEelPieWharf,
      WeirPool.addEelPieHamSide,
    ]) {
      add(kit);
      yield undefined;
    }
    for (const { id, points } of chalets) {
      const looks = { color: kit.pick(CHALET_COLORS), roof: kit.pick(chaletRoofs(kit)) };
      if (!builtByHand.has(Number(id))) addChalet(kit, points, looks);
    }
    yield undefined;
    for (const add of [
      WeirPool.addEelPieFrontage,
      WeirPool.addEelPieEyot,
      WeirPool.addEelPieRiverside,
    ]) {
      add(kit);
      yield undefined;
    }
    kit.addMeshes();
    kit.group.name = "eel-pie-landmarks";
    yield kit.group;
  }

  return { IDS, build };
})();
