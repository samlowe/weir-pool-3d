/* The white-haired man who stands on Mallard Place's pontoon, watching the river. */

/**
 * Create the man. His space has its origin on the deck between his feet, facing +Z with +X to his left.
 * @returns {{mesh: THREE.SkinnedMesh, update: Function}} The man, and update({ time, dt, boat }), to be called every frame.
 */
WeirPool.createPontoonWatcher = () => {
  const { world, util, pontoons } = WeirPool;
  const { createRig, addFigure, blob, shell, BODY, SHIRT } = WeirPool.figures;
  const { drift, watch, settle, shiftWeight, hangHand } = WeirPool.figures;

  const [LEFT, RIGHT] = [0, 1];
  const SIDES = [1, -1];
  const SCALE = 1.02;
  const HIP_HEIGHT = 0.935;
  const HEAD_RISE = BODY.waist + BODY.neckRise + BODY.neck;
  const WHITE_HAIR = 0xf4f3ee;
  /** Metres from the pontoon's downstream end, and from its middle towards the river. */
  const STANCE = { along: 36, across: 0.25 };
  const NOTICED_WITHIN = 90;
  const LOOK = {
    skin: 0xdba488,
    hair: WHITE_HAIR,
    top: 0x3f6690,
    sleeve: 2,
    looseSleeves: 0.006,
    bottoms: 0xb09c78,
    leg: 2,
    looseLegs: 0.012,
    socks: null,
    shoes: 0x4a3222,
    torso: SHIRT,
    hem: -0.072,
    hasOpenHands: true,
  };
  const COLLAR = [
    [0.515, 0.066, 0.062, -0.008],
    [0.5, 0.078, 0.074, -0.008],
    [0.468, 0.096, 0.086, -0.008],
    [0.46, 0.078, 0.068, -0.008],
  ];

  const rig = createRig();
  const base = new THREE.Matrix4().makeScale(SCALE, SCALE, SCALE);
  const person = {
    inverse: base.clone().invert(),
    scale: SCALE,
    gaze: null,
    interest: 0,
    distance: Infinity,
    ...addFigure(rig, { base, look: LOOK }),
  };
  const backHair = blob([0, -0.01, -0.038], [0.079, 0.08, 0.07], 9, 6).translate(0, HEAD_RISE, 0);
  rig.addPart(backHair, person.bones.head, WHITE_HAIR);
  rig.addPart(shell(COLLAR), person.bones.chest, 0xe8e6de);

  settle(person, { y: HIP_HEIGHT, pitch: 0.02 });
  [
    [0.12, 0.05],
    [-0.12, -0.02],
  ].forEach(([x, z], i) => {
    const foot = person.pose.feet[i];
    foot.ankle.set(x, BODY.ankle, z);
    foot.yaw = SIDES[i] * 0.2;
    foot.knee.set(SIDES[i] * 0.2, 0.1, 1);
  });

  const mesh = rig.finish(1.5);
  const { x, z, angle } = util.walkPolyline(world.MALLARD_PLACE.pontoon, Infinity, STANCE.along)[0];
  mesh.position.set(
    x + Math.cos(angle) * STANCE.across,
    pontoons.DECK_HEIGHT + 0.01,
    z - Math.sin(angle) * STANCE.across,
  );
  mesh.rotation.y = angle + Math.PI / 2;
  mesh.updateMatrix();
  mesh.name = "pontoon-watcher";
  const toOwnSpace = mesh.matrix.clone().invert();
  const boatPosition = new THREE.Vector3();

  /** Let the left arm hang, and rest the right hand at the trouser pocket. */
  function placeHands() {
    const [left, right] = person.pose.hands;
    const [shoulder, { hips }] = [person.shoulders[LEFT], person.pose];
    hangHand(left, LEFT);
    left.grip.set(shoulder.x + 0.055, shoulder.y - 0.605, shoulder.z + 0.035);
    left.elbow.set(0.3, -0.2, -1);
    hangHand(right, RIGHT);
    right.grip.set(hips.x - 0.19, hips.y - 0.08, hips.z + 0.07);
    right.elbow.set(-1, -0.1, -0.8);
  }

  /**
   * Stand easy, looking up and down the river, or at the lifeboat when it is near.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  function update({ time, dt, boat }) {
    boatPosition.set(boat.x, boat.y + 0.8, boat.z).applyMatrix4(toOwnSpace);
    watch(person, boatPosition, {
      turn: 0.5 * drift(time, 19, 2),
      tilt: -0.05,
      range: NOTICED_WITHIN,
      dt,
    });
    shiftWeight(person, time, 27, 1);
    person.solveTorso();
    placeHands();
    person.solve();
    rig.commit();
  }

  return { mesh, update };
};
