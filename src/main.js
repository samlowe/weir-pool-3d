/* Sets the scene up, reads the controls and runs the frame loop. */
(() => {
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
  const WARM_UP_SECONDS = 5;
  const MAX_PIXEL_RATIO = window.matchMedia("(pointer: coarse)").matches ? 1.5 : 2;
  const element = (id) => document.getElementById(id);
  const options = new URLSearchParams([
    ...new URLSearchParams(location.hash.slice(1)),
    ...new URLSearchParams(location.search),
  ]);

  const canvas = element("scene");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 3000);
  const conditions = WeirPool.createConditions();
  const startingCondition = conditions.fromAddress(options);
  const sky = WeirPool.createSky(renderer, scene, startingCondition);
  const water = WeirPool.createWater(renderer, sky);
  const spray = WeirPool.createSpray(sky);
  const lifeboat = WeirPool.createLifeboat();
  const traffic = WeirPool.createRiverTraffic({
    eight: WeirPool.createRowingBoat({ seats: 8 }),
    scull: WeirPool.createRowingBoat({ seats: 1 }),
    coach: WeirPool.createCoachLaunch(),
    paddleboarders: PADDLEBOARDERS.map((colors) => WeirPool.createPaddleboarder({ colors })),
    belle: WeirPool.createYarmouthBelle(),
  });
  const wildlife = WeirPool.createWildlife();
  const launch = WeirPool.createLaunch();
  const dynamics = WeirPool.createDynamics(traffic.craft, launch);
  const places = WeirPool.createPlaces(dynamics.start);
  const cameras = WeirPool.createCameras(camera, lifeboat.root, canvas);
  const audio = WeirPool.createAudio();
  const structures = WeirPool.createStructures();
  const footbridgePeople = WeirPool.createFootbridgePeople(structures.footbridge);
  const slipway = WeirPool.createSlipway();
  const lockPeople = WeirPool.createLockPeople();
  const { boat } = dynamics;
  lifeboat.root.rotation.order = "YXZ";
  scene.add(
    water.group,
    spray.group,
    lifeboat.root,
    structures.group,
    footbridgePeople.group,
    lockPeople.group,
    traffic.group,
    wildlife.group,
    slipway.group,
    WeirPool.createFerryRoad(),
    WeirPool.createFerrySlipway(),
    WeirPool.createWharf(),
    WeirPool.createWharfBoathouse(),
    WeirPool.createWharfFlats(),
    WeirPool.createRiversideFlats(),
    WeirPool.createManorRoadFlats(),
    WeirPool.createTwickenhamRoad(),
    WeirPool.createBoatTestReach(),
    WeirPool.createLockIslands(),
    WeirPool.createLandscape(),
    WeirPool.createObelisk(),
  );

  const held = new Set();
  const touch = WeirPool.createTouchControls(takeHelm);
  let isAutopilot = true;
  let isPaused = false;
  let quality = 1;
  let qualityCeiling = 1;
  let wasQualityRaised = false;
  let slowFrame = 24;
  let descent = null;
  let shownView = "";
  let shownStatus = "";
  let statusShownFor = 0;
  let frameAverage = 16;
  let sinceQualityCheck = -WARM_UP_SECONDS;
  let accumulator = 0;
  let time = 0;
  let lastFrame = performance.now();

  /** Hand control to the autopilot or the player. The autopilot cannot take a boat off the trailer, so it calls a launch off. */
  function setAutopilot(on) {
    if (on && launch.holdsBoat()) resetBoat();
    if (on && !isAutopilot) dynamics.rejoinRoute();
    if (on) touch.release();
    isAutopilot = on;
    element("autopilot").textContent = on ? "Autopilot: on" : "Autopilot: off";
    element("autopilot").setAttribute("aria-pressed", String(on));
    showStatus();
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
    cameras.cut();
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
    KeyM: () => {
      const isOn = audio.toggle();
      element("sound").textContent = isOn ? "Sound: on" : "Sound: off";
      element("sound").setAttribute("aria-pressed", String(isOn));
    },
    KeyH: togglePanels,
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
    bindMenu("place", places.PLACES, (id) => goTo(places.find(id)));
    element("place").addEventListener("blur", (event) => (event.target.value = ""));
    bindMenu("sky", conditions.CONDITIONS, (id) => {
      dissolve();
      sky.apply(conditions.find(id));
    });
    element("sky").value = startingCondition.id;
    window.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const isButton =
        event.target instanceof HTMLButtonElement || event.target instanceof HTMLSelectElement;
      if (isButton && ["Space", "Enter", "ArrowUp", "ArrowDown"].includes(event.code)) return;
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

  /**
   * Lower or raise the resolution to hold a smooth frame rate. A level that proved too slow after
   * raising is never tried again, so the buffers cannot keep being rebuilt. If two reductions bring no
   * gain, as when a phone's power saving holds it to 30 frames a second, the resolution is restored.
   */
  function adaptQuality(milliseconds, dt) {
    if (milliseconds > 250) return;
    frameAverage += (Math.min(milliseconds, 100) - frameAverage) * 0.05;
    sinceQualityCheck += dt;
    if (sinceQualityCheck < 2.5) return;
    sinceQualityCheck = 0;
    if (frameAverage <= slowFrame) descent = null;
    else descent ??= { quality, frameAverage };
    if (descent && quality <= descent.quality - 0.29 && frameAverage > descent.frameAverage * 0.9) {
      slowFrame = descent.frameAverage * 1.3;
      quality = descent.quality;
      descent = null;
      resize();
      return;
    }
    const wanted =
      frameAverage > slowFrame ? quality - 0.15 : frameAverage < 13 ? quality + 0.1 : quality;
    const next = WeirPool.util.clamp(wanted, 0.45, qualityCeiling);
    if (next === quality) return;
    if (next < quality && wasQualityRaised) qualityCeiling = next;
    wasQualityRaised = next > quality;
    quality = next;
    resize();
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

  const chart = createChart();

  /** Prepare the minimap: water, the locks open to it, weir and pontoons, drawn once. */
  function createChart() {
    const map = element("map");
    const area = { minX: -610, minZ: -490, width: 756, depth: 600 };
    const scale = map.width / area.width;
    const background = document.createElement("canvas");
    background.width = map.width;
    background.height = map.height;
    const context = background.getContext("2d");
    const trace = (points) => {
      context.beginPath();
      for (const [x, z] of points) context.lineTo((x - area.minX) * scale, (z - area.minZ) * scale);
    };
    for (const [polygon, color] of [
      [WeirPool.world.tidalWater, "#4f86a3"],
      [WeirPool.world.upperWater, "#33617c"],
      ...WeirPool.world.tidalChambers.map(({ outline }) => [outline, "#4f86a3"]),
    ]) {
      context.fillStyle = color;
      trace(polygon);
      context.fill();
    }
    context.lineWidth = 3;
    context.strokeStyle = "#ffffff";
    trace(WeirPool.world.weir);
    context.stroke();
    context.lineWidth = 2;
    context.strokeStyle = "#16303f";
    for (const pier of WeirPool.world.piers) {
      trace(pier);
      context.stroke();
    }
    return { area, scale, background, context: map.getContext("2d") };
  }

  /** Mark the other craft on the minimap with small, quiet dots. */
  function drawCraft({ area, scale, context }) {
    context.fillStyle = "rgba(240, 236, 214, 0.75)";
    context.beginPath();
    for (const { isPresent, x, z, halfLength } of traffic.craft) {
      if (!isPresent) continue;
      const [across, down] = [(x - area.minX) * scale, (z - area.minZ) * scale];
      const radius = halfLength > 10 ? 4.5 : 3;
      context.moveTo(across + radius, down);
      context.arc(across, down, radius, 0, Math.PI * 2);
    }
    context.fill();
  }

  /** Draw the boat's place on the minimap. */
  function drawChart() {
    const { area, scale, background, context } = chart;
    context.clearRect(0, 0, background.width, background.height);
    context.drawImage(background, 0, 0);
    drawCraft(chart);
    context.save();
    context.translate((boat.x - area.minX) * scale, (boat.z - area.minZ) * scale);
    context.rotate(Math.PI - boat.heading);
    context.fillStyle = "#ff4a12";
    context.strokeStyle = "#fff";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -12);
    context.lineTo(8, 9);
    context.lineTo(-8, 9);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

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

  /** Move the boat along with its spray and wake. */
  function advance(dt) {
    simulate(dt);
    spray.update(boat, dt);
    water.advanceWake(boat, dt, traffic.craft);
  }

  /** Fast-forward on load, playing only the last few seconds (the wake option) of spray and wake. */
  function skipAhead(seconds) {
    const effects = Math.min(seconds, Math.max(0, places.readNumber(options, "wake") ?? 4));
    simulate(seconds - effects);
    for (let i = 0; i < effects * 30; i++) advance(1 / 30);
  }

  /** Advance and draw one frame, changing the resolution first if need be, never after drawing. */
  function frame(now) {
    const elapsed = Math.max(0, now - lastFrame);
    lastFrame = now;
    if (!options.has("fixed")) adaptQuality(elapsed, elapsed / 1000);
    const dt = isPaused ? 0 : Math.min(elapsed / 1000, MAX_FRAME);
    advance(dt);
    lifeboat.root.position.set(boat.x, boat.y, boat.z);
    lifeboat.root.rotation.set(boat.pitch, boat.heading, boat.roll);
    lifeboat.animate(boat, time, dt);
    slipway.update(time, dt, boat, launch);
    footbridgePeople.update({ time, dt, boat });
    lockPeople.update({ time, dt, boat });
    lifeboat.crew[0].person.visible = !cameras.hidesHelm();
    cameras.update(boat, Math.max(dt, 0.0001), launch);
    traffic.update({
      time,
      dt,
      boat,
      camera,
      isFairWeather: sky.isFairWeather(),
      isSunny: sky.isSunny(),
    });
    wildlife.update({ time, dt, boat, camera, craft: traffic.craft });
    sky.update(camera, boat, time);
    water.update({ scene, camera, boat, time, hidden: [spray.group] });
    renderer.render(scene, camera);
    audio.update(boat, camera, isPaused, launch);
    drawChart();
    refreshView();
    refreshStatus(dt);
    element("speed").textContent = Math.round(dynamics.knots());
  }

  /** Draw the opening frame behind the loading screen, then reveal it and start the frame loop. */
  function revealFirstFrame(now) {
    frame(now);
    element("loading").remove();
    WeirPool.usage.countVisit();
    renderer.setAnimationLoop(frame);
  }

  bindControls();
  window.addEventListener("resize", resize);
  resize();
  const addressedPlace = places.fromAddress(options);
  const isPlaced = addressedPlace !== undefined && goTo(addressedPlace);
  const skip = places.readNumber(options, "skip") ?? 0;
  if (!isPlaced && skip > 0) skipAhead(Math.min(skip, LONGEST_SKIP));
  if (options.has("view")) cameras.select(options.get("view"));
  WeirPool.debug = {
    scene,
    sky,
    boat,
    dynamics,
    launch,
    traffic,
    wildlife,
    renderer,
    camera,
    frame,
  };
  renderer.setAnimationLoop(revealFirstFrame);
})();
