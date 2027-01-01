/* Sky dome, sunlight and the fog that blends distant scenery into the horizon, for the conditions chosen. */

/**
 * Create the sky and sunlight, and add them to the scene.
 * @param {THREE.WebGLRenderer} renderer Draws the scene; its exposure is set to suit the conditions.
 * @param {THREE.Scene} scene The scene to light, whose fog is also set.
 * @param {object} firstCondition The conditions to begin with, from createConditions.
 * @returns {object} The uniforms and GLSL functions with which other shaders colour the sky, those with which they
 *   look up the shadows of the sun (shadowUniforms and shadowGlsl), apply(condition) to change the conditions,
 *   update(camera, focus, time) to call each frame, and isFairWeather() and isSunny().
 */
WeirPool.createSky = (renderer, scene, firstCondition) => {
  const { effects } = WeirPool;
  const SHADOW_REACH = 48;
  const SUN_DISTANCE = 140;
  let shadowPixels = 2048;
  /**
   * Sizes of the cloud texture in pixels, and seconds between bakes. The dome drifts the clouds along between bakes, so the
   * sharp ones, which cost more to bake, need it seldom.
   */
  const CLOUD_BAKES = {
    plain: { width: 512, height: 256, interval: 0.25 },
    sharp: { width: 2048, height: 512, interval: 8 },
  };
  /** Number of frames that each bake of the drifting sharp clouds is spread over, in strips across the texture. */
  const CLOUD_SLICES = 4;
  const CLOUD_DETAIL_PIXELS = 256;
  /** Height added to a direction when laying clouds out on a plane, which keeps those at the horizon from shrinking away. */
  const CLOUD_CURVE = 0.16;
  const CLOUD_SCALE = 1.55;
  const CLOUD_DRIFT = 0.006;
  const UP = new THREE.Vector3(0, 1, 0);

  const sunDirection = new THREE.Vector3();
  const uniforms = {
    sunDirection: { value: sunDirection },
    skyHorizon: { value: new THREE.Color() },
    skyZenith: { value: new THREE.Color() },
    sunGlow: { value: new THREE.Color() },
    sunGlowFocus: { value: 1 },
    sunDisc: { value: new THREE.Color() },
    sunGlint: { value: new THREE.Color() },
    waterLight: { value: new THREE.Color() },
    sunShare: { value: 0 },
    /** Colour of the clear sky straight up. */
    zenithSky: { value: new THREE.Color() },
    /** Brightness of the clear sky just above the sun. */
    sunOpenSkyLuma: { value: 1 },
  };
  const cloudUniforms = {
    cloudEdges: { value: new THREE.Vector2() },
    cloudColor: { value: new THREE.Color() },
    cloudRelief: { value: 1 },
  };
  /** Light bounced off the ground, as seen by reflective surfaces that face down. */
  const groundLight = { value: new THREE.Color() };
  let current = firstCondition;

  const glsl = /* glsl */ `
    uniform vec3 sunDirection, skyHorizon, skyZenith, sunGlow, sunDisc;
    uniform float sunGlowFocus;
    vec3 skyColor(vec3 dir) {
      float up = max(dir.y, 0.0);
      vec3 color = mix(skyHorizon, skyZenith, pow(up, 0.45));
      float sun = max(dot(dir, sunDirection), 0.0);
      return color + sunGlow * pow(sun, sunGlowFocus) + sunDisc * pow(sun, 900.0);
    }`;

  const CLOUD_NOISE_GLSL = /* glsl */ `
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }`;
  const FULL_SCREEN_VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  /** Make a function that runs a material over every pixel of a render target. */
  function createFullScreenPass(material) {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const passScene = new THREE.Scene().add(quad);
    const passCamera = new THREE.Camera();
    return (target) => {
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(passScene, passCamera);
      renderer.setRenderTarget(previous);
    };
  }

  /** Bake a small tiling texture of rounded billows, coarse (R) and fine (G), with which the dome frays the edges of clouds. */
  function createCloudDetail() {
    const target = new THREE.WebGLRenderTarget(CLOUD_DETAIL_PIXELS, CLOUD_DETAIL_PIXELS, {
      depthBuffer: false,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: 4,
    });
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader: FULL_SCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        vec2 scatter(vec2 cell) { return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453); }
        float billow(vec2 uv, float cells) {
          vec2 p = uv * cells, i = floor(p), f = fract(p);
          float nearest = 1.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 cell = vec2(x, y);
            vec2 d = cell + scatter(mod(i + cell, cells)) - f;
            nearest = min(nearest, dot(d, d));
          }
          return 1.0 - sqrt(nearest);
        }
        void main() {
          float coarse = billow(vUv, 6.0) * 0.55 + billow(vUv, 13.0) * 0.3 + billow(vUv, 27.0) * 0.15;
          float fine = billow(vUv + 0.31, 15.0) * 0.6 + billow(vUv, 34.0) * 0.4;
          gl_FragColor = vec4(coarse, fine, 0.0, 1.0);
        }`,
    });
    createFullScreenPass(material)(target);
    material.dispose();
    return target.texture;
  }

  /** Create a texture to bake clouds into, with only the two channels that they use wherever those can be drawn to. */
  function createCloudTarget({ width, height }) {
    const canDrawTwoChannels = renderer.extensions.has("EXT_color_buffer_float");
    return new THREE.WebGLRenderTarget(width, height, {
      format: canDrawTwoChannels ? THREE.RGFormat : THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    });
  }

  /**
   * Create the cloud texture and the fullscreen pass that bakes procedural clouds into it. The plain bake holds light (R) and
   * cover (G). The sharp one holds how thick the noise is (G) in place of cover, for the dome to cut a crisp edge from. As the
   * sharp clouds drift they are baked a strip a frame into a second texture, which takes over once it is whole.
   */
  function createCloudBaker() {
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        sunDirection: uniforms.sunDirection,
        sharpClouds: effects.uniforms.sharpClouds,
        ...cloudUniforms,
        time: { value: 0 },
      },
      vertexShader: FULL_SCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        uniform float time, cloudRelief, sharpClouds;
        uniform vec2 cloudEdges;
        uniform vec3 sunDirection;
        varying vec2 vUv;
        ${CLOUD_NOISE_GLSL}
        float clouds(vec2 p) {
          float total = 0.0, size = 0.5;
          for (int i = 0; i < 5; i++) { total += noise(p) * size; p = p * 2.07 + 11.3; size *= 0.5; }
          return total;
        }
        /* Round the lumps of the finer noise into billows, keeping the broad shapes where the plain clouds have them. */
        float billows(vec2 p) {
          vec2 warp = vec2(noise(p * 2.3 + 5.1), noise(p * 2.3 + 19.7)) - 0.5;
          float total = noise(p) * 0.5 + noise(p * 2.07 + 11.3) * 0.25;
          p = (p + warp * 0.12) * 4.3;
          float size = 0.16;
          for (int i = 0; i < 4; i++) { total += (1.0 - abs(noise(p) * 2.0 - 1.0)) * size; p = p * 2.13 + 7.7; size *= 0.5; }
          return total - 0.1;
        }
        void main() {
          float azimuth = vUv.x * 6.2831853;
          float elevation = mix(0.015, 1.5707963, vUv.y);
          vec3 dir = vec3(cos(elevation) * sin(azimuth), sin(elevation), cos(elevation) * cos(azimuth));
          vec2 plane = dir.xz / (dir.y + ${CLOUD_CURVE}) * ${CLOUD_SCALE};
          vec2 p = plane + time * ${CLOUD_DRIFT};
          vec2 sunward = normalize(sunDirection.xz);
          if (sharpClouds > 0.5) {
            float c = billows(p);
            // Clouds are lit on the side towards the sun and towards the top of the sky, and grey along their bases.
            vec2 up = -plane / max(length(plane), 1.0);
            vec2 lightward = (sunward * 0.55 + up * 0.75) * 0.16;
            float near = c - billows(p + lightward * 0.45), far = c - billows(p + lightward * 1.5);
            float thick = smoothstep(cloudEdges.x, cloudEdges.y + 0.12, c);
            float lit = 0.84 + (near * 0.65 + far * 0.5) * cloudRelief - 0.24 * thick * min(cloudRelief / 3.2, 1.0);
            gl_FragColor = vec4(clamp(lit, 0.36, 1.18) / 1.2, c, 0.0, 1.0);
            return;
          }
          float c = clouds(p);
          float density = smoothstep(cloudEdges.x, cloudEdges.y, c);
          float lit = clamp(0.62 + (c - clouds(p + sunward * 0.206)) * cloudRelief, 0.3, 1.15);
          gl_FragColor = vec4(lit / 1.2, density, 0.0, 1.0);
        }`,
    });
    const run = createFullScreenPass(material);
    /** Seconds of drift since the last bake, for the dome to add. */
    const sinceBake = { value: 0 };
    /** Choose the size and interval that suit the clouds drawn at the present quality tier. */
    const chooseSettings = () =>
      effects.isActive("sharpClouds") ? CLOUD_BAKES.sharp : CLOUD_BAKES.plain;
    let settings = chooseSettings();
    let front = createCloudTarget(settings);
    let back = null;
    /** The texture that is whole, for the domes to draw. */
    const cloudMap = { value: front.texture };
    let lastBakeTime = -Infinity;
    /** The next strip to bake into the second texture, or -1 between bakes, and the time that its clouds are for. */
    let sliceIndex = -1;
    let sliceTime = 0;

    /** Render the whole procedural cloud layer at once for the given time. */
    function bake(time) {
      sliceIndex = -1;
      front.scissorTest = false;
      material.uniforms.time.value = time;
      run(front);
      lastBakeTime = time;
      sinceBake.value = 0;
    }

    /** Render the next strip of a bake begun at the given time or earlier, and show the new clouds after the last strip. */
    function bakeSlice(time) {
      if (sliceIndex < 0) {
        back ??= createCloudTarget(settings);
        back.scissorTest = true;
        sliceIndex = 0;
        sliceTime = time;
      }
      const stripHeight = settings.height / CLOUD_SLICES;
      back.scissor.set(0, sliceIndex * stripHeight, settings.width, stripHeight);
      material.uniforms.time.value = sliceTime;
      run(back);
      sliceIndex++;
      if (sliceIndex < CLOUD_SLICES) return;
      [front, back] = [back, front];
      cloudMap.value = front.texture;
      lastBakeTime = sliceTime;
      sliceIndex = -1;
    }

    /**
     * Re-bake clouds if enough time has elapsed since the last bake: all at once if the clouds are plain, or have drifted too
     * far to go on being shown while new ones are baked, as after skipping ahead.
     */
    function update(time) {
      const { interval } = settings;
      const age = Math.abs(time - lastBakeTime);
      const canSlice = settings === CLOUD_BAKES.sharp && age < interval * 2;
      if (!canSlice && age >= interval) bake(time);
      else if (canSlice && (sliceIndex >= 0 || age >= interval)) bakeSlice(time);
      sinceBake.value = time - lastBakeTime;
    }

    /** Mark the cloud texture stale so the next update re-bakes at live time. */
    function invalidate() {
      lastBakeTime = -Infinity;
      sliceIndex = -1;
    }

    /** Size the texture for sharp or plain clouds, to be baked again before it is next seen. */
    function adaptToEffects() {
      const wanted = chooseSettings();
      if (wanted === settings) return;
      settings = wanted;
      front.setSize(settings.width, settings.height);
      back?.dispose();
      back = null;
      invalidate();
    }
    effects.onChange(adaptToEffects);

    return { cloudMap, sinceBake, bake, update, invalidate };
  }

  const cloudBaker = createCloudBaker();
  const cloudDetail = effects.isAllowed("sharpClouds") ? createCloudDetail() : null;

  /**
   * Build the dome, evaluating skyColor analytically and sampling the baked cloud texture.
   * @param {Object<string, number>} [defines] GROUND to colour what lies below the horizon as ground lit from above.
   * @returns {THREE.Mesh} The dome.
   */
  function createDome(defines = {}) {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      defines,
      uniforms: {
        ...uniforms,
        ...cloudUniforms,
        groundLight,
        sharpClouds: effects.uniforms.sharpClouds,
        cloudMap: cloudBaker.cloudMap,
        cloudDetail: { value: cloudDetail },
        sinceBake: cloudBaker.sinceBake,
      },
      vertexShader: `varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 cloudColor, groundLight;
        uniform vec2 cloudEdges;
        uniform float sharpClouds, sinceBake, cloudRelief;
        uniform sampler2D cloudMap, cloudDetail;
        varying vec3 vDirection;
        ${glsl}

        /* Find where the cloud now at a place on the cloud plane was in the sky when it was baked. */
        vec2 bakedAt(vec2 plane) {
          vec2 was = (plane + sinceBake * ${CLOUD_DRIFT}) / ${CLOUD_SCALE};
          float r = dot(was, was);
          float climb = (sqrt(1.0 + r * ${(1 - CLOUD_CURVE ** 2).toFixed(4)}) - ${CLOUD_CURVE} * r) / (1.0 + r);
          return vec2(fract(atan(was.x, was.y) / 6.2831853), clamp((asin(clamp(climb, -1.0, 1.0)) - 0.015) / 1.5557963, 0.0, 1.0));
        }

        /* Find the light (x) and cover (y) of the cloud in a direction. */
        vec2 cloudIn(vec3 dir) {
          vec2 plane = dir.xz / (dir.y + ${CLOUD_CURVE}) * ${CLOUD_SCALE};
          vec2 baked = texture2D(cloudMap, bakedAt(plane)).rg;
          float light = baked.r * 1.2, cover = baked.g;
          if (sharpClouds > 0.5) {
            vec2 fray = texture2D(cloudDetail, plane * 0.42).rg * 0.6 + texture2D(cloudDetail, plane.yx * 1.13 + 0.4).gr * 0.4 - 0.52;
            fray *= min(cloudRelief / 3.2, 1.0);
            float thickness = baked.g + fray.x * 0.12 + fray.y * 0.07;
            float width = (cloudEdges.y - cloudEdges.x) * 0.5;
            cover = smoothstep(cloudEdges.x, cloudEdges.x + width, thickness);
            light += (fray.x + fray.y) * 0.22 * (1.0 - 0.5 * cover);
          }
          return vec2(light, cover * smoothstep(0.015, 0.2, dir.y) * 0.9);
        }

        void main() {
          vec3 dir = normalize(vDirection);
          vec3 color = skyColor(dir);
          if (dir.y > 0.015) {
            vec2 cloud = cloudIn(dir);
            color = mix(color, cloudColor * cloud.x, cloud.y);
          }
          #ifdef GROUND
            color = mix(color, groundLight, smoothstep(0.0, 0.12, -dir.y));
          #endif
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1400, 40, 24), material);
    dome.renderOrder = -1;
    dome.frustumCulled = false;
    return dome;
  }

  const dome = createDome();
  scene.add(dome);
  scene.fog = new THREE.Fog(0xffffff);
  const haze = { away: new THREE.Color(), sunward: new THREE.Color() };

  const environmentScene = new THREE.Scene();
  environmentScene.add(createDome({ GROUND: 1 }));
  let environment = null;

  /**
   * Use the sky itself to light reflective surfaces, replacing what an earlier sky gave. The clouds baked for it are those of
   * the start, so the first time they are kept for the opening frame.
   */
  function refreshEnvironment() {
    const generator = new THREE.PMREMGenerator(renderer);
    cloudBaker.bake(0);
    const previous = environment;
    environment = generator.fromScene(environmentScene, 0.02, 1, 2000);
    scene.environment = environment.texture;
    previous?.dispose();
    generator.dispose();
    if (previous) cloudBaker.invalidate();
  }

  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowPixels, shadowPixels);
  Object.assign(sun.shadow.camera, {
    left: -SHADOW_REACH,
    right: SHADOW_REACH,
    top: SHADOW_REACH,
    bottom: -SHADOW_REACH,
    near: 10,
    far: 260,
  });
  sun.shadow.bias = -0.0004;
  const skylight = new THREE.HemisphereLight();
  scene.add(sun, sun.target, skylight);

  /**
   * Work out how much of the light on level water comes straight from the sun, and so is lost in a shadow.
   * @returns {number} The share, from 0 to 1.
   */
  function findSunShare({ sun: { intensity }, skylight: { intensity: skylightIntensity } }) {
    const SKY_AND_CLOUDS = 0.9;
    const direct = intensity * sunDirection.y;
    return direct / (direct + skylightIntensity + SKY_AND_CLOUDS);
  }

  const sunlight = new THREE.Color();

  /**
   * Find the colour of the clear sky as skyColor does in the shaders.
   * @param {THREE.Vector3} direction Unit vector towards the part of the sky.
   * @param {THREE.Color} target Where to put the colour.
   * @returns {THREE.Color} The target.
   */
  function evaluateSkyColor(direction, target) {
    const { skyHorizon, skyZenith, sunGlow, sunGlowFocus, sunDisc } = uniforms;
    const up = Math.max(direction.y, 0);
    const sunCloseness = Math.max(direction.dot(sunDirection), 0);
    return target
      .lerpColors(skyHorizon.value, skyZenith.value, up ** 0.45)
      .add(sunlight.copy(sunGlow.value).multiplyScalar(sunCloseness ** sunGlowFocus.value))
      .add(sunlight.copy(sunDisc.value).multiplyScalar(sunCloseness ** 900));
  }

  const aboveSun = new THREE.Vector3();
  const aboveSunColor = new THREE.Color();

  /** Work out the colours of the sky that are the same all over the water, so that its shader need not for every pixel. */
  function refreshWaterSky() {
    evaluateSkyColor(UP, uniforms.zenithSky.value);
    aboveSun.copy(sunDirection).addScaledVector(UP, 0.2).normalize();
    const { r, g, b } = evaluateSkyColor(aboveSun, aboveSunColor);
    uniforms.sunOpenSkyLuma.value = (r + g + b) * 0.333;
  }

  /**
   * Change the light, sky, haze and look of the water at once.
   * @param {object} condition One of the conditions described in conditions.js.
   */
  function apply(condition) {
    current = condition;
    const { sky, clouds, water } = condition;
    renderer.toneMappingExposure = condition.exposure;
    sunDirection.set(...condition.sun.direction).normalize();
    sun.color.set(condition.sun.color);
    sun.intensity = condition.sun.intensity;
    sun.shadow.normalBias = condition.sun.shadowGap;
    skylight.color.set(condition.skylight.above);
    skylight.groundColor.set(condition.skylight.below);
    skylight.intensity = condition.skylight.intensity;
    uniforms.skyHorizon.value.setRGB(...sky.horizon);
    uniforms.skyZenith.value.setRGB(...sky.zenith);
    uniforms.sunGlow.value.setRGB(...sky.glow);
    uniforms.sunGlowFocus.value = sky.glowFocus;
    uniforms.sunDisc.value.setRGB(...sky.disc);
    uniforms.sunGlint.value.setRGB(...water.glint);
    uniforms.waterLight.value.setRGB(...water.light);
    uniforms.sunShare.value = findSunShare(condition);
    refreshWaterSky();
    groundLight.value.setRGB(...sky.ground);
    cloudUniforms.cloudEdges.value.set(...clouds.edges);
    cloudUniforms.cloudColor.value.setRGB(...clouds.color);
    cloudUniforms.cloudRelief.value = clouds.relief;
    haze.away.set(condition.haze.color);
    haze.sunward.set(condition.haze.sunward);
    scene.fog.near = condition.haze.near;
    scene.fog.far = condition.haze.far;
    refreshEnvironment();
  }

  const across = new THREE.Vector3();
  const along = new THREE.Vector3();

  /**
   * Resize the directional shadow map when quality tiers change, reallocating its render target.
   * @param {number} pixels Width and height of the square shadow map in pixels.
   */
  function setShadowResolution(pixels) {
    if (pixels === shadowPixels) return;
    shadowPixels = pixels;
    sun.shadow.mapSize.set(pixels, pixels);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }

  /** What shaders of our own need for shadowGlsl. The map is replaced now and then, so each of these is read afresh. */
  const shadowUniforms = {
    sunShadowMap: {
      get value() {
        return sun.shadow.map?.texture ?? null;
      },
    },
    sunShadowMatrix: { value: sun.shadow.matrix },
    sunShadowReady: {
      get value() {
        return sun.shadow.map && effects.isActive("waterShadows") ? 1 : 0;
      },
    },
  };

  /**
   * GLSL to find how much the sun reaches a place: x is the share of it that does, from 0 to 1, and y how far the shadow
   * map can be relied on, from 1 to 0 at its edges. Needs the packing chunk of three.js.
   */
  const shadowGlsl = /* glsl */ `
    uniform sampler2D sunShadowMap;
    uniform mat4 sunShadowMatrix;
    uniform float sunShadowReady;
    vec2 sunReaching(vec3 place, float blurMetres) {
      vec3 spot = (sunShadowMatrix * vec4(place, 1.0)).xyz;
      vec2 fromEdge = min(spot.xy, 1.0 - spot.xy);
      float known = smoothstep(0.01, 0.16, min(fromEdge.x, fromEdge.y)) * step(spot.z, 1.0);
      if (sunShadowReady < 0.5 || known <= 0.0) return vec2(1.0, 0.0);
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
      float blur = blurMetres * ${(0.5 / SHADOW_REACH).toFixed(6)}, reaching = 0.0;
      for (int i = 0; i < 6; i++) {
        float angle = turn + float(i) * 2.3999632;
        vec2 offset = vec2(cos(angle), sin(angle)) * sqrt((float(i) + 0.5) / 6.0) * blur;
        reaching += step(spot.z - 0.0006, unpackRGBAToDepth(textureLod(sunShadowMap, spot.xy + offset, 0.0)));
      }
      return vec2(mix(1.0, reaching / 6.0, known), known);
    }`;

  /** Centre the shadow map on a point, moving in whole shadow pixels so that shadow edges do not shimmer. */
  function aimShadows(focus) {
    const grid = (SHADOW_REACH * 2) / shadowPixels;
    const { position } = sun.target;
    position.set(focus.x, 0, focus.z);
    across.crossVectors(UP, sunDirection).normalize();
    along.crossVectors(sunDirection, across);
    for (const axis of [across, along]) {
      const distance = position.dot(axis);
      position.addScaledVector(axis, Math.round(distance / grid) * grid - distance);
    }
    sun.position.copy(position).addScaledVector(sunDirection, SUN_DISTANCE);
  }

  const gaze = new THREE.Vector3();
  const sunward = new THREE.Vector3();

  /** Tint the haze to match the sky behind it, which is brighter towards the sun. */
  function tintHaze(camera) {
    camera.getWorldDirection(gaze).setY(0).normalize();
    const facing = gaze.dot(sunward.copy(sunDirection).setY(0).normalize());
    scene.fog.color.lerpColors(haze.away, haze.sunward, Math.max(facing, 0) ** 2);
  }

  /** Keep the dome round the viewer, refresh baked clouds periodically, and keep the shadow map round the point of interest. */
  function update(camera, focus, time) {
    dome.position.copy(camera.position);
    cloudBaker.update(time);
    tintHaze(camera);
    aimShadows(focus);
  }

  apply(firstCondition);

  return {
    uniforms,
    glsl,
    shadowUniforms,
    shadowGlsl,
    apply,
    update,
    setShadowResolution,
    /** Whether it is daylight and good weather, when rowers and pleasure craft go out. */
    isFairWeather: () => current.isFairWeather,
    /** Whether the sun is out, when paddleboarders go out too. */
    isSunny: () => current.isSunny,
  };
};
