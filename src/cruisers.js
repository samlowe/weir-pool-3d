/* Moored cruisers: five models, each drawn wherever there is one in as few calls as possible. */
WeirPool.cruisers = (() => {
  const { LEVELS } = WeirPool.world;
  const { boxAt, lerp, mergeParts, rodBetween } = WeirPool.util;
  const GLASS = 0x24343f;
  const STYLES = 5;
  const models = [];
  const paint = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });

  /** Half-beam and gunwale height of a cruiser hull at a station from stern (-0.5) to bow (0.5). */
  function hullStation(z, beam) {
    const forward = Math.max(0, z + 0.05) / 0.55;
    return {
      half:
        beam *
        Math.pow(Math.max(0, 1 - Math.pow(forward, 2.6)), 0.72) *
        (1 - 0.1 * Math.pow(Math.max(0, -z) * 2, 2)),
      sheer: 0.135 + 0.075 * Math.pow(Math.max(0, z + 0.3) / 0.8, 2),
    };
  }

  /** Loft a band of both hull sides between two fractions of the height from waterline to gunwale. */
  function hullBand(beam, from, to, { proud = 0, rows = 1 } = {}) {
    return [-1, 1].map((side) => {
      const geometry = new THREE.PlaneGeometry(1, 1, 10, rows);
      const { position, uv } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const z = (uv.getX(i) - 0.5) * -side;
        const v = lerp(from, to, uv.getY(i));
        const { half, sheer } = hullStation(z, beam);
        const flare = lerp(0.6, 1, Math.pow(Math.max(0, v), 0.6));
        position.setXYZ(
          i,
          side * (half * flare + proud),
          lerp(-0.05, sheer, v),
          z * (z > 0 ? lerp(0.86, 1, v) : 1),
        );
      }
      geometry.computeVertexNormals();
      return geometry;
    });
  }

  /** Lay a deck across the hull between two stations, at the gunwale or at a fixed height. */
  function hullDeck(beam, from, to, height) {
    const geometry = new THREE.PlaneGeometry(1, 1, 2, 10);
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const z = lerp(from, to, uv.getY(i));
      const across = uv.getX(i) * 2 - 1;
      const { half, sheer } = hullStation(z, beam);
      position.setXYZ(
        i,
        across * half * 0.985,
        height ?? sheer + 0.008 * (1 - Math.abs(across)),
        z,
      );
      normal.setXYZ(i, 0, 1, 0);
    }
    return geometry;
  }

  /** Extrude a side view of (along, height) points to a width across the boat, narrower at the top. */
  function sideProfile(points, width, tumblehome = 0.85) {
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
      .translate(0, 0, -width / 2)
      .rotateY(Math.PI / 2);
    const heights = points.map(([, y]) => y);
    const [low, high] = [Math.min(...heights), Math.max(...heights)];
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++)
      position.setX(
        i,
        position.getX(i) * lerp(1, tumblehome, (position.getY(i) - low) / (high - low)),
      );
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Build an outboard motor hung on the transom. */
  function outboardParts() {
    return [
      { geometry: boxAt(0.042, 0.055, 0.062, 0, 0.17, -0.53), color: 0x24282c },
      { geometry: boxAt(0.044, 0.01, 0.064, 0, 0.16, -0.53), color: 0xc9cdd0 },
      { geometry: boxAt(0.022, 0.2, 0.03, 0, 0.06, -0.525), color: 0x33383c },
    ];
  }

  /**
   * Build one of five cruisers in units of its own length, with the bow along +Z: a day boat under
   * its cover, a small cabin cruiser, a larger wheelhouse cruiser, a varnished river launch and an
   * old maroon workboat with a low grey cabin and a tarpaulin over its stern.
   */
  function cruiserParts(style) {
    const { beam, hull, stripe, canvas, cockpit } = [
      { beam: 0.18, hull: 0xf2f2ee, stripe: 0x1c4a8c, canvas: 0x17594a, cockpit: 0.1 },
      { beam: 0.175, hull: 0xeeeee8, stripe: 0x8c1f2a, canvas: 0x1d3a6e, cockpit: -0.1 },
      { beam: 0.17, hull: 0xf4f3ee, stripe: 0x1a2c4a, canvas: 0x23355a, cockpit: -0.22 },
      { beam: 0.16, hull: 0x1f3b5e, stripe: 0xd9c9a0, canvas: 0xcfc6b0, cockpit: -0.16 },
      { beam: 0.145, hull: 0x5c1c26, stripe: 0x6d2a33, canvas: 0x7f9fc4, cockpit: -0.2 },
    ][style];
    const parts = [];
    const band = (from, to, color, options) =>
      hullBand(beam, from, to, options).forEach((geometry) => parts.push({ geometry, color }));
    band(-0.3, 0.3, 0x2b3036);
    band(0.3, 1, hull, { rows: 3 });
    band(0.66, 0.8, stripe, { proud: 0.002 });
    band(0.95, 1.04, style === 3 ? 0x7a4a24 : 0xb9bcbc, { proud: 0.004 });
    const deckColor = style === 3 ? 0x9a6a3a : 0xdedbd0;
    parts.push({ geometry: hullDeck(beam, cockpit, 0.49), color: deckColor });
    parts.push({ geometry: hullDeck(beam, -0.5, cockpit, 0.055), color: 0xa89f8c });
    const stern = hullStation(-0.5, beam);
    parts.push({
      geometry: boxAt(
        stern.half * 1.9,
        stern.sheer + 0.05,
        0.014,
        0,
        stern.sheer / 2 - 0.025,
        -0.495,
      ),
      color: hull,
    });
    const solid = (points, width, color, tumblehome) =>
      parts.push({ geometry: sideProfile(points, width, tumblehome), color });

    if (style === 0) {
      solid(
        [
          [0.17, 0.14],
          [0.08, 0.235],
          [0.06, 0.235],
          [0.1, 0.14],
        ],
        0.27,
        GLASS,
        0.8,
      );
      solid(
        [
          [0.1, 0.13],
          [0.075, 0.24],
          [-0.05, 0.225],
          [-0.28, 0.17],
          [-0.49, 0.145],
          [-0.49, 0.12],
        ],
        0.33,
        canvas,
        0.72,
      );
      solid(
        [
          [0.36, 0.17],
          [0.3, 0.19],
          [0.2, 0.185],
          [0.18, 0.15],
          [0.34, 0.15],
        ],
        0.16,
        0xe9e7df,
        0.7,
      );
    } else if (style === 1) {
      solid(
        [
          [0.36, 0.16],
          [0.27, 0.225],
          [0.03, 0.24],
          [0.03, 0.13],
          [0.33, 0.13],
        ],
        0.25,
        0xf4f3ec,
        0.8,
      );
      solid(
        [
          [0.25, 0.185],
          [0.22, 0.216],
          [0.05, 0.224],
          [0.05, 0.185],
        ],
        0.256,
        GLASS,
        0.87,
      );
      solid(
        [
          [0.05, 0.23],
          [-0.03, 0.33],
          [-0.045, 0.33],
          [-0.01, 0.23],
        ],
        0.24,
        GLASS,
        0.85,
      );
      solid(
        [
          [-0.02, 0.14],
          [-0.035, 0.335],
          [-0.3, 0.32],
          [-0.44, 0.14],
        ],
        0.29,
        canvas,
        0.78,
      );
      solid(
        [
          [-0.07, 0.225],
          [-0.07, 0.3],
          [-0.26, 0.29],
          [-0.31, 0.225],
        ],
        0.283,
        0x9fb0b8,
        0.86,
      );
    } else if (style === 2) {
      solid(
        [
          [0.38, 0.17],
          [0.27, 0.225],
          [0.08, 0.235],
          [0.08, 0.14],
          [0.36, 0.14],
        ],
        0.24,
        0xf6f5f0,
        0.78,
      );
      solid(
        [
          [0.27, 0.185],
          [0.245, 0.212],
          [0.1, 0.22],
          [0.1, 0.185],
        ],
        0.245,
        GLASS,
        0.87,
      );
      solid(
        [
          [0.13, 0.13],
          [0.13, 0.235],
          [0.05, 0.345],
          [-0.24, 0.345],
          [-0.24, 0.13],
        ],
        0.27,
        0xf6f5f0,
        0.84,
      );
      solid(
        [
          [0.115, 0.248],
          [0.056, 0.33],
          [-0.21, 0.33],
          [-0.21, 0.248],
        ],
        0.262,
        GLASS,
        0.93,
      );
      solid(
        [
          [0.075, 0.342],
          [0.06, 0.358],
          [-0.27, 0.358],
          [-0.27, 0.342],
        ],
        0.27,
        0xffffff,
        0.97,
      );
      solid(
        [
          [-0.25, 0.13],
          [-0.25, 0.34],
          [-0.4, 0.32],
          [-0.47, 0.13],
        ],
        0.27,
        canvas,
        0.82,
      );
      parts.push({
        geometry: rodBetween([0, 0.355, -0.1], [0, 0.5, -0.12], 0.005, 4),
        color: 0xe5e5e5,
      });
      parts.push({ geometry: boxAt(0.12, 0.012, 0.03, 0, 0.42, -0.11), color: 0xe5e5e5 });
    } else if (style === 3) {
      solid(
        [
          [0.28, 0.16],
          [0.25, 0.25],
          [-0.14, 0.255],
          [-0.14, 0.13],
          [0.26, 0.13],
        ],
        0.23,
        0x8a5a2e,
        0.88,
      );
      solid(
        [
          [0.235, 0.195],
          [0.225, 0.237],
          [-0.12, 0.24],
          [-0.12, 0.195],
        ],
        0.236,
        GLASS,
        0.92,
      );
      solid(
        [
          [0.29, 0.25],
          [0.26, 0.272],
          [-0.15, 0.275],
          [-0.16, 0.25],
        ],
        0.25,
        0xe9e0c8,
        0.85,
      );
      solid(
        [
          [-0.15, 0.255],
          [-0.16, 0.275],
          [-0.44, 0.27],
          [-0.45, 0.25],
        ],
        0.27,
        canvas,
        0.85,
      );
      for (const z of [-0.2, -0.43])
        for (const side of [-0.115, 0.115])
          parts.push({
            geometry: rodBetween([side, 0.12, z], [side, 0.26, z], 0.005, 4),
            color: 0xb08a4a,
          });
    } else {
      solid(
        [
          [0.12, 0.15],
          [0.09, 0.215],
          [-0.2, 0.225],
          [-0.2, 0.12],
          [0.1, 0.12],
        ],
        0.2,
        0x9a9c98,
        0.86,
      );
      solid(
        [
          [0.07, 0.17],
          [0.06, 0.2],
          [-0.17, 0.207],
          [-0.17, 0.17],
        ],
        0.207,
        GLASS,
        0.92,
      );
      solid(
        [
          [-0.2, 0.12],
          [-0.22, 0.25],
          [-0.42, 0.23],
          [-0.48, 0.12],
        ],
        0.23,
        canvas,
        0.78,
      );
    }
    if (style < 2) parts.push(...outboardParts());
    if (style !== 3) {
      const rail = [0.2, 0.36, 0.47].map((z) => ({ z, ...hullStation(z, beam) }));
      for (const side of [-1, 1]) {
        for (let i = 1; i < rail.length; i++) {
          const point = ({ z, half, sheer }) => [side * half * 0.92, sheer + 0.07, z];
          parts.push({
            geometry: rodBetween(point(rail[i - 1]), point(rail[i]), 0.004, 4),
            color: 0xcdd2d4,
          });
          parts.push({
            geometry: rodBetween(
              [side * rail[i].half * 0.92, rail[i].sheer, rail[i].z],
              point(rail[i]),
              0.004,
              4,
            ),
            color: 0xcdd2d4,
          });
        }
      }
    }
    for (const side of [-1, 1]) {
      for (const z of [-0.33, 0.02]) {
        const { half, sheer } = hullStation(z, beam);
        parts.push({
          geometry: new THREE.CapsuleGeometry(0.013, 0.05, 2, 6).translate(
            side * (half + 0.012),
            sheer * 0.62,
            z,
          ),
          color: style % 2 ? 0x23406e : 0xf0efe9,
        });
      }
    }
    return parts;
  }

  /**
   * Get a copy of a model, which is built the first time that it is needed. The first is kept out of the scene, where its arrays would be
   * let go once it was drawn, as reaches built later need it too.
   */
  const modelOf = (style) => (models[style] ??= mergeParts(cruiserParts(style))).clone();

  /**
   * Moor boats, repeating the models.
   * @param {object[]} boats Each with x and z, its angle, its length in metres, its style from 0 to 4, and the level of its water if it
   *   is not the tide's.
   * @returns {THREE.InstancedMesh[]} A mesh for each style that there is any of.
   */
  function moor(boats) {
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    return Array.from({ length: STYLES }, (_, style) =>
      boats.filter((boat) => boat.style === style),
    )
      .filter((fleet) => fleet.length)
      .map((fleet) => {
        const mesh = new THREE.InstancedMesh(modelOf(fleet[0].style), paint, fleet.length);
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

  return { moor };
})();
