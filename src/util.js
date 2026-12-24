/* Shared helpers: maths, seeded randomness, canvas textures and geometry merging. */
window.WeirPool = window.WeirPool || {};

WeirPool.util = (() => {
  /** Create a repeatable random number generator returning values in [0, 1). */
  function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Clamp a value between two limits. */
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  /** Linear interpolation. */
  const lerp = (a, b, t) => a + (b - a) * t;

  /** Hermite step from 0 to 1 between two edges. */
  function smoothstep(edge0, edge1, value) {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /** Wrap an angle into the range -PI to PI. */
  const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

  /** Convert a flat [x, z, x, z] list into [x, z] pairs. */
  function toPoints(flat) {
    const points = [];
    for (let i = 0; i < flat.length; i += 2) points.push([flat[i], flat[i + 1]]);
    return points;
  }

  /** Test whether a point lies inside a polygon of [x, z] pairs. */
  function pointInPolygon(x, z, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, zi] = polygon[i];
      const [xj, zj] = polygon[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }

  /**
   * Find the closest point on a polyline.
   * @returns {{distance: number, along: number, dirX: number, dirZ: number}} Distance from the
   *   line, metres travelled along it, and the unit direction of the closest segment.
   */
  function closestOnPolyline(x, z, points) {
    const best = { distance: Infinity, along: 0, dirX: 1, dirZ: 0 };
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const dx = points[i][0] - ax;
      const dz = points[i][1] - az;
      const length = Math.hypot(dx, dz) || 1e-6;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (length * length), 0, 1);
      const distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (distance < best.distance) {
        Object.assign(best, {
          distance,
          along: travelled + t * length,
          dirX: dx / length,
          dirZ: dz / length,
        });
      }
      travelled += length;
    }
    return best;
  }

  /**
   * Walk along a polyline at regular spacing.
   * @returns {Array<{x: number, z: number, angle: number, runLength: number}>} Evenly spaced samples,
   *   with the rotation about Y that turns +Z to face along the line, and the length of the straight
   *   run each sample lies on.
   */
  function walkPolyline(points, spacing, offset = 0) {
    const samples = [];
    let next = offset;
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const dx = points[i][0] - ax;
      const dz = points[i][1] - az;
      const length = Math.hypot(dx, dz);
      while (next <= travelled + length) {
        const t = (next - travelled) / length;
        samples.push({
          x: ax + dx * t,
          z: az + dz * t,
          angle: Math.atan2(dx, dz),
          runLength: length,
        });
        next += spacing;
      }
      travelled += length;
    }
    return samples;
  }

  /** Draw onto a new canvas and wrap it as a colour texture. */
  function canvasTexture(width, height, draw, { repeat = false, color = true } = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d"), width, height);
    const texture = new THREE.CanvasTexture(canvas);
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  }

  /** Merge geometries into one, applying an optional colour to each part's vertices. */
  function mergeParts(parts) {
    const sources = parts.map(({ geometry }) =>
      geometry.index ? geometry.toNonIndexed() : geometry,
    );
    const count = sources.reduce((sum, source) => sum + source.attributes.position.count, 0);
    const arrays = {
      position: new Float32Array(count * 3),
      normal: new Float32Array(count * 3),
      uv: new Float32Array(count * 2),
      color: new Float32Array(count * 3),
    };
    const tint = new THREE.Color();
    let start = 0;
    sources.forEach(({ attributes }, part) => {
      const vertices = attributes.position.count;
      for (const name of ["position", "normal", "uv"]) {
        if (attributes[name])
          arrays[name].set(attributes[name].array, start * attributes[name].itemSize);
      }
      tint.set(parts[part].color ?? 0xffffff);
      for (let i = start; i < start + vertices; i++)
        arrays.color.set([tint.r, tint.g, tint.b], i * 3);
      start += vertices;
    });
    const merged = new THREE.BufferGeometry();
    for (const [name, array] of Object.entries(arrays))
      merged.setAttribute(name, new THREE.BufferAttribute(array, name === "uv" ? 2 : 3));
    return merged;
  }

  /** Light a two-sided material by its own normals from either side, as suits cards of leaves, and return it. */
  function lightBothSides(material) {
    const bothSidesLit = THREE.ShaderChunk.normal_fragment_begin.replace(
      "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;",
      "float faceDirection = 1.0;",
    );
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        bothSidesLit,
      );
    };
    return material;
  }

  /** Create a box geometry centred on a position, optionally rotated about Y. */
  function boxAt(width, height, depth, x, y, z, angle = 0) {
    return new THREE.BoxGeometry(width, height, depth).rotateY(angle).translate(x, y, z);
  }

  /** Create a cylinder geometry running between two points. */
  function rodBetween(start, end, radius, sides = 6, endRadius = radius) {
    const from = new THREE.Vector3(...start);
    const axis = new THREE.Vector3(...end).sub(from);
    const geometry = new THREE.CylinderGeometry(endRadius, radius, axis.length(), sides);
    const turn = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      axis.clone().normalize(),
    );
    return geometry
      .applyQuaternion(turn)
      .translate(from.x + axis.x / 2, from.y + axis.y / 2, from.z + axis.z / 2);
  }

  /**
   * Build a gangway between two raised points, with handrails and posts along both sides.
   * @param {number[]} start World position of one end of the deck.
   * @param {number[]} end World position of the other end.
   * @param {{width: number, railColor: number, deckColor: number, isLatticed: boolean}} options Its width in
   *   metres, colours, and whether diagonal braces turn the sides into trusses.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function gangwayParts(
    start,
    end,
    { width = 1.7, railColor = 0xdfe2dd, deckColor = 0x77706a, isLatticed = true } = {},
  ) {
    const parts = [];
    const [from, to] = [new THREE.Vector3(...start), new THREE.Vector3(...end)];
    const forward = to.clone().sub(from);
    const length = forward.length();
    forward.normalize();
    const across = new THREE.Vector3(0, 1, 0).cross(forward).normalize();
    const basis = new THREE.Matrix4()
      .makeBasis(across, forward.clone().cross(across), forward)
      .setPosition(from.clone().lerp(to, 0.5));
    parts.push({
      geometry: new THREE.BoxGeometry(width, 0.1, length).applyMatrix4(basis),
      color: deckColor,
    });
    const at = (side, along, rise) =>
      from
        .clone()
        .addScaledVector(forward, along)
        .addScaledVector(across, (side * width) / 2)
        .add(new THREE.Vector3(0, rise, 0))
        .toArray();
    const bays = Math.max(2, Math.round(length / 1.25));
    for (const side of [-1, 1]) {
      for (const rise of [-0.08, 1.15])
        parts.push({
          geometry: rodBetween(at(side, 0, rise), at(side, length, rise), 0.055, 6),
          color: railColor,
        });
      for (const rise of [0.35, 0.75])
        parts.push({
          geometry: rodBetween(at(side, 0, rise), at(side, length, rise), 0.02, 4),
          color: railColor,
        });
      for (let bay = 0; bay <= bays; bay++) {
        const along = (bay / bays) * length;
        parts.push({
          geometry: rodBetween(at(side, along, -0.08), at(side, along, 1.15), 0.035, 5),
          color: railColor,
        });
        if (bay === bays || !isLatticed) continue;
        const next = ((bay + 1) / bays) * length;
        const [low, high] = bay % 2 ? [1.15, -0.08] : [-0.08, 1.15];
        parts.push({
          geometry: rodBetween(at(side, along, low), at(side, next, high), 0.035, 5),
          color: railColor,
        });
      }
    }
    return parts;
  }

  return {
    seededRandom,
    clamp,
    lerp,
    smoothstep,
    wrapAngle,
    toPoints,
    pointInPolygon,
    closestOnPolyline,
    walkPolyline,
    canvasTexture,
    mergeParts,
    lightBothSides,
    boxAt,
    rodBetween,
    gangwayParts,
  };
})();
