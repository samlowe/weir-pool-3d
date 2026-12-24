/* People on the suspension footbridge, who wave to the lifeboat: two watching the river, two talking, one taking photos and
   one walking across. */

/** How the people on the footbridge greet the lifeboat: when each of them waves, how, and the way they turn to do it. */
WeirPool.footbridgeGreeting = (() => {
  const { clamp, lerp, smoothstep, wrapAngle } = WeirPool.util;
  const { BODY } = WeirPool.figures;
  const { damp } = THREE.MathUtils;

  const UP = new THREE.Vector3(0, 1, 0);
  const SIDES = [1, -1];

  /**
   * Ways to wave. In radians: lift, how far the upper arm is raised from hanging, and heave, how much that varies; out, how
   * far round to the side it points; lean and sway, the forearm's middle position and swing, outwards from upright; tilt, how far
   * the forearm leans towards the boat; and flick, the wrist's own swing. beat is the range of waves in a second.
   */
  const WAVES = {
    overhead: {
      lift: 2.25,
      heave: 0.09,
      out: 1.1,
      lean: 0,
      sway: 0.4,
      tilt: 0.1,
      flick: 0.2,
      beat: [1.05, 1.45],
    },
    broad: {
      lift: 1.5,
      heave: 0.05,
      out: 0.9,
      lean: 0.08,
      sway: 0.48,
      tilt: 0.12,
      flick: 0.24,
      beat: [1.35, 1.8],
    },
    small: {
      lift: 1.05,
      heave: 0.02,
      out: 0.95,
      lean: 0.16,
      sway: 0.2,
      tilt: 0.3,
      flick: 0.3,
      beat: [1.8, 2.3],
    },
    high: {
      lift: 1.9,
      heave: 0.06,
      out: 1.1,
      lean: 0.1,
      sway: 0.46,
      tilt: 0.1,
      flick: 0.24,
      beat: [1.7, 2.2],
    },
    eager: {
      lift: 2.2,
      heave: 0.1,
      out: 1.1,
      lean: 0.08,
      sway: 0.4,
      tilt: 0.08,
      flick: 0.2,
      beat: [1.9, 2.4],
    },
  };

  /**
   * Metres: leaveBy, how much further off than where it was noticed the boat is when a visit ends; close, the range in which it
   * counts as close; overhead, too nearly underneath to tell which way it is. behind is the share of the usual distance at which a
   * boat behind someone is noticed. under is how near the bridge the boat is, in metres, or how soon it will be there, in seconds,
   * for it to be passing under. Seconds: linger, between the odd waves to a boat that stays; ready, how soon before a wave someone
   * turns to the boat. sight is how far round they can see it, in radians.
   */
  const VISIT = {
    leaveBy: 14,
    behind: 0.75,
    under: { within: 7, seconds: 1.3 },
    close: [24, 34],
    overhead: 2.5,
    linger: [16, 38],
    ready: 2.5,
    sight: 1.6,
  };
  /** How far round the boat may be before someone steps round to it, and where that leaves it. */
  const TURNING = { limit: 1.05, comfort: 0.45, twist: 0.42 };
  const STEP = { seconds: 0.3, reach: 0.8, lift: 0.05, slack: 0.02 };
  /**
   * Seconds to raise an arm, to lower it, and to take a hand off the parapet; and how far round someone lets go, takes hold and could
   * still keep it there.
   */
  const ARM = { raise: 0.75, lower: 0.95, release: 0.6, letGoAt: 0.4, holdAt: 0.7, keep: 0.5 };
  const LEAN = 0.17;
  /** Metres within which someone waving across the deck gives way to a walker: once he is past, and as he comes. */
  const GIVE_WAY = { past: 1, coming: 2.4 };
  /** Metres that someone at a parapet steps in from it to turn round, and the angles that this happens between. */
  const ROOM = { by: 0.16, from: 0.1, to: 0.9 };

  const goal = {
    grip: new THREE.Vector3(),
    bar: new THREE.Vector3(),
    wrist: new THREE.Vector3(),
    elbow: new THREE.Vector3(),
  };
  const midway = new THREE.Vector3();
  const upperArm = new THREE.Vector3();
  const foreArm = new THREE.Vector3();
  const palm = new THREE.Vector3();
  const across = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const reach = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const middle = new THREE.Vector3();
  const wristFrom = new THREE.Vector3();
  const wristTo = new THREE.Vector3();
  const arm = new THREE.Quaternion();
  const held = new THREE.Quaternion();
  const wanted = new THREE.Quaternion();

  /** Set a rotation to the one that turns X, Y and their cross product to a pair of square directions. */
  function setFrame(target, x, y) {
    across.crossVectors(x, y);
    return target.setFromRotationMatrix(basis.makeBasis(x, y, across));
  }

  /** Find how a bent arm's forearm is turned: X along the elbow's hinge, and Y from the elbow to the wrist. */
  function setForeArmFrame(target, shoulder, wrist, elbow) {
    const { upperArm: upper, foreArm: lower } = BODY;
    reach.subVectors(wrist, shoulder);
    const distance = clamp(reach.length(), 0.05, upper + lower - 0.001);
    reach.normalize();
    outward.copy(elbow).addScaledVector(reach, -elbow.dot(reach)).normalize();
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    middle
      .copy(reach)
      .multiplyScalar(along - distance)
      .addScaledVector(outward, Math.sqrt(Math.max(upper * upper - along * along, 0)))
      .normalize()
      .negate();
    outward.cross(reach);
    return setFrame(target, outward, middle);
  }

  /** Find how a hand is turned on its forearm, and where its wrist is. */
  function readHand(target, wrist, shoulder, hand) {
    wrist.copy(hand.grip).addScaledVector(hand.wrist, BODY.grip);
    setForeArmFrame(arm, shoulder, wrist, hand.elbow).invert();
    return setFrame(target, hand.bar, hand.wrist).premultiply(arm);
  }

  /**
   * Move a hand part of the way to the goal, its wrist curving past midway. The hand turns with the forearm on the way, so that the
   * wrist never bends further than it does at either end.
   */
  function moveHand(hand, shoulder, amount) {
    readHand(held, wristFrom, shoulder, hand);
    readHand(wanted, wristTo, shoulder, goal);
    held.slerp(wanted, amount);
    wristFrom.lerp(midway, amount).lerp(midway.lerp(wristTo, amount), amount);
    hand.elbow.normalize().lerp(goal.elbow, amount);
    held.premultiply(setForeArmFrame(arm, shoulder, wristFrom, hand.elbow));
    hand.bar.set(1, 0, 0).applyQuaternion(held);
    hand.wrist.set(0, 1, 0).applyQuaternion(held);
    hand.grip.copy(wristFrom).addScaledVector(hand.wrist, -BODY.grip);
  }

  /** Set a direction from its angle outwards from upright, for the arm on a side, and its tilt forwards. */
  const setUpward = (target, side, outward, tilt) =>
    target.set(
      side * Math.sin(outward) * Math.cos(tilt),
      Math.cos(outward) * Math.cos(tilt),
      Math.sin(tilt),
    );

  /**
   * Give a person the will to wave at the lifeboat.
   *
   * A visit starts when the boat comes near, and brings a wave or two, then more once it is close. A boat that stays gets only the
   * odd wave after that. A visit ends when the boat has gone or been put somewhere else.
   *
   * @param {object} person From addPerson: their figure, with x, z, facing and scale; holds, where their hands would otherwise be; and
   *   stands, where their feet are when they face their usual way.
   * @param {object} options
   * @param {object} options.manner notice, the range of distances in metres at which they may start; waves, the names of the ways
   *   they wave, with the one for a distant boat first; bout and gap, ranges of seconds for a wave and the pause after it; and
   *   optionally arm (0 left, 1 right, otherwise either), bothArms (the chance of using both), turnLimit (how far round they will
   *   step, in radians) and bounce (how far they dip as they wave, in metres), lean (how far they lean over the parapet, in radians), tuck (how much further forward their
   *   elbows stay than usual, in radians) and
   *   isWalking.
   * @param {Function} options.random Seeded random numbers from 0 to 1.
   * @param {Function} options.face Turn the person's space on the bridge by an angle from their usual facing, having stepped across
   *   it by a distance in metres.
   * @param {Function} options.footingUnder Height of the deck under a shoe at a distance along the bridge.
   * @param {{z: number, way: number}} options.walker Where someone walking across is along the bridge, and the way he is going:
   *   1, -1, or 0 when he is standing.
   * @returns {object} The greeter: update, then stand, then wave, each to be called every frame; and state, to be read only.
   */
  function createGreeter(person, { manner, random, face, footingUnder, walker }) {
    const { pose, holds, stands, shoulders } = person;
    const settledPitch = pose.pitch;
    const {
      arm: onlyArm,
      bothArms = 0,
      turnLimit = Infinity,
      bounce = 0,
      lean = LEAN,
      tuck = 0,
    } = manner;
    const between = ([low, high]) => lerp(low, high, random());
    const state = {
      isVisited: false,
      isMet: false,
      isPassed: false,
      isWaving: false,
      isEngaged: false,
      isReleased: false,
      noticeAt: between(manner.notice),
      closeAt: between(VISIT.close),
      bouts: 0,
      wait: 0,
      boutLeft: 0,
      stance: 0,
      turn: 0,
      off: 0,
      twist: 0,
      lean: 0,
      letGo: 0,
      beat: 0,
      phase: 0,
      liftBy: 0,
      wave: WAVES.broad,
      raised: [0, 0],
      isUsed: [false, false],
    };
    const { raised, isUsed } = state;
    const sighted = { bearing: 0, flat: Infinity, drop: 0 };
    const footing = SIDES.map(() => ({ angle: 0, from: 0, to: 0, progress: 1 }));

    /** How far to step across the bridge, away from a parapet beside them, when turned by an angle. */
    const roomFor = (turn) =>
      -Math.sign(person.x) *
      smoothstep(0.6, 0.85, Math.abs(person.x)) *
      ROOM.by *
      smoothstep(ROOM.from, ROOM.to, Math.abs(wrapAngle(turn)));

    /** Set a vector, in the space of someone facing as usual, to how far they have stepped in when turned by an angle. */
    const setInward = (target, turn) =>
      target.set(roomFor(turn) / person.scale, 0, 0).applyAxisAngle(UP, -person.facing);

    /** Find the boat from where they stand: its bearing from the way they usually face, its distance and how far below their eyes. */
    function sight(boat) {
      const [aside, ahead] = [boat.x - person.x, boat.z - person.z];
      sighted.flat = Math.hypot(aside, ahead);
      sighted.bearing = wrapAngle(Math.atan2(aside, ahead) - person.facing);
      sighted.drop = Math.atan2(person.y + 1.6 * person.scale - boat.y, sighted.flat);
    }

    /** Greet the boat as it passes under: wave again soon, or keep on waving, and be ready for another. */
    function cheer() {
      state.isPassed = true;
      state.bouts = Math.max(state.bouts, random() < 0.5 ? 2 : 1);
      state.wait = Math.min(state.wait, 0.7 * random());
      if (state.isWaving) state.boutLeft = Math.max(state.boutLeft, 1.4 + 1.8 * random());
    }

    /** Notice the boat coming, coming close and going, and allow for some waves each time. */
    function followVisit({ hasJumped, isPassingUnder }) {
      const { flat, bearing } = sighted;
      if (state.isVisited && (hasJumped || flat > state.noticeAt + VISIT.leaveBy)) {
        Object.assign(state, { isVisited: false, isMet: false, isPassed: false, bouts: 0 });
        state.boutLeft = Math.min(state.boutLeft, 0.8 * random());
        state.noticeAt = between(manner.notice);
        state.closeAt = between(VISIT.close);
        return;
      }
      const isBehind = Math.abs(bearing) > 1.9;
      if (!state.isVisited && flat < state.noticeAt * (isBehind ? VISIT.behind : 1)) {
        state.isVisited = true;
        state.bouts = random() < 0.4 ? 2 : 1;
        state.wait = 0.1 + 1.3 * random();
      }
      if (state.isVisited && !state.isMet && flat < state.closeAt) {
        state.isMet = true;
        state.bouts += random() < 0.5 ? 2 : 1;
        state.wait = Math.min(state.wait, 0.1 + 0.9 * random());
      }
      if (state.isMet && !state.isPassed && isPassingUnder) cheer();
    }

    /** Choose which arm to use, or both, going by the side the boat is on. */
    function chooseArms() {
      const isBoth = random() < bothArms;
      const nearer = state.off > 0 ? 0 : 1;
      const chosen = onlyArm ?? (random() < 0.8 ? nearer : 1 - nearer);
      for (let i = 0; i < 2; i++) isUsed[i] = isBoth || i === chosen;
    }

    /** Begin a wave of a kind, length and pace of its own. */
    function startWave() {
      const { waves } = manner;
      const isDistant = sighted.flat > 38 && random() < 0.7;
      state.wave = WAVES[waves[isDistant ? 0 : Math.floor(random() * waves.length)]];
      state.liftBy = 0.16 * (random() - 0.5);
      state.beat = between(state.wave.beat) * Math.PI * 2;
      state.phase = random() < 0.5 ? 0 : Math.PI;
      state.boutLeft = between(manner.bout);
      state.bouts = Math.max(0, state.bouts - 1);
      state.isWaving = true;
      chooseArms();
    }

    /** How squarely they face the parapet beside them, from 1 to -1 when their back is to it, or 0 away from the sides. */
    const facingOut = () =>
      Math.abs(person.x) > 0.6 ? Math.sin(person.facing + state.turn) * Math.sign(person.x) : 0;

    /** Tell whether the walker is about to pass close in front, where a raised arm would be in his way. */
    function isGivingWay() {
      if (manner.isWalking || facingOut() > 0.5) return false;
      const { z, way } = walker;
      const beyond = way === 0 ? Math.abs(person.z - z) : (person.z - z) * way;
      return beyond > -GIVE_WAY.past && beyond < (way === 0 ? GIVE_WAY.past : GIVE_WAY.coming);
    }

    /** Start and stop waving in their own time. */
    function followMood(dt) {
      if (state.isWaving) {
        state.boutLeft = isGivingWay() ? 0 : state.boutLeft - dt;
        if (state.boutLeft > 0) return;
        state.isWaving = false;
        state.wait = between(state.bouts ? manner.gap : VISIT.linger);
        return;
      }
      if (!state.isVisited) return;
      state.wait -= dt;
      const isInSight =
        sighted.flat < VISIT.overhead ||
        Math.abs(wrapAngle(sighted.bearing - state.turn)) < VISIT.sight;
      const areArmsDown = raised[0] === 0 && raised[1] === 0;
      if (state.wait > 0 || !areArmsDown) return;
      if (isInSight && !isGivingWay()) startWave();
      else state.wait = 0.9 * random();
    }

    /** Decide which way to stand: as usual, or stepped round to have the boat comfortably ahead. */
    function chooseStance(canTurn) {
      const isDue = state.isVisited && (state.bouts > 0 || state.wait < VISIT.ready);
      const isWithinReach = Math.abs(sighted.bearing) < turnLimit + 1.3;
      state.isEngaged = isWithinReach && (state.isWaving || isDue);
      if (!canTurn || !state.isEngaged) {
        state.stance = Math.round(state.turn / (Math.PI * 2)) * Math.PI * 2;
        return;
      }
      if (sighted.flat < VISIT.overhead) return;
      const round = wrapAngle(sighted.bearing - state.stance);
      if (Math.abs(round) < TURNING.limit) return;
      state.stance = clamp(
        state.stance + round - Math.sign(round) * TURNING.comfort,
        -turnLimit,
        turnLimit,
      );
    }

    /** Begin a step with whichever foot has further to go, unless one is already on its way. */
    function startStep() {
      if (footing[0].progress < 1 || footing[1].progress < 1) return;
      const lags = [state.stance - footing[0].angle, state.stance - footing[1].angle];
      const next = Math.abs(lags[1]) > Math.abs(lags[0]) + 1e-6 ? 1 : 0;
      if (Math.abs(lags[next]) < STEP.slack) return;
      const foot = footing[next];
      foot.from = foot.angle;
      foot.to = foot.angle + clamp(lags[next], -STEP.reach, STEP.reach);
      foot.progress = 0;
    }

    /** Forget any whole turns, and the last trace of a turn, once they are back to standing as usual. */
    function squareUp() {
      const isBack = Math.abs(state.turn - state.stance) < 1e-3;
      if (state.turn === 0 || state.isEngaged || !isBack) return;
      if (footing.some(({ progress }) => progress < 1)) return;
      state.turn = state.stance = 0;
      for (const foot of footing) foot.angle = 0;
    }

    /** Step round towards their stance one foot at a time, the body following the feet. */
    function stepRound(dt) {
      if (state.stance === 0 && state.turn === 0 && footing[0].progress === 1) return;
      startStep();
      for (const foot of footing) {
        if (foot.progress === 1) continue;
        foot.progress = Math.min(1, foot.progress + dt / STEP.seconds);
        foot.angle = lerp(foot.from, foot.to, smoothstep(0, 1, foot.progress));
      }
      state.turn = damp(state.turn, (footing[0].angle + footing[1].angle) / 2, 9, dt);
      squareUp();
    }

    /** Follow the boat with the chest, and lean over a parapet in front of them as it goes under. */
    function followWithBody(dt) {
      if (sighted.flat > VISIT.overhead) {
        const off = clamp(wrapAngle(sighted.bearing - state.turn), -1.6, 1.6);
        state.off = damp(state.off, off, 6, dt);
      }
      const { off, isEngaged } = state;
      const twist = isEngaged ? clamp(off * 0.45, -TURNING.twist, TURNING.twist) : 0;
      state.twist = damp(state.twist, twist, 4, dt);
      const reach = smoothstep(0.55, 0.95, facingOut()) * smoothstep(0.22, 0.5, sighted.drop);
      state.lean = damp(state.lean, isEngaged ? reach * lean : 0, 2.5, dt);
    }

    /** Raise and lower the arms, and take hands off the parapet to turn away from it. */
    function moveArms(dt) {
      for (let i = 0; i < 2; i++) {
        const isUp = state.isWaving && isUsed[i];
        raised[i] = clamp(raised[i] + (isUp ? dt / ARM.raise : -dt / ARM.lower), 0, 1);
      }
      const pace = 1 + 0.12 * Math.sin(state.phase * 0.37);
      if (raised[0] || raised[1]) state.phase += state.beat * pace * dt;
      const isTurnedAway = Math.abs(wrapAngle(state.stance)) > ARM.letGoAt;
      const isStillRound = state.isReleased && Math.abs(wrapAngle(state.turn)) > ARM.holdAt;
      state.isReleased = isTurnedAway || isStillRound;
      state.letGo = clamp(state.letGo + (state.isReleased ? dt : -dt) / ARM.release, 0, 1);
    }

    /**
     * Follow the boat, decide what to do and turn to it.
     * @param {number} dt Seconds since the last frame.
     * @param {{position: THREE.Vector3, hasJumped: boolean, isPassingUnder: boolean}} boat The lifeboat's position in the bridge's
     *   space, whether it has just been put somewhere else, and whether it is about to be under the bridge.
     * @param {boolean} [canTurn] Whether they are standing still, and so free to step round.
     */
    function update(dt, boat, canTurn = true) {
      sight(boat.position);
      followVisit(boat);
      followMood(dt);
      chooseStance(canTurn);
      stepRound(dt);
      face(person, state.turn, roomFor(state.turn));
      followWithBody(dt);
      moveArms(dt);
    }

    /** Put a foot where it stands on the deck, whichever way the body has turned since. */
    function placeFoot(i) {
      const { ankle, yaw, pitch, knee } = stands[i];
      const { angle, from, to, progress } = footing[i];
      const foot = pose.feet[i];
      foot.ankle.copy(ankle);
      foot.knee.copy(knee);
      foot.yaw = yaw;
      foot.pitch = pitch;
      const round = angle - state.turn;
      if (round === 0 && angle === 0) return;
      const footingAfter = (turned) => {
        const facing = person.facing + turned;
        const ahead = ankle.z * Math.cos(facing) - ankle.x * Math.sin(facing);
        return footingUnder(person.z + ahead * person.scale);
      };
      const standsOn =
        progress < 1
          ? lerp(footingAfter(from), footingAfter(to), smoothstep(0, 1, progress))
          : footingAfter(angle);
      foot.ankle.applyAxisAngle(UP, angle).add(setInward(across, angle));
      foot.ankle.sub(setInward(across, state.turn)).applyAxisAngle(UP, -state.turn);
      foot.ankle.y += (standsOn - footingAfter(0)) / person.scale;
      foot.ankle.y += Math.sin(progress * Math.PI) * STEP.lift;
      foot.knee.applyAxisAngle(UP, round);
      foot.yaw += round;
    }

    /** How much they are waving, from 0 to 1. */
    const effort = () => smoothstep(0, 1, Math.max(raised[0], raised[1]));

    /**
     * Pose the feet and torso, ready for placing the hands. The hips and curve must already be set.
     * @param {number} [twist] Twist of the torso apart from any that follows the boat.
     * @param {number} [pitch] How far they usually lean forward.
     */
    function stand(twist = 0, pitch = settledPitch) {
      const upright = Math.max(smoothstep(0, 1, state.letGo), 0.4 * effort());
      pose.pitch = pitch * (1 - upright) + state.lean;
      pose.curve -= (person.rest?.curve ?? 0) * upright;
      pose.twist = twist + state.twist;
      pose.hips.y -= bounce * effort() * (0.5 - 0.5 * Math.cos(state.phase * 2));
      placeFoot(0);
      placeFoot(1);
      person.solveTorso();
    }

    /** Take a hand off the parapet to hang by their side, by an amount from 0 to 1, lifting it clear on the way. */
    function lowerFromParapet(hand, i, amount) {
      const side = SIDES[i];
      goal.grip
        .set(side * 0.055, -0.565, 0.03)
        .applyAxisAngle(UP, pose.twist)
        .add(shoulders[i]);
      goal.wrist.set(0, 1, 0);
      goal.bar.set(0, 0, -side);
      goal.elbow.set(side * 0.3, -0.2, -1).normalize();
      midway.lerpVectors(hand.grip, goal.grip, 0.5);
      midway.y = hand.grip.y + 0.32;
      moveHand(hand, shoulders[i], amount);
    }

    /** Set the goal to a hand's place in the wave, the palm towards the boat and the wrist trailing the forearm. */
    function aimWave(i, amount) {
      const side = SIDES[i];
      const { lift, heave, lean: middleLean, sway, tilt, flick } = state.wave;
      const out = state.wave.out - tuck;
      const beat = state.phase - i * 0.35;
      const vigour = smoothstep(0.45, 1, amount) * (0.8 + 0.2 * Math.sin(state.phase * 0.23 + 1));
      const raise = lift + state.liftBy + heave * vigour * Math.sin(beat);
      const outward = middleLean + sway * vigour * Math.sin(beat);
      const beyond = clamp(state.off - pose.twist, -0.6, 0.6);
      const facing = pose.twist + 0.25 * beyond;
      upperArm
        .set(
          side * Math.sin(raise) * Math.sin(out),
          -Math.cos(raise),
          Math.sin(raise) * Math.cos(out),
        )
        .applyAxisAngle(UP, facing);
      setUpward(foreArm, side, outward, tilt).applyAxisAngle(UP, facing);
      const trailing = outward + flick * vigour * Math.sin(beat - 0.9);
      setUpward(goal.wrist, side, trailing, tilt * 0.5).applyAxisAngle(UP, facing);
      palm.set(0, 0, 1).applyAxisAngle(UP, pose.twist + 0.6 * beyond);
      palm.addScaledVector(goal.wrist, -palm.dot(goal.wrist)).normalize();
      goal.bar.crossVectors(goal.wrist, palm);
      goal.grip
        .copy(shoulders[i])
        .addScaledVector(upperArm, BODY.upperArm)
        .addScaledVector(foreArm, BODY.foreArm)
        .addScaledVector(goal.wrist, BODY.grip);
      goal.wrist.negate();
      reach.copy(upperArm).multiplyScalar(BODY.upperArm).addScaledVector(foreArm, BODY.foreArm);
      goal.elbow
        .copy(upperArm)
        .addScaledVector(reach, -upperArm.dot(reach) / reach.lengthSq())
        .normalize();
      midway
        .set(side * 0.14, 0.12, 0.32)
        .applyAxisAngle(UP, facing)
        .add(shoulders[i]);
    }

    /** Leave a hand where it is on the parapet as the body starts to turn. */
    function keepOnParapet(hand) {
      const round = clamp(wrapAngle(state.turn), -ARM.keep, ARM.keep);
      hand.grip.sub(setInward(across, state.turn)).applyAxisAngle(UP, -round);
      hand.bar.applyAxisAngle(UP, -round);
      hand.wrist.applyAxisAngle(UP, -round);
      hand.elbow.applyAxisAngle(UP, -round);
    }

    /** Place both hands, once holds is up to date: where they would otherwise be, or waving. */
    function wave() {
      for (let i = 0; i < 2; i++) {
        const hand = pose.hands[i];
        const { grip, bar, wrist, elbow, isOnParapet } = holds[i];
        hand.grip.copy(grip);
        hand.bar.copy(bar);
        hand.wrist.copy(wrist);
        hand.elbow.copy(elbow);
        if (isOnParapet && state.turn !== 0) keepOnParapet(hand);
        if (isOnParapet && state.letGo > 0)
          lowerFromParapet(hand, i, smoothstep(0, 1, state.letGo));
        if (raised[i] === 0) continue;
        const amount = smoothstep(0, 1, raised[i]);
        aimWave(i, amount);
        moveHand(hand, shoulders[i], amount);
      }
    }

    return { update, stand, wave, effort, state };
  }

  return { createGreeter, PASSING: VISIT.under };
})();

