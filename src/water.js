/* River surfaces: wake simulation, planar reflections, and the water shaders. */
WeirPool.createWater = (renderer, sky) => {
  const { world, util, riverFlow } = WeirPool;
  const { seededRandom } = util;
  const { LEVELS, WAVES } = world;
  const SIM_STEP = 1 / 60;
  /**
   * The square of water that carries wakes, in metres and cells. It trails the lifeboat by trailSeconds of travel, so
   * that most of it lies over the wake. Ripples are soaked up within edge metres of its sides, and what is left fades
   * from sight over the fade distance.
   */
  const WAKE_AREA = { size: 320, cells: 640, trailSeconds: 4.5, edge: 14, fade: 30 };
  const WAKE_CELL = WAKE_AREA.size / WAKE_AREA.cells;
  /** Speed of the simulated ripples in m/s, and the m/s² that a push of 1 gives the surface. */
  const RIPPLE_SPEED = 3.48;
  const PUSH_ACCELERATION = 360;
  /** Wave stiffness derived from RIPPLE_SPEED and WAKE_CELL so ripples keep the same physical speed. */
  const WAKE_STIFFNESS = RIPPLE_SPEED ** 2 / (PUSH_ACCELERATION * WAKE_CELL ** 2);
  /** Metres in one frame beyond which a hull must have been lifted and put down, not driven. */
  const JUMP_DISTANCE = 4;
  const MAX_HULLS = 12;
  /** Metres that waves may move the surface, at most, when finding whether it is in view. */
  const WAVE_ALLOWANCE = 2;
  /** Longest side in pixels of the reflection image, since ripples and smear soften finer detail. */
  const MAX_REFLECTION_EDGE = 768;
  /** Most samples for each pixel of the reflection, which smooth its edges. */
  const MAX_REFLECTION_SAMPLES = Math.min(4, renderer.capabilities.maxSamples || 0);
  /** Stationary-only camera tolerances for reusing a cached reflection (any movement forces a fresh render to prevent parallax jitter). */
  const REFLECTION_MOVE_LIMIT_SQ = 1e-6;
  const REFLECTION_QUAT_DOT_MIN = 0.99999999;
  /**
   * Wakes of other craft, by the first word of their names, at their usual speed in m/s: half the hull's beam, height of
   * the wave crests, how far they reach astern and how much they spread per metre of it, and the froth left behind (0 to 1).
   */
  const HULL_WAKES = {
    belle: { speed: 2.5, halfBeam: 2.9, height: 0.03, tail: 34, spread: 0.36, froth: 0.28 },
    coach: { speed: 4.5, halfBeam: 0.8, height: 0.03, tail: 12, spread: 0.3, froth: 0.19 },
    eight: { speed: 4.5, halfBeam: 0.3, height: 0.012, tail: 14, spread: 0.1, froth: 0.17 },
    scull: { speed: 3.5, halfBeam: 0.3, height: 0.008, tail: 9, spread: 0.1, froth: 0.12 },
    ferry: { speed: 2, halfBeam: 1.3, height: 0.018, tail: 11, spread: 0.3, froth: 0.14 },
    kayak: { speed: 1.5, halfBeam: 0.35, height: 0.005, tail: 4, spread: 0.18, froth: 0 },
    paddleboarder: { speed: 1.2, halfBeam: 0.4, height: 0.004, tail: 3, spread: 0.2, froth: 0 },
  };

  const NOISE_GLSL = /* glsl */ `
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }`;

  /** Make a texture tile smoothly and stay calm when seen from far away. */
  function tileSmoothly(texture) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    return texture;
  }

  /**
   * Bake a tiling texture holding ripple slopes (RG), in half floats so glints show no banding. Along each wave the slope
   * repeats from cell to cell, so it is worked out once for each step across the wave.
   */
  function createRippleTexture() {
    const size = 256;
    const random = seededRandom(11);
    const waves = Array.from({ length: 46 }, () => {
      const cycles = 2 + Math.floor(Math.pow(random(), 1.6) * 22);
      const angle = random() * Math.PI * 2;
      const kx = Math.round(Math.cos(angle) * cycles);
      const ky = Math.round(Math.sin(angle) * cycles);
      return {
        kx,
        ky,
        phase: random() * 6.28,
        size: 0.05 / Math.pow(Math.hypot(kx, ky) + 1, 1.15),
      };
    });
    const values = new Float32Array(size * size * 4);
    for (const { kx, ky, phase, size: height } of waves) {
      const lowest = (size - 1) * (Math.min(kx, 0) + Math.min(ky, 0));
      const steps = (size - 1) * (Math.abs(kx) + Math.abs(ky)) + 1;
      const steepness = Float64Array.from(
        { length: steps },
        (_, step) => Math.cos(((lowest + step) / size) * Math.PI * 2 + phase) * height,
      );
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          const slope = steepness[x * kx + y * ky - lowest];
          values[i] += slope * kx;
          values[i + 1] += slope * ky;
        }
      }
    }
    return tileSmoothly(gridTexture(values, size, size));
  }

  /** Bake a tiling froth texture: webbed lace (R), fine bubbles (G), lumpy relief (B) and broad patches (A). */
  function createFoamTexture() {
    const target = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false });
    tileSmoothly(target.texture);
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader: FULL_SCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        vec2 scatter(vec2 cell) { return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453); }
        float tiledNoise(vec2 uv, float cells) {
          vec2 p = uv * cells, i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(scatter(mod(i, cells)).x, scatter(mod(i + vec2(1, 0), cells)).x, f.x),
                     mix(scatter(mod(i + vec2(0, 1), cells)).x, scatter(mod(i + vec2(1, 1), cells)).x, f.x), f.y);
        }
        float tiledFbm(vec2 uv, float cells) {
          float total = 0.0, size = 0.5;
          for (int i = 0; i < 5; i++) { total += tiledNoise(uv, cells) * size; cells *= 2.0; size *= 0.5; }
          return total / 0.97;
        }
        float webbing(vec2 uv, float cells) {
          vec2 p = uv * cells, i = floor(p), f = fract(p);
          float nearest = 9.0, second = 9.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 cell = vec2(x, y);
            float d = length(cell + scatter(mod(i + cell, cells)) - f);
            if (d < nearest) { second = nearest; nearest = d; } else second = min(second, d);
          }
          return 1.0 - smoothstep(0.0, 0.62, second - nearest);
        }
        void main() {
          vec2 warp = vec2(tiledFbm(vUv, 9.0), tiledFbm(vUv + 0.37, 9.0)) - 0.5;
          vec2 uv = vUv + warp * 0.11;
          float broad = tiledFbm(vUv, 4.0);
          float bubbles = webbing(uv + warp * 0.03, 58.0);
          float fine = webbing(uv, 27.0);
          float lace = webbing(uv, 11.0) * 0.44 + fine * 0.32 + bubbles * 0.24;
          lace *= 0.55 + 0.9 * tiledFbm(vUv + 0.61, 14.0);
          float froth = 0.5 * bubbles + 0.5 * tiledFbm(vUv + 0.17, 48.0);
          float relief = 0.65 * tiledFbm(uv, 10.0) + 0.35 * fine;
          gl_FragColor = vec4(clamp(lace, 0.0, 1.0), froth, relief, smoothstep(0.2, 0.8, broad));
        }`,
    });
    renderFullScreen(material, target);
    return target.texture;
  }

  const FULL_SCREEN_VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const fullScreenQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  fullScreenQuad.frustumCulled = false;
  const fullScreenScene = new THREE.Scene().add(fullScreenQuad);
  const fullScreenCamera = new THREE.Camera();

  /** Run a material over every pixel of a render target. */
  function renderFullScreen(material, target) {
    fullScreenQuad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(fullScreenScene, fullScreenCamera);
    renderer.setRenderTarget(null);
  }

  /** Wrap a float grid as a filterable half-float texture. */
  function gridTexture(values, columns, rows) {
    const half = new Uint16Array(values.length);
    for (let i = 0; i < values.length; i++) half[i] = THREE.DataUtils.toHalfFloat(values[i]);
    const texture = new THREE.DataTexture(
      half,
      columns,
      rows,
      THREE.RGBAFormat,
      THREE.HalfFloatType,
    );
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return util.releaseAfterUpload(texture);
  }

  /** Soften the seams between stretches of weir in the white water and current, leaving the wave height exact. */
  function createTurbulenceTexture() {
    const { values, columns, rows } = world.turbulenceField;
    let current = values;
    for (let pass = 0; pass < 6; pass++) {
      const next = current.slice();
      for (let r = 1; r < rows - 1; r++) {
        for (let c = 1; c < columns - 1; c++) {
          const i = (r * columns + c) * 4;
          for (const channel of [0, 2, 3]) {
            const k = i + channel;
            next[k] =
              (current[k] * 2 +
                current[k - 4] +
                current[k + 4] +
                current[k - columns * 4] +
                current[k + columns * 4]) /
              6;
          }
        }
      }
      current = next;
    }
    return gridTexture(current, columns, rows);
  }

  const rippleTexture = createRippleTexture();
  const foamTexture = createFoamTexture();
  const field = WeirPool.createWaterField(renderer);
  const turbulenceTexture = createTurbulenceTexture();
  /** How strongly the river runs now, shared by every shader that needs it. */
  const streamUniforms = { streamScale: { value: 0 }, weirVigour: { value: 1 } };
  const { turbulenceField } = world;
  const weirArea = new THREE.Vector4(
    turbulenceField.minX,
    turbulenceField.minZ,
    turbulenceField.width,
    turbulenceField.depth,
  );
  /** Draw the wakes of craft other than the lifeboat over the simulation, as one patch of water for each. */
  function createHullWakes(area) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3),
    );
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    const [path, hull, wash] = ["path", "hull", "wash"].map((name) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(MAX_HULLS * 4), 4);
      geometry.setAttribute(name, attribute.setUsage(THREE.DynamicDrawUsage));
      return attribute;
    });
    const spread = new THREE.InstancedBufferAttribute(new Float32Array(MAX_HULLS), 1);
    geometry.setAttribute("spread", spread.setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendEquationAlpha: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: {
        ...field.uniforms,
        area: { value: area },
        progress: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 path; // where the hull was and where it is now: x, z, x, z
        attribute vec4 hull; // forward x, forward z, half length, half beam
        attribute vec4 wash; // push, wavelength, tail, froth
        attribute float spread;
        uniform vec4 area;
        uniform float progress;
        varying vec2 vWorld, vLocal, vHull;
        varying vec4 vWash;
        varying float vSpread;
        void main() {
          float reach = hull.z * 2.0 + wash.z;
          vLocal = vec2(position.x * (hull.w + reach * spread + wash.y), hull.z + 1.0 - position.y * (reach + 1.0));
          vWorld = mix(path.xy, path.zw, progress) + vLocal.x * vec2(hull.y, -hull.x) + vLocal.y * hull.xy;
          vHull = hull.zw;
          vWash = wash;
          vSpread = spread;
          gl_Position = vec4((vWorld - area.xy) / area.zw * 2.0 - 1.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vWorld, vLocal, vHull; // vLocal: x to port, y forward. vHull: half length, half beam.
        varying vec4 vWash;
        varying float vSpread;
        ${NOISE_GLSL}
        ${field.glsl}
        void main() {
          float side = abs(vLocal.x), aft = vHull.x - vLocal.y;
          float wavelength = vWash.y, turn = 6.2832 / wavelength;
          float reach = vHull.x * 2.0 + vWash.z;
          float arm = vHull.y + max(aft, 0.0) * vSpread;
          float onArm = exp(-pow((side - arm * 0.92) / (wavelength * 0.3 + arm * 0.16), 2.0));
          float within = 1.0 - smoothstep(arm, arm + wavelength * 0.4, side);
          float astern = smoothstep(vHull.x * 1.6, vHull.x * 2.2, aft);
          float crests = onArm * cos(turn * (side * 0.816 - aft * 0.577)) + 0.4 * within * astern * cos(turn * aft * 0.667);
          crests *= smoothstep(0.0, wavelength * 0.6, aft) * (1.0 - smoothstep(reach * 0.45, reach, aft));
          crests *= 0.6 + 0.8 * noise(vWorld * 0.45);
          vec2 churn = vec2(side / (vHull.y * 0.75), (vLocal.y + vHull.x + 0.4) / (0.7 + vHull.y * 0.5));
          float froth = vWash.w * exp(-dot(churn, churn)) * (0.4 + 0.9 * noise(vWorld * 2.3));
          float open = smoothstep(-0.6, 0.6, fieldAt(vWorld).r);
          gl_FragColor = vec4(0.0, vWash.x * crests * open, 0.0, froth * open);
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    const tracks = new WeakMap();

    /** Work out the push that raises crests of the wanted height at a hull's speed, which the ripples partly outrun. */
    function pushFor(height, wavelength, speed) {
      const ripple = RIPPLE_SPEED ** 2;
      const response = Math.max(ripple - (speed * 0.577) ** 2, ripple * 0.25);
      return (height * response * ((Math.PI * 2) / wavelength) ** 2) / PUSH_ACCELERATION;
    }

    /** Tell whether any of a craft's wake can fall inside the area. */
    function isInArea({ x, z, halfLength }, { tail }) {
      const margin = halfLength + tail;
      return (
        x > area.x - margin &&
        z > area.y - margin &&
        x < area.x + area.z + margin &&
        z < area.y + area.w + margin
      );
    }

    /** Follow a craft since the last update; a wake builds up gently behind one that has just been put down. */
    function follow(craft, usualSpeed, dt) {
      const track = tracks.get(craft) ?? createTrack();
      tracks.set(craft, track);
      if (moveTrack(track, craft)) track.strength = 0;
      const wanted = Math.min(1.2, (Math.abs(craft.speed) / usualSpeed) ** 2);
      track.strength = THREE.MathUtils.damp(track.strength, wanted, 1.2, dt);
      return track;
    }

    /** Set out the patches for the craft that are present and near enough to matter. */
    function update(craft, dt) {
      let count = 0;
      for (const each of craft) {
        const kind = HULL_WAKES[each.name?.split(" ")[0]] ?? HULL_WAKES.coach;
        if (each.isPresent === false || !isInArea(each, kind)) {
          tracks.delete(each);
          continue;
        }
        const { fromX, fromZ, x, z, strength } = follow(each, kind.speed, dt);
        if (strength < 0.01 || count === MAX_HULLS) continue;
        const wavelength = Math.max(WAKE_CELL * 4, 0.427 * each.speed ** 2);
        const push = pushFor(kind.height * strength, wavelength, each.speed);
        path.setXYZW(count, fromX, fromZ, x, z);
        hull.setXYZW(
          count,
          Math.sin(each.heading),
          Math.cos(each.heading),
          each.halfLength,
          kind.halfBeam,
        );
        wash.setXYZW(count, push, wavelength, kind.tail, kind.froth * Math.min(1, strength));
        spread.setX(count, kind.spread);
        count++;
      }
      mesh.visible = count > 0;
      geometry.instanceCount = count;
      if (count) for (const attribute of [path, hull, wash, spread]) attribute.needsUpdate = true;
    }

    return { mesh, update, sweep: (progress) => (material.uniforms.progress.value = progress) };
  }

  /** Remember where a hull was at the last update; it starts nowhere. */
  const createTrack = () => ({ x: NaN, z: NaN, fromX: NaN, fromZ: NaN, strength: 0 });

  /**
   * Move a hull's track on to its present position.
   * @returns {boolean} Whether the hull was lifted there, or is new, so that no wake joins the two places.
   */
  function moveTrack(track, { x, z }) {
    const isLifted = !(Math.hypot(x - track.x, z - track.z) < JUMP_DISTANCE);
    track.fromX = isLifted ? x : track.x;
    track.fromZ = isLifted ? z : track.z;
    track.x = x;
    track.z = z;
    return isLifted;
  }

  /** Build the ping-pong simulation storing height (R), velocity (G) and foam (A), over an area that follows the lifeboat. */
  function createWakeSimulation() {
    const createTarget = () =>
      new THREE.WebGLRenderTarget(WAKE_AREA.cells, WAKE_AREA.cells, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
    let current = createTarget();
    let next = createTarget();
    const area = new THREE.Vector4(0, 0, WAKE_AREA.size, WAKE_AREA.size);
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        state: { value: null },
        shift: { value: new THREE.Vector2() },
        area: { value: area },
        boat: { value: new THREE.Vector4() },
        drive: { value: new THREE.Vector4() },
        ...streamUniforms,
        ...field.uniforms,
      },
      vertexShader: FULL_SCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D state;
        uniform float streamScale;
        uniform vec2 shift; // how far the area has moved since the last step, as a fraction of its size
        uniform vec4 area, boat, drive; // boat: x, z, forward x, forward z. drive: speed ratio, throttle, contact, slide.
        varying vec2 vUv;
        const float TEXEL = ${(1 / WAKE_AREA.cells).toFixed(8)};
        ${NOISE_GLSL}
        ${field.glsl}
        float blob(vec2 p, vec2 centre, vec2 size) { vec2 d = (p - centre) / size; return exp(-dot(d, d)); }
        void main() {
          vec2 uv = vUv + shift;
          vec2 p = area.xy + vUv * area.zw;
          vec4 place = fieldAt(p);
          vec2 stream = place.ba * streamScale;
          vec4 here = texture2D(state, uv);
          vec4 l = texture2D(state, uv - vec2(TEXEL, 0)), r = texture2D(state, uv + vec2(TEXEL, 0));
          vec4 d = texture2D(state, uv - vec2(0, TEXEL)), u = texture2D(state, uv + vec2(0, TEXEL));
          float height = here.r, velocity = here.g, foam = texture2D(state, uv - stream * ${SIM_STEP.toFixed(8)} / area.zw).a;
          velocity += (l.r + r.r + d.r + u.r - 4.0 * height) * ${WAKE_STIFFNESS.toFixed(6)};
          velocity *= 0.988;
          vec2 offset = p - boat.xy;
          float fresh = 0.0;
          if (dot(offset, offset) < 81.0) {
            vec2 local = vec2(offset.x * boat.w - offset.y * boat.z, dot(offset, boat.zw)); // x to port, y forward
            float planing = drive.x * drive.z;
            float ragged = 0.45 + 1.1 * noise(p * 1.7);
            velocity -= planing * 0.32 * blob(local, vec2(0.0, -0.8), vec2(0.8, 1.7));
            velocity += planing * 0.2 * ragged * (blob(local, vec2(1.25, -0.2), vec2(0.5, 1.2)) + blob(local, vec2(-1.25, -0.2), vec2(0.5, 1.2)));
            velocity += planing * 0.1 * (ragged - 1.0) * blob(local, vec2(0.0, -3.2), vec2(0.9, 0.9));
            float speckle = 0.35 + 0.95 * noise(p * 2.3 + drive.x * 7.0);
            float wash = blob(local, vec2(0.0, -3.0), vec2(0.72, 1.2)) * max(drive.y * 0.7, planing);
            float bowWave = planing * planing * (blob(local, vec2(1.35, -1.0), vec2(0.3, 1.2)) + blob(local, vec2(-1.35, -1.0), vec2(0.3, 1.2)));
            float scuff = drive.w * blob(local, vec2(0.0, -1.0), vec2(1.5, 2.0));
            fresh = clamp((wash * 1.5 + bowWave * 0.95 + scuff * 0.7) * speckle + wash * 0.3, 0.0, 1.0);
          }
          height = clamp(height + velocity * ${(SIM_STEP * 6).toFixed(4)}, -0.4, 0.4) * 0.998;
          float breaking = smoothstep(0.17, 0.42, length(vec2(r.r - l.r, u.r - d.r)) * ${(0.5 / WAKE_CELL).toFixed(4)});
          if (breaking > 0.0) breaking *= noise(p * 3.1 + 7.0);
          foam = mix(foam, 0.25 * (l.a + r.a + d.a + u.a), 0.03) * 0.9945;
          foam = max(foam, max(fresh, breaking * 0.45));
          float open = smoothstep(-0.6, 0.6, place.r) * (1.0 - 0.07 * place.g); // waves die away up the beach
          vec2 fromEdge = min(vUv, 1.0 - vUv) * area.zw;
          float soaked = 1.0 - clamp(min(fromEdge.x, fromEdge.y) / ${WAKE_AREA.edge.toFixed(1)}, 0.0, 1.0);
          open *= 1.0 - 0.12 * soaked * soaked;
          open *= step(max(abs(uv.x - 0.5), abs(uv.y - 0.5)), 0.5);
          gl_FragColor = vec4(height * open, velocity * open, 0.0, foam * open);
        }`,
    });
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    surface.frustumCulled = false;
    const hulls = createHullWakes(area);
    const scene = new THREE.Scene().add(surface, hulls.mesh);
    const track = createTrack();
    const centre = new THREE.Vector2();
    const corner = new THREE.Vector2(NaN, NaN);
    let pending = 0;

    /** Move the area by whole cells to trail the lifeboat, or straight to it after a jump, and note the shift. */
    function recentre(boat, isLifted, dt) {
      if (isLifted) centre.set(boat.x, boat.z);
      else {
        centre.x = THREE.MathUtils.damp(centre.x, boat.x, 1 / WAKE_AREA.trailSeconds, dt);
        centre.y = THREE.MathUtils.damp(centre.y, boat.z, 1 / WAKE_AREA.trailSeconds, dt);
      }
      const column = Math.round((centre.x - WAKE_AREA.size / 2) / WAKE_CELL);
      const row = Math.round((centre.y - WAKE_AREA.size / 2) / WAKE_CELL);
      if (!Number.isNaN(corner.x))
        material.uniforms.shift.value
          .set(column - corner.x, row - corner.y)
          .divideScalar(WAKE_AREA.cells);
      corner.set(column, row);
      area.x = column * WAKE_CELL;
      area.y = row * WAKE_CELL;
    }

    /**
     * Advance the ripples, sweeping every hull smoothly between frames.
     * @param {object} boat The lifeboat's state, from dynamics.
     * @param {number} dt Seconds since the last frame.
     * @param {Array<{name: string, x: number, z: number, heading: number, speed: number, halfLength: number,
     *   isPresent: boolean}>} [craft] Other craft that leave wakes, as listed by the river traffic. Each must stay the
     *   same object from frame to frame.
     * @param {{maxSteps?: number}} [options] Maximum simulation steps to run in one call; defaults to 2 (full speed down to 30 fps).
     */
    function update(boat, dt, craft = [], { maxSteps = 2 } = {}) {
      pending += dt;
      const steps = Math.min(Math.floor(pending / SIM_STEP), maxSteps);
      if (!steps) return;
      pending = Math.min(pending - steps * SIM_STEP, SIM_STEP * 0.99);
      const seconds = steps * SIM_STEP;
      recentre(boat, moveTrack(track, boat), seconds);
      hulls.update(craft, seconds);
      material.uniforms.drive.value.set(
        Math.min(1, Math.abs(boat.speed) / 12.8),
        Math.abs(boat.throttle),
        boat.contact,
        boat.slide,
      );
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        material.uniforms.boat.value.set(
          util.lerp(track.fromX, boat.x, t),
          util.lerp(track.fromZ, boat.z, t),
          Math.sin(boat.heading),
          Math.cos(boat.heading),
        );
        hulls.sweep(t);
        material.uniforms.state.value = current.texture;
        renderer.setRenderTarget(next);
        renderer.render(scene, fullScreenCamera);
        renderer.setRenderTarget(null);
        material.uniforms.shift.value.set(0, 0);
        [current, next] = [next, current];
      }
    }

    /** Forget where the lifeboat was, so that moving it elsewhere draws no wake on the way. */
    const lift = () => (track.x = NaN);

    return { update, lift, area, texture: () => current.texture };
  }

  const wake = createWakeSimulation();

  /** Build the mirrored camera that renders reflections in the tidal river. */
  function createReflection() {
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: MAX_REFLECTION_SAMPLES,
    });
    const camera = new THREE.PerspectiveCamera();
    const matrix = new THREE.Matrix4();
    const plane = new THREE.Plane();
    const clip = new THREE.Vector4();
    const corner = new THREE.Vector4();
    const flip = new THREE.Matrix4().makeScale(1, -1, 1);
    const upAxis = new THREE.Vector3(0, 1, 0);
    const viewerPosition = new THREE.Vector3();
    const viewerForward = new THREE.Vector3();
    const viewerUp = new THREE.Vector3();
    const viewerRotation = new THREE.Quaternion();
    const lookTarget = new THREE.Vector3();
    const lastPos = new THREE.Vector3();
    const lastQuat = new THREE.Quaternion();
    let lastFov = 0;
    let maxEdge = MAX_REFLECTION_EDGE;
    let interval = 1;
    let framesSince = 0;
    let isDirty = true;
    let lastWidth = 0;
    let lastHeight = 0;
    let lastQuality = 0.5;

    /** Resize the reflection target to fit the cached viewport dimensions and current edge cap. */
    function applySize(width, height, quality) {
      lastWidth = width;
      lastHeight = height;
      lastQuality = quality;
      const scale = Math.min(quality, maxEdge / Math.max(width, height, 1));
      target.setSize(
        Math.max(64, Math.round(width * scale)),
        Math.max(64, Math.round(height * scale)),
      );
      isDirty = true;
    }

    /**
     * Update the reflection edge cap, smoothing and frame cadence for tiered quality adaptation.
     * @param {{maxEdge: number, interval: number, samples: number}} settings Longest side in pixels, frames between reflection
     *   renders, and samples for each pixel, or 0 for no smoothing.
     */
    function setQuality({ maxEdge: nextEdge, interval: nextInterval, samples }) {
      interval = nextInterval;
      const nextSamples = Math.min(samples, MAX_REFLECTION_SAMPLES);
      if (nextSamples !== target.samples) {
        target.samples = nextSamples;
        target.dispose();
        isDirty = true;
      }
      if (nextEdge !== maxEdge) {
        maxEdge = nextEdge;
        if (lastWidth > 0) applySize(lastWidth, lastHeight, lastQuality);
      }
    }

    /** Mark the cached reflection stale so the next update re-renders immediately. */
    const invalidate = () => (isDirty = true);

    /** Replace the near plane so nothing under the water is drawn in the reflection. */
    function clipBelowSurface() {
      plane.set(upAxis, 0.03).applyMatrix4(camera.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = camera.projectionMatrix.elements;
      corner.set(
        (Math.sign(clip.x) + e[8]) / e[0],
        (Math.sign(clip.y) + e[9]) / e[5],
        -1,
        (1 + e[10]) / e[14],
      );
      clip.multiplyScalar(2 / clip.dot(corner));
      e[2] = clip.x;
      e[6] = clip.y;
      e[10] = clip.z + 1;
      e[14] = clip.w;
    }

    /** Render the scene as seen from below the surface, hiding the given objects, or reuse the cached reflection when allowed. */
    function update(scene, viewer, hidden, beforeRender) {
      viewer.updateMatrixWorld();
      viewerPosition.setFromMatrixPosition(viewer.matrixWorld);
      viewer.getWorldQuaternion(viewerRotation);
      framesSince++;
      if (
        !isDirty &&
        framesSince < interval &&
        Math.abs(viewer.fov - lastFov) <= 1e-4 &&
        viewerPosition.distanceToSquared(lastPos) < REFLECTION_MOVE_LIMIT_SQ &&
        Math.abs(lastQuat.dot(viewerRotation)) > REFLECTION_QUAT_DOT_MIN
      ) {
        return;
      }
      isDirty = false;
      framesSince = 0;
      lastPos.copy(viewerPosition);
      lastQuat.copy(viewerRotation);
      lastFov = viewer.fov;
      viewer.getWorldDirection(viewerForward);
      viewerUp.copy(upAxis).applyQuaternion(viewerRotation);
      lookTarget.copy(viewerPosition).add(viewerForward).applyMatrix4(flip);
      camera.position.copy(viewerPosition).applyMatrix4(flip);
      camera.up.copy(viewerUp).applyMatrix4(flip);
      camera.lookAt(lookTarget);
      camera.fov = viewer.fov;
      camera.near = viewer.near;
      camera.far = viewer.far;
      camera.updateMatrixWorld();
      camera.projectionMatrix.copy(viewer.projectionMatrix);
      beforeRender?.(camera);
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      matrix.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
      clipBelowSurface();
      drawReflection(scene, hidden);
    }

    /**
     * Draw the scene into the reflection, without shadows being drawn again, the given objects, or the fine detail of surfaces that
     * ripples and the smaller picture would hide. Weathering stays, as its tideline meets its own reflection.
     */
    function drawReflection(scene, hidden) {
      const { surfaceRelief, grassDetail } = WeirPool.effects.uniforms;
      const savedRelief = surfaceRelief.value;
      const savedGrass = grassDetail.value;
      const visibility = hidden.map((object) => object.visible);
      const shadowsAuto = renderer.shadowMap.autoUpdate;
      const shadowsNeeded = renderer.shadowMap.needsUpdate;
      try {
        surfaceRelief.value = 0;
        grassDetail.value = 0;
        hidden.forEach((object) => (object.visible = false));
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = false;
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(null);
        renderer.shadowMap.autoUpdate = shadowsAuto;
        renderer.shadowMap.needsUpdate = shadowsNeeded;
        hidden.forEach((object, i) => (object.visible = visibility[i]));
        surfaceRelief.value = savedRelief;
        grassDetail.value = savedGrass;
      }
    }

    return { update, target, matrix, resize: applySize, setQuality, invalidate };
  }

  const reflection = createReflection();

  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]);
  Object.assign(uniforms, sky.uniforms, sky.shadowUniforms, streamUniforms, field.uniforms, {
    ripples: { value: rippleTexture },
    froth: { value: foamTexture },
    richmondLockCentre: {
      value: new THREE.Vector2(
        ...(WeirPool.reaches.find("richmond-riverside")
          ? WeirPool.richmondCrossings.lock.centre
          : [10000, 10000]),
      ),
    },
    turbulenceMap: { value: turbulenceTexture },
    wakeMap: { value: null },
    reflectionMap: { value: reflection.target.texture },
    reflectionMatrix: { value: reflection.matrix },
    weirArea: { value: weirArea },
    wakeArea: { value: wake.area },
    boat: { value: new THREE.Vector4() },
  });

  /**
   * Create a material for flat water.
   * @param {Object<string, number>} [defines] What it has: nothing for the calm water above the weir, TIDAL for the detail of the
   *   tidal river, and BANKS too for a line of scum along the banks, which the river past the last reach goes without.
   */
  function createWaterMaterial(defines = {}) {
    const waves = WAVES.map(
      (w) =>
        `h += sin(p.x * ${w.x.toFixed(3)} + p.y * ${w.z.toFixed(3)} + time * ${w.speed.toFixed(3)}) * ${w.height.toFixed(4)};`,
    ).join("\n");
    return new THREE.ShaderMaterial({
      uniforms,
      fog: true,
      defines,
      vertexShader: /* glsl */ `
        uniform float time;
        uniform float streamScale, weirVigour;
        uniform sampler2D turbulenceMap;
        uniform vec4 weirArea;
        varying vec3 vWorld;
        #include <fog_pars_vertex>
        ${field.glsl}
        float waveHeight(vec2 p) { float h = 0.0; ${waves} return h; }
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          #ifdef TIDAL
            vec2 mapUv = clamp((world.xz - weirArea.xy) / weirArea.zw, 0.0, 1.0);
            vec2 stream = fieldAt(world.xz).ba * streamScale;
            float chop = 1.0 + (texture2D(turbulenceMap, mapUv).g - 1.0) * weirVigour + length(stream) * ${riverFlow.CHOP_PER_SPEED.toFixed(2)};
            world.y += waveHeight(world.xz) * chop;
          #endif
          vWorld = world.xyz;
          vec4 mvPosition = viewMatrix * world;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform float streamScale, weirVigour, sunShare, sunOpenSkyLuma;
        uniform vec3 sunGlint, waterLight, zenithSky;
        uniform sampler2D ripples, froth, turbulenceMap, wakeMap, reflectionMap;
        uniform vec4 weirArea, wakeArea, boat;
        uniform vec2 richmondLockCentre;
        uniform mat4 reflectionMatrix;
        varying vec3 vWorld;
        #include <common>
        #include <packing>
        #include <fog_pars_fragment>
        ${NOISE_GLSL}
        ${field.glsl}
        ${sky.glsl}
        ${sky.shadowGlsl}

        const vec2 CURRENT = vec2(-0.42, -0.2);
        const float WAKE_TEXEL = ${(1 / WAKE_AREA.cells).toFixed(8)}, FADE = ${WAKE_AREA.fade.toFixed(1)};

        /* Sample one froth layer carried by the current, cross-fading two phases with explicit gradients for branched use. */
        vec4 driftingFroth(vec2 p, vec2 flow, float scale, float rate, vec2 dpdx, vec2 dpdy) {
          float a = fract(time * rate), b = fract(time * rate + 0.5);
          vec2 gx = dpdx * scale, gy = dpdy * scale;
          vec4 first = textureGrad(froth, (p - flow * a / rate) * scale, gx, gy);
          vec4 second = textureGrad(froth, (p - flow * b / rate + 3.7) * scale, gx, gy);
          return mix(first, second, abs(a * 2.0 - 1.0));
        }

        /* Sum three sizes of ripple, for a patch of water that drifts on the wind. */
        vec2 rippleSlope(vec2 drifted) {
          vec2 slope = texture2D(ripples, drifted * 0.045 + time * 0.004).rg * 0.5;
          slope += texture2D(ripples, drifted * 0.13 - time * vec2(0.011, -0.007)).rg * 0.45;
          return slope + texture2D(ripples, drifted * 0.41 + time * vec2(-0.02, 0.026)).rg * 0.4;
        }

        /* Carry ripples along on the stream, cross-fading two phases to hide the loop and keeping them as steep throughout. */
        vec2 carriedRipples(vec2 drifted, vec2 stream) {
          const float RATE = 0.3;
          float a = fract(time * RATE), b = fract(time * RATE + 0.5);
          float fade = abs(a * 2.0 - 1.0);
          vec2 sum = rippleSlope(drifted - stream * a / RATE) * (1.0 - fade) + rippleSlope(drifted - stream * b / RATE + 17.3) * fade;
          return sum / length(vec2(fade, 1.0 - fade));
        }

        /* Cap a slope's steepness smoothly, keeping its direction. */
        vec2 capSlope(vec2 slope, float limit) { return slope / (1.0 + length(slope) / limit); }

        /* Look up the mirrored scene along a reflected ray, falling back to open sky off the edge of the picture. */
        vec3 mirroredScene(vec3 bounce, float smear) {
          vec4 seen = reflectionMatrix * vec4(vWorld.x + bounce.x * 30.0, bounce.y * 30.0, vWorld.z + bounce.z * 30.0, 1.0);
          vec2 screen = seen.xy / max(seen.w, 0.1);
          vec2 inset = smoothstep(vec2(-0.25), vec2(0.0), screen) * smoothstep(vec2(-0.25), vec2(0.0), 1.0 - screen);
          vec2 spread = vec2(0.0015, 0.009) * smear;
          vec3 scene = texture2D(reflectionMap, clamp(screen, 0.002, 0.998)).rgb * 0.4;
          scene += texture2D(reflectionMap, clamp(screen + spread, 0.002, 0.998)).rgb * 0.3;
          scene += texture2D(reflectionMap, clamp(screen - spread, 0.002, 0.998)).rgb * 0.3;
          return mix(skyColor(bounce), scene, inset.x * inset.y * step(0.1, seen.w));
        }

        /* Slope of the facets too small to make out as waves, for a size of ripple set by scale. */
        vec2 facetSlope(vec2 drifted, float scale, vec2 dpdx, vec2 dpdy) {
          return textureGrad(ripples, drifted * scale + time * vec2(0.06, -0.045), dpdx * scale, dpdy * scale).rg
            + textureGrad(ripples, drifted.yx * scale * 1.7 - time * vec2(0.09, 0.07), dpdx.yx * scale * 1.7, dpdy.yx * scale * 1.7).gr;
        }

        /*
         * Break the sun's reflection into sparkles: only facets that throw it at the eye light up. The facets are sized to
         * cover a few pixels at any distance, blending from one size to the next, so that they neither blur nor shimmer.
         */
        float sunSparkle(vec2 slope, vec3 toEye, vec2 drifted, vec2 dpdx, vec2 dpdy) {
          vec3 halfway = normalize(toEye + sunDirection);
          vec2 miss = slope + halfway.xz / max(halfway.y, 0.05);
          float away = dot(miss, miss);
          if (away > 0.36) return 0.0;
          float footprint = sqrt(length(dpdx) * length(dpdy));
          float size = min(-log2(footprint * 40.0), 1.3);
          float scale = exp2(floor(size));
          vec2 facets = mix(facetSlope(drifted, scale, dpdx, dpdy), facetSlope(drifted, scale * 2.0, dpdx, dpdy), fract(size));
          miss += facets * 0.5;
          return exp(-dot(miss, miss) / 0.0016) * 3.6 + 0.022 * exp(-away / 0.035);
        }

        void main() {
          vec2 p = vWorld.xz;
          vec2 dpdx = dFdx(p), dpdy = dFdy(p);
          vec3 toEye = cameraPosition - vWorld;
          float distanceToEye = length(toEye);
          toEye /= distanceToEye;
          float chop = 1.0, whiteWater = 0.0, wakeFoam = 0.0, shoreline = 0.0, shallows = 0.0;
          vec2 flow = CURRENT, stream = vec2(0.0), wakeSlope = vec2(0.0);
          #ifdef TIDAL
            vec2 mapUv = (p - weirArea.xy) / weirArea.zw;
            vec4 rough = texture2D(turbulenceMap, clamp(mapUv, 0.0, 1.0));
            vec4 place = fieldAt(p);
            stream = place.ba * streamScale;
            whiteWater = min(rough.r * 1.12 * weirVigour, 1.0);
            chop = 1.0 + (rough.g - 1.0) * weirVigour + length(stream) * ${riverFlow.CHOP_PER_SPEED.toFixed(2)};
            flow = rough.ba * weirVigour + stream;
            // The raised Richmond sluices leave three flowing spans. Disturb only their downstream surface.
            vec2 deltaLock = p - richmondLockCentre;
            if (dot(deltaLock, deltaLock) < 3600.0 && streamScale > 0.0) {
              vec2 axis = vec2(0.707107, -0.707107);
              float across = dot(deltaLock, axis);
              float below = -dot(deltaLock, vec2(0.707107));
              float span = abs(mod(across + 11.5, 23.0) - 11.5);
              float boil = smoothstep(2.0, 6.0, below) * (1.0 - smoothstep(8.0, 40.0, below))
                * (1.0 - smoothstep(32.0, 35.0, abs(across)));
              float curl = noise(vec2(across * 0.32, below * 0.23 - time * 0.35));
              float churn = boil * min(1.0, sqrt(streamScale)) * (0.35 + curl)
                * (0.55 + 0.45 * smoothstep(4.0, 10.0, span));
              whiteWater = max(whiteWater, min(0.78, churn));
              chop += churn * 1.6;
              flow += churn * (axis * (curl - 0.5) - vec2(0.62));
            }
            #ifdef BANKS
              if (mapUv.x < 1.0 && mapUv.y < 1.0) {
                shallows = place.g;
                shoreline = (1.0 - smoothstep(0.0, 1.3, abs(place.r - 0.3))) * (1.0 - 0.45 * shallows);
              }
            #endif
            vec2 wakeUv = (p - wakeArea.xy) / wakeArea.zw;
            vec2 fromEdge = min(wakeUv, 1.0 - wakeUv) * wakeArea.zw;
            float wakeShown = smoothstep(0.0, FADE, min(fromEdge.x, fromEdge.y));
            if (wakeShown > 0.0) {
              vec4 wakeHere = texture2D(wakeMap, wakeUv);
              wakeFoam = wakeHere.a * wakeShown;
              wakeSlope = vec2(
                texture2D(wakeMap, wakeUv + vec2(WAKE_TEXEL, 0.0)).r - wakeHere.r,
                texture2D(wakeMap, wakeUv + vec2(0.0, WAKE_TEXEL)).r - wakeHere.r) / ${WAKE_CELL.toFixed(4)} * wakeShown;
            }
          #endif

          wakeSlope = capSlope(wakeSlope * 1.9, 0.36);
          float disturbed = clamp(length(wakeSlope) * 4.0 + wakeFoam + whiteWater * 1.5, 0.0, 1.0);
          vec2 drifted = p - CURRENT * time * 0.35;
          #ifdef TIDAL
            vec2 slope = streamScale > 0.1 ? carriedRipples(drifted, stream) : rippleSlope(drifted);
          #else
            vec2 slope = rippleSlope(drifted);
          #endif
          float rush = smoothstep(0.5, 2.6, length(stream));
          float gusts = 0.6 * noise(p * 0.021 + time * 0.02) + 0.4 * noise(p.yx * vec2(0.09, 0.05) - time * 0.04);
          float wind = smoothstep(0.28, 0.68, gusts);
          slope *= 0.2 * (0.55 + 0.45 * chop) * mix(0.5, 1.25, wind);
          if (disturbed > 0.01) {
            slope += (textureGrad(ripples, drifted * 0.29 + time * vec2(0.05, -0.04), dpdx * 0.29, dpdy * 0.29).rg
              + textureGrad(ripples, drifted.yx * 0.93 - time * 0.07, dpdx.yx * 0.93, dpdy.yx * 0.93).rg) * 0.14 * disturbed;
          }
          slope += wakeSlope;
          slope = capSlope(slope / (1.0 + distanceToEye * 0.006), 0.6);
          vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

          float facing = max(dot(normal, toEye), 0.0);
          float fresnel = min(0.03 + 0.97 * pow(1.0 - facing, 5.0), 0.82);
          vec3 bounce = reflect(-toEye, normal);
          bounce.y = abs(bounce.y);
          #ifdef TIDAL
            vec3 mirrored = mirroredScene(bounce, 0.4 + wind + disturbed * 2.0);
          #else
            vec3 mirrored = skyColor(bounce);
          #endif

          vec2 sunlit = sunReaching(vWorld + vec3(slope.x, 0.0, slope.y) * 1.6, 0.4);
          float inSun = 1.0 - sunShare * 0.65 * (1.0 - sunlit.x);
          float light = 0.5 + 0.5 * max(sunDirection.y, 0.0);
          float sunward = dot(slope, -sunDirection.xz);
          vec3 deep = vec3(0.034, 0.047, 0.028), silt = vec3(0.118, 0.116, 0.058);
          vec3 body = mix(deep, silt, clamp(0.34 + 0.3 * gusts + clamp(sunward * 3.0, -0.3, 0.4) + 0.25 * shoreline, 0.0, 1.0)) * light * 1.3 * waterLight;
          body = mix(body, vec3(0.135, 0.105, 0.06) * light * 1.3 * waterLight, shallows * shallows * 0.8); // wet shingle showing through
          body = mix(body, vec3(0.17, 0.125, 0.062) * light * 1.3 * waterLight, smoothstep(0.4, 3.0, streamScale) * 0.7); // mud carried down by a spate
          body += zenithSky * mix(0.018, 0.075, wind);
          float aeration = clamp(whiteWater * 1.5 + wakeFoam * 0.9, 0.0, 1.0);
          body = mix(body, vec3(0.2, 0.255, 0.2) * waterLight, aeration * 0.62);
          #ifdef TIDAL
            vec2 offset = p - boat.xy;
            vec2 local = vec2(offset.x * boat.w - offset.y * boat.z, dot(offset, boat.zw));
            float shade = 1.0 - 0.6 * exp(-pow(length(local / vec2(1.15, 2.5)), 4.0));
            body *= shade;
          #endif
          body *= inSun;
          vec3 color = mix(body, mirrored, fresnel);
          float sparkle = sunSparkle(slope, toEye, drifted, dpdx, dpdy) * sunlit.x;
          if (sparkle > 0.0 && sunShadowReady > 0.5) {
            // Past the shadow map, a glint can only be where the mirrored picture is as bright as the sky round the sun.
            float unblocked = smoothstep(0.45, 0.85, dot(mirrored, vec3(0.333)) / sunOpenSkyLuma);
            sparkle *= mix(unblocked, 1.0, sunlit.y);
          }
          color += sunGlint * sparkle;

          float blur = clamp(max(length(dpdx), length(dpdy)) * 1.4, 0.0, 1.0);
          if (whiteWater * 1.2 + wakeFoam + shoreline * 0.12 + rush * 0.24 > 0.015) {
            vec4 close = driftingFroth(p, flow, 0.27, 0.5, dpdx, dpdy);
            vec4 wide = driftingFroth(p.yx, flow.yx, 0.071, 0.37, dpdx.yx, dpdy.yx);
            float tongues = mix(0.45 + 0.75 * wide.a, 1.0, smoothstep(0.4, 0.75, whiteWater));
            float scum = rush * 0.24 * smoothstep(0.45, 0.8, wide.a);
            float amount = clamp(whiteWater * tongues + wakeFoam + shoreline * 0.12 + scum, 0.0, 1.0);
            float pattern = close.r * 0.62 + wide.r * 0.3 + close.g * 0.22 + (wide.a - 0.5) * 0.34;
            float softness = mix(0.13, 0.42, blur);
            float threshold = mix(0.92, 0.1, pow(amount, 0.8));
            float coverage = smoothstep(threshold - softness, threshold + softness, pattern) * smoothstep(0.015, 0.14, amount);
            float relief = close.b * 0.55 + wide.b * 0.45;
            float brightness = 0.36 + 0.42 * smoothstep(0.32, 0.72, relief) + 0.24 * smoothstep(0.3, 0.75, close.g) + clamp(sunward * 0.7, -0.14, 0.14) + 0.1 * whiteWater;
            vec3 foamColor = mix(vec3(0.84, 0.95, 0.93), vec3(1.0, 1.0, 0.98), clamp(brightness, 0.0, 1.0)) * brightness * (0.55 + 0.5 * light) * waterLight * inSun;
            color = mix(color, foamColor, coverage * mix(0.8, 0.96, amount));
          }

          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  }

  /**
   * Build the grid of tidal water for a reach, leaving out squares that lie well inland. Every grid is counted from the same
   * corner of the map, so those of neighbouring reaches share the places of their vertices.
   */
  function createTidalSurface({ minX, maxX, minZ, maxZ }, material) {
    const cell = 2.5;
    const [across, down] = [(maxX - minX) / cell, (maxZ - minZ) / cell];
    const numbers = new Int32Array((across + 1) * (down + 1)).fill(-1);
    const positions = [];
    const corners = [];
    /** Find the number of a vertex, adding it if it is new. */
    function vertexAt(column, row) {
      const place = row * (across + 1) + column;
      if (numbers[place] < 0) {
        numbers[place] = positions.length / 3;
        positions.push(minX + column * cell, 0, minZ + row * cell);
      }
      return numbers[place];
    }
    for (let row = 0; row < down; row++)
      for (let column = 0; column < across; column++) {
        const [x, z] = [minX + column * cell, minZ + row * cell];
        if (world.clearance(x, z) <= -9 && !world.isNearTidalLock(x, z, cell * 1.5)) continue;
        const northWest = vertexAt(column, row);
        const southWest = vertexAt(column, row + 1);
        const southEast = vertexAt(column + 1, row + 1);
        const northEast = vertexAt(column + 1, row);
        corners.push(northWest, southWest, northEast, southWest, southEast, northEast);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(corners);
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += WAVE_ALLOWANCE;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 1;
    return mesh;
  }

  /** Build a calm, flat sheet of water from a map polygon. */
  function createFlatSurface(polygon, level, material) {
    const shape = new THREE.Shape(polygon.map(([x, z]) => new THREE.Vector2(x, -z)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), material);
    mesh.position.y = level;
    mesh.renderOrder = 1;
    return mesh;
  }

  /** Shade water that slides over the sill, whitens as it falls and boils into foam at the foot. */
  function createCascadeMaterial() {
    return new THREE.ShaderMaterial({
      uniforms,
      fog: true,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 course; // stage (0 lip, 1 foot, 2 end of the foam pile), strength, veil
        uniform float time, weirVigour;
        varying vec2 vUv;
        varying vec3 vCourse;
        varying float vHeave;
        #include <fog_pars_vertex>
        ${NOISE_GLSL}
        void main() {
          vUv = uv;
          vCourse = course;
          vCourse.y = min(course.y * weirVigour, 1.4);
          vec3 p = position;
          float pile = smoothstep(0.75, 1.15, course.x) * (1.0 - smoothstep(1.3, 2.0, course.x));
          float surge = noise(vec2(uv.x * 0.9, uv.y * 1.3 - time * 2.4)) * 0.6 + noise(vec2(uv.x * 2.7 + 9.0, uv.y * 2.1 - time * 4.1)) * 0.4;
          vHeave = surge;
          p.y += pile * (surge * 0.8 - 0.06) * vCourse.y + (surge - 0.5) * 0.1 * smoothstep(0.1, 0.5, course.x) * (1.0 - pile);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform vec3 waterLight;
        uniform sampler2D froth;
        varying vec2 vUv;
        varying vec3 vCourse;
        varying float vHeave;
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          float stage = vCourse.x, strength = vCourse.y, veil = vCourse.z;
          vec2 falling = vec2(vUv.x + veil * 1.7, vUv.y - time * (2.6 + veil * 0.5));
          vec4 ropes = texture2D(froth, falling * vec2(0.17, 0.035));
          vec4 threads = texture2D(froth, falling * vec2(0.42, 0.095) + 0.3);
          vec4 clots = texture2D(froth, falling * vec2(0.24, 0.17) + 0.6);
          float streaks = ropes.b * 0.55 + threads.b * 0.45;
          float broken = smoothstep(0.45, 1.05, stage);
          float texturing = mix(streaks, clots.b * 0.6 + clots.r * 0.4, broken);
          float white = smoothstep(0.1, 0.36, stage + (streaks - 0.5) * 0.45 + (strength - 0.6) * 0.15);
          float boiling = smoothstep(0.8, 1.1, stage);

          vec3 glass = mix(vec3(0.06, 0.085, 0.05), vec3(0.26, 0.33, 0.27), smoothstep(0.0, 0.3, stage) * (0.5 + streaks));
          float brightness = 0.36 + 0.5 * smoothstep(0.3, 0.7, texturing) + 0.12 * clots.g + boiling * (0.16 + 0.5 * (vHeave - 0.4));
          vec3 foam = mix(vec3(0.84, 0.95, 0.95), vec3(1.0), clamp(brightness, 0.0, 1.0)) * brightness * 1.05;

          float thinness = clots.r * 0.55 + threads.b * 0.6 + clots.g * 0.15;
          float body = mix(smoothstep(0.0, 0.05, stage) * mix(0.9, 1.0, white), smoothstep(0.42, 0.66, thinness) * 0.9 * smoothstep(0.2, 0.6, stage), veil);
          float ending = smoothstep(1.15, 2.0, stage) * 1.1;
          float alpha = body * smoothstep(ending - 0.12, ending + 0.12, clots.r * 0.6 + clots.a * 0.45 + 0.08);
          alpha *= mix(smoothstep(0.1, 0.5, thinness + strength - 0.45), 1.0, smoothstep(0.3, 0.6, strength));
          gl_FragColor = vec4(mix(glass, foam, max(white, veil)) * waterLight, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  }

  /** Build the white cascade that pours over the weir: a solid sheet with a ragged veil thrown in front. */
  function createCascade() {
    /** How far each metre of a profile reaches out where the weir runs hardest. */
    const FULL_REACH = 1.22;
    const SHEET = [
      [-0.9, 2.04, 0],
      [-0.35, 2.03, 0.05],
      [0.1, 2.0, 0.12],
      [0.45, 1.9, 0.24],
      [0.75, 1.64, 0.38],
      [1.0, 1.28, 0.54],
      [1.2, 0.86, 0.72],
      [1.36, 0.46, 0.9],
      [1.6, 0.3, 1.05],
      [2.0, 0.32, 1.2],
      [2.5, 0.3, 1.35],
      [3.2, 0.2, 1.55],
      [4.0, 0.12, 1.78],
      [4.9, 0.03, 2],
    ];
    /** Down the steps at the weir's low end, whose edges are widened below by how hard the weir runs. */
    const STEPPED = [
      [-0.9, 2.04, 0],
      [0.05, 2, 0.12],
      ...world.WEIR_STEPS.flatMap(({ edge, top }) => [
        [(edge - 0.98) / FULL_REACH, top, 0.5],
        [edge / FULL_REACH, top - 0.03, 0.06],
      ]),
      [3.75, 0.12, 1.2],
      [4.9, 0.03, 2],
    ];
    const VEIL = [
      [0.5, 1.95, 0.2],
      [0.95, 1.7, 0.38],
      [1.27, 1.3, 0.54],
      [1.5, 0.86, 0.72],
      [1.68, 0.4, 0.9],
      [1.95, 0.12, 1.05],
    ];
    const LEAKAGE = 0.32;
    const positions = [];
    const uvs = [];
    const courses = [];
    const indices = [];

    /** How far to lean the flow sideways at a joint in the weir so gently angled stretches meet without a gap. */
    function mitreLean(joint) {
      if (joint === 0 || joint === world.weir.length - 1) return 0;
      const [before, corner, after] = [joint - 1, joint, joint + 1].map((i) => world.weir[i]);
      const turn = util.wrapAngle(
        Math.atan2(after[1] - corner[1], after[0] - corner[0]) -
          Math.atan2(corner[1] - before[1], corner[0] - before[0]),
      );
      return Math.abs(turn) < 1 ? Math.tan(turn / 2) : 0;
    }

    /** Sweep one profile along a straight stretch of the weir, returning its length. */
    function sweep(profile, veil, stretch, startAlong) {
      const [ax, az] = world.weir[stretch - 1];
      const [bx, bz] = world.weir[stretch];
      const startLean = mitreLean(stretch - 1);
      const endLean = mitreLean(stretch);
      const length = Math.hypot(bx - ax, bz - az);
      const dirX = (bx - ax) / length;
      const dirZ = (bz - az) / length;
      const steps = Math.max(1, Math.round(length / 0.5));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const along = startAlong + t * length;
        const strength = Math.max(LEAKAGE, world.weirStrength(along));
        const lean =
          startLean * Math.max(0, 1 - (t * length) / 2.5) -
          endLean * Math.max(0, 1 - ((1 - t) * length) / 2.5);
        let travelled = 0;
        profile.forEach(([out, y, stage], k) => {
          if (k) travelled += Math.hypot(out - profile[k - 1][0], y - profile[k - 1][1]);
          const reach = out * (0.72 + strength * 0.5);
          positions.push(
            util.lerp(ax, bx, t) + (dirX * lean - dirZ) * reach,
            y,
            util.lerp(az, bz, t) + (dirZ * lean + dirX) * reach,
          );
          uvs.push(along, travelled);
          courses.push(stage, strength, veil);
          if (s < steps && k < profile.length - 1) {
            const a = positions.length / 3 - 1;
            const b = a + profile.length;
            indices.push(a, a + 1, b, b, a + 1, b + 1);
          }
        });
      }
      return length;
    }

    for (const [profile, veil] of [
      [SHEET, 0],
      [VEIL, 1],
    ]) {
      let along = 0;
      for (let i = 1; i < world.weir.length; i++) {
        const isStepped = i >= world.weir.length - 2;
        if (isStepped && veil) continue;
        along += sweep(isStepped ? STEPPED : profile, veil, i, along);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("course", new THREE.Float32BufferAttribute(courses, 3));
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, createCascadeMaterial());
    mesh.renderOrder = 1;
    return mesh;
  }

  const calmMaterial = createWaterMaterial();
  const tidalMaterial = createWaterMaterial({ TIDAL: 1, BANKS: 1 });
  tidalMaterial.userData.shared = true;
  const tidal = new THREE.Group();
  const reachSurfaces = new Map();

  /** Build and attach a reach's tidal water surface mesh once its clearance field is ready. */
  function addReachSurface(id) {
    if (reachSurfaces.has(id)) return;
    const reach = WeirPool.reaches.find(id);
    if (!reach) return;
    const mesh = createTidalSurface(reach.bounds, tidalMaterial);
    mesh.name = `${id}-water`;
    reachSurfaces.set(id, mesh);
    tidal.add(mesh);
  }

  /** Remove and dispose a lower reach's tidal water surface mesh on eviction. */
  function removeReachSurface(id) {
    const mesh = reachSurfaces.get(id);
    if (!mesh) return;
    tidal.remove(mesh);
    mesh.geometry.dispose();
    reachSurfaces.delete(id);
  }

  addReachSurface("weir");
  tidal.add(createFlatSurface(world.beyondWater, LEVELS.tidal, createWaterMaterial({ TIDAL: 1 })));
  const group = new THREE.Group();
  group.add(
    tidal,
    createFlatSurface(world.upperWater, LEVELS.upper, calmMaterial),
    createCascade(),
  );
  for (const { outline, level } of world.lockPools)
    if (level !== LEVELS.tidal) group.add(createFlatSurface(outline, level, calmMaterial));

  /** Match the reflection's size to the window, capped so high-resolution screens do not overdraw rippled reflections. */
  function resize(width, height, quality) {
    reflection.resize(width, height, quality);
  }

  /** Refresh the shader inputs and the reflection for the current camera. */
  function update({ scene, camera, boat, time, hidden, beforeReflection }) {
    uniforms.time.value = time;
    uniforms.streamScale.value = riverFlow.scale();
    uniforms.weirVigour.value = riverFlow.weirVigour();
    uniforms.wakeMap.value = wake.texture();
    uniforms.boat.value.set(boat.x, boat.z, Math.sin(boat.heading), Math.cos(boat.heading));
    reflection.update(scene, camera, [tidal, ...hidden], beforeReflection);
  }

  return {
    group,
    resize,
    update,
    setReflectionQuality: reflection.setQuality,
    invalidateReflection: reflection.invalidate,
    advanceWake: wake.update,
    liftBoat: wake.lift,
    fillReach: field.claimReach,
    claimReach: field.claimReach,
    releaseReach: field.releaseReach,
    tileCountFor: field.tileCountFor,
    freeSlotCount: field.freeSlotCount,
    activeSlotCount: field.activeSlotCount,
    isClaimed: field.isClaimed,
    addReachSurface,
    removeReachSurface,
  };
};
