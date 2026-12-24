/*
 * Launching the lifeboat: the tractor pushes her down the slipway on the trailer until she floats, waits for her to back
 * off, then returns to where it is parked.
 *
 * Rig axes, shared with slipway.js: origin on the concrete under the tractor's rear axle, +Z down the slip (tractor
 * forward), +Y out of the slope. "Along" is metres down the slip on the map, and "travel" metres that the rig has moved down
 * the slope from where it is parked.
 */

/** Sizes of the tractor and trailer that both their models and the launch depend on, and where things are on the slope. */
WeirPool.launchRig = (() => {
  const { lerp } = WeirPool.util;
  const { SLIPWAY, slipwayPosition } = WeirPool.world;

  const { length: SLIP_LENGTH } = slipwayPosition(...SLIPWAY.top);
  const FALL = Math.atan2(SLIPWAY.topHeight - SLIPWAY.bottomHeight, SLIP_LENGTH);
  const REAR_AXLE_ALONG = 17;
  /** How far ahead of the rear axle the trailer couples to the tractor's push bar. */
  const PUSH_COUPLING = 3.05;
  /** Trailer parts are built trailing behind z = 0, coupling end first, then turned to lead the tractor. */
  const TRAILER = {
    hitch: -0.94,
    shoulder: -2.0,
    tail: -6.25,
    rail: 0.52,
    half: 0.6,
    axle: -4.35,
    hoop: 1.08,
    hoopRadius: 0.024,
    hoopTop: 1.3,
  };
  /** Where each pair of hoops starts and ends along the trailer as built. */
  const HOOPS = [
    [-2.45, -3.2],
    [-4.9, -5.6],
  ];
  /** The lifeboat's origin on the rig, with her keel on the trailer's rollers and her bow against its padded stop. */
  const CRADLE = { y: 0.832, z: 6.4 };

  /** Convert a distance along the trailer as built to one along the rig. */
  const leadingZ = (z) => PUSH_COUPLING + TRAILER.hitch - z;

  /** Convert metres down the slip and metres off its centre line into world [x, y, z] at a height. */
  function slipPoint(along, across, y) {
    const { top, bottom } = SLIPWAY;
    const dirX = (bottom[0] - top[0]) / SLIP_LENGTH;
    const dirZ = (bottom[1] - top[1]) / SLIP_LENGTH;
    return [top[0] + dirX * along + dirZ * across, y, top[1] + dirZ * along - dirX * across];
  }

  /** Height of the ramp's surface at a distance down the slip. */
  const rampHeight = (along) => lerp(SLIPWAY.topHeight, SLIPWAY.bottomHeight, along / SLIP_LENGTH);

  /** Find how far down the slip a point on the rig's centre line is, and its height, once the rig has travelled so far. */
  function locate({ y, z }, travel) {
    const down = travel + z;
    return {
      along: REAR_AXLE_ALONG + down * Math.cos(FALL) + y * Math.sin(FALL),
      height: rampHeight(REAR_AXLE_ALONG) - down * Math.sin(FALL) + y * Math.cos(FALL),
    };
  }

  return {
    SLIP_LENGTH,
    FALL,
    REAR_AXLE_ALONG,
    PUSH_COUPLING,
    TRAILER,
    HOOPS,
    CRADLE,
    leadingZ,
    slipPoint,
    rampHeight,
    locate,
  };
})();

/**
 * Create the launch, with nothing under way. The dynamics advance it and let it carry and guide the lifeboat.
 * @returns {object} start and cancel; advance, to call every physics step; carry and guide, which place the lifeboat on the
 *   trailer and keep her between its hoops; slipGive and noteSlipOverlap, for the banks as she leaves; and what the rest of the
 *   scene needs to know: isRunning, isCarrying, isGuiding, holdsBoat, travel, speed, trailer and status.
 */
