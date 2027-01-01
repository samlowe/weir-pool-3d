/*
 * Grass seen close to: fine detail in the shader of the painted ground, and tufts of blades along the tops and slopes of the banks.
 * Both are optional effects, grassDetail and grassTufts in src/effects.js. The painted ground is one sheet of colours, so what is
 * grass there is told from paths, paving and earth by its colour: only grass has so little blue beside its green.
 */
WeirPool.grass = (() => {
  const { effects, util, world } = WeirPool;
  const { lerp, clamp, seededRandom } = util;
  const { LEVELS } = world;

  /** Metres from the camera at which detail in the ground has faded out, for any that a narrow view shows from so far. */
  const DETAIL_END = 450;
  /** Focal length, in half heights of the picture, of the usual view. A longer one shows tufts from further off. */
  const USUAL_FOCUS = 2.14;
  /** Metres from the camera at which the first tufts and the last have shrunk away, in the usual view. */
  const TUFTS_END = { first: 28, last: 125 };
  /** Width in metres of the squares of the map that tufts are drawn in. */
  const TUFT_CELL = 80;
  const BLADES = 10;
  /** Half the width in metres of a blade at its foot, and the least that it is widened to for each metre from the camera. */
  const BLADE_WIDTH = { near: 0.016, perMetre: 0.0009 };
  /** Metres that tufts are kept from a camera on the bank. */
  const VIEW_ROOM = 1.6;
  /** Red, green and blue bytes of rough grass on a slope: that which is still green, and that which has dried. */
  const ROUGH = { green: [118, 139, 70], dry: [184, 170, 110] };

  /** Replace an include in a shader with code, which may contain the include itself. */
  function replaceInclude(source, name, code) {
    const include = `#include <${name}>`;
    if (!source.includes(include)) throw new Error(`No ${include} in the shader`);
    return source.replace(include, () => code);
  }

  /**
   * Grow fine detail on the grass in the shader of painted ground, while the grassDetail effect is drawn. Each layer of noise is left
   * out where it would be finer than the pixels, so that none shimmers, and its random numbers never repeat.
   * @param {object} shader What onBeforeCompile is given, with the painting already read into diffuseColor by map_fragment.
   */
  function addDetail(shader) {
    if (!effects.isAllowed("grassDetail")) return;
    shader.uniforms.grassDetail = effects.uniforms.grassDetail;
    shader.vertexShader = replaceInclude(
      `varying vec2 vGrassAt;
      ${shader.vertexShader}`,
      "begin_vertex",
      `#include <begin_vertex>
      vGrassAt = (modelMatrix * vec4(position, 1.0)).xz;`,
    );
    shader.fragmentShader = replaceInclude(
      `uniform float grassDetail;
      varying vec2 vGrassAt;
      float grassChance(ivec2 cell) {
        uvec2 mixed = uvec2(cell) * uvec2(1597334677u, 3812015801u);
        uint bits = (mixed.x ^ mixed.y) * 1597334677u;
        bits ^= bits >> 15;
        return float((bits * 2246822519u) >> 8) / 16777215.0;
      }
      float grassNoise(vec2 at) {
        ivec2 cell = ivec2(floor(at));
        vec2 share = fract(at);
        share *= share * (3.0 - 2.0 * share);
        return mix(
          mix(grassChance(cell), grassChance(cell + ivec2(1, 0)), share.x),
          mix(grassChance(cell + ivec2(0, 1)), grassChance(cell + ivec2(1, 1)), share.x),
          share.y
        ) - 0.5;
      }
      float grassLayer(vec2 at, float size, float pixel) {
        float strength = 1.0 - smoothstep(0.3, 0.9, pixel / size);
        return strength > 0.0 ? grassNoise(at / size) * strength : 0.0;
      }
      ${shader.fragmentShader}`,
      "color_fragment",
      `#include <color_fragment>
      vec2 grassAcross = dFdx(vGrassAt);
      vec2 grassDown = dFdy(vGrassAt);
      float grassFade = 1.0 - smoothstep(${(DETAIL_END * 0.4).toFixed(1)}, ${DETAIL_END.toFixed(1)}, length(vViewPosition));
      if (grassDetail > 0.5 && grassFade > 0.0) {
        vec3 painted = max(diffuseColor.rgb, vec3(0.001));
        float grassShare = grassFade * (1.0 - smoothstep(0.4, 0.48, painted.b / painted.g))
          * smoothstep(0.72, 0.8, painted.g / painted.r);
        if (grassShare > 0.0) {
          float pixel = 0.6 * max(length(grassAcross), length(grassDown));
          float coarseness = 1.0 - 0.45 * smoothstep(1.6, 1.9, painted.g / painted.r);
          vec2 turned = mat2(0.8, 0.6, -0.6, 0.8) * vGrassAt;
          vec2 turnedBack = mat2(0.6, -0.8, 0.8, 0.6) * vGrassAt;
          float dryness = grassLayer(turned, 11.0, pixel) + 0.6 * grassLayer(vGrassAt, 3.7, pixel);
          float clumps = 0.2 * grassLayer(turnedBack, 1.3, pixel) + 0.3 * grassLayer(turned, 0.37, pixel);
          float blades = 0.42 * grassLayer(vGrassAt, 0.11, pixel) + 0.5 * grassLayer(turnedBack, 0.035, pixel);
          vec3 change = dryness * vec3(0.3, 0.14, 0.1) + (clumps + blades) * vec3(1.05, 1.0, 0.8);
          diffuseColor.rgb *= 1.0 + change * coarseness * grassShare;
        }
      }`,
    );
  }

  /** Tell whether a colour of the painted ground, in bytes, is that of grass. */
  const isGrass = ([red, green, blue, alpha]) =>
    alpha > 250 && blue < green * 0.68 && red < green * 1.1;

  /** Tell whether a colour of grass is that of a mown lawn. */
  const isLawn = ([red, green]) => green > red * 1.27;

  /**
   * Shape one tuft: for each blade two corners at its foot, two half way up and its tip, bending outwards. The positions are from its
   * foot, for a tuft a unit tall, and the feet are in metres.
   */
  function createBladeAttributes() {
    const random = seededRandom(3301);
    const [positions, sides, feet, indices] = [[], [], [], []];
    for (let blade = 0; blade < BLADES; blade++) {
      const angle = (blade + random() * 0.8) * 2.39996;
      const [outX, outZ] = [Math.cos(angle), Math.sin(angle)];
      const foot = 0.03 + 0.24 * Math.sqrt((blade + random()) / BLADES);
      const lean = 0.15 + random() * 0.45;
      const height = 0.5 + random() * 0.5;
      const facing = angle + Math.PI / 2 + (random() - 0.5) * 1.6;
      const [sideX, sideZ] = [Math.cos(facing), Math.sin(facing)];
      const base = positions.length / 3;
      for (const [up, out, width] of [
        [0, 0, 1],
        [0.55, lean * 0.35, 0.8],
      ])
        for (const side of [-width, width]) {
          positions.push(outX * out, up * height, outZ * out);
          sides.push(sideX * side, sideZ * side);
          feet.push(outX * foot, outZ * foot);
        }
      positions.push(outX * lean, height, outZ * lean);
      sides.push(0, 0);
      feet.push(outX * foot, outZ * foot);
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      indices.push(base + 2, base + 3, base + 4);
    }
    return { positions, sides, feet, indices };
  }

  let bladeAttributes;
  let tuftMaterial;
  /** Give the material that all tufts share, which is hidden whenever the effect is not drawn. */
  function getTuftMaterial() {
    if (tuftMaterial) return tuftMaterial;
    tuftMaterial = util.lightBothSides(
      new THREE.MeshStandardMaterial({
        roughness: 1,
        envMapIntensity: 0.4,
        side: THREE.DoubleSide,
      }),
    );
    tuftMaterial.userData.shared = true;
    const lightEvenly = tuftMaterial.onBeforeCompile;
    tuftMaterial.onBeforeCompile = (shader, renderer) => {
      lightEvenly(shader, renderer);
      placeTufts(shader);
    };
    tuftMaterial.customProgramCacheKey = () => "grass-tufts";
    effects.onChange(() => (tuftMaterial.visible = effects.isActive("grassTufts")));
    return tuftMaterial;
  }

  /**
   * Make a shader stand each tuft in its place. Its last byte turns it, and decides how far off it shrinks away. Blades are lit as the
   * ground is, and widen with distance rather than fall between the pixels.
   */
  function placeTufts(shader) {
    shader.vertexShader = replaceInclude(
      replaceInclude(
        `attribute vec4 tuftPlace; // x, y, z and height
        attribute vec4 tuftLook; // colour and turn
        attribute vec2 bladeSide;
        attribute vec2 bladeFoot;
        varying vec3 vBlade;
        ${shader.vertexShader}`,
        "beginnormal_vertex",
        `float tuftTurn = tuftLook.a * ${(Math.PI * 14).toFixed(4)};
        mat2 tuftSpin = mat2(cos(tuftTurn), sin(tuftTurn), -sin(tuftTurn), cos(tuftTurn));
        vec3 objectNormal = normalize(vec3(tuftSpin * position.xz * 0.5, 1.0).xzy);`,
      ),
      "begin_vertex",
      `float tuftOff = distance(cameraPosition, tuftPlace.xyz) * ${USUAL_FOCUS} / projectionMatrix[1][1];
      float tuftEnd = mix(${TUFTS_END.first.toFixed(1)}, ${TUFTS_END.last.toFixed(1)}, tuftLook.a);
      float tuftGrown = 1.0 - smoothstep(tuftEnd * 0.75, tuftEnd, tuftOff);
      float tuftHeight = tuftPlace.w * tuftGrown;
      float bladeWidth = max(${BLADE_WIDTH.near}, tuftOff * ${BLADE_WIDTH.perMetre}) * tuftGrown;
      vec2 bladeOut = tuftSpin * (bladeFoot * (0.6 + tuftHeight) + position.xz * tuftHeight + bladeSide * bladeWidth);
      vec3 transformed = tuftPlace.xyz + vec3(bladeOut, position.y * tuftHeight).xzy;
      vBlade = pow(tuftLook.rgb, vec3(2.2)) * mix(0.72, 1.3, position.y);`,
    );
    shader.fragmentShader = replaceInclude(
      `varying vec3 vBlade;
      ${shader.fragmentShader}`,
      "color_fragment",
      "diffuseColor.rgb = vBlade;",
    );
  }

  /** Metres, as the usual view would show them, from the camera to the nearest that a tuft in a sphere could be. */
  const nearestTuft = (camera, { center, radius }) =>
    ((camera.position.distanceTo(center) - radius) * USUAL_FOCUS) /
    camera.projectionMatrix.elements[5];

  /**
   * Tell whether a square of tufts is near enough for any of them to be drawn, allowing for the camera's field of view.
   * @param {THREE.Camera} camera The camera that looks.
   * @param {THREE.Sphere} sphere What the square's tufts all lie in.
   * @returns {boolean} Whether any has yet to shrink away.
   */
  const isTuftCellInRange = (camera, sphere) => nearestTuft(camera, sphere) < TUFTS_END.last;

  /** Draw only the tufts of a mesh that have not shrunk away at the camera's distance, and none in the water's reflection. */
  function limitTufts(renderer, scene, camera) {
    const { geometry, boundingSphere, userData } = this;
    const nearest = nearestTuft(camera, boundingSphere);
    const share = (TUFTS_END.last - nearest) / (TUFTS_END.last - TUFTS_END.first);
    const isReflection = renderer.getRenderTarget() !== null;
    geometry.instanceCount = isReflection
      ? 0
      : Math.ceil(userData.grassTufts.count * clamp(share, 0, 1));
  }

  /**
   * Build a mesh of tufts.
   * @param {object} tufts What describeTuftMesh gives.
   * @param {Float32Array} tufts.places The x, y, z and height of each.
   * @param {Uint8Array} tufts.looks The colour of each, then its turn, those with the greatest turn first.
   * @param {{center: number[], radius: number}} tufts.sphere What they all lie in.
   * @returns {THREE.Mesh} The mesh.
   */
  function createTuftMesh({ places, looks, sphere }) {
    bladeAttributes ??= createBladeAttributes();
    const { positions, sides, feet, indices } = bladeAttributes;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("bladeSide", new THREE.Float32BufferAttribute(sides, 2));
    geometry.setAttribute("bladeFoot", new THREE.Float32BufferAttribute(feet, 2));
    geometry.setAttribute("tuftPlace", new THREE.InstancedBufferAttribute(places, 4));
    geometry.setAttribute("tuftLook", new THREE.InstancedBufferAttribute(looks, 4, true));
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, getTuftMaterial());
    mesh.name = "grass-tufts";
    mesh.receiveShadow = true;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(...sphere.center), sphere.radius);
    geometry.boundingSphere = mesh.boundingSphere.clone();
    mesh.userData.grassTufts = { sphere, count: places.length / 4 };
    mesh.onBeforeRender = limitTufts;
    return mesh;
  }

  /** Describe a mesh of tufts for createTuftMesh to build again, as when it has been sent from a worker. */
  const describeTuftMesh = ({ geometry: { attributes }, userData: { grassTufts } }) => ({
    places: attributes.tuftPlace.array,
    looks: attributes.tuftLook.array,
    sphere: grassTufts.sphere,
  });

  /** Find the height of a bank's slope so many metres outside the water's edge. */
  function heightOnSlope(profile, out) {
    const next = Math.max(
      1,
      profile.findIndex(([metres]) => metres <= out),
    );
    const [[from, high], [to, low]] = [profile[next - 1], profile[next]];
    return lerp(high, low, clamp((out - from) / (to - from), 0, 1));
  }

  /** List the bands of tufts that a step of bank has, each as metres outside the water's edge, tufts a metre and range of heights. */
  function bandsOf({ kind }, { profile, level }) {
    if (kind === "wall")
      return [{ outs: [0.38, 0.75], every: 0.26, heights: [0.1, 0.24], isRough: false }];
    if (kind !== "earth" || !profile) return [];
    const [[crest]] = profile;
    const muddy = level + (LEVELS.ground - level) * 0.4;
    const lowest = profile.findLast(([, height]) => height > muddy)[0];
    return [
      { outs: [crest - 0.3, crest + 0.4], every: 0.11, heights: [0.18, 0.42], isRough: false },
      { outs: [crest + 0.4, crest + 2], every: 0.22, heights: [0.14, 0.34], isVerge: true },
      { outs: [lowest, crest], every: 0.075, heights: [0.32, 0.85], isRough: true },
    ];
  }

  /**
   * Choose the colour of a tuft in bytes, near that of the ground about it, or olive to straw on a slope.
   * @param {number[]} painted The bytes of the ground's colour.
   * @param {boolean} isRough Whether the tuft is of the rough grass on a slope.
   * @param {() => number} random Gives the random numbers.
   * @param {number[]} out Where to write the red, green and blue bytes.
   * @returns {number[]} out.
   */
  function chooseColor(painted, isRough, random, out) {
    const [dryness, shade] = [random() ** 2, 0.88 + random() * 0.3];
    for (let i = 0; i < 3; i++) {
      const base = isRough
        ? lerp(lerp(ROUGH.green[i], painted[i], 0.35), ROUGH.dry[i], dryness)
        : lerp(painted[i], ROUGH.dry[i], dryness * 0.45);
      out[i] = clamp(Math.round(base * shade), 0, 255);
    }
    return out;
  }

  /** List the tufts along one step of a bank. */
  function tuftsAlong(step, bank, { readColor, isClear, random }) {
    const { x0, z0, x1, z1, start, end, outX, outZ, kind, length } = step;
    const isSlope = kind === "earth";
    const slopeAt = (t) =>
      isSlope ? [lerp(start[0], end[0], t), lerp(start[1], end[1], t)] : [outX, outZ];
    return bandsOf(step, bank).flatMap(({ outs, every, heights, isRough, isVerge }) => {
      const tufts = [];
      for (let along = random() * every; along < length; along += every * (0.5 + random())) {
        const t = along / length;
        const [awayX, awayZ] = slopeAt(t);
        if (Math.hypot(awayX, awayZ) < 0.75) continue;
        const out = lerp(...outs, random());
        const at = (metres) => [lerp(x0, x1, t) + awayX * metres, lerp(z0, z1, t) + awayZ * metres];
        const [x, z] = at(out);
        const crest = isSlope ? bank.profile[0][0] : 0;
        const painted = readColor(...at(Math.max(out, crest + 0.4)));
        const isRooted = isRough ? painted[3] > 250 : isGrass(painted);
        const luck = random();
        const lushness =
          0.5 + 0.5 * Math.sin(x * 0.41 + Math.sin(z * 0.23) * 2) * Math.cos(z * 0.37);
        if (!isRooted || luck > 0.3 + lushness * 0.7 || !isClear(x, z)) continue;
        if (isVerge && isLawn(painted)) continue;
        const height = lerp(...heights, random() * (0.45 + lushness * 0.55));
        const y = isSlope && out < crest ? heightOnSlope(bank.profile, out) : LEVELS.ground;
        const look = chooseColor(painted, isRough, random, [0, 0, 0, 0]);
        look[3] = Math.floor(random() * 256);
        tufts.push({
          place: [x, y - 0.03, z, height * (isLawn(painted) && !isRough ? 0.55 : 1)],
          look,
        });
      }
      return tufts;
    });
  }

  /** Pack the tufts of one square of the map for createTuftMesh, those that are seen from furthest off first. */
  function packTufts(tufts) {
    tufts.sort((a, b) => b.look[3] - a.look[3]);
    const box = new THREE.Box3();
    const foot = new THREE.Vector3();
    const places = new Float32Array(tufts.length * 4);
    const looks = new Uint8Array(tufts.length * 4);
    tufts.forEach(({ place, look }, i) => {
      box.expandByPoint(foot.fromArray(place));
      places.set(place, i * 4);
      looks.set(look, i * 4);
    });
    const { center, radius } = box.getBoundingSphere(new THREE.Sphere());
    return {
      places,
      looks,
      sphere: { center: center.toArray(), radius: radius + 1 },
    };
  }

  /**
   * Grow tufts of grass along banks: at the edge of the grass on top, and longer and rougher on natural slopes above the mud. They take
   * their random numbers from a stream of their own, so that no other plant moves.
   * @param {object} site Where to grow them.
   * @param {Array<{profile: number[][], level: number, steps: object[]}>} site.banks The banks, traced by traceBank.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} site.bounds The rectangle to keep to.
   * @param {(x: number, z: number) => number[]} site.readColor Gives the bytes of the painted ground's colour, with alpha.
   * @param {(x: number, z: number) => boolean} site.isClear Whether nothing is built at a point.
   * @param {number} [site.seed] For the random numbers.
   * @returns {THREE.Mesh[]} A mesh for each square of the map with any, or none if the grassTufts effect is not allowed.
   */
  function createTufts({ banks, bounds, readColor, isClear, seed = 1 }) {
    if (!effects.isAllowed("grassTufts")) return [];
    const random = seededRandom(seed * 7919 + 17);
    const { minX, maxX, minZ, maxZ } = bounds;
    const isFree = (x, z) =>
      x > minX &&
      x < maxX &&
      z > minZ &&
      z < maxZ &&
      isClear(x, z) &&
      WeirPool.TRACKSIDE_SPOTS.every(
        ([viewX, , viewZ]) => Math.hypot(x - viewX, z - viewZ) > VIEW_ROOM,
      );
    const cells = new Map();
    for (const bank of banks)
      for (const step of bank.steps) {
        if (step.isBuiltElsewhere) continue;
        for (const tuft of tuftsAlong(step, bank, { readColor, isClear: isFree, random })) {
          const [x, , z] = tuft.place;
          const key = `${Math.floor(x / TUFT_CELL)}:${Math.floor(z / TUFT_CELL)}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(tuft);
        }
      }
    return [...cells.values()].map((tufts) => createTuftMesh(packTufts(tufts)));
  }

  return { addDetail, createTufts, createTuftMesh, describeTuftMesh, isTuftCellInRange };
})();
