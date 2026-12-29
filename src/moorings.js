/* Where boats lie at their moorings, and the water that they take up. This is loaded before the world is built. */
WeirPool.moorings = (() => {
  const { BEAMS } = WeirPool.houseboats;
  /** Half the beam of a cruiser as a share of its length, at its widest. */
  const CRUISER_HALF_BEAM = 0.18;

  /** Find the place some metres along a line, or past either end of it. */
  function walk(line, metres) {
    let left = metres;
    for (let i = 1; i < line.length; i++) {
      const [[ax, az], [bx, bz]] = [line[i - 1], line[i]];
      const span = Math.hypot(bx - ax, bz - az);
      if (left <= span || i === line.length - 1)
        return [ax + ((bx - ax) * left) / span, az + ((bz - az) * left) / span];
      left -= span;
    }
    return line[0];
  }

  /**
   * Find where a boat lies along a line, such as the edge of an island or a pontoon.
   * @param {number[][]} line Points as [x, z].
   * @param {number} along Metres along it to the boat's stern.
   * @param {number} out Metres to the right of it, as seen from above with north up, to the boat's middle.
   * @param {number} length The boat's length.
   * @returns {{x: number, z: number, angle: number, length: number}} Its place.
   */
  function besideLine(line, along, out, length) {
    const [[ax, az], [bx, bz]] = [along, along + length].map((metres) => walk(line, metres));
    const span = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / span, (bz - az) / span];
    return {
      x: (ax + bx) / 2 - dz * out,
      z: (az + bz) / 2 + dx * out,
      angle: Math.atan2(dx, dz),
      length,
    };
  }

  /** List a boat's four corners, given half its beam. */
  function outlineOf({ x, z, angle, length }, half) {
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([along, across]) => [
      x + (dx * along * length) / 2 - dz * across * half,
      z + (dz * along * length) / 2 + dx * across * half,
    ]);
  }

  /** List the corners of the water that each boat takes up, the cruisers' first. */
  const outlinesOf = (cruisers, houseboats) => [
    ...cruisers.map((boat) => outlineOf(boat, boat.length * CRUISER_HALF_BEAM)),
    ...houseboats.map((boat) => outlineOf(boat, (boat.beam ?? BEAMS[boat.kind]) / 2)),
  ];

  return { CRUISER_HALF_BEAM, walk, besideLine, outlineOf, outlinesOf };
})();
