/*
 * A red double-decker that crosses Richmond Bridge from Middlesex to Surrey as the camera comes near. It is built in its own
 * axes: x forwards, y up from the road and z towards the upstream side, and then placed in the bridge's.
 */
WeirPool.richmondBus = (() => {
  const { lerp, mergeParts, boxAt } = WeirPool.util;

  /** Metres along the bridge where it waits to set off and where it pulls up, and across it for its lane. */
  const RUN = { from: -36, to: 185, lane: -1.6 };
  const CRUISE = 6;
  const PICK_UP = 1.2;
  /** How near the camera must be to the middle of the bridge for it to set off, and seconds it stands before going again. */
  const NOTICE = 190;
  const PAUSE = 12;
  const HALF_WIDTH = 1.25;
  const BEVEL = 0.1;
  const PAINT = {
    red: 0xb3151b,
    roof: 0xc4343a,
    seal: 0x141618,
    glass: 0x3d5261,
    cream: 0xe8dfc4,
    advert: 0x23496e,
    amber: 0xf2b526,
    lamp: 0xf5f1da,
    tail: 0xd8321f,
    tyre: 0x151515,
    hub: 0x8e9295,
  };

  const box = (width, height, depth, x, y, z, color) => ({
    geometry: boxAt(width, height, depth, x, y, z),
    color,
  });

  /** Sweep a side view across the bus, with its edges rounded off. */
  function swept(width, color, draw) {
    const shape = new THREE.Shape();
    draw(shape);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: width - BEVEL * 2,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 2,
      curveSegments: 6,
    }).translate(0, 0, BEVEL - width / 2);
    return { geometry, color };
  }

  /** The body with its rounded front and back, and the shallow dome of the roof. */
  function shellParts() {
    return [
      swept(HALF_WIDTH * 2, PAINT.red, (shape) => {
        shape.moveTo(-5.35, 0.6);
        shape.lineTo(5.35, 0.6);
        shape.lineTo(5.35, 3.85);
        shape.quadraticCurveTo(5.3, 4.32, 4.6, 4.32);
        shape.lineTo(-4.85, 4.32);
        shape.quadraticCurveTo(-5.35, 4.32, -5.35, 3.8);
      }),
      swept(2.14, PAINT.roof, (shape) => {
        shape.moveTo(-4.9, 4.34);
        shape.lineTo(4.55, 4.34);
        shape.quadraticCurveTo(3.9, 4.54, 2.8, 4.54);
        shape.lineTo(-3.4, 4.54);
        shape.quadraticCurveTo(-4.4, 4.54, -4.9, 4.34);
      }),
    ];
  }

  /** A pane in a black rubber surround on a face of the bus, which faces along z, or along x if it is an end. */
  function pane(across, height, [x, y, z], isEnd = false) {
    const slab = (grow, depth, proud, color) =>
      isEnd
        ? box(depth, height + grow, across + grow, x + Math.sign(x) * proud, y, z, color)
        : box(across + grow, height + grow, depth, x, y, z + Math.sign(z) * proud, color);
    return [slab(0.1, 0.02, 0.01, PAINT.seal), slab(0, 0.02, 0.022, PAINT.glass)];
  }

  /** The two rows of side windows, the advertisement between them and the doors on the nearside. */
  function sideParts() {
    return [-1, 1].flatMap((side) => {
      const z = side * HALF_WIDTH;
      const isNearside = side < 0;
      const upper = Array.from({ length: 8 }, (_, i) =>
        pane(1.06, 0.8, [-4.42 + i * 1.23, 3.44, z]),
      );
      const lower = [-4.3, -3.07, -1.84, -0.61, 0.62, 1.85, 3.08, 4.4]
        .filter((x) => !(isNearside && (x === -0.61 || x === 4.4)))
        .map((x) => pane(1.06, 0.82, [x, 1.86, z]));
      const doors = isNearside
        ? [-0.91, -0.31, 4.1, 4.7].map((x) => pane(0.46, 1.62, [x, 1.46, z]))
        : [];
      return [
        ...upper.flat(),
        ...lower.flat(),
        ...doors.flat(),
        box(10.4, 0.07, 0.02, -0.05, 2.43, z + side * 0.01, PAINT.cream),
        box(5.6, 0.44, 0.02, -0.9, 2.74, z + side * 0.012, PAINT.advert),
        box(3.1, 0.09, 0.02, -1.7, 2.8, z + side * 0.024, PAINT.cream),
        box(2.2, 0.07, 0.02, -2.15, 2.64, z + side * 0.024, PAINT.amber),
        box(0.7, 0.3, 0.02, 1.25, 2.74, z + side * 0.024, PAINT.amber),
      ];
    });
  }

  /** Windscreens, destination blind, lamps and mirrors in front, and the windows and tail lights behind. */
  function endParts() {
    const front = 5.45;
    const blind = [
      box(0.03, 0.42, 1.7, front + 0.015, 2.63, 0, PAINT.seal),
      ...[-0.6, -0.42, -0.24].map((z) =>
        box(0.02, 0.24, 0.12, front + 0.035, 2.63, z, PAINT.amber),
      ),
      box(0.02, 0.1, 0.72, front + 0.035, 2.69, 0.3, PAINT.cream),
      box(0.02, 0.07, 0.5, front + 0.035, 2.54, 0.3, PAINT.cream),
    ];
    const sided = [-1, 1].flatMap((side) => [
      ...pane(1.02, 0.86, [front, 3.45, side * 0.56], true),
      ...pane(1.02, 1, [front, 1.77, side * 0.56], true),
      box(0.04, 0.16, 0.3, front + 0.02, 0.88, side * 0.85, PAINT.lamp),
      box(0.04, 0.3, 0.14, -front - 0.02, 1.05, side * 1, PAINT.tail),
      box(0.36, 0.05, 0.05, front + 0.14, 2.75, side * 1.28, PAINT.seal),
      box(0.08, 0.34, 0.16, front + 0.3, 2.6, side * 1.32, PAINT.seal),
    ]);
    return [
      ...blind,
      ...sided,
      ...pane(1.7, 0.74, [-front, 3.42, 0], true),
      ...pane(1.5, 0.6, [-front, 1.95, 0], true),
    ];
  }

  function wheelParts() {
    const disc = (radius, depth, x, z, color) => ({
      geometry: new THREE.CylinderGeometry(radius, radius, depth, 12)
        .rotateX(Math.PI / 2)
        .translate(x, 0.5, z),
      color,
    });
    return [-3.2, 3].flatMap((x) =>
      [-1, 1].flatMap((side) => [
        disc(0.62, 0.02, x, side * (HALF_WIDTH + 0.005), PAINT.seal),
        disc(0.5, 0.3, x, side * 1.14, PAINT.tyre),
        disc(0.22, 0.02, x, side * 1.3, PAINT.hub),
      ]),
    );
  }

  /** Merge the whole bus into one mesh. */
  function createMesh() {
    const mesh = new THREE.Mesh(
      mergeParts([...shellParts(), ...sideParts(), ...endParts(), ...wheelParts()]),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
    );
    mesh.name = "richmond-bridge-bus";
    mesh.castShadow = mesh.receiveShadow = true;
    Object.assign(mesh.userData, { staysApart: true });
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    return mesh;
  }

  /**
   * Build the bus and have it run by itself. It waits at the Middlesex end until the camera is near, drives over and pulls up,
   * and only goes back to the start while neither end of its run is in view, so that it is never seen to jump.
   * @param {THREE.Matrix4} placement From the bridge's axes to the world's.
   * @param {(s: number) => number} roadAt Height of the road at whole metres along the bridge.
   * @returns {THREE.Mesh} The bus, which moves itself each time it is drawn.
   */
  function build(placement, roadAt) {
    const mesh = createMesh();
    const heightAt = (s) =>
      lerp(roadAt(Math.floor(s)), roadAt(Math.floor(s) + 1), s - Math.floor(s));
    const inWorld = (s) => new THREE.Vector3(s, heightAt(s) + 2, RUN.lane).applyMatrix4(placement);
    const middle = inWorld(77);
    const ends = [RUN.from, RUN.to].map((s) => new THREE.Sphere(inWorld(s), 9));
    const local = new THREE.Matrix4();
    const tilt = new THREE.Matrix4();
    const view = new THREE.Frustum();
    const projection = new THREE.Matrix4();
    let s = RUN.from;
    let speed = 0;
    let standing = PAUSE;
    let last = null;

    function place() {
      const slope = Math.atan((heightAt(s + 2.5) - heightAt(s - 2.5)) / 5);
      local.makeTranslation(s, heightAt(s) + 0.02, RUN.lane).multiply(tilt.makeRotationZ(slope));
      mesh.matrix.multiplyMatrices(placement, local);
      mesh.matrixWorld.copy(mesh.matrix);
    }

    /** Tell whether neither end of the run can be seen. */
    function isUnwatched(camera) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      view.setFromProjectionMatrix(projection);
      return !ends.some((end) => view.intersectsSphere(end));
    }

    function drive(dt, camera) {
      if (s >= RUN.to) {
        if (!isUnwatched(camera)) return;
        [s, standing] = [RUN.from, 0];
        return;
      }
      standing += dt;
      const isNear =
        Math.hypot(camera.position.x - middle.x, camera.position.z - middle.z) < NOTICE;
      if (s === RUN.from && (!isNear || standing < PAUSE)) return;
      const braking = Math.sqrt(2 * PICK_UP * (RUN.to - s)) + 0.2;
      speed = Math.min(CRUISE, braking, speed + PICK_UP * dt);
      s = Math.min(RUN.to, s + speed * dt);
      if (s === RUN.to) speed = 0;
    }

    mesh.onBeforeRender = (renderer, scene, camera) => {
      if (camera.position.y < 0) return;
      const now = performance.now();
      const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
      last = now;
      drive(dt, camera);
      place();
    };
    place();
    return mesh;
  }

  return { build };
})();
