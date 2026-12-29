/* Switchable views: on-board, chasing, trackside, aerial, and a replay director that cuts between them. */

/** Places on the banks for cameras to film the boat from as it goes by, as [x, height, z] in metres. Trees are kept away from them. */
WeirPool.TRACKSIDE_SPOTS = [
  [-68, 1.4, 24],
  [-1, 3.9, 52],
  [63, 1.4, 46],
  [67, 3.9, 57],
  [24, 1.4, 45],
  [-26, 3.9, 15],
  [-97, 1.4, 13],
  [-170, 3.9, -10],
  [-232, 1.4, -47],
  [-291, 3.9, -95],
  [-341, 1.4, -146],
  [-427, 1.4, -264],
  [-470, 3.9, -310],
  [-434, 1.4, -273],
  [-375, 3.9, -222],
  [-320, 1.4, -177],
  [-271, 3.9, -122],
  [-237, 1.4, -50],
  [-172, 3.9, -17],
  [-106, 1.4, 14],
  [-551, 3.9, -440],
  [-556, 1.4, -540],
  [-558, 3.9, -625],
  [-568, 1.4, -700],
  [-587, 3.9, -770],
  [-611, 1.4, -825],
  [-632, 3.9, -900],
  [-719, 1.9, -985],
  [-762, 3.9, -971],
  [-799, 3.9, -1018],
  [-777, 3.9, -1100],
  [-688, 3.9, -1035],
  [-704, 1.9, -1090],
  [-783, 3.9, -1140],
  [-714, 3.9, -1190],
  [-801, 1.9, -1240],
  [-699, 3.9, -1290],
  [-756, 3.9, -1345],
  [-650, 1.9, -1390],
  [-720, 3.9, -1420],
  [-688, 1.9, -1475],
  [-520, 3.9, -1510],
  [-500, 1.9, -1582],
  [-401, 3.9, -1572],
  [-285, 1.9, -1674],
  [-221, 3.9, -1658],
  [-189, 1.9, -1727],
  [-90, 3.9, -1722],
  [-61, 3.9, -1792],
  [10, 1.9, -1744],
  [-25, 3.9, -1831],
  [-625, 3.9, -1565],
  [-553, 1.9, -1664],
  [-505, 3.9, -1652],
  [-492, 3.9, -1737],
  [-441, 3.9, -1766],
  [-398, 1.9, -1743],
  [-354, 3.9, -1813],
  [-331, 1.9, -1778],
  [-270, 3.9, -1845],
  [-215, 1.9, -1791],
  [-160, 4.2, -1857.6],
  [-110, 1.9, -1806],
  [90, 3.9, -1825],
  [70, 1.9, -1742],
  [213, 1.9, -1835],
  [150, 3.9, -1745],
  [281, 3.9, -1848],
  [232, 1.9, -1760],
  [311, 3.9, -1782],
  [469, 3.9, -1933],
  [399, 1.9, -1809],
  [572, 3.9, -1974],
  [504, 3.9, -1842],
  [650, 1.9, -2009],
  [602, 1.9, -1875],
  [659, 3.9, -1896],
  [706, 1.9, -2038],
  [758, 3.9, -1935],
  [795, 1.9, -2094],
  [835, 3.9, -1978],
  [880, 1.9, -2175],
  [951, 3.9, -2060],
  [990, 1.9, -2267],
  [1091, 3.9, -2207],
  [1047, 1.9, -2342],
  [1135, 3.9, -2275],
  [1098, 1.9, -2423],
  [1181, 3.9, -2363],
  [1127, 1.9, -2530],
  [1208, 3.9, -2494],
  [1092, 1.9, -2680],
  [1150, 3.9, -2713],
  [1048, 1.9, -2780],
  [1106, 3.9, -2826],
  [1008, 1.9, -2862],
  [1046, 3.9, -2926],
  [954, 1.9, -2938],
  [994, 3.9, -2999],
  [896, 1.9, -2988],
];

