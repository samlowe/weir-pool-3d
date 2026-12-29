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
      const zi = polygon[i][1];
      const zj = polygon[j][1];
      if (zi > z === zj > z) continue;
      const xi = polygon[i][0];
      const xj = polygon[j][0];
      if (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }

  /** Length of a polyline's segment from one point to the next, never zero. */
  const segmentLength = (points, i) =>
    Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]) || 1e-6;

  /**
   * Find the segment of a polyline that a point is closest to. Segments that cannot be the closest are passed over by a
   * rough measure, with a margin far wider than its rounding, before any is measured exactly.
   * @returns {{distance: number, nearest: number, share: number}} Metres to the line, the number of the point that ends the
   *   closest segment (0 if there is none), and how far along that segment the closest point is, from 0 to 1.
   */
  function nearestSegment(x, z, points) {
    const margin = 1e-6;
    let distance = Infinity;
    let nearest = 0;
    let share = 0;
    for (let i = 1; i < points.length; i++) {
      const start = points[i - 1];
      const end = points[i];
      const offX = x - start[0];
      const offZ = z - start[1];
      const dx = end[0] - start[0];
      const dz = end[1] - start[1];
      const roughShare = clamp((offX * dx + offZ * dz) / (dx * dx + dz * dz || 1e-12), 0, 1);
      const besideX = offX - dx * roughShare;
      const besideZ = offZ - dz * roughShare;
      const reach = distance + margin;
      if (besideX * besideX + besideZ * besideZ > reach * reach) continue;
      const length = segmentLength(points, i);
      const t = clamp((offX * dx + offZ * dz) / (length * length), 0, 1);
      const exact = Math.hypot(offX - dx * t, offZ - dz * t);
      if (exact < distance) {
        distance = exact;
        nearest = i;
        share = t;
      }
    }
    return { distance, nearest, share };
  }

  /** Metres from a point to a polyline: the distance from closestOnPolyline, found more quickly. */
  const distanceToPolyline = (x, z, points) => nearestSegment(x, z, points).distance;

  /**
   * Find the closest point on a polyline.
   * @returns {{distance: number, along: number, dirX: number, dirZ: number}} Distance from the
   *   line, metres travelled along it, and the unit direction of the closest segment.
   */
  function closestOnPolyline(x, z, points) {
    const { distance, nearest, share } = nearestSegment(x, z, points);
    if (!nearest) return { distance, along: 0, dirX: 1, dirZ: 0 };
    let travelled = 0;
    for (let i = 1; i < nearest; i++) travelled += segmentLength(points, i);
    const length = segmentLength(points, nearest);
    return {
      distance,
      along: travelled + share * length,
      dirX: (points[nearest][0] - points[nearest - 1][0]) / length,
      dirZ: (points[nearest][1] - points[nearest - 1][1]) / length,
    };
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

  /** Create a 2D drawing canvas, using OffscreenCanvas when running inside a Web Worker. */
  function createCanvas(width, height) {
    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    }
    return new OffscreenCanvas(width, height);
  }

  /** Free a canvas or OffscreenCanvas backing store immediately. */
  function releaseCanvas(canvas) {
    if (canvas) canvas.width = canvas.height = 0;
  }

  /**
   * Free a texture's backing canvas or pixel array once Three.js has uploaded it to the graphics card.
   * Only use this on static textures that will not be redrawn or re-uploaded after first draw.
   * @param {THREE.Texture} texture The texture whose memory can be let go after upload.
   * @returns {THREE.Texture} The same texture.
   */
  function releaseAfterUpload(texture) {
    texture.onUpdate = () => {
      texture.onUpdate = null;
      const { image } = texture;
      if (!image) return;
      const isHtmlCanvas =
        typeof HTMLCanvasElement !== "undefined" && image instanceof HTMLCanvasElement;
      const isOffscreen =
        typeof OffscreenCanvas !== "undefined" && image instanceof OffscreenCanvas;
      if (isHtmlCanvas || isOffscreen) image.width = image.height = 0;
      else if (image.data) image.data = null;
    };
    return texture;
  }

  /** Keep a texture's canvas after its upload, for one that reaches built later need to copy, and return it. */
  function keepImage(texture) {
    texture.onUpdate = null;
    return texture;
  }

  /**
   * Do all that is left of some work that is written as a generator, so that it can also be done a step at a time.
   * @param {Generator} steps The work, which yields wherever it may be broken off.
   * @returns {*} What it returns.
   */
  function finishSteps(steps) {
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
  }

  /** Let go of an attribute's array. Suits onUpload, which calls it on the attribute. */
  function dropArray() {
    this.array = null;
  }

  /** Mark an indexed geometry's shape as changing while the game runs, so that releaseGeometry leaves alone all that its normals need. */
  function keepShape({ index, attributes: { position, normal } }) {
    for (const attribute of [index, position, normal]) attribute.setUsage(THREE.DynamicDrawUsage);
  }

  /**
   * Free the arrays of a mesh's geometry (and all LOD geometries on a plant batch) once Three.js has uploaded them to the
   * graphics card, except any marked as dynamic. Each bounding sphere is worked out first so nothing reads nulled arrays.
   * @param {THREE.Object3D} mesh A mesh or points. Skinned meshes with no bounding sphere yet are left alone, as they are measured
   *   from their positions when first drawn.
   */
  function releaseGeometry(mesh) {
    if (mesh.isSkinnedMesh && !mesh.boundingSphere) return;
    const geometries = mesh.userData.plantLod?.geometries ?? [mesh.geometry];
    for (const geometry of geometries) {
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      for (const attribute of [...Object.values(geometry.attributes), geometry.index])
        if (attribute?.usage === THREE.StaticDrawUsage) attribute.onUpload(dropArray);
    }
  }

  /**
   * Dispose all owned GPU geometries, instanced/skinned buffers, non-shared materials and non-shared textures under a root object.
   * Shared assets tagged with userData.shared = true are left intact.
   * @param {THREE.Object3D} root Root object or reach group to dispose.
   */
  function disposeObject(root) {
    const disposedGeometries = new Set();
    const disposedMaterials = new Set();
    const disposedTextures = new Set();
    root.traverse((object) => {
      const geometries =
        object.userData?.plantLod?.geometries ?? (object.geometry ? [object.geometry] : []);
      for (const geometry of geometries) {
        if (geometry && !disposedGeometries.has(geometry)) {
          disposedGeometries.add(geometry);
          geometry.dispose();
        }
      }
      if (object.isInstancedMesh) object.dispose();
      if (object.isSkinnedMesh) object.skeleton?.dispose();
      const materials = [object.material, object.customDepthMaterial].flat().filter(Boolean);
      for (const material of materials) {
        if (disposedMaterials.has(material)) continue;
        disposedMaterials.add(material);
        const textures = [material.map, ...(material.userData?.textures ?? [])].filter(Boolean);
        for (const texture of textures) {
          if (!texture.userData?.shared && !disposedTextures.has(texture)) {
            disposedTextures.add(texture);
            texture.dispose();
          }
        }
        if (!material.userData?.shared) material.dispose();
      }
    });
  }

  /** Draw onto a new canvas and wrap it as a colour texture. */
  function canvasTexture(width, height, draw, { repeat = false, color = true } = {}) {
    const canvas = createCanvas(width, height);
    const contextOptions =
      Math.max(width, height) <= 512 ? { willReadFrequently: true } : undefined;
    draw(canvas.getContext("2d", contextOptions), width, height);
    const texture = new THREE.CanvasTexture(canvas);
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return releaseAfterUpload(texture);
  }

  /** Copy an attribute's values into a longer array from a vertex onwards, repeating them as an index asks. */
  function copyVertices({ array: values, itemSize }, index, target, start) {
    if (!index) {
      target.set(values, start * itemSize);
      return;
    }
    let to = start * itemSize;
    for (let i = 0; i < index.count; i++) {
      const from = index.array[i] * itemSize;
      for (let k = 0; k < itemSize; k++) target[to++] = values[from + k];
    }
  }

  /** Merge geometries into one, applying an optional colour to each part's vertices. */
  function mergeParts(parts) {
    const counts = parts.map(
      ({ geometry }) => (geometry.index ?? geometry.attributes.position).count,
    );
    const count = counts.reduce((sum, vertices) => sum + vertices, 0);
    const arrays = {
      position: new Float32Array(count * 3),
      normal: new Float32Array(count * 3),
      uv: new Float32Array(count * 2),
      color: new Float32Array(count * 3),
    };
    const tint = new THREE.Color();
    let start = 0;
    parts.forEach(({ geometry: { attributes, index }, color }, part) => {
      for (const name of ["position", "normal", "uv"])
        if (attributes[name]) copyVertices(attributes[name], index, arrays[name], start);
      tint.set(color ?? 0xffffff);
      const end = start + counts[part];
      for (let i = start * 3; i < end * 3; i += 3) {
        arrays.color[i] = tint.r;
        arrays.color[i + 1] = tint.g;
        arrays.color[i + 2] = tint.b;
      }
      start = end;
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

  /**
   * Describe a line between two map points as axes to build along.
   * @returns {{length: number, dirX: number, dirZ: number, angle: number, at: function(number, number, number): number[]}} Its length and
   *   unit direction, the rotation about Y that turns +Z to face along it, and at(), which turns metres across, up and along it into
   *   a world position.
   */
  function frameBetween([ax, az], [bx, bz]) {
    const length = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / length;
    const dz = (bz - az) / length;
    return {
      length,
      dirX: dx,
      dirZ: dz,
      angle: Math.atan2(dx, dz),
      at: (across, y, along) => [ax + dx * along - dz * across, y, az + dz * along + dx * across],
    };
  }

  /** Create a box centred on a position in the axes of a line from frameBetween. */
  const framedBox = (frame, width, height, depth, across, y, along) =>
    boxAt(width, height, depth, ...frame.at(across, y, along), frame.angle);

  /**
   * Create a cylinder geometry running between two points.
   * @param {number[]} start Start point as [x, y, z].
   * @param {number[]} end End point as [x, y, z].
   * @param {number} radius Radius at start in metres.
   * @param {number} [sides] Radial segments; defaults to 6.
   * @param {number} [endRadius] Radius at end in metres; defaults to radius.
   * @param {boolean} [openEnded] Whether to omit the end caps; defaults to false.
   * @returns {THREE.CylinderGeometry} Positioned cylinder geometry.
   */
  function rodBetween(start, end, radius, sides = 6, endRadius = radius, openEnded = false) {
    const from = new THREE.Vector3(...start);
    const axis = new THREE.Vector3(...end).sub(from);
    const geometry = new THREE.CylinderGeometry(
      endRadius,
      radius,
      axis.length(),
      sides,
      1,
      openEnded,
    );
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
    distanceToPolyline,
    walkPolyline,
    finishSteps,
    createCanvas,
    releaseCanvas,
    releaseAfterUpload,
    keepImage,
    releaseGeometry,
    disposeObject,
    keepShape,
    canvasTexture,
    mergeParts,
    lightBothSides,
    boxAt,
    frameBetween,
    framedBox,
    rodBetween,
    gangwayParts,
  };
})();
