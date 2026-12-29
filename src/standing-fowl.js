/* Geese, ducks and pigeons that stand or sit about on slips and shores without moving. */
WeirPool.standingFowl = (() => {
  /** Each kind's size beside a goose's, and the colours of its body, neck and head. */
  const KINDS = {
    goose: { size: 1, body: 0x7c6e5a, neck: 0x17181a, head: 0x17181a },
    duck: { size: 0.65, body: 0x6e5a40, neck: 0x6e5a40, head: 0x2f5a3c },
    pigeon: { size: 0.45, body: 0x646a73, neck: 0x565c66, head: 0x3f444d },
  };

  /**
   * Build one bird.
   * @param {object} bird
   * @param {number[]} bird.position [x, y, z] of what it stands on.
   * @param {number} bird.angle Turn about the vertical, in radians, from facing along z.
   * @param {"goose"|"duck"|"pigeon"} bird.kind Which bird.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function parts({ position: [x, y, z], angle, kind }) {
    const { size, body, neck, head } = KINDS[kind];
    const piece = (radius, [sx, sy, sz], [ahead, lift], color) => ({
      geometry: new THREE.SphereGeometry(radius * size, 8, 6)
        .scale(sx, sy, sz)
        .translate(0, (lift + 0.1) * size, ahead * size)
        .rotateY(angle)
        .translate(x, y, z),
      color,
    });
    return [
      piece(0.2, [0.85, 0.7, 1.55], [0, 0.04], body),
      piece(0.07, [1, 2.6, 1], [0.26, 0.2], neck),
      piece(0.085, [0.9, 0.9, 1.25], [0.31, 0.38], head),
    ];
  }

  return { parts };
})();
