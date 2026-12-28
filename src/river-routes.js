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
 *   functions that lay out routes: rowing(name, kind) for laps, clubPaddle(kind) for the canoe club's training loop,
 *   paddling(side, kind) for a paddle along one bank,
 *   turning(kind) for a visit up the reach and back, lock(isInbound, kind) for one that starts or ends in the lock, and
 *   ferry(isOutward, kind) for Hammerton's Ferry's crossing and pottering(plan, kind) for a paddle about the slipway by Ham House's
 *   car park, either of them null if the river stops short of there;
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
  /** Metres from a narrow place within which craft keep to the middle, and beyond which they are back in their lanes. */
  const NARROWS = { within: 20, beyond: 70 };
  const ROWING = {
    eight: { offset: 12, upstreamZ: -215, downstreamZ: -785 },
    scull: { offset: 19.5, upstreamZ: -255, downstreamZ: -705 },
    riverLane: { offset: 12, upstreamZ: -2020, downstreamZ: -2130 },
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
  /**
   * Hammerton's Ferry's crossings from the Twickenham landing to the Ham one (outward) and back, as [x, z] points between those of
   * WeirPool.FERRY_LANDINGS. It faces upstream at both. Going out it turns down the river as it leaves, and up again to come in; coming
   * back it first goes astern from the bank. In metres: how near a landing it can no longer step aside, the most that it steps aside
   * further out, and the room that others leave about it when it lies at one; and its slowest speed in m/s, as it comes to rest or
   * changes from astern to ahead.
   */
  const FERRY = {
    outward: [
      [377.1, -1877.7],
      [373, -1874.1],
      [371.4, -1867.3],
      [376.1, -1860.9],
      [386, -1856],
      [410, -1850.5],
      [438, -1844.5],
      [460, -1841.5],
      [470, -1840.4],
      [475.3, -1836.9],
      [471.8, -1833.2],
      [465.9, -1829.85],
    ],
    astern: [
      [465.4, -1829.7],
      [470.2, -1832.4],
      [475.2, -1835.2],
    ],
    inward: [
      [470.5, -1834.6],
      [464, -1836.3],
      [455, -1841],
      [435, -1853.5],
      [412, -1868.5],
      [402, -1875],
      [394, -1879.5],
      [387.6, -1880.95],
    ],
    straight: 22,
    sway: 9,
    berthRoom: 1,
    creep: 0.15,
  };
  /**
   * Paddling about the slipway by Ham House's car park: where the middle of the craft nearest the bank lies on the slipway's foot, facing
   * down the river; and in metres: how far those who go from there back away up the river, and how much further for each metre nearer the
   * bank, so as to come out past the quay; how far apart along the river leaving the lanes and joining them is spread; the insets from the
   * edge of the bank's shallows of the lanes down and up the river, how much further out the first is past the slipway and over what
   * distance, and how near the slipway they no longer step aside for others; and the slowest speed in m/s.
   */
  const POTTERING = {
    slip: [110.4, -1743],
    backing: { least: 6.5, more: 0.95, outermost: 5.1 },
    spread: { leaving: 15, joining: 17 },
    lanes: { down: 4.5, up: 11 },
    pastSlip: { further: 0.5, before: 18, after: 34 },
    straight: 6,
    creep: 0.15,
  };
  /** Where the ferry crosses, if the river goes on that far. */
  const ferryLandings = reaches.find("ham-house")?.map && WeirPool.FERRY_LANDINGS;

  const BANK_SMOOTH_MARGIN = 40;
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
   * Metres of open water around a point, counting quays, the posts outside the barge lock, the boat test moorings and the ferry's
   * landings as banks. The moorings are only measured nearby, being slow to search.
   */
  function openWater(x, z) {
    const clear = Math.min(
      world.clearance(x, z),
      world.lockPostRoom(x, z),
      ferryBerthRoom(x, z),
      world.quayRoom(x, z),
    );
    const isByMoorings = x < -520 && z < -350 && z > -510;
    return isByMoorings ? Math.min(clear, world.testReachRoom(x, z).distance) : clear;
  }

  /** Metres from a point to where the ferry would lie at the nearer of its landings, so that others pass outside it. */
  function ferryBerthRoom(x, z) {
    if (!ferryLandings || x < 300 || x > 540) return Infinity;
    const { halfLength, halfWidth } = WeirPool.HAMMERTONS_FERRY;
    const half = halfLength - halfWidth;
    const { twickenham, ham } = ferryLandings;
    return (
      Math.min(
        ...[twickenham, ham].map((berth) => {
          const [dx, dz] = [Math.sin(berth.heading) * half, Math.cos(berth.heading) * half];
          return util.distanceToPolyline(x, z, [
            [berth.x - dx, berth.z - dz],
            [berth.x + dx, berth.z + dz],
          ]);
        }),
      ) -
      halfWidth -
      FERRY.berthRoom
    );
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

  /** Find the furthest metre along centre within the contiguous prefix of ready reaches (never probing unloaded reaches). */
  function readyDownstreamEnd() {
    let last = 0;
    for (let i = 0; i <= downstreamEnd; i++) {
      const reach = reaches.at(centre[i].x, centre[i].z);
      if (reach && !world.isReachReady(reach.id)) break;
      last = i;
    }
    return last;
  }

  /** Distance from mid-channel to each bank along [from, to] (with smoothing margin), independent of upstream reaches. */
  function measureBanksRange(side, from, to) {
    const lo = clamp(Math.floor(from) - BANK_SMOOTH_MARGIN, 0, downstreamEnd);
    const hi = clamp(Math.ceil(to) + BANK_SMOOTH_MARGIN, lo, downstreamEnd);
    const probed = centre.slice(lo, hi + 1).map(({ x, z, normalX, normalZ }) => {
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
    const smoothed = windowedMean(windowedMinimum(probed, 22, false), 18);
    return (s) => smoothed[clamp(Math.round(s) - lo, 0, smoothed.length - 1)];
  }

  /** Distance from mid-channel to each bank at every metre up to end, smoothed, for craft that hug it. */
  function measureBanks(side, end = readyDownstreamEnd()) {
    const probed = centre.slice(0, end + 1).map(({ x, z, normalX, normalZ }) => {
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
    return windowedMean(windowedMinimum(probed, 22, false), 18);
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
   * @param {number} [asternRun] Metres from the start of a single visit that the craft goes backwards.
   * @returns {object} Evenly spaced positions, headings, how far the craft may move to either side of each,
   *   and the speed it may carry there.
   */
  function createRoute(upstream, turnBack, kind, asternRun = 0) {
    const isLoop = turnBack.length > 0;
    const { points, step } = resample([...upstream, ...turnBack], isLoop);
    const count = points.length;
    const wrap = (i) => (isLoop ? (i + count) % count : clamp(i, 0, count - 1));
    const turnAt = Math.round(asternRun / step);
    const headings = points.map((_, i) => {
      const isAstern = i < turnAt;
      const before = points[isAstern ? wrap(i - 2) : Math.max(wrap(i - 2), isLoop ? 0 : turnAt)];
      const after = points[isAstern ? Math.min(i + 2, turnAt) : wrap(i + 2)];
      return isAstern
        ? Math.atan2(before[0] - after[0], before[1] - after[1])
        : Math.atan2(after[0] - before[0], after[1] - before[1]);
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
    return laps(
      upstreamZ,
      downstreamZ,
      () => -offset,
      () => offset,
      kind,
    );
  }

  /** Lay out a loop from Richmond Canoe Club to the upstream end of Petersham Meadows and back. */
  function clubPaddle(kind) {
    const clubZ = -2680;
    const club = distanceDownstream(clubZ);
    const leavePontoon = (s) => lerp(-5, 12, smoothstep(club - 115, club, s));
    const returnToPontoon = (s) => lerp(10, 20, smoothstep(club - 42, club, s));
    return laps(-2110, clubZ, leavePontoon, returnToPontoon, kind);
  }

  /** Join a pair of lanes with turns at each end to make a continuous lap. */
  function laps(upstreamZ, downstreamZ, upstreamOffset, downstreamOffset, kind) {
    const top = distanceDownstream(upstreamZ);
    const bottom = distanceDownstream(downstreamZ);
    return createRoute(
      [
        ...lane(bottom, top, upstreamOffset),
        ...halfTurn(top, upstreamOffset(top), downstreamOffset(top), -1),
        ...lane(top, bottom, downstreamOffset),
      ].map(toMap),
      halfTurn(bottom, downstreamOffset(bottom), upstreamOffset(bottom), 1).map(toMap),
      kind,
    );
  }

  /** Lay out a paddle up one bank and back along it: side is 1 for the right bank looking downstream, -1 for the left. */
  function paddling(side, kind) {
    const bottom = readyDownstreamEnd();
    const banks = measureBanks(side, bottom);
    const insetOffset = (inset) => (s) =>
      side * (banks[clamp(Math.round(s), 0, banks.length - 1)] - inset);
    const upOffset = insetOffset(side < 0 ? PADDLING.nearInset : PADDLING.farInset);
    const downOffset = insetOffset(side < 0 ? PADDLING.farInset : PADDLING.nearInset);
    const top = distanceDownstream(PADDLING.upstreamZ);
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
    const bottom = readyDownstreamEnd();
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

  /** Share of her lane's offset that the passenger boat keeps at a distance downstream: none near where a reach says it narrows. */
  function laneShare(s) {
    const { x, z } = centre[clamp(Math.round(s), 0, centre.length - 1)];
    return reaches
      .all()
      .flatMap(({ narrows }) => narrows ?? [])
      .reduce(
        (share, [atX, atZ]) =>
          Math.min(share, smoothstep(NARROWS.within, NARROWS.beyond, Math.hypot(x - atX, z - atZ))),
        1,
      );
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
      ...lane(readyDownstreamEnd(), join + 1, (s) => n * laneShare(s)).map(toMap),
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
   * Lay out one of the ferry's crossings. The further it is from a landing, the further it may step aside for others.
   * @param {boolean} isOutward True from the Twickenham landing to the Ham one, false to come back.
   * @param {object} kind Its handling, from createRiverTraffic.
   * @returns {object|null} The route, which starts and ends exactly at the landings; or null if the river stops short of there.
   */
  function ferry(isOutward, kind) {
    if (!ferryLandings) return null;
    const [twickenham, ham] = [ferryLandings.twickenham, ferryLandings.ham].map(({ x, z }) => [
      x,
      z,
    ]);
    const { outward, astern, inward, straight, sway, creep } = FERRY;
    const along = (line) => sampleLine(line).map(({ x, z }) => [x, z]);
    const back = isOutward ? [] : along([ham, ...astern]);
    const ahead = along(
      isOutward
        ? [twickenham, ...outward, ham]
        : [astern[astern.length - 1], ...inward, twickenham],
    );
    const lengthOf = (line) =>
      line.reduce(
        (sum, [x, z], i) => sum + (i && Math.hypot(x - line[i - 1][0], z - line[i - 1][1])),
        0,
      );
    const asternRun = lengthOf(back);
    const route = createRoute([...back.slice(0, -1), ...ahead], [], kind, asternRun);
    return berthed(route, asternRun, { straight, sway, creep }, kind);
  }

  /**
   * Fit a route to start and end at rest at a berth, having perhaps gone astern at first. The further it is from there, the further the
   * craft may step aside for others.
   * @param {object} route From createRoute. It is changed.
   * @param {number} asternRun Metres that it goes astern.
   * @param {{straight: number, sway: number, creep: number}} limits How near a berth it cannot step aside and the most that it does further
   *   off, in metres, and its slowest speed in m/s.
   * @param {object} kind Handling of the craft, from createRiverTraffic.
   * @returns {object} The route.
   */
  function berthed(route, asternRun, { straight, sway, creep }, kind) {
    route.asternRun = asternRun;
    const end = (route.count - 1) * route.step;
    for (let i = 0; i < route.count; i++) {
      const at = i * route.step;
      const fromLanding = Math.min(at - asternRun, end - at);
      const most = clamp((fromLanding - straight) * SHIFT_SLOPE * 0.8, 0, sway);
      route.starboard[i] = clamp(route.starboard[i], 0, most);
      route.port[i] = clamp(route.port[i], -most, 0);
      const toStop =
        at < asternRun ? Math.min(at, asternRun - at) : Math.min(at - asternRun, end - at);
      route.speed[i] = Math.min(
        route.speed[i],
        Math.sqrt(creep ** 2 + kind.braking * 0.8 * toStop),
      );
    }
    return route;
  }

  /**
   * Lay out a paddle from the slipway by Ham House's car park: down the river close to the bank, back up further out past the slipway, and
   * down to it again. It starts by backing up the river from beside any others there, and swings out past the quay.
   * @param {{berth: number, down: number, up: number}} plan Metres out from the craft nearest the bank to where it starts and ends, and the x of the furthest that it goes down and up the river.
   * @param {object} kind Handling of the craft, from createRiverTraffic.
   * @returns {object|null} The route, or null if the river stops short of there.
   */
  function pottering({ berth, down, up }, kind) {
    if (!ferryLandings) return null;
    const { slip, backing, spread, lanes, pastSlip, straight, creep } = POTTERING;
    const start = centre.findIndex(({ x, z }) => z < -1500 && x >= 0);
    const distanceTo = (x) => start + centre.slice(start).findIndex((point) => point.x >= x);
    const slipAt = distanceTo(slip[0]);
    const [bottom, top] = [distanceTo(down), distanceTo(up)];
    const from = [slip[0], slip[1] - berth];
    const back = backing.least + (backing.outermost - berth) * backing.more;
    const away = [from[0] - back, from[1]];
    const swing = [0, 0.35, 0.7, 1].map((share) => [from[0] - back * share, from[1]]);
    const lead = distanceTo(away[0]) + spread.leaving;
    const home = distanceTo(from[0]) - spread.joining;
    const bankAt = measureBanksRange(
      1,
      Math.min(lead, top, bottom, home),
      Math.max(lead, top, bottom, home),
    );
    const near = (s) =>
      smoothstep(slipAt - pastSlip.after, slipAt - pastSlip.before, s) *
      (1 - smoothstep(slipAt + pastSlip.before, slipAt + pastSlip.after, s));
    const offset = (inset) => (s) => bankAt(s) - inset - near(s) * pastSlip.further;
    const [downOffset, upOffset] = [offset(lanes.down), offset(lanes.up)];
    const asternLine = sampleLine(swing).map(({ x, z }) => [x, z]);
    const laps = [
      ...lane(lead, bottom, downOffset),
      ...halfTurn(bottom, downOffset(bottom), upOffset(bottom), 1),
      ...lane(bottom, top, upOffset),
      ...halfTurn(top, upOffset(top), downOffset(top), -1),
      ...lane(top, home, downOffset),
    ].map(toMap);
    const [leaving, joining] = [laps[0], laps[laps.length - 1]];
    const ahead = [
      ...curvePoints(away, [away[0] + 5, away[1]], [leaving[0] - 6, leaving[1]], leaving),
      ...laps.slice(1, -1),
      ...curvePoints(joining, [joining[0] + 5, joining[1]], [from[0] - 7, from[1]], from),
    ];
    const asternRun = asternLine.reduce(
      (sum, [x, z], i) =>
        sum + (i && Math.hypot(x - asternLine[i - 1][0], z - asternLine[i - 1][1])),
      0,
    );
    const route = createRoute([...asternLine.slice(0, -1), ...ahead], [], kind, asternRun);
    return berthed(route, asternRun, { straight, sway: kind.sway, creep }, kind);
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

  return {
    MAX_SHIFT,
    SHIFT_SLOPE,
    rowing,
    clubPaddle,
    paddling,
    turning,
    lock,
    ferry,
    pottering,
    usualStretch,
  };
};
