/* Sky dome, sunlight and the fog that blends distant scenery into the horizon, for the conditions chosen. */

/**
 * Create the sky and sunlight, and add them to the scene.
 * @param {THREE.WebGLRenderer} renderer Draws the scene; its exposure is set to suit the conditions.
 * @param {THREE.Scene} scene The scene to light, whose fog is also set.
 * @param {object} firstCondition The conditions to begin with, from createConditions.
 * @returns {object} The uniforms and GLSL functions with which other shaders colour the sky, apply(condition) to
 *   change the conditions, update(camera, focus, time) to call each frame, and isFairWeather() and isSunny().
 */
WeirPool.createSky = (renderer, scene, firstCondition) => {
  const SHADOW_REACH = 48;
  const SUN_DISTANCE = 140;
  let shadowPixels = 2048;
  const CLOUD_TEXTURE = { width: 512, height: 256 };
  const CLOUD_BAKE_INTERVAL = 0.25;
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
  };
  const cloudUniforms = {
    cloudEdges: { value: new THREE.Vector2() },
    cloudColor: { value: new THREE.Color() },
    cloudRelief: { value: 1 },
  };
  let current = firstCondition;

  const glsl = /* glsl */ `
    uniform vec3 sunDirection, skyHorizon, skyZenith, sunGlow, sunDisc;
    uniform float sunGlowFocus;
    vec3 skyColor(vec3 dir) {
      float up = max(dir.y, 0.0);
      vec3 color = mix(skyHorizon, skyZenith, pow(up, 0.52));
      float sun = max(dot(dir, sunDirection), 0.0);
      return color + sunGlow * pow(sun, sunGlowFocus) + sunDisc * pow(sun, 900.0);
    }`;

  /** Create the low-res cloud texture and fullscreen pass that bakes procedural clouds into it. */
  function createCloudBaker() {
    const target = new THREE.WebGLRenderTarget(CLOUD_TEXTURE.width, CLOUD_TEXTURE.height, {
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
    target.texture.wrapS = THREE.RepeatWrapping;
    target.texture.wrapT = THREE.ClampToEdgeWrapping;
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { sunDirection: uniforms.sunDirection, ...cloudUniforms, time: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float time, cloudRelief;
        uniform vec2 cloudEdges;
        uniform vec3 sunDirection;
        varying vec2 vUv;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float clouds(vec2 p) {
          float total = 0.0, size = 0.5;
          for (int i = 0; i < 5; i++) { total += noise(p) * size; p = p * 2.07 + 11.3; size *= 0.5; }
          return total;
        }
        void main() {
          float azimuth = vUv.x * 6.2831853;
          float elevation = mix(0.015, 1.5707963, vUv.y);
          vec3 dir = vec3(cos(elevation) * sin(azimuth), sin(elevation), cos(elevation) * cos(azimuth));
          vec2 p = dir.xz / (dir.y + 0.16) * 1.55 + time * 0.006;
          float c = clouds(p);
          float density = smoothstep(cloudEdges.x, cloudEdges.y, c);
          vec2 sunward = normalize(sunDirection.xz) * 0.206;
          float lit = clamp(0.62 + (c - clouds(p + sunward)) * cloudRelief, 0.3, 1.15);
          float alpha = density * smoothstep(0.015, 0.2, dir.y) * 0.9;
          gl_FragColor = vec4(lit / 1.2, alpha, 0.0, 1.0);
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const bakeScene = new THREE.Scene().add(quad);
    const bakeCamera = new THREE.Camera();
    let lastBakeTime = -Infinity;

    /** Render the procedural cloud layer into the texture for the given time. */
    function bake(time) {
      material.uniforms.time.value = time;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(bakeScene, bakeCamera);
      renderer.setRenderTarget(previous);
      lastBakeTime = time;
    }

    /** Re-bake clouds if enough time has elapsed since the last bake. */
    function update(time) {
      if (Math.abs(time - lastBakeTime) >= CLOUD_BAKE_INTERVAL) bake(time);
    }

    /** Mark the cloud texture stale so the next update re-bakes at live time. */
    const invalidate = () => (lastBakeTime = -Infinity);

    return { texture: target.texture, bake, update, invalidate };
  }

  const cloudBaker = createCloudBaker();

  /** Build the dome, evaluating skyColor analytically and sampling the baked cloud texture. */
  function createDome() {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        ...uniforms,
        cloudColor: cloudUniforms.cloudColor,
        cloudMap: { value: cloudBaker.texture },
      },
      vertexShader: `varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 cloudColor;
        uniform sampler2D cloudMap;
        varying vec3 vDirection;
        ${glsl}
        void main() {
          vec3 dir = normalize(vDirection);
          vec3 color = skyColor(dir);
          if (dir.y > 0.015) {
            float u = fract(atan(dir.x, dir.z) / 6.2831853);
            float v = clamp((asin(clamp(dir.y, -1.0, 1.0)) - 0.015) / 1.5557963, 0.0, 1.0);
            vec2 cloud = texture2D(cloudMap, vec2(u, v)).rg;
            color = mix(color, cloudColor * (cloud.r * 1.2), cloud.g);
          }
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
  environmentScene.add(dome.clone());
  let environment = null;

  /** Use the sky itself to light reflective surfaces, replacing what an earlier sky gave. */
  function refreshEnvironment() {
    const generator = new THREE.PMREMGenerator(renderer);
    cloudBaker.bake(0);
    const previous = environment;
    environment = generator.fromScene(environmentScene, 0.02, 1, 2000);
    scene.environment = environment.texture;
    previous?.dispose();
    generator.dispose();
    cloudBaker.invalidate();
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
    apply,
    update,
    setShadowResolution,
    /** Whether it is daylight and good weather, when rowers and pleasure craft go out. */
    isFairWeather: () => current.isFairWeather,
    /** Whether the sun is out, when paddleboarders go out too. */
    isSunny: () => current.isSunny,
  };
};