/** Create the camera's views. */
WeirPool.createCameras = (camera, boatRoot, canvas) => {
  const { world, util, reaches, lockContact, launchRig } = WeirPool;
  const { clamp, lerp, smoothstep } = util;
  const damp = THREE.MathUtils.damp;

  const TRACKSIDE_SPOTS = WeirPool.TRACKSIDE_SPOTS.filter(([x, , z]) => reaches.at(x, z));
  const SLIPWAY_EYE = [-405, 10, -133.6];
  const TRACTOR = [-393.8, 1.5, -142];
  const SLIPWAY_TILT = 0.115;
  /** Share of the way down the slip that the slipway camera follows the tractor when it launches the lifeboat. */
  const TRACTOR_FOLLOW = 0.55;
  /**
   * Filming a launch from out on the river: where the camera floats, as metres down the slip, off its centre line and up, how
   * far down the slip and up it looks at first, the share of the boat's way down that it follows, and the size of its picture in metres.
   */
  const LAUNCH_VIEW = { eye: [43, -8.5, 3.2], lookAt: [22.5, 0, 1], follow: 0.75, size: 5.2 };
  const SLIPWAY_STRETCH = {
    anchorX: -372,
    anchorZ: -194,
    halfAngle: 0.6,
    reach: 85,
    seconds: 7,
    interval: 60,
  };
  const SLIPWAY_SPOT = [...SLIPWAY_EYE, SLIPWAY_STRETCH.anchorX, SLIPWAY_STRETCH.anchorZ];
  TRACKSIDE_SPOTS.push(SLIPWAY_SPOT);
  /** Where to stand on the lock sides while the boat is in a lock, whose walls hide it from the riverbank. */
  const LOCKSIDE_SPOTS = [
    [-372.9, 4.7, -254],
    [-346.2, 4.7, -248.2],
    [-329.3, 4.7, -223.2],
    [-306.5, 4.7, -219.4],
    [-272.2, 4.7, -155.9],
    [-256, 4.7, -138],
    [-243.5, 4.7, -142.4],
  ];
  /**
   * Seeing over a lock's wall: the camera's height above the water beside the boat, how much more it needs for each metre
   * away, up to so many metres, and the width of water over which it climbs there.
   */
  const LOCK_VIEW = { height: 0.8, perMetre: 0.85, furthest: 15, climb: 2.6 };
  /** Metres that the helicopter climbs to look down between the walls of a lock. */
  const LOCK_CLIMB = 8;
  /**
   * The low camera's place off the boat: metres away, the angle off the bow, and the water it needs around it in a lock, and
   * clear of the river walls beside the slipway.
   */
  const WATERLINE = { reach: 6.17, angle: 1.136, room: 0.8, roomBySlip: 2.4 };
  const WEIR_GANTRY = [64, 7.4, 1.5];
  const WEIR_GANTRY_RANGE = 90;

  const DIRECTOR_CUTS = [
    ["trackside", 9],
    ["chase", 6],
    ["helicopter", 8],
    ["waterline", 6],
    ["trackside", 9],
    ["crew", 5],
    ["helm", 6],
    ["drone", 7],
    ["weir", 7],
    ["bow", 5],
  ];

  const DRAG_THRESHOLD = 6;

  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const scratch = new THREE.Vector3();
  const orbit = { yaw: 2.5, pitch: 0.28, distance: 11 };
  let followHeading = 0;
  let waterlineSide = 1;
  let waterlineTurn = 0;
  let helicopterAngle = 0;
  /** How far the cameras have changed over to seeing over a lock's walls, from 0 on the river to 1 in a lock. */
  let lockView = 0;
  let isCut = true;
  /** Whether the riverbank cameras are on a launch, which moored boats hide from their usual spots. */
  let isLaunchFilmed = false;
  let trackside = { spot: TRACKSIDE_SPOTS[0], heldFor: 0 };
  let director = { index: 0, elapsed: 0 };
  let sinceSlipway = SLIPWAY_STRETCH.interval;
  /** The launch from the slipway, from createLaunch, as of the last update. */
  let launch = null;
  let current = "replay";
  let shot = "trackside";

  /** Ease a vector towards a goal, or jump there on a cut. */
  function ease(vector, goal, rate, dt) {
    if (isCut) vector.copy(goal);
    else
      vector.set(
        damp(vector.x, goal.x, rate, dt),
        damp(vector.y, goal.y, rate, dt),
        damp(vector.z, goal.z, rate, dt),
      );
  }

  /** Place the camera at a point in the boat's frame of reference that ignores pitch and roll. */
  const besideBoat = (boat, heading, across, height, ahead) =>
    scratch.set(
      boat.x + Math.sin(heading) * ahead + Math.cos(heading) * across,
      height,
      boat.z + Math.cos(heading) * ahead - Math.sin(heading) * across,
    );

  /** Aim the camera, setting its field of view. */
  function aim(eye, lookAt, fov, dt) {
    camera.up.set(0, 1, 0);
    camera.position.copy(eye);
    camera.lookAt(lookAt);
    const fitted = fitToScreen(fov);
    camera.fov = isCut ? fitted : damp(camera.fov, fitted, 4, dt);
  }

  /** Widen the vertical field of view on upright screens so the boat is not cropped at the sides. */
  function fitToScreen(fov) {
    if (camera.aspect >= 1) return fov;
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(fov) / 2) / Math.sqrt(camera.aspect);
    return THREE.MathUtils.radToDeg(2 * Math.atan(halfHeight));
  }

  /** Fix the camera to the hull so it shares every bounce, looking along a local direction. */
  function mountOnHull(eye, lookAt, fov) {
    boatRoot.updateMatrixWorld();
    camera.up
      .set(0, 1, 0)
      .transformDirection(boatRoot.matrixWorld)
      .lerp(scratch.set(0, 1, 0), 0.45)
      .normalize();
    camera.position.copy(boatRoot.localToWorld(position.set(...eye)));
    camera.lookAt(boatRoot.localToWorld(target.set(...lookAt)));
    camera.fov = fitToScreen(fov);
  }

  /** Swing behind the boat with a slight lag. */
  function follow(boat, dt, { across, height, back, lookAhead, lookHeight, fov }) {
    followHeading = isCut
      ? boat.heading
      : followHeading + util.wrapAngle(boat.heading - followHeading) * (1 - Math.exp(-3.2 * dt));
    position.copy(besideBoat(boat, followHeading, across, height, -back));
    position.y = Math.max(position.y, waterFloor(position, boat));
    target.copy(besideBoat(boat, boat.heading, 0, lookHeight, lookAhead));
    aim(position, target, fov + clamp(boat.speed / 12.8, 0, 1) * 7, dt);
  }

  /** Lowest sensible camera height: above the bank when over land, and high enough to see down into a lock with the boat in it. */
  function waterFloor(point, boat) {
    const room = lockContact.clearance(point.x, point.z);
    const { ground } = world.LEVELS;
    const overBank = room < 0.6 ? ground + 0.9 : 0.35;
    if (!lockView) return overBank;
    const { height, perMetre, furthest, climb } = LOCK_VIEW;
    const range = Math.min(furthest, Math.hypot(point.x - boat.x, point.z - boat.z));
    const overWall = Math.max(ground + 0.9, height + range * perMetre);
    return lerp(overBank, lerp(overWall, 0.35, smoothstep(0, climb, room)), lockView);
  }

  /** Film from a fixed point, tracking and zooming like a trackside operator. */
  function filmFrom(boat, spot, dt, size, narrowest = 7) {
    const lead = 0.12 * Math.min(1, camera.aspect) ** 2;
    position.set(...spot);
    ease(
      target,
      scratch.set(boat.x + boat.velocityX * lead, 0.65, boat.z + boat.velocityZ * lead),
      9,
      dt,
    );
    const distance = position.distanceTo(target);
    aim(
      position,
      target,
      clamp(THREE.MathUtils.radToDeg(2 * Math.atan(size / distance)), narrowest, 58),
      dt,
    );
  }

  /** Compass bearing from the slipway camera to a point. */
  const bearingFromSlipway = (x, z) => Math.atan2(x - SLIPWAY_EYE[0], z - SLIPWAY_EYE[2]);

  /** How far the boat appears to one side of the tractor, as seen by the slipway camera. */
  const offTractor = (boat) =>
    util.wrapAngle(bearingFromSlipway(boat.x, boat.z) - bearingFromSlipway(TRACTOR[0], TRACTOR[2]));

  /** Test whether the boat is out on the river behind the tractor. */
  const isPassingSlipway = (boat) =>
    Math.abs(offTractor(boat)) < SLIPWAY_STRETCH.halfAngle &&
    Math.hypot(boat.x - SLIPWAY_EYE[0], boat.z - SLIPWAY_EYE[2]) < SLIPWAY_STRETCH.reach;

  /** Find what the slipway camera looks at: the tractor, or part of the way after it during a launch. */
  function tractorSpot() {
    const [startX, , startZ] = launchRig.slipPoint(0, 0, 0);
    const [x, , z] = launchRig.slipPoint(launch.travel() * TRACTOR_FOLLOW, 0, 0);
    return [TRACTOR[0] + x - startX, TRACTOR[1], TRACTOR[2] + z - startZ];
  }

  /** Look down the slip past the driver, tractor and trailer to the river, panning part of the way after the boat. */
  function filmSlipway(boat, dt) {
    const [tractorX, tractorY, tractorZ] = launch.travel() ? tractorSpot() : TRACTOR;
    const bearing =
      bearingFromSlipway(tractorX, tractorZ) + clamp(offTractor(boat) * 0.5, -0.27, 0.27);
    const range = Math.hypot(tractorX - SLIPWAY_EYE[0], tractorZ - SLIPWAY_EYE[2]);
    const pitch = Math.atan2(tractorY - SLIPWAY_EYE[1], range) + SLIPWAY_TILT;
    position.set(...SLIPWAY_EYE);
    scratch.set(
      SLIPWAY_EYE[0] + Math.sin(bearing) * range,
      SLIPWAY_EYE[1] + Math.tan(pitch) * range,
      SLIPWAY_EYE[2] + Math.cos(bearing) * range,
    );
    ease(target, scratch, 4, dt);
    aim(position, target, 40, dt);
  }

  /** Film a launch from the river, with the boat, trailer and tractor all in the picture until she is clear of them. */
  function filmLaunch(boat, dt) {
    const { eye, lookAt, follow: share, size } = LAUNCH_VIEW;
    const [along, across, height] = lookAt;
    const down = Math.max(0, world.slipwayPosition(boat.x, boat.z).along - along) * share;
    position.set(...launchRig.slipPoint(...eye));
    ease(target, scratch.set(...launchRig.slipPoint(along + down, across, height)), 4, dt);
    const distance = position.distanceTo(target);
    aim(position, target, THREE.MathUtils.radToDeg(2 * Math.atan(size / distance)), dt);
  }

  /** Choose the trackside position the boat is heading towards, or one beside the lock that it is in. */
  function chooseTrackside(boat, dt) {
    trackside.heldFor += dt;
    const score = ([eyeX, , eyeZ, x = eyeX, z = eyeZ]) =>
      Math.abs(
        Math.hypot(x - boat.x - boat.velocityX * 1.6, z - boat.z - boat.velocityZ * 1.6) - 9,
      );
    const spots = lockContact.isInside(boat.x, boat.z) ? LOCKSIDE_SPOTS : TRACKSIDE_SPOTS;
    const best = spots.reduce((a, b) => (score(b) < score(a) ? b : a));
    const isShotEnding = current === "replay" && shotSeconds() - director.elapsed < 2.5;
    const isHidden = !spots.includes(trackside.spot);
    const isStale =
      trackside.heldFor > 3.2 &&
      !isShotEnding &&
      (isHidden || score(trackside.spot) > score(best) * 1.5 + 14);
    if (best !== trackside.spot && (isCut || isStale)) {
      trackside = { spot: best, heldFor: 0 };
      isCut = true;
    }
  }

  const SHOTS = {
    chase: (boat, dt) =>
      follow(boat, dt, {
        across: 0,
        height: 2.5,
        back: 7.4,
        lookAhead: 3.2,
        lookHeight: 0.8,
        fov: 52,
      }),
    helm: () => mountOnHull([-0.2, 1.8, -0.96], [-0.04, 0.8, 3], 74),
    bow: () => mountOnHull([0, 1.45, 1.55], [0, 0.45, 7], 78),
    crew: () => mountOnHull([0.42, 1.42, 2.3], [-0.12, 0.85, -1.2], 66),
    waterline: (boat, dt) => {
      const heading = (followHeading = isCut
        ? boat.heading
        : followHeading + util.wrapAngle(boat.heading - followHeading) * (1 - Math.exp(-2.4 * dt)));
      chooseWaterlineSide(boat, heading);
      const turn = waterlineTurnWanted(boat, heading);
      waterlineTurn = isCut ? turn : damp(waterlineTurn, turn, 3, dt);
      position.copy(waterlineSpot(boat, heading, waterlineTurn, 0.75));
      position.y = Math.max(position.y, waterFloor(position, boat));
      aim(position, target.set(boat.x, 0.62, boat.z), 46, dt);
    },
    trackside: (boat, dt) => {
      if (isLaunchFilmed !== launch.holdsBoat()) {
        isLaunchFilmed = launch.holdsBoat();
        isCut = true;
      }
      if (isLaunchFilmed) {
        filmLaunch(boat, dt);
        return;
      }
      chooseTrackside(boat, dt);
      if (trackside.spot === SLIPWAY_SPOT) filmSlipway(boat, dt);
      else filmFrom(boat, trackside.spot, dt, 3.8);
    },
    slipway: filmSlipway,
    launch: filmLaunch,
    weir: (boat, dt) => filmFrom(boat, WEIR_GANTRY, dt, 6, 3.5),
    helicopter: (boat, dt) => {
      helicopterAngle += dt * 0.11;
      position.set(
        boat.x + Math.sin(helicopterAngle) * 19,
        11.5 + LOCK_CLIMB * lockView,
        boat.z + Math.cos(helicopterAngle) * 19,
      );
      target.set(boat.x + boat.velocityX * 0.15, 0.4, boat.z + boat.velocityZ * 0.15);
      aim(position, target, 40, dt);
    },
    drone: (boat, dt) => {
      followHeading = isCut
        ? boat.heading
        : followHeading + util.wrapAngle(boat.heading - followHeading) * (1 - Math.exp(-1.6 * dt));
      position.copy(besideBoat(boat, followHeading, 0, 27, -12));
      target.copy(besideBoat(boat, followHeading, 0, 0, 5));
      aim(position, target, 44, dt);
    },
    orbit: (boat, dt) => {
      const flat = Math.cos(orbit.pitch) * orbit.distance;
      position.set(
        boat.x + Math.sin(orbit.yaw) * flat,
        0.7 + Math.sin(orbit.pitch) * orbit.distance,
        boat.z + Math.cos(orbit.yaw) * flat,
      );
      position.y = Math.max(position.y, waterFloor(position, boat));
      aim(position, target.set(boat.x, 0.7, boat.z), 48, dt);
    },
  };

  /** Metres of open water to one side of the boat. */
  const roomBeside = (boat, heading, across) =>
    lockContact.clearance(boat.x + Math.cos(heading) * across, boat.z - Math.sin(heading) * across);

  /** Place the low camera off one bow, turned some way further round the boat. */
  function waterlineSpot(boat, heading, turn, height) {
    const angle = waterlineSide * WATERLINE.angle + turn;
    const { reach } = WATERLINE;
    return besideBoat(boat, heading, Math.sin(angle) * reach, height, Math.cos(angle) * reach);
  }

  /** Find how far round the boat the low camera has to go to lie on the water in a lock or by the slipway: not at all elsewhere. */
  function waterlineTurnWanted(boat, heading) {
    const isInLock = lockContact.isInside(boat.x, boat.z);
    if (!isInLock && !launch.isCarrying()) return 0;
    const least = isInLock ? WATERLINE.room : WATERLINE.roomBySlip;
    for (let turn = 0; turn < Math.PI; turn += 0.15)
      for (const side of [-waterlineSide, waterlineSide]) {
        const { x, z } = waterlineSpot(boat, heading, turn * side, 0);
        if (lockContact.clearance(x, z) > least) return turn * side;
      }
    return 0;
  }

  /** Keep the low camera on one side of the boat, cutting across only when a bank gets in the way. */
  function chooseWaterlineSide(boat, heading) {
    const here = roomBeside(boat, heading, waterlineSide * 6);
    const there = roomBeside(boat, heading, -waterlineSide * 6);
    if (!(isCut ? there > here : here < 0.5 && there > 3)) return;
    waterlineSide = -waterlineSide;
    isCut = true;
  }

  const VIEWS = [
    { id: "replay", name: "Replay (auto cuts)" },
    { id: "chase", name: "Chase" },
    { id: "helm", name: "Helm's eye" },
    { id: "bow", name: "Bow" },
    { id: "crew", name: "Crew, looking aft" },
    { id: "waterline", name: "Waterline" },
    { id: "trackside", name: "Riverbank cameras" },
    { id: "slipway", name: "Slipway" },
    { id: "weir", name: "Weir gantry" },
    { id: "helicopter", name: "Helicopter" },
    { id: "drone", name: "Drone" },
    { id: "orbit", name: "Free orbit (drag, scroll)" },
  ];

  /** Switch to a view by id, cutting straight to it. */
  function select(id) {
    if (!VIEWS.some((view) => view.id === id)) return;
    current = id;
    director = { index: 0, elapsed: 0 };
    shot = id === "replay" ? DIRECTOR_CUTS[0][0] : id;
    isCut = true;
  }

  /** Cut to the boat's new position in the same view; the replay starts again from its first shot. */
  const cut = () => select(current);

  /** Move forwards or backwards through the list of views. */
  function cycle(direction) {
    const index = VIEWS.findIndex((view) => view.id === current);
    select(VIEWS[(index + direction + VIEWS.length) % VIEWS.length].id);
  }

  /** Seconds the director holds the current shot. */
  const shotSeconds = () =>
    shot === "slipway" ? SLIPWAY_STRETCH.seconds : DIRECTOR_CUTS[director.index][1];

  /** Have the director hold the shot of a launch while the trailer has the boat, then start again on its usual round. */
  function directLaunch(holdsBoat) {
    if (holdsBoat === (shot === "launch")) return;
    director = { index: 0, elapsed: 0 };
    shot = holdsBoat ? "launch" : DIRECTOR_CUTS[0][0];
    isCut = true;
  }

  /** Move the director on when the shot has run its time, breaking off to the slipway as the boat passes it. */
  function direct(boat, dt) {
    director.elapsed += dt;
    sinceSlipway += dt;
    if (sinceSlipway > SLIPWAY_STRETCH.interval && director.elapsed > 3 && isPassingSlipway(boat)) {
      director.elapsed = 0;
      sinceSlipway = 0;
      shot = "slipway";
      isCut = true;
    }
    if (director.elapsed < shotSeconds()) return;
    director = { index: (director.index + 1) % DIRECTOR_CUTS.length, elapsed: 0 };
    const isOutOfRange =
      Math.hypot(boat.x - WEIR_GANTRY[0], boat.z - WEIR_GANTRY[2]) > WEIR_GANTRY_RANGE;
    if (DIRECTOR_CUTS[director.index][0] === "weir" && isOutOfRange)
      director.index = (director.index + 1) % DIRECTOR_CUTS.length;
    shot = DIRECTOR_CUTS[director.index][0];
    isCut = true;
  }

  /** Change gradually between seeing over the river's banks and over the walls of a lock. */
  function adjustToLock(boat, dt) {
    const wanted = lockContact.isInside(boat.x, boat.z) ? 1 : 0;
    const eased = isCut ? wanted : damp(lockView, wanted, 1.5, dt);
    lockView = Math.abs(eased - wanted) < 0.001 ? wanted : eased;
  }

  /**
   * Position the camera for this frame.
   * @param {object} boat The lifeboat's state, from dynamics.
   * @param {number} dt Seconds since the last frame.
   * @param {object} currentLaunch The launch from the slipway, from createLaunch.
   */
  function update(boat, dt, currentLaunch) {
    launch = currentLaunch;
    adjustToLock(boat, dt);
    if (current === "replay") {
      directLaunch(launch.holdsBoat());
      if (shot !== "launch") direct(boat, dt);
    }
    camera.near = ["helm", "bow", "crew"].includes(shot) ? 0.08 : 0.3;
    SHOTS[shot](boat, dt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    isCut = false;
  }

  let drag = null;
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, isMoving: false };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!event.buttons || drag?.id !== event.pointerId) return;
    const across = event.clientX - drag.x;
    const down = event.clientY - drag.y;
    if (!drag.isMoving && Math.hypot(across, down) < DRAG_THRESHOLD) return;
    if (current !== "orbit") select("orbit");
    if (drag.isMoving) {
      orbit.yaw -= across * 0.006;
      orbit.pitch = clamp(orbit.pitch + down * 0.005, 0.02, 1.45);
    }
    Object.assign(drag, { x: event.clientX, y: event.clientY, isMoving: true });
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      orbit.distance = clamp(orbit.distance * Math.exp(event.deltaY * 0.001), 4, 75);
    },
    { passive: false },
  );

  return {
    VIEWS,
    select,
    cycle,
    cut,
    update,
    currentId: () => current,
    shotId: () => shot,
    hidesHelm: () => shot === "helm",
  };
};
