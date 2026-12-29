/*
 * The other craft below the locks: their visits (the passenger boat's into the barge lock), giving way, and
 * riding the lifeboat's wash. "Shift" is metres to starboard of a craft's route, which is always out of the way.
 */

/**
 * Create the other craft.
 * @param {object} fleet Their models, each with a root object and an animate function; any left out do not appear.
 * @param {object} [fleet.eight] The eight.
 * @param {object} [fleet.scull] The single scull.
 * @param {object} [fleet.coach] The coach's launch, which follows the eight.
 * @param {{eight: object, coach: object}} [fleet.riverLane] River Lane's eight and its coach launch.
 * @param {object[]} [fleet.clubKayaks] Racing singles from Richmond Canoe Club.
 * @param {object[]} [fleet.paddleboarders] Up to two paddleboarders.
 * @param {object} [fleet.belle] The passenger boat.
 * @param {object} [fleet.ferry] Hammerton's Ferry, which also has setCrewed(isCrewed). It is left out if the river stops short of there.
 * @param {object} [fleet.locals] Those who paddle about the slipway by Ham House's car park, up to two of each: paddleboarders and
 *   kayaks. They too are left out if the river stops short of there.
 * @param {object} [options] Settings.
 * @param {() => number} [options.random] Source of random numbers from 0 to 1, for repeatable tests.
 * @param {() => number} [options.localRandom] The same for the locals alone, so that they leave the others' chances as they are.
 * @returns {{group: THREE.Group, update: Function, craft: object[]}} The models to add to the scene, a function to call
 *   each frame, and the live state of every craft: name, x, z, heading, speed, size, hulls, wash and isPresent.
 */
