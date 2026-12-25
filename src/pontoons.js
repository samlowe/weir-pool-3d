/* Parts for floating pontoons and the piles that hold them. */
WeirPool.pontoons = (() => {
  const { boxAt, rodBetween, gangwayParts } = WeirPool.util;
  const { ground: GROUND } = WeirPool.world.LEVELS;

  /** Height of a pontoon's deck above the tidal river, in metres; its planks stand 1 cm proud of this. */
  const DECK_HEIGHT = 0.6;
  const FLOAT_COLORS = {
    boards: 0xa8a297,
    gap: 0x5f5a52,
    edge: 0x7a7468,
    float: 0x3f423f,
    cleat: 0x4a5355,
  };

  /**
   * Build a floating pontoon: planked deck, edge boards, dark floats and cleats along both sides.
   * @param {{line: number[][], halfWidth: number}} pontoon Its two ends as [x, z], and half its width in metres.
   * @param {number} [plankWidth] Metres from one plank to the next.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function pontoonParts({ line: [[ax, az], [bx, bz]], halfWidth }, plankWidth = 0.3) {
    const length = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
    const angle = Math.atan2(dx, dz);
    const box = (w, h, d, across, y, along, color) => ({
      geometry: boxAt(
        w,
        h,
        d,
        ax + dx * along - dz * across,
        y,
        az + dz * along + dx * across,
        angle,
      ),
      color,
    });
    const parts = [
      box(
        halfWidth * 2 - 0.12,
        0.06,
        length - 0.12,
        0,
        DECK_HEIGHT - 0.05,
        length / 2,
        FLOAT_COLORS.gap,
      ),
    ];
    const planks = Math.round(length / plankWidth);
    for (let plank = 0; plank < planks; plank++)
      parts.push(
        box(
          halfWidth * 2 - 0.14,
          0.04,
          length / planks - 0.03,
          0,
          DECK_HEIGHT - 0.01,
          ((plank + 0.5) * length) / planks,
          FLOAT_COLORS.boards,
        ),
      );
    for (const side of [-1, 1])
      parts.push(
        box(
          0.07,
          0.22,
          length,
          side * (halfWidth - 0.035),
          DECK_HEIGHT - 0.1,
          length / 2,
          FLOAT_COLORS.edge,
        ),
      );
    for (const along of [0.035, length - 0.035])
      parts.push(box(halfWidth * 2, 0.22, 0.07, 0, DECK_HEIGHT - 0.1, along, FLOAT_COLORS.edge));
    const floats = Math.max(2, Math.round(length / 2.6));
    for (let float = 0; float < floats; float++)
      parts.push(
        box(
          halfWidth * 2 - 0.2,
          0.6,
          length / floats - 0.35,
          0,
          0.12,
          ((float + 0.5) * length) / floats,
          FLOAT_COLORS.float,
        ),
      );
    for (const side of [-1, 1])
      for (let along = 0.8; along < length; along += 2.8)
        parts.push(
          box(
            0.07,
            0.09,
            0.3,
            side * (halfWidth - 0.16),
            DECK_HEIGHT + 0.05,
            along,
            FLOAT_COLORS.cleat,
          ),
        );
    return parts;
  }

  /** Build a floating pontoon along a line that may bend, with wider planks, as suits one seen from further off. */
  const pontoonAlong = (line, halfWidth) =>
    line.slice(1).flatMap((end, i) => pontoonParts({ line: [line[i], end], halfWidth }, 0.5));

  /**
   * Slope a gangway from a pontoon up to the top of the bank.
   * @param {number[]} from Where its line starts on the pontoon, as [x, z].
   * @param {number[]} to Where it meets the bank.
   * @param {number} [start] Metres along the line to where the gangway itself starts, at the pontoon's edge.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function gangwayToBank([ax, az], [bx, bz], start = 0) {
    const t = start / Math.hypot(bx - ax, bz - az);
    return gangwayParts(
      [ax + (bx - ax) * t, DECK_HEIGHT + 0.08, az + (bz - az) * t],
      [bx, GROUND + 0.08, bz],
      { width: 1.2, railColor: 0x8d9290 },
    );
  }

  /** Build a steel mooring pile, weedy at the waterline, with the collar that holds its pontoon. */
  function pileParts({ x, z, height }, radius) {
    return [
      { geometry: rodBetween([x, -2, z], [x, height, z], radius, 10), color: 0x77756c },
      { geometry: rodBetween([x, -0.5, z], [x, 0.45, z], radius + 0.006, 10), color: 0x3b3d2c },
      {
        geometry: new THREE.TorusGeometry(radius + 0.07, 0.04, 6, 14)
          .rotateX(Math.PI / 2)
          .translate(x, DECK_HEIGHT, z),
        color: FLOAT_COLORS.cleat,
      },
    ];
  }

  return { DECK_HEIGHT, FLOAT_COLORS, pontoonParts, pontoonAlong, gangwayToBank, pileParts };
})();
