/*
 * The autopilot's helm: follows the course flat out, gives way to other craft early, wide and slowly, and
 * eases out of tight places before it opens up.
 *
 * "Aside" is metres to starboard of the course. "Ahead" is counted in course points, a few metres apart.
 */

/**
 * Create the autopilot.
 * @param {object} options What it steers and what it knows of the river.
 * @param {object} options.boat The lifeboat's live state, from dynamics; only read here.
 * @param {object[]} options.craft Other craft, as listed by createRiverTraffic.
 * @param {Array<{x: number, z: number}>} options.route Evenly spaced points of the usual course, a closed loop.
 * @param {number} options.spacing Metres between the route's points.
 * @param {(x: number, z: number) => number} options.roomAt Metres of open water around a point.
 * @param {(x: number, z: number) => number} options.roomOutsideLocks The same, counting the locks as shut, for passing others.
 * @param {object} options.locks Room between the walls of the locks, from lockContact.
 * @param {object} options.contact Room between the lifeboat and other craft, from createCraftContact.
 * @param {number} options.turnRate Fastest turn in radians a second.
 * @param {number} options.topSpeed Fastest speed in m/s.
 * @returns {{controls: Function, follow: Function, join: Function, status: Function, hasGivenUp: Function}}
 *   controls(dt) gives the throttle and steering for a step; follow(index) starts it on a route point, and join(index)
 *   from wherever the boat is; status() says what it is doing; hasGivenUp() is true once it cannot work the boat free.
 */
