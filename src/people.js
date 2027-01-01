/* People: posable figures in lifeboat kit, sculpted from blended shapes and rigged so that they brace and reach. */
WeirPool.people = (() => {
  const { canvasTexture, lerp, smoothstep, clamp } = WeirPool.util;
  const DEGREES = Math.PI / 180;

  /** Body measurements in metres, with the origin of every figure midway between the hip joints. */
  const BODY = {
    hipSpread: 0.098,
    waist: 0.12,
    shoulderSpread: 0.195,
    shoulderRise: 0.33,
    neckRise: 0.36,
    neck: 0.19,
    upperArm: 0.29,
    foreArm: 0.26,
    thigh: 0.43,
    shin: 0.42,
  };

  /** Height of the ankle joint above the sole of the boot. */
  const ANKLE_HEIGHT = 0.095;

  const DEFAULT_KIT = {
    suit: 0xf0a000,
    boots: 0xe8b414,
    gloves: 0x26292d,
    lifejacket: "#a80f20",
    helmet: 0xd8f500,
    hasVisor: true,
    skin: "#d49a78",
    hair: "#4a3222",
    facialHair: null,
  };

  /** Starting poses to use as they are or spread and adjust. See createPerson for the fields. */
  const POSES = {
    seatedAtWheel: {
      pitch: 8,
      curve: 8,
      hands: {
        left: { at: [0.17, 0.29, 0.44], bar: [0.35, 0.7, -0.6], elbow: [1, -0.5, -0.2] },
        right: { at: [-0.17, 0.29, 0.44], bar: [-0.35, 0.7, -0.6], elbow: [-1, -0.5, -0.2] },
      },
      feet: { left: { at: [0.16, -0.36, 0.5] }, right: { at: [-0.16, -0.36, 0.5] } },
    },
    standing: {
      pitch: 3,
      curve: 4,
      hands: {
        left: { at: [0.33, -0.1, 0.1], bar: [0, 0.2, 1] },
        right: { at: [-0.33, -0.1, 0.1], bar: [0, 0.2, 1] },
      },
      feet: {
        left: { at: [0.15, -0.825, -0.02], toes: [0.25, 0, 1] },
        right: { at: [-0.15, -0.825, 0.05], toes: [-0.25, 0, 1] },
      },
    },
  };

  const SIDES = { left: 1, right: -1 };
  const X_AXIS = new THREE.Vector3(1, 0, 0);
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const Z_AXIS = new THREE.Vector3(0, 0, 1);

  /* ---------- Artwork ---------- */

  const ATLAS_SIZE = 1024;

  /** Artwork regions as [x, y, width, height] pixels. The strip along the bottom is left white for plain parts. */
  const ARTWORK = {
    face: [0, 0, 480, 480],
    vestFront: [500, 0, 500, 500],
    vestBack: [0, 500, 500, 500],
    helmet: [520, 520, 300, 100],
  };
  const PLAIN_UV = [0.9, 0.02];

  /** Extent of the flat projections that carry the face and lifejacket artwork, as [half width, bottom, top] in metres. */
  const FACE_EXTENT = [0.1, -0.14, 0.06];
  const VEST_EXTENT = [0.25, -0.34, 0.16];

  /** Turn a projected position into texture coordinates within a region of artwork. */
  function artworkUv(name, [halfWidth, bottom, top], x, y) {
    const [left, upper, width, height] = ARTWORK[name];
    const u = clamp((x + halfWidth) / (2 * halfWidth), 0.01, 0.99);
    const v = clamp((y - bottom) / (top - bottom), 0.01, 0.99);
    return [(left + u * width) / ATLAS_SIZE, 1 - (upper + (1 - v) * height) / ATLAS_SIZE];
  }

  /** Paint one person's face and lifejacket. */
  function drawArtwork(context, kit) {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
    const within = (name, [halfWidth, bottom, top], paint) => {
      const [x, y, width, height] = ARTWORK[name];
      context.save();
      context.beginPath();
      context.rect(x, y, width, height);
      context.clip();
      context.translate(x, y);
      context.scale(width / (2 * halfWidth), -height / (top - bottom));
      context.translate(halfWidth, -top);
      paint();
      context.restore();
    };
    within("face", FACE_EXTENT, () => drawFace(context, kit));
    within("vestFront", VEST_EXTENT, () => drawVestFront(context, kit));
    within("vestBack", VEST_EXTENT, () => drawVestBack(context, kit));
    const [x, y, width, height] = ARTWORK.helmet;
    drawLabel(context, x + width / 2, y + height / 2, width, height, 1, "#fff", "#7d1018");
  }

  /** Draw a soft-edged ellipse. */
  function smudge(context, color, x, y, rx, ry, strength = 1) {
    context.save();
    context.translate(x, y);
    context.scale(rx, ry);
    const fade = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    fade.addColorStop(0, color);
    fade.addColorStop(0.45, color);
    fade.addColorStop(1, `${color}00`);
    context.globalAlpha = strength;
    context.fillStyle = fade;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  }

  /** Stroke a smooth line through some points. */
  function strokeLine(context, color, width, points) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    points.forEach(([x, y]) => context.lineTo(x, y));
    context.stroke();
  }

  /** Paint skin, eyes, brows, mouth and any beard, in metres from the middle of the head. */
  function drawFace(context, { skin, hair, facialHair }) {
    context.fillStyle = skin;
    context.fillRect(-0.1, -0.14, 0.2, 0.2);
    smudge(context, "#b0463a", 0, -0.026, 0.016, 0.014, 0.28);
    for (const side of [1, -1]) {
      smudge(context, "#b0463a", side * 0.043, -0.03, 0.026, 0.022, 0.26);
      smudge(context, "#4a2416", side * 0.031, 0.012, 0.022, 0.014, 0.5);
      smudge(context, "#4a2416", side * 0.027, -0.045, 0.006, 0.02, 0.22);
      smudge(context, hair, side * 0.083, 0.02, 0.016, 0.05, 0.9);
    }
    if (facialHair) {
      const strength = facialHair === "beard" ? 0.9 : 0.34;
      for (const side of [1, -1]) {
        smudge(context, hair, side * 0.05, -0.085, 0.032, 0.055, strength);
        smudge(context, hair, side * 0.016, -0.046, 0.022, 0.009, strength);
      }
      smudge(context, hair, 0, -0.1, 0.055, 0.032, strength);
    }
    for (const side of [1, -1]) {
      context.fillStyle = "#d9cfc6";
      context.beginPath();
      context.ellipse(side * 0.0315, 0.007, 0.0118, 0.0048, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#2a1c14";
      context.beginPath();
      context.arc(side * 0.0312, 0.0076, 0.0052, 0, Math.PI * 2);
      context.fill();
      strokeLine(context, "#2b1710", 0.0026, [
        [side * 0.019, 0.0062],
        [side * 0.026, 0.0118],
        [side * 0.034, 0.0124],
        [side * 0.0445, 0.0072],
      ]);
      strokeLine(context, hair, 0.0062, [
        [side * 0.016, 0.0235],
        [side * 0.03, 0.0285],
        [side * 0.045, 0.026],
        [side * 0.053, 0.021],
      ]);
      smudge(context, "#30140e", side * 0.0085, -0.0375, 0.0045, 0.003, 0.8);
    }
    smudge(context, "#96413a", 0, -0.0635, 0.026, 0.0095, 0.65);
    strokeLine(context, "#50201b", 0.0024, [
      [-0.023, -0.0615],
      [-0.01, -0.0632],
      [0, -0.0625],
      [0.01, -0.0632],
      [0.023, -0.0615],
    ]);
  }

  /** Draw an RNLI label; a flip of -1 suits the inverted space used for projected artwork. */
  function drawLabel(
    context,
    x,
    y,
    width,
    height,
    flip,
    background = "#f2f3f1",
    lettering = "#15161a",
  ) {
    context.save();
    context.translate(x, y);
    context.scale(1, flip);
    context.fillStyle = background;
    context.fillRect(-width / 2, -height / 2, width, height);
    context.scale(height / 100, height / 100);
    context.fillStyle = lettering;
    context.font = "700 84px Arial, Helvetica, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("RNLI", 0, 6, (width / height) * 88);
    context.restore();
  }

  /** Paint the front of the lifejacket: zip, webbing, piping, pouches, reflective blocks and labels. */
  function drawVestFront(context, { lifejacket }) {
    context.fillStyle = lifejacket;
    context.fillRect(-0.25, -0.34, 0.5, 0.5);
    strokeLine(context, "#0f1012", 0.007, [
      [0, -0.34],
      [0, 0],
    ]);
    for (const side of [1, -1]) {
      const at = (points) => points.map(([x, y]) => [side * x, y]);
      strokeLine(
        context,
        "#5c0711",
        0.004,
        at([
          [0.075, -0.115],
          [0.185, -0.1],
          [0.2, -0.24],
          [0.075, -0.25],
          [0.075, -0.115],
        ]),
      );
      strokeLine(
        context,
        "#e2303a",
        0.005,
        at([
          [0.018, -0.34],
          [0.018, -0.1],
          [0.075, 0.06],
          [0.08, 0.16],
        ]),
      );
      strokeLine(
        context,
        "#141518",
        0.024,
        at([
          [0.05, -0.34],
          [0.05, -0.1],
          [0.098, 0.05],
          [0.1, 0.16],
        ]),
      );
      context.save();
      context.translate(side * 0.13, 0.015);
      context.rotate(-side * 0.16);
      context.fillStyle = "#e6eaea";
      context.fillRect(-0.027, -0.03, 0.054, 0.05);
      context.fillStyle = lifejacket;
      context.fillRect(-0.015, -0.01, 0.03, 0.007);
      context.restore();
      drawLabel(context, side * 0.112, -0.175, 0.08, 0.034, -1);
    }
    strokeLine(context, "#141518", 0.028, [
      [-0.25, -0.272],
      [0.25, -0.272],
    ]);
    context.fillStyle = "#b9bfc2";
    context.fillRect(-0.03, -0.29, 0.06, 0.036);
    context.fillStyle = "#17181b";
    context.fillRect(-0.016, -0.282, 0.032, 0.02);
  }

  /** Paint the back of the lifejacket. */
  function drawVestBack(context, { lifejacket }) {
    context.fillStyle = lifejacket;
    context.fillRect(-0.25, -0.34, 0.5, 0.5);
    strokeLine(context, "#5c0711", 0.004, [
      [-0.13, 0.03],
      [0.13, 0.03],
      [0.12, -0.22],
      [-0.12, -0.22],
      [-0.13, 0.03],
    ]);
    strokeLine(context, "#e6eaea", 0.024, [
      [-0.15, -0.015],
      [0.15, -0.015],
    ]);
    drawLabel(context, 0, -0.085, 0.15, 0.056, -1);
    strokeLine(context, "#141518", 0.028, [
      [-0.25, -0.272],
      [0.25, -0.272],
    ]);
    for (const side of [1, -1])
      strokeLine(context, "#141518", 0.022, [
        [side * 0.16, -0.34],
        [side * 0.15, 0.16],
      ]);
  }

  /** Create a tiling normal map of soft, irregular cloth creases. */
  function createCreaseMap() {
    const size = 256;
    const wave = (a, b, u, v, bend) =>
      Math.sin(
        2 * Math.PI * (a * u + b * v) + bend * Math.sin(2 * Math.PI * (b * u - a * v + 0.3)),
      );
    const ridge = (value) => Math.pow(1 - Math.abs(value), 3);
    const height = (u, v) =>
      0.5 * ridge(wave(2, 3, u, v, 1.7)) +
      0.38 * ridge(wave(-3, 4, u, v, 2.1)) +
      0.28 * ridge(wave(5, 1, u, v, 2.6)) +
      0.1 * wave(7, -6, u, v, 1.4);
    const step = 1 / size;
    const span = size + 2;
    /** Heights at every pixel and one beyond each edge, by row and then column. */
    const heights = Float64Array.from({ length: span * span }, (_, i) =>
      height(((i % span) - 1) * step, 1 - (Math.floor(i / span) - 1) * step),
    );
    const draw = (context) => {
      const image = context.createImageData(size, size);
      for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
          const at = (row + 1) * span + column + 1;
          const slopeU = (heights[at + 1] - heights[at - 1]) * 9;
          const slopeV = (heights[at - span] - heights[at + span]) * 9;
          const length = Math.hypot(slopeU, slopeV, 1);
          const pixel = (row * size + column) * 4;
          image.data[pixel] = 127.5 - (slopeU / length) * 127;
          image.data[pixel + 1] = 127.5 - (slopeV / length) * 127;
          image.data[pixel + 2] = 127.5 + 127 / length;
          image.data[pixel + 3] = 255;
        }
      }
      context.putImageData(image, 0, 0);
    };
    const texture = canvasTexture(size, size, draw, { repeat: true, color: false });
    texture.channel = 1;
    return texture;
  }

  let creaseMap = null;
  const visorMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xdfeef0,
    transparent: true,
    opacity: 0.09,
    roughness: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  /** Create the cloth, skin and helmet material for one person. */
  function createMaterial(kit) {
    creaseMap = creaseMap ?? createCreaseMap();
    return new THREE.MeshStandardMaterial({
      map: canvasTexture(ATLAS_SIZE, ATLAS_SIZE, (context) => drawArtwork(context, kit)),
      normalMap: creaseMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      vertexColors: true,
      roughness: 0.82,
      envMapIntensity: 0.7,
      side: THREE.DoubleSide,
    });
  }

  /* ---------- Blended shapes: each is a function giving the distance from x, y, z to its surface ---------- */

  /** Join two distances with a rounded fillet. */
  function blend(a, b, softness) {
    const overlap = Math.max(softness - Math.abs(a - b), 0) / softness;
    return Math.min(a, b) - overlap * overlap * softness * 0.25;
  }

  /** Keep what two distances share, with a rounded edge. */
  const overlapOf = (a, b, softness) => -blend(-a, -b, softness);

  /** Create a limb between two points, changing evenly in radius. */
  function limb(from, to, startRadius, endRadius = startRadius) {
    const [ax, ay, az] = from.toArray();
    const [bx, by, bz] = to.clone().sub(from).toArray();
    const scale = 1 / Math.max(bx * bx + by * by + bz * bz, 1e-9);
    return (x, y, z) => {
      const px = x - ax;
      const py = y - ay;
      const pz = z - az;
      const t = clamp((px * bx + py * by + pz * bz) * scale, 0, 1);
      const dx = px - bx * t;
      const dy = py - by * t;
      const dz = pz - bz * t;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - startRadius - (endRadius - startRadius) * t;
    };
  }

  /** Create an ellipsoid. */
  const ellipsoid =
    ([cx, cy, cz], [rx, ry, rz]) =>
    (x, y, z) => {
      const px = (x - cx) / rx;
      const py = (y - cy) / ry;
      const pz = (z - cz) / rz;
      const reach = Math.sqrt(px * px + py * py + pz * pz);
      return (
        (reach * (reach - 1)) /
        Math.max(Math.sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2), 1e-6)
      );
    };

  /** Blend several shapes on to a distance already found. */
  function blendOnto(distance, shapes, softness, x, y, z) {
    for (const shape of shapes) distance = blend(distance, shape(x, y, z), softness);
    return distance;
  }

  /** Blend several shapes into one. */
  const union = (shapes, softness) => (x, y, z) => blendOnto(1e3, shapes, softness, x, y, z);

  /** A position and orientation that shapes can be described within. */
  class Frame {
    constructor(position, quaternion) {
      this.position = position;
      this.quaternion = quaternion;
      this.axes = new THREE.Matrix4().makeRotationFromQuaternion(quaternion).elements;
    }

    /** Convert a local point to the figure's space. */
    out(x, y, z) {
      return new THREE.Vector3(x, y, z).applyQuaternion(this.quaternion).add(this.position);
    }

    /** Convert a point in the figure's space to local [x, y, z]. */
    in(x, y, z) {
      return this.inInto(x, y, z, [0, 0, 0]);
    }

    /** Convert as in does, writing into an array that the caller reuses, so that distance functions need not make one. */
    inInto(x, y, z, out) {
      const px = x - this.position.x;
      const py = y - this.position.y;
      const pz = z - this.position.z;
      const m = this.axes;
      out[0] = px * m[0] + py * m[1] + pz * m[2];
      out[1] = px * m[4] + py * m[5] + pz * m[6];
      out[2] = px * m[8] + py * m[9] + pz * m[10];
      return out;
    }

    /** Place a locally described shape. */
    place(shape) {
      const local = [0, 0, 0];
      return (x, y, z) => {
        this.inInto(x, y, z, local);
        return shape(local[0], local[1], local[2]);
      };
    }
  }

  /**
   * Find the direction away from a shape's surface, from its distances at the corners of a small tetrahedron.
   * @param {Function} shape Distance function.
   * @param {number} x Where to look from.
   * @param {number} y Where to look from.
   * @param {number} z Where to look from.
   * @param {number[]} [out] Where to write the direction; a new array if left out.
   * @returns {number[]} The unit direction, or zero where the shape is level.
   */
  function gradient(shape, x, y, z, out = [0, 0, 0]) {
    const e = 0.002;
    const a = shape(x + e, y - e, z - e);
    const b = shape(x - e, y - e, z + e);
    const c = shape(x - e, y + e, z - e);
    const d = shape(x + e, y + e, z + e);
    const slopeX = a - b - c + d;
    const slopeY = c + d - a - b;
    const slopeZ = b + d - a - c;
    const length = Math.hypot(slopeX, slopeY, slopeZ) || 1;
    out[0] = slopeX / length;
    out[1] = slopeY / length;
    out[2] = slopeZ / length;
    return out;
  }

  /** Sample a shape over a grid, leaping across samples known to be far from its surface. */
  function sampleGrid(shape, origin, [nx, ny, nz], cell) {
    const values = new Float32Array(nx * ny * nz);
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        const row = (k * ny + j) * nx;
        for (let i = 0; i < nx;) {
          const distance = shape(origin.x + i * cell, origin.y + j * cell, origin.z + k * cell);
          const end = Math.min(nx, i + Math.max(1, Math.floor((Math.abs(distance) * 0.6) / cell)));
          while (i < end) values[row + i++] = distance;
        }
      }
    }
    return values;
  }

  /** Tell whether a shape's surface passes between the corners of a grid cell, some being inside it and some outside. */
  function isCrossed(values, base, offsets) {
    const isInside = values[base] < 0;
    for (let corner = 1; corner < 8; corner++)
      if (values[base + offsets[corner]] < 0 !== isInside) return true;
    return false;
  }

  /**
   * Join with two triangles the vertices of the four grid cells around an edge that the surface crosses, if all four have one.
   * @param {number[][]} triangles Where to add them.
   * @param {Int32Array} lookup The vertex of each cell, or -1.
   * @param {number} base The last of the four cells.
   * @param {number} s1 Index step back to the cells beside it one way.
   * @param {number} s2 Index step back to the cells beside it the other way.
   * @param {boolean} isInside Whether the edge starts inside the shape, which decides which way the triangles face.
   */
  function joinCells(triangles, lookup, base, s1, s2, isInside) {
    const v0 = lookup[base];
    const v1 = base >= s1 ? lookup[base - s1] : -1;
    const v2 = base >= s1 + s2 ? lookup[base - s1 - s2] : -1;
    const v3 = base >= s2 ? lookup[base - s2] : -1;
    if ((v0 | v1 | v2 | v3) < 0) return;
    if (isInside) triangles.push([v0, v1, v2], [v0, v2, v3]);
    else triangles.push([v3, v2, v1], [v3, v1, v0]);
  }

  /**
   * Turn a shape into a mesh by surface nets, settling each vertex on to the true surface.
   * @param {Function} shape Distance function.
   * @param {THREE.Box3} box Region to search.
   * @param {number} cell Grid spacing in metres, and so roughly the edge length.
   * @returns {{vertices: number[][], normals: number[][], triangles: number[][]}} The mesh.
   */
  function meshShape(shape, box, cell) {
    const origin = box.min;
    const [nx, ny, nz] = box
      .getSize(new THREE.Vector3())
      .toArray()
      .map((size) => Math.ceil(size / cell) + 1);
    const values = sampleGrid(shape, origin, [nx, ny, nz], cell);
    const strides = [1, nx, nx * ny];
    const corners = Array.from({ length: 8 }, (_, c) => [c & 1, (c >> 1) & 1, c >> 2]);
    const edges = corners.flatMap((_, a) =>
      [1, 2, 4].filter((bit) => !(a & bit)).map((bit) => [a, a | bit]),
    );
    const offsets = corners.map(([x, y, z]) => x + y * strides[1] + z * strides[2]);
    const lookup = new Int32Array(values.length).fill(-1);
    const at = new Float32Array(8);
    const vertices = [];
    const triangles = [];
    for (let k = 0; k < nz - 1; k++) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const base = i + j * strides[1] + k * strides[2];
          if (!isCrossed(values, base, offsets)) continue;
          for (let corner = 0; corner < 8; corner++) at[corner] = values[base + offsets[corner]];
          let sumX = 0;
          let sumY = 0;
          let sumZ = 0;
          let crossings = 0;
          for (const [a, b] of edges) {
            if (at[a] < 0 === at[b] < 0) continue;
            const t = at[a] / (at[a] - at[b]);
            sumX += lerp(corners[a][0], corners[b][0], t);
            sumY += lerp(corners[a][1], corners[b][1], t);
            sumZ += lerp(corners[a][2], corners[b][2], t);
            crossings++;
          }
          lookup[base] = vertices.length;
          vertices.push([
            origin.x + (i + sumX / crossings) * cell,
            origin.y + (j + sumY / crossings) * cell,
            origin.z + (k + sumZ / crossings) * cell,
          ]);
          for (let axis = 0; axis < 3; axis++) {
            if (at[0] < 0 === at[1 << axis] < 0) continue;
            const [s1, s2] = [strides[(axis + 1) % 3], strides[(axis + 2) % 3]];
            joinCells(triangles, lookup, base, s1, s2, at[0] < 0);
          }
        }
      }
    }
    const normals = vertices.map((vertex) => settle(shape, vertex, cell));
    return { vertices, normals, triangles };
  }

  const stepDirection = [0, 0, 0];

  /** Move a vertex on to a shape's surface and return the surface normal there. */
  function settle(shape, vertex, cell) {
    const direction = gradient(shape, vertex[0], vertex[1], vertex[2], stepDirection);
    const distance = clamp(shape(vertex[0], vertex[1], vertex[2]), -cell, cell);
    for (let axis = 0; axis < 3; axis++) vertex[axis] -= direction[axis] * distance;
    return gradient(shape, vertex[0], vertex[1], vertex[2]);
  }

  /* ---------- Posing ---------- */

  const vector = (values) => new THREE.Vector3(...values);
  const turned = (axis, degrees) =>
    new THREE.Quaternion().setFromAxisAngle(axis, degrees * DEGREES);

  /** Bend a two-part limb to reach a target, with its middle joint pushed towards a pole direction. */
  function bendLimb(start, target, upper, lower, pole) {
    const reach = target.clone().sub(start);
    const distance = clamp(reach.length(), Math.abs(upper - lower) + 0.02, upper + lower - 0.004);
    reach.normalize();
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const outward = pole.clone().addScaledVector(reach, -pole.dot(reach)).normalize();
    const middle = start
      .clone()
      .addScaledVector(reach, along)
      .addScaledVector(outward, Math.sqrt(Math.max(upper * upper - along * along, 0)));
    return { middle, end: start.clone().addScaledVector(reach, distance) };
  }

  /** Work out the hand's axes at a grip: along the bar, back towards the wrist, and over the knuckles. */
  function gripAxes({ at, bar, isOpen }, shoulder, side) {
    const target = vector(at);
    const along = vector(bar ?? [1, 0, 0]).normalize();
    const back = shoulder
      .clone()
      .sub(target)
      .normalize()
      .addScaledVector(Y_AXIS, isOpen ? -1.4 : 0.15);
    back.addScaledVector(along, -back.dot(along)).normalize();
    const over = new THREE.Vector3().crossVectors(along, back);
    if (over.y * 2 + over.x * side + over.z * 0.2 < 0) over.negate();
    const thumbwards = along
      .clone()
      .multiplyScalar(along.x * -side + along.y * 1.2 + along.z * 0.6 < 0 ? -1 : 1);
    return { target, back, over, thumbwards };
  }

  /**
   * Work out where every joint is.
   * @param {object} pose As given to createPerson.
   * @param {object} shift Movement away from the pose, as given to flex.
   * @param {object} grips Hand axes from the resting pose, so that hands keep hold; worked out afresh if missing.
   * @returns {object} Frames for the torso and head, and joint positions for each arm and leg.
   */
  function solvePose(pose, shift = {}, grips = null) {
    const { pitch = 0, curve = 0, twist = 0, sway = 0, look = [0, 0], hunch = 0 } = pose;
    const {
      pitch: flexPitch = 0,
      roll = 0,
      twist: flexTwist = 0,
      drop = 0,
      look: glance = [0, 0],
      level = 0,
    } = shift;
    const chestPitch = pitch + curve + flexPitch;
    const lean = (share, tilt) =>
      turned(Z_AXIS, -(sway + roll) * share)
        .multiply(turned(Y_AXIS, (twist + flexTwist) * share))
        .multiply(turned(X_AXIS, tilt));
    const pelvis = new Frame(
      new THREE.Vector3(0, -drop, 0),
      lean(0.35, pitch * 0.7 + flexPitch * 0.5),
    );
    const chest = new Frame(pelvis.out(0, BODY.waist, 0), lean(1, chestPitch));
    const neckBase = chest.out(0, BODY.neckRise, -0.012);
    const neckTilt = lean(0.8, chestPitch * 0.62);
    const headTurn = turned(Z_AXIS, -level)
      .multiply(turned(Y_AXIS, look[0] + glance[0]))
      .multiply(turned(X_AXIS, -look[1] - glance[1]));
    const head = new Frame(
      new THREE.Vector3(0, BODY.neck, 0.022).applyQuaternion(neckTilt).add(neckBase),
      headTurn,
    );
    const arms = {};
    const legs = {};
    for (const [name, side] of Object.entries(SIDES)) {
      const hand = pose.hands[name];
      const foot = pose.feet[name];
      const shoulder = chest.out(
        side * (BODY.shoulderSpread - hunch * 0.25),
        BODY.shoulderRise + hunch * 0.5,
        hunch - 0.005,
      );
      const grip = grips ? grips[name] : gripAxes(hand, shoulder, side);
      const target = shift.hands?.[name] ? vector(shift.hands[name]) : grip.target;
      const wrist = target
        .clone()
        .addScaledVector(grip.back, hand.isOpen ? 0.02 : 0.082)
        .addScaledVector(grip.over, hand.isOpen ? 0 : 0.018);
      const elbowPole = vector(hand.elbow ?? [side * 0.75, -0.75, -0.35]);
      const arm = bendLimb(shoulder, wrist, BODY.upperArm, BODY.foreArm, elbowPole);
      arms[name] = { shoulder, elbow: arm.middle, wrist: arm.end, grip };
      const hip = pelvis.out(side * BODY.hipSpread, 0, 0);
      const leg = bendLimb(
        hip,
        vector(foot.at),
        BODY.thigh,
        BODY.shin,
        vector(foot.knee ?? [side * 0.35, 0.15, 1]),
      );
      legs[name] = { hip, knee: leg.middle, ankle: leg.end };
    }
    return { pelvis, chest, head, neckBase, arms, legs };
  }

  /* ---------- Sculpting ---------- */

  /** List the parts of the drysuit, each with the bone that moves it. */
  function suitParts({ pelvis, chest, arms, legs }) {
    const parts = [
      { bone: "pelvis", shape: pelvis.place(ellipsoid([0, 0.0, -0.025], [0.185, 0.135, 0.15])) },
      { bone: "pelvis", shape: pelvis.place(ellipsoid([0, 0.1, 0.012], [0.18, 0.15, 0.14])) },
      { bone: "chest", shape: chest.place(ellipsoid([0, 0.17, 0.002], [0.19, 0.21, 0.138])) },
      {
        bone: "chest",
        shape: limb(chest.out(-0.12, 0.295, -0.012), chest.out(0.12, 0.295, -0.012), 0.086),
      },
    ];
    for (const [name, side] of Object.entries(SIDES)) {
      const { shoulder, elbow, wrist } = arms[name];
      const { hip, knee, ankle } = legs[name];
      parts.push(
        {
          bone: "chest",
          shape: limb(
            chest.out(side * 0.03, 0.385, -0.03),
            chest.out(side * 0.14, 0.325, -0.015),
            0.056,
            0.07,
          ),
        },
        { bone: `${name}UpperArm`, shape: limb(shoulder, elbow, 0.083, 0.063) },
        {
          bone: `${name}ForeArm`,
          shape: limb(elbow, elbow.clone().lerp(wrist, 0.35), 0.063, 0.066),
        },
        {
          bone: `${name}ForeArm`,
          shape: limb(
            elbow.clone().lerp(wrist, 0.35),
            elbow.clone().lerp(wrist, 0.8),
            0.066,
            0.049,
          ),
        },
        { bone: `${name}Thigh`, shape: limb(hip, knee, 0.108, 0.08) },
        { bone: `${name}Shin`, shape: limb(knee, knee.clone().lerp(ankle, 0.72), 0.08, 0.064) },
      );
    }
    return parts;
  }

  /** Create the depth of cloth folds: rucks gathered at the joints and waist, over a gentle all-round unevenness. */
  function foldDepth({ chest, arms, legs }) {
    const gathers = [
      {
        centre: chest.out(0, -0.02, 0),
        along: chest.out(0, 1, 0).sub(chest.position),
        spread: 0.17,
        depth: 0.007,
      },
    ];
    for (const name of Object.keys(SIDES)) {
      const { shoulder, elbow, wrist } = arms[name];
      const { hip, knee, ankle } = legs[name];
      gathers.push(
        {
          centre: elbow,
          along: wrist.clone().sub(shoulder).normalize(),
          spread: 0.12,
          depth: 0.0095,
        },
        {
          centre: elbow.clone().lerp(wrist, 0.75),
          along: wrist.clone().sub(elbow).normalize(),
          spread: 0.08,
          depth: 0.006,
        },
        {
          centre: shoulder.clone().lerp(elbow, 0.3),
          along: elbow.clone().sub(shoulder).normalize(),
          spread: 0.11,
          depth: 0.006,
        },
        { centre: knee, along: ankle.clone().sub(hip).normalize(), spread: 0.14, depth: 0.009 },
        { centre: hip, along: knee.clone().sub(hip).normalize(), spread: 0.16, depth: 0.008 },
      );
    }
    return (x, y, z) => {
      let depth =
        0.0035 * Math.sin(29 * x + 17 * y + 2 * Math.sin(23 * z)) * Math.sin(26 * z - 19 * y + 1.3);
      gathers.forEach(({ centre, along, spread, depth: size }, i) => {
        const px = x - centre.x;
        const py = y - centre.y;
        const pz = z - centre.z;
        const near = Math.exp(-(px * px + py * py + pz * pz) / (spread * spread));
        if (near > 0.03)
          depth +=
            near *
            size *
            Math.sin(
              (px * along.x + py * along.y + pz * along.z) * 74 +
                1.6 * Math.sin((px - py + pz) * 21 + i) +
                i * 1.9,
            );
      });
      return depth;
    };
  }

  /** Create the lifejacket: a padded layer over the torso with armholes, an open neck and a thick collar. */
  function vestShape(torso, { chest, arms }) {
    const armholes = Object.keys(SIDES).map((name) =>
      limb(
        arms[name].shoulder.clone().lerp(chest.position, -0.04),
        arms[name].shoulder.clone().lerp(arms[name].elbow, 0.6),
        0.093,
        0.105,
      ),
    );
    const collarPoints = [
      [-0.105, 0.24, 0.13],
      [-0.112, 0.335, 0.07],
      [-0.1, 0.405, -0.01],
      [-0.055, 0.425, -0.078],
      [0.055, 0.425, -0.078],
      [0.1, 0.405, -0.01],
      [0.112, 0.335, 0.07],
      [0.105, 0.24, 0.13],
    ].map((p) => vector(p));
    const collar = union(
      collarPoints.slice(1).map((point, i) => limb(collarPoints[i], point, 0.034)),
      0.02,
    );
    const local = [0, 0, 0];
    return (x, y, z) => {
      const [cx, cy, cz] = chest.inInto(x, y, z, local);
      const front = smoothstep(-0.02, 0.07, cz);
      const pouch =
        front * Math.exp(-(((Math.abs(cx) - 0.105) / 0.075) ** 2) - ((cy - 0.05) / 0.12) ** 2);
      const body = torso(x, y, z);
      if (body > 0.2) return body - 0.1;
      const padded = body - (0.02 + front * 0.014 + pouch * 0.034);
      const height = Math.max(-0.075 - cy, cy - 0.37);
      const opening = front > 0.1 ? 0.002 + 0.085 * smoothstep(0.1, 0.33, cy) - Math.abs(cx) : -1;
      let distance = overlapOf(padded, height, 0.03);
      distance = overlapOf(distance, opening, 0.022);
      for (const armhole of armholes) distance = overlapOf(distance, -armhole(x, y, z), 0.022);
      return blend(distance, collar(cx, cy, cz), 0.035);
    };
  }

  /** Create a hand wrapped round a bar, or held open. */
  function handShape({ wrist, grip: { target, back, over, thumbwards } }, isOpen) {
    const around = (degrees, along, reach = 0.031) =>
      target
        .clone()
        .addScaledVector(back, Math.cos(degrees * DEGREES) * reach)
        .addScaledVector(over, Math.sin(degrees * DEGREES) * reach)
        .addScaledVector(thumbwards, along);
    const flat = (forward, along, height = 0) =>
      target
        .clone()
        .addScaledVector(back, -forward)
        .addScaledVector(thumbwards, along)
        .addScaledVector(over, height);
    const palm = [];
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const along = (i - 1.5) * 0.0215;
      const path = isOpen
        ? [
            flat(0.075, along),
            flat(0.115, along * 1.15),
            flat(0.16 - Math.abs(i - 1.8) * 0.008, along * 1.25),
          ]
        : [75, 140, 205, 265].map((degrees) => around(degrees, along));
      palm.push(
        limb(wrist.clone().addScaledVector(thumbwards, along * 0.55), path[0], 0.021, 0.016),
      );
      for (let joint = 1; joint < path.length; joint++)
        fingers.push(limb(path[joint - 1], path[joint], 0.0125, 0.0115));
    }
    const thumb = isOpen
      ? [flat(0.01, 0.025), flat(0.045, 0.055), flat(0.075, 0.07)]
      : [around(20, 0.036, 0.034), around(-45, 0.044), around(-120, 0.03)];
    for (let joint = 1; joint < thumb.length; joint++)
      fingers.push(limb(thumb[joint - 1], thumb[joint], 0.0145, 0.0125));
    const [palmShape, fingerShape] = [union(palm, 0.02), union(fingers, 0.004)];
    return (x, y, z) => blend(palmShape(x, y, z), fingerShape(x, y, z), 0.012);
  }

  /** Create a boot from mid-shin to toe, with its frame and the height of its sole. */
  function bootShape({ knee, ankle }, toes) {
    const shin = ankle.clone().sub(knee).normalize();
    const forward = vector(toes ?? [0, 0, 1]).normalize();
    const up = shin.clone().negate();
    up.addScaledVector(forward, -up.dot(forward)).normalize();
    const across = new THREE.Vector3().crossVectors(up, forward);
    const frame = new Frame(
      ankle,
      new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(across, up, forward),
      ),
    );
    const foot = union(
      [
        ellipsoid([0, -0.052, 0.075], [0.052, 0.05, 0.125]),
        ellipsoid([0, -0.045, -0.02], [0.044, 0.055, 0.06]),
      ],
      0.03,
    );
    const leg = limb(knee.clone().lerp(ankle, 0.52), ankle, 0.083, 0.056);
    const local = [0, 0, 0];
    const shape = (x, y, z) => {
      frame.inInto(x, y, z, local);
      const cut = -0.04 - Math.hypot(local[0], local[1], local[2]) + 1;
      return blend(
        leg(x, y, z),
        overlapOf(foot(local[0], local[1], local[2]), Math.min(-local[1] - 0.09, cut), 0.012),
        0.035,
      );
    };
    return { shape, frame };
  }

  /** Create a head: skull, jaw, brow, nose, lips, eyes and ears, in its own frame. */
  function headShape() {
    const mirrored = (build) => [build(1), build(-1)];
    const point = (x, y, z) => new THREE.Vector3(x, y, z);
    const mass = union(
      [
        ellipsoid([0, 0.03, -0.014], [0.078, 0.098, 0.097]),
        ellipsoid([0, -0.035, 0.022], [0.062, 0.085, 0.06]),
        ...mirrored((side) =>
          limb(point(side * 0.055, -0.05, -0.005), point(side * 0.018, -0.1, 0.052), 0.02, 0.019),
        ),
        ...mirrored((side) =>
          limb(point(side * 0.046, -0.014, 0.05), point(side * 0.05, -0.02, 0.035), 0.021),
        ),
        ...mirrored((side) =>
          limb(point(side * 0.012, 0.027, 0.074), point(side * 0.045, 0.028, 0.06), 0.0145),
        ),
      ],
      0.03,
    );
    const features = union(
      [
        limb(point(0, 0.018, 0.081), point(0, -0.027, 0.1), 0.0075, 0.0115),
        ...mirrored((side) => ellipsoid([side * 0.0105, -0.032, 0.088], [0.0085, 0.0075, 0.011])),
        limb(point(-0.015, -0.058, 0.0752), point(0.015, -0.058, 0.0752), 0.0065),
        limb(point(-0.011, -0.069, 0.0742), point(0.011, -0.069, 0.0742), 0.0075),
        ...mirrored((side) => ellipsoid([side * 0.081, -0.005, -0.012], [0.01, 0.034, 0.02])),
      ],
      0.008,
    );
    const sockets = mirrored((side) =>
      ellipsoid([side * 0.032, 0.006, 0.1], [0.021, 0.014, 0.027]),
    );
    const eyes = mirrored((side) =>
      ellipsoid([side * 0.0315, 0.0065, 0.0655], [0.0135, 0.0105, 0.0125]),
    );
    return (x, y, z) => {
      let distance = mass(x, y, z);
      for (const socket of sockets) distance = overlapOf(distance, -socket(x, y, z), 0.014);
      distance = blend(distance, features(x, y, z), 0.013);
      for (const eye of eyes) distance = Math.min(distance, eye(x, y, z));
      return distance;
    };
  }

  /** Thickness of short hair over the crown, sides and back of the head, for people without a helmet. */
  const hairThickness = (x, y, z) =>
    0.011 *
    smoothstep(
      -0.006,
      0.006,
      y - lerp(0.058, -0.055, smoothstep(0.045, -0.05, z)) + 0.5 * Math.max(0, Math.abs(x) - 0.06),
    );

  const HELMET_CENTRE = [0, 0.036, -0.014];
  const HELMET_RADII = [0.121, 0.13, 0.15];

  /** Position on the helmet, given a turn from the front and an angle down from the crown, in degrees. */
  const helmetPoint = (turn, down, grow = 0) => {
    const ring = Math.sin(down * DEGREES);
    return [
      Math.sin(turn * DEGREES) * ring,
      Math.cos(down * DEGREES),
      Math.cos(turn * DEGREES) * ring,
    ].map((value, axis) => HELMET_CENTRE[axis] + value * (HELMET_RADII[axis] + grow));
  };

  /** How far down the helmet reaches: above the brow in front, arched over the ears, low at the nape. */
  function helmetRim(turn) {
    const front = Math.cos(turn * DEGREES);
    return front > 0 ? lerp(97, 86, front) : lerp(97, 114, -front);
  }

  /** Build a grid of triangles from a function of u and v, each running 0 to 1. */
  function sheet(uSteps, vSteps, pointAt) {
    const geometry = new THREE.PlaneGeometry(1, 1, uSteps, vSteps);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, ...pointAt(uv.getX(i), uv.getY(i)));
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Build the helmet, its trim and chin strap, as [geometry, colour, artwork] in the head's frame. */
  function helmetParts({ helmet }) {
    const patch = (from, to, top, bottom, grow, steps = [4, 4]) =>
      sheet(...steps, (u, v) =>
        helmetPoint(
          lerp(from, to, u),
          lerp(bottom(lerp(from, to, u)), top(lerp(from, to, u)), v),
          grow,
        ),
      );
    const always = (value) => () => value;
    const curveThrough = (points, isClosed = false) =>
      new THREE.CatmullRomCurve3(points.map(vector), isClosed);
    const rim = curveThrough(
      Array.from({ length: 20 }, (_, i) => helmetPoint(i * 18, helmetRim(i * 18), 0.001)),
      true,
    );
    const shell = patch(0, 360, always(0.5), helmetRim, 0, [22, 8]);
    smoothHelmetNormals(shell);
    const parts = [
      [shell, helmet],
      [new THREE.TubeGeometry(rim, 26, 0.005, 4, true), 0x17181b],
      [
        patch(
          74,
          286,
          (turn) => helmetRim(turn) + 3 - 27 * smoothstep(0, 32, 106 - Math.abs(turn - 180)),
          (turn) => helmetRim(turn) + 5,
          0.006,
          [14, 2],
        ),
        0x1b1d20,
      ],
      [patch(-9, 9, always(28), always(66), 0.003, [2, 5]), 0xb7bfc3],
      [patch(171, 189, always(22), always(52), 0.003, [2, 5]), 0xb7bfc3],
      [
        new THREE.TubeGeometry(
          curveThrough([
            [-0.088, 0.01, 0.02],
            [-0.076, -0.055, 0.032],
            [-0.045, -0.108, 0.05],
            [0, -0.128, 0.062],
            [0.045, -0.108, 0.05],
            [0.076, -0.055, 0.032],
            [0.088, 0.01, 0.02],
          ]),
          16,
          0.0065,
          4,
        ),
        0x141518,
      ],
    ];
    for (const side of [1, -1]) {
      parts.push(
        [
          new THREE.TubeGeometry(
            curveThrough([
              [side * 0.092, 0, -0.055],
              [side * 0.08, -0.05, 0.025],
            ]),
            2,
            0.0055,
            4,
          ),
          0x141518,
        ],
        [
          new THREE.SphereGeometry(1, 8, 6)
            .scale(0.013, 0.02, 0.026)
            .translate(side * 0.124, 0.05, -0.03),
          0x2a2d31,
        ],
        [
          patch(
            side * 30,
            side * 64,
            (turn) => helmetRim(turn) - 5 - (Math.abs(turn) - 30) * 0.4,
            (turn) => helmetRim(turn) - 3,
            0.003,
            [4, 1],
          ),
          0xc3cacd,
        ],
        [
          sheet(4, 2, (u, v) => helmetPoint(side * 118 + lerp(-19, 19, u), lerp(64, 50, v), 0.003)),
          helmet,
          "helmet",
        ],
      );
    }
    return parts;
  }

  /** Give the helmet shell the exact normals of the ellipsoid it follows, hiding its join. */
  function smoothHelmetNormals(geometry) {
    const { position, normal } = geometry.attributes;
    const direction = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      direction
        .fromBufferAttribute(position, i)
        .sub(vector(HELMET_CENTRE))
        .divide(vector(HELMET_RADII))
        .divide(vector(HELMET_RADII))
        .normalize();
      normal.setXYZ(i, direction.x, direction.y, direction.z);
    }
  }

  /** Build the short clear visor that stands off from the brow. */
  const visorGeometry = () =>
    sheet(14, 2, (u, v) => {
      const turn = lerp(-66, 66, u) * DEGREES;
      return [
        Math.sin(turn) * 0.127,
        lerp(-0.012 + 0.03 * (1 - Math.cos(turn)), 0.062, v),
        -0.014 + Math.cos(turn) * lerp(0.17, 0.153, v),
      ];
    });

  /* ---------- Assembly ---------- */

  const BONES = [
    "pelvis",
    "chest",
    "head",
    ...Object.keys(SIDES).flatMap((name) =>
      ["UpperArm", "ForeArm", "Hand", "Thigh", "Shin"].map((part) => name + part),
    ),
  ];

  /** For each bone, itself and those it meets at a joint. */
  const JOINED_BONES = new Map(BONES.map((bone) => [bone, new Set([bone])]));
  for (const chain of [
    ["pelvis", "chest", "head"],
    ...Object.keys(SIDES).flatMap((name) => [
      ["chest", `${name}UpperArm`, `${name}ForeArm`],
      ["pelvis", `${name}Thigh`, `${name}Shin`],
    ]),
  ])
    for (let i = 1; i < chain.length; i++) {
      JOINED_BONES.get(chain[i - 1]).add(chain[i]);
      JOINED_BONES.get(chain[i]).add(chain[i - 1]);
    }

  /** Whether two bones meet at a joint, so that skin near one may follow the other. */
  const areJoined = (a, b) => JOINED_BONES.get(a).has(b);

  /** Collect vertices from every part of a figure into one skinned geometry. */
  function createCollector() {
    const data = {
      position: [],
      normal: [],
      uv: [],
      uv1: [],
      color: [],
      skinIndex: [],
      skinWeight: [],
    };
    const index = [];
    const tint = new THREE.Color();

    /** Add a vertex and return its number. Influences are [bone name, weight] pairs, at most four. */
    function addVertex(
      point,
      normal,
      { color, shade = 1, uv = PLAIN_UV, isCloth = false, influences },
    ) {
      tint.set(color).multiplyScalar(shade);
      data.position.push(...point);
      data.normal.push(...normal);
      data.uv.push(...uv);
      data.uv1.push(
        ...(isCloth
          ? [(point[0] + point[2] * 0.7) * 1.6, (point[1] + point[2] * 0.45) * 1.6]
          : [0, 0]),
      );
      data.color.push(tint.r, tint.g, tint.b);
      const total = influences.reduce((sum, [, weight]) => sum + weight, 0);
      for (let i = 0; i < 4; i++) {
        data.skinIndex.push(influences[i] ? BONES.indexOf(influences[i][0]) : 0);
        data.skinWeight.push(influences[i] ? influences[i][1] / total : 0);
      }
      return data.position.length / 3 - 1;
    }

    /**
     * Add a sculpted mesh, leaving out hidden triangles. Each vertex is described by a function of its point and normal,
     * plus a variant if the function has a variantOf that sorts triangles by their normals and points into 0 or 1.
     */
    function addMesh({ vertices, normals, triangles }, describe, isHidden = () => false) {
      const hidden = vertices.map((vertex) => isHidden(...vertex));
      const numbers = new Map();
      const numberOf = (vertex, variant) => {
        const key = vertex * 2 + variant;
        if (!numbers.has(key))
          numbers.set(
            key,
            addVertex(
              vertices[vertex],
              normals[vertex],
              describe(vertices[vertex], normals[vertex], variant),
            ),
          );
        return numbers.get(key);
      };
      for (const triangle of triangles) {
        if (triangle.every((vertex) => hidden[vertex])) continue;
        const variant = describe.variantOf
          ? describe.variantOf(
              triangle.map((vertex) => normals[vertex]),
              triangle.map((vertex) => vertices[vertex]),
            )
          : 0;
        index.push(...triangle.map((vertex) => numberOf(vertex, variant)));
      }
    }

    /** Add an ordinary geometry described in a frame, moved by one bone. */
    function addGeometry(geometry, frame, details) {
      const { position, normal, uv } = geometry.attributes;
      const numbers = [];
      for (let i = 0; i < position.count; i++) {
        const point = frame.out(position.getX(i), position.getY(i), position.getZ(i)).toArray();
        const direction = new THREE.Vector3()
          .fromBufferAttribute(normal, i)
          .applyQuaternion(frame.quaternion)
          .toArray();
        const art = details.art && {
          uv: artworkUv(details.art, [0.5, 0, 1], uv.getX(i) - 0.5, uv.getY(i)),
        };
        numbers.push(addVertex(point, direction, { ...details, ...art }));
      }
      index.push(...Array.from(geometry.index.array, (vertex) => numbers[vertex]));
    }

    /** Finish the geometry. */
    function finish() {
      const geometry = new THREE.BufferGeometry();
      for (const [name, values] of Object.entries(data)) {
        const size = name.startsWith("uv") ? 2 : name.startsWith("skin") ? 4 : 3;
        geometry.setAttribute(
          name,
          name === "skinIndex"
            ? new THREE.Uint16BufferAttribute(values, size)
            : new THREE.Float32BufferAttribute(values, size),
        );
      }
      geometry.setIndex(index);
      return geometry;
    }

    return { addMesh, addGeometry, finish };
  }

  /** Make a box around some points. */
  const boxAround = (points, padding) =>
    new THREE.Box3().setFromPoints(points).expandByScalar(padding);

  /** Sculpt a whole figure in its resting pose. */
  function sculpt(pose, kit, rest) {
    const collector = createCollector();
    const { chest, head, neckBase, arms, legs } = rest;
    const parts = suitParts(rest);
    const isTorso = ({ bone }) => bone === "pelvis" || bone === "chest";
    const shapesOf = (isWanted) => parts.filter(isWanted).map(({ shape }) => shape);
    const torso = union(shapesOf(isTorso), 0.05);
    const armShapes = shapesOf(({ bone }) => bone.endsWith("Arm"));
    const legShapes = shapesOf(({ bone }) => /Thigh|Shin/.test(bone));
    const folds = foldDepth(rest);

    /** The drysuit: limbs grow smoothly out of the torso, but arms and legs do not melt together. */
    const suit = (x, y, z) => {
      const body = torso(x, y, z);
      const smooth = Math.min(
        blendOnto(body, armShapes, 0.045, x, y, z),
        blendOnto(body, legShapes, 0.045, x, y, z),
      );
      return smooth > 0.1 ? smooth : smooth - folds(x, y, z);
    };
    const vest = kit.lifejacket ? vestShape(torso, rest) : () => 1;
    const helmet =
      kit.helmet === null ? () => 1 : head.place(ellipsoid(HELMET_CENTRE, HELMET_RADII));
    const neck = limb(
      neckBase.clone().addScaledVector(Y_AXIS, -0.03),
      head.out(0, -0.075, -0.018),
      0.07,
      0.062,
    );
    const everything = (x, y, z) =>
      Math.min(suit(x, y, z), vest(x, y, z), helmet(x, y, z), neck(x, y, z));

    /** Darken places that other parts of the figure crowd in on. */
    const shelter = ([x, y, z], [nx, ny, nz], reach = 0.07) =>
      lerp(
        0.42,
        1,
        clamp(everything(x + nx * reach, y + ny * reach, z + nz * reach) / reach, 0, 1),
      ) * lerp(0.82, 1, ny * 0.5 + 0.5);

    /** Share a vertex between the bones whose parts lie nearest. */
    const influencesFrom =
      (candidates) =>
      ([x, y, z]) => {
        const nearest = new Map();
        for (const { bone, shape } of candidates)
          nearest.set(bone, Math.min(shape(x, y, z), nearest.get(bone) ?? Infinity));
        const closest = Math.min(...nearest.values());
        const [owner] = [...nearest].find(([, distance]) => distance === closest);
        return [...nearest]
          .filter(([bone]) => areJoined(owner, bone))
          .map(([bone, distance]) => [bone, Math.exp((closest - distance) / 0.028)])
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4);
      };

    const suitInfluences = influencesFrom(parts);
    const joints = [
      ...Object.values(arms).flatMap(({ shoulder, elbow, wrist }) => [shoulder, elbow, wrist]),
      ...Object.values(legs).flatMap(({ hip, knee, ankle }) => [hip, knee, ankle]),
      chest.out(0, 0.4, 0),
    ];
    collector.addMesh(
      meshShape(suit, boxAround(joints, 0.19), 0.039),
      (point, normal) => ({
        color: kit.suit,
        shade: shelter(point, normal) * clamp(1 + folds(...point) * 26, 0.62, 1.12),
        isCloth: true,
        influences: suitInfluences(point),
      }),
      (x, y, z) => vest(x, y, z) < -0.008,
    );

    if (kit.lifejacket)
      addVest(
        collector,
        vest,
        rest,
        shelter,
        influencesFrom(parts.filter(isTorso)),
        (x, y, z) => suit(x, y, z) < -0.006,
      );

    for (const name of Object.keys(SIDES)) {
      const { elbow, wrist, grip } = arms[name];
      const hand = handShape(arms[name], pose.hands[name].isOpen);
      const cuff = limb(elbow.clone().lerp(wrist, 0.8), wrist, 0.037, 0.035);
      const glove = (x, y, z) => blend(hand(x, y, z), cuff(x, y, z), 0.015);
      const reach = [
        elbow.clone().lerp(wrist, 0.8),
        grip.target.clone().addScaledVector(grip.back, pose.hands[name].isOpen ? -0.12 : 0),
      ];
      const gloveMesh = meshShape(
        glove,
        boxAround(reach, 0.075),
        pose.hands[name].isOpen ? 0.0125 : 0.0178,
      );
      collector.addMesh(
        gloveMesh,
        (point, normal) => ({
          color: kit.gloves,
          shade: lerp(0.7, 1.15, normal[1] * 0.5 + 0.5),
          influences: [[`${name}Hand`, 1]],
        }),
        (x, y, z) => suit(x, y, z) < -0.01,
      );

      const { knee, ankle } = legs[name];
      const { shape: boot, frame } = bootShape(legs[name], pose.feet[name].toes);
      const bootMesh = meshShape(
        boot,
        boxAround([knee.clone().lerp(ankle, 0.42), ankle, frame.out(0, -0.05, 0.13)], 0.1),
        0.028,
      );
      const bootColor = (point) => (frame.in(...point)[1] < -0.072 ? 0x1b1c1e : kit.boots);
      collector.addMesh(
        bootMesh,
        (point, normal) => ({
          color: bootColor(point),
          shade: shelter(point, normal, 0.05),
          influences: [[`${name}Shin`, 1]],
        }),
        (x, y, z) => suit(x, y, z) < -0.008,
      );
    }

    const neckMesh = meshShape(neck, boxAround([neckBase, head.position], 0.1), 0.028);
    const neckInfluences = influencesFrom([
      { bone: "chest", shape: limb(chest.position, neckBase, 0.05) },
      { bone: "head", shape: head.place(ellipsoid([0, 0, 0], [0.09, 0.09, 0.09])) },
    ]);
    collector.addMesh(neckMesh, (point) => ({
      color: 0x1d1f22,
      isCloth: true,
      influences: neckInfluences(point),
    }));

    const skull = headShape();
    const hairDepth = kit.helmet === null ? hairThickness : () => 0;
    const face = (x, y, z) => skull(x, y, z) - hairDepth(x, y, z);
    const faceMesh = meshShape(head.place(face), boxAround([head.out(0, -0.03, 0)], 0.15), 0.0132);
    const isHair = (x, y, z) => hairDepth(x, y, z) > 0.004 || (y > -0.05 && z < -0.03);
    const describeFace = (point, normal, isPlain) => {
      const [x, y, z] = head.in(...point);
      const shade = shelter(point, normal, 0.05);
      const influences = [["head", 1]];
      if (isPlain) return { color: isHair(x, y, z) ? kit.hair : kit.skin, shade, influences };
      return { color: 0xffffff, shade, uv: artworkUv("face", FACE_EXTENT, x, y), influences };
    };
    describeFace.variantOf = (_, points) =>
      Number(
        points.map((point) => head.in(...point)).some(([x, y, z]) => z < 0 || isHair(x, y, z)),
      );
    collector.addMesh(
      faceMesh,
      describeFace,
      (x, y, z) => helmet(x, y, z) < -0.006 && head.in(x, y, z)[1] > 0.035,
    );
    if (kit.helmet !== null)
      for (const [geometry, color, art] of helmetParts(kit))
        collector.addGeometry(geometry, head, { color, art, influences: [["head", 1]] });
    return collector.finish();
  }

  /** Add the lifejacket, projecting its artwork on to the front and back. */
  function addVest(collector, vest, { pelvis, chest }, shelter, influencesAt, isHidden) {
    const box = boxAround(
      [pelvis.position, chest.out(0.12, 0.38, 0), chest.out(-0.12, 0.38, 0), chest.out(0, 0, 0.1)],
      0.18,
    );
    const describe = (point, normal, isBack) => {
      const [x, y] = chest.in(...point);
      const uv = isBack
        ? artworkUv("vestBack", VEST_EXTENT, -x, y - 0.23)
        : artworkUv("vestFront", VEST_EXTENT, x, y - 0.23);
      return {
        color: 0xffffff,
        shade: shelter(point, normal),
        uv,
        isCloth: true,
        influences: influencesAt(point),
      };
    };
    const forward = Z_AXIS.clone().applyQuaternion(chest.quaternion);
    describe.variantOf = (normals) =>
      normals.reduce((sum, normal) => sum + vector(normal).dot(forward), 0) < 0 ? 1 : 0;
    collector.addMesh(meshShape(vest, box, 0.029), describe, isHidden);
  }

  /** Work out where each bone sits and which way it points for a solved pose. */
  function bonePlacements({ pelvis, chest, head, arms, legs }) {
    const placements = { pelvis, chest, head };
    const segment = (name, from, to) =>
      (placements[name] = { position: from, direction: to.clone().sub(from).normalize() });
    for (const name of Object.keys(SIDES)) {
      const { shoulder, elbow, wrist } = arms[name];
      const { hip, knee, ankle } = legs[name];
      segment(`${name}UpperArm`, shoulder, elbow);
      segment(`${name}ForeArm`, elbow, wrist);
      segment(`${name}Hand`, wrist, wrist.clone().add(wrist).sub(elbow));
      segment(`${name}Thigh`, hip, knee);
      segment(`${name}Shin`, knee, ankle);
    }
    return placements;
  }

  /**
   * Create a person in lifeboat kit. They are sculpted in the pose given and can then flex around it.
   *
   * The figure faces +Z with +X to their left and +Y up. The origin is midway between the hip joints: about 0.09 above a
   * seat, and 0.92 above the ground in the standing pose. All positions are in metres in this space, angles in degrees.
   * Each figure is two draw calls and about 10k triangles.
   *
   * @param {object} options
   * @param {object} options.pose Start from people.POSES.seatedAtWheel or people.POSES.standing, or give:
   *   pitch: forward lean of the torso; curve: extra lean of the upper back; twist: turn of the shoulders to their left;
   *   sway: lean to their left; hunch: metres the shoulders come forward (0 to 0.05); look: [turn to their left, tilt up] of
   *   the head, which is otherwise level and faces +Z whatever the torso does;
   *   hands: { left, right }, each { at: centre of the grip, bar: direction of the bar held, elbow: direction to push the
   *   elbow, isOpen: true for a flat hand (for waving) instead of a fist };
   *   feet: { left, right }, each { at: ankle position (0.095 above the sole), knee: direction to push the knee, toes:
   *   direction of the foot }. Arms reach about 0.6 from the shoulder and legs 0.85 from the hip.
   * @param {object} [options.kit] Overrides for suit, boots, gloves and helmet colours (helmet null for bare-headed),
   *   lifejacket (a CSS colour or null), hasVisor, skin and hair (CSS #rrggbb colours), facialHair ("beard", "stubble" or null).
   * @returns {{person: THREE.Group, head: THREE.Bone, flex: Function}} The group to place in the scene, the head bone (attach
   *   things to it, but turn it with flex), and flex(shift), which moves the body while the hands and feet keep hold. The
   *   shift may have: pitch, roll (to their left) and twist of the torso; drop: metres to sink on bent knees; look: extra
   *   [turn, tilt up] for the head; level: head tilt to their left; hands: { left, right } new grip positions, for
   *   steering or waving (sculpt the figure with the arm where it spends most time; the hand keeps its shape). Anything left out returns to the resting pose.
   */
  function createPerson({ pose, kit: kitOptions = {} }) {
    const kit = { ...DEFAULT_KIT, ...kitOptions };
    const rest = solvePose(pose);
    const grips = Object.fromEntries(
      Object.entries(rest.arms).map(([name, { grip }]) => [name, grip]),
    );
    const restPlacements = bonePlacements(rest);
    const person = new THREE.Group();
    const bones = BONES.map((name) => {
      const bone = new THREE.Bone();
      bone.name = name;
      bone.position.copy(restPlacements[name].position);
      person.add(bone);
      return bone;
    });
    const mesh = new THREE.SkinnedMesh(sculpt(pose, kit, rest), createMaterial(kit));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.35);
    person.add(mesh);
    person.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
    const head = bones[BONES.indexOf("head")];
    if (kit.hasVisor && kit.helmet !== null)
      head.add(
        new THREE.Mesh(visorGeometry().applyQuaternion(rest.head.quaternion), visorMaterial),
      );

    /** Move the body away from its resting pose; see createPerson. */
    function flex(shift = {}) {
      const placements = bonePlacements(solvePose(pose, shift, grips));
      bones.forEach((bone) => {
        const { position, direction, quaternion } = placements[bone.name];
        const resting = restPlacements[bone.name];
        bone.position.copy(position);
        if (direction) bone.quaternion.setFromUnitVectors(resting.direction, direction);
        else bone.quaternion.copy(quaternion).multiply(resting.quaternion.clone().invert());
      });
    }

    return { person, head, flex };
  }

  return { createPerson, POSES, ANKLE_HEIGHT };
})();
