/*
 * The two paddlers carrying a kayak to and fro over the boat rollers at Teddington Lock, by the steps beside them.
 *
 * Positions are [x, y, z], with x metres north from the northern edge of the rollers, y the height above the datum and z metres
 * upstream along them. The paddlers keep the kayak to their north: on their left shoulders going up, and on their right coming back.
 */

/**
 * Create the paddlers and their kayak. They are a single mesh.
 * @returns {{mesh: THREE.SkinnedMesh, update: Function}} The mesh, and update({ time, dt, boat }), to be called every frame.
 */
WeirPool.createLockPaddlers = () => {
  const { world, LOCK_PORTAGE, lockRollerHeight } = WeirPool;
  const { lerp, seededRandom } = WeirPool.util;
  const { createRig, watch, drift, hangHand, SHIRT } = WeirPool.figures;
  const { createCast, createWalk, createGait } = WeirPool.bridgePeople;
  const { createGreeter } = WeirPool.footbridgeGreeting;
  const { origin, direction } = world.ROLLERS;
  const { across, steps } = LOCK_PORTAGE;

  const SIDES = [1, -1];
  const PADDLERS = [
    {
      ahead: -1.2,
      look: { top: 0x2a2d31, vest: 0xe2502c, skin: 0xd49a78, hair: 0x6b4a2c },
    },
    {
      ahead: 1.2,
      look: { top: 0x2a2d31, vest: 0x2a7a8c, skin: 0xb98060, hair: 0x201914, hasPonytail: true },
    },
  ];
  /** Where the middle of the kayak goes between, clear of the water at both ends, and how fast. */
  const WALK = { ends: [-3.1, 10.2], cyclesPerSecond: 0.78, pauseSeconds: 5, startSeconds: 2 };
  /** Metres from the paddlers' line to the kayak on their shoulders, and that they step back to hold it in front of them. */
  const KAYAK_ASIDE = 0.36;
  const STEP_BACK = 0.28;
  /** Heights of the kayak's middle above their feet, on their shoulders and in front of them. */
  const KAYAK_HEIGHT = { carried: 1.56, held: 1.16 };
  const UPRIGHT_HIPS = 0.93;
  const KAYAK = { length: 4.4, color: 0xf2b21b, cockpit: 0x26292d };
  /** Metres from the rollers beyond which nobody can be seen moving, and that the boat moves in a frame if it was put there. */
  const ASLEEP = 170;
  const JUMP = 20;

  const rig = createRig();
  const random = seededRandom(1904);
  const walk = createWalk(WALK);
  const cast = createCast({
    rig,
    footingAt: lockRollerHeight,
    parapetAt: 0,
    parapetTopAt: lockRollerHeight,
  });
  const lifeboat = { position: new THREE.Vector3(), hasJumped: false, isPassingUnder: false };
  const lastPosition = new THREE.Vector3(Infinity, 0, 0);
  const moment = { cycles: 0, z: 0, carrying: 0, striding: 0, isReturning: false };
  const kayak = {
    bone: rig.addBone(),
    position: new THREE.Vector3(),
    x: new THREE.Vector3(1, 0, 0),
    y: new THREE.Vector3(),
    z: new THREE.Vector3(),
  };
  const still = new THREE.Matrix4();
  const spot = new THREE.Vector3();

  /** Shape the kayak and its cockpit, lying along Z. */
  function addKayak() {
    for (const [scale, y, color] of [
      [1, 0, KAYAK.color],
      [0.55, 0.12, KAYAK.cockpit],
    ]) {
      const isHull = scale === 1;
      const hull = new THREE.SphereGeometry(0.5, 14, 10)
        .rotateX(Math.PI / 2)
        .scale(isHull ? 0.6 : 0.37, isHull ? 0.33 : 0.21, KAYAK.length * scale)
        .translate(0, y, 0);
      rig.addPart(hull, kayak.bone, color);
    }
  }

  /** Find how steeply the ground climbs upstream at a distance along the rollers, as an angle. */
  const climbAt = (z) => Math.atan2(lockRollerHeight(z + 0.1) - lockRollerHeight(z - 0.1), 0.2);

  /** Find the height of what a shoe stands on: the slope, or a step if one is under it. */
  function footingUnder(z) {
    const nearest = steps.from + Math.round((z - steps.from) / steps.every) * steps.every;
    const isOnStep = nearest >= steps.from && nearest < steps.to && Math.abs(z - nearest) < 0.15;
    return lockRollerHeight(z) + (isOnStep ? steps.height : 0);
  }

  /** Work out how the carry is going after a number of cycles: carrying is 1 on their shoulders and 0 held in front of them. */
  function carryAt(cycles, target) {
    walk.legAt(cycles, target);
    target.cycles = cycles;
    target.carrying = target.leaving * (1 - target.arriving);
    return target;
  }

  /** Lay the kayak between the two paddlers, sloping as the ground does from one to the other. */
  function placeKayak(dip) {
    const { z, carrying } = moment;
    const [low, high] = PADDLERS.map(({ ahead }) => lockRollerHeight(z + ahead));
    const slope = Math.atan2(high - low, PADDLERS[1].ahead - PADDLERS[0].ahead);
    const lift = lerp(KAYAK_HEIGHT.held, KAYAK_HEIGHT.carried, carrying) + dip;
    kayak.position.set(KAYAK_ASIDE - across, (low + high) / 2 + lift, z);
    kayak.y.set(0, Math.cos(slope), -Math.sin(slope));
    kayak.z.set(0, Math.sin(slope), Math.cos(slope));
    rig.placeBone(kayak.bone, still, kayak.position, kayak.x, kayak.y, kayak.z);
  }

  /** Create one of the paddlers, and return the function that moves them. */
  function addPaddler({ ahead, look }, i) {
    const person = cast.addPerson({
      scale: 1,
      look: {
        ...look,
        sleeve: 0.6,
        bottoms: 0x1d2024,
        leg: 2,
        socks: null,
        torso: SHIRT,
        hasOpenHands: true,
      },
    });
    cast.addBackHair(person, look.hair);
    const { pose, holds, stands } = person;
    const gait = createGait(person, footingUnder);
    const greeter = createGreeter(person, {
      manner: {
        notice: [30, 45],
        waves: ["overhead", "broad"],
        bout: [2, 3.4],
        gap: [2, 5],
        isWalking: true,
        turnLimit: 0,
        sight: 1.9,
        freeArm: () => (moment.carrying > 0.95 ? Number(!moment.isReturning) : null),
      },
      random,
      face: cast.face,
      footingUnder,
      walker: { z: Infinity, way: 0 },
    });
    const offbeat = i * 0.5;
    const body = {};
    const print = {};

    /** Find where the body is after a number of cycles, facing the kayak while it is held in front of them. */
    function bodyAt(cycles, target) {
      carryAt(cycles, target);
      target.x = -across - STEP_BACK * (1 - target.carrying);
      target.z += ahead;
      target.facing = (Math.PI / 2) * (1 + (target.isReturning ? 1 : -1) * target.carrying);
      return target;
    }

    /** Move a hand from where it swings to its hold on the kayak, by an amount from 0 to 1. */
    function holdKayak(side, amount) {
      const hand = holds[side];
      const way = SIDES[side];
      const { carrying } = moment;
      spot
        .copy(kayak.position)
        .addScaledVector(kayak.x, lerp(-0.15, 0.16, carrying))
        .addScaledVector(kayak.y, lerp(-0.13, -0.17, carrying))
        .addScaledVector(kayak.z, ahead + way * lerp(-0.2, 0.13, carrying))
        .applyMatrix4(person.inverse);
      hand.grip.lerp(spot, amount);
      spot.set(-0.1 * way * carrying, lerp(-0.5, -1, carrying), lerp(-0.85, -0.15, carrying));
      hand.wrist.lerp(spot.normalize(), amount).normalize();
      spot.copy(kayak.z).transformDirection(person.inverse);
      hand.bar.lerp(spot, amount).addScaledVector(hand.wrist, -hand.bar.dot(hand.wrist));
      hand.bar.normalize();
      spot.set(0.4 * way, -1, -0.2);
      hand.elbow.lerp(spot, amount);
    }

    for (const [side, hand] of holds.entries()) hangHand(hand, side);

    return (time, dt) => {
      const { cycles, striding, carrying, isReturning } = moment;
      bodyAt(cycles, body);
      cast.stand(person, body.x, lockRollerHeight(body.z), body.z, body.facing);
      gait.placeFeet(cycles + offbeat, body, (count) => bodyAt(count - offbeat, print));
      for (const foot of stands) foot.pitch += climbAt(body.z) * Math.cos(body.facing);
      greeter.update(dt, lifeboat, false);
      gait.swayHips(cycles + offbeat, striding);
      const away = isReturning ? 1 : -1;
      pose.sway = 0.04 * away * carrying;
      pose.curve = 0.008 * Math.sin(time * 1.8 + i * 2);
      watch(person, lifeboat.position, {
        turn: 0.15 * drift(time, 13, i) + 0.1 * away * carrying,
        tilt: -0.12,
        range: greeter.state.isEngaged ? 100 : 45,
        dt,
      });
      greeter.stand(0, 0.05);
      const carryingHand = isReturning ? 1 : 0;
      for (let side = 0; side < 2; side++) {
        gait.swingHand(side, cycles + offbeat, striding);
        holdKayak(side, side === carryingHand ? 1 : 1 - carrying);
      }
      greeter.wave();
      person.solve();
    };
  }

  addKayak();
  const animations = PADDLERS.map(addPaddler);
  const mesh = rig.finish(17);
  const middle = (WALK.ends[0] + WALK.ends[1]) / 2;
  mesh.position.set(origin[0], 0, origin[1]);
  mesh.rotation.y = Math.atan2(...direction);
  mesh.updateMatrix();
  mesh.name = "lock-paddlers";
  const mooring = mesh.matrix.clone().invert();

  /** Move the paddlers and their kayak, which dips with their hips as they stride. */
  function move(time, dt) {
    carryAt(walk.cyclesAt(time), moment);
    const beat = moment.cycles * Math.PI * 2;
    const striding = 0.888 + 0.02 * Math.cos(beat * 2);
    placeKayak((striding - UPRIGHT_HIPS) * moment.striding);
    for (const animate of animations) animate(time, dt);
    rig.commit();
  }

  /**
   * Move everyone while the boat is near enough to see them.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} now Seconds since the start and since the last
   *   frame, and the lifeboat's position.
   */
  function update({ time, dt, boat }) {
    const { position } = lifeboat;
    position.set(boat.x, boat.y + 0.8, boat.z).applyMatrix4(mooring);
    lifeboat.hasJumped = position.distanceTo(lastPosition) > JUMP;
    lastPosition.copy(position);
    if (Math.hypot(position.x, position.z - middle) < ASLEEP) move(time, dt);
  }

  lifeboat.position.set(-ASLEEP, 0, 0);
  move(0, 0);
  return { mesh, update };
};