WeirPool.createAutopilot = ({
  boat,
  craft,
  route,
  spacing,
  roomAt,
  roomOutsideLocks,
  locks,
  contact,
  turnRate,
  topSpeed,
}) => {
  const { clamp, lerp, smoothstep, wrapAngle } = WeirPool.util;

  const PLAN_INTERVAL = 0.1;
  const POINTS_AHEAD = 34;
  const AWARENESS = 125;

  /**
   * Passing other craft: the slowest speed in m/s, kept within the close gap in metres, and how much faster it may
   * go for each metre beyond. A pass as wide as the good gap needs no more room.
   */
  const PASSING = { slowest: 2.6, close: 8, gain: 0.3, goodGap: 15, leastGap: 2.2 };
  /** Watching the water just ahead: how far, the gap to keep to others there, and how soon before it to stop, in metres. */
  const CLOSE_WATCH = { reach: 9, gap: 1, stopShort: 1.5 };
  const EASING_OFF = 1.4;
  const STOP_SHORT = 5;
  /**
   * Breaking a stand-off: seconds of waiting after which to accept a tighter squeeze, down to a share of the usual gap,
   * and after which to back off, for how long, unless there is less than so much open water astern.
   */
  const PATIENCE = { squeeze: 5, share: 0.5, backOff: 12, backing: 7, room: 3 };
  const FORESIGHT = { seconds: 7, leastPace: 2.6 };
  /** Metres moved aside per metre made good, and the least per second when almost stopped. */
  const SIDESTEP = { slope: 0.24, crawl: 0.25 };
  const ASIDE_CHOICES = [0, 4, -4, 8, -8, 12, -12, 16, -16, 21, -21, 26, -26];
  /** What a choice costs, in metres of gap: per metre off the course, for passing to port, and for changing its mind. */
  const COST = { aside: 0.06, port: 5, change: 0.08 };
  const BANK_ROOM = 4;
  const NARROWS_AHEAD = 24;
  const MOST_ASIDE = 27;
  /** Moving aside inside a bend: route points looked at either way to judge the bend, and the share of its radius to use. */
  const INSIDE_BEND = { span: 4, share: 0.5 };

  /** Speeds in m/s away from the usual line, by metres of open water: from the slowest in tight water to flat out in easy. */
  const OFF_LINE = { slowest: 1.7, tight: 2.2, easy: 7.5, easing: 1.2, turning: 2.4, inBend: 7 };
  /** How far ahead of the boat to watch for a bank, in metres and seconds, and room allowed for turning away from it. */
  const BOW_WATCH = { reach: 5, seconds: 0.6, allowance: 1.5 };
  /** Metres to one side of the usual line that make no difference, and the speed taken off for each one beyond. */
  const DETOUR = { free: 1, slowing: 0.6, slowest: 6 };
  /** Speeds when setting off: at first, how much faster each second, and while threading a way out, for tight water and each metre more. */
  const START = { speed: 1.5, gain: 1.1, slow: 3.2, perRoom: 0.7 };
  /** A way back to the route with more metres than this still to go is taken as fast as its bends and room allow. */
  const LONG_WAY = 60;
  /**
   * Backing away to turn: angles off the course at which to begin and stop, how far off the ends of the boat to look,
   * and the open water wanted there, in metres.
   */
  const BACKING = { from: 0.9, until: 0.5, reach: 5.5, room: 2, speed: 1.8 };
  /** Water too narrow to turn round in, in metres around the boat, and the angle off the course from which to back out of it. */
  const BOXED_IN = { room: 4.5, from: 2 };
  /**
   * Turning round between the walls of a lock, ahead and astern by turns: angles off the way out at which to begin and stop,
   * the speed in m/s, how many seconds ahead to look for a wall and the gap in metres to keep to it, and how many seconds
   * to go on trying. Facing further off than the last angle, it first moves along to where there is room.
   */
  const LOCK_TURN = {
    from: 1.1,
    until: 0.4,
    speed: 0.9,
    foresight: 0.7,
    gap: 0.3,
    patience: 120,
    facingIn: 2.4,
  };
  /**
   * Turning round where there is water enough neither ahead nor astern to do it in one sweep, a little ahead and a little astern by
   * turns: the water around the boat below which to go about it like that, the speed in m/s, how many seconds ahead to look for a bank
   * and the gap in metres to keep to it, and how many seconds to go on trying. The ends of the hull are given as metres ahead of its
   * middle and the room that each needs.
   */
  const TIGHT_TURN = {
    room: 4.5,
    speed: 0.9,
    foresight: 0.7,
    gap: 0.3,
    patience: 60,
    hull: [
      [1.9, 1.2],
      [0, 1.7],
      [-1.7, 1.7],
    ],
  };
  /**
   * Getting free of a bank: held below a speed in m/s for some seconds while asking for more than another, change
   * between ahead and astern, for so long at most. Having gone some metres counts as free. Look for a new way out every few attempts, and in the end give up.
   */
  const WEDGED = {
    speed: 0.35,
    wanted: 1,
    seconds: 1,
    backing: 4,
    pressingOn: 3,
    progress: 8,
    nextPoint: 1.5,
    replanEvery: 4,
    attempts: 24,
  };
  /** Making straight for the route: the furthest to go and the open water wanted all the way, in metres. */
  const DIRECT = { reach: 40, room: 3.5 };
  const JOIN_AHEAD = 6;
  /** Leaning into a current: the least speed in m/s to reckon with, so that a slow boat does not turn right across the river. */
  const LEAN = { leastPace: 3.5 };
  /** Leaving the way out for the route: route points to try, the furthest to cross in metres, and metres that a radian of turning is worth. */
  const JOINING = { points: 40, reach: 50, turnCost: 12 };

  let routeIndex = 0;
  let joinAt = 0;
  let wayOut = [];
  let isSettingOff = false;
  let sinceJoined = 0;
  let isBacking = false;
  let wedgedFor = 0;
  let backAwayFor = 0;
  let pressOnFor = 0;
  let attempts = 0;
  const lastProgress = { x: 0, z: 0 };
  let isGivingWay = false;
  let aside = 0;
  let chosenAside = 0;
  let wantedAside = 0;
  let limit = Infinity;
  let planIn = 0;
  let waitedFor = 0;
  let backOffFor = 0;
  /** Turning round in tight water: ahead (1), astern (-1) or neither (0), to port (1) or starboard (-1), and seconds so far. */
  const tightTurn = { gear: 0, side: 1, seconds: 0 };
  /** Turning round in a lock: ahead (1), astern (-1) or neither (0), to port (1) or starboard (-1), any heading to hold instead, and seconds so far. */
  const lockTurn = { gear: 0, side: 1, course: null, seconds: 0 };

  /** Find a point of the course by how many points ahead it lies: along the way out first, then the route. */
  const courseAt = (ahead) =>
    ahead < wayOut.length
      ? wayOut[ahead]
      : route[(routeIndex + ahead - wayOut.length) % route.length];

  /** Find the heading of the course at a point ahead. */
  function headingAt(ahead) {
    const here = courseAt(ahead);
    const next = courseAt(ahead + 1);
    return Math.atan2(next.x - here.x, next.z - here.z);
  }

  /** Find the position so many metres to starboard of a course point. */
  function besideCourse(ahead, metres) {
    const { x, z } = courseAt(ahead);
    if (!metres) return { x, z };
    const heading = headingAt(ahead);
    return { x: x - Math.cos(heading) * metres, z: z + Math.sin(heading) * metres };
  }

  /** Move on past the points of the course that the boat has gone by. */
  function advance() {
    for (let i = 0; i < 12; i++) {
      const here = courseAt(0);
      const next = courseAt(1);
      if (
        Math.hypot(next.x - boat.x, next.z - boat.z) > Math.hypot(here.x - boat.x, here.z - boat.z)
      )
        return;
      if (wayOut.length) wayOut.shift();
      else routeIndex = (routeIndex + 1) % route.length;
    }
  }

  const bankLimits = new Map();

  /** Find how far aside a line can run past a route point before it doubles back on itself: only a limit inside a bend. */
  function bendLimit(index, side) {
    const headingFrom = (offset) => {
      const here = route[(index + offset + route.length) % route.length];
      const next = route[(index + offset + 1) % route.length];
      return Math.atan2(next.x - here.x, next.z - here.z);
    };
    const { span, share } = INSIDE_BEND;
    const turn = wrapAngle(headingFrom(span) - headingFrom(-span));
    const isInside = turn * side < 0;
    return isInside ? ((2 * span * spacing) / Math.abs(turn)) * share : Infinity;
  }

  /** Find how far to one side of a route point there is open water and no doubling back: 1 for starboard, -1 for port. */
  function measureBank(index, side) {
    const [here, next] = [route[index], route[(index + 1) % route.length]];
    const heading = Math.atan2(next.x - here.x, next.z - here.z);
    let metres = 0;
    const most = Math.min(MOST_ASIDE, bendLimit(index, side));
    while (metres + 1 <= most) {
      const out = (metres + 1) * side;
      const [x, z] = [here.x - Math.cos(heading) * out, here.z + Math.sin(heading) * out];
      if (roomOutsideLocks(x, z) < BANK_ROOM) break;
      metres++;
    }
    return metres;
  }

  /** Look up how far aside the banks allow at a course point, measuring each only once. */
  function bankLimit(ahead, side) {
    if (ahead < wayOut.length) return 0;
    const index = (routeIndex + ahead - wayOut.length) % route.length;
    const key = `${index},${side}`;
    if (!bankLimits.has(key)) bankLimits.set(key, measureBank(index, side));
    return bankLimits.get(key);
  }

  /** Keep a distance aside within the banks at a course point and just beyond it. */
  function withinBanks(ahead, metres) {
    if (!metres) return 0;
    const side = metres < 0 ? -1 : 1;
    let most = MOST_ASIDE;
    for (let i = ahead; i <= ahead + 3; i++) most = Math.min(most, bankLimit(i, side));
    return clamp(metres, -most, most);
  }

  /** Bring a distance aside back early enough to clear any narrower water further on. */
  function clearOfNarrows(metres) {
    const side = metres < 0 ? -1 : 1;
    let most = Math.abs(metres);
    for (let ahead = 0; ahead < NARROWS_AHEAD; ahead++)
      most = Math.min(most, bankLimit(ahead, side) + ahead * spacing * SIDESTEP.slope);
    return most * side;
  }

  /** Fastest considerate speed at a distance from another craft. */
  const passingSpeed = (gap) => PASSING.slowest + Math.max(0, gap - PASSING.close) * PASSING.gain;

  /** Fastest speed now that still allows easing off to another speed so many metres ahead. */
  const speedBefore = (speed, distance, easing) => Math.sqrt(speed * speed + 2 * easing * distance);

  const ownPose = { x: 0, z: 0, heading: 0 };
  const otherPose = { x: 0, z: 0, heading: 0 };

  /** Find the least gap to any nearby craft on reaching a position some seconds from now. */
  function gapAhead(near, { x, z }, heading, seconds) {
    ownPose.x = x;
    ownPose.z = z;
    ownPose.heading = heading;
    let least = Infinity;
    for (const other of near) {
      const travel = other.speed * seconds;
      otherPose.x = other.x + Math.sin(other.heading) * travel;
      otherPose.z = other.z + Math.cos(other.heading) * travel;
      otherPose.heading = other.heading;
      least = Math.min(least, contact.gapBetween(ownPose, otherPose, other));
    }
    return least;
  }

  /**
   * Try moving over to a distance aside: follow the course ahead and see how near it comes to other craft.
   * @returns {{speed: number, score: number}} The fastest considerate speed, and the merit of the choice.
   */
  function tryAside(near, target) {
    const pace = Math.max(FORESIGHT.leastPace, boat.headway * 0.75);
    const isImpatient = waitedFor > PATIENCE.squeeze;
    const leastGap = PASSING.leastGap * (isImpatient ? PATIENCE.share : 1);
    const stopShort = STOP_SHORT * (isImpatient ? PATIENCE.share : 1);
    const gapNow = gapAhead(near, boat, boat.heading, 0);
    let speed = Infinity;
    let least = Infinity;
    let blockedAt = Infinity;
    for (let ahead = 0; ahead <= POINTS_AHEAD; ahead++) {
      const distance = ahead * spacing;
      const reach = SIDESTEP.slope * distance;
      const metres = withinBanks(ahead, aside + clamp(target - aside, -reach, reach));
      const seconds = Math.min(distance / pace, FORESIGHT.seconds);
      const position = ahead ? besideCourse(ahead, metres) : boat;
      const gap = gapAhead(near, position, ahead ? headingAt(ahead) : boat.heading, seconds);
      least = Math.min(least, gap);
      speed = Math.min(speed, speedBefore(passingSpeed(gap), distance, EASING_OFF));
      if (gap < leastGap && gap < gapNow - 0.05 && blockedAt === Infinity) blockedAt = distance;
    }
    const isBlocked = blockedAt < Infinity;
    if (isBlocked)
      speed = Math.min(speed, speedBefore(0, Math.max(0, blockedAt - stopShort), EASING_OFF * 0.7));
    const score =
      Math.min(least, PASSING.goodGap) -
      (isBlocked ? 40 - Math.min(blockedAt, 60) * 0.3 : 0) -
      Math.abs(target) * COST.aside -
      (target < 0 ? COST.port : 0) -
      Math.abs(target - chosenAside) * COST.change;
    return { speed, score };
  }

  /** Fastest speed that can still stop short of anyone in the way the boat is really heading, turning as it is now. */
  function speedOnPresentHeading(near) {
    const pace = Math.max(1.5, boat.headway);
    const bend = clamp(boat.yawRate / pace, -0.25, 0.25);
    const gapNow = gapAhead(near, boat, boat.heading, 0);
    let { x, z, heading } = boat;
    for (let distance = 1; distance <= CLOSE_WATCH.reach; distance++) {
      heading += bend;
      x += Math.sin(heading);
      z += Math.cos(heading);
      const gap = gapAhead(near, { x, z }, heading, distance / pace);
      if (gap < CLOSE_WATCH.gap && gap < gapNow - 0.05)
        return speedBefore(0, Math.max(0, distance - CLOSE_WATCH.stopShort), EASING_OFF);
    }
    return Infinity;
  }

  /** Choose how far aside to pass other craft, and how fast. */
  function planGivingWay() {
    const near = craft.filter(
      (other) =>
        other.isPresent &&
        Math.hypot(other.x - boat.x, other.z - boat.z) < AWARENESS + other.halfLength,
    );
    if (!near.length) {
      chosenAside = wantedAside = 0;
      return Infinity;
    }
    let best = { ...tryAside(near, 0), target: 0 };
    if (best.speed < topSpeed && !wayOut.length)
      for (const target of ASIDE_CHOICES) {
        const choice = tryAside(near, target);
        if (choice.score > best.score) best = { ...choice, target };
      }
    chosenAside = best.target;
    wantedAside = clearOfNarrows(chosenAside);
    return Math.min(best.speed, speedOnPresentHeading(near));
  }

  /** Fastest sensible speed off the usual line, where the water may be tight or the boat may have to turn hard. */
  function planOffLine() {
    const { slowest, tight, easy, easing, turning, inBend } = OFF_LINE;
    const speedIn = (room) =>
      room >= easy ? topSpeed : slowest + (Math.max(0, room - tight) / (easy - tight)) * topSpeed;
    const overBow = roomOff(BOW_WATCH.reach + Math.max(0, boat.headway) * BOW_WATCH.seconds);
    let speed = Math.min(speedIn(roomAt(boat.x, boat.z)), speedIn(overBow + BOW_WATCH.allowance));
    for (let ahead = 1; ahead < 9; ahead++) {
      const { x, z } = besideCourse(ahead, aside);
      speed = Math.min(speed, speedBefore(speedIn(roomAt(x, z)), ahead * spacing, easing));
    }
    const slowFor = (angle, slowed) =>
      slowed + (1 - smoothstep(0.25, 1, Math.abs(angle))) * (topSpeed - slowed);
    const detour = topSpeed - Math.max(0, Math.abs(aside) - DETOUR.free) * DETOUR.slowing;
    return Math.min(
      speed,
      slowFor(headingError(), turning),
      slowFor(wrapAngle(headingAt(9) - headingAt(0)), inBend),
      Math.max(DETOUR.slowest, detour),
    );
  }

  /** Fastest gentle speed when setting off: slow at first, and slower still while threading a way out. */
  function planSettingOff() {
    const building = START.speed + START.gain * sinceJoined;
    if (!wayOut.length) return building;
    const room = roomAt(boat.x, boat.z);
    const threading = START.slow + Math.max(0, room - DIRECT.room) * START.perRoom;
    const nosing = START.speed + Math.max(0, roomOff(BACKING.reach) - 1) * 2;
    const fastest = wayOut.length * spacing > LONG_WAY ? topSpeed : OFF_LINE.inBend;
    return Math.min(building, threading, nosing, fastest);
  }

  /** Tell whether the boat has reached the route itself. */
  function isOnRoute() {
    const here = courseAt(0);
    return !wayOut.length && Math.hypot(here.x - boat.x, here.z - boat.z) < 3;
  }

  /** How many course points ahead to look, keeping to the very next one while working free of tight water. */
  function pointsAhead(points) {
    if (!wayOut.length || !attempts) return points;
    const { x, z } = courseAt(0);
    return Math.hypot(x - boat.x, z - boat.z) > WEDGED.nextPoint ? 0 : 1;
  }

  /** Angle from the boat's heading to the course just ahead, positive to port. */
  function headingError() {
    const { x, z } = besideCourse(pointsAhead(2), aside);
    return wrapAngle(Math.atan2(x - boat.x, z - boat.z) - boat.heading);
  }

  /** Metres of open water around a point so far ahead of the boat, or astern if negative. */
  const roomOff = (metres) =>
    roomAt(boat.x + Math.sin(boat.heading) * metres, boat.z + Math.cos(boat.heading) * metres);

  /** Tell whether the boat has its back to the course where there is no room to turn round. */
  const isBoxedIn = () =>
    Math.abs(headingError()) > BOXED_IN.from && roomAt(boat.x, boat.z) < BOXED_IN.room;

  /** Decide whether to back away before turning: when setting off with something close ahead and the course behind. */
  function chooseGear() {
    const error = Math.abs(headingError());
    const isPoised = isSettingOff && !pressOnFor && roomOff(-BACKING.reach) > BACKING.room;
    if (isPoised && isBoxedIn()) {
      isBacking = true;
      return;
    }
    if (!isPoised || error < BACKING.until) isBacking = false;
    else if (error > BACKING.from && roomOff(BACKING.reach) < BACKING.room) isBacking = true;
  }

  /** Tell whether going on for a moment, ahead (1) or astern (-1), would close on something in a lock. */
  function isLockTight(gear) {
    const reach = gear * Math.max(0.2, boat.headway * gear) * LOCK_TURN.foresight;
    const next = locks.gapAt({
      x: boat.x + Math.sin(boat.heading) * reach,
      z: boat.z + Math.cos(boat.heading) * reach,
      heading: boat.heading + boat.yawRate * LOCK_TURN.foresight,
    });
    return next < Math.min(LOCK_TURN.gap, locks.gapAt(boat) - 0.02);
  }

  /** Decide whether to turn round in a lock, and which way to be going: back and forth between its walls, or past a moored boat first. */
  function chooseLockTurn() {
    const wayOutHeading = isSettingOff ? locks.wayOutHeading(boat.x, boat.z) : undefined;
    const error = wayOutHeading === undefined ? 0 : wrapAngle(wayOutHeading - boat.heading);
    const { from, until, patience, facingIn } = LOCK_TURN;
    if (Math.abs(error) < (lockTurn.gear ? until : from) || lockTurn.seconds > patience) {
      lockTurn.gear = 0;
      return;
    }
    if (!lockTurn.gear) Object.assign(lockTurn, { gear: 1, side: Math.sign(error) });
    lockTurn.seconds += PLAN_INTERVAL;
    wedgedFor = 0;
    const metres = Math.abs(error) > facingIn ? locks.metresToTurn(boat.x, boat.z) : 0;
    lockTurn.course = metres ? wrapAngle(wayOutHeading + Math.PI) : null;
    if (metres) lockTurn.gear = metres > 0 ? -1 : 1;
    else if (isLockTight(lockTurn.gear) && !isLockTight(-lockTurn.gear))
      lockTurn.gear = -lockTurn.gear;
  }

  /** Work the throttle and steering while turning round in a lock, or going along it to where there is room to. */
  function lockTurnControls() {
    const { gear, side, course } = lockTurn;
    const swing = course === null ? side : clamp(wrapAngle(course - boat.heading) * 2, -1, 1);
    const shortfall = gear * LOCK_TURN.speed - boat.headway;
    return { throttle: clamp(gear * 0.3 + shortfall, -1, 1), steering: swing * gear };
  }

  /** Find the least gap between the hull and the banks at a pose. */
  const gapToBanks = ({ x, z, heading }) =>
    Math.min(
      ...TIGHT_TURN.hull.map(
        ([reach, needed]) =>
          roomAt(x + Math.sin(heading) * reach, z + Math.cos(heading) * reach) - needed,
      ),
    );

  /** Find the gap that the hull would have to the banks after going on for a moment, ahead (1) or astern (-1). */
  function gapAfter(gear) {
    const reach = gear * Math.max(0.2, boat.headway * gear) * TIGHT_TURN.foresight;
    return gapToBanks({
      x: boat.x + Math.sin(boat.heading) * reach,
      z: boat.z + Math.cos(boat.heading) * reach,
      heading: boat.heading + boat.yawRate * TIGHT_TURN.foresight,
    });
  }

  /** Decide whether to turn round a little at a time, and which way to be going, so as not to lean on a bank while turning. */
  function chooseTightTurn() {
    const error = headingError();
    const isHemmedIn = () =>
      Math.max(roomOff(BACKING.reach), roomOff(-BACKING.reach)) < BACKING.room;
    const isWanted =
      isSettingOff &&
      !lockTurn.gear &&
      Math.abs(error) > (tightTurn.gear ? BACKING.until : BACKING.from) &&
      roomAt(boat.x, boat.z) < TIGHT_TURN.room &&
      (tightTurn.gear || isHemmedIn()) &&
      tightTurn.seconds < TIGHT_TURN.patience;
    if (!isWanted) {
      tightTurn.gear = 0;
      return;
    }
    if (!tightTurn.gear) Object.assign(tightTurn, { gear: 1, side: Math.sign(error) });
    tightTurn.seconds += PLAN_INTERVAL;
    wedgedFor = 0;
    const gap = gapAfter(tightTurn.gear);
    if (gap < TIGHT_TURN.gap && gap < gapAfter(-tightTurn.gear)) tightTurn.gear *= -1;
  }

  /** Work the throttle and steering while turning round in tight water. */
  function tightTurnControls() {
    const { gear, side } = tightTurn;
    const shortfall = gear * TIGHT_TURN.speed - boat.headway;
    return { throttle: clamp(gear * 0.3 + shortfall, -1, 1), steering: side * gear };
  }

  /** Count how long the boat has been held up by others, and back off for a while if nobody is giving way. */
  function watchForStandOff() {
    const isHeldUp = isGivingWay && limit < 0.6 && Math.abs(boat.headway) < 0.6;
    waitedFor = isHeldUp ? waitedFor + PLAN_INTERVAL : Math.max(0, waitedFor - PLAN_INTERVAL * 0.5);
    backOffFor = Math.max(0, backOffFor - PLAN_INTERVAL);
    if (waitedFor > PATIENCE.backOff) [backOffFor, waitedFor] = [PATIENCE.backing, 0];
    const astern = {
      x: boat.x - Math.sin(boat.heading) * BACKING.reach,
      z: boat.z - Math.cos(boat.heading) * BACKING.reach,
      heading: boat.heading,
    };
    if (backOffFor && (roomOff(-BACKING.reach) < PATIENCE.room || !contact.isClear(astern, 1)))
      backOffFor = 0;
  }

  /** Notice when the boat is pushing against a bank and getting nowhere, and try the other way. */
  function watchForWedging() {
    pressOnFor = Math.max(0, pressOnFor - PLAN_INTERVAL);
    backAwayFor = Math.max(0, backAwayFor - PLAN_INTERVAL);
    if (Math.hypot(boat.x - lastProgress.x, boat.z - lastProgress.z) > WEDGED.progress) {
      Object.assign(lastProgress, { x: boat.x, z: boat.z });
      attempts = 0;
    }
    const isHeld = Math.abs(boat.headway) < WEDGED.speed && limit > WEDGED.wanted;
    wedgedFor = isHeld ? wedgedFor + PLAN_INTERVAL : 0;
    if (wedgedFor < WEDGED.seconds) return;
    const wasBacking = isBacking || backAwayFor > 0;
    wedgedFor = 0;
    attempts++;
    isBacking = false;
    backAwayFor = wasBacking ? 0 : WEDGED.backing;
    pressOnFor = wasBacking ? WEDGED.pressingOn : 0;
    if (attempts % WEDGED.replanEvery === 0) findCourse();
  }

  /** Refresh the plan a few times a second. */
  function plan(dt) {
    sinceJoined += dt;
    planIn -= dt;
    if (planIn > 0) return;
    planIn = PLAN_INTERVAL;
    watchForStandOff();
    const givingWaySpeed = planGivingWay();
    isGivingWay = givingWaySpeed < topSpeed;
    const offLineSpeed = isSettingOff || aside ? planOffLine() : Infinity;
    limit = Math.min(givingWaySpeed, offLineSpeed, isSettingOff ? planSettingOff() : Infinity);
    if (isOnRoute() && offLineSpeed > topSpeed * 0.95) isSettingOff = false;
    chooseLockTurn();
    chooseTightTurn();
    watchForWedging();
    chooseGear();
  }

  /** Ease the line steered towards the distance aside that was chosen. */
  function moveAside(dt) {
    if (aside === wantedAside) return;
    const step = Math.max(SIDESTEP.crawl, Math.abs(boat.headway) * SIDESTEP.slope) * dt;
    aside = withinBanks(0, aside + clamp(wantedAside - aside, -step, step));
  }

  /** Speed in m/s at which the river carries the boat the way it faces. */
  const currentAhead = () =>
    boat.currentX * Math.sin(boat.heading) + boat.currentZ * Math.cos(boat.heading);

  /** Work out the throttle that holds a speed over the ground: wide open well below it, and a touch astern well above. */
  function throttleFor(speed) {
    if (speed >= topSpeed) return 1;
    const pace = (speed - currentAhead()) / topSpeed;
    const holding = pace * Math.abs(pace) * 0.8 + pace * 0.42;
    return clamp(holding + (speed - boat.headway) * 0.45, -0.6, 1);
  }

  /** Find the heading that makes good a course over the ground towards a point, leaning into any current from the side. */
  function headingTowards({ x, z }) {
    const range = Math.hypot(x - boat.x, z - boat.z) || 1e-6;
    const pace = Math.max(LEAN.leastPace, Math.abs(boat.headway));
    return Math.atan2(
      ((x - boat.x) / range) * pace - boat.currentX,
      ((z - boat.z) / range) * pace - boat.currentZ,
    );
  }

  /** Steer while backing: stern first towards the course from narrow water, otherwise swinging the bow round to it. */
  function steeringAstern(error) {
    if (!isBoxedIn()) return -Math.sign(error);
    return clamp(-2 * wrapAngle(error + Math.PI), -1, 1);
  }

  /**
   * Steer for a point ahead on the course.
   * @param {number} dt Seconds since the last step.
   * @returns {{throttle: number, steering: number}} Each from -1 to 1. The throttle stays wide open unless other
   *   craft or tight water call for less.
   */
  function controls(dt) {
    advance();
    plan(dt);
    moveAside(dt);
    const lookAhead = (wayOut.length ? 4 : 6) + Math.max(0, boat.headway) * 0.62;
    const target = besideCourse(pointsAhead(Math.round(lookAhead / spacing)), aside);
    const range = Math.hypot(target.x - boat.x, target.z - boat.z);
    const distance = isSettingOff ? Math.min(range, lookAhead + spacing) : range;
    const error = wrapAngle(headingTowards(target) - boat.heading);
    const wantedRate =
      (2 * Math.max(3, boat.headway) * Math.sin(clamp(error, -1.5, 1.5))) / Math.max(5, distance);
    const steering = clamp((wantedRate * 1.12) / turnRate, -1, 1);
    const backwards = boat.headway > -BACKING.speed ? -1 : 0;
    if (lockTurn.gear && limit > 0) return lockTurnControls();
    if (tightTurn.gear && limit > 0 && !backOffFor) return tightTurnControls();
    if (backOffFor) return { throttle: backwards, steering: -Math.sign(error) * 0.5 };
    if ((isBacking || backAwayFor) && limit > 0)
      return { throttle: backwards, steering: steeringAstern(error) };
    return { throttle: throttleFor(limit), steering };
  }

  /** Test whether open water joins two points. */
  function isDirect(from, to) {
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (roomAt(lerp(from.x, to.x, t), lerp(from.z, to.z, t)) < DIRECT.room) return false;
    }
    return true;
  }

  /** Angle turned through on going from one point to a second and then a third. */
  const turnBetween = (a, b, c) =>
    Math.abs(wrapAngle(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z)));

  /**
   * Leave the way out for the route wherever that makes the shortest and straightest join.
   * @param {Array<{x: number, z: number}>} found The way out, ending on the route.
   * @param {number} end Index of the route point where it ends.
   */
  function cutAcross(found, end) {
    let best = found.length * spacing;
    let choice = null;
    for (let leave = 1; leave < found.length; leave += 2)
      for (let extra = 0; extra < JOINING.points; extra += 3) {
        const [before, from] = [found[leave - 1], found[leave]];
        const index = (end + extra) % route.length;
        const [to, after] = [route[index], route[(index + 1) % route.length]];
        const across = Math.hypot(to.x - from.x, to.z - from.z);
        if (across > JOINING.reach || across < spacing) continue;
        const turns = turnBetween(before, from, to) + turnBetween(from, to, after);
        const cost = leave * spacing + across + turns * JOINING.turnCost;
        if (cost >= best || !isDirect(from, to)) continue;
        best = cost;
        choice = { leave, index, across };
      }
    wayOut = found;
    routeIndex = end;
    if (!choice) return;
    const { leave, index, across } = choice;
    const count = Math.floor(across / spacing);
    const [from, to] = [found[leave], route[index]];
    const crossing = Array.from({ length: count }, (_, i) => ({
      x: lerp(from.x, to.x, i / count),
      z: lerp(from.z, to.z, i / count),
    }));
    wayOut = [...found.slice(0, leave), ...crossing];
    routeIndex = index;
  }

  /** Start following the route from one of its points, as if already on it. */
  function follow(index) {
    routeIndex = index;
    wayOut = [];
    isSettingOff = isGivingWay = isBacking = false;
    aside = chosenAside = wantedAside = planIn = sinceJoined = 0;
    waitedFor = backOffFor = 0;
    lockTurn.gear = lockTurn.seconds = tightTurn.gear = tightTurn.seconds = 0;
    wedgedFor = backAwayFor = pressOnFor = attempts = 0;
    Object.assign(lastProgress, { x: boat.x, z: boat.z });
    limit = Infinity;
  }

  /** Take the helm wherever the boat is and make for the route, round anything in between. */
  function join(index) {
    follow(index);
    isSettingOff = true;
    joinAt = (index + JOIN_AHEAD) % route.length;
    findCourse();
  }

  /** Work out how to reach the route from where the boat is: straight there if that is easy, or else by a way out. */
  function findCourse() {
    wayOut = [];
    routeIndex = (joinAt - JOIN_AHEAD + route.length) % route.length;
    const { x, z } = route[joinAt];
    if (Math.hypot(x - boat.x, z - boat.z) < DIRECT.reach && isDirect(boat, route[joinAt])) return;
    const found = WeirPool.findWayOut(boat, route[joinAt], roomAt, spacing);
    if (found?.length) cutAcross(found, joinAt);
  }

  /** Say what the autopilot is doing, for the panel. */
  function status() {
    if (isGivingWay) return limit < 0.6 ? "waiting" : "giving way";
    if (isSettingOff) return "setting off";
    return limit < topSpeed || boat.headway < topSpeed * 0.7 ? "picking up speed" : "full speed";
  }

  return { controls, follow, join, status, hasGivenUp: () => attempts > WEDGED.attempts };
};
