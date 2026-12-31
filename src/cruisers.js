/* Moored cruisers: the models of src/cruiser-models.js, each drawn wherever there is one in as few calls as possible. */
WeirPool.cruisers = (() => {
  const { LEVELS } = WeirPool.world;
  const { cruiserModels, boatShapes } = WeirPool;
  const models = new Map();

  /** Pick the livery of a boat by where it lies, so that neighbours differ and each stays the same. */
  const liveryOf = ({ x, z, style }) =>
    Math.abs(Math.round(x * 1.7 + z * 2.3)) % cruiserModels.liveryCounts[style];

  /**
   * Get a copy of a model as pairs of a geometry and its material, built the first time that it is needed. The first is kept out of the
   * scene, where its arrays would be let go once it was drawn, as reaches built later need it too.
   */
  function modelOf(style, livery) {
    const key = `${style}:${livery}`;
    if (!models.has(key))
      models.set(key, boatShapes.mergeByFinish(cruiserModels.build(style, livery)));
    return models
      .get(key)
      .map(({ geometry, material }) => ({ geometry: geometry.clone(), material }));
  }

  /** Place copies of a model where the boats of a fleet lie, in a mesh for each of its finishes. */
  function placeFleet(fleet) {
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    return modelOf(fleet[0].style, liveryOf(fleet[0])).map(({ geometry, material }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, fleet.length);
      fleet.forEach(({ x, z, angle, length, level = LEVELS.tidal }, i) => {
        turn.setFromAxisAngle(up, angle);
        mesh.setMatrixAt(
          i,
          matrix.compose(
            new THREE.Vector3(x, level, z),
            turn,
            new THREE.Vector3(length, length, length),
          ),
        );
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }

  /**
   * Moor boats, repeating the models.
   * @param {object[]} boats Each with x and z, its angle, its length in metres, its style from 0 to 4, and the level of its water if it
   *   is not the tide's.
   * @returns {THREE.InstancedMesh[]} Meshes for each style and livery that there is any of.
   */
  function moor(boats) {
    const fleets = new Map();
    for (const boat of boats) {
      const key = `${boat.style}:${liveryOf(boat)}`;
      if (!fleets.has(key)) fleets.set(key, []);
      fleets.get(key).push(boat);
    }
    return [...fleets.values()].flatMap(placeFleet);
  }

  return { moor };
})();
