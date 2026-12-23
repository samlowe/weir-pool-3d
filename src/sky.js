/* Sky dome, sunlight and the fog that blends distant scenery into the horizon. */
WeirPool.createSky = (renderer, scene) => {
  const sunDirection = new THREE.Vector3(-0.62, 0.56, 0.52).normalize();
  const HAZE = 0xbfd0da;

  const glsl = /* glsl */ `
    vec3 skyColor(vec3 dir) {
      float up = max(dir.y, 0.0);
      vec3 color = mix(vec3(0.56, 0.67, 0.74), vec3(0.12, 0.27, 0.56), pow(up, 0.52));
      float sun = max(dot(dir, normalize(vec3(${sunDirection
        .toArray()
        .map((n) => n.toFixed(4))
        .join(", ")}))), 0.0);
      return color + vec3(1.0, 0.8, 0.5) * (pow(sun, 9.0) * 0.17 + pow(sun, 900.0) * 9.0);
    }`;

  /** Build the dome, with drifting procedural clouds. */
  function createDome() {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { time: { value: 0 } },
      vertexShader: `varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        varying vec3 vDirection;
        ${glsl}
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
          vec3 dir = normalize(vDirection);
          vec3 color = skyColor(dir);
          if (dir.y > 0.015) {
            vec2 p = dir.xz / (dir.y + 0.16) * 1.55 + time * 0.006;
            float density = smoothstep(0.47, 0.74, clouds(p));
            float lit = clamp(0.62 + (clouds(p) - clouds(p + vec2(-0.16, 0.13))) * 3.2, 0.3, 1.15);
            color = mix(color, vec3(1.02, 1.0, 0.97) * lit, density * smoothstep(0.015, 0.2, dir.y) * 0.9);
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
  scene.fog = new THREE.Fog(HAZE, 170, 1050);

  /** Use the sky itself to light reflective surfaces. */
  function createEnvironment() {
    const generator = new THREE.PMREMGenerator(renderer);
    const environmentScene = new THREE.Scene();
    environmentScene.add(dome.clone());
    const { texture } = generator.fromScene(environmentScene, 0.02, 1, 2000);
    generator.dispose();
    return texture;
  }

  scene.environment = createEnvironment();

  const sun = new THREE.DirectionalLight(0xfff0d6, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -48,
    right: 48,
    top: 48,
    bottom: -48,
    near: 10,
    far: 260,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe2f2, 0x5b6142, 0.55));

  /** Keep the dome round the viewer and the shadow map round the point of interest. */
  function update(camera, focus, time) {
    dome.position.copy(camera.position);
    dome.material.uniforms.time.value = time;
    const grid = 96 / 2048;
    sun.target.position.set(
      Math.round(focus.x / grid) * grid,
      0,
      Math.round(focus.z / grid) * grid,
    );
    sun.position.copy(sun.target.position).addScaledVector(sunDirection, 140);
  }

  return { sunDirection, glsl, update };
};
