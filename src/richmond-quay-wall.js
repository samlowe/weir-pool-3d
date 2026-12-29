/*
 * The old river wall at Richmond Riverside, from the pier up to the bridge, as src/stone-wall.js builds it, with ivy that is thickest on
 * the stretch before the grass banks. A broad flight of stone steps comes forward of the wall into the river by the white hall. After photographs
 * from the water. The wall belongs to two reaches, each of which builds the part along its own water.
 */
WeirPool.richmondQuayWall = (() => {
  const { util, world } = WeirPool;
  const { lerp } = util;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  /** The line that the wall roughly follows, and how far from it the edges of its recesses and the slipway lie. */
  const LINE = [
    [922, -3092],
    [886, -3131],
    [840, -3180],
    [806, -3199],
    [792, -3204],
    [733, -3241],
  ];
  const REACH = 10;
  const FOOT = TIDAL - 1.1;
  /** The corners of the flight of steps: at the water, then at the top. */
  const FLIGHT = {
    foot: [
      [844, -3168.1],
      [848.1, -3164.2],
    ],
    head: [
      [848.3, -3173],
      [852.8, -3168.1],
    ],
    count: 16,
  };
  /** Where the ivy is thick, as eastings: before the grass banks. */
  const IVY = { from: 866, to: 925 };
  /** Tell whether a point on the water's edge is on this wall. */
  const isAt = (x, z) => util.distanceToPolyline(x, z, LINE) < REACH;

  const onFlight = (across, up) => {
    const [near, far] = [0, 1].map((side) =>
      FLIGHT.foot[side].map((part, k) => lerp(part, FLIGHT.head[side][k], up)),
    );
    return near.map((part, k) => lerp(part, far[k], across));
  };
  /** The outline of the steps, for cutting them out of the ground, and the same a little wider, for leaving out the walls round them. */
  const flightOutline = [onFlight(0, 0), onFlight(1, 0), onFlight(1, 1), onFlight(0, 1)];
  const flightMargin = [
    onFlight(-0.08, -0.08),
    onFlight(1.08, -0.08),
    onFlight(1.08, 0.97),
    onFlight(-0.08, 0.97),
  ];
  const isAtFlight = (x, z) => util.pointInPolygon(x, z, flightMargin);

  /**
   * Build the wall along a reach's water.
   * @param {object[]} steps The steps of the reach's banks, from WeirPool.banks.traceBank, of which only the walls here are built.
   * @returns {THREE.Mesh[]} The wall's meshes; nothing if none of the steps are here.
   */
  function build(steps) {
    const own = steps.filter(({ x0, z0, x1, z1 }) => {
      const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
      return isAt(x, z) && !isAtFlight(x, z) && !WeirPool.waterLaneSlip.isAtHead(x, z);
    });
    return WeirPool.stoneWall.build(own, {
      name: "richmond-quay",
      seed: 1777,
      isMossyAt: (x) => x < IVY.from,
      ivyAt: (x) => (x > IVY.from && x < IVY.to ? 0.7 : 0.34),
    });
  }

  /** Turn four corners into a flat face. */
  function facePart([a, b, c, d], color) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3),
    );
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /**
   * Build the flight of steps down into the river, worn and stained, weedy where the water reaches.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function flightParts() {
    const { count } = FLIGHT;
    const random = util.seededRandom(1785);
    const top = GROUND + 0.04;
    const place = (across, up, y) => {
      const [x, z] = onFlight(across, up);
      return [x, y, z];
    };
    return Array.from({ length: count }, (_, i) => {
      const [low, high] = [lerp(TIDAL, top, i / count), lerp(TIDAL, top, (i + 1) / count)];
      const [near, far] = [i / count, (i + 1) / count];
      const shades =
        i < 3 ? [0x5b5f45, 0x45472f] : i < 6 ? [0x857c63, 0x5f5a45] : [0xa59b82, 0x6f6752];
      const joints = WeirPool.stoneWall.divide(1, 0.2, random);
      const stones = joints.slice(1).flatMap((to, n) => {
        const [from, end] = [joints[n] + 0.002, to - 0.002];
        const shade = new THREE.Color(shades[0]).multiplyScalar(0.86 + random() * 0.24).getHex();
        return [
          facePart(
            [
              place(from, near, high),
              place(end, near, high),
              place(end, far, high),
              place(from, far, high),
            ],
            shade,
          ),
        ];
      });
      const foot = i ? low : FOOT;
      const bed = high - 0.012;
      return [
        ...stones,
        facePart(
          [place(0, near, bed), place(1, near, bed), place(1, far, bed), place(0, far, bed)],
          shades[1],
        ),
        facePart(
          [place(0, near, foot), place(1, near, foot), place(1, near, high), place(0, near, high)],
          shades[1],
        ),
        facePart(
          [place(0, far, FOOT), place(0, near, FOOT), place(0, near, high), place(0, far, high)],
          shades[1],
        ),
        facePart(
          [place(1, near, FOOT), place(1, far, FOOT), place(1, far, high), place(1, near, high)],
          shades[1],
        ),
      ];
    }).flat();
  }

  return { isAt, isAtFlight, flightOutline, build, flightParts };
})();
