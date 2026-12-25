/*
 * The routes that other craft follow on the reach below the locks, kept clear of the banks.
 *
 * Every route is laid out against the centre line of the reach, in metres downstream (s) and metres out to
 * the right bank looking downstream (n). Craft keep to their own starboard side and turn to port at the
 * ends, so that "shift" (metres to starboard of the route) always means moving out of the way.
 */

/**
 * Create the layout of the reach's routes. Each kind of craft is given as in createRiverTraffic: its size, speeds,
 * turn rate and bank margin decide how far to either side it may move and how fast it may go.
 * @returns {object} The limits MAX_SHIFT, in metres, and SHIFT_SLOPE, in metres across for each metre along;
 *   functions that lay out routes: rowing(name, kind) for laps, paddling(side, kind) for a paddle along one bank,
 *   turning(kind) for a visit up the reach and back, and lock(isInbound, kind) for one that starts or ends in the lock;
 *   and usualStretch(route), which finds the part of a visit's route to use while the lifeboat is not near its downstream end.
 */
WeirPool.createRiverRoutes = () => {
  const { world, util, reaches } = WeirPool;
  const { clamp, lerp, smoothstep, wrapAngle } = util;

  /** Furthest that a craft may be from its route in metres, and the most it moves across for each metre along. */
  const MAX_SHIFT = 30;
  const SHIFT_SLOPE = 0.22;
  const CENTRE_LINE = [
    [-335, -164],
    [-361, -185],
    [-401, -216],
    [-439, -256],
    [-471, -303],
    [-506, -351],
    [-530, -400],
    [-548, -450],
    [-559, -500],
    [-567, -550],
    [-570, -612],
    [-572, -640],
    [-580, -690],
    [-592, -740],
    [-610, -785],
    [-630, -825],
    [-652, -865],
    [-672, -905],
    [-694, -950],
    [-712, -985],
  ];
  /** Where the course through the reaches further down, if there are any, takes over from the line above: at one of its points. */
  const TAKEOVER_Z = -865;
  /** Metres past the takeover from which it goes by those reaches' own courses. */
  const TAKEOVER_RUN = 60;
  const BANK_PROBE_STEP = 0.5;
  /** Route points, about a metre apart, from one measurement of the banks to the next; each covers those around it. */
  const REACH_INTERVAL = 3;
  const HULL_BANK_MARGIN = 0.8;
  const BANK_MARGIN = 1.2;
  /** Where visiting craft come and go while nobody is near: well past the furthest that can be seen from about the locks. */
  const USUAL_END_Z = -965;
  const ROWING = {
    eight: { offset: 12, upstreamZ: -215, downstreamZ: -785 },
    scull: { offset: 19.5, upstreamZ: -255, downstreamZ: -705 },
  };
  const PADDLING = { upstreamZ: -320, nearInset: 1.8, farInset: 6 };
  const BELLE_TURN = { z: -275, radius: 21, lane: 10, swing: 45 };
  /**
   * The barge lock along its centre line, and how the passenger boat lines up for it: distances in metres
   * from the tidal gates to where she lies inside and to where she straightens up outside, the z at which
   * she leaves her lane, how far she steps aside in open water, and her speeds there and on arrival. She waits for the
   * lifeboat to leave the lock with her middle so far from the gates, which gives it room to come out past her bow.
   */
  const LOCK = {
    tidalGate: [-383.95, -268.4],
    innerGate: [-297.45, -206.7],
    berth: 62,
    lineUp: 55,
    waiting: 38,
    joinZ: -430,
    lane: 10,
    sway: 14,
    speed: 1,
    creep: 0.15,
  };

  const centre = createCentreLine();
  /** Metres downstream at which visits' routes start and end. */
  const downstreamEnd = reaches.all().some(({ map }) => map)
    ? centre.length - 1
    : distanceDownstream(USUAL_END_Z);

  /**
   * Sample the centre line every metre, on through the reaches further down to where craft come and go. The part about the
   * locks is sampled by itself, so that nothing added further down can move the courses there.
   */
  function createCentreLine() {
    const usual = sampleLine(CENTRE_LINE);
    const lower = reaches.all().filter(({ map }) => map);
    if (!lower.length) return usual;
    const further = [
      ...lower.flatMap(({ course }) => course),
      ...lower[lower.length - 1].onward,
    ].filter(([, z]) => z < TAKEOVER_Z - TAKEOVER_RUN);
    const takeover = CENTRE_LINE.findIndex(([, z]) => z === TAKEOVER_Z);
    const onward = sampleLine([...CENTRE_LINE.slice(takeover - 1, takeover + 2), ...further]);
    return [
      ...usual.filter(({ z }) => z > TAKEOVER_Z),
      ...onward.slice(onward.findIndex(({ z }) => z <= TAKEOVER_Z)),
    ];
  }

  /**
   * Sample a smooth curve through some points every metre.
   * @returns {Array<{x: number, z: number, normalX: number, normalZ: number}>} The samples, each with the unit normal towards the
   *   right bank looking downstream.
   */
  function sampleLine(line) {
    const curve = new THREE.CatmullRomCurve3(
      line.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      "centripetal",
    );
    curve.arcLengthDivisions = Math.max(curve.arcLengthDivisions, line.length * 10);
    const length = Math.floor(curve.getLength());
    const points = curve.getSpacedPoints(length);
    return points.map(({ x, z }, i) => {
      const before = points[Math.max(0, i - 4)];
      const after = points[Math.min(length, i + 4)];
      const run = Math.hypot(after.x - before.x, after.z - before.z);
      return { x, z, normalX: -(after.z - before.z) / run, normalZ: (after.x - before.x) / run };
    });
  }

  /** Metres downstream along the centre line at which it first reaches a map z. It runs steadily north as far as any z that is asked for. */
  function distanceDownstream(z) {
    const index = centre.findIndex((point) => point.z <= z);
    return index < 0 ? centre.length - 1 : index;
  }

  /**
   * Metres of open water around a point, counting the posts outside the barge lock and the boat test moorings as banks.
   * The moorings are only measured nearby, being slow to search.
   */
  function openWater(x, z) {
    const clear = Math.min(world.clearance(x, z), world.lockPostRoom(x, z));
    const isByMoorings = x < -520 && z < -350 && z > -510;
    return isByMoorings ? Math.min(clear, world.testReachRoom(x, z).distance) : clear;
  }

  /**
   * Find the least water to spare around a hull, as a rounded bar tested at points along it.
   * @returns {number} Metres beyond the bank margin, negative where the hull is too close.
   */
  function hullSlack(x, z, heading, { halfLength, halfWidth, bankMargin = HULL_BANK_MARGIN }) {
    const half = halfLength - halfWidth;
    let slack = Infinity;
    for (let along = -1; along <= 1; along += 0.5)
      slack = Math.min(
        slack,
        openWater(x + Math.sin(heading) * half * along, z + Math.cos(heading) * half * along),
      );
    return slack - halfWidth - bankMargin;
  }

  /**
   * Find how far a hull can move sideways from a pose while staying clear of the banks.
   * @param {number} side 1 for starboard, -1 for port.
   * @returns {number} Metres it can move; negative if it has to move the other way to be clear at all.
   */
  function hullReach(x, z, heading, side, kind) {
    const directionX = -Math.cos(heading) * side;
    const directionZ = Math.sin(heading) * side;
    const slackAt = (shift) =>
      hullSlack(x + directionX * shift, z + directionZ * shift, heading, kind);
    let shift = 0;
    let slack = slackAt(shift);
    if (slack < 0) {
      while (slack < 0 && shift > -MAX_SHIFT) {
        shift -= Math.max(BANK_PROBE_STEP, -slack);
        slack = slackAt(shift);
      }
      return shift;
    }
    while (slack >= BANK_PROBE_STEP / 2 && shift < MAX_SHIFT) {
      shift += slack;
      slack = slackAt(shift);
    }
    return Math.min(shift, MAX_SHIFT);
  }

  /** Take the least value within a window either side of each entry. */
  const windowedMinimum = (values, span, isLoop) =>
    values.map((value, i) => {
      let least = value;
      for (let k = -span; k <= span; k++) {
        const j = i + k;
        const index = isLoop ? (j + values.length) % values.length : clamp(j, 0, values.length - 1);
        least = Math.min(least, values[index]);
      }
      return least;
    });

  /** Average the values within a window either side of each entry. */
  const windowedMean = (values, span) =>
    values.map((_, i) => {
      let total = 0;
      for (let k = -span; k <= span; k++) total += values[clamp(i + k, 0, values.length - 1)];
      return total / (span * 2 + 1);
    });

  /** Distance from mid-channel to each bank at every metre of the reach, smoothed, for craft that hug it. */
  function measureBanks(side) {
    const reaches = centre.map(({ x, z, normalX, normalZ }) => {
      let reach = 0;
      while (
        reach < 60 &&
        openWater(
          x + normalX * side * (reach + BANK_PROBE_STEP),
          z + normalZ * side * (reach + BANK_PROBE_STEP),
        ) >= BANK_MARGIN
      )
        reach += BANK_PROBE_STEP;
      return reach;
    });
    return windowedMean(windowedMinimum(reaches, 22, false), 18);
  }

  /** List [s, n] points along a lane between two distances downstream, in either direction. */
  function lane(from, to, offsetAt) {
    const count = Math.ceil(Math.abs(to - from));
    return Array.from({ length: count + 1 }, (_, i) => {
      const s = lerp(from, to, i / count);
      return [s, offsetAt(s)];
    });
  }

  /**
   * List [s, n] points round a half turn to port from one lane to the other.
   * @param {number} s Metres downstream where the turn starts and ends.
   * @param {number} from Offset of the lane left.
   * @param {number} to Offset of the lane joined.
   * @param {number} bulge 1 to swing round beyond s downstream, -1 to swing round upstream of it.
   */
  function halfTurn(s, from, to, bulge) {
    const radius = Math.abs(to - from) / 2;
    const count = Math.ceil(Math.PI * radius * 2);
    return Array.from({ length: count - 1 }, (_, i) => {
      const angle = (Math.PI * (i + 1)) / count;
      return [
        s + bulge * radius * Math.sin(angle),
        (from + to) / 2 + ((from - to) / 2) * Math.cos(angle),
      ];
    });
  }

  /** Map position of a point given as metres downstream and metres off the centre line. */
  function toMap([s, n]) {
    const i = clamp(Math.floor(s), 0, centre.length - 2);
    const t = s - i;
    const here = centre[i];
    const next = centre[i + 1];
    return [lerp(here.x, next.x, t) + here.normalX * n, lerp(here.z, next.z, t) + here.normalZ * n];
  }

  /** Space points evenly, about a metre apart, along a polyline. */
  function resample(points, isLoop) {
    const line = isLoop ? [...points, points[0]] : points;
    const along = [0];
    for (let i = 1; i < line.length; i++)
      along.push(
        along[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]),
      );
    const total = along[along.length - 1];
    const count = Math.round(total) + (isLoop ? 0 : 1);
    const step = total / (isLoop ? count : count - 1);
    let segment = 1;
    return {
      step,
      points: Array.from({ length: count }, (_, i) => {
        const at = i * step;
        while (segment < line.length - 1 && along[segment] < at) segment++;
        const t = clamp(
          (at - along[segment - 1]) / (along[segment] - along[segment - 1] || 1),
          0,
          1,
        );
        return [
          lerp(line[segment - 1][0], line[segment][0], t),
          lerp(line[segment - 1][1], line[segment][1], t),
        ];
      }),
    };
  }

  /**
   * Prepare a route for a kind of craft.
   * @param {Array<number[]>} upstream Map points as [x, z]: for laps or a turn, from the downstream end,
   *   through the turn upstream, back to the downstream end, where visiting craft leave the scene.
   * @param {Array<number[]>} turnBack Points of the downstream turn that closes the route into laps; empty
   *   for a single visit.
   * @param {object} kind Handling of the craft, from createRiverTraffic.
   * @returns {object} Evenly spaced positions, headings, how far the craft may move to either side of each,
   *   and the speed it may carry there.
   */
  function createRoute(upstream, turnBack, kind) {
    const isLoop = turnBack.length > 0;
    const { points, step } = resample([...upstream, ...turnBack], isLoop);
    const count = points.length;
    const wrap = (i) => (isLoop ? (i + count) % count : clamp(i, 0, count - 1));
    const headings = points.map((_, i) => {
      const before = points[wrap(i - 2)];
      const after = points[wrap(i + 2)];
      return Math.atan2(after[0] - before[0], after[1] - before[1]);
    });
    const sideLimits = (side) => {
      const reaches = windowedMinimum(
        points.map(([x, z], k) =>
          k % REACH_INTERVAL ? Infinity : hullReach(x, z, headings[k], side, kind),
        ),
        6,
        isLoop,
      );
      for (let pass = 0; pass < 2; pass++)
        for (let k = count - 1; k >= 0; k--)
          reaches[k] = Math.min(reaches[k], reaches[wrap(k + 1)] + SHIFT_SLOPE * 0.8 * step);
      return reaches;
    };
    const speeds = headings.map((_, i) => {
      const turn = Math.abs(wrapAngle(headings[wrap(i + 3)] - headings[wrap(i - 3)])) / (6 * step);
      return Math.min(kind.cruise, kind.turnRate / (turn || 1e-6));
    });
    for (let pass = 0; pass < 2; pass++)
      for (let i = count - 1; i >= 0; i--)
        speeds[i] = Math.min(
          speeds[i],
          Math.sqrt(speeds[wrap(i + 1)] ** 2 + kind.acceleration * 2 * step),
        );
    return {
      isLoop,
      step,
      count,
      length: count * step,
      x: Float32Array.from(points, (p) => p[0]),
      z: Float32Array.from(points, (p) => p[1]),
      heading: Float32Array.from(headings),
      starboard: Float32Array.from(sideLimits(1)),
      port: Float32Array.from(sideLimits(-1), (reach) => -reach),
      speed: Float32Array.from(speeds),
    };
  }

  /** Lay out the laps of a rowing boat, or of anything keeping station on one. */
  function rowing(name, kind) {
    const { offset, upstreamZ, downstreamZ } = ROWING[name];
    const top = distanceDownstream(upstreamZ);
    const bottom = distanceDownstream(downstreamZ);
    return createRoute(
      [
        ...lane(bottom, top, () => -offset),
        ...halfTurn(top, -offset, offset, -1),
        ...lane(top, bottom, () => offset),
      ].map(toMap),
      halfTurn(bottom, offset, -offset, 1).map(toMap),
      kind,
    );
  }

  /** Lay out a paddle up one bank and back along it: side is 1 for the right bank looking downstream, -1 for the left. */
  function paddling(side, kind) {
    const banks = measureBanks(side);
    const insetOffset = (inset) => (s) =>
      side * (banks[clamp(Math.round(s), 0, banks.length - 1)] - inset);
    const upOffset = insetOffset(side < 0 ? PADDLING.nearInset : PADDLING.farInset);
    const downOffset = insetOffset(side < 0 ? PADDLING.farInset : PADDLING.nearInset);
    const top = distanceDownstream(PADDLING.upstreamZ);
    const bottom = downstreamEnd;
    return createRoute(
      [
        ...lane(bottom, top, upOffset),
        ...halfTurn(top, upOffset(top), downOffset(top), -1),
        ...lane(top, bottom, downOffset),
      ].map(toMap),
      [],
      kind,
    );
  }

  /** Lay out the passenger boat's visit: up the reach, swinging wide to turn in the wide water, and back. */
  function turning(kind) {
    const { z, radius, lane: offset, swing } = BELLE_TURN;
    const top = distanceDownstream(z);
    const bottom = downstreamEnd;
    const widen = (side) => (s) => side * lerp(radius, offset, smoothstep(top, top + swing, s));
    return createRoute(
      [
        ...lane(bottom, top, widen(-1)),
        ...halfTurn(top, -radius, radius, -1),
        ...lane(top, bottom, widen(1)),
      ].map(toMap),
      [],
      kind,
    );
  }

  /** List map points along the cubic curve with the given ends and control points. */
  function curvePoints(...controls) {
    const curve = new THREE.CubicBezierCurve(...controls.map(([x, z]) => new THREE.Vector2(x, z)));
    return curve.getSpacedPoints(Math.ceil(curve.getLength())).map(({ x, y }) => [x, y]);
  }

  /**
   * Lay out the passenger boat's way between the downstream edge and her berth in the barge lock.
   * @param {boolean} isInbound True to come up the reach into the lock, false to come out and go back down.
   * @param {object} kind Her handling, from createRiverTraffic.
   * @returns {object} A route on which she cannot step aside near the lock, and slows right down there. Inbound, waitAt
   *   is how far along it she waits if the lifeboat is in the lock. Its crossing is the stretch, as distances along it, between
   *   her lane and the lock gates, where she cuts across the way of other craft.
   */
  function lock(isInbound, kind) {
    const {
      tidalGate,
      innerGate,
      berth,
      lineUp,
      waiting,
      joinZ,
      lane: offset,
      sway,
      speed,
      creep,
    } = LOCK;
    const length = Math.hypot(innerGate[0] - tidalGate[0], innerGate[1] - tidalGate[1]);
    const axis = [(innerGate[0] - tidalGate[0]) / length, (innerGate[1] - tidalGate[1]) / length];
    const onAxis = (into) => [tidalGate[0] + axis[0] * into, tidalGate[1] + axis[1] * into];
    const n = isInbound ? -offset : offset;
    const join = distanceDownstream(joinZ);
    const laneStart = toMap([join, n]);
    const laneAhead = toMap([join - 1, n]);
    const lined = onAxis(-lineUp);
    const handle = Math.hypot(lined[0] - laneStart[0], lined[1] - laneStart[1]) / 3;
    const approach = [
      ...lane(downstreamEnd, join + 1, () => n).map(toMap),
      ...curvePoints(
        laneStart,
        [
          laneStart[0] + (laneAhead[0] - laneStart[0]) * handle,
          laneStart[1] + (laneAhead[1] - laneStart[1]) * handle,
        ],
        onAxis(-lineUp - handle),
        lined,
      ),
      onAxis(berth),
    ];
    const route = createRoute(isInbound ? approach : approach.reverse(), [], kind);
    const straight = lineUp + berth;
    for (let i = 0; i < route.count; i++) {
      const fromBerth = isInbound ? route.length - route.step - i * route.step : i * route.step;
      const most = clamp((fromBerth - straight) * SHIFT_SLOPE * 0.8, 0, sway);
      route.starboard[i] = clamp(route.starboard[i], 0, most);
      route.port[i] = clamp(route.port[i], -most, 0);
      if (fromBerth < straight)
        route.speed[i] = Math.min(speed, Math.sqrt(creep ** 2 + kind.braking * 0.4 * fromBerth));
    }
    for (let i = route.count - 2; i >= 0; i--)
      route.speed[i] = Math.min(
        route.speed[i],
        Math.sqrt(route.speed[i + 1] ** 2 + kind.acceleration * 2 * route.step),
      );
    const laneLength = downstreamEnd - join;
    route.crossing = isInbound
      ? [laneLength, route.length - route.step - berth]
      : [berth, route.length - laneLength];
    route.isDock = isInbound;
    route.waitAt = isInbound ? route.length - route.step - berth - waiting : Infinity;
    return route;
  }

  /**
   * Find the part of a visit's route upstream of where craft usually come and go. The rest is only for when the lifeboat is about there.
   * @returns {{from: number, to: number}} Where it starts and ends, in metres along the route.
   */
  function usualStretch({ count, length, step, z }) {
    if (downstreamEnd < centre.length - 1) return { from: 0, to: length };
    let [first, last] = [0, count - 1];
    while (z[first] < USUAL_END_Z) first++;
    while (z[last] < USUAL_END_Z) last--;
    return { from: first * step, to: last < count - 1 ? last * step : length };
  }

  return { MAX_SHIFT, SHIFT_SLOPE, rowing, paddling, turning, lock, usualStretch };
};