WeirPool.createLaunch = () => {
  const { clamp, smoothstep, wrapAngle } = WeirPool.util;
  const { FALL, TRAILER, HOOPS, CRADLE, leadingZ, slipPoint, locate } = WeirPool.launchRig;

  /** Time for the crew to get ready before moving off, and to lower the engine once afloat, in seconds. */
  const READY_SECONDS = 1.5;
  const LOWERING_SECONDS = 1.8;
  /** The tractor's walking pace in m/s, how gently it starts and stops in m/s², and how near counts as arrived, in metres. */
  const PACE = { cruise: 1.1, easing: 0.35, stopping: 0.28, arrived: 0.001 };
  /** How far the engine is tilted up on the trailer, which lifts its skeg clear of the trailer's tail. */
  const ENGINE_TILT = (35 * Math.PI) / 180;
  /** Where the keel rests on the first and last rollers, in metres ahead of the lifeboat's middle. */
  const SUPPORTS = { front: 0.1, back: -1.54 };
  /** Water left under the front support when the tractor stops, and the height over which the water takes the weight, in metres. */
  const FLOATING = { clearance: 0.1, blend: 0.05 };
  /**
   * Floating level brings the bow down behind the trailer's padded stop, so the lifeboat slides this far astern as her stern
   * lifts, in metres; it starts and ends with the back support this deep.
   */
  const SLIDE = { metres: 0.21, from: -0.03, until: 0.14 };
  /** Metres of water between the lifeboat and the trailer for the tractor to move off, or to go on moving. */
  const WAITING_GAP = 1.5;
  /**
   * The hull between the hoops: half its beam, where it starts to narrow and where the bow ends, in metres ahead of the
   * middle, and the square of its radius of gyration in m², which shares a push between moving and turning it.
   */
  const HULL = { halfBeam: 1.04, parallelTo: 1.3, bow: 2.5, gyration: 2.35 };
  const TRAILER_SIZE = {
    halfLength: (leadingZ(TRAILER.tail) - leadingZ(TRAILER.hitch)) / 2,
    halfWidth: TRAILER.hoop,
  };
  const TRAILER_MIDDLE = { y: 0, z: leadingZ((TRAILER.tail + TRAILER.hitch) / 2) };
  /** Where the hoops end towards the river, in metres ahead of the middle of a lifeboat that is afloat against the stop. */
  const HOOPS_END = CRADLE.z + SLIDE.metres - leadingZ(HOOPS[HOOPS.length - 1][1]);
  /** How far ahead of afloat against the stop her middle may come once her bow has left the hoops; it is behind, so negative. */
  const OFF_TRAILER = HOOPS_END - HULL.bow;
  const HOOP_ROOM = TRAILER.hoop - TRAILER.hoopRadius;

  const [topX, , topZ] = slipPoint(0, 0, 0);
  const [nextX, , nextZ] = slipPoint(1, 0, 0);
  /** Unit direction up the slip, which the lifeboat faces on the trailer. */
  const uphill = { x: topX - nextX, z: topZ - nextZ };
  const heading = Math.atan2(uphill.x, uphill.z);

  /** How far the rig travels for the lifeboat to float with the clearance wanted under her front support. */
  const FULL_TRAVEL =
    (locate({ y: CRADLE.y, z: CRADLE.z - SUPPORTS.front }, 0).height + FLOATING.clearance) /
    Math.sin(FALL);

  /**
   * Stages: "parked"; "ready", "entering" and "lowering" with the lifeboat on the trailer; "guided" while she is afloat
   * between the hoops; "clearing" until she is off the slipway; and "returning".
   */
  let stage = "parked";
  let elapsed = 0;
  let travel = 0;
  let speed = 0;
  let slipGive = 0;
  const trailer = { x: 0, z: 0, heading, speed: 0 };

  /** Move on to a stage. */
  function enter(next) {
    stage = next;
    elapsed = 0;
  }

  /** Put the tractor and trailer back where they are parked, with no launch under way. */
  function cancel() {
    enter("parked");
    travel = speed = slipGive = 0;
  }

  /** Begin a launch from the top, whatever was happening before. */
  function start() {
    cancel();
    enter("ready");
  }

  /**
   * Drive the rig towards a distance down the slope, easing off to stop there.
   * @param {number} goal Metres of travel to stop at.
   * @param {number} dt Length of the step in seconds.
   * @param {boolean} [isHeld] True to draw to a halt instead.
   * @returns {boolean} Whether it has arrived.
   */
  function drive(goal, dt, isHeld = false) {
    const remaining = goal - travel;
    const wanted = isHeld
      ? 0
      : Math.sign(remaining) *
        Math.min(PACE.cruise, Math.sqrt(2 * PACE.stopping * Math.abs(remaining)));
    speed += clamp(wanted - speed, -PACE.easing * dt, PACE.easing * dt);
    travel += speed * dt;
    if (Math.abs(goal - travel) > PACE.arrived) return false;
    travel = goal;
    speed = 0;
    return true;
  }

  /** Note where the trailer is, for others to keep clear of and for its sound. */
  function placeTrailer() {
    const [x, , z] = slipPoint(locate(TRAILER_MIDDLE, travel).along, 0, 0);
    Object.assign(trailer, { x, z, speed });
  }

  /** Tell whether the lifeboat is so near the trailer that the tractor should wait for her. */
  const isBoatInTheWay = (boat) =>
    WeirPool.hulls.gapBetween(boat, WeirPool.hulls.LIFEBOAT, trailer, TRAILER_SIZE) < WAITING_GAP;

  /**
   * Move the launch on by one physics step.
   * @param {object} boat The lifeboat's state, from dynamics; only read here.
   * @param {number} dt Length of the step in seconds.
   */
  function advance(boat, dt) {
    if (stage === "parked") return;
    elapsed += dt;
    if (stage === "ready" && elapsed >= READY_SECONDS) enter("entering");
    else if (stage === "entering" && drive(FULL_TRAVEL, dt)) enter("lowering");
    else if (stage === "lowering" && elapsed >= LOWERING_SECONDS) enter("guided");
    else if (stage === "returning" && drive(0, dt, isBoatInTheWay(boat))) enter("parked");
    placeTrailer();
  }

  /** Find where the lifeboat lies on the trailer: how far down the slip, and the height of her cradle there. */
  function berth() {
    const { along, height } = locate(CRADLE, travel);
    const depth = -(height + SUPPORTS.back * Math.sin(FALL));
    const slide = SLIDE.metres * smoothstep(SLIDE.from, SLIDE.until, depth);
    return { along: along + slide, height: height - slide * Math.tan(FALL) };
  }

  /** The higher of two heights, rounding off the change from one to the other. */
  function higher(a, b) {
    const overlap = Math.max(FLOATING.blend - Math.abs(a - b), 0);
    return Math.max(a, b) + (overlap * overlap) / (4 * FLOATING.blend);
  }

  /** How far the engine is tilted up now, in radians. */
  const engineTilt = () =>
    ENGINE_TILT *
    (stage === "lowering" ? 1 - smoothstep(0, LOWERING_SECONDS, elapsed) : isCarrying() ? 1 : 0);

  /**
   * Place the lifeboat on the trailer, held up at each end by the rollers or the water, whichever is higher there.
   * @param {object} boat The lifeboat's state, from dynamics.
   * @param {object} floating How she would ride there if she were afloat: y, pitch, roll and their rates.
   */
  function carry(boat, floating) {
    const { along, height } = berth();
    const [x, , z] = slipPoint(along, 0, 0);
    const [front, back] = [SUPPORTS.front, SUPPORTS.back].map((ahead) => {
      const resting = height + ahead * Math.sin(FALL);
      const afloat = floating.y - ahead * Math.sin(floating.pitch);
      return { height: higher(resting, afloat), lift: afloat - resting };
    });
    const slope = (back.height - front.height) / (SUPPORTS.front - SUPPORTS.back);
    const share = smoothstep(-FLOATING.blend, FLOATING.blend, Math.min(front.lift, back.lift));
    const ground = -speed * Math.cos(FALL);
    Object.assign(boat, {
      x,
      z,
      y: front.height + SUPPORTS.front * slope,
      heading,
      pitch: Math.asin(slope),
      roll: floating.roll * share,
      velocityX: uphill.x * ground,
      velocityZ: uphill.z * ground,
      speed: ground,
      velocityY: floating.velocityY * share,
      pitchRate: floating.pitchRate * share,
      rollRate: floating.rollRate * share,
      contact: boat.contact * share,
      engineTilt: engineTilt(),
    });
  }

  /** Room either side of the hull's centre line between the hoops, so far ahead of its middle: more where the bow narrows. */
  function roomBeside(ahead) {
    const { halfBeam, parallelTo, bow } = HULL;
    const taper = clamp((ahead - parallelTo) / (bow - parallelTo), 0, 1);
    return HOOP_ROOM - halfBeam * Math.sqrt(1 - taper * taper);
  }

  /** Take the speed out of the lifeboat along a unit direction, noting how hard she was stopped. */
  function stopAlong(boat, x, z, closing) {
    if (closing <= 0) return;
    boat.velocityX -= x * closing;
    boat.velocityZ -= z * closing;
    boat.impact = Math.max(boat.impact, closing);
  }

  /** Keep the hull between the hoops at a distance ahead of its middle, by shifting and turning it. */
  function centre(boat, ahead, middle) {
    const [acrossX, acrossZ] = [uphill.z, -uphill.x];
    const across = (boat.x - middle.x) * acrossX + (boat.z - middle.z) * acrossZ;
    const offset = across + ahead * Math.sin(wrapAngle(boat.heading - heading));
    const excess = Math.abs(offset) - roomBeside(ahead);
    if (excess <= 0) return;
    const side = Math.sign(offset);
    const share = 1 / (1 + (ahead * ahead) / HULL.gyration);
    const turn = (ahead / HULL.gyration) * share * side;
    boat.x -= acrossX * side * excess * share;
    boat.z -= acrossZ * side * excess * share;
    boat.heading = wrapAngle(boat.heading - turn * excess);
    const outward =
      (boat.velocityX * acrossX + boat.velocityZ * acrossZ + boat.yawRate * ahead) * side;
    if (outward <= 0) return;
    stopAlong(boat, acrossX * side, acrossZ * side, outward * share);
    boat.yawRate -= turn * outward;
  }

  /** Hold the lifeboat's middle back from coming more than so many metres ahead of where it is afloat against the stop. */
  function holdBehind(boat, { x, z }, limit) {
    const ahead = (boat.x - x) * uphill.x + (boat.z - z) * uphill.z;
    if (ahead <= limit) return ahead;
    boat.x -= uphill.x * (ahead - limit);
    boat.z -= uphill.z * (ahead - limit);
    stopAlong(boat, uphill.x, uphill.z, boat.velocityX * uphill.x + boat.velocityZ * uphill.z);
    return limit;
  }

  /**
   * Keep a lifeboat that is afloat on the trailer between its hoops and behind its bow stop until she has backed out of them,
   * and then from coming back at it until she is clear of the slipway. Does nothing at other times.
   * @param {object} boat The lifeboat's state, from dynamics, after it has moved.
   */
  function guide(boat) {
    if (stage !== "guided" && stage !== "clearing") return;
    const [x, , z] = slipPoint(berth().along, 0, 0);
    const ahead = holdBehind(boat, { x, z }, stage === "guided" ? 0 : OFF_TRAILER);
    if (stage === "clearing") return;
    const hoopsEnd = HOOPS_END - ahead;
    if (hoopsEnd >= HULL.bow) {
      slipGive = Infinity;
      enter("clearing");
      return;
    }
    for (let pass = 0; pass < 2; pass++)
      for (const station of [hoopsEnd, Math.max(hoopsEnd, HULL.parallelTo)])
        centre(boat, station, { x, z });
  }

  /**
   * Let the slipway close behind a lifeboat that has left the trailer's hoops: it gives way only as far as she still overlaps
   * it, and counts in full once she is clear.
   * @param {number} overlap Metres by which she overlaps the slipway as a bank; 0 or less if she is clear.
   */
  function noteSlipOverlap(overlap) {
    if (stage !== "clearing") return;
    slipGive = Math.min(slipGive, Math.max(0, overlap));
    if (slipGive === 0) enter("returning");
  }

  const isCarrying = () => ["ready", "entering", "lowering"].includes(stage);
  const isGuiding = () => stage === "guided";
  const holdsBoat = () => isCarrying() || isGuiding() || stage === "clearing";

  /** Say what is happening to the player waiting to drive, or nothing once the boat is off the trailer. */
  function status() {
    if (stage === "ready" || stage === "entering") return "Launching: hold on until afloat";
    if (stage === "lowering") return "Afloat: lowering the engine";
    return holdsBoat() ? "You have the helm: back off the trailer" : null;
  }

  return {
    start,
    cancel,
    advance,
    carry,
    guide,
    noteSlipOverlap,
    slipGive: () => slipGive,
    isRunning: () => stage !== "parked",
    isCarrying,
    isGuiding,
    holdsBoat,
    travel: () => travel,
    speed: () => speed,
    stage: () => stage,
    trailer,
    status,
  };
};
