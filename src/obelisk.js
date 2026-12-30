/* The Teddington Obelisk on the Ham bank, the old boundary between the Thames Conservancy and the Port of London. */
(() => {
  /** OpenStreetMap node 4350373419. */
  const PLACE = [51.4342392, -0.3274285];
  /** The nearest point of the water's edge, which the plaque faces and the planting opens towards. */
  const WATERSIDE = { x: -521.8, z: -469.8 };
  const RAILING_RADIUS = 1.4;
  const CLEARING_RADIUS = 2.6;
  const VIEW_LENGTH = 9;
  const TRUNK_CLEARANCE = 4;
  const TREES = ["oak", "ash", "poplar", "pine", "distant"];
  const STONE = 0xbdb298;
  const STONE_DARK = 0x9e957d;
  const EARTH = 0x75634a;
  const IRON = 0x17191a;
  const PLAQUE = { width: 0.42, height: 0.24, y: 0.78 };

  /** Find the obelisk on the map. */
  const position = () => WeirPool.world.fromLatLon(...PLACE);

  /**
   * Tell whether a plant would stand in the obelisk's enclosure or hide it from the river. Trees are
   * judged by their trunks, so that their crowns can still hang nearby; lower plants by their spread.
   * @param {string} species Kind of plant.
   * @param {number} x Map position of the plant.
   * @param {number} z Map position of the plant.
   * @param {number} girth Scale of the plant's model across.
   * @returns {boolean} True if the plant should be left out.
   */
  function isClearedForObelisk(species, x, z, girth) {
    const { x: ox, z: oz } = position();
    if (TREES.includes(species)) return Math.hypot(x - ox, z - oz) < TRUNK_CLEARANCE;
    const length = Math.hypot(WATERSIDE.x - ox, WATERSIDE.z - oz);
    const view = [
      [ox, oz],
      [
        ox + ((WATERSIDE.x - ox) / length) * VIEW_LENGTH,
        oz + ((WATERSIDE.z - oz) / length) * VIEW_LENGTH,
      ],
    ];
    return WeirPool.util.closestOnPolyline(x, z, view).distance < CLEARING_RADIUS + girth * 0.4;
  }

  /** Build a square block, or a tapering square shaft, with crisp edges. */
  function squareStone(bottomSide, topSide, bottom, height, color = STONE) {
    const geometry = new THREE.CylinderGeometry(
      topSide * Math.SQRT1_2,
      bottomSide * Math.SQRT1_2,
      height,
      4,
    )
      .rotateY(Math.PI / 4)
      .translate(0, bottom + height / 2, 0)
      .toNonIndexed();
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /** Build one round step. */
  function roundStep(radius, bottom, height, color) {
    const geometry = new THREE.CylinderGeometry(radius - 0.015, radius, height, 32).translate(
      0,
      bottom + height / 2,
      0,
    );
    return { geometry, color };
  }

  /** Stack the steps, plinth, shaft and ball, from the ground up. */
  function stoneParts() {
    return [
      roundStep(0.8, -0.05, 0.21, STONE_DARK),
      roundStep(0.66, 0.16, 0.17, STONE),
      roundStep(0.53, 0.33, 0.17, STONE_DARK),
      squareStone(0.64, 0.62, 0.5, 0.09, STONE_DARK),
      squareStone(0.54, 0.54, 0.59, 0.4),
      squareStone(0.64, 0.6, 0.99, 0.09),
      squareStone(0.42, 0.36, 1.08, 0.12, STONE_DARK),
      squareStone(0.3, 0.22, 1.2, 1.72),
      squareStone(0.28, 0.28, 2.92, 0.06, STONE_DARK),
      squareStone(0.24, 0.08, 2.98, 0.09),
      { geometry: new THREE.SphereGeometry(0.1, 16, 12).translate(0, 3.15, 0), color: STONE },
    ];
  }

  /** Lay the bare trodden earth, with a ragged edge. */
  function earthPart() {
    const geometry = new THREE.CircleGeometry(2.1, 40);
    const { position: points } = geometry.attributes;
    for (let i = 1; i < points.count - 1; i++) {
      const angle = Math.atan2(points.getY(i), points.getX(i));
      const reach = 1 + 0.09 * Math.sin(angle * 3 + 1) + 0.05 * Math.sin(angle * 7);
      points.setXY(i, points.getX(i) * reach, points.getY(i) * reach);
    }
    points.setXY(points.count - 1, points.getX(1), points.getY(1));
    return { geometry: geometry.rotateX(-Math.PI / 2).translate(0, 0.02, 0), color: EARTH };
  }

  /** Paint pale mottling and rain streaks, tinted by the colour of each part. */
  function createWeatheringTexture(random) {
    return WeirPool.util.canvasTexture(128, 128, (context, w, h) => {
      context.fillStyle = "#eeeeea";
      context.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) {
        context.fillStyle = `rgba(${random() < 0.6 ? "90,88,66" : "255,255,250"},${random() * 0.22})`;
        context.fillRect(random() * w, random() * h, 1 + random() * 5, 1 + random() * 9);
      }
    });
  }

  /** Forge the ring of railings: thin bars, two flat rails, stouter posts and a few diagonal braces. */
  function railingParts() {
    const { rodBetween } = WeirPool.util;
    const bars = 64;
    const barsPerPost = 8;
    const at = (bar, height) => {
      const angle = (bar / bars) * Math.PI * 2;
      return [Math.sin(angle) * RAILING_RADIUS, height, Math.cos(angle) * RAILING_RADIUS];
    };
    const rails = [0.14, 1.04].map((height) =>
      new THREE.TorusGeometry(RAILING_RADIUS, 0.018, 4, bars)
        .rotateX(Math.PI / 2)
        .translate(0, height, 0),
    );
    const uprights = Array.from({ length: bars }, (_, bar) =>
      bar % barsPerPost
        ? rodBetween(at(bar, 0.04), at(bar, 1.17), 0.013, 4)
        : rodBetween(at(bar, 0), at(bar, 1.22), 0.028, 6),
    );
    const braces = [1, 3, 5, 7].map((post, i) => {
      const bar = post * barsPerPost;
      return rodBetween(at(bar, 0.14), at(bar + (i % 2 ? -5 : 5), 1.04), 0.014, 4);
    });
    return [...rails, ...uprights, ...braces].map((geometry) => ({ geometry }));
  }

  /** Build the plaque on the face of the plinth towards the river. */
  function createPlaque() {
    const texture = WeirPool.util.canvasTexture(336, 192, (context, w, h) => {
      context.fillStyle = "#3b4038";
      context.fillRect(0, 0, w, h);
      context.strokeStyle = context.fillStyle = "#d9d3bd";
      context.lineWidth = 5;
      context.strokeRect(9, 9, w - 18, h - 18);
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.font = "bold 30px serif";
      ["THAMES CONSERVANCY", "LOWER LIMIT", "1909"].forEach((line, i) =>
        context.fillText(line, w / 2, 52 + i * 46, w - 36),
      );
    });
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(PLAQUE.width, PLAQUE.height).translate(0, PLAQUE.y, 0.275),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6 }),
    );
    plaque.receiveShadow = true;
    return plaque;
  }

  /** Create the obelisk, its steps and railings, standing on the Ham bank and turned towards the river. */
  function createObelisk() {
    const { util, world } = WeirPool;
    const random = util.seededRandom(1909);
    const stone = new THREE.Mesh(
      util.mergeParts([...stoneParts(), earthPart()]),
      new THREE.MeshStandardMaterial({
        map: createWeatheringTexture(random),
        ...WeirPool.surfaceEffects.settingsFor("render"),
        vertexColors: true,
        roughness: 0.92,
      }),
    );
    const railings = new THREE.Mesh(
      util.mergeParts(railingParts()),
      new THREE.MeshStandardMaterial({ color: IRON, roughness: 0.55, metalness: 0.3 }),
    );
    for (const mesh of [stone, railings]) mesh.castShadow = mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.add(stone, railings, createPlaque());
    const { x, z } = position();
    group.position.set(x, world.LEVELS.ground, z);
    group.rotation.y = Math.atan2(WATERSIDE.x - x, WATERSIDE.z - z);
    return group;
  }

  Object.assign(WeirPool, { createObelisk, isClearedForObelisk });
})();