WeirPool.createRiverTraffic = (
  fleet,
  { random = Math.random, localRandom = WeirPool.util.seededRandom(1610) } = {},
) => {
  const { world, util, lockContact, riverFlow } = WeirPool;
  const { clamp, lerp, smoothstep, wrapAngle } = util;
  const { LIFEBOAT, gapBetween } = WeirPool.hulls;
  const routes = WeirPool.createRiverRoutes();
  const { MAX_SHIFT, SHIFT_SLOPE } = routes;

  const SPAWN_CLEARANCE = 150;
  /**
   * Coming and going part of the way down a visit's route, when the lifeboat is not near enough to follow, in metres: the
   * spacing of the places to appear at, and how far off the lifeboat has to be.
   */
  const MIDWAY = { spacing: 120, clearance: 250 };
  const PLAN_INTERVAL = 0.2;
  const PREDICTION_SECONDS = 8;
  const PATH_SAMPLE = 3;
  const SHIFT_SLOPE_RATE = 0.03;
  const PATIENCE_SECONDS = 4;
  const CRAB_SPEED = 0.3;
  const LOWER_RANK_LOOK = 12;
  const SLOW_CRAFT = 2;
  const SQUEEZE_MARGIN = 0.15;
  const LIFEBOAT_MARGIN = 4;
  const CRAFT_MARGIN = 1.2;
  const TOUCHING_MARGIN = 0.6;
  const CAUTION_DISTANCE = 45;
  const STOP_DISTANCE = 16;
  const CAUTION_EASE = 0.45;
  const LYING_STILL_SPEED = 1;
  const BIG_VESSEL_AWARENESS = 70;
  /**
   * Waiting for the passenger boat to cross to or from the lock, in metres: how far off the crossing she is when others start
   * to wait, how near it they have to be to look, the spacing of the places checked along it, and the water left beside it,
   * how much clear way is little
   * enough to keep still for instead of moving over, and the seconds she may be held up before they stop waiting.
   */
  const CROSSING = { notice: 110, nearby: 60, spacing: 5, margin: 3, hold: 15, patience: 6 };
  const HURRY = 1.25;
  const CANDIDATE_OFFSETS = [0, 4, -4, 8, -8, 13, -13, 19, -19, 26, -26];

  /** Bumps from the lifeboat: the fastest drift in m/s, how quickly it dies away, and how hard it has to be to rock a craft. */
  const MAX_DRIFT = 1.2;
  const DRIFT_FADE = 1.4;
  const BUMP_WOBBLE = { from: 0.2, perSpeed: 0.35 };
  const OARS_WOBBLE = 0.5;

  const TRACK_INTERVAL = 0.25;
  const TRACK_SAMPLES = 100;
  const WASH_SPREAD_SPEED = 2.6;
  const WASH_PACKET_SECONDS = 1.6;
  const WASH_FADE_DISTANCE = 12;
  const JUMP_DISTANCE = 4;
  const JUMP_SPEED = 25;
  const KNEEL_ABOVE = 0.4;
  const STAND_BELOW = 0.18;
  const KNEEL_SECONDS = 4;

  /** Seconds before the first visit, and between the end of one visit and the next, as [least, most]. */
  const VISITS = {
    paddleboarders: { first: [20, 120], gap: [360, 720] },
    belle: { first: [1, 4], gap: [540, 960] },
  };

  /**
   * Hammerton's Ferry: seconds that it waits at each landing, as [least, most]; the water in metres that it needs from others to set off,
   * for the lifeboat and the passenger boat under way, and for anything else; how far ahead it judges that in seconds, and how often; and
   * after how long it sets off and goes round whatever lies still in its way.
   */
  const FERRY = {
    dwell: { twickenham: [35, 80], ham: [25, 55] },
    margins: { big: 11, other: 4 },
    foresight: 70,
    lookInterval: 1,
    patience: 60,
  };

  /**
   * The locals who paddle about the slipway by Ham House's car park: where each starts and how far it goes, for the routes; seconds that
   * they rest at the slipway between paddles, that they stay ashore, and between looks for a chance to be afloat again unseen; metres that
   * those afloat when the game begins must be from the lifeboat, and how many places to try for each then; metres from the start and the end of
   * another's route, and from the lifeboat, within which nobody else sets off; and the share of paddles after which they go ashore.
   */
  const LOCALS = {
    plans: {
      paddleboarders: [
        { berth: 1.7, down: 205, up: 72 },
        { berth: 5.1, down: 160, up: 88 },
      ],
      kayaks: [
        { berth: 0, down: 290, up: 60 },
        { berth: 3.4, down: 240, up: 78 },
      ],
    },
    rest: [25, 90],
    ashore: [120, 400],
    lookInterval: 1,
    firstClearance: 20,
    firstLooks: 40,
    turns: { leaving: 16, comingIn: 38, lifeboat: 14 },
    leaving: 0.5,
  };

  const COACH_STATION = { lag: 14, shift: -7.5 };
  const PARTNER_STATION = { lag: 7, shift: 0 };
  const CLUB_SPACING = 14;
  const CLUB_HEAD_START = 430;
  const RIVER_LANE_START = 65;
  const regionalRandom = util.seededRandom(1728);
  /** Whether the passenger boat ends her visit in the barge lock, or else turns below it and goes back. */
  const BELLE_ENTERS_LOCK = true;
  const REVERSE_VISIT_CHANCE = 0.4;
  /** Seconds that the passenger boat waits to start from one end of her route, while it is in view or in use, before trying the other. */
  const START_PATIENCE = 20;
  /**
   * Sharing the barge lock with the lifeboat, in metres: how near its gates the lifeboat counts as being in it, how near
   * keeps the passenger boat from appearing there, and how far past her waiting place she may be without backing out; and
   * how fast she backs, in m/s.
   */
  const LOCK_SHARING = { gates: 8, appearing: 60, slack: 2, astern: 0.8 };
  const APPEAR_HOLD = 8;
  const UNSEEN_DWELL = 5;
  /** Metres along its route at which the ferry counts as having left a landing, where it lies at none. */
  const LEFT_LANDING = 0.01;
  const NOTICED_NEARBY = 40;
  /** Metres from the camera beyond which a craft coming or going would not be noticed. */
  const LOST_FROM_SIGHT = 700;
  const STUCK_SECONDS = 30;
  const PATIENT_SECONDS = 60;
  const BACKING_SECONDS = 12;

  /**
   * Handling of each kind of craft: size in metres (half width includes oars or paddle), speeds in m/s,
   * rates of change in m/s², turn rate in rad/s, and how far it looks ahead. Roll, pitch and bob are the
   * most that full wash moves it. Hulls are the solid parts, as rounded bars so far ahead of the middle, with the
   * reach of any oars beyond them. The bank margin is the water kept to the banks in metres, more for a long boat
   * whose ends swing wide in a turn. Yielding is the share of a bump's speed that it takes up by drifting aside.
   */
  const KINDS = {
    eight: {
      hulls: [{ halfLength: 8.8, halfWidth: 0.35, oarReach: 3 }],
      yielding: 0.4,
      bankMargin: 2.2,
      halfLength: 9,
      halfWidth: 3.8,
      cruise: 4.5,
      acceleration: 0.35,
      braking: 0.9,
      turnRate: 0.12,
      lookAhead: 55,
      sway: 6,
      isRower: true,
      roll: 0.05,
      pitch: 0.012,
      bob: 0.07,
      period: 2.6,
    },
    scull: {
      hulls: [{ halfLength: 4.05, halfWidth: 0.25, oarReach: 2.2 }],
      yielding: 0.8,
      halfLength: 4.1,
      halfWidth: 2.8,
      cruise: 3.5,
      acceleration: 0.4,
      braking: 0.9,
      turnRate: 0.25,
      lookAhead: 45,
      sway: 4,
      isRower: true,
      roll: 0.09,
      pitch: 0.025,
      bob: 0.09,
      period: 2.1,
    },
    coach: {
      hulls: [{ halfLength: 2.6, halfWidth: 0.85 }],
      yielding: 0.5,
      halfLength: 2.6,
      halfWidth: 1.1,
      cruise: 4.5,
      acceleration: 0.8,
      braking: 1.2,
      turnRate: 0.6,
      lookAhead: 40,
      roll: 0.13,
      pitch: 0.06,
      bob: 0.12,
      period: 1.9,
    },
    paddleboarder: {
      hulls: [{ halfLength: 1.62, halfWidth: 0.42 }],
      yielding: 0.9,
      halfLength: 1.6,
      halfWidth: 0.9,
      cruise: 1.2,
      acceleration: 0.3,
      braking: 0.6,
      turnRate: 0.8,
      lookAhead: 20,
      sway: 1,
      needsSun: true,
      roll: 0.14,
      pitch: 0.07,
      bob: 0.12,
      period: 1.6,
    },
    belle: {
      hulls: [
        { halfLength: 11, halfWidth: 2.15, ahead: -1.5 },
        { halfLength: 6.3, halfWidth: 1, ahead: 6.2 },
        { halfLength: 2.94, halfWidth: 2.94, ahead: 0.7 },
      ],
      yielding: 0,
      halfLength: 12.5,
      halfWidth: 3,
      cruise: 2.5,
      acceleration: 0.15,
      braking: 0.35,
      turnRate: 0.075,
      lookAhead: 50,
      isBig: true,
      roll: 0.012,
      pitch: 0.004,
      bob: 0.02,
      period: 4,
    },
    kayak: {
      hulls: [{ halfLength: 1.55, halfWidth: 0.4 }],
      yielding: 0.9,
      halfLength: 1.55,
      halfWidth: 1,
      cruise: 1.5,
      acceleration: 0.4,
      braking: 0.6,
      turnRate: 0.8,
      lookAhead: 20,
      sway: 1.5,
      roll: 0.12,
      pitch: 0.06,
      bob: 0.1,
      period: 1.7,
    },
    ferry: {
      hulls: [WeirPool.HAMMERTONS_FERRY],
      yielding: 0.3,
      ...WeirPool.HAMMERTONS_FERRY,
      cruise: 2,
      acceleration: 0.3,
      braking: 0.5,
      turnRate: 0.3,
      lookAhead: 36,
      sway: 9,
      roll: 0.05,
      pitch: 0.03,
      bob: 0.08,
      period: 2.2,
    },
  };

  const racingKayak = {
    ...KINDS.kayak,
    hulls: [
      {
        halfLength: WeirPool.racingKayaks.LENGTH.single / 2,
        halfWidth: WeirPool.racingKayaks.BEAM / 2,
      },
    ],
    halfLength: WeirPool.racingKayaks.LENGTH.single / 2,
    cruise: 2.2,
    sway: 3,
  };

  const group = new THREE.Group();
  group.name = "river traffic";
  const members = [];

  /** Add a craft, if its model has been supplied, and describe its moving state. */
  function addMember(name, model, kind, route, extra = {}) {
    if (!model) return null;
    model.root.rotation.order = "YXZ";
    model.root.visible = false;
    group.add(model.root);
    const member = {
      name,
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      halfLength: kind.halfLength,
      halfWidth: kind.halfWidth,
      isPresent: false,
      hulls: kind.hulls,
      bump: (contact) => takeBump(member, contact),
      brush: (depth) => (member.wash = Math.max(member.wash, depth * OARS_WOBBLE)),
      drift: 0,
      wash: 0,
      model,
      kind,
      route,
      leader: null,
      lag: 0,
      station: 0,
      u: 0,
      pace: 0,
      rate: 0,
      shift: 0,
      slope: 0,
      wantedShift: 0,
      blockedAt: Infinity,
      blockedFor: 0,
      planIn: (members.length % 4) * (PLAN_INTERVAL / 4),
      ease: 1,
      phase: extra.phase ?? random() * Math.PI * 2,
      wobble: 0,
      kneelFor: 0,
      isKneeling: false,
      stillFor: 0,
      backFor: 0,
      holdFor: 0,
      dwell: 0,
      keepOut: [],
      pose: { time: 0, dt: 0, speed: 0, effort: 0, wobble: 0, isKneeling: false },
      ...extra,
    };
    members.push(member);
    return member;
  }

  /**
   * React to being touched by the lifeboat: rock, drift aside, and lose way if it is in front.
   * @param {object} member The craft.
   * @param {{closing: number, pushX: number, pushZ: number}} contact How fast they met in m/s, and the unit
   *   direction of the push on the craft.
   */
  function takeBump(member, { closing, pushX, pushZ }) {
    const { kind, heading } = member;
    const starboard = -pushX * Math.cos(heading) + pushZ * Math.sin(heading);
    const ahead = pushX * Math.sin(heading) + pushZ * Math.cos(heading);
    member.drift = clamp(member.drift + starboard * closing * kind.yielding, -MAX_DRIFT, MAX_DRIFT);
    if (ahead < 0) member.pace = Math.max(0, member.pace + ahead * closing * kind.yielding);
    if (closing > BUMP_WOBBLE.from)
      member.wash = Math.max(member.wash, Math.min(1, closing * BUMP_WOBBLE.perSpeed));
  }

  /** Make one craft keep station on another, following its route. */
  function stationOn(follower, leader, { lag, shift }) {
    if (!follower || !leader) return;
    Object.assign(follower, { leader, lag, station: shift, route: leader.route });
  }

  const between = ([least, most]) => lerp(least, most, random());
  const createVisit = (schedule, crew, start) => ({
    members: crew.filter(Boolean),
    schedule,
    wait: between(schedule.first),
    wasPresent: false,
    start,
  });

  const belleRoutes =
    fleet.belle && BELLE_ENTERS_LOCK
      ? { inbound: routes.lock(true, KINDS.belle), outbound: routes.lock(false, KINDS.belle) }
      : null;
  const belle = fleet.belle
    ? addMember(
        "belle",
        fleet.belle,
        KINDS.belle,
        belleRoutes?.inbound ?? routes.turning(KINDS.belle),
      )
    : null;
  const eight = fleet.eight
    ? addMember("eight", fleet.eight, KINDS.eight, routes.rowing("eight", KINDS.eight))
    : null;
  const coach = fleet.coach
    ? addMember(
        "coach",
        fleet.coach,
        KINDS.coach,
        eight?.route ?? routes.rowing("eight", KINDS.coach),
      )
    : null;
  stationOn(coach, eight, COACH_STATION);
  const scull = fleet.scull
    ? addMember("scull", fleet.scull, KINDS.scull, routes.rowing("scull", KINDS.scull))
    : null;
  const [firstModel, secondModel] = fleet.paddleboarders ?? [];
  let paddlingRoutes =
    firstModel || secondModel
      ? [-1, 1].map((side) => routes.paddling(side, KINDS.paddleboarder))
      : [];
  const paddler = addMember("paddleboarder a", firstModel, KINDS.paddleboarder, paddlingRoutes[0]);
  const partner = addMember("paddleboarder b", secondModel, KINDS.paddleboarder, paddlingRoutes[0]);
  stationOn(partner, paddler, PARTNER_STATION);

  const residents = [eight, coach, scull].filter(Boolean);
  const paddlingVisit = createVisit(VISITS.paddleboarders, [paddler, partner], () => {
    const isLockSideFree = !belle || ((hasBelleCalled || !belleRoutes) && !belle.isPresent);
    const isLockSide = isLockSideFree && random() < 0.5;
    for (const member of paddlingVisit.members) member.route = paddlingRoutes[isLockSide ? 1 : 0];
    launchVisit(paddlingVisit.members);
  });
  let isReverseDue = false;
  let startWaited = 0;
  let hasBelleCalled = false;
  const belleVisit = createVisit(VISITS.belle, [belle], startBelleVisit);
  const visits = [paddlingVisit, belleVisit].filter((visit) => visit.members.length > 0);
  const ferryRoutes = { outward: null, inward: null };
  let ferry = null;
  let locals = [];
  let isHamHouseInitialized = false;
  let isHamHouseReady = world.isReachReady("ham-house");
  let needsPaddlingRefresh = false;
  let needsBelleRefresh = false;

  const regionalGroups = [
    { reaches: ["petersham"], build: buildRiverLaneCrew, start: () => RIVER_LANE_START },
    { reaches: ["petersham", "richmond"], build: buildClubKayaks, start: clubStart },
  ];

  /** Build the River Lane eight and its coach launch on the same route. */
  function buildRiverLaneCrew() {
    const { eight: shell, coach: launch } = fleet.riverLane ?? {};
    if (!shell && !launch) return [];
    const route = routes.rowing("riverLane", shell ? KINDS.eight : KINDS.coach);
    const crew = addMember("eight river lane", shell, KINDS.eight, route, { phase: 0 });
    const tender = addMember("coach river lane", launch, KINDS.coach, route, { phase: 1 });
    stationOn(tender, crew, COACH_STATION);
    return [crew, tender].filter(Boolean);
  }

  /** Build the club's singles, each starting a few boat lengths behind the one in front. */
  function buildClubKayaks() {
    if (!fleet.clubKayaks?.length) return [];
    const route = routes.clubPaddle(racingKayak);
    return fleet.clubKayaks.map((model, i) =>
      addMember(`kayak richmond ${i + 1}`, model, racingKayak, route, {
        lag: i * CLUB_SPACING,
        phase: regionalRandom() * Math.PI * 2,
      }),
    );
  }

  /** Account for the first paddle already being under way when Richmond loads, without skipping the meadows. */
  function clubStart(hasLaunched) {
    return hasLaunched ? 0 : Math.min(clock * racingKayak.cruise, CLUB_HEAD_START);
  }

  /** Start the regional crews once their full routes have clearance fields and they can appear out of sight. */
  function manageRegionalGroups() {
    if (!weather.isFairWeather) return;
    for (const entry of regionalGroups) {
      if (!entry.reaches.every(world.isReachReady)) continue;
      const crew = (entry.crew ??= entry.build());
      if (!crew.length || crew.some((member) => member.isPresent)) continue;
      if (clock < (entry.lookAt ?? 0)) continue;
      entry.lookAt = clock + 1;
      const start = entry.start(entry.hasLaunched);
      if (launchGroup(crew, start) || (start > 0 && launchGroup(crew, 0))) entry.hasLaunched = true;
    }
  }

  /** Add one of the locals, who may be ashore at first. */
  function addLocal(name, model, kind, plan) {
    const route = model && routes.pottering(plan, kind);
    if (!route) return null;
    return addMember(name, model, kind, route, {
      phase: localRandom() * Math.PI * 2,
      wait: 0,
      lookIn: 0,
    });
  }

  /** Build Ham House ferry and local pottering routes against exact 1 m clearance once ham-house is ready. */
  function initHamHouseTraffic() {
    if (isHamHouseInitialized) return;
    isHamHouseInitialized = true;
    ferryRoutes.outward = fleet.ferry && routes.ferry(true, KINDS.ferry);
    ferryRoutes.inward = fleet.ferry && routes.ferry(false, KINDS.ferry);
    if (ferryRoutes.outward) {
      ferry = addMember("ferry", fleet.ferry, KINDS.ferry, ferryRoutes.outward, {
        wait: between(FERRY.dwell.twickenham),
        lookIn: 0,
        isCrewed: true,
      });
    }
    locals = ["paddleboarders", "kayaks"]
      .flatMap((fleetName) =>
        LOCALS.plans[fleetName].map((plan, i) => {
          const isKayak = fleetName === "kayaks";
          const name = isKayak ? `kayak ${"ab"[i]}` : `paddleboarder ${"cd"[i]}`;
          const kind = isKayak ? KINDS.kayak : KINDS.paddleboarder;
          return addLocal(name, fleet.locals?.[fleetName]?.[i], kind, plan);
        }),
      )
      .filter(Boolean);
  }

  if (isHamHouseReady) initHamHouseTraffic();

  /** Refresh visiting craft routes against exact 1 m clearance once idle after new reaches become ready. */
  function flushPendingRouteRefreshes() {
    if (
      needsPaddlingRefresh &&
      (firstModel || secondModel) &&
      !paddlingVisit.members.some((m) => m.isPresent)
    ) {
      paddlingRoutes = [-1, 1].map((side) => routes.paddling(side, KINDS.paddleboarder));
      needsPaddlingRefresh = false;
    }
    if (needsBelleRefresh && belle && !belle.isPresent) {
      if (belleRoutes) {
        belleRoutes.inbound = routes.lock(true, KINDS.belle);
        belleRoutes.outbound = routes.lock(false, KINDS.belle);
        belle.route = belleRoutes.inbound;
      } else {
        belle.route = routes.turning(KINDS.belle);
      }
      needsBelleRefresh = false;
    }
  }

  /** Activate or schedule refresh of reach-dependent traffic routes once a lower reach reaches fields-ready. */
  function onReachReady(id) {
    if (id === "ham-house") {
      initHamHouseTraffic();
      isHamHouseReady = true;
    }
    needsPaddlingRefresh = true;
    needsBelleRefresh = true;
    flushPendingRouteRefreshes();
  }

  /** Pause/hide reach-local and visiting craft when any reach is evicted, scheduling a route refresh. */
  function onReachReleased(id) {
    needsPaddlingRefresh = true;
    needsBelleRefresh = true;
    if (id === "ham-house") {
      isHamHouseReady = false;
      for (const member of [ferry, ...locals].filter(Boolean)) {
        member.isPresent = false;
        member.model.root.visible = false;
      }
    }
    for (const entry of regionalGroups)
      if (entry.reaches.includes(id)) for (const member of entry.crew ?? []) withdraw(member);
    for (const member of [paddler, partner, belle].filter(Boolean)) {
      if (!member.isPresent) continue;
      if (WeirPool.reaches.at(member.x, member.z)?.id === id) {
        member.isPresent = false;
        member.model.root.visible = false;
      }
    }
  }

  const lifeboat = {
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    halfLength: LIFEBOAT.halfLength,
    halfWidth: LIFEBOAT.halfWidth,
  };
  const track = {
    x: new Float32Array(TRACK_SAMPLES),
    z: new Float32Array(TRACK_SAMPLES),
    time: new Float64Array(TRACK_SAMPLES).fill(-1e9),
    strength: new Float32Array(TRACK_SAMPLES),
    next: 0,
  };
  /** The scene's time, for the waves. The clock below counts only while the craft are moving. */
  const now = { time: 0 };
  let clock = 0;
  let trackedAt = 0;
  let isFirstUpdate = true;

  /** Wrap a distance along a route into its length. */
  const wrapAlong = (route, u) =>
    route.isLoop
      ? ((u % route.length) + route.length) % route.length
      : clamp(u, 0, route.length - 1);

  /** Read a route's per-metre values at a distance along it. */
  function sample(route, values, u) {
    const at = wrapAlong(route, u) / route.step;
    const i = Math.floor(at) % route.count;
    const j = route.isLoop ? (i + 1) % route.count : Math.min(i + 1, route.count - 1);
    return lerp(values[i], values[j], at - Math.floor(at));
  }

  /** Read a route's heading at a distance along it. */
  function sampleHeading(route, u) {
    const at = wrapAlong(route, u) / route.step;
    const i = Math.floor(at) % route.count;
    const j = route.isLoop ? (i + 1) % route.count : Math.min(i + 1, route.count - 1);
    return (
      route.heading[i] + wrapAngle(route.heading[j] - route.heading[i]) * (at - Math.floor(at))
    );
  }

  /** Keep a craft's chosen shift close enough to its station for its kind. */
  const withinSway = ({ station, kind }, shift) =>
    clamp(shift, station - (kind.sway ?? MAX_SHIFT), station + (kind.sway ?? MAX_SHIFT));

  /** Keep a shift within the water either side of a route. */
  function withinBanks(route, u, shift) {
    const starboard = sample(route, route.starboard, u);
    const port = sample(route, route.port, u);
    return port > starboard ? (port + starboard) / 2 : clamp(shift, port, starboard);
  }

  /** Move a craft's shift towards one wanted at a place on its route, by no more than a step and within the banks there. */
  function easedShift({ route, shift }, u, wanted, step) {
    return shift + clamp(withinBanks(route, u, wanted) - shift, -step, step);
  }

  const probe = { x: 0, z: 0, heading: 0 };
  const expected = { x: 0, z: 0, heading: 0 };

  /** Set the probe to the pose so far along a craft's route, moved so far to starboard. */
  function probeRoute(member, u, shift) {
    const { route } = member;
    const heading = sampleHeading(route, u);
    probe.x = sample(route, route.x, u) - Math.cos(heading) * shift;
    probe.z = sample(route, route.z, u) + Math.sin(heading) * shift;
    probe.heading = heading;
    return probe;
  }

  /** Craft that others keep clear of come first in the members list; followers never obstruct their leader. */
  const isObstacleTo = (other, member) =>
    other !== member && other.isPresent && other.leader !== member;

  /** List the poses of the passenger boat on her way to the stretch of a route where she crosses the way of other craft, and along it. */
  function crossingPoses(route) {
    const [start, to] = route.crossing;
    const from = Math.max(0, start - CROSSING.notice);
    const count = Math.ceil((to - from) / CROSSING.spacing);
    return Array.from({ length: count + 1 }, (_, i) => {
      const u = lerp(from, to, i / count);
      return {
        u,
        x: sample(route, route.x, u),
        z: sample(route, route.z, u),
        heading: sampleHeading(route, u),
      };
    });
  }

  /**
   * List the places that a craft should stay out of until the passenger boat has crossed to or from the lock.
   * @returns {object[]} Her poses still to come; none if she is not about to cross or is held up, or if the craft was already in her way
   *   when she came near and had better carry on out of it.
   */
  function crossingAhead(member) {
    if (member === belle || !belle?.isPresent || !belle.route.crossing) return [];
    const { route, u } = belle;
    if (belle.stillFor > CROSSING.patience || belle.backFor > 0) return [];
    if (u < route.crossing[0] - CROSSING.notice || u > route.crossing[1]) return [];
    route.crossingPoses ??= crossingPoses(route);
    const ahead = route.crossingPoses.filter((pose) => pose.u > u);
    const approach = ahead.filter((pose) => pose.u < route.crossing[0]);
    const poses = ahead.filter((pose) => pose.u >= route.crossing[0]);
    const nearby = CROSSING.nearby + member.halfLength + belle.halfLength;
    const isNearby = poses.some(({ x, z }) => Math.hypot(x - member.x, z - member.z) < nearby);
    const isInHerWay = (places) =>
      places.some((pose) => gapBetween(member, member, pose, belle) < TOUCHING_MARGIN);
    const isWaiting = member.keepOut.length > 0;
    if (!isNearby || isInHerWay(approach) || (!isWaiting && isInHerWay(poses))) return [];
    return poses;
  }

  /** Find how far a craft could travel, keeping its shift, before coming to the places that it should stay out of. */
  function runToCrossing(member) {
    if (!member.keepOut.length) return Infinity;
    for (let distance = 0; distance <= member.kind.lookAhead; distance += PATH_SAMPLE) {
      const u = member.u + distance;
      probeRoute(member, u, withinBanks(member.route, u, member.shift));
      if (member.keepOut.some((pose) => gapBetween(probe, member, pose, belle) < CROSSING.margin))
        return distance;
    }
    return Infinity;
  }

  /**
   * Find how far a craft could travel, moving over to a given shift, before coming too close to another hull.
   * Lower-ranked craft are expected to keep clear, so are only avoided when close.
   * @returns {number} Metres of clear route, or Infinity if nothing is in the way as far as it looks.
   */
  function clearRun(member, shift) {
    const { kind, route } = member;
    if (member.pace < CRAB_SPEED && !canSidleTo(member, shift)) return 0;
    const rank = members.indexOf(member);
    const pace = Math.max(member.pace, 1);
    const isStopped = member.pace < CRAB_SPEED;
    for (let distance = 0; distance <= kind.lookAhead; distance += PATH_SAMPLE) {
      const u = member.u + distance;
      if (!route.isLoop && u > route.length) break;
      const reach = isStopped ? MAX_SHIFT : SHIFT_SLOPE * distance;
      const moved = member.shift + clamp(shift - member.shift, -reach, reach);
      probeRoute(member, u, withinBanks(route, u, moved));
      const seconds = Math.min(distance / pace, PREDICTION_SECONDS);
      for (let i = -1; i < members.length; i++) {
        const other = i < 0 ? lifeboat : members[i];
        if (i >= 0 && !isObstacleTo(other, member)) continue;
        const isExpectedToKeepClear = i > rank && other.kind.cruise > SLOW_CRAFT;
        if (isExpectedToKeepClear && distance > member.halfLength + LOWER_RANK_LOOK) continue;
        const margin = i < 0 ? LIFEBOAT_MARGIN : i > rank ? TOUCHING_MARGIN : CRAFT_MARGIN;
        const velocity = i < 0 ? other.speed : other.pace;
        const ahead = i < rank ? seconds : 0;
        expected.x = other.x + Math.sin(other.heading) * velocity * ahead;
        expected.z = other.z + Math.cos(other.heading) * velocity * ahead;
        expected.heading = other.heading;
        const gap = gapBetween(probe, member, expected, other);
        if (gap < margin && gap < gapBetween(member, member, other, other) - 0.05) return distance;
      }
    }
    return Infinity;
  }

  /** Test whether a stopped craft could move sideways to a shift without coming up against another. */
  function canSidleTo(member, shift) {
    if (member.kind.isBig) return true;
    const steps = Math.ceil(Math.abs(shift - member.shift));
    for (let i = 1; i <= steps; i++) {
      probeRoute(member, member.u, lerp(member.shift, shift, i / steps));
      probe.heading = member.heading;
      if (wouldTouch(member)) return false;
    }
    return true;
  }

  /** Tell whether a big vessel is near enough that a smaller craft should tuck into its own side. */
  const isBigVesselNear = (member) =>
    !member.kind.isBig &&
    members.some(
      (other) =>
        other.isPresent &&
        other.kind.isBig &&
        Math.hypot(other.x - member.x, other.z - member.z) < BIG_VESSEL_AWARENESS,
    );

  /**
   * Choose how far to move over and how far the way is clear, preferring the usual line, or the starboard
   * side when the lifeboat or a big vessel is about.
   */
  function plan(member) {
    member.keepOut = crossingAhead(member);
    const distance = Math.hypot(lifeboat.x - member.x, lifeboat.z - member.z);
    const isLifeboatComing =
      distance < CAUTION_DISTANCE + member.halfLength &&
      Math.abs(lifeboat.speed) > LYING_STILL_SPEED;
    const isCrowded = isLifeboatComing || isBigVesselNear(member);
    const preferred = withinBanks(
      member.route,
      member.u + PATH_SAMPLE,
      withinSway(
        member,
        isCrowded && !member.kind.isBig ? member.station + MAX_SHIFT : member.station,
      ),
    );
    let bestShift = preferred;
    let bestRun = -1;
    for (const offset of CANDIDATE_OFFSETS) {
      const shift = withinBanks(
        member.route,
        member.u + PATH_SAMPLE,
        withinSway(member, preferred + offset),
      );
      const run = clearRun(member, shift);
      if (run > bestRun) {
        bestRun = run;
        bestShift = shift;
      }
      if (run === Infinity) break;
    }
    if (bestShift !== preferred && Math.abs(member.wantedShift - preferred) > 1) {
      const previousRun = clearRun(member, member.wantedShift);
      if (previousRun >= bestRun) bestShift = member.wantedShift;
    }
    const crossingRun = runToCrossing(member);
    member.wantedShift = crossingRun < CROSSING.hold ? member.shift : bestShift;
    member.blockedAt = Math.min(bestRun, crossingRun);
    member.ease = rowersEase(member, distance);
  }

  /**
   * How much of their speed a crew keeps, as they cannot see ahead: they ease off with the lifeboat close,
   * and stop if it is very close and under way. One lying still is steered round instead.
   */
  function rowersEase({ kind, halfLength }, distance) {
    if (!kind.isRower || distance >= CAUTION_DISTANCE + halfLength) return 1;
    const isUnderWay = Math.abs(lifeboat.speed) > LYING_STILL_SPEED;
    return isUnderWay && distance < STOP_DISTANCE + halfLength ? 0 : CAUTION_EASE;
  }

  /** Ground covered for each metre along the route: more on the outside of a bend, less on the inside. */
  function groundScale(member) {
    const { route, u, shift } = member;
    const from = route.isLoop ? u - 0.5 : clamp(u - 0.5, 0, route.length - 2);
    const { x, z } = probeRoute(member, from, shift);
    const next = probeRoute(member, from + 1, shift);
    return Math.max(0.35, Math.hypot(next.x - x, next.z - z));
  }

  /** Tell whether the passenger boat has to leave the lock to the lifeboat, which is in there ahead of her. */
  function isLockTaken({ route, x, z, heading }) {
    if (!route.isDock || !lockContact.isInBargeLock(lifeboat.x, lifeboat.z, LOCK_SHARING.gates))
      return false;
    return (lifeboat.x - x) * Math.sin(heading) + (lifeboat.z - z) * Math.cos(heading) > 0;
  }

  /** Speed over the ground at which to travel now. */
  function targetPace(member, isLeaving) {
    const { kind, leader, route } = member;
    let target = sample(route, route.speed, member.u);
    if (leader?.isPresent) {
      let ahead = leader.u - member.u - member.lag;
      if (route.isLoop) ahead -= Math.round(ahead / route.length) * route.length;
      target = clamp((leader.rate + ahead * 0.2) * groundScale(member), 0, kind.cruise * 1.2);
    }
    if (isLeaving) target *= HURRY;
    const toWaitingPlace = isLockTaken(member) ? route.waitAt - member.u : Infinity;
    const room = Math.min(member.blockedAt - PATH_SAMPLE, toWaitingPlace);
    return Math.min(target * member.ease, Math.sqrt(2 * kind.braking * 0.6 * Math.max(0, room)));
  }

  /** Find the water between a craft at a pose and the lifeboat, by the solid parts of its hull. */
  const gapToLifeboat = (pose, { hulls }) =>
    Math.min(...hulls.map((hull) => gapBetween(lifeboat, lifeboat, pose, hull)));

  /** Tell whether moving to the probe would close a big vessel's hull on the lifeboat lying alongside it. */
  function wouldSqueezeLifeboat(member) {
    if (!member.kind.isBig) return false;
    const next = gapToLifeboat(probe, member);
    return next < SQUEEZE_MARGIN && next < gapToLifeboat(member, member) - 1e-4;
  }

  /** Test whether moving to the probe would bring a craft into contact with another. */
  function wouldTouch(member, margin = TOUCHING_MARGIN) {
    if (wouldSqueezeLifeboat(member)) return true;
    return [lifeboat, ...members].some((other) => {
      if (other === member || other.isPresent === false || other.leader === member) return false;
      const next = gapBetween(probe, member, other, other);
      return next < margin && next < gapBetween(member, member, other, other) - 1e-4;
    });
  }

  /**
   * Free a craft that is up against another, by sidling towards where it wants to be, sidling the other way
   * or backing off, whichever opens no gap further closed.
   */
  function sidle(member, dt) {
    const step = CRAB_SPEED * dt;
    const towards = member.wantedShift < member.shift ? -1 : 1;
    for (const [aside, astern] of [
      [towards, 0],
      [-towards, 0],
      [0, 1],
    ]) {
      if (aside && member.kind.isBig) continue;
      const u = member.u - astern * step;
      const shift = easedShift(member, u, member.shift + aside * step, step);
      if (shift === member.shift && !astern) continue;
      probeRoute(member, u, shift);
      probe.heading = member.heading;
      if (wouldTouch(member, SQUEEZE_MARGIN)) continue;
      member.speed = Math.hypot(probe.x - member.x, probe.z - member.z) / dt;
      member.x = probe.x;
      member.z = probe.z;
      member.shift = shift;
      member.u = wrapAlong(member.route, u);
      return;
    }
    member.speed = 0;
  }

  /** Take a craft off the river. */
  function withdraw(member) {
    member.isPresent = false;
    member.model.root.visible = false;
    member.speed = member.pace = member.rate = member.wash = 0;
  }

  /** Put a craft on its route at a distance along it, with the given speed. */
  function launch(member, u, pace) {
    member.u = wrapAlong(member.route, u);
    member.shift = withinBanks(member.route, member.u, member.station);
    member.wantedShift = member.shift;
    member.slope = 0;
    member.blockedAt = Infinity;
    member.blockedFor = 0;
    member.ease = 1;
    const { x, z, heading } = probeRoute(member, member.u, member.shift);
    Object.assign(member, {
      x,
      z,
      heading,
      pace,
      rate: pace,
      speed: pace,
      isPresent: true,
      isKneeling: false,
      wobble: 0,
      kneelFor: 0,
      stillFor: 0,
      backFor: 0,
      holdFor: 0,
      dwell: 0,
      drift: 0,
    });
    member.model.root.visible = true;
  }

  /**
   * Launch a leader and its followers together, the leader so far along its route, if the lifeboat is far away and nobody can see them appear.
   * @returns {boolean} Whether they have been launched.
   */
  function launchGroup(crew, u, clearance = SPAWN_CLEARANCE) {
    const leadingLag = Math.max(...crew.map((member) => member.lag));
    const isHidden = crew.every((member) => {
      const { x, z } = probeRoute(member, u + leadingLag - member.lag, 0);
      return (
        Math.hypot(x - lifeboat.x, z - lifeboat.z) > clearance &&
        (isFirstUpdate || !isSeen(x, z, member.halfLength + 1)) &&
        members.every(
          (other) =>
            !other.isPresent ||
            Math.hypot(x - other.x, z - other.z) > member.halfLength + other.halfLength + 6,
        )
      );
    });
    if (!isHidden) return false;
    for (const member of crew)
      launch(member, u + leadingLag - member.lag, sample(member.route, member.route.speed, u));
    return true;
  }

  /** Find the part of a visit's route to use while the lifeboat is not near its downstream end, once for each route. */
  const usualStretch = (route) => (route.usualStretch ??= routes.usualStretch(route));

  /**
   * Launch craft on a visit from downstream, as near as nobody can see them appear, so that they do not take long to come.
   * @returns {boolean} Whether they have been launched.
   */
  function launchVisit(crew) {
    const { from } = usualStretch(crew[0].route);
    for (let u = from; u > 0; u -= MIDWAY.spacing)
      if (launchGroup(crew, u, MIDWAY.clearance)) return true;
    return launchGroup(crew, 0);
  }

  const frustum = new THREE.Frustum();
  const viewMatrix = new THREE.Matrix4();
  const outline = new THREE.Sphere(new THREE.Vector3(), 0);
  let viewer = null;

  /** Test whether any of a craft lying at a position would be in the camera's view. */
  function isSeen(x, z, radius) {
    if (!viewer) return Math.hypot(x - lifeboat.x, z - lifeboat.z) < SPAWN_CLEARANCE;
    outline.center.set(x, 2, z);
    outline.radius = radius;
    const isInSight = outline.center.distanceTo(viewer.position) < LOST_FROM_SIGHT;
    return isInSight && frustum.intersectsSphere(outline);
  }

  /** Tell whether a craft could come or go without the lifeboat's crew or anybody watching noticing. */
  const isOutOfNotice = ({ x, z, halfLength }) =>
    Math.hypot(x - lifeboat.x, z - lifeboat.z) > SPAWN_CLEARANCE && !isSeen(x, z, halfLength + 1);

  /**
   * Start the passenger boat out of the lock, if nobody can see her appear and the lifeboat is well clear of it.
   * @returns {boolean} Whether she has started.
   */
  function startFromLock() {
    belle.route = belleRoutes.outbound;
    const berth = probeRoute(belle, 0, 0);
    const isInTheWay = lockContact.isInBargeLock(lifeboat.x, lifeboat.z, LOCK_SHARING.appearing);
    if (isInTheWay || isSeen(berth.x, berth.z, belle.halfLength + 1)) return false;
    launch(belle, 0, 0);
    belle.holdFor = APPEAR_HOLD;
    return true;
  }

  /**
   * Start the passenger boat up the reach towards the lock, if nobody can see her appear.
   * @returns {boolean} Whether she has started.
   */
  function startFromDownstream() {
    belle.route = belleRoutes.inbound;
    return launchVisit([belle]);
  }

  /**
   * Begin the passenger boat's visit if the way is free: usually up into the lock, sometimes out of it. If she cannot
   * start from one end for a while, she tries the other.
   */
  function startBelleVisit(dt) {
    if (!belleRoutes) {
      launchVisit([belle]);
      return;
    }
    const isLockSideBusy = [paddler, partner].some(
      (member) => member?.isPresent && member.route === paddlingRoutes[1],
    );
    if (isLockSideBusy) return;
    isReverseDue ??= random() < REVERSE_VISIT_CHANCE;
    if (isReverseDue ? startFromLock() : startFromDownstream()) {
      [isReverseDue, startWaited, hasBelleCalled] = [null, 0, true];
      return;
    }
    startWaited += dt;
    if (startWaited > START_PATIENCE) [isReverseDue, startWaited] = [!isReverseDue, 0];
  }

  /** Keep a craft lying at the end of its route, in the lock or far downstream, until it can be taken away without anyone seeing it go. */
  function lieAtEnd(member, dt) {
    member.pace = member.speed = member.rate = 0;
    member.dwell += dt;
    const isInView = isSeen(member.x, member.z, member.halfLength + 1);
    if (member.dwell > UNSEEN_DWELL && !isInView) withdraw(member);
  }

  /**
   * Tell whether a craft going home from a visit has been out of sight for a while, far from the lifeboat, on the last part of
   * its route, and so can be taken away without going on to the end.
   */
  function hasGoneHome(member, dt) {
    const { route, x, z, halfLength } = member;
    if (route.isLoop || member.u < usualStretch(route).to) return false;
    const isNear = Math.hypot(x - lifeboat.x, z - lifeboat.z) < MIDWAY.clearance;
    member.dwell = isNear || isSeen(x, z, halfLength + 1) ? 0 : member.dwell + dt;
    return member.dwell > UNSEEN_DWELL;
  }

  /** Back slowly along the route, to break a stand-off between craft or to leave the lock, first moving over where the water behind is narrower. */
  function goAstern(member, dt, pace = CRAB_SPEED) {
    member.backFor = Math.max(0, member.backFor - dt);
    member.pace = member.rate = member.slope = member.speed = 0;
    const step = pace * dt;
    const astern = member.u - step;
    const shift = easedShift(member, astern, member.shift, step);
    const hasRoom = shift === withinBanks(member.route, astern, member.shift);
    const u = hasRoom ? astern : member.u;
    probeRoute(member, u, shift);
    probe.heading = member.heading;
    if (dt === 0 || wouldTouch(member, SQUEEZE_MARGIN)) return;
    member.speed = Math.hypot(probe.x - member.x, probe.z - member.z) / dt;
    member.x = probe.x;
    member.z = probe.z;
    member.shift = shift;
    member.u = wrapAlong(member.route, u);
  }

  const weather = { isFairWeather: true, isSunny: true };

  /** Tell whether the weather suits a craft being out. */
  const isOutNow = ({ kind }) => (kind.needsSun ? weather.isSunny : weather.isFairWeather);

  /** Bring the rowers out, scattered round their laps at first and later from downstream. */
  function manageResidents(isFairWeather) {
    if (!isFairWeather) return;
    for (const leader of residents) {
      if (leader.leader?.isPresent) continue;
      const crew = residents.filter((member) => member === leader || member.leader === leader);
      if (crew.some((member) => member.isPresent)) continue;
      const fraction = isFirstUpdate ? (leader === scull ? 0.62 : 0.2) : 0;
      launchGroup(crew, fraction * leader.route.length);
    }
  }

  /** Start occasional visits when they fall due. */
  function manageVisits(dt) {
    for (const visit of visits) {
      const isPresent = visit.members.some((member) => member.isPresent);
      if (isPresent) {
        visit.wasPresent = true;
        continue;
      }
      if (visit.wasPresent) {
        visit.wasPresent = false;
        visit.wait = between(visit.schedule.gap);
      }
      visit.wait = Math.max(0, visit.wait - dt);
      if (visit.wait > 0 || !isOutNow(visit.members[0])) continue;
      visit.start(dt);
    }
  }

  /** Carry a craft aside for a moment after a bump, unless something is in the way. */
  function driftAside(member, dt) {
    const step = member.drift * dt;
    const shift = easedShift(member, member.u, member.shift + step, Math.abs(step));
    probeRoute(member, member.u, shift);
    probe.heading = member.heading;
    if (wouldTouch(member, SQUEEZE_MARGIN)) member.drift = 0;
    else Object.assign(member, { x: probe.x, z: probe.z, shift });
    const faded = THREE.MathUtils.damp(member.drift, 0, DRIFT_FADE, dt);
    member.drift = Math.abs(faded) < 0.02 ? 0 : faded;
  }

  /** Notice a craft that has been still for a long time, and have it back off. */
  function watchForStandOff(member, dt) {
    const { kind } = member;
    if (isLockTaken(member) || member.keepOut.length) {
      member.stillFor = 0;
      return;
    }
    const isWaitingForLifeboat =
      kind.isBig && Math.hypot(lifeboat.x - member.x, lifeboat.z - member.z) < kind.lookAhead;
    member.stillFor = member.pace < 0.05 ? member.stillFor + dt : 0;
    if (member.stillFor > (isWaitingForLifeboat ? PATIENT_SECONDS : STUCK_SECONDS))
      [member.backFor, member.stillFor] = [BACKING_SECONDS, 0];
  }

  /** Refresh a craft's plan a few times a second. */
  function refreshPlan(member, dt) {
    member.planIn -= dt;
    if (member.planIn > 0) return;
    member.planIn += PLAN_INTERVAL;
    plan(member);
  }

  /** Speed up or ease off towards the speed wanted, and count how long the craft has been held up. */
  function adjustPace(member, dt, isLeaving) {
    const { acceleration, braking } = member.kind;
    const change = targetPace(member, isLeaving) - member.pace;
    member.pace += clamp(change, -braking * dt, acceleration * dt);
    const isHeldUp = member.pace < 0.2 && member.blockedAt < Infinity;
    member.blockedFor = isHeldUp ? member.blockedFor + dt : 0;
  }

  /**
   * Work out how a craft moves across towards its chosen shift while it travels along its route, crabbing over if
   * it has almost stopped.
   * @param {object} member The craft.
   * @param {number} along Metres to travel along the route in this step.
   * @param {number} dt Length of the step in seconds.
   * @returns {{shift: number, slope: number}} The new shift, and metres moved across for each metre along.
   */
  function moveAcross(member, along, dt) {
    const offset = member.wantedShift - member.shift;
    const wantedSlope = clamp(offset * 0.15, -SHIFT_SLOPE, SHIFT_SLOPE);
    const slope =
      member.slope +
      clamp(wantedSlope - member.slope, -1, 1) * Math.min(1, SHIFT_SLOPE_RATE * along);
    const isCrabbing =
      !member.kind.isBig && (member.blockedFor > PATIENCE_SECONDS || member.pace < 0.25);
    const crab = isCrabbing ? clamp(offset, -CRAB_SPEED * dt, CRAB_SPEED * dt) : 0;
    const bankRate = Math.max(CRAB_SPEED * dt, along * SHIFT_SLOPE * 1.5);
    const wanted = member.shift + slope * along + crab;
    return { shift: easedShift(member, member.u + along, wanted, bankRate), slope };
  }

  /** Move a craft to the probe, turning no faster than it can. */
  function moveToProbe(member, dt) {
    const turnLimit = member.kind.turnRate * 1.5 * dt;
    const turn = clamp(wrapAngle(probe.heading - member.heading), -turnLimit, turnLimit);
    if (dt > 0) member.speed = Math.hypot(probe.x - member.x, probe.z - member.z) / dt;
    member.x = probe.x;
    member.z = probe.z;
    member.heading = wrapAngle(member.heading + turn);
  }

  /** Tell whether a craft going round its laps can slip away because the weather has turned: far off, where nobody is looking. */
  const canSlipAway = (member) => member.route.isLoop && isOutOfNotice(member);

  /** Travel along the route for one step, or edge aside if another craft is in the way. */
  function travel(member, dt) {
    const { route } = member;
    const along = (member.pace * dt) / groundScale(member);
    const u = member.u + along;
    const { shift, slope } = moveAcross(member, along, dt);
    probeRoute(member, u, shift);
    probe.heading = wrapAngle(probe.heading - Math.atan(slope));
    if (dt > 0 && wouldTouch(member)) {
      member.pace = member.rate = member.slope = 0;
      sidle(member, dt);
      return;
    }
    moveToProbe(member, dt);
    member.rate = dt > 0 ? along / dt : member.rate;
    Object.assign(member, { shift, slope, u: wrapAlong(route, u) });
  }

  /** Tell whether the passenger boat has stopped on the lifeboat's way out of the lock, and should back away. */
  const isInTheWayOut = (member) =>
    member.pace < 0.05 &&
    member.u > member.route.waitAt + LOCK_SHARING.slack &&
    isLockTaken(member);

  /** Work out when the ferry will be where if it sets off now, once for each route. */
  function timetable(route) {
    if (route.timetable) return route.timetable;
    let seconds = 0;
    route.timetable = [];
    for (let i = 0; i < route.count && seconds < FERRY.foresight; i++) {
      if (i % 3 === 0) {
        const { x, z, heading } = probeRoute(ferry, i * route.step, 0);
        route.timetable.push({ x, z, heading, seconds });
      }
      seconds += route.step / route.speed[i];
    }
    return route.timetable;
  }

  /** Set the expected pose to where a craft or the lifeboat will be in some seconds, if it carries on as it is. */
  function expect(other, seconds) {
    if (other !== lifeboat) {
      Object.assign(expected, probeRoute(other, other.u + other.rate * seconds, other.shift));
      return;
    }
    expected.x = other.x + Math.sin(other.heading) * other.speed * seconds;
    expected.z = other.z + Math.cos(other.heading) * other.speed * seconds;
    expected.heading = other.heading;
  }

  /** Tell whether the ferry can cross without coming near anyone. Once it has waited long, it only minds those under way. */
  function isWayClear() {
    return [lifeboat, ...members].every((other) => {
      if (other === ferry || other.isPresent === false) return true;
      const isUnderWay = Math.abs(other.speed) > 0.3;
      if (!isUnderWay && ferry.wait < -FERRY.patience) return true;
      const isBig = other === lifeboat || other.kind.isBig;
      const margin = isBig && isUnderWay ? FERRY.margins.big : FERRY.margins.other;
      return timetable(ferry.route).every((pose) => {
        expect(other, pose.seconds);
        return gapBetween(pose, ferry, expected, other) > margin;
      });
    });
  }

  /** Lie still at the berth where a craft's route starts, swinging to lie as the route does. */
  function lieAtBerth(member, dt) {
    member.pace = member.speed = member.rate = member.drift = 0;
    const { x, z, heading } = probeRoute(member, member.u, 0);
    const swing = wrapAngle(heading - member.heading);
    Object.assign(member, { x, z, heading: member.heading + swing * Math.min(1, dt) });
  }

  /** Hold the ferry at a landing until it is time to go and the way is clear, or for as long as the river is too strong for it. */
  function lieAtLanding(dt, isStopping) {
    lieAtBerth(ferry, dt);
    const isHome = ferry.route === ferryRoutes.outward;
    const isIdle = isHome && isStopping;
    if (ferry.isCrewed === isIdle && !isNoticeable(ferry)) {
      ferry.isCrewed = !isIdle;
      ferry.model.setCrewed(ferry.isCrewed);
    }
    if (isIdle || !ferry.isCrewed) return;
    ferry.wait -= dt;
    ferry.lookIn -= dt;
    if (ferry.wait > 0 || ferry.lookIn > 0) return;
    ferry.lookIn = FERRY.lookInterval;
    if (isWayClear()) ferry.u = LEFT_LANDING;
  }

  /**
   * Take a craft on between berths by one step, astern at first if its route goes so, or back it off if it has been stuck.
   * @returns {boolean} Whether it has come to the end of its route.
   */
  function goBetweenBerths(member, dt, isLeaving) {
    if (member.drift) driftAside(member, dt);
    if (member.backFor > 0 && member.u > 1) goAstern(member, dt);
    else {
      watchForStandOff(member, dt);
      refreshPlan(member, dt);
      adjustPace(member, dt, isLeaving);
      travel(member, dt);
      member.u = Math.max(member.u, LEFT_LANDING);
      if (member.u < member.route.asternRun) member.speed *= -1;
    }
    return member.u >= member.route.length - 1.05;
  }

  /** What a craft goes back to on coming to a berth. */
  const AT_BERTH = { u: 0, shift: 0, wantedShift: 0, slope: 0, stillFor: 0, blockedFor: 0 };

  /** Move the ferry on by one step: waiting at a landing, or crossing. */
  function runFerry(dt, isStopping) {
    if (ferry.u === 0) {
      lieAtLanding(dt, isStopping);
      return;
    }
    if (!goBetweenBerths(ferry, dt, false)) return;
    const isOutward = ferry.route === ferryRoutes.outward;
    ferry.route = isOutward ? ferryRoutes.inward : ferryRoutes.outward;
    ferry.wait = between(isOutward ? FERRY.dwell.ham : FERRY.dwell.twickenham);
    Object.assign(ferry, AT_BERTH);
  }

  /** Take one of the locals off the river for a while. */
  function goAshore(member) {
    withdraw(member);
    member.wait = lerp(...LOCALS.ashore, localRandom());
  }

  /** Tell whether one of the locals can set off, with nobody else coming or going at the slipway and the lifeboat out of the way. */
  function isSlipwayClear(member) {
    const { leaving, comingIn, lifeboat: clearance } = LOCALS.turns;
    return (
      Math.hypot(member.x - lifeboat.x, member.z - lifeboat.z) > clearance &&
      locals.every(
        ({ isPresent, u, route }) =>
          !isPresent || u === 0 || (u > leaving && u < route.length - comingIn),
      )
    );
  }

  /** Move one of the locals on by one step: resting at the slipway, or paddling. In poor weather it makes for the slipway and goes ashore. */
  function runLocal(member, dt, isStopping) {
    if (isStopping && isOutOfNotice(member)) {
      goAshore(member);
      return;
    }
    if (member.u > 0) {
      if (!goBetweenBerths(member, dt, isStopping)) return;
      Object.assign(member, AT_BERTH);
      member.wait = lerp(...LOCALS.rest, localRandom());
      member.isGoingAshore = localRandom() < LOCALS.leaving;
      return;
    }
    lieAtBerth(member, dt);
    member.wait -= dt;
    if (member.wait > 0 || isStopping) return;
    if (member.isGoingAshore && isOutOfNotice(member)) goAshore(member);
    else if (isSlipwayClear(member)) member.u = LEFT_LANDING;
  }

  /** Put one of the locals afloat at a place chosen by chance along its way, if nobody can see it appear there. */
  function launchLocal(member, clearance) {
    const { route } = member;
    const [first, last] = [LOCALS.turns.leaving, route.length - LOCALS.turns.comingIn];
    return launchGroup([member], lerp(first, last, localRandom()), clearance);
  }

  /** Have the locals who are ashore go afloat, when the weather suits. When the game begins they are already about. */
  function manageLocals(dt) {
    for (const member of locals) {
      if (member.isPresent) continue;
      member.wait -= dt;
      member.lookIn -= dt;
      if (member.wait > 0 || member.lookIn > 0 || !isOutNow(member)) continue;
      member.lookIn = LOCALS.lookInterval;
      if (!isFirstUpdate) launchLocal(member, SPAWN_CLEARANCE);
      else
        for (let look = 0; look < LOCALS.firstLooks && !member.isPresent; look++)
          launchLocal(member, LOCALS.firstClearance);
    }
  }

  /** Move a craft on by one step: lying at its route's end, holding still, backing off or travelling along the route. */
  function advance(member, dt, isLeaving) {
    if ((isLeaving && canSlipAway(member)) || hasGoneHome(member, dt)) {
      withdraw(member);
      return;
    }
    if (member.drift) driftAside(member, dt);
    if (isInTheWayOut(member)) goAstern(member, dt, LOCK_SHARING.astern);
    else if (!member.route.isLoop && member.u >= member.route.length - 1.2) lieAtEnd(member, dt);
    else if (member.holdFor > 0) member.holdFor -= dt;
    else if (member.backFor > 0) goAstern(member, dt);
    else {
      watchForStandOff(member, dt);
      refreshPlan(member, dt);
      adjustPace(member, dt, isLeaving);
      travel(member, dt);
    }
  }

  /** Remember where the lifeboat has been and how much wash it was making, ignoring sudden moves. */
  function recordLifeboat(boat, dt) {
    const moved = Math.hypot(boat.x - lifeboat.x, boat.z - lifeboat.z);
    const isJump = isFirstUpdate || moved > JUMP_DISTANCE + JUMP_SPEED * dt;
    lifeboat.x = boat.x;
    lifeboat.z = boat.z;
    lifeboat.heading = boat.heading;
    lifeboat.speed = boat.headway;
    if (clock - trackedAt < TRACK_INTERVAL) return;
    trackedAt = clock;
    const pace = Math.abs(boat.speed);
    const i = track.next;
    track.x[i] = boat.x;
    track.z[i] = boat.z;
    track.time[i] = clock;
    track.strength[i] = isJump ? 0 : smoothstep(1.5, 6, pace) * (1 - smoothstep(8, 13, pace) * 0.3);
    track.next = (i + 1) % TRACK_SAMPLES;
  }

  /**
   * Estimate the lifeboat's wash at a point: each stretch of its track sends out a disturbance that
   * travels sideways, fading as it spreads.
   * @returns {number} From 0 for flat water to 1 for close under the lifeboat's quarter at speed.
   */
  function washAt(x, z) {
    let wash = 0;
    for (let i = 0; i < TRACK_SAMPLES; i++) {
      if (track.strength[i] <= wash) continue;
      const age = clock - track.time[i];
      const distance = Math.hypot(x - track.x[i], z - track.z[i]);
      const late = (age - distance / WASH_SPREAD_SPEED) / WASH_PACKET_SECONDS;
      if (late < -2 || late > 3) continue;
      const envelope = Math.exp(-late * late * (late < 0 ? 1 : 0.35));
      wash = Math.max(
        wash,
        (track.strength[i] * envelope) / Math.sqrt(1 + distance / WASH_FADE_DISTANCE),
      );
    }
    return wash;
  }

  /** Float a craft on the waves and the wash, and set its model's pose. */
  function pose(member, dt) {
    const { kind, model, phase, x, z } = member;
    const { time } = now;
    const wash = washAt(x, z);
    member.wash = THREE.MathUtils.damp(member.wash, wash, wash > member.wash ? 3 : 0.7, dt);
    const swing = (clock * Math.PI * 2) / kind.period + phase;
    const chop = riverFlow.chopAt(x, z);
    const { root } = model;
    root.position.set(
      x,
      world.waveHeight(x, z, time, chop) + Math.sin(swing * 1.3) * kind.bob * member.wash,
      z,
    );
    root.rotation.set(
      Math.sin(swing * 1.13 + 1) * kind.pitch * member.wash,
      member.heading,
      Math.sin(swing) * kind.roll * member.wash,
    );

    member.wobble = clamp(member.wash * 1.7, 0, 1);
    member.kneelFor = member.wash > KNEEL_ABOVE ? KNEEL_SECONDS : Math.max(0, member.kneelFor - dt);
    member.isKneeling = member.kneelFor > 0 || (member.isKneeling && member.wash > STAND_BELOW);

    const state = member.pose;
    state.time = clock;
    state.dt = dt;
    state.speed = member.speed;
    state.effort = clamp(member.pace / kind.cruise, 0, 1) * member.ease;
    state.wobble = member.wobble;
    state.isKneeling = member.isKneeling;
    if (member === ferry || locals.includes(member)) root.visible = isWithinSight(member);
    if (isNoticeable(member)) model.animate(state);
  }

  /** Tell whether a craft is near enough to be made out from where the scene is looked at. */
  const isWithinSight = ({ x, z }) => {
    const from = viewer?.position ?? lifeboat;
    return Math.hypot(x - from.x, z - from.z) < LOST_FROM_SIGHT;
  };

  /** Tell whether a craft's moving parts can be seen, in the view itself or as a shadow or reflection near the lifeboat. */
  const isNoticeable = ({ x, z, halfLength }) =>
    Math.hypot(x - lifeboat.x, z - lifeboat.z) < NOTICED_NEARBY + halfLength ||
    isSeen(x, z, halfLength + 1);

  /**
   * Move every craft on by one frame.
   * @param {{time: number, dt: number, boat: {x: number, z: number, heading: number, speed: number},
   *   camera: (THREE.Camera|undefined), isFairWeather: boolean, isSunny: boolean}} frame The seconds the
   *   scene has run, as used by the water, the frame's duration in seconds (0 while paused), the lifeboat, the camera looking at the scene, whether the
   *   rowers and passenger boat would be out in this weather, and whether the paddleboarders would.
   */
  function update({ time, dt, boat, camera, isFairWeather, isSunny = isFairWeather }) {
    viewer = camera;
    if (viewer) {
      viewMatrix.multiplyMatrices(viewer.projectionMatrix, viewer.matrixWorldInverse);
      frustum.setFromProjectionMatrix(viewMatrix);
    }
    now.time = time;
    weather.isFairWeather = isFairWeather;
    weather.isSunny = isSunny;
    clock += dt;
    recordLifeboat(boat, dt);
    flushPendingRouteRefreshes();
    manageResidents(isFairWeather);
    manageVisits(dt);
    manageRegionalGroups();
    if (isHamHouseReady) {
      if (ferry && !ferry.isPresent) launch(ferry, 0, 0);
      manageLocals(dt);
    }
    for (const member of members) {
      if (member === ferry) {
        if (isHamHouseReady) runFerry(dt, !isOutNow(member));
      } else if (locals.includes(member)) {
        if (isHamHouseReady && member.isPresent) runLocal(member, dt, !isOutNow(member));
      } else if (member.isPresent) {
        const reach = WeirPool.reaches.at(member.x, member.z);
        if (reach && !world.isReachReady(reach.id)) {
          member.isPresent = false;
          member.model.root.visible = false;
          continue;
        }
        advance(member, dt, !isOutNow(member));
      }
      if (member.isPresent) pose(member, dt);
    }
    isFirstUpdate = false;
  }

  return { group, update, onReachReady, onReachReleased, craft: members };
};
