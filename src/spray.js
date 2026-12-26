/* Particles: spray thrown by the boat, and mist hanging over the weir. */
WeirPool.createSpray = (sky) => {
  const { world, util } = WeirPool;
  const group = new THREE.Group();
  const GRAIN_CELLS = 24;
  /** Metres beyond the weir's own span within which weir spray and mist are emitted. */
  const WEIR_SPRAY_MARGIN = 1100;

  /** Bake a small tiling value-noise texture so spray sprites do not evaluate procedural noise per pixel. */
  function createGrainTexture() {
    const size = 128;
    const chance = util.seededRandom(41);
    const grid = Float32Array.from({ length: GRAIN_CELLS * GRAIN_CELLS }, chance);
    /** Read a periodic cell from the noise grid. */
    const at = (x, y) => grid[(y % GRAIN_CELLS) * GRAIN_CELLS + (x % GRAIN_CELLS)];
    const pixels = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * GRAIN_CELLS;
      const iy = Math.floor(gy);
      const fy = gy - iy;
      const sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * GRAIN_CELLS;
        const ix = Math.floor(gx);
        const fx = gx - ix;
        const sx = fx * fx * (3 - 2 * fx);
        const top = util.lerp(at(ix, iy), at(ix + 1, iy), sx);
        const bottom = util.lerp(at(ix, iy + 1), at(ix + 1, iy + 1), sx);
        pixels[y * size + x] = Math.round(util.lerp(top, bottom, sy) * 255);
      }
    }
    const texture = new THREE.DataTexture(pixels, size, size, THREE.RedFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    return util.releaseAfterUpload(texture);
  }

  const grainTexture = createGrainTexture();

  /**
   * Create a pool of particles drawn as points.
   * @param {number} capacity Most particles alive at once.
   * @param {{gravity: number, drag: number, opacity: number, raggedness: number, growth: number}} style Motion and look:
   *   raggedness 0 draws soft puffs, 1 draws clusters of torn droplets; growth is the change in size over a lifetime.
   */
  function createPool(capacity, { gravity, drag, opacity, raggedness, growth }) {
    const positions = new Float32Array(capacity * 3);
    const looks = new Float32Array(capacity * 3).map((_, i) => (i % 3 === 2 ? Math.random() : 0)); // size, alpha, seed
    const velocities = new Float32Array(capacity * 3);
    const lives = new Float32Array(capacity * 3); // age, lifetime, size
    let cursor = 0;
    let activeCount = 0;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
    );
    geometry.setAttribute(
      "look",
      new THREE.BufferAttribute(looks, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        viewHeight: { value: 800 },
        sunDirection: sky.uniforms.sunDirection,
        waterLight: sky.uniforms.waterLight,
        grainMap: { value: grainTexture },
        opacity: { value: opacity },
        raggedness: { value: raggedness },
      },
      vertexShader: /* glsl */ `
        attribute vec3 look;
        uniform float viewHeight;
        varying float vAlpha, vSeed, vDetail;
        void main() {
          if (look.y <= 0.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            return;
          }
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float pixels = look.x * projectionMatrix[1][1] * viewHeight * 0.5 / max(0.1, -mvPosition.z);
          gl_PointSize = clamp(pixels, 1.0, 260.0);
          vAlpha = look.y * smoothstep(0.6, 3.0, -mvPosition.z) * min(1.0, pixels);
          vSeed = look.z;
          vDetail = smoothstep(5.0, 16.0, pixels);
        }`,
      fragmentShader: /* glsl */ `
        uniform float opacity, raggedness;
        uniform vec3 sunDirection, waterLight;
        uniform sampler2D grainMap;
        varying float vAlpha, vSeed, vDetail;
        void main() {
          vec2 centred = gl_PointCoord - 0.5;
          float falloff = 1.0 - smoothstep(0.1, 1.0, length(centred) * 2.0);
          float alpha = falloff;
          float tear = raggedness * vDetail;
          if (tear > 0.0) {
            float angle = vSeed * 6.283;
            vec2 p = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * centred + vSeed * 37.0;
            float grain = texture2D(grainMap, p * ${(7 / GRAIN_CELLS).toFixed(4)}).r * 0.45 + texture2D(grainMap, p * ${(19 / GRAIN_CELLS).toFixed(4)}).r * 0.55;
            float torn = smoothstep(0.62, 0.95, grain + falloff * 0.62) * smoothstep(0.0, 0.25, falloff);
            alpha = mix(falloff, torn, tear);
          }
          alpha *= vAlpha * opacity;
          float shade = 0.84 + 0.2 * vSeed + 0.12 * (0.5 - gl_PointCoord.y);
          if (alpha < 0.004) discard;
          vec3 light = waterLight * (0.95 + sunDirection.y * 0.35);
          gl_FragColor = vec4(vec3(0.96, 0.99, 1.0) * light * shade, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.visible = false;
    points.renderOrder = 3;
    group.add(points);

    /** Launch one particle, reusing the oldest slot. */
    function emit([x, y, z], [vx, vy, vz], size, lifetime) {
      if (lives[cursor * 3 + 1] === 0) activeCount++;
      positions.set([x, y, z], cursor * 3);
      velocities.set([vx, vy, vz], cursor * 3);
      lives.set([0, lifetime, size], cursor * 3);
      cursor = (cursor + 1) % capacity;
    }

    /** Move and fade every particle, skipping GPU uploads while paused or empty. */
    function update(dt) {
      if (dt === 0) return;
      if (activeCount === 0) {
        points.visible = false;
        return;
      }
      const slow = Math.exp(-drag * dt);
      for (let i = 0; i < capacity; i++) {
        const k = i * 3;
        if (lives[k + 1] === 0) continue;
        lives[k] += dt;
        const age = lives[k] / lives[k + 1];
        if (age >= 1 || positions[k + 1] < -0.15) {
          lives[k + 1] = 0;
          looks[k + 1] = 0;
          activeCount--;
          continue;
        }
        velocities[k] *= slow;
        velocities[k + 1] = velocities[k + 1] * slow - gravity * dt;
        velocities[k + 2] *= slow;
        positions[k] += velocities[k] * dt;
        positions[k + 1] += velocities[k + 1] * dt;
        positions[k + 2] += velocities[k + 2] * dt;
        looks[k] = lives[k + 2] * (0.6 + age * growth);
        looks[k + 1] = Math.min(1, age * 12) * (1 - age * age);
      }
      points.visible = activeCount > 0;
      if (!points.visible) return;
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.look.needsUpdate = true;
    }

    return { emit, update, material };
  }

  const sheets = createPool(3200, {
    gravity: 9,
    drag: 1.5,
    opacity: 0.8,
    raggedness: 1,
    growth: 1.7,
  });
  const droplets = createPool(2600, {
    gravity: 9.8,
    drag: 0.5,
    opacity: 0.85,
    raggedness: 0,
    growth: 0,
  });
  const mist = createPool(1700, {
    gravity: 0.25,
    drag: 0.9,
    opacity: 0.24,
    raggedness: 0,
    growth: 1.5,
  });
  const pools = [sheets, droplets, mist];
  const SPOT_SPACING = 0.8;
  const weirSpots = util.walkPolyline(world.weir, SPOT_SPACING);
  const weirCentre = [
    weirSpots.reduce((sum, { x }) => sum + x, 0) / weirSpots.length,
    weirSpots.reduce((sum, { z }) => sum + z, 0) / weirSpots.length,
  ];
  const weirSprayReach =
    WEIR_SPRAY_MARGIN +
    Math.max(...weirSpots.map(({ x, z }) => Math.hypot(x - weirCentre[0], z - weirCentre[1])));
  /** Tell whether a map position is within sight of the weir's spray and mist. */
  const isNearWeir = (point) =>
    point && Math.hypot(point.x - weirCentre[0], point.z - weirCentre[1]) < weirSprayReach;
  const random = Math.random;
  const between = (low, high) => low + random() * (high - low);
  let boatDebt = 0;
  let weirDebt = 0;

  /** Throw sheets of spray off the chines and a plume from the outboard, spread along the distance just covered. */
  function emitBoatSpray(boat, dt) {
    const pace = Math.max(0, boat.speed) / 12.8;
    boatDebt += (pace ** 2 * 2300 + boat.slide * pace * 900 + boat.impact * 90) * dt;
    const sin = Math.sin(boat.heading);
    const cos = Math.cos(boat.heading);
    const vigour = 0.35 + pace * 0.65;
    for (; boatDebt >= 1; boatDebt--) {
      const isPlume = random() < 0.3;
      const side = random() < 0.5 + boat.roll * -0.9 ? 1 : -1;
      const across = isPlume ? between(-0.6, 0.6) : side * between(0.85, 1.1);
      const ahead =
        (isPlume ? between(-3.1, -2.5) : between(-2.3, 0.3)) - boat.speed * dt * random();
      const outward = (isPlume ? between(-1.3, 1.3) : side * between(1.2, 3.9)) * vigour;
      const along = boat.speed * (isPlume ? between(0.1, 0.4) : between(0.3, 0.6));
      const rise = (isPlume ? between(1.4, 3.6) : between(0.7, 2.9)) * vigour;
      const position = [
        boat.x + sin * ahead + cos * across,
        0.1,
        boat.z + cos * ahead - sin * across,
      ];
      const velocity = [sin * along + cos * outward, rise, cos * along - sin * outward];
      if (random() < 0.4)
        droplets.emit(
          position,
          velocity.map((v) => v * 1.2),
          between(0.02, 0.055),
          between(0.5, 0.9),
        );
      else sheets.emit(position, velocity, between(0.22, 0.62), between(0.35, 0.8));
    }
  }

  /** Boil spray and drifting mist up from the foot of the weir when the boat or camera is within sight of it. */
  function emitWeirSpray(boat, viewer, dt) {
    if (!isNearWeir(boat) && !isNearWeir(viewer)) {
      weirDebt = 0;
      return;
    }
    weirDebt += 1900 * WeirPool.riverFlow.weirVigour() * dt;
    for (; weirDebt >= 1; weirDebt--) {
      const index = Math.floor(random() * weirSpots.length);
      const spot = weirSpots[index];
      const strength = world.weirStrength(index * SPOT_SPACING);
      if (random() > strength) continue;
      const outX = -Math.cos(spot.angle);
      const outZ = Math.sin(spot.angle);
      const reach = between(1.3, 3.4);
      const jitter = between(-0.4, 0.4);
      const position = [
        spot.x + outX * reach + outZ * jitter,
        0.3,
        spot.z + outZ * reach - outX * jitter,
      ];
      const kind = random();
      const push = between(0.5, 2.2);
      if (kind < 0.55)
        sheets.emit(
          position,
          [outX * push, between(1, 3.4) * strength, outZ * push],
          between(0.3, 0.8),
          between(0.4, 0.8),
        );
      else if (kind < 0.75)
        droplets.emit(
          position,
          [outX * push, between(1.6, 4) * strength, outZ * push],
          between(0.025, 0.06),
          between(0.5, 0.9),
        );
      else
        mist.emit(
          position,
          [outX * push, between(0.4, 1.3), outZ * push],
          between(1, 2.8),
          between(1.6, 3.8),
        );
    }
  }

  /**
   * Emit and move all particles.
   * @param {object} boat The lifeboat's state, from dynamics.
   * @param {number} dt Seconds since the last frame; 0 while paused.
   * @param {{x: number, z: number}} [viewer] Position of the camera, used with the boat to decide whether weir spray is within sight.
   */
  function update(boat, dt, viewer = boat) {
    emitBoatSpray(boat, dt);
    emitWeirSpray(boat, viewer, dt);
    for (const pool of pools) pool.update(dt);
  }

  /** Keep particle sizes correct for the window height in pixels. */
  function resize(pixelHeight) {
    for (const pool of pools) pool.material.uniforms.viewHeight.value = pixelHeight;
  }

  return { group, update, resize };
};