/**
 * Create the people on the footbridge. They are a single mesh.
 *
 * Positions on the bridge are given as [x, y, z], with x metres from the middle of the deck towards the downstream
 * parapet, y the height above the datum and z metres along the bridge from the Ferry Road end. Each figure has its own space,
 * with its origin on the deck between its feet, facing +Z with +X to its left.
 *
 * @param {object} footbridge From createStructures: the bridge's frame, parapets and walking surface.
 * @returns {{group: THREE.Group, update: Function}} The people, and update({ time, dt, boat }), to be called every frame.
 */
WeirPool.createFootbridgePeople = ({ frame, parapetAt, footingAt, parapetTopAt }) => {
  const { clamp, lerp, smoothstep, seededRandom } = WeirPool.util;
  const { createRig, addFigure, blob, shell, soleDepth, BODY } = WeirPool.figures;
  const { drift, watch, settle, shiftWeight, hangHand, SHIRT } = WeirPool.figures;
  const { createGreeter, PASSING } = WeirPool.footbridgeGreeting;

  const UP = new THREE.Vector3(0, 1, 0);
  const ONE = new THREE.Vector3(1, 1, 1);
  const LEFT = 0;
  const RIGHT = 1;
  const SIDES = [1, -1];
  const DOWNSTREAM = Math.PI / 2;
  const UPSTREAM = -DOWNSTREAM;
  const HEAD_RISE = BODY.waist + BODY.neckRise + BODY.neck;
  const PARAPET_HEIGHT = 1.17;
  const HAND_THICKNESS = 0.016;
  /** Metres that the walker leaves between himself and other people when he stops. */
  const ELBOW_ROOM = 1.15;
  /** Metres within which people watch the boat while they greet it, and that it moves in a frame if it was put there. */
  const GREETING = { range: 110, jump: 20 };
  const COLORS = {
    lens: 0x15181b,
    phone: 0x17191c,
    cup: 0xe9e2d2,
    cupLid: 0x3a2f28,
    strap: 0x2a2d30,
  };

  /* Clothes as rows of [height above the hip joints, half width, half depth, centre z], from the neck down. */
  const JACKET = [
    [0.478, 0.082, 0.07, -0.012],
    [0.445, 0.162, 0.092, -0.01],
    [0.4, 0.196, 0.113, -0.006],
    [0.3, 0.192, 0.134, 0],
    [0.17, 0.182, 0.138, 0.008],
    [0.04, 0.188, 0.146, 0.004],
    [-0.11, 0.204, 0.166, 0.004],
    [-0.115, 0.15, 0.11, -0.01],
  ];
  const FITTED_TOP = [
    [0.475, 0.068, 0.058, -0.012],
    [0.445, 0.142, 0.08, -0.01],
    [0.4, 0.174, 0.098, -0.004],
    [0.3, 0.156, 0.128, 0.012],
    [0.2, 0.137, 0.106, 0.004],
    [0.12, 0.136, 0.1, 0],
    [0.02, 0.166, 0.128, -0.004],
    [-0.06, 0.192, 0.157, -0.002],
    [-0.065, 0.15, 0.11, -0.01],
  ];

  const [origin, mooring] = [frame.at(0, 0, 0), new THREE.Matrix4()];
  const group = new THREE.Group();
  group.position.set(...origin);
  group.rotation.y = frame.angle;
  group.updateMatrix();
  mooring.copy(group.matrix).invert();

  const rig = createRig();
  const random = seededRandom(1889);
  const walker = { z: Infinity, way: 0 };
  const standing = [];
  const lifeboat = { position: new THREE.Vector3(), hasJumped: false, isPassingUnder: false };
  const lastPosition = new THREE.Vector3(Infinity, 0, 0);
  const turned = new THREE.Quaternion();
  const scaled = new THREE.Vector3();
  const spot = new THREE.Vector3();

  /* ---------- Building people ---------- */

  /** Turn a figure's space on the bridge by an angle from the way the person usually faces, a step across from their usual place. */
  function face(person, turn, step = 0) {
    const { x, y, z, facing, scale } = person;
    turned.setFromAxisAngle(UP, facing + turn);
    person.base.compose(spot.set(x + step, y, z), turned, scaled.copy(ONE).multiplyScalar(scale));
    person.inverse.copy(person.base).invert();
  }

  /** Put a figure's space on the bridge, usually facing a way measured from +Z towards +X. */
  function stand(person, x, y, z, facing) {
    Object.assign(person, { x, y, z, facing });
    face(person, 0);
  }

  /** Create a place for a hand, laid out as in a figure's pose, with whether it is on the parapet. */
  const createHold = () => ({
    grip: new THREE.Vector3(),
    bar: new THREE.Vector3(1, 0, 0),
    wrist: new THREE.Vector3(0, 1, 0),
    elbow: new THREE.Vector3(),
    isOnParapet: false,
  });

  /**
   * Add a person.
   * @param {{x: number, z: number, facing: number, scale: number, look: object}} details Where they stand, the way they
   *   face, their size against a height of 1.72 m, and what they wear.
   * @returns {object} The person, with the figure's pose, its bones, and where its head is turned; and holds and stands, where
   *   the hands and feet are when they are not waving or turned to the boat.
   */
  function addPerson({ x = 0, z = 0, facing = 0, scale, look }) {
    const person = {
      scale,
      facing,
      base: new THREE.Matrix4(),
      inverse: new THREE.Matrix4(),
      gaze: null,
      interest: 0,
      distance: Infinity,
      headSize: look.headSize ?? 1,
    };
    stand(person, x, footingAt(z), z, facing);
    Object.assign(person, addFigure(rig, { base: person.base, look }));
    for (const hand of person.pose.hands) hand.wrist = new THREE.Vector3(0, 1, 0);
    person.holds = SIDES.map(createHold);
    person.stands = SIDES.map(() => ({
      ankle: new THREE.Vector3(),
      pitch: 0,
      yaw: 0,
      knee: new THREE.Vector3(),
    }));
    return person;
  }

  /** Dress a person in an extra part of one colour, moved by a bone and placed from their hips, or their head's middle. */
  function wear(person, geometry, bone, color) {
    if (bone === "head") {
      const { headSize } = person;
      geometry.scale(headSize, headSize, headSize).translate(0, HEAD_RISE, 0);
    }
    rig.addPart(geometry, person.bones[bone], color);
  }

  /** Add a turned-down collar, and the front of a shirt showing in the opening of a jacket. */
  function addCollar(person, color, shirtColor) {
    const rows = [
      [0.515, 0.066, 0.062, -0.008],
      [0.5, 0.078, 0.074, -0.008],
      [0.462, 0.1, 0.09, -0.008],
      [0.455, 0.08, 0.07, -0.008],
    ];
    wear(person, shell(rows), "chest", color);
    if (shirtColor !== undefined)
      wear(person, blob([0, 0.41, 0.076], [0.036, 0.085, 0.036], 6, 5), "chest", shirtColor);
  }

  /** Carry short hair down the back of the head to the nape. */
  function addBackHair(person, color) {
    wear(person, blob([0, -0.012, -0.04], [0.078, 0.082, 0.07], 9, 6), "head", color);
  }

  /** Add a flat cloth cap with a short peak. */
  function addFlatCap(person, color) {
    const dome = blob([0, 0, 0], [0.094, 0.045, 0.12], 10, 6).rotateX(0.16);
    wear(person, dome.translate(0, 0.076, 0.002), "head", color);
    wear(
      person,
      blob([0, 0, 0], [0.06, 0.008, 0.042], 8, 4).rotateX(0.3).translate(0, 0.052, 0.112),
      "head",
      color,
    );
  }

  /** Add spectacles. */
  function addGlasses(person) {
    for (const side of SIDES)
      wear(
        person,
        new THREE.TorusGeometry(0.018, 0.0028, 3, 8).translate(side * 0.028, 0.008, 0.095),
        "head",
        COLORS.lens,
      );
  }

  /** Height of the deck under a shoe, which stands on the higher of two bays where it crosses from one to the next. */
  const footingUnder = (z) => Math.max(footingAt(z - 0.12), footingAt(z + 0.12));

  /** Settle a person into a place of their own, for the walker to keep clear of. */
  function settleIn(person, rest) {
    settle(person, rest);
    standing.push(person);
  }

  /** Move a foot to a place in the figure's space, flat on the deck, with its toes turned out by an angle. */
  function plantFoot(person, i, x, z, splay = 0.16) {
    const foot = person.stands[i];
    spot.set(x, 0, z).applyMatrix4(person.base);
    spot.y = footingUnder(spot.z);
    foot.ankle.copy(spot.applyMatrix4(person.inverse));
    foot.ankle.y += BODY.ankle;
    foot.yaw = SIDES[i] * splay;
    foot.knee.set(SIDES[i] * 0.2, 0.1, 1);
  }

  /** Find the point in a figure's space above the top of the nearer parapet, a distance along the bridge from the person. */
  function parapetPoint(person, target, { ahead, inward = 0, above = HAND_THICKNESS }) {
    spot.setFromMatrixPosition(person.base);
    const z = spot.z + ahead;
    return target
      .set(Math.sign(spot.x) * (parapetAt - inward), parapetTopAt(z) + above, z)
      .applyMatrix4(person.inverse);
  }

  /** Turn a hand palm down, its fingers pointing a way in the figure's space and sloping down by an angle. */
  function layHand(hand, heading, slope = 0) {
    const flat = Math.cos(slope);
    hand.wrist.set(-Math.sin(heading) * flat, Math.sin(slope), -Math.cos(heading) * flat);
    hand.bar.set(Math.cos(heading), 0, -Math.sin(heading));
  }

  /** Turn a hand thumb up, as if round a cup, its fingers pointing a way in the figure's space. */
  function cupHand(hand, i, heading) {
    hand.wrist.set(-Math.sin(heading), 0, -Math.cos(heading));
    hand.bar.set(0, -SIDES[i], 0);
  }

  /* ---------- Behaviour ---------- */

  /** Let a person who has settled into place greet the boat in a manner of their own. */
  const greet = (person, manner) =>
    createGreeter(person, { manner, random, face, footingUnder, walker });

  /** Watch the boat, from further off while greeting it, or otherwise look a way given by a turn and tilt. */
  const watchBoat = (person, greeter, turn, tilt, range, dt) =>
    watch(person, lifeboat.position, {
      turn,
      tilt,
      range: greeter.state.isEngaged ? GREETING.range : range,
      dt,
    });

  /** An older man with his arms folded on the upstream parapet, who lifts one to wave but will not turn right round. */
  function createGrandfather() {
    const z = 20.42;
    const person = addPerson({
      x: -0.955,
      z,
      facing: UPSTREAM,
      scale: 1.04,
      look: {
        skin: 0xdca285,
        hair: 0xc9c6bf,
        top: 0x4d5a3e,
        sleeve: 2,
        looseSleeves: 0.007,
        bottoms: 0x9b8a6b,
        leg: 2,
        looseLegs: 0.014,
        socks: null,
        shoes: 0x4a3222,
        torso: JACKET,
        hem: -0.112,
        hasOpenHands: true,
      },
    });
    addCollar(person, 0x5b4a35, 0xd9d3c4);
    addBackHair(person, 0xc9c6bf);
    addFlatCap(person, 0x6f6a58);
    addGlasses(person);
    settleIn(person, { y: 0.925, z: -0.05, pitch: 0.2, curve: 0.12 });
    plantFoot(person, LEFT, 0.12, -0.12);
    plantFoot(person, RIGHT, -0.13, 0.03, 0.25);
    person.holds.forEach((hand, i) => {
      const side = SIDES[i];
      hand.isOnParapet = true;
      parapetPoint(person, hand.grip, {
        ahead: side * -0.075,
        inward: i ? 0.03 : -0.02,
        above: i ? 0.066 : 0.03,
      });
      layHand(hand, -side * 1.45, 0.05);
      hand.elbow.set(side, -0.15, 0.35);
    });
    const greeter = greet(person, {
      notice: [50, 72],
      waves: ["broad", "small", "small"],
      bout: [2.2, 4],
      gap: [1.4, 2.4],
      arm: RIGHT,
      turnLimit: 1.25,
      tuck: 0.4,
    });
    return (time, dt) => {
      greeter.update(dt, lifeboat);
      watchBoat(person, greeter, 0.25 * drift(time, 31, 1), -0.16, 90, dt);
      shiftWeight(person, time, 37, 0.4);
      greeter.stand();
      greeter.wave();
      person.solve();
    };
  }

  /** A girl beside him, holding on to the parapet, who waves hard at the lifeboat, often with both arms. */
  function createGranddaughter() {
    const z = 19.45;
    const person = addPerson({
      x: -1.0,
      z,
      facing: UPSTREAM,
      scale: 0.83,
      look: {
        skin: 0xe2ac8d,
        hair: 0x7a4a26,
        hasPonytail: true,
        headSize: 1.13,
        top: 0xe0a21f,
        sleeve: 2,
        looseSleeves: 0.008,
        bottoms: 0x3b4a78,
        leg: 2,
        looseLegs: 0.004,
        socks: null,
        shoes: 0xc4473f,
        torso: JACKET,
        hem: -0.112,
        hasOpenHands: true,
      },
    });
    wear(person, blob([0, 0.46, -0.1], [0.1, 0.06, 0.06], 8, 5), "chest", 0xc88c14);
    settleIn(person, { y: 0.937, z: -0.02, pitch: 0.06, curve: 0.02 });
    plantFoot(person, LEFT, 0.09, -0.05);
    plantFoot(person, RIGHT, -0.1, 0.02);
    person.holds.forEach((hand, i) => {
      const side = SIDES[i];
      hand.isOnParapet = true;
      parapetPoint(person, hand.grip, { ahead: side * 0.16, inward: 0.015 });
      layHand(hand, side * -0.15, 0.1);
    });
    const [left, right] = person.holds;
    left.elbow.set(0.6, -1, -0.2);
    right.elbow.set(-1, -0.5, -0.6);
    const greeter = greet(person, {
      notice: [68, 84],
      waves: ["eager", "eager", "high"],
      bout: [2.6, 5],
      gap: [0.6, 1.5],
      bothArms: 0.5,
      bounce: 0.02,
      tuck: 0.2,
      lean: 0.07,
    });
    return (time, dt) => {
      greeter.update(dt, lifeboat);
      watchBoat(person, greeter, 0.35 * drift(time, 17, 4), -0.12, 90, dt);
      shiftWeight(person, time, 19, 2);
      greeter.stand();
      greeter.wave();
      person.solve();
    };
  }

  /** A man on the downstream side, one hand on the parapet, talking to the woman beside him. */
  function createTalker() {
    const z = 16.95;
    const person = addPerson({
      x: 0.86,
      z,
      facing: 0.42,
      scale: 1.05,
      look: {
        skin: 0xa8714c,
        hair: 0x1c1613,
        top: 0x8fb0c9,
        sleeve: 1.15,
        looseSleeves: 0.007,
        bottoms: 0x28324a,
        leg: 2,
        looseLegs: 0.012,
        socks: null,
        shoes: 0x8a6a48,
        torso: SHIRT,
        hem: -0.072,
        hasOpenHands: true,
      },
    });
    wear(person, blob([0, -0.077, 0.03], [0.062, 0.05, 0.067], 9, 6), "head", 0x1c1613);
    addBackHair(person, 0x1c1613);
    addCollar(person, 0x9dbbd1);
    settleIn(person, { y: 0.937, pitch: 0.02, sway: 0.03 });
    plantFoot(person, LEFT, 0.12, 0.05, 0.3);
    plantFoot(person, RIGHT, -0.11, -0.04, 0.2);
    const [left, right] = person.holds;
    left.isOnParapet = true;
    parapetPoint(person, left.grip, { ahead: 0.27 });
    layHand(left, 0.55, 0.12);
    left.elbow.set(0.5, -1, -0.5);
    const pocket = new THREE.Vector3(-0.155, 0.85, 0.035);
    const gesture = new THREE.Vector3(-0.17, 1.16, 0.33);
    const greeter = greet(person, {
      notice: [46, 74],
      waves: ["overhead", "broad", "broad"],
      bout: [2, 4.2],
      gap: [1, 2.2],
      arm: RIGHT,
    });
    return (time, dt) => {
      greeter.update(dt, lifeboat);
      watchBoat(person, greeter, 0.05 + 0.1 * drift(time, 13, 1), -0.05, 45, dt);
      shiftWeight(person, time, 29, 3);
      const speaking = smoothstep(0.25, 0.8, Math.sin(time * 0.42)) * (1 - person.interest);
      person.pose.tilt += speaking * 0.05 * Math.sin(time * 3.1);
      right.grip.lerpVectors(pocket, gesture, speaking);
      right.grip.y += speaking * 0.035 * Math.sin(time * 4.3);
      right.grip.x -= speaking * 0.03 * Math.sin(time * 2.9);
      hangHand(right, RIGHT);
      right.wrist.set(-0.25 * speaking, 1 - speaking, -speaking).normalize();
      right.bar.set(0, speaking, 1 - speaking).normalize();
      right.bar.addScaledVector(right.wrist, -right.bar.dot(right.wrist)).normalize();
      right.elbow.set(-1, -0.4, -0.7);
      greeter.stand();
      greeter.wave();
      person.solve();
    };
  }

  /** The woman he is talking to, in a long skirt, with a forearm on the parapet and a cup in her other hand. */
  function createListener() {
    const z = 17.97;
    const person = addPerson({
      x: 0.9,
      z,
      facing: Math.PI - 0.55,
      scale: 0.965,
      look: {
        skin: 0x6b4430,
        hair: 0x17110f,
        top: 0xb5452f,
        sleeve: 2,
        looseSleeves: 0.004,
        bottoms: 0x2f4d49,
        leg: 1,
        socks: null,
        shoes: 0x3b2a24,
        torso: [
          ...FITTED_TOP.slice(0, 6),
          [0.02, 0.152, 0.112, -0.004],
          [-0.06, 0.16, 0.12, -0.01],
        ],
        hem: 0.1,
        hasOpenHands: true,
      },
    });
    const skirt = [
      [0.13, 0.13, 0.095, 0],
      [0.12, 0.146, 0.112, 0],
      [0.02, 0.172, 0.132, -0.006],
      [-0.1, 0.188, 0.15, -0.012],
      [-0.35, 0.212, 0.178, -0.006],
      [-0.58, 0.24, 0.205, 0],
      [-0.585, 0.2, 0.17, 0],
    ];
    wear(person, shell(skirt, 14), "pelvis", 0x2f4d49);
    wear(person, blob([0, 0.045, -0.04], [0.108, 0.1, 0.105], 10, 7), "head", 0x17110f);
    wear(person, blob([0, 0.13, -0.075], [0.06, 0.052, 0.058], 8, 5), "head", 0x17110f);
    settleIn(person, { x: -0.03, y: 0.937, pitch: 0.03, sway: -0.07 });
    plantFoot(person, LEFT, 0.07, 0.02);
    plantFoot(person, RIGHT, -0.09, 0.05);
    const [left, right] = person.holds;
    right.isOnParapet = true;
    parapetPoint(person, right.grip, { ahead: -0.3, inward: 0.02 });
    layHand(right, -0.45, 0.12);
    right.elbow.set(0.1, -1, -0.5);
    const cup = rig.addBone();
    const cupPlace = new THREE.Vector3();
    const [cupX, cupY, cupZ] = [new THREE.Vector3(1, 0, 0), UP, new THREE.Vector3(0, 0, 1)];
    rig.addPart(new THREE.CylinderGeometry(0.04, 0.03, 0.1, 8), cup, COLORS.cup);
    rig.addPart(
      new THREE.CylinderGeometry(0.036, 0.042, 0.014, 8).translate(0, 0.056, 0),
      cup,
      COLORS.cupLid,
    );
    const greeter = greet(person, {
      notice: [44, 68],
      waves: ["broad", "small"],
      bout: [1.8, 3.4],
      gap: [1.2, 2.4],
      arm: RIGHT,
      tuck: 0.4,
    });
    return (time, dt) => {
      greeter.update(dt, lifeboat);
      watchBoat(person, greeter, 0.02 + 0.08 * drift(time, 11, 5), 0.06, 45, dt);
      shiftWeight(person, time, 41, 5);
      person.pose.tilt += 0.03 * Math.sin(time * 2.3) * smoothstep(0.4, 0.9, Math.sin(time * 0.31));
      cupPlace.set(0.1, 1.14 + 0.012 * Math.sin(time * 0.9), 0.3);
      left.grip.copy(cupPlace);
      left.grip.x += 0.052;
      left.grip.z -= 0.012;
      cupHand(left, LEFT, -0.35);
      left.elbow.set(0.7, -1, -0.3);
      greeter.stand();
      greeter.wave();
      person.solve();
      rig.placeBone(cup, person.base, cupPlace, cupX, cupY, cupZ);
    };
  }

  /** A young woman on the upstream side who raises her phone to photograph the lifeboat, and lowers it to wave with one hand. */
  function createPhotographer() {
    const z = 23.35;
    const person = addPerson({
      x: -0.9,
      z,
      facing: UPSTREAM + 0.12,
      scale: 0.985,
      look: {
        skin: 0xe6b497,
        hair: 0xa9632f,
        top: 0x5f86ab,
        sleeve: 1.8,
        looseSleeves: 0.007,
        bottoms: 0x202227,
        leg: 2,
        looseLegs: 0.003,
        socks: null,
        shoes: 0xe8e5dc,
        torso: FITTED_TOP.map(([y, rx, rz, centre]) => [y, rx * 1.06, rz * 1.07, centre]),
        hem: -0.062,
        hasOpenHands: true,
      },
    });
    addCollar(person, 0x54799c, 0xf0ede6);
    wear(
      person,
      shell(
        [
          [0.05, 0.05, 0.03, -0.075],
          [0.03, 0.09, 0.062, -0.052],
          [-0.05, 0.095, 0.066, -0.048],
          [-0.13, 0.09, 0.058, -0.056],
          [-0.19, 0.066, 0.036, -0.068],
        ],
        10,
      ),
      "head",
      0xa9632f,
    );
    const bagStrap = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        [
          [-0.1, 0.48, -0.02],
          [-0.06, 0.4, 0.115],
          [0.05, 0.22, 0.128],
          [0.16, 0.06, 0.07],
          [0.19, -0.02, 0],
        ].map((point) => new THREE.Vector3(...point)),
      ),
      8,
      0.009,
      4,
    );
    rig.addPart(bagStrap, person.bones.pelvis, 0x6d4a2e, {
      bone: person.bones.chest,
      weightAt: (_, y) => smoothstep(0, 0.22, y),
    });
    wear(person, blob([0.205, -0.08, 0], [0.04, 0.08, 0.1], 8, 6), "pelvis", 0x7d5636);
    settleIn(person, { y: 0.937 });
    plantFoot(person, LEFT, 0.11, 0.05);
    plantFoot(person, RIGHT, -0.11, -0.06, 0.25);

    const phone = rig.addBone();
    rig.addPart(new THREE.BoxGeometry(0.152, 0.074, 0.009), phone, COLORS.phone);
    rig.addPart(
      new THREE.BoxGeometry(0.026, 0.026, 0.004).translate(0.055, 0.018, 0.006),
      phone,
      0x4a4f55,
    );
    const greeter = greet(person, {
      notice: [58, 80],
      waves: ["overhead", "small", "broad"],
      bout: [1.8, 3],
      gap: [1.8, 2.8],
      lean: 0.08,
    });
    const place = new THREE.Vector3();
    const [across, upward, outward] = [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ];

    /** Hold the phone up to the eyes, or down at the chest, aimed the way she looks, with a hand at each end. */
    function holdPhone(raised) {
      const { pose, headCentre, holds } = person;
      const turn = pose.turn * lerp(0.4, 1, raised);
      const pitch = lerp(-0.75, pose.tilt, raised);
      across.set(Math.cos(turn), 0, -Math.sin(turn));
      outward.set(
        Math.sin(turn) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(turn) * Math.cos(pitch),
      );
      upward.crossVectors(outward, across);
      place.copy(headCentre).addScaledVector(outward, lerp(0.3, 0.37, raised));
      place.y -= lerp(0.17, 0.02, raised);
      for (let i = 0; i < 2; i++) {
        const side = SIDES[i];
        const { grip, wrist, bar, elbow } = holds[i];
        grip
          .copy(place)
          .addScaledVector(across, side * 0.09)
          .addScaledVector(upward, -0.035);
        wrist
          .copy(across)
          .multiplyScalar(side * 0.35)
          .addScaledVector(upward, -1)
          .normalize();
        bar.copy(outward).multiplyScalar(side);
        elbow.set(side * 0.45, -1, 0);
      }
      greeter.wave();
      person.solve();
      rig.placeBone(phone, person.base, place, across, upward, outward);
    }

    return (time, dt) => {
      greeter.update(dt, lifeboat);
      watchBoat(person, greeter, 0.45 * drift(time, 23, 2), -0.1, 75, dt);
      shiftWeight(person, time, 33, 1);
      greeter.stand(person.gaze.turn * 0.62 - greeter.state.twist);
      holdPhone(smoothstep(0.15, 0.9, person.interest) * (1 - greeter.effort()));
    };
  }

  /* ---------- Walking ---------- */

  /**
   * The walk is counted in cycles of two steps. Each lap goes to the far end of the bridge and back, with a pause at the
   * parapet at both ends. A foot rests on the deck for STANCE of a cycle either side of the moment it is under the body.
   */
  const WALK = {
    ends: [5.2, 60.6],
    cyclesPerSecond: 0.88,
    pauseSeconds: 17,
    startSeconds: 21,
    lane: 0.02,
    restAt: 0.95,
  };
  const STRIDE = 1.3;
  const STANCE = 0.3;
  const RAMP = 1.5;
  const WALK_LENGTH = WALK.ends[1] - WALK.ends[0];
  const LEG_CYCLES = Math.round(WALK_LENGTH / STRIDE + RAMP + 0.5);
  const MOVING_CYCLES = LEG_CYCLES - 0.5;
  const EASE_SECONDS = 0.7;
  const LEG_SECONDS = LEG_CYCLES / WALK.cyclesPerSecond + EASE_SECONDS;

  /** Distance covered by time t when speeding up from rest to 1 and slowing to rest again over a total time. */
  function easedTravel(t, total, ramp) {
    if (t < ramp) return (t * t) / (2 * ramp);
    if (t > total - ramp) return total - ramp - (total - t) ** 2 / (2 * ramp);
    return t - ramp / 2;
  }

  /** Count the cycles walked by a time, standing still during each pause with both feet on the deck. */
  function cyclesAt(time) {
    const spell = LEG_SECONDS + WALK.pauseSeconds;
    const elapsed = time + WALK.startSeconds;
    const legs = Math.floor(elapsed / spell);
    const walking = Math.min(elapsed - legs * spell, LEG_SECONDS);
    return (
      legs * LEG_CYCLES +
      0.25 +
      easedTravel(walking, LEG_SECONDS, EASE_SECONDS) * WALK.cyclesPerSecond
    );
  }

  /** Tell whether a walker is in the pause at an end of the bridge at a time. */
  const isAtEnd = (time) =>
    (time + WALK.startSeconds) % (LEG_SECONDS + WALK.pauseSeconds) > LEG_SECONDS;

  /**
   * A halt part way across, counted in cycles from where it begins. The strides shorten to nothing, there is a step on the spot to
   * bring the feet together, and they lengthen again. It covers the ground of all but lost of its cycles.
   */
  const HALT = { rest: RAMP + 0.25, resume: RAMP + 0.5, end: 2 * RAMP + 0.5, lost: 2 };

  /** Distance covered, in full strides, by a number of cycles since a halt began. */
  function haltTravel(since) {
    const slowing = clamp(since, 0, RAMP);
    const quickening = clamp(since - HALT.resume, 0, RAMP);
    const beyond = Math.max(since - HALT.end, 0);
    return (
      Math.min(since, 0) +
      slowing -
      slowing ** 2 / (2 * RAMP) +
      quickening ** 2 / (2 * RAMP) +
      beyond
    );
  }

  /** How much of a stride is left at a number of cycles since a halt began. */
  const haltStriding = (since) =>
    1 - smoothstep(0, RAMP, since) + smoothstep(HALT.resume, HALT.end, since);

  /** Find where a walking body is after a number of cycles: x, z, the way it faces, and how much it is striding out. */
  function walkerAt(cycles, target) {
    const legs = Math.floor((cycles - 0.25) / LEG_CYCLES);
    const moved = clamp(cycles - 0.25 - legs * LEG_CYCLES - 0.25, 0, MOVING_CYCLES);
    const isReturning = Math.abs(legs % 2) === 1;
    const from = isReturning ? 1 : 0;
    const side = isReturning ? 1 : -1;
    const share = easedTravel(moved, MOVING_CYCLES, RAMP) / (MOVING_CYCLES - RAMP);
    const leaving = smoothstep(0, 2.2, moved);
    const arriving = smoothstep(MOVING_CYCLES - 2.2, MOVING_CYCLES, moved);
    target.x = side * WALK.restAt * (1 - leaving) - side * WALK.restAt * arriving;
    target.x += WALK.lane * leaving * (1 - arriving);
    target.z = lerp(WALK.ends[from], WALK.ends[1 - from], share);
    target.facing = UPSTREAM + Math.PI * legs + (leaving + arriving) * DOWNSTREAM;
    target.striding =
      smoothstep(0, 1.5, moved) * (1 - smoothstep(MOVING_CYCLES - 1.5, MOVING_CYCLES, moved));
    return target;
  }

  /**
   * Find an ankle while its foot is on the deck. The shoe turns about its heel as it lands and its toes as it leaves.
   * @param {{x: number, z: number, facing: number}} print Where the body is when it is over the foot.
   * @param {number} i Which foot.
   * @param {number} phase Cycles since then, from -STANCE to STANCE.
   * @param {number} striding How much of a full stride is being taken.
   * @param {number} scale The person's size.
   * @param {{position: THREE.Vector3, facing: number, pitch: number, footing: number}} target Where to put the answer.
   */
  function footOnDeck(print, i, phase, striding, scale, target) {
    const heel = 0.3 * (1 - smoothstep(-STANCE, -0.17, phase));
    const toe = 0.52 * smoothstep(0.05, STANCE, phase);
    const pitch = (heel - toe) * striding;
    const pivot = pitch > 0 ? -0.03 : 0.135;
    const [sine, cosine] = [Math.sin(pitch), Math.cos(pitch)];
    const ahead = (pivot - pivot * cosine - BODY.ankle * sine) * scale;
    const rise = (soleDepth(pitch) + 0.002) * scale;
    const facing = print.facing + SIDES[i] * 0.09;
    const aside = SIDES[i] * 0.085 * scale;
    const x = print.x + Math.cos(print.facing) * aside;
    const z = print.z - Math.sin(print.facing) * aside;
    target.footing = footingUnder(z);
    target.position.set(
      x + Math.sin(facing) * ahead,
      target.footing + rise,
      z + Math.cos(facing) * ahead,
    );
    target.facing = facing;
    target.pitch = pitch;
  }

  /**
   * Keep count of a walk that can be held up: by staying longer at an end of the bridge, or by halting part way across. Cycles count
   * steps taken, and the course is the count that would have reached the same place without any halts.
   * @param {object} greeter The walker's greeter, who wants to stand still while engaged.
   * @param {Function} hasSpaceAt Tells whether there is room to stand at a point of the course.
   * @returns {{advance: Function, courseAt: Function, stridingAt: Function, isStanding: Function}} advance moves on to a time and
   *   returns the cycles; the others are as of then.
   */
  function createJourney(greeter, hasSpaceAt) {
    /** Halts need a clear run: this many cycles after leaving one end and before reaching the other. */
    const CLEAR = { after: 1.6, before: 5.5 };
    const QUICKEN = WALK.cyclesPerSecond / EASE_SECONDS;
    /** The last halt: the cycle count it begins at, how many cycles into it he is, his pace, and the clock when it began. */
    const halt = { from: -Infinity, since: Infinity, pace: 0, clock: 0 };
    let [heldUp, spent, lastTime] = [0, 0, null];
    let isAtRest = false;

    /** Convert a cycle count, which may be a step or two before or after now, to the course. */
    const courseAt = (cycles) =>
      halt.from === -Infinity ? cycles : halt.from - spent + haltTravel(cycles - halt.from);

    /** Share of a full stride being taken at a cycle count, apart from the shortening at the ends of the bridge. */
    const stridingAt = (cycles) => (halt.from === -Infinity ? 1 : haltStriding(cycles - halt.from));

    /** Plan a halt, late enough not to move a foot that is already landing, if there is room before the end. */
    function planHalt(cycles, course) {
      const since = course - 0.25 - Math.floor((course - 0.25) / LEG_CYCLES) * LEG_CYCLES;
      const hasRoom = since > CLEAR.after && since < MOVING_CYCLES - CLEAR.before;
      if (!hasRoom || cycles - halt.from < HALT.end + 1) return;
      const from = Math.ceil((cycles + 0.7) * 2) / 2;
      if (!hasSpaceAt(course + from - cycles + haltTravel(HALT.rest))) return;
      if (halt.from !== -Infinity) spent += HALT.lost;
      Object.assign(halt, {
        from,
        since: -1,
        pace: WALK.cyclesPerSecond,
      });
    }

    /** Move through a halt that has begun: slow to a stand, wait for the greeting to end, and walk on. */
    function moveThroughHalt(dt) {
      const isLeaving = halt.since >= HALT.rest;
      const togo = HALT.rest - halt.since;
      isAtRest = togo === 0 && (greeter.state.isEngaged || greeter.state.turn !== 0);
      if (isAtRest) halt.pace = 0;
      else if (isLeaving) halt.pace = Math.min(WALK.cyclesPerSecond, halt.pace + QUICKEN * dt);
      else halt.pace = Math.min(WALK.cyclesPerSecond, Math.sqrt(2 * QUICKEN * togo) + 0.02);
      const since = halt.since + halt.pace * dt;
      halt.since = isLeaving ? since : Math.min(since, HALT.rest);
    }

    /** Move on to a time, and return the cycles walked by then. */
    function advance(time, dt) {
      const step = lastTime === null ? 0 : time - lastTime;
      lastTime = time;
      const isStaying = isAtEnd(time - heldUp) && isAtEnd(time - step - heldUp);
      if (isStaying && (greeter.state.isEngaged || greeter.state.turn !== 0)) heldUp += step;
      isAtRest = isStaying;
      if (halt.since >= 0 && halt.since < HALT.end) {
        moveThroughHalt(dt);
        const covered = haltTravel(Math.max(halt.since, 0)) / WALK.cyclesPerSecond;
        heldUp = time - halt.clock - covered;
        return halt.from + halt.since;
      }
      const lost = halt.since >= HALT.end ? HALT.lost : 0;
      const cycles = cyclesAt(time - heldUp) + spent + (halt.from === -Infinity ? 0 : lost);
      if (halt.since < 0 && cycles >= halt.from) {
        halt.since = cycles - halt.from;
        halt.clock = time - heldUp - halt.since / WALK.cyclesPerSecond;
      } else if (halt.since >= HALT.end && greeter.state.isEngaged)
        planHalt(cycles, courseAt(cycles));
      return cycles;
    }

    return { advance, courseAt, stridingAt, isStanding: () => isAtRest };
  }

  /** A man with a rucksack who strolls across the bridge and back, stopping to look at the river at each end and to wave. */
  function createWalker() {
    const person = addPerson({
      scale: 1.01,
      look: {
        skin: 0xc98d68,
        hair: 0x5a3b22,
        top: 0x6d3f52,
        sleeve: 0.72,
        looseSleeves: 0.012,
        bottoms: 0x6b6a55,
        leg: 0.88,
        looseLegs: 0.018,
        socks: 0x4b4f55,
        shoes: 0x3c5f73,
        torso: SHIRT,
        hem: -0.072,
        hasOpenHands: true,
      },
    });
    addRucksack(person);
    addBackHair(person, 0x5a3b22);
    const greeter = greet(person, {
      notice: [74, 88],
      waves: ["overhead", "broad", "overhead"],
      bout: [2.4, 4.4],
      gap: [0.9, 2],
      isWalking: true,
    });
    const body = { x: 0, z: 0, facing: 0, striding: 0 };
    const print = { x: 0, z: 0, facing: 0, striding: 0 };
    const journey = createJourney(greeter, (course) => {
      const { z } = walkerAt(course, print);
      return standing.every((other) => Math.abs(other.z - z) > ELBOW_ROOM);
    });
    const step = { position: new THREE.Vector3(), facing: 0, pitch: 0, footing: 0 };
    const lifted = { position: new THREE.Vector3(), facing: 0, pitch: 0, footing: 0 };
    const onParapet = new THREE.Vector3();
    const { pose, holds, stands } = person;

    /** Find where the body is when it is over a footprint. */
    const printAt = (cycles) => walkerAt(journey.courseAt(cycles), print);

    /** Move one foot: planted while it carries the body, and otherwise swinging to where it will land next. */
    function placeFoot(i, cycles) {
      const count = cycles - i * 0.5;
      const landed = Math.round(count);
      const phase = count - landed;
      const { striding } = body;
      if (Math.abs(phase) <= STANCE)
        footOnDeck(printAt(landed + i * 0.5), i, phase, striding, person.scale, step);
      else {
        const left = phase > 0 ? landed : landed - 1;
        const swing = (count - left - STANCE) / (1 - 2 * STANCE);
        footOnDeck(printAt(left + i * 0.5), i, STANCE, striding, person.scale, step);
        footOnDeck(printAt(left + 1 + i * 0.5), i, -STANCE, striding, person.scale, lifted);
        const eased = lerp(swing, smoothstep(0, 1, swing), 0.7);
        step.position.lerp(lifted.position, eased);
        step.position.y += Math.sin(swing * Math.PI) * lerp(0.035, 0.045, striding);
        step.facing = lerp(step.facing, lifted.facing, eased);
        step.pitch = lerp(step.pitch, lifted.pitch, eased);
        const footing = lerp(step.footing, lifted.footing, eased);
        const lowest = footing + soleDepth(step.pitch) * person.scale;
        step.position.y = Math.max(step.position.y, lowest);
      }
      const foot = stands[i];
      foot.ankle.copy(step.position).applyMatrix4(person.inverse);
      foot.pitch = step.pitch;
      foot.yaw = step.facing - body.facing;
      foot.knee.set(SIDES[i] * 0.12, 0.1, 1);
    }

    /** Swing each arm against its leg, or lay the hands on the parapet, by a share from 0 to 1. */
    function placeHand(i, cycles, resting) {
      const side = SIDES[i];
      const hand = holds[i];
      const swing = Math.sin(cycles * Math.PI * 2) * side * (0.06 + 0.36 * body.striding);
      const reach = 0.565 - 0.02 * Math.abs(swing);
      const shoulder = person.shoulders[i];
      hangHand(hand, i);
      hand.grip.set(
        shoulder.x + side * 0.055,
        shoulder.y - Math.cos(swing) * reach,
        shoulder.z + Math.sin(swing) * reach + 0.03,
      );
      hand.elbow.set(side * 0.3, -0.2, -1);
      if (resting === 0) return;
      parapetPoint(person, onParapet, { ahead: -Math.sign(body.x) * side * 0.21 });
      const raised = smoothstep(0, 0.65, resting);
      const reached = smoothstep(0.5, 1, resting);
      hand.grip.set(
        lerp(hand.grip.x, onParapet.x, raised),
        lerp(hand.grip.y, onParapet.y + 0.07 * (1 - reached), raised),
        lerp(lerp(hand.grip.z, 0.16, raised), onParapet.z, reached),
      );
      const slope = ((1 - resting) * Math.PI) / 2 + 0.1 * resting;
      const roll = resting * DOWNSTREAM;
      hand.wrist.set(0, Math.sin(slope), -Math.cos(slope));
      hand.bar
        .set(Math.sin(roll), 0, -side * Math.cos(roll))
        .addScaledVector(hand.wrist, -hand.bar.dot(hand.wrist))
        .normalize();
    }

    return (time, dt) => {
      const cycles = journey.advance(time, dt);
      const course = journey.courseAt(cycles);
      walkerAt(course, body);
      body.striding *= journey.stridingAt(cycles);
      stand(person, body.x, parapetTopAt(body.z) - PARAPET_HEIGHT, body.z, body.facing);
      walker.z = body.z;
      walker.way = journey.isStanding() ? 0 : Math.sign(Math.cos(body.facing));
      for (let i = 0; i < 2; i++) placeFoot(i, cycles);
      greeter.update(dt, lifeboat, journey.isStanding());
      const { striding } = body;
      const beat = cycles * Math.PI * 2;
      const legs = Math.floor((course - 0.25) / LEG_CYCLES);
      const sinceRest = course - 0.25 - legs * LEG_CYCLES;
      const fromRest = Math.min(sinceRest, LEG_CYCLES - sinceRest);
      const resting =
        (1 - smoothstep(0, 0.8, fromRest)) * (1 - smoothstep(0, 1, greeter.state.letGo));
      pose.hips.set(
        0.014 * Math.cos(beat) * striding + 0.02 * drift(time, 15, 2) * resting,
        lerp(0.93, 0.888 + 0.02 * Math.cos(beat * 2), striding),
        0,
      );
      const pitch = lerp(0.03, 0.07, striding) + 0.05 * resting;
      pose.curve = 0.006 * Math.sin(time * 1.6);
      watchBoat(person, greeter, 0.18 * drift(time, 21, 3), -0.06, 55, dt);
      greeter.stand(-0.11 * Math.sin(beat) * striding, pitch);
      for (let i = 0; i < 2; i++) placeHand(i, cycles, resting);
      greeter.wave();
      person.solve();
    };
  }

  /** Add a rucksack and its straps. */
  function addRucksack(person) {
    const pack = [
      [0.47, 0.08, 0.035, -0.165],
      [0.44, 0.125, 0.07, -0.185],
      [0.3, 0.145, 0.088, -0.195],
      [0.1, 0.15, 0.096, -0.2],
      [0.04, 0.115, 0.06, -0.185],
    ];
    wear(person, shell(pack), "chest", 0x2f6f73);
    wear(person, blob([0, 0.16, -0.285], [0.1, 0.075, 0.03], 8, 5), "chest", 0x265a5e);
    for (const side of SIDES) {
      const route = [
        [0.09, 0.44, -0.14],
        [0.105, 0.468, -0.02],
        [0.115, 0.4, 0.105],
        [0.12, 0.27, 0.125],
        [0.165, 0.14, 0.03],
        [0.13, 0.08, -0.14],
      ].map(([x, y, z]) => new THREE.Vector3(side * x, y, z));
      const strap = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(route), 10, 0.016, 4);
      wear(person, strap, "chest", COLORS.strap);
    }
  }

  const animations = [
    createGrandfather(),
    createGranddaughter(),
    createTalker(),
    createListener(),
    createPhotographer(),
    createWalker(),
  ];
  const mesh = rig.finish(frame.length);
  group.add(mesh);

  /** Find the boat on the bridge's map, and tell whether it has been put there or is about to pass under. */
  function trackBoat({ x, y, z }, dt) {
    const { position } = lifeboat;
    position.set(x, y + 0.8, z).applyMatrix4(mooring);
    const moved = position.distanceTo(lastPosition);
    const closing = Math.abs(lastPosition.x) - Math.abs(position.x);
    const { within, seconds } = PASSING;
    lifeboat.hasJumped = moved > GREETING.jump;
    const soon = lifeboat.hasJumped || dt === 0 ? 0 : (closing / dt) * seconds;
    lifeboat.isPassingUnder = Math.abs(position.x) < within + Math.max(soon, 0);
    lastPosition.copy(position);
  }

  /**
   * Move everyone.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  function update({ time, dt, boat }) {
    trackBoat(boat, dt);
    for (const animate of animations) animate(time, dt);
    rig.commit();
  }

  return { group, update };
};
