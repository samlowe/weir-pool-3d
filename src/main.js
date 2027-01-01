/* Sets the scene up, reads the controls and runs the frame loop. */
(() => {
  const { riverFlow } = WeirPool;
  const PHYSICS_STEP = 1 / 120;
  const MAX_FRAME = 0.1;
  const LONGEST_SKIP = 600;
  const DRIVE_KEYS = {
    ArrowUp: "ahead",
    KeyW: "ahead",
    ArrowDown: "astern",
    KeyS: "astern",
    ArrowLeft: "port",
    KeyA: "port",
    ArrowRight: "starboard",
    KeyD: "starboard",
  };
  const SLIDER_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  const VIEW_KEYS = [
    "Digit1",
    "Digit2",
    "Digit3",
    "Digit4",
    "Digit5",
    "Digit6",
    "Digit7",
    "Digit8",
    "Digit9",
    "Digit0",
    "Minus",
    "Equal",
  ];
  /** Colours of those who paddle about the slipway by Ham House's car park. */
  const HAM_PADDLEBOARDERS = [
    { board: 0xd9477a, vest: 0x2458a6, top: 0x20242b, hair: 0x17120f, skin: 0x8d5a3c },
    {
      board: 0x5fae4d,
      pad: 0x3a4a3c,
      vest: 0xe9c22e,
      top: 0x6d3a55,
      hair: 0xa9824f,
      hasPonytail: true,
    },
  ];
  const KAYAKERS = [
    { hull: 0xe07b1c, blade: 0xf0d23c, vest: 0xc92a24, top: 0x2f4a5c, cap: 0x24405c },
    {
      hull: 0x2f8fc4,
      blade: 0xf1f1ec,
      vest: 0xe8641e,
      top: 0x3f6f5a,
      hair: 0x6b4a2c,
      hasPonytail: true,
    },
  ];
  const CLUB_KAYAKERS = [
    { livery: "red", colors: { vest: 0x23365c, top: 0xf1ebe0, blade: 0x20242b, cap: 0xe5e1d5 } },
    { livery: "blue", colors: { vest: 0xc63d24, top: 0x22394a, blade: 0x20242b } },
    {
      livery: "yellow",
      colors: { vest: 0x27465f, top: 0x6d3a55, blade: 0x20242b, hasPonytail: true },
    },
  ];
  const PADDLEBOARDERS = [
    { board: 0x1f9aa8, vest: 0xe8641e, top: 0x31475c, hair: 0x4a3222 },
    {
      board: 0xe9b63a,
      pad: 0x5b6670,
      rail: 0x2c5f8a,
      vest: 0x7a2f6b,
      top: 0xd9dfe2,
      bottoms: 0x2a4a45,
      skin: 0x8d5a3c,
      hair: 0x17120f,
      hasPonytail: true,
    },
  ];
  const STATUS_SECONDS = 1;
  /** Milliseconds between drawings of the minimap, on which nothing moves as much as a pixel in that time. */
  const CHART_INTERVAL = 50;
  const WARM_UP_SECONDS = 5;
  /** Time in each frame to spend on building the reaches that are not needed yet: the least, in milliseconds, and share of a slow frame. */
  const BUILDING_TIME = { least: 5, share: 0.2 };
  /** Metres past the haze to have reaches ready, as the camera may be some way from the boat. */
  const BUILDING_MARGIN = 250;
  /** Metres past the haze within which reaches must be fields-ready (protected simulation window). */
  const SIMULATE_MARGIN = 400;
  /** Metres past the haze within which upcoming reaches are pre-built incrementally between frames. */
  const PRELOAD_MARGIN = 550;
  /** Metres past the haze beyond which reaches are evicted (450 m hysteresis past PRELOAD_MARGIN). */
  const EVICT_MARGIN = 1000;
  /**
   * Metres within which reaches must be built before the boat is shown at the usual start or the launch. Radnor Gardens, about
   * 926 m off, is out of sight there behind the locks and the wooded bend, and is built in the background.
   */
  const BOOT_REVEAL_RADIUS = 820;
  /** Metres within which reaches must be ready to simulate before the boat is shown at the usual start or the launch. */
  const BOOT_SIMULATE_RADIUS = 860;
  /** Metres around the boat within which shadow casters behind the camera stay visible so their shadows do not pop. */
  const SHADOW_KEEP_RADIUS = 140;
  /** Metres that the tractor and trailer may move from where they are parked, in launching the lifeboat. */
  const SLIPWAY_TRAVEL = 30;
  /** Share of the haze distance beyond which scenery is omitted from rippled water reflections. */
  const REFLECTION_HAZE_SHARE = 1.0;
  /**
   * Effective-distance thresholds (metres at 50 deg FOV) for foliage LOD in the main view, with hysteresis. Each quality tier sets its
   * own for reflections, as reflectionLodDistance.
   */
  const LOD_THRESHOLDS = { enter1: 700, exit1: 650 };
  const TAN_HALF_BASE_FOV = Math.tan(THREE.MathUtils.degToRad(25));
  /** Squared boat displacement (metres^2) that forces a shadow refresh under 30 Hz shadow cadence. */
  const SHADOW_MOVE_LIMIT_SQ = 3 * 3;
  const isHiDpi = window.devicePixelRatio >= 2;
  /** Ordered quality tiers from full quality (0) to minimum (5), degrading cheap levers before viewport scale. */
  const QUALITY_TIERS = [
    {
      reflectionEdge: 768,
      reflectionInterval: 1,
      reflectionSamples: 4,
      reflectionLodDistance: 700,
      shadowPixels: 2048,
      shadowInterval: 1,
      lodScale: 1.0,
      scale: 1.0,
    },
    {
      reflectionEdge: 640,
      reflectionInterval: 1,
      reflectionSamples: 0,
      reflectionLodDistance: 250,
      shadowPixels: 2048,
      shadowInterval: 1,
      lodScale: 1.0,
      scale: 1.0,
    },
    {
      reflectionEdge: 512,
      reflectionInterval: 1,
      reflectionSamples: 0,
      reflectionLodDistance: 250,
      shadowPixels: 1024,
      shadowInterval: 2,
      lodScale: 0.95,
      scale: 1.0,
    },
    {
      reflectionEdge: 512,
      reflectionInterval: 1,
      reflectionSamples: 0,
      reflectionLodDistance: 250,
      shadowPixels: 1024,
      shadowInterval: 2,
      lodScale: 0.9,
      scale: 0.85,
    },
    {
      reflectionEdge: 512,
      reflectionInterval: 1,
      reflectionSamples: 0,
      reflectionLodDistance: 250,
      shadowPixels: 1024,
      shadowInterval: 2,
      lodScale: 0.85,
      scale: 0.7,
    },
    {
      reflectionEdge: 448,
      reflectionInterval: 1,
      reflectionSamples: 0,
      reflectionLodDistance: 250,
      shadowPixels: 1024,
      shadowInterval: 2,
      lodScale: 0.8,
      scale: isHiDpi ? 0.55 : 0.45,
    },
  ];
  const MAX_PIXEL_RATIO = window.matchMedia("(pointer: coarse)").matches ? 1.5 : 2;
  const element = (id) => document.getElementById(id);
  const loading = element("loading");
  const resumedOptions = WeirPool.resume.take();
  const options =
    resumedOptions ??
    new URLSearchParams([
      ...new URLSearchParams(location.hash.slice(1)),
      ...new URLSearchParams(location.search),
    ]);

  WeirPool.effects.applyAddress(options);

  const canvas = element("scene");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isHiDpi,
    powerPreference: "high-performance",
  });
  if (!renderer.capabilities.isWebGL2) {
    explainMissingWebGL2();
    return;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 3000);
  const conditions = WeirPool.createConditions();
  const startingCondition = conditions.fromAddress(options);
  const sky = WeirPool.createSky(renderer, scene, startingCondition);
  let reflectionStandIn = new THREE.WebGLRenderTarget(1, 1);
  const water = WeirPool.createWater(renderer, sky);
  const spray = WeirPool.createSpray(sky);
  addToScene([water.group, spray.group], { isReflected: false });
  const lifeboat = WeirPool.createLifeboat();
  addToScene([lifeboat.root]);
  const traffic = WeirPool.createRiverTraffic({
    eight: WeirPool.createRowingBoat({ seats: 8 }),
    scull: WeirPool.createRowingBoat({ seats: 1 }),
    coach: WeirPool.createCoachLaunch(),
    riverLane: WeirPool.reaches.find("petersham") && {
      eight: WeirPool.createRowingBoat({ seats: 8 }),
      coach: WeirPool.createCoachLaunch(),
    },
    clubKayaks:
      WeirPool.reaches.find("richmond") &&
      CLUB_KAYAKERS.map((options) => WeirPool.createKayak(options)),
    paddleboarders: PADDLEBOARDERS.map((colors) => WeirPool.createPaddleboarder({ colors })),
    belle: WeirPool.createYarmouthBelle(),
    ferry: WeirPool.createHammertonsFerry(),
    locals: {
      paddleboarders: HAM_PADDLEBOARDERS.map((colors) => WeirPool.createPaddleboarder({ colors })),
      kayaks: KAYAKERS.map((colors) => WeirPool.createKayak({ colors })),
    },
  });
  const wildlife = WeirPool.createWildlife();
  const herons = WeirPool.createHerons({ roosts: WeirPool.listHeronRoosts() });
  const launch = WeirPool.createLaunch();
  const dynamics = WeirPool.createDynamics(traffic.craft, launch);
  const places = WeirPool.createPlaces(dynamics.start);
  const cameras = WeirPool.createCameras(camera, lifeboat.root, canvas);
  const audio = WeirPool.createAudio();
  const structures = WeirPool.createStructures();
  const footbridgePeople = WeirPool.createFootbridgePeople(structures.footbridge);
  const slipway = WeirPool.createSlipway();
  const lockPeople = WeirPool.createLockPeople();
  const pontoonWatcher = WeirPool.createPontoonWatcher();
  const { boat } = dynamics;
  lifeboat.root.rotation.order = "YXZ";
  const unreflectedActors = [footbridgePeople.group, lockPeople.group, pontoonWatcher.mesh];
  const unreflected = [spray.group, ...unreflectedActors];
  for (const { group } of [structures, slipway]) WeirPool.occlusion.shade(group);
  addToScene([structures.group, traffic.group, wildlife.group, herons.group, slipway.group]);
  addToScene(unreflectedActors, { isReflected: false });
  const reachBuilder = WeirPool.createReachBuilder({
    claimReach: water.claimReach,
    releaseReach: water.releaseReach,
    tileCountFor: water.tileCountFor,
    freeSlotCount: water.freeSlotCount,
    isClaimed: water.isClaimed,
    addReachSurface: water.addReachSurface,
    onReachReady: (id) => traffic.onReachReady(id),
    addScenery: addReach,
    removeReach,
  });
  const fixedScenery = [structures.group];
  for (const createScenery of [
    WeirPool.createFerryRoad,
    WeirPool.createQuayWest,
    WeirPool.createFerrySlipway,
    WeirPool.createFootbridgeBeach,
    WeirPool.createWharf,
    WeirPool.createWharfBoathouse,
    WeirPool.createWharfFlats,
    WeirPool.createRiversideFlats,
    WeirPool.createManorRoadFlats,
    WeirPool.lensbury.create,
    WeirPool.createTwickenhamRoad,
    WeirPool.createBoatTestReach,
    WeirPool.createMallardPlace,
    WeirPool.createLockIslands,
    () => {
      const landscape = WeirPool.createLandscape({ postpone: reachBuilder.postpone });
      if (landscape.userData.shared) reachBuilder.initWorker(landscape.userData.shared);
      return landscape;
    },
    WeirPool.createObelisk,
  ]) {
    const scenery = WeirPool.occlusion.shade(createScenery());
    addToScene([scenery]);
    fixedScenery.push(scenery);
  }
  const flagged = fixedScenery.filter(({ userData }) => userData.animateFlags);
  const weirPoolPeople = WeirPool.createWeirPoolPeople(fixedScenery);
  unreflected.push(weirPoolPeople.group);
  addToScene([weirPoolPeople.group], { isReflected: false });
  const hazyScenery = findHazyScenery([...fixedScenery, weirPoolPeople.group]);
  /**
   * What is shown or hidden as a whole because its parts move or are shown by scripts of their own. Each extent is padded
   * to cover that movement. The water already leaves out those that are not reflected.
   */
  const cullableGroups = [
    { object: footbridgePeople.group, pad: 4, isReflected: false },
    { object: lockPeople.group, pad: 4, isReflected: false },
    { object: pontoonWatcher.mesh, pad: 2, isReflected: false },
    {
      object: slipway.group,
      pad: SLIPWAY_TRAVEL,
      isReflected: true,
      isAlwaysVisible: () => launch.isRunning(),
    },
  ].map((group) => ({ ...group, extent: measureGroupExtent(group.object, group.pad) }));
  scene.traverse((object) => object.geometry && WeirPool.util.releaseGeometry(object));

  const held = new Set();
  const touch = WeirPool.createTouchControls(takeHelm);
  let isAutopilot = true;
  let isPaused = false;
  let didBuildLastFrame = false;
  let tierIndex = 0;
  let bestAllowedTier = 0;
  let wasTierImproved = false;
  let quality = 1;
  let slowFrameFull = 18.5;
  let slowFrameBlur = 24;
  let descent = null;
  let pendingShadowPixels = null;
  let shadowInterval = 1;
  let framesSinceShadow = 0;
  let shadowDirty = true;
  const lastShadowFocus = new THREE.Vector2(NaN, NaN);
  const pendingUploads = [];
  const residentReaches = new Map();
  const uploadedTextures = new WeakSet();
  let travelId = 0;
  let isCommitting = false;
  let isTravelPaused = false;
  let shownView = "";
  let shownStatus = "";
  let shownKnots = 0;
  let chartDrawnAt = -Infinity;
  let statusShownFor = 0;
  let frameAverage = 16;
  let sinceQualityCheck = -WARM_UP_SECONDS;
  let accumulator = 0;
  let time = 0;
  let lastFrame = performance.now();

  /** Say on the loading screen that the browser lacks WebGL 2, without which the water cannot be drawn. */
  function explainMissingWebGL2() {
    loading.querySelector(".spinner").hidden = true;
    loading.querySelector(".message").textContent =
      "This needs WebGL 2, which your browser or device doesn't offer. Try an up-to-date browser.";
    WeirPool.usage.countEvent("failed-to-start", "3D scene failed to start");
  }

  /**
   * Add objects to the scene and set the browser to compile their shaders at once, so that it does so while the rest of the
   * scene is being built and the first frame need not wait. Anything missed is compiled when first drawn, as usual.
   * @param {THREE.Object3D[]} objects What to add. The sky and its light must be there already, as shaders depend on them.
   * @param {{isReflected: boolean}} [options] Whether the objects are also seen in the river, which takes shaders of its own.
   */
  function addToScene(objects, { isReflected = true } = {}) {
    scene.add(...objects);
    const targets = isReflected && reflectionStandIn ? [reflectionStandIn, null] : [null];
    for (const target of targets) {
      renderer.setRenderTarget(target);
      for (const object of objects) renderer.compile(object, camera, scene);
    }
    renderer.getContext().flush();
  }

  /** Register a reach already added to the scene for culling, reflection refresh, and geometry release. */
  function registerReach(scenery, id) {
    const groups = findHazyScenery([scenery]);
    hazyScenery.push(...groups);
    if (id) residentReaches.set(id, { scenery, groups });
    water.invalidateReflection();
    shadowDirty = true;
    scenery.traverse((object) => object.geometry && WeirPool.util.releaseGeometry(object));
  }

  /** Add a reach's scenery to the scene immediately, registering it for culling and releasing CPU geometry. */
  function addReachNow(scenery, id) {
    addToScene([scenery]);
    registerReach(scenery, id);
  }

  /** Collect un-uploaded GPU textures and one representative mesh per unique material for paced reach staging. */
  function enqueueReach(scenery, id) {
    const textures = [];
    const seenTextures = new Set();
    const meshes = [];
    const seenMaterials = new Set();
    const seenMeshes = new Set();
    scenery.traverse((object) => {
      if (!object.isMesh || !object.material) return;
      for (const material of [object.material].flat()) {
        if (!seenMaterials.has(material)) {
          seenMaterials.add(material);
          if (!seenMeshes.has(object)) {
            seenMeshes.add(object);
            meshes.push(object);
          }
        }
        const candidates = [material.map, ...(material.userData?.textures ?? [])];
        for (const texture of candidates) {
          if (!texture || seenTextures.has(texture) || uploadedTextures.has(texture)) continue;
          seenTextures.add(texture);
          textures.push(texture);
        }
      }
    });
    pendingUploads.push({ id, scenery, textures, meshes, texIndex: 0, meshIndex: 0 });
  }

  /** Add a reach's scenery immediately when built synchronously, or stage its GPU uploads across frames. */
  function addReach(scenery, { immediate = false, id } = {}) {
    if (immediate) addReachNow(scenery, id);
    else enqueueReach(scenery, id);
  }

  /** Unconditionally tear down a reach's staged/resident scenery, tidal surface, pool slots, and local actors. */
  function removeReach(id) {
    for (let i = pendingUploads.length - 1; i >= 0; i--) {
      if (pendingUploads[i].id !== id) continue;
      const [entry] = pendingUploads.splice(i, 1);
      WeirPool.util.disposeObject(entry.scenery);
    }
    const resident = residentReaches.get(id);
    if (resident) {
      scene.remove(resident.scenery);
      for (const group of resident.groups) {
        const index = hazyScenery.indexOf(group);
        if (index >= 0) hazyScenery.splice(index, 1);
      }
      WeirPool.util.disposeObject(resident.scenery);
      residentReaches.delete(id);
      if (id === "richmond") WeirPool.richmondBridgePeople?.dispose?.();
      if (id === "richmond") WeirPool.richmondCafePeople?.dispose();
      if (id === "richmond-riverside") WeirPool.richmondStrollers?.dispose();
      if (id === "richmond-riverside") WeirPool.whiteCrossPeople?.dispose();
      if (id === "radnor") WeirPool.radnorGardensPeople?.dispose();
      if (id === "eel-pie") WeirPool.eelPiePeople?.dispose();
      if (id === "ham-house") WeirPool.hamHouseDeckchairs?.dispose();
    }
    water.removeReachSurface(id);
    water.releaseReach(id);
    traffic.onReachReleased(id);
    WeirPool.world.releaseReach(id);
    riverFlow.releaseReach(id);
    if (!WeirPool.bakedFields?.keepRaw && WeirPool.BAKED_FIELDS) delete WeirPool.BAKED_FIELDS[id];
    water.invalidateReflection();
    shadowDirty = true;
  }

  /** Advance the front staged reach by uploading one texture or compiling up to two representative materials. */
  function stepPendingUploads() {
    if (!pendingUploads.length) return false;
    const entry = pendingUploads[0];
    if (entry.texIndex < entry.textures.length) {
      const texture = entry.textures[entry.texIndex++];
      if (!uploadedTextures.has(texture)) {
        renderer.initTexture(texture);
        uploadedTextures.add(texture);
      }
      return true;
    }
    if (entry.meshIndex < entry.meshes.length) {
      const end = Math.min(entry.meshIndex + 2, entry.meshes.length);
      const targets = reflectionStandIn ? [reflectionStandIn, null] : [null];
      for (const target of targets) {
        renderer.setRenderTarget(target);
        for (let i = entry.meshIndex; i < end; i++)
          renderer.compile(entry.meshes[i], camera, scene);
      }
      renderer.setRenderTarget(null);
      renderer.getContext().flush();
      entry.meshIndex = end;
      return true;
    }
    pendingUploads.shift();
    scene.add(entry.scenery);
    registerReach(entry.scenery, entry.id);
    if (entry.id) reachBuilder.markResident(entry.id);
    return true;
  }

  /** Immediately finalize any staged reaches matching predicate, returning whether any were flushed. */
  function flushPendingUploads(predicate = () => true) {
    let flushed = false;
    for (let i = pendingUploads.length - 1; i >= 0; i--) {
      if (!predicate(pendingUploads[i])) continue;
      const [entry] = pendingUploads.splice(i, 1);
      addReachNow(entry.scenery, entry.id);
      if (entry.id) reachBuilder.markResident(entry.id);
      flushed = true;
    }
    return flushed;
  }

  /** Find how far from the boat the reaches have to be ready, in metres. */
  const buildingReach = () => scene.fog.far + BUILDING_MARGIN;

  /** Find how far from the boat reaches must stay fields-ready (protected simulation window). */
  const simulateReach = () => scene.fog.far + SIMULATE_MARGIN;

  /** Find how far from the boat upcoming reaches are pre-built incrementally, in metres. */
  const preloadReach = () => scene.fog.far + PRELOAD_MARGIN;

  /** Find how far from the boat reaches are evicted, in metres. */
  const evictReach = () => scene.fog.far + EVICT_MARGIN;

  /**
   * Get on with staging GPU uploads, evicting far reaches, or building upcoming reaches within the preload horizon.
   * @returns {boolean} Whether any upload or reach-building work ran on this frame.
   */
  function buildReachesAhead(elapsed) {
    let didWork = stepPendingUploads();
    if (!didWork) {
      didWork = reachBuilder.work(
        boat,
        Math.max(BUILDING_TIME.least, Math.min(elapsed, 250) * BUILDING_TIME.share),
        {
          preloadRadius: preloadReach(),
          simulateRadius: simulateReach(),
          evictRadius: evictReach(),
        },
      );
    }
    return didWork;
  }

  /** Find a sphere round a piece of scenery in the world, by the sphere given to it if it has one, or null if it is empty. */
  function measurePiece(piece) {
    if (piece.boundingSphere && !piece.boundingSphere.isEmpty())
      return piece.boundingSphere.clone().applyMatrix4(piece.matrixWorld);
    const box = new THREE.Box3().setFromObject(piece);
    return box.isEmpty() ? null : box.getBoundingSphere(new THREE.Sphere());
  }

  /**
   * Find a sphere round everything drawn in a group, which must already be in its place in the world.
   * @param {THREE.Object3D} object The group or single mesh.
   * @param {number} [pad] Metres to add to the sphere's radius, for parts that move.
   * @returns {THREE.Sphere} The sphere.
   */
  function measureGroupExtent(object, pad = 0) {
    const extent = new THREE.Sphere().makeEmpty();
    object.traverse((piece) => {
      const pieceExtent = piece.isMesh && measurePiece(piece);
      if (pieceExtent) extent.union(pieceExtent);
    });
    extent.radius += pad;
    return extent;
  }

  /**
   * Find everything in the scenery that fades into the haze, grouped by top-level container with a coarse union sphere.
   * @param {THREE.Object3D[]} scenery Scenery that never moves, and whose pieces nothing else shows or hides.
   * @returns {Array<{extent: THREE.Sphere, pieces: Array<{piece: THREE.Object3D, extent: THREE.Sphere, castsShadow: boolean, plantLod: object|null,
   *   isGrassTufts: boolean}>, wasHidden: boolean}>}
   *   The groups, each with a union sphere around its fogged pieces.
   */
  function findHazyScenery(scenery) {
    const groups = [];
    scene.updateMatrixWorld();
    for (const group of scenery) {
      const pieces = [];
      const groupExtent = new THREE.Sphere().makeEmpty();
      group.traverse((piece) => {
        if (!piece.material || ![piece.material].flat().every((material) => material.fog)) return;
        const extent = measurePiece(piece);
        if (!extent) return;
        groupExtent.union(extent);
        pieces.push({
          piece,
          extent,
          castsShadow: Boolean(piece.castShadow),
          plantLod: piece.userData.plantLod ?? null,
          isGrassTufts: Boolean(piece.userData.grassTufts),
        });
      });
      if (pieces.length) groups.push({ extent: groupExtent, pieces, wasHidden: false });
    }
    return groups;
  }

  const cameraAhead = new THREE.Vector3();
  const viewProjection = new THREE.Matrix4();
  const viewFrustum = new THREE.Frustum();

  /** Tell whether a bounding sphere lies within shadow-casting distance of a focus point in XZ. */
  function isWithinShadowRange(sphere, focus) {
    const dx = sphere.center.x - focus.x;
    const dz = sphere.center.z - focus.z;
    const reach = SHADOW_KEEP_RADIUS + sphere.radius;
    return dx * dx + dz * dz < reach * reach;
  }

  /** Select the foliage LOD level for a visible plant batch using FOV-scaled distance and hysteresis. */
  function updatePlantLod(piece, plantLod, effectiveDist, lodScale, isReflection) {
    if (isReflection) {
      const { reflectionLodDistance } = QUALITY_TIERS[tierIndex];
      const reflectionLod = effectiveDist < reflectionLodDistance * lodScale ? 1 : 2;
      WeirPool.plantBatches.setLod(piece, reflectionLod);
      return;
    }
    let next = plantLod.current;
    if (effectiveDist < LOD_THRESHOLDS.exit1 * lodScale) next = 0;
    else if (effectiveDist > LOD_THRESHOLDS.enter1 * lodScale) next = 1;
    plantLod.current = next;
    WeirPool.plantBatches.setLod(piece, next);
  }

  /**
   * Hide scenery outside the view frustum or beyond the haze distance ahead of a camera, keeping nearby shadow casters
   * visible when rendering the main shadowed pass, and update foliage LODs for visible plant batches.
   * @param {THREE.Camera} [viewCamera] Camera whose frustum and forward direction are tested; defaults to the main camera.
   * @param {number} [maxDistance] Distance ahead of the camera beyond which scenery is hidden; defaults to scene.fog.far.
   * @param {{x: number, z: number}|null} [shadowFocus] Boat position for keeping nearby shadow casters visible, or null.
   * @param {{isReflection?: boolean}} [viewOptions] Whether this pass is the planar water reflection pass.
   */
  function hideHazyScenery(
    viewCamera = camera,
    maxDistance = scene.fog.far,
    shadowFocus = null,
    { isReflection = false } = {},
  ) {
    viewCamera.updateMatrixWorld();
    viewProjection.multiplyMatrices(viewCamera.projectionMatrix, viewCamera.matrixWorldInverse);
    viewFrustum.setFromProjectionMatrix(viewProjection);
    viewCamera.getWorldDirection(cameraAhead);
    const limit = maxDistance + viewCamera.position.dot(cameraAhead);
    const fovScale = Math.tan(THREE.MathUtils.degToRad(viewCamera.fov * 0.5)) / TAN_HALF_BASE_FOV;
    const { lodScale } = QUALITY_TIERS[tierIndex];
    const hasTufts = !isReflection && WeirPool.effects.isActive("grassTufts");
    for (const { object, extent, isReflected, isAlwaysVisible } of cullableGroups) {
      if (isReflection && !isReflected) continue;
      const inFog = extent.center.dot(cameraAhead) - extent.radius < limit;
      object.visible =
        Boolean(isAlwaysVisible?.()) ||
        (inFog && viewFrustum.intersectsSphere(extent)) ||
        (shadowFocus !== null && isWithinShadowRange(extent, shadowFocus));
    }
    for (const group of hazyScenery) {
      const groupInFog = group.extent.center.dot(cameraAhead) - group.extent.radius < limit;
      const groupInView = groupInFog && viewFrustum.intersectsSphere(group.extent);
      const groupInShadow = shadowFocus !== null && isWithinShadowRange(group.extent, shadowFocus);
      if (!groupInView && !groupInShadow) {
        if (!group.wasHidden) {
          for (const { piece } of group.pieces) piece.visible = false;
          group.wasHidden = true;
        }
        continue;
      }
      group.wasHidden = false;
      for (const { piece, extent, castsShadow, plantLod, isGrassTufts } of group.pieces) {
        if (isGrassTufts && !(hasTufts && WeirPool.grass.isTuftCellInRange(viewCamera, extent))) {
          piece.visible = false;
          continue;
        }
        const inFog = extent.center.dot(cameraAhead) - extent.radius < limit;
        const inView = inFog && viewFrustum.intersectsSphere(extent);
        const inShadow =
          shadowFocus !== null && castsShadow && isWithinShadowRange(extent, shadowFocus);
        const visible = inView || inShadow;
        piece.visible = visible;
        if (visible && plantLod) {
          const dist = Math.max(0, viewCamera.position.distanceTo(extent.center) - extent.radius);
          updatePlantLod(piece, plantLod, dist * fovScale, lodScale, isReflection);
        }
      }
    }
  }

  /** Show on an icon button, and in its tooltip, whether what it controls is on. */
  function showToggle(id, isOn, key) {
    const button = element(id);
    button.setAttribute("aria-pressed", String(isOn));
    button.title = `${button.getAttribute("aria-label")}: ${isOn ? "on" : "off"} (${key})`;
  }

  /** Hand control to the autopilot or the player. The autopilot cannot take a boat off the trailer, so it calls a launch off. */
  function setAutopilot(on) {
    if (on && launch.holdsBoat()) resetBoat();
    if (on && !isAutopilot) dynamics.rejoinRoute();
    if (on) touch.release();
    isAutopilot = on;
    showToggle("autopilot", on, "P");
    showStatus();
  }

  /** Show the boat's speed in whole knots. */
  function refreshSpeed() {
    const knots = Math.round(dynamics.knots());
    if (knots === shownKnots) return;
    shownKnots = knots;
    element("speed").textContent = knots;
  }

  /** Draw the minimap, if it is time to. */
  function refreshChart(now) {
    if (now - chartDrawnAt < CHART_INTERVAL) return;
    chartDrawnAt = now;
    chart.draw(boat, traffic.craft);
  }

  /** Find what to say about the driving: what the autopilot is doing, or how a launch is going. */
  const currentStatus = () => (isAutopilot ? dynamics.autopilotStatus() : launch.status());

  /** Say who is driving, and what the autopilot or the launch is doing. */
  function showStatus() {
    shownStatus = currentStatus();
    statusShownFor = 0;
    element("driver").textContent = isAutopilot
      ? `Autopilot, ${shownStatus}`
      : (shownStatus ?? "You have the helm");
  }

  /** Keep the status up to date: at once at the helm or when the autopilot leaves full speed, otherwise without flickering. */
  function refreshStatus(dt) {
    statusShownFor += dt;
    if (shownStatus === currentStatus()) return;
    if (!isAutopilot || shownStatus === "full speed" || statusShownFor > STATUS_SECONDS)
      showStatus();
  }

  /** After the boat has been moved to a new place, cut the camera to it and leave its wake behind. */
  function showMove() {
    water.liftBoat();
    water.invalidateReflection();
    shadowDirty = true;
    cameras.cut();
    chartDrawnAt = -Infinity;
  }

  /** Put the boat back on its route. */
  function resetBoat() {
    dynamics.reset();
    showMove();
  }

  /** Give the helm to a person who has asked for it or started to drive. */
  function takeHelm() {
    WeirPool.usage.countEvent("took-the-helm", "Took the helm");
    if (isAutopilot) setAutopilot(false);
  }

  /**
   * Put the boat at rest at a map position, or in the nearest clear water, with the player at the helm; or begin a launch.
   * @param {{x: number, z: number, heading: (number|undefined), isLaunch: (boolean|undefined)}} place Where to put it, as for
   *   dynamics.place, or the launch from the list of places.
   * @returns {boolean} False if there is no clear water nearby, in which case nothing changes.
   */
  function goTo(place) {
    if (place.isLaunch) dynamics.startLaunch();
    else if (!dynamics.place(place)) return false;
    setAutopilot(false);
    showMove();
    return true;
  }

  /** Tell whether the browser has dropped the scene's graphics, so that nothing more can be drawn on this page. */
  const isContextLost = () => renderer.getContext().isContextLost();

  /** Say on the loading screen why a place could not be reached, offering to try again or to stay. */
  function explainFailedTravel(place, error) {
    const isStaleDeploy = Boolean(error?.isNotFound);
    showInterruption(
      isStaleDeploy
        ? `A newer version of the site is available. Reload to go to ${place.name}.`
        : `Couldn't load ${place.name}. Check your connection and try again.`,
      {
        isWaiting: false,
        canRetry: true,
        retryLabel: isStaleDeploy ? "Reload" : "Try again",
        onRetry: isStaleDeploy ? () => reloadAtPlace(place) : () => travelTo(place),
        onCancel: () => {
          travelId++;
          isTravelPaused = false;
          loading.remove();
        },
      },
    );
  }

  /** Go to a place chosen from the menu using Prepare -> Commit -> Rollback with a non-supersedable Commit lock. */
  async function travelTo(place) {
    if (isCommitting) return;
    if (place.isLaunch) {
      travelId++;
      isTravelPaused = false;
      loading.remove();
      reachBuilder.finishNear(dynamics.start, BOOT_REVEAL_RADIUS, {
        simulateRadius: BOOT_SIMULATE_RADIUS,
        evictRadius: evictReach(),
      });
      flushPendingUploads();
      goTo(place);
      return;
    }
    if (reachBuilder.isReadyNear(place, buildingReach(), simulateReach())) {
      travelId++;
      isTravelPaused = false;
      loading.remove();
      flushPendingUploads();
      const placed =
        goTo(place) ||
        (() => {
          const reach = WeirPool.reaches.at(place.x, place.z);
          const fallback = reach?.course?.[0];
          return Boolean(fallback && goTo({ x: fallback[0], z: fallback[1] }));
        })();
      if (placed) reachBuilder.evictFar(place, evictReach());
      return;
    }
    const myId = ++travelId;
    const originPose = { x: boat.x, z: boat.z, heading: boat.heading };
    isTravelPaused = true;
    showInterruption(`Getting ${place.name} ready…`, { isWaiting: true, canRetry: false });
    try {
      await reachBuilder.prepareAssetsNear(place, simulateReach());
    } catch (error) {
      console.warn(`Could not prepare ${place.name}:`, error.message);
      if (myId !== travelId || isContextLost()) return;
      explainFailedTravel(place, error);
      return;
    }
    if (myId !== travelId || isContextLost()) return;
    const placeMenu = element("place");
    isCommitting = true;
    placeMenu.disabled = true;
    let canResume = false;
    /** Restore the origin window on Commit failure or failed placement. */
    const restoreOrigin = async () => {
      await reachBuilder.prepareAssetsNear(originPose, simulateReach());
      await reachBuilder.finishNearAsync(originPose, buildingReach(), {
        simulateRadius: simulateReach(),
        evictRadius: evictReach(),
        isCancelled: isContextLost,
      });
      flushPendingUploads();
    };
    try {
      await reachBuilder.finishNearAsync(place, buildingReach(), {
        simulateRadius: simulateReach(),
        evictRadius: evictReach(),
        isCancelled: isContextLost,
      });
      if (isContextLost()) return;
      flushPendingUploads();
      if (goTo(place)) {
        canResume = true;
      } else {
        const reach = WeirPool.reaches.at(place.x, place.z);
        const fallback = reach?.course?.[0];
        if (fallback && goTo({ x: fallback[0], z: fallback[1] })) {
          canResume = true;
        } else {
          await restoreOrigin();
          canResume = true;
        }
      }
    } catch (error) {
      console.error(`Failed to travel to ${place.name}:`, error);
      if (!isContextLost()) {
        try {
          await restoreOrigin();
          if (!isContextLost()) explainFailedTravel(place, error);
        } catch (rollbackError) {
          console.error("Failed to restore origin after travel error:", rollbackError);
          showInterruption("Couldn't move to that part of the river. Try reloading the page.", {
            isWaiting: false,
            canRetry: true,
          });
        }
      }
    } finally {
      isCommitting = false;
      placeMenu.disabled = false;
    }
    if (canResume && !isContextLost()) {
      isTravelPaused = false;
      loading.remove();
    }
  }

  /** Press or release a driving key, taking the helm if the autopilot has it. */
  function hold(control, isDown) {
    if (!isDown) return held.delete(control);
    held.add(control);
    takeHelm();
    return true;
  }

  /** Combine held keys and the touch sliders into throttle and steering. */
  function playerControls() {
    const throttle = held.has("ahead") ? 1 : held.has("astern") ? -1 : 0;
    const steering = (held.has("port") ? 1 : 0) - (held.has("starboard") ? 1 : 0);
    const touched = touch.controls();
    return {
      throttle: WeirPool.util.clamp(throttle + touched.throttle, -1, 1),
      steering: WeirPool.util.clamp(steering + touched.steering, -1, 1),
    };
  }

  /** Hide or show the panels and touch controls. */
  function togglePanels() {
    touch.release();
    document.body.classList.toggle("clean");
  }

  /** Show or hide the list of keys. */
  function toggleHelp() {
    const keys = element("keys");
    keys.hidden = !keys.hidden;
    element("help").setAttribute("aria-expanded", String(!keys.hidden));
  }

  /** Show or hide the slider for the river's flow. */
  function toggleFlow() {
    const panel = element("flow-panel");
    panel.hidden = !panel.hidden;
    element("flow").setAttribute("aria-expanded", String(!panel.hidden));
  }

  /** Set the river's flow in cumecs, and show it beside the slider. */
  function setFlow(cumecs) {
    riverFlow.setCumecs(cumecs);
    const reading = `${Math.round(riverFlow.cumecs())} cumecs`;
    element("cumecs").value = riverFlow.cumecs();
    element("cumecs").setAttribute("aria-valuetext", reading);
    element("flow-reading").textContent = reading;
  }

  /** Attach the slider for the river's flow. Like the menus, it lets go of the arrow keys after it has been dragged. */
  function bindFlow() {
    const slider = element("cumecs");
    slider.max = riverFlow.FLOW.most;
    slider.addEventListener("input", () => setFlow(slider.valueAsNumber));
    slider.addEventListener("pointerup", () => slider.blur());
    setFlow(places.readNumber(options, "flow") ?? riverFlow.FLOW.usual);
  }

  /** Show the selected view in the menu. */
  function refreshView() {
    if (cameras.currentId() === shownView) return;
    shownView = cameras.currentId();
    element("view").value = shownView;
  }

  const ACTIONS = {
    KeyC: () => cameras.cycle(1),
    KeyV: () => cameras.cycle(-1),
    KeyP: () => (isAutopilot ? takeHelm() : setAutopilot(true)),
    KeyR: resetBoat,
    KeyF: toggleFlow,
    KeyM: () => showToggle("sound", audio.toggle(), "M"),
    KeyH: togglePanels,
    Slash: toggleHelp,
    Space: () => (isPaused = !isPaused),
  };

  /**
   * Fill a menu and act on each choice. The menu lets go of the keyboard after a choice by mouse or touch, so that the
   * arrow keys drive the boat, but keeps it for anyone stepping through the choices with the keys.
   * @param {string} name Id of the select element.
   * @param {Array<{id: string, name: string}>} choices What it offers.
   * @param {Function} choose Called with the id of the choice.
   */
  function bindMenu(name, choices, choose) {
    const menu = element(name);
    let isByKeyboard = false;
    for (const choice of choices) menu.add(new Option(choice.name, choice.id));
    menu.addEventListener("pointerdown", () => (isByKeyboard = false));
    menu.addEventListener("keydown", () => (isByKeyboard = true));
    menu.addEventListener("change", () => {
      choose(menu.value);
      if (!isByKeyboard) menu.blur();
    });
  }

  /** Attach keyboard and button controls. */
  function bindControls() {
    bindMenu("view", cameras.VIEWS, cameras.select);
    bindMenu("place", places.PLACES, (id) => travelTo(places.find(id)));
    element("place").addEventListener("blur", (event) => (event.target.value = ""));
    bindMenu("sky", conditions.CONDITIONS, (id) => {
      dissolve();
      sky.apply(conditions.find(id));
      water.invalidateReflection();
      shadowDirty = true;
    });
    element("sky").value = startingCondition.id;
    bindFlow();
    window.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const isButton =
        event.target instanceof HTMLButtonElement || event.target instanceof HTMLSelectElement;
      if (isButton && ["Space", "Enter", "ArrowUp", "ArrowDown"].includes(event.code)) return;
      if (event.target === element("cumecs") && SLIDER_KEYS.includes(event.code)) return;
      const view = cameras.VIEWS[VIEW_KEYS.indexOf(event.code)];
      if (DRIVE_KEYS[event.code]) hold(DRIVE_KEYS[event.code], true);
      else if (event.repeat) return;
      else if (view) cameras.select(view.id);
      else if (ACTIONS[event.code]) ACTIONS[event.code]();
      else return;
      event.preventDefault();
    });
    window.addEventListener(
      "keyup",
      (event) => DRIVE_KEYS[event.code] && hold(DRIVE_KEYS[event.code], false),
    );
    window.addEventListener("blur", () => held.clear());
    document.addEventListener("visibilitychange", () => {
      held.clear();
      audio.setHidden(document.hidden);
    });
    for (const [id, code] of [
      ["next", "KeyC"],
      ["autopilot", "KeyP"],
      ["sound", "KeyM"],
      ["flow", "KeyF"],
      ["help", "Slash"],
      ["hide", "KeyH"],
      ["show", "KeyH"],
    ]) {
      element(id).addEventListener("click", (event) => {
        ACTIONS[code]();
        if (event.detail) event.currentTarget.blur();
      });
    }
  }

  /**
   * Fit the drawing buffers to the window at the current quality. This wipes the canvas, so the scene must be drawn
   * again before the browser next paints the page, or the page's pale background flashes through.
   */
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    water.resize(width * ratio, height * ratio, 0.5);
    spray.resize(height * ratio);
  }

  /** Compute the viewport scale for a tier, respecting the HiDPI effective 1.0x DPR floor when MSAA is off. */
  function viewportScaleFor(tier) {
    const baseRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    const minQuality = isHiDpi ? Math.min(1, Math.max(0.45, 1 / baseRatio)) : 0.45;
    return Math.max(tier.scale, minQuality);
  }

  /** Apply a quality tier, reallocating only the specific render targets whose settings changed. */
  function applyTier(nextIndex) {
    tierIndex = nextIndex;
    const tier = QUALITY_TIERS[tierIndex];
    WeirPool.effects.setTier(tierIndex);
    water.setReflectionQuality({
      maxEdge: tier.reflectionEdge,
      interval: tier.reflectionInterval,
      samples: tier.reflectionSamples,
    });
    pendingShadowPixels = tier.shadowPixels;
    shadowInterval = tier.shadowInterval;
    renderer.shadowMap.autoUpdate = shadowInterval === 1;
    shadowDirty = true;
    const nextQuality = viewportScaleFor(tier);
    if (nextQuality !== quality) {
      quality = nextQuality;
      resize();
    }
  }

  /**
   * Step through discrete quality tiers to hold a smooth frame rate, degrading reflections, shadows and LODs before
   * lowering viewport resolution. A tier that proved too slow after stepping up is never tried again, and if two
   * reductions bring no gain (such as a 30 fps power-saving cap), the prior tier is restored.
   */
  function adaptQuality(milliseconds, dt) {
    if (milliseconds > 250) return;
    frameAverage += (Math.min(milliseconds, 100) - frameAverage) * 0.05;
    sinceQualityCheck += dt;
    if (sinceQualityCheck < 2.5) return;
    sinceQualityCheck = 0;
    const slowThreshold = tierIndex < 2 ? slowFrameFull : slowFrameBlur;
    if (frameAverage <= slowThreshold) descent = null;
    else descent ??= { tierIndex, quality, frameAverage };
    if (descent && quality <= descent.quality - 0.25 && frameAverage > descent.frameAverage * 0.9) {
      const raised = descent.frameAverage * 1.3;
      slowFrameFull = Math.max(slowFrameFull, raised);
      slowFrameBlur = Math.max(slowFrameBlur, raised);
      const restore = descent.tierIndex;
      descent = null;
      applyTier(restore);
      return;
    }
    const wanted =
      frameAverage > slowThreshold
        ? tierIndex + 1
        : frameAverage < 13.5
          ? tierIndex - 1
          : tierIndex;
    const next = WeirPool.util.clamp(wanted, bestAllowedTier, QUALITY_TIERS.length - 1);
    if (next === tierIndex) return;
    if (next > tierIndex && wasTierImproved) bestAllowedTier = next;
    wasTierImproved = next < tierIndex;
    applyTier(next);
  }

  /** Apply any pending shadow resolution change and cadence trigger right before the main scene render. */
  function prepareMainShadows() {
    if (pendingShadowPixels !== null) {
      sky.setShadowResolution(pendingShadowPixels);
      pendingShadowPixels = null;
      shadowDirty = true;
    }
    if (shadowInterval <= 1) return;
    framesSinceShadow++;
    const dx = boat.x - lastShadowFocus.x;
    const dz = boat.z - lastShadowFocus.y;
    const movedFar = Number.isNaN(lastShadowFocus.x) || dx * dx + dz * dz >= SHADOW_MOVE_LIMIT_SQ;
    if (shadowDirty || framesSinceShadow >= shadowInterval || movedFar) {
      renderer.shadowMap.needsUpdate = true;
      framesSinceShadow = 0;
      shadowDirty = false;
      lastShadowFocus.set(boat.x, boat.z);
    }
  }

  /** Fade out a still of the picture as it is now, so that what is drawn next appears gradually. */
  function dissolve() {
    document.querySelector(".still")?.remove();
    const still = document.createElement("canvas");
    still.className = "still";
    still.width = canvas.width;
    still.height = canvas.height;
    renderer.render(scene, camera);
    still.getContext("2d").drawImage(canvas, 0, 0);
    canvas.after(still);
    still.animate({ opacity: [1, 0] }, 700).finished.finally(() => still.remove());
  }

  const chart = WeirPool.createChart(element("map"));
  const frameStats =
    options.has("fr") && options.get("fr") !== "off"
      ? WeirPool.createFrameStats(renderer, () => tierIndex)
      : null;

  /** Run the boat physics in fixed steps. */
  function simulate(dt) {
    accumulator += dt;
    while (accumulator >= PHYSICS_STEP) {
      if (!isAutopilot) dynamics.step(playerControls(), PHYSICS_STEP);
      else if (dynamics.autopilotStep(PHYSICS_STEP)) showMove();
      audio.sense(boat);
      accumulator -= PHYSICS_STEP;
      time += PHYSICS_STEP;
    }
  }

  /** Fast-forward on load, playing only the last few seconds (the wake option) of spray and wake. */
  function skipAhead(seconds) {
    const effects = Math.min(seconds, Math.max(0, places.readNumber(options, "wake") ?? 4));
    simulate(seconds - effects);
    for (let i = 0; i < effects * 30; i++) {
      simulate(1 / 30);
      spray.update(boat, 1 / 30, boat);
      water.advanceWake(boat, 1 / 30, traffic.craft);
    }
  }

  /**
   * Advance and draw one frame, changing the resolution first if need be, never after drawing. Nothing is drawn while travelling, as
   * the loading screen hides it and reaches may be half gone.
   */
  function frame(now) {
    const workStart = frameStats ? performance.now() : 0;
    const elapsed = Math.max(0, now - lastFrame);
    lastFrame = now;
    if (isTravelPaused) return;
    if (!options.has("fixed") && !didBuildLastFrame) adaptQuality(elapsed, elapsed / 1000);
    const dt = isPaused ? 0 : Math.min(elapsed / 1000, MAX_FRAME);
    simulate(dt);
    water.advanceWake(boat, dt, traffic.craft);
    lifeboat.root.position.set(boat.x, boat.y, boat.z);
    lifeboat.root.rotation.set(boat.pitch, boat.heading, boat.roll);
    lifeboat.animate(boat, time, dt);
    for (const { visible, userData } of flagged) if (visible) userData.animateFlags(time);
    slipway.update(time, dt, boat, launch);
    footbridgePeople.update({ time, dt, boat });
    WeirPool.richmondBridgePeople?.update({ time, dt, boat });
    WeirPool.richmondCafePeople?.update({ time, dt, boat });
    WeirPool.richmondStrollers?.update({ time, dt, boat });
    WeirPool.whiteCrossPeople?.update({ time, dt, boat });
    WeirPool.radnorGardensPeople?.update({ time, dt, boat });
    WeirPool.eelPiePeople?.update({ time, dt, boat });
    WeirPool.hamHouseDeckchairs?.update({ time, dt, boat });
    lockPeople.update({ time, dt, boat });
    pontoonWatcher.update({ time, dt, boat });
    weirPoolPeople.update({ time, dt, boat, camera });
    lifeboat.crew[0].person.visible = !cameras.hidesHelm();
    cameras.update(boat, Math.max(dt, 0.0001), launch);
    spray.update(boat, dt, camera.position);
    traffic.update({
      time,
      dt,
      boat,
      camera,
      isFairWeather: sky.isFairWeather() && !riverFlow.isStrong(),
      isSunny: sky.isSunny() && !riverFlow.isStrong(),
    });
    wildlife.update({ time, dt, boat, camera, craft: traffic.craft });
    herons.update({ time, dt, boat, camera });
    sky.update(camera, boat, time);
    water.update({
      scene,
      camera,
      boat,
      time,
      hidden: unreflected,
      beforeReflection: (reflectionCamera) =>
        hideHazyScenery(reflectionCamera, scene.fog.far * REFLECTION_HAZE_SHARE, null, {
          isReflection: true,
        }),
    });
    hideHazyScenery(camera, scene.fog.far, boat);
    prepareMainShadows();
    renderer.render(scene, camera);
    audio.update(boat, camera, isPaused, launch);
    refreshChart(now);
    refreshView();
    refreshStatus(dt);
    refreshSpeed();
    didBuildLastFrame = buildReachesAhead(elapsed);
    frameStats?.update(now, workStart);
  }

  /** Describe the trip as it stands in the terms of the page address, with autopilot added if that is driving. */
  function describeTrip() {
    const trip = new URLSearchParams(options);
    for (const name of ["place", "lat", "lon", "heading", "skip", "autopilot"]) trip.delete(name);
    const whereabouts = launch.holdsBoat() ? { place: "launch" } : places.toAddress(boat);
    const settings = {
      ...whereabouts,
      view: cameras.currentId(),
      sky: element("sky").value,
      flow: riverFlow.cumecs(),
      ...(isAutopilot && { autopilot: "on" }),
    };
    for (const [name, value] of Object.entries(settings)) trip.set(name, value);
    return trip;
  }

  /** Reload the page aimed at place, clearing any overriding hash location so the destination wins. */
  function reloadAtPlace(place) {
    const next = new URL(location.href);
    next.searchParams.set("place", place.id);
    if (next.hash) {
      const hashParams = new URLSearchParams(next.hash.slice(1));
      hashParams.delete("place");
      hashParams.delete("lat");
      hashParams.delete("lon");
      const rest = hashParams.toString();
      next.hash = rest ? `#${rest}` : "";
    }
    if (next.href === location.href) location.reload();
    else location.assign(next.href);
  }

  /** Cover the scene with the loading screen and message, wiring managed Retry and optional Cancel handlers. */
  function showInterruption(
    message,
    {
      isWaiting,
      canRetry,
      retryLabel = "Try again",
      onRetry = () => location.reload(),
      onCancel = null,
    },
  ) {
    loading.querySelector(".spinner").hidden = !isWaiting;
    loading.querySelector(".message").textContent = message;
    const retry = loading.querySelector(".retry");
    retry.textContent = retryLabel;
    retry.hidden = !canRetry;
    retry.onclick = canRetry ? onRetry : null;
    const cancel = loading.querySelector(".cancel");
    if (cancel) {
      cancel.hidden = !onCancel;
      cancel.onclick = onCancel;
    }
    canvas.after(loading);
  }

  /** Reload the page once there is a connection to load it over, unless that keeps happening. */
  function reloadWhenPossible() {
    if (!navigator.onLine && location.protocol !== "file:") {
      window.addEventListener("online", reloadWhenPossible, { once: true });
      showInterruption("You're offline. The scene will carry on when you're connected again.", {
        isWaiting: true,
        canRetry: false,
      });
    } else if (WeirPool.resume.claimReload()) {
      location.reload();
    } else {
      showInterruption(
        "The 3D scene keeps stopping. Your device may be short of memory; closing other tabs or apps may help.",
        { isWaiting: false, canRetry: true },
      );
    }
  }

  /** Carry on from the same place in a fresh page if the browser drops the scene's graphics, once it can draw again. */
  function reloadAfterContextLoss() {
    canvas.addEventListener("webglcontextlost", () => {
      WeirPool.resume.keep(describeTrip());
      renderer.setAnimationLoop(null);
      showInterruption("Your browser stopped the 3D scene. Picking up where you left off…", {
        isWaiting: true,
        canRetry: true,
      });
    });
    canvas.addEventListener("webglcontextrestored", reloadWhenPossible);
  }

  /** Draw the opening frame behind the loading screen, then reveal it and start the frame loop. */
  function revealFirstFrame(now) {
    frame(now);
    loading.remove();
    if (!resumedOptions) WeirPool.usage.countVisit();
    renderer.setAnimationLoop(frame);
  }

  /**
   * Tell whether the page opens at the usual start or the launch and begins at once, so that what lies round the bend can wait.
   * @param {object} [addressedPlace] The place asked for in the page address.
   * @param {number} skip Seconds of the trip to skip, which may take the boat anywhere.
   */
  const isUsualStart = (addressedPlace, skip) =>
    (!addressedPlace || addressedPlace.id === "start" || addressedPlace.isLaunch) &&
    !options.has("fixed") &&
    skip <= 0;

  /** Load initial reaches near the starting or deep-linked place, then reveal the first frame. */
  async function start() {
    bindControls();
    reloadAfterContextLoss();
    window.addEventListener("resize", resize);
    window.addEventListener("online", () => reachBuilder.retryFailed(boat, preloadReach()));
    resize();
    const addressedPlace = places.fromAddress(options);
    const target = addressedPlace && !addressedPlace.isLaunch ? addressedPlace : boat;
    const skip = places.readNumber(options, "skip") ?? 0;
    reachBuilder.waitForWorkerReady();
    if (options.has("allReaches")) {
      await reachBuilder.prepareAssetsNear(target, Infinity, { includeScenery: true });
      reachBuilder.finishAll();
    } else {
      const [revealRadius, simulateRadius] = isUsualStart(addressedPlace, skip)
        ? [BOOT_REVEAL_RADIUS, BOOT_SIMULATE_RADIUS]
        : [buildingReach(), simulateReach()];
      await reachBuilder.prepareAssetsNear(target, simulateRadius);
      await reachBuilder.finishNearAsync(target, revealRadius, {
        simulateRadius,
        evictRadius: evictReach(),
        isCancelled: isContextLost,
      });
    }
    if (isContextLost()) return;
    flushPendingUploads();
    const isPlaced = addressedPlace !== undefined && goTo(addressedPlace);
    if (isPlaced && options.get("autopilot") === "on") setAutopilot(true);
    if (!isPlaced && skip > 0) skipAhead(Math.min(skip, LONGEST_SKIP));
    if (options.has("view")) cameras.select(options.get("view"));
    WeirPool.debug = {
      scene,
      sky,
      water,
      boat,
      dynamics,
      launch,
      traffic,
      wildlife,
      herons,
      renderer,
      camera,
      frame,
      adaptQuality,
      reachBuilder,
      travelTo,
      qualityTier: () => tierIndex,
      applyTier,
    };
    renderer.setAnimationLoop(revealFirstFrame);
  }

  start().catch((error) => {
    console.error("Failed to start 3D scene:", error);
    showInterruption("Couldn't finish loading. Check your connection and try again.", {
      isWaiting: false,
      canRetry: true,
    });
  });
})();
