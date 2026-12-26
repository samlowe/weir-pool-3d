/*
 * Small open sailing boats at their moorings, with their masts up and their booms under covers or their sails drying. This is loaded
 * before the world is built, as their space is needed for that.
 */
WeirPool.sailingDinghies = (() => {
  const { boxAt, rodBetween, mergeParts } = WeirPool.util;
  /** Half the beam of a dinghy, as a share of its length. */
  const HALF_BEAM = 0.17;
  const [SPAR, DECK, SAIL, RUDDER] = [0xc4c9cb, 0xd9d6cb, 0xece9dc, 0x6b4a33];

  /** Loft a hull with a pointed bow, by its stations as [share of the length from the stern, half its beam, height of its side]. */
  function hullParts(length, color) {
    const stations = [
      [0, 0.11, 0.42],
      [0.35, HALF_BEAM, 0.4],
      [0.7, 0.13, 0.45],
      [1, 0.004, 0.56],
    ].map(([share, half, side]) => ({ z: (share - 0.5) * length, half: half * length, side }));
    const quads = stations.slice(1).flatMap((to, i) => {
      const from = stations[i];
      const sides = [-1, 1].map((side) => [
        [side * from.half * 0.6, -0.12, from.z],
        [side * to.half * 0.6, -0.12, to.z],
        [side * to.half, to.side, to.z],
        [side * from.half, from.side, from.z],
      ]);
      return sides.map((quad, k) => (k ? quad.reverse() : quad));
    });
    const stern = stations[0];
    quads.push([
      [stern.half * 0.6, -0.12, stern.z],
      [-stern.half * 0.6, -0.12, stern.z],
      [-stern.half, stern.side, stern.z],
      [stern.half, stern.side, stern.z],
    ]);
    const deck = stations.slice(1).map((to, i) => {
      const from = stations[i];
      return [
        [-from.half, from.side, from.z],
        [-to.half, to.side, to.z],
        [to.half, to.side, to.z],
        [from.half, from.side, from.z],
      ];
    });
    return [
      { geometry: facesOf(quads), color },
      { geometry: facesOf(deck), color: DECK },
    ];
  }

  /** Build flat four-sided faces, their corners anticlockwise as seen from outside. */
  function facesOf(quads) {
    const geometry = new THREE.BufferGeometry();
    const corners = quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]).flat();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Build a ridge-shaped cover over the boom and cockpit. */
  function coverParts(length, color) {
    const [from, to] = [-length * 0.47, length * 0.12];
    const [half, foot, ridge] = [length * HALF_BEAM * 0.95, 0.44, 1.05];
    return {
      geometry: facesOf([
        [
          [-half, foot, from],
          [-half, foot, to],
          [0, ridge, to],
          [0, ridge, from],
        ],
        [
          [half, foot, to],
          [half, foot, from],
          [0, ridge, from],
          [0, ridge, to],
        ],
        [
          [half, foot, from],
          [-half, foot, from],
          [0, ridge, from],
          [0, ridge, from],
        ],
      ]),
      color,
    };
  }

  /** Build a hoisted sail as a thin wedge, seen from both sides. */
  function sailParts(length, mast) {
    const [foot, aft, step] = [1, -length * 0.4, length * 0.13];
    const triangle = [
      [0.02, foot, step],
      [0.02, mast * 0.93, step],
      [0.12, foot + 0.1, aft],
      [0.12, foot + 0.1, aft],
    ];
    const other = triangle.map(([x, y, z]) => [x - 0.03, y, z]).reverse();
    return { geometry: facesOf([triangle, other]), color: SAIL };
  }

  /**
   * Build a dinghy about the middle of its waterline, with its bow along +Z.
   * @param {object} boat Its length in metres and the colour of its hull, the colour of its cover if it has one (cover), and whether its
   *   sail is up (isRigged).
   * @returns {{geometry: THREE.BufferGeometry, color: number}[]} The parts.
   */
  function partsOf({ length, color, cover, isRigged }) {
    const [mast, step] = [length * 1.4, length * 0.15];
    return [
      ...hullParts(length, color),
      { geometry: rodBetween([0, 0.3, step], [0, mast, step], 0.045, 5, 0.03), color: SPAR },
      { geometry: rodBetween([0, 1, step], [0, 1, -length * 0.42], 0.04, 4), color: SPAR },
      { geometry: boxAt(0.05, 0.75, 0.3, 0, 0.25, -length / 2 - 0.14), color: RUDDER },
      ...[-1, 1].map((side) => ({
        geometry: rodBetween(
          [0, mast * 0.8, step],
          [side * length * HALF_BEAM, 0.45, step - 0.3],
          0.008,
          3,
        ),
        color: SPAR,
      })),
      ...(cover ? [coverParts(length, cover)] : []),
      ...(isRigged ? [sailParts(length, mast)] : []),
    ];
  }

  /**
   * Moor dinghies at the tide's level, all in one mesh.
   * @param {object[]} boats Each with x and z, its angle, how far it leans to a side in radians (lean), and what partsOf takes.
   * @returns {THREE.Mesh} The dinghies.
   */
  function moor(boats) {
    const mesh = new THREE.Mesh(
      mergeParts(
        boats.flatMap((boat) =>
          partsOf(boat).map(({ geometry, color }) => ({
            geometry: geometry
              .rotateZ(boat.lean ?? 0)
              .rotateY(boat.angle)
              .translate(boat.x, WeirPool.world.LEVELS.tidal, boat.z),
            color,
          })),
        ),
      ),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    );
    mesh.name = "sailing-dinghies";
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  return { HALF_BEAM, partsOf, moor };
})();
