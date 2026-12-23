/* River surfaces: wake simulation, planar reflections, and the water shaders. */
WeirPool.createWater = (renderer, sky) => {
  const { world, util } = WeirPool;
  const { seededRandom } = util;
  const { LEVELS, WAVES } = world;
  const SIM = { minX: -480, minZ: -340, width: 624, depth: 472, columns: 1560, rows: 1180 };
  const SIM_STEP = 1 / 60;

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
    texture.anisotropy = 8;
    return texture;
  }

  /** Bake a tiling texture holding ripple slopes (RG), in half floats so glints show no banding. */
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
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        for (const wave of waves) {
          const steepness =
            Math.cos(((x * wave.kx + y * wave.ky) / size) * Math.PI * 2 + wave.phase) * wave.size;
          values[i] += steepness * wave.kx;
          values[i + 1] += steepness * wave.ky;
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
    return texture;
  }

  /** Resample the clearance field onto the simulation area so ripples stop at banks and boats. */
  function createClearanceTexture() {
    const columns = SIM.width;
    const rows = SIM.depth;
    const values = new Float32Array(columns * rows * 4);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++)
        values[(r * columns + c) * 4] = world.clearance(SIM.minX + c + 0.5, SIM.minZ + r + 0.5);
    }
    return gridTexture(values, columns, rows);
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
  const clearanceTexture = createClearanceTexture();
  const turbulenceTexture = createTurbulenceTexture();
  const simArea = new THREE.Vector4(SIM.minX, SIM.minZ, SIM.width, SIM.depth);

  /** Build the ping-pong simulation storing height (R), velocity (G) and foam (B). */
  function createWakeSimulation() {
    const createTarget = () =>
      new THREE.WebGLRenderTarget(SIM.columns, SIM.rows, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
    let current = createTarget();
    let next = createTarget();
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        state: { value: null },
        clearanceMap: { value: clearanceTexture },
        texel: { value: new THREE.Vector2(1 / SIM.columns, 1 / SIM.rows) },
        area: { value: simArea },
        boat: { value: new THREE.Vector4() },
        drive: { value: new THREE.Vector4() },
      },
      vertexShader: FULL_SCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D state, clearanceMap;
        uniform vec2 texel;
        uniform vec4 area, boat, drive; // boat: x, z, forward x, forward z. drive: speed ratio, throttle, contact, slide.
        varying vec2 vUv;
        ${NOISE_GLSL}
        float blob(vec2 p, vec2 centre, vec2 size) { vec2 d = (p - centre) / size; return exp(-dot(d, d)); }
        void main() {
          vec4 here = texture2D(state, vUv);
          vec4 l = texture2D(state, vUv - vec2(texel.x, 0)), r = texture2D(state, vUv + vec2(texel.x, 0));
          vec4 d = texture2D(state, vUv - vec2(0, texel.y)), u = texture2D(state, vUv + vec2(0, texel.y));
          float height = here.r, velocity = here.g, foam = here.b;
          velocity += (l.r + r.r + d.r + u.r - 4.0 * height) * 0.21;
          velocity *= 0.988;
          vec2 p = area.xy + vUv * area.zw;
          vec2 offset = p - boat.xy;
          vec2 local = vec2(offset.x * boat.w - offset.y * boat.z, dot(offset, boat.zw)); // x to port, y forward
          float planing = drive.x * drive.z;
          float ragged = 0.45 + 1.1 * noise(p * 1.7);
          velocity -= planing * 0.32 * blob(local, vec2(0.0, -0.8), vec2(0.8, 1.7));
          velocity += planing * 0.2 * ragged * (blob(local, vec2(1.25, -0.2), vec2(0.5, 1.2)) + blob(local, vec2(-1.25, -0.2), vec2(0.5, 1.2)));
          velocity += planing * 0.1 * (ragged - 1.0) * blob(local, vec2(0.0, -3.2), vec2(0.9, 0.9));
          height = clamp(height + velocity * ${(SIM_STEP * 6).toFixed(4)}, -0.4, 0.4) * 0.998;
          float speckle = 0.35 + 0.95 * noise(p * 2.3 + drive.x * 7.0);
          float wash = blob(local, vec2(0.0, -3.0), vec2(0.72, 1.2)) * max(drive.y * 0.7, planing);
          float bowWave = planing * planing * (blob(local, vec2(1.35, -1.0), vec2(0.3, 1.2)) + blob(local, vec2(-1.35, -1.0), vec2(0.3, 1.2)));
          float scuff = drive.w * blob(local, vec2(0.0, -1.0), vec2(1.5, 2.0));
          float breaking = smoothstep(0.17, 0.42, length(vec2(r.r - l.r, u.r - d.r)) * 1.25) * noise(p * 3.1 + 7.0);
          foam = mix(foam, 0.25 * (l.b + r.b + d.b + u.b), 0.03) * 0.9945;
          foam = max(foam, clamp((wash * 1.5 + bowWave * 0.95 + scuff * 0.7) * speckle + wash * 0.3, 0.0, 1.0));
          foam = max(foam, breaking * 0.45);
          float open = smoothstep(-0.6, 0.6, texture2D(clearanceMap, vUv).r);
          gl_FragColor = vec4(height * open, velocity * open, foam * open, 1.0);
        }`,
    });
    let pending = 0;
    const last = new THREE.Vector2(NaN, NaN);

    /** Advance the ripples, sweeping the boat smoothly between frames. */
    function update(boat, dt) {
      if (Number.isNaN(last.x)) last.set(boat.x, boat.z);
      pending = Math.min(pending + dt, SIM_STEP * 4);
      const steps = Math.floor(pending / SIM_STEP);
      pending -= steps * SIM_STEP;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        material.uniforms.boat.value.set(
          util.lerp(last.x, boat.x, t),
          util.lerp(last.y, boat.z, t),
          Math.sin(boat.heading),
          Math.cos(boat.heading),
        );
        material.uniforms.drive.value.set(
          Math.min(1, Math.abs(boat.speed) / 12.8),
          Math.abs(boat.throttle),
          boat.contact,
          boat.slide,
        );
        material.uniforms.state.value = current.texture;
        renderFullScreen(material, next);
        [current, next] = [next, current];
      }
      if (steps) last.set(boat.x, boat.z);
    }

    return { update, texture: () => current.texture };
  }

  const wake = createWakeSimulation();

  /** Build the mirrored camera that renders reflections in the tidal river. */
  function createReflection() {
    const target = new THREE.WebGLRenderTarget(1024, 1024, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    const camera = new THREE.PerspectiveCamera();
    const matrix = new THREE.Matrix4();
    const plane = new THREE.Plane();
    const clip = new THREE.Vector4();
    const corner = new THREE.Vector4();
    const flip = new THREE.Matrix4().makeScale(1, -1, 1);

    /** Replace the near plane so nothing under the water is drawn in the reflection. */
    function clipBelowSurface() {
      plane.set(new THREE.Vector3(0, 1, 0), 0.03).applyMatrix4(camera.matrixWorldInverse);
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

    /** Render the scene as seen from below the surface, hiding the given objects. */
    function update(scene, viewer, hidden) {
      viewer.updateMatrixWorld();
      const position = new THREE.Vector3().setFromMatrixPosition(viewer.matrixWorld);
      const forward = viewer.getWorldDirection(new THREE.Vector3());
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
        viewer.getWorldQuaternion(new THREE.Quaternion()),
      );
      const mirrored = (v) => v.clone().applyMatrix4(flip);
      camera.position.copy(mirrored(position));
      camera.up.copy(mirrored(up));
      camera.lookAt(mirrored(position.clone().add(forward)));
      camera.near = viewer.near;
      camera.far = viewer.far;
      camera.updateMatrixWorld();
      camera.projectionMatrix.copy(viewer.projectionMatrix);
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      matrix.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
      clipBelowSurface();
      const visibility = hidden.map((object) => object.visible);
      hidden.forEach((object) => (object.visible = false));
      const shadowsUpdate = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadowsUpdate;
      hidden.forEach((object, i) => (object.visible = visibility[i]));
    }

    return { update, target, matrix };
  }

  const reflection = createReflection();

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      time: { value: 0 },
      sunDirection: { value: sky.sunDirection.clone() },
      sunColor: { value: new THREE.Color(1, 0.9, 0.72) },
    },
  ]);
  Object.assign(uniforms, {
    ripples: { value: rippleTexture },
    froth: { value: foamTexture },
    turbulenceMap: { value: turbulenceTexture },
    clearanceMap: { value: clearanceTexture },
    wakeMap: { value: null },
    reflectionMap: { value: reflection.target.texture },
    reflectionMatrix: { value: reflection.matrix },
    area: { value: simArea },
    wakeTexel: { value: new THREE.Vector2(1 / SIM.columns, 1 / SIM.rows) },
    boat: { value: new THREE.Vector4() },
  });

  /** Create the detailed tidal river material, or the simpler calm one used above the weir. */
  function createWaterMaterial(isTidal) {
    const waves = WAVES.map(
      (w) =>
        `h += sin(p.x * ${w.x.toFixed(3)} + p.y * ${w.z.toFixed(3)} + time * ${w.speed.toFixed(3)}) * ${w.height.toFixed(4)};`,
    ).join("\n");
    return new THREE.ShaderMaterial({
      uniforms,
      fog: true,
      defines: isTidal ? { TIDAL: 1 } : {},
      vertexShader: /* glsl */ `
        uniform float time;
        uniform sampler2D turbulenceMap;
        uniform vec4 area;
        varying vec3 vWorld;
        #include <fog_pars_vertex>
        float waveHeight(vec2 p) { float h = 0.0; ${waves} return h; }
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          #ifdef TIDAL
            vec2 mapUv = clamp((world.xz - area.xy) / area.zw, 0.0, 1.0);
            world.y += waveHeight(world.xz) * texture2D(turbulenceMap, mapUv).g;
          #endif
          vWorld = world.xyz;
          vec4 mvPosition = viewMatrix * world;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform vec3 sunDirection, sunColor;
        uniform sampler2D ripples, froth, turbulenceMap, clearanceMap, wakeMap, reflectionMap;
        uniform vec4 area, boat;
        uniform vec2 wakeTexel;
        uniform mat4 reflectionMatrix;
        varying vec3 vWorld;
        #include <common>
        #include <fog_pars_fragment>
        ${NOISE_GLSL}
        ${sky.glsl}

        const vec2 CURRENT = vec2(-0.42, -0.2);

        /* Sample one froth layer carried by the current, cross-fading two phases to hide the loop. */
        vec4 driftingFroth(vec2 p, vec2 flow, float scale, float rate) {
          float a = fract(time * rate), b = fract(time * rate + 0.5);
          vec4 first = texture2D(froth, (p - flow * a / rate) * scale);
          vec4 second = texture2D(froth, (p - flow * b / rate + 3.7) * scale);
          return mix(first, second, abs(a * 2.0 - 1.0));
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

        void main() {
          vec2 p = vWorld.xz;
          vec3 toEye = cameraPosition - vWorld;
          float distanceToEye = length(toEye);
          toEye /= distanceToEye;
          float chop = 1.0, whiteWater = 0.0, wakeFoam = 0.0, shoreline = 0.0;
          vec2 flow = CURRENT, wakeSlope = vec2(0.0);
          #ifdef TIDAL
            vec2 mapUv = (p - area.xy) / area.zw;
            vec4 rough = texture2D(turbulenceMap, clamp(mapUv, 0.0, 1.0));
            whiteWater = min(rough.r * 1.12, 1.0);
            chop = rough.g;
            flow = rough.ba;
            if (mapUv.x > 0.0 && mapUv.y > 0.0 && mapUv.x < 1.0 && mapUv.y < 1.0) {
              wakeFoam = texture2D(wakeMap, mapUv).b;
              wakeSlope = vec2(
                texture2D(wakeMap, mapUv + vec2(wakeTexel.x, 0.0)).r - texture2D(wakeMap, mapUv - vec2(wakeTexel.x, 0.0)).r,
                texture2D(wakeMap, mapUv + vec2(0.0, wakeTexel.y)).r - texture2D(wakeMap, mapUv - vec2(0.0, wakeTexel.y)).r) / 0.8;
              shoreline = 1.0 - smoothstep(0.0, 1.3, abs(texture2D(clearanceMap, mapUv).r - 0.3));
            }
          #endif

          wakeSlope = capSlope(wakeSlope * 1.9, 0.36);
          float disturbed = clamp(length(wakeSlope) * 4.0 + wakeFoam + whiteWater * 1.5, 0.0, 1.0);
          vec2 drifted = p - CURRENT * time * 0.35;
          vec2 slope = texture2D(ripples, drifted * 0.045 + time * 0.004).rg * 0.5;
          slope += texture2D(ripples, drifted * 0.13 - time * vec2(0.011, -0.007)).rg * 0.45;
          slope += texture2D(ripples, drifted * 0.41 + time * vec2(-0.02, 0.026)).rg * 0.4;
          float gusts = 0.6 * noise(p * 0.021 + time * 0.02) + 0.4 * noise(p.yx * vec2(0.09, 0.05) - time * 0.04);
          float wind = smoothstep(0.28, 0.68, gusts);
          slope *= 0.2 * (0.55 + 0.45 * chop) * mix(0.5, 1.25, wind);
          slope += (texture2D(ripples, drifted * 0.29 + time * vec2(0.05, -0.04)).rg + texture2D(ripples, drifted.yx * 0.93 - time * 0.07).rg) * 0.14 * disturbed;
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

          float light = 0.5 + 0.5 * max(sunDirection.y, 0.0);
          float sunward = dot(slope, -sunDirection.xz);
          vec3 deep = vec3(0.034, 0.047, 0.028), silt = vec3(0.118, 0.116, 0.058);
          vec3 body = mix(deep, silt, clamp(0.34 + 0.3 * gusts + clamp(sunward * 3.0, -0.3, 0.4) + 0.25 * shoreline, 0.0, 1.0)) * light * 1.3;
          body += skyColor(vec3(0.0, 1.0, 0.0)) * mix(0.018, 0.075, wind);
          float aeration = clamp(whiteWater * 1.5 + wakeFoam * 0.9, 0.0, 1.0);
          body = mix(body, vec3(0.2, 0.255, 0.2), aeration * 0.62);
          #ifdef TIDAL
            vec2 offset = p - boat.xy;
            vec2 local = vec2(offset.x * boat.w - offset.y * boat.z, dot(offset, boat.zw));
            float shade = 1.0 - 0.6 * exp(-pow(length(local / vec2(1.15, 2.5)), 4.0));
            body *= shade;
          #endif
          vec3 color = mix(body, mirrored, fresnel);
          vec3 halfway = normalize(toEye + sunDirection);
          color += sunColor * (pow(max(dot(normal, halfway), 0.0), 420.0) * 7.0 + pow(max(dot(normal, halfway), 0.0), 60.0) * 0.16);

          vec4 close = driftingFroth(p, flow, 0.27, 0.5);
          vec4 wide = driftingFroth(p.yx, flow.yx, 0.071, 0.37);
          float tongues = mix(0.45 + 0.75 * wide.a, 1.0, smoothstep(0.4, 0.75, whiteWater));
          float amount = clamp(whiteWater * tongues + wakeFoam + shoreline * 0.12, 0.0, 1.0);
          float pattern = close.r * 0.62 + wide.r * 0.3 + close.g * 0.22 + (wide.a - 0.5) * 0.34;
          float blur = clamp(max(length(dFdx(p)), length(dFdy(p))) * 1.4, 0.0, 1.0);
          float softness = mix(0.13, 0.42, blur);
          float threshold = mix(0.92, 0.1, pow(amount, 0.8));
          float coverage = smoothstep(threshold - softness, threshold + softness, pattern) * smoothstep(0.015, 0.14, amount);
          float relief = close.b * 0.55 + wide.b * 0.45;
          float brightness = 0.36 + 0.42 * smoothstep(0.32, 0.72, relief) + 0.24 * smoothstep(0.3, 0.75, close.g) + clamp(sunward * 0.7, -0.14, 0.14) + 0.1 * whiteWater;
          vec3 foamColor = mix(vec3(0.84, 0.95, 0.93), vec3(1.0, 1.0, 0.98), clamp(brightness, 0.0, 1.0)) * brightness * (0.55 + 0.5 * light);
          color = mix(color, foamColor, coverage * mix(0.8, 0.96, amount));

          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  }

  /** Build the tidal surface grid, leaving out squares that lie well inland. */
  function createTidalSurface() {
    const { bounds, width, depth } = world;
    const cell = 2.5;
    const geometry = new THREE.PlaneGeometry(width, depth, width / cell, depth / cell)
      .rotateX(-Math.PI / 2)
      .translate((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
    const { position } = geometry.attributes;
    const kept = [];
    for (let i = 0; i < geometry.index.count; i += 6) {
      const corners = Array.from({ length: 6 }, (_, k) => geometry.index.getX(i + k));
      if (world.clearance(position.getX(corners[0]), position.getZ(corners[0])) > -9)
        kept.push(...corners);
    }
    geometry.setIndex(kept);
    const mesh = new THREE.Mesh(geometry, createWaterMaterial(true));
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Build a calm, flat sheet of water from a map polygon. */
  function createFlatSurface(polygon, level, material) {
    const shape = new THREE.Shape(polygon.map(([x, z]) => new THREE.Vector2(x, -z)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), material);
    mesh.position.y = level;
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
        uniform float time;
        varying vec2 vUv;
        varying vec3 vCourse;
        varying float vHeave;
        #include <fog_pars_vertex>
        ${NOISE_GLSL}
        void main() {
          vUv = uv;
          vCourse = course;
          vec3 p = position;
          float pile = smoothstep(0.75, 1.15, course.x) * (1.0 - smoothstep(1.3, 2.0, course.x));
          float surge = noise(vec2(uv.x * 0.9, uv.y * 1.3 - time * 2.4)) * 0.6 + noise(vec2(uv.x * 2.7 + 9.0, uv.y * 2.1 - time * 4.1)) * 0.4;
          vHeave = surge;
          p.y += pile * (surge * 0.8 - 0.06) * course.y + (surge - 0.5) * 0.1 * smoothstep(0.1, 0.5, course.x) * (1.0 - pile);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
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
          gl_FragColor = vec4(mix(glass, foam, max(white, veil)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  }

  /** Build the white cascade that pours over the weir: a solid sheet with a ragged veil thrown in front. */
  function createCascade() {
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
      for (let i = 1; i < world.weir.length; i++) along += sweep(profile, veil, i, along);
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

  const calmMaterial = createWaterMaterial(false);
  const tidal = createTidalSurface();
  const group = new THREE.Group();
  group.add(
    tidal,
    createFlatSurface(world.upperWater, LEVELS.upper, calmMaterial),
    createCascade(),
  );
  for (const lock of world.locks) group.add(createFlatSurface(lock, LEVELS.lock, calmMaterial));

  /** Match the reflection's resolution to the window. */
  function resize(width, height, quality) {
    reflection.target.setSize(
      Math.max(64, Math.round(width * quality)),
      Math.max(64, Math.round(height * quality)),
    );
  }

  /** Refresh the shader inputs and the reflection for the current camera. */
  function update({ scene, camera, boat, time, hidden }) {
    uniforms.time.value = time;
    uniforms.wakeMap.value = wake.texture();
    uniforms.boat.value.set(boat.x, boat.z, Math.sin(boat.heading), Math.cos(boat.heading));
    reflection.update(scene, camera, [tidal, ...hidden]);
  }

  return { group, resize, update, advanceWake: wake.update };
};
