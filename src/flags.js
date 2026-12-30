/* Flags of cloth that ripple out from their poles in the wind. */
WeirPool.flags = (() => {
  const COLUMNS = 16;
  const ROWS = 4;

  /**
   * Cut a flag that hangs in the XY plane, its hoist at its left edge.
   * @param {object} options The middle of the flag, x, y and z, its width and height in metres, and phase, in radians, which sets
   *   it apart from its neighbours.
   * @returns {{geometry: THREE.PlaneGeometry, phase: number, width: number, origin: number[]}} The flag, whose texture coordinates
   *   cover a whole picture, with the top of its hoist as its origin.
   */
  function createFlag({ x, y, z, width, height, phase }) {
    return {
      geometry: new THREE.PlaneGeometry(width, height, COLUMNS, ROWS).translate(x, y, z),
      phase,
      width,
      origin: [x - width / 2, y + height / 2, z],
    };
  }

  /**
   * Make a mesh of a flag whose shape can change while the game runs.
   * @param {object} flag From createFlag.
   * @param {THREE.Material} material A two-sided material that takes vertex colours.
   * @param {string} name The name of the mesh.
   * @returns {THREE.Mesh} The mesh, with bounds that hold the flag however it blows.
   */
  function createMesh({ geometry, width }, material, name) {
    const { position } = geometry.attributes;
    const { height } = geometry.parameters;
    geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(position.count * 3).fill(1), 3),
    );
    WeirPool.util.keepShape(geometry);
    const hoist = new THREE.Vector3().fromBufferAttribute(position, 0);
    hoist.y -= height / 2;
    geometry.boundingSphere = new THREE.Sphere(hoist, width + height / 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    return mesh;
  }

  /**
   * Send ripples from a flag's fixed hoist to its free edge in a varying breeze.
   * @param {object} flag From createFlag.
   * @param {number} time Seconds since the start.
   */
  function fly({ geometry, phase, width, origin }, time) {
    const { position } = geometry.attributes;
    const { widthSegments: cols, heightSegments: rows, height } = geometry.parameters;
    const step = width / cols;
    const t = time - 0.24 * phase;
    const gust = 0.5 + 0.32 * Math.sin(1.13 * t) + 0.18 * Math.sin(2.07 * t + 0.6);
    // Walk each horizontal seam at constant stitch length: lifting the cloth also extends its reach.
    for (let row = 0; row <= rows; row++) {
      const v = row / rows;
      let [x, y, z] = origin;
      y -= v * height;
      for (let col = 1; col <= cols; col++) {
        const u = col / cols;
        const wave = 11 * u - 6.8 * time + phase + v * 0.85;
        const drop = (0.93 - 0.72 * gust) * (0.68 + 0.55 * u) + 0.14 * u * Math.sin(wave);
        const turn =
          0.18 * Math.sin(1.5 * t) +
          (0.24 + 0.24 * u) * Math.sin(wave) +
          0.12 * Math.sin(1.9 * wave + v);
        const reach = step * Math.cos(drop);
        x += reach * Math.cos(turn);
        y -= step * Math.sin(drop);
        z += reach * Math.sin(turn);
        position.setXYZ(row * (cols + 1) + col, x, y, z);
      }
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  return { createFlag, createMesh, fly };
})();
