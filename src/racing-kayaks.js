/*
 * Sprint racing kayaks, empty: long, very slim and pointed at both ends, with a small cockpit, a bright hull and deck and a
 * contrasting rim between them. For any place that has them lying about, afloat or being carried.
 * Local axes: +Z towards the bow, +X across, +Y up, the keel amidships at Y = 0.
 */
WeirPool.racingKayaks = (() => {
  const { lerp } = WeirPool.util;

  /** Lengths in metres of a single and a double. */
  const LENGTH = { single: 5.2, double: 6.5 };
  const BEAM = 0.48;
  /** Height of the rim above the keel amidships, where a hand holds one. */
  const RIM = 0.17;
  const COCKPIT = { middle: -0.3, length: 0.9, width: 0.3, dark: 0x17191b };
  const STATIONS = 16;

  /** Colours of deck, hull, rim and the flash on the foredeck. */
  const LIVERIES = {
    red: { deck: 0xc4221c, hull: 0xa91d19, rim: 0x1d1f22, flash: 0xf2efe6 },
    yellow: { deck: 0xf2b90f, hull: 0xd9a20b, rim: 0x1d1f22, flash: 0x1d1f22 },
    blue: { deck: 0x1b63b5, hull: 0x20252d, rim: 0xe9e4d6, flash: 0xe9e4d6 },
    black: { deck: 0x1e2227, hull: 0x2a56a0, rim: 0xe9e4d6, flash: 0xc4221c },
    white: { deck: 0xeeeae0, hull: 0xc4221c, rim: 0x1d1f22, flash: 0x1b63b5 },
  };

  /** Make an indexed geometry of flat quads, each given as four corners anticlockwise from outside. */
  function quads(corners) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners.flat(2), 3));
    geometry.setIndex(corners.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)));
    geometry.computeVertexNormals();
    return geometry;
  }

  /** The cross-section at a place from -1 at the stern to 1 at the bow, as [across, up] from the keel to the deck's ridge. */
  function section(s) {
    const half = (BEAM / 2) * Math.max(0.03, (1 - s * s) ** 0.85);
    const keel = 0.11 * s ** 4;
    const rim = RIM + 0.05 * Math.abs(s) ** 3;
    const ridge = rim + 0.09 - 0.05 * Math.abs(s);
    return [
      [0, keel],
      [half * 0.78, lerp(keel, rim, 0.3)],
      [half, rim],
      [half * 0.9, rim + 0.028],
      [half * 0.5, ridge - 0.012],
      [0, ridge],
    ];
  }

  /** Skin both sides of the boat between two points of its sections, from one station to another. */
  function band(length, [low, high], [first, last] = [0, STATIONS]) {
    const corners = [];
    for (let i = first; i < last; i++) {
      const [s0, s1] = [i, i + 1].map((k) => (k / STATIONS) * 2 - 1);
      const [a, b] = [section(s0), section(s1)];
      const [z0, z1] = [(s0 * length) / 2, (s1 * length) / 2];
      for (const side of [-1, 1]) {
        const point = (ring, k, z) => [side * ring[k][0], ring[k][1], z];
        const quad = [point(a, low, z0), point(b, low, z1), point(b, high, z1), point(a, high, z0)];
        corners.push(side > 0 ? quad.reverse() : quad);
      }
    }
    return quads(corners);
  }

  /** Build the cockpit's dark floor and the raised lip about it. */
  function cockpit() {
    const { middle, length, width } = COCKPIT;
    const ridge = section(0)[5][1];
    const ring = (scale, y) =>
      Array.from({ length: 12 }, (_, i) => {
        const turn = (i / 12) * Math.PI * 2;
        return [
          (Math.cos(turn) * width * scale) / 2,
          y,
          middle - (Math.sin(turn) * length * scale) / 2,
        ];
      });
    const centre = [0, ridge + 0.004, middle];
    const [foot, lip, inner] = [ring(1.2, ridge - 0.04), ring(1, ridge + 0.035), ring(0.82, ridge)];
    const floor = inner.map((point, i) => [centre, point, inner[(i + 1) % 12], centre]);
    const wall = (low, high) =>
      low.map((point, i) => [point, low[(i + 1) % 12], high[(i + 1) % 12], high[i]]);
    return { floor: quads(floor), lip: quads([...wall(foot, lip), ...wall(lip, inner)]) };
  }

  /**
   * List the parts of one kayak.
   * @param {object} options
   * @param {number} [options.x] Map x of its middle.
   * @param {number} [options.y] Height of its keel amidships.
   * @param {number} [options.z] Map z of its middle.
   * @param {number} [options.angle] Heading of its bow, in radians from +Z towards +X.
   * @param {string} [options.livery] A name from LIVERIES.
   * @param {number} [options.length] In metres.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Indexed parts, ready to merge or to add to a rig.
   */
  function parts({ x = 0, y = 0, z = 0, angle = 0, livery = "red", length = LENGTH.single } = {}) {
    const { deck, hull, rim, flash } = LIVERIES[livery];
    const { floor, lip } = cockpit();
    const foredeck = [STATIONS - 5, STATIONS - 2];
    return [
      { geometry: band(length, [0, 1]), color: hull },
      { geometry: band(length, [1, 2]), color: hull },
      { geometry: band(length, [2, 3]), color: rim },
      { geometry: band(length, [3, 4], [0, foredeck[0]]), color: deck },
      { geometry: band(length, [3, 4], foredeck), color: flash },
      { geometry: band(length, [3, 4], [foredeck[1], STATIONS]), color: deck },
      { geometry: band(length, [4, 5]), color: deck },
      { geometry: floor, color: COCKPIT.dark },
      { geometry: lip, color: rim },
    ].map(({ geometry, color }) => ({
      geometry: geometry.rotateY(angle).translate(x, y, z),
      color,
    }));
  }

  return { LENGTH, BEAM, RIM, LIVERIES, parts };
})();
