/* Wildlife models: swans, mallards, herons and a seal, sculpted from blended shapes and posed on the graphics card. */
WeirPool.createWildlifeModels = () => {
  const { WAVES } = WeirPool.world;
  const { clamp, lerp, smoothstep } = WeirPool.util;

  /** How the vertex shader moves each part of an animal. */
  const PART = { body: 0, neck: 1, head: 2, foldedWing: 3, openWing: 4, leg: 5 };
  /** Share of the picture's height a bird must fill to be drawn in full detail, a little less to stay so. */
  const FULL_DETAIL = { from: 0.055, until: 0.045 };
  const MAX_RIPPLES = 220;
  const DISTANT_FINENESS = 0.42;
  const RAY_STEPS = 48;
  const RAY_REFINEMENTS = 10;

  /* ---------- Shapes, as distances in metres that are negative inside ---------- */

  /** Describe an ellipsoid, optionally tilted nose up about the X axis by some radians. */
  function ellipsoid([cx, cy, cz], [rx, ry, rz], tilt = 0) {
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
    return (x, y, z) => {
      const [dy, dz] = [y - cy, z - cz];
      const px = (x - cx) / rx;
      const py = (dy * cos - dz * sin) / ry;
      const pz = (dz * cos + dy * sin) / rz;
      const scaled = Math.hypot(px, py, pz);
      const slope = Math.hypot(px / rx, py / ry, pz / rz);
      return slope < 1e-6 ? -Math.min(rx, ry, rz) : (scaled * (scaled - 1)) / slope;
    };
  }

  /** Join shapes, filleting the creases between them by about the given radius. */
  const blend =
    (fillet, ...shapes) =>
    (x, y, z) => {
      let joined = shapes[0](x, y, z);
      for (let i = 1; i < shapes.length; i++) {
        const next = shapes[i](x, y, z);
        const h = Math.max(fillet - Math.abs(joined - next), 0) / fillet;
        joined = Math.min(joined, next) - (h * h * fillet) / 4;
      }
      return joined;
    };

  /** Describe a pair of shapes mirrored either side of the middle. */
  const mirrored = (shape) => (x, y, z) => shape(Math.abs(x), y, z);

  /** Find how far from a point a ray leaves a shape for the last time. */
  function surfaceDistance(shape, [cx, cy, cz], [dx, dy, dz], reach) {
    const at = (t) => shape(cx + dx * t, cy + dy * t, cz + dz * t);
    let outside = reach;
    let inside = 0;
    for (let i = RAY_STEPS - 1; i >= 0; i--) {
      const t = (reach * i) / RAY_STEPS;
      if (at(t) < 0) {
        inside = t;
        break;
      }
      outside = t;
    }
    for (let i = 0; i < RAY_REFINEMENTS; i++) {
      const middle = (inside + outside) / 2;
      if (at(middle) < 0) inside = middle;
      else outside = middle;
    }
    return inside;
  }

  /* ---------- Geometry ---------- */

  /**
   * Build a closed surface from rings of vertices.
   * @param {number} rows Number of steps from the first ring to the last.
   * @param {number} columns Number of vertices round each ring, which runs from +X towards +Y.
   * @param {Function} place Given a row and an angle, returns {position, normal} arrays.
   * @param {Function|number} color A colour, or a function of position and normal that returns one.
   * @param {Function} limb Given a row, returns the part and how far along the neck the ring lies.
   * @returns {object} Arrays of positions, normals, colors, limbs and indices, for assemble.
   */
  function sweepRings(rows, columns, place, color, limb) {
    const piece = { positions: [], normals: [], colors: [], limbs: [], indices: [] };
    const tint = new THREE.Color();
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const { position, normal } = place(row, (column / columns) * Math.PI * 2);
        piece.positions.push(...position);
        piece.normals.push(...normal);
        tint.set(typeof color === "function" ? color(position, normal) : color);
        piece.colors.push(tint.r, tint.g, tint.b);
        piece.limbs.push(...limb(row));
        if (row === rows || column === columns) continue;
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        piece.indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    return piece;
  }

  /**
   * Shrink-wrap a surface on to a shape by casting rays from a point inside it.
   * @param {object} options
   * @param {Function} options.shape Distance function; every part of it must be visible from the centre.
   * @param {number[]} options.centre Where the rays start.
   * @param {number[]} options.stretch Rough half extents, which spread the rays evenly over long shapes.
   * @param {number[]} options.detail Rows from tail to nose, and columns round.
   * @param {Function|number} options.color As for sweepRings.
   * @param {number} [options.part] Which part of the animal this is.
   * @returns {object} A piece for assemble.
   */
  function sculpt({ shape, centre, stretch, detail: [rows, columns], color, part = PART.body }) {
    const reach = Math.max(...stretch) * 1.8;
    const step = Math.min(...stretch) * 0.02;
    const place = (row, angle) => {
      const slant = Math.PI * (1 - row / rows);
      const ray = [
        Math.sin(slant) * Math.cos(angle) * stretch[0],
        Math.sin(slant) * Math.sin(angle) * stretch[1],
        Math.cos(slant) * stretch[2],
      ];
      const length = Math.hypot(...ray);
      const direction = ray.map((value) => value / length);
      const distance = surfaceDistance(shape, centre, direction, reach);
      const position = centre.map((value, axis) => value + direction[axis] * distance);
      const normal = [0, 1, 2].map((axis) => {
        const [ahead, behind] = [position.slice(), position.slice()];
        ahead[axis] += step;
        behind[axis] -= step;
        return shape(...ahead) - shape(...behind);
      });
      const size = Math.hypot(...normal) || 1;
      return { position, normal: normal.map((value) => value / size) };
    };
    return sweepRings(rows, columns, place, color, () => [part, 0]);
  }

  /**
   * Build a neck as a tube that the vertex shader threads along each animal's own curve.
   * @param {number} rows Rings along it.
   * @param {number} columns Vertices round it.
   * @param {Function} radius Radius at a fraction of the way from the body to the head.
   * @param {Function} color Colour at a fraction of the way along, given the ring position as well.
   * @returns {object} A piece for assemble, whose positions are offsets across the curve.
   */
  function threadNeck(rows, columns, radius, color) {
    const place = (row, angle) => {
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      const size = radius(row / rows);
      return { position: [x * size, y * size, row / rows], normal: [x, y, 0] };
    };
    return sweepRings(
      rows,
      columns,
      place,
      ([x, y, along]) => color(along, x, y),
      (row) => [PART.neck, row / rows],
    );
  }

  /**
   * Build a pair of spread wings, which lie flat along X until the vertex shader beats them.
   * @param {{shoulder: number[], span: number, chord: number, color: Function, detail: number[]}} options The shoulder's position,
   *   the length of one wing, its depth from front to back, and its colour given the fraction along the span,
   *   the fraction back from the leading edge and whether it is the upper side; and steps along and round it.
   * @returns {object[]} Pieces for assemble.
   */
  function spreadWings({ shoulder: [sx, sy, sz], span, chord, color, detail: [rows, columns] }) {
    return [1, -1].map((side) => {
      const place = (row, angle) => {
        const along = row / rows;
        const depth =
          chord * (1 - 0.35 * along) * Math.sqrt(Math.max(1 - along ** 5, 0.02)) * (row ? 1 : 0.9);
        const sweep = 0.25 * chord * Math.sin(along * Math.PI) - 0.3 * chord * along ** 2;
        return {
          position: [
            side * (sx + span * along),
            sy + Math.sin(angle) * chord * 0.045 * (1 - 0.7 * along),
            sz + sweep + depth * (Math.cos(angle) * 0.5 - 0.15),
          ],
          normal: [0, Math.sin(angle) >= 0 ? 1 : -1, 0],
        };
      };
      const shade = ([x, , z], [, up]) => {
        const along = (Math.abs(x) - sx) / span;
        return color(along, clamp(0.35 - (z - sz) / chord, 0, 1), up > 0);
      };
      const piece = sweepRings(rows, columns, place, shade, () => [PART.openWing, side]);
      for (let i = 0; i < piece.indices.length; i += 3)
        if (side > 0)
          [piece.indices[i], piece.indices[i + 1]] = [piece.indices[i + 1], piece.indices[i]];
      return piece;
    });
  }

  /**
   * Adapt the building functions to a level of detail.
   * @param {number} fineness Share of the full number of steps to use: 1 for close up, less for a distance.
   * @returns {{sculpt: Function, threadNeck: Function, spreadWings: Function, eyes: Function}} The same functions,
   *   using fewer steps, and leaving out the eyes when they would be too small to see.
   */
  function toolsFor(fineness) {
    const fewer = (steps, least) => Math.min(steps, Math.max(least, Math.round(steps * fineness)));
    const reduce = ([rows, columns]) => [fewer(rows, 5), fewer(columns, 6)];
    return {
      sculpt: (options) => sculpt({ ...options, detail: reduce(options.detail) }),
      threadNeck: (rows, columns, ...rest) =>
        threadNeck(fewer(rows, 8), fewer(columns, 6), ...rest),
      spreadWings: (options) => spreadWings({ ...options, detail: reduce(options.detail) }),
      eyes: (...options) => (fineness < 1 ? [] : eyes(...options)),
    };
  }

  /** Join pieces into one geometry, ready for instancing. */
  function assemble(pieces) {
    const all = { positions: [], normals: [], colors: [], limbs: [], indices: [] };
    for (const piece of pieces) {
      const first = all.positions.length / 3;
      for (const index of piece.indices) all.indices.push(first + index);
      for (const name of ["positions", "normals", "colors", "limbs"])
        for (const value of piece[name]) all[name].push(value);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(all.positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(all.normals, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(all.colors, 3));
    geometry.setAttribute("limb", new THREE.Float32BufferAttribute(all.limbs, 2));
    geometry.setIndex(all.indices);
    return geometry;
  }

  /* ---------- Colouring ---------- */

  const mixed = new THREE.Color();
  const other = new THREE.Color();

  /** Mix two colours. The result is reused by the next call. */
  const mixColors = (a, b, amount) => mixed.set(a).lerp(other.set(b), clamp(amount, 0, 1));

  /** Smooth, repeatable variation from 0 to 1 across a surface. */
  const mottle = (x, y, z, scale) =>
    0.5 +
    0.25 *
      (Math.sin(x * scale * 1.3 + Math.sin(z * scale * 0.9) * 2) +
        Math.sin(z * scale * 1.1 + Math.sin(y * scale * 1.7 + x * scale) * 2));

  /** Shade rows of overlapping feathers from 0 at their tips to 1. */
  function feathering(along, across, rowLength) {
    const row = along / rowLength;
    const scallop = Math.abs(Math.sin((across / rowLength) * 2.2 + Math.floor(row) * 1.57));
    return smoothstep(0, 0.5, row - Math.floor(row) + scallop * 0.25);
  }

  /* ---------- Swan ---------- */

  const SWAN_LAYOUT = {
    neckBase: [0.24, 0.12],
    shoulder: [0.13, 0.33, 0.12],
    chest: { centre: [0.2, 0.15], radii: [0.2, 0.19, 0.28], fadeOut: [0.3, 0.7] },
    necks: {
      rest: [0.78, 0.24, 0.12, 0.62, 0.46, 0.8],
      alert: [0.62, 0.26, 0.36, 0.62, 0.45, 0.95],
      dip: [0.68, 0.42, 0.88, 0.22, 0.8, -0.3],
      flight: [0.62, 0.3, 0.85, 0.36, 1.12, 0.4],
    },
  };

  /** Build a mute swan. A cygnet is the same shape, tinted by its instance colour. */
  function swanGeometry(fineness) {
    const tools = toolsFor(fineness);
    const WHITE = 0xf4f1e8;
    const plumage = ([x, y, z]) =>
      mixColors(
        0xa9a498,
        WHITE,
        1 - 0.38 * (1 - feathering(z + 1, x + y, 0.12)) * smoothstep(0.16, -0.06, z),
      );
    const body = blend(
      0.12,
      ellipsoid([0, 0.13, -0.06], [0.235, 0.2, 0.46]),
      ellipsoid([0, 0.15, 0.24], [0.185, 0.19, 0.22]),
      ellipsoid([0, 0.22, 0.36], [0.115, 0.13, 0.14], 0.5),
      ellipsoid([0, 0.22, -0.54], [0.1, 0.04, 0.2], -0.25),
    );
    const wing = blend(
      0.06,
      ellipsoid([0.155, 0.3, -0.1], [0.1, 0.15, 0.36], -0.08),
      ellipsoid([0.085, 0.36, -0.42], [0.04, 0.055, 0.29], -0.16),
    );
    const head = blend(
      0.04,
      ellipsoid([0, 0.012, 0.01], [0.043, 0.046, 0.066]),
      ellipsoid([0, -0.004, 0.075], [0.026, 0.028, 0.05]),
    );
    const bill = blend(
      0.015,
      ellipsoid([0, -0.012, 0.13], [0.019, 0.014, 0.075], -0.12),
      ellipsoid([0, 0.004, 0.09], [0.016, 0.018, 0.04]),
    );
    const billColor = ([, y, z]) => {
      if (z > 0.192 || z < 0.086) return 0x15120f;
      return y < -0.022 ? 0x2b1a10 : 0xe2601a;
    };
    return assemble([
      tools.sculpt({
        shape: body,
        centre: [0, 0.14, -0.05],
        stretch: [0.24, 0.2, 0.62],
        detail: [22, 16],
        color: plumage,
      }),
      ...[1, -1].map((side) =>
        tools.sculpt({
          shape: (x, y, z) => wing(x * side, y, z),
          centre: [0.14 * side, 0.32, -0.16],
          stretch: [0.09, 0.14, 0.42],
          detail: [30, 14],
          color: plumage,
          part: PART.foldedWing,
        }),
      ),
      ...tools.spreadWings({
        shoulder: SWAN_LAYOUT.shoulder,
        span: 0.98,
        chord: 0.36,
        detail: [10, 10],
        color: (along, back) => mixColors(WHITE, 0xc9c5ba, back * 0.7 * feathering(along, 0, 0.09)),
      }),
      tools.threadNeck(
        22,
        16,
        (t) => lerp(0.13, 0.037, smoothstep(0.08, 0.55, t)) + 0.006 * smoothstep(0.85, 1, t),
        () => WHITE,
      ),
      tools.sculpt({
        shape: head,
        centre: [0, 0.008, 0.02],
        stretch: [0.045, 0.045, 0.09],
        detail: [14, 12],
        color: ([x, y, z]) =>
          z > 0.09 - Math.abs(y) * 0.4 || (z > 0.062 && Math.abs(y - 0.012) < 0.008 && x)
            ? 0x15120f
            : WHITE,
        part: PART.head,
      }),
      tools.sculpt({
        shape: bill,
        centre: [0, -0.006, 0.115],
        stretch: [0.018, 0.015, 0.08],
        detail: [14, 8],
        color: billColor,
        part: PART.head,
      }),
      tools.sculpt({
        shape: ellipsoid([0, 0.026, 0.083], [0.013, 0.016, 0.018]),
        centre: [0, 0.026, 0.083],
        stretch: [0.013, 0.016, 0.018],
        detail: [6, 8],
        color: 0x100e0d,
        part: PART.head,
      }),
      ...tools.eyes([0.034, 0.02, 0.042], 0.0075),
    ]);
  }

  /** Build a pair of small eyes on the head, dark unless a colour is given. */
  const eyes = ([x, y, z], radius, detail = [5, 6], color = 0x050505) =>
    [1, -1].map((side) =>
      sculpt({
        shape: ellipsoid([x * side, y, z], [radius, radius, radius]),
        centre: [x * side, y, z],
        stretch: [radius, radius, radius],
        detail,
        color,
        part: PART.head,
      }),
    );

  /* ---------- Mallards ---------- */

  const DUCK_LAYOUT = {
    neckBase: [0.085, 0.06],
    shoulder: [0.055, 0.125, 0.05],
    chest: { centre: [0.08, 0.055], radii: [0.074, 0.074, 0.1], fadeOut: [0.25, 0.6] },
    necks: {
      rest: [0.17, 0.135, 0.125, 0.18, 0.15, 0.212],
      alert: [0.165, 0.15, 0.13, 0.21, 0.15, 0.265],
      dip: [0.2, 0.17, 0.27, 0.1, 0.255, -0.03],
      flight: [0.18, 0.12, 0.23, 0.13, 0.3, 0.145],
    },
  };

  const DRAKE = {
    body([x, y, z]) {
      if (z < -0.235) return 0xe6e2d6;
      if (z < -0.165) return 0x0d0f10;
      if (z > 0.065 + mottle(x, y, z, 90) * 0.02) return 0x4a2217;
      return mixColors(0x86837b, 0xaaa79e, mottle(x, y, z, 130) + (y - 0.05) * -3);
    },
    wing: ([x, y, z]) => mixColors(0x5d544a, 0x8d8578, feathering(z + 1, x + y, 0.045)),
    neck: (t) => (t < 0.45 ? 0x4a2217 : t < 0.55 ? 0xf0eee6 : 0x07301f),
    head: ([, y]) => mixColors(0x052318, 0x0d4f31, smoothstep(-0.02, 0.03, y)),
    bill: ([, , z]) => (z > 0.09 ? 0x2c2a18 : 0xc2a92a),
  };
  const HEN = {
    body: ([x, y, z]) =>
      z < -0.235
        ? 0xb79c74
        : mixColors(0x38281a, 0xa07d52, mottle(x, y, z, 170) * 1.1 + (y < 0.03 ? 0.2 : 0)),
    wing: ([x, y, z]) => mixColors(0xb0926a, 0x55402c, feathering(z + 1, x + y, 0.04)),
    neck: (t, x, y) => mixColors(0x7d6240, 0xb39a71, t + mottle(x * 2, y * 2, t, 60) * 0.4 - 0.2),
    head: ([, y]) =>
      y > 0.03 || Math.abs(y - 0.008) < 0.005
        ? 0x33251a
        : mixColors(0xb0946a, 0x927449, smoothstep(-0.02, 0.02, y)),
    bill: ([, y, z]) => (y > -0.004 && z > 0.05 && z < 0.08 ? 0x4a3018 : 0xb5662a),
  };

  /** Colour a mallard's open wing: dark flight feathers, and a blue patch edged with white near the body. */
  function duckWingColor(along, back, isUpper) {
    if (!isUpper) return 0xd9d6cd;
    if (along < 0.5 && back > 0.6) return back < 0.68 || back > 0.92 ? 0xf0eee6 : 0x23409a;
    return mixColors(0x7a7064, 0x4c443b, back + along * 0.3);
  }

  /** Build a mallard in the plumage of a drake or a hen. */
  function duckGeometry(plumage, fineness) {
    const tools = toolsFor(fineness);
    const isDrake = plumage === DRAKE;
    const body = blend(
      0.05,
      ellipsoid([0, 0.045, -0.02], [0.088, 0.08, 0.17]),
      ellipsoid([0, 0.055, 0.09], [0.074, 0.074, 0.088]),
      ellipsoid([0, 0.085, -0.215], [0.042, 0.018, 0.08], -0.3),
    );
    const wing = ellipsoid([0.055, 0.085, -0.045], [0.037, 0.045, 0.15], -0.06);
    const speculum = ellipsoid([0.078, 0.075, -0.09], [0.018, 0.012, 0.035], -0.06);
    const head = blend(
      0.02,
      ellipsoid([0, 0.01, 0], [0.03, 0.034, 0.038]),
      ellipsoid([0, 0, 0.027], [0.02, 0.022, 0.026]),
    );
    const bill = blend(
      0.01,
      ellipsoid([0, -0.007, 0.073], [0.0165, 0.007, 0.032], -0.1),
      ellipsoid([0, 0, 0.045], [0.012, 0.013, 0.02]),
    );
    const pieces = [
      tools.sculpt({
        shape: body,
        centre: [0, 0.05, -0.03],
        stretch: [0.09, 0.08, 0.24],
        detail: [30, 18],
        color: plumage.body,
      }),
      ...[1, -1].flatMap((side) => [
        tools.sculpt({
          shape: (x, y, z) => wing(x * side, y, z),
          centre: [0.055 * side, 0.085, -0.045],
          stretch: [0.037, 0.045, 0.15],
          detail: [24, 12],
          color: plumage.wing,
          part: PART.foldedWing,
        }),
        tools.sculpt({
          shape: (x, y, z) => speculum(x * side, y, z),
          centre: [0.078 * side, 0.075, -0.09],
          stretch: [0.018, 0.012, 0.035],
          detail: [6, 8],
          color: ([, , z]) => (z > -0.066 || z < -0.114 ? 0xf0eee6 : 0x1f3c9c),
          part: PART.foldedWing,
        }),
      ]),
      ...tools.spreadWings({
        shoulder: DUCK_LAYOUT.shoulder,
        span: 0.38,
        chord: 0.17,
        detail: [10, 10],
        color: duckWingColor,
      }),
      tools.threadNeck(
        14,
        10,
        (t) => lerp(0.058, 0.024, smoothstep(0.1, 0.62, t)) + (t > 0.44 && t < 0.56 ? 0.001 : 0),
        plumage.neck,
      ),
      tools.sculpt({
        shape: head,
        centre: [0, 0.008, 0.005],
        stretch: [0.03, 0.033, 0.045],
        detail: [14, 14],
        color: plumage.head,
        part: PART.head,
      }),
      tools.sculpt({
        shape: bill,
        centre: [0, -0.004, 0.06],
        stretch: [0.016, 0.008, 0.04],
        detail: [10, 8],
        color: plumage.bill,
        part: PART.head,
      }),
      ...tools.eyes([0.0255, 0.014, 0.018], 0.0045),
    ];
    if (isDrake)
      pieces.push(
        tools.sculpt({
          shape: ellipsoid([0, 0.112, -0.205], [0.007, 0.012, 0.024], 0.6),
          centre: [0, 0.112, -0.205],
          stretch: [0.007, 0.012, 0.024],
          detail: [6, 6],
          color: 0x0b0c0d,
        }),
      );
    return assemble(pieces);
  }

  /* ---------- Heron ---------- */

  /** Radians by which a standing heron's body leans back from level. */
  const HERON_LEAN = 0.6;

  /** Turn the points of a neck, as z, y pairs measured upright from the hip, into the frame of a leaning heron's body. */
  function neckWhenLeaning(points) {
    const [sin, cos] = [Math.sin(HERON_LEAN), Math.cos(HERON_LEAN)];
    return points.flatMap(([z, y]) => [z * cos + y * sin, y * cos - z * sin]);
  }

  /** Unlike the other animals, a heron is measured from its hip, which its body and legs both turn about. */
  const HERON_LAYOUT = {
    neckBase: [0.11, 0.07],
    shoulder: [0.08, 0.13, 0.08],
    chest: { centre: [0.12, 0.08], radii: [0.09, 0.1, 0.17], fadeOut: [0.08, 0.32] },
    wingSpan: 0.8,
    lean: HERON_LEAN,
    legLength: 0.43,
    necks: {
      rest: neckWhenLeaning([
        [0.33, 0.27],
        [-0.03, 0.42],
        [0.16, 0.5],
      ]),
      alert: neckWhenLeaning([
        [0.33, 0.38],
        [0, 0.58],
        [0.14, 0.79],
      ]),
      peer: neckWhenLeaning([
        [0.26, 0.44],
        [0.16, 0.66],
        [0.42, 0.63],
      ]),
      flight: [0.46, 0.0, 0.14, 0.2, 0.36, 0.16],
    },
  };

  /** Build one of a heron's legs, straight down from the hip, with a feathered thigh and spread toes. */
  function heronLeg(side, tools) {
    const [SKIN, THIGH] = [0x877a52, 0xa3a9ab];
    const { legLength } = HERON_LAYOUT;
    const x = side * 0.042;
    const solid = (centre, radii, color, tilt = 0) =>
      tools.sculpt({
        shape: ellipsoid(centre, radii, tilt),
        centre,
        stretch: radii,
        detail: [8, 6],
        color,
        part: PART.leg,
      });
    const shin = sweepRings(
      6,
      6,
      (row, angle) => {
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const radius = row === 3 ? 0.0125 : 0.0085;
        return {
          position: [x + cos * radius, (-legLength * row) / 6, sin * radius],
          normal: [cos, 0, sin],
        };
      },
      SKIN,
      () => [PART.leg, 0],
    );
    const foot = 0.008 - legLength;
    return [
      shin,
      solid([x, -0.06, 0], [0.032, 0.1, 0.038], THIGH),
      solid([x, foot, 0.035], [0.007, 0.007, 0.055], SKIN),
      solid([x + 0.022, foot, 0.026], [0.024, 0.006, 0.036], SKIN),
      solid([x - 0.022, foot, 0.026], [0.024, 0.006, 0.036], SKIN),
      solid([x, foot, -0.025], [0.006, 0.006, 0.035], SKIN),
    ];
  }

  /** Colour a heron's open wing: grey, with broad dark flight feathers along the back and at the tip. */
  function heronWingColor(along, back, isUpper) {
    const flightFeathers = smoothstep(0.42, 0.52, back + smoothstep(0.55, 0.85, along) * 0.5);
    return mixColors(isUpper ? 0x8d979e : 0x7f878c, 0x23282e, flightFeathers);
  }

  /** Build a grey heron. */
  function heronGeometry(fineness) {
    const tools = toolsFor(fineness);
    const [GREY, PALE, DARK, WHITE] = [0x858f96, 0xc3c6c4, 0x1d2126, 0xe9e8e2];
    const body = blend(
      0.07,
      ellipsoid([0, 0.05, 0.02], [0.088, 0.1, 0.22]),
      ellipsoid([0, 0.08, 0.15], [0.068, 0.078, 0.11]),
      ellipsoid([0, 0.07, -0.25], [0.045, 0.02, 0.12], 0.1),
    );
    const wing = ellipsoid([0.068, 0.085, -0.04], [0.036, 0.075, 0.25], 0.1);
    const head = blend(
      0.03,
      ellipsoid([0, 0.004, 0], [0.027, 0.029, 0.048]),
      ellipsoid([0, -0.002, 0.045], [0.017, 0.018, 0.035]),
    );
    const neckColor = (t, x, y) => {
      const isStreaked = y < 0 && Math.abs(x) < 0.014 && mottle(x, 0, t, 75) > 0.45;
      return isStreaked ? DARK : mixColors(WHITE, 0xaeb2b1, smoothstep(-0.01, 0.02, y));
    };
    return assemble([
      tools.sculpt({
        shape: body,
        centre: [0, 0.06, 0],
        stretch: [0.085, 0.095, 0.32],
        detail: [24, 16],
        color: ([, y, z]) => mixColors(PALE, GREY, smoothstep(0, 0.08, y) + smoothstep(0, -0.2, z)),
      }),
      ...[1, -1].map((side) =>
        tools.sculpt({
          shape: (x, y, z) => wing(x * side, y, z),
          centre: [0.068 * side, 0.085, -0.04],
          stretch: [0.036, 0.075, 0.25],
          detail: [24, 12],
          color: ([x, y, z]) =>
            z > 0.13 || z < -0.2 || y < 0.03
              ? DARK
              : mixColors(0x757f86, 0x98a1a6, feathering(z + 1, x + y, 0.06)),
          part: PART.foldedWing,
        }),
      ),
      ...tools.spreadWings({
        shoulder: HERON_LAYOUT.shoulder,
        span: HERON_LAYOUT.wingSpan,
        chord: 0.38,
        detail: [12, 10],
        color: heronWingColor,
      }),
      tools.threadNeck(24, 12, (t) => lerp(0.066, 0.023, smoothstep(0.02, 0.5, t)), neckColor),
      tools.sculpt({
        shape: head,
        centre: [0, 0.002, 0.012],
        stretch: [0.026, 0.028, 0.06],
        detail: [16, 14],
        color: ([, y, z]) => (y > 0.006 && y < 0.024 && z < 0.034 ? DARK : WHITE),
        part: PART.head,
      }),
      tools.sculpt({
        shape: ellipsoid([0, -0.004, 0.12], [0.0115, 0.0125, 0.085]),
        centre: [0, -0.004, 0.12],
        stretch: [0.0115, 0.0125, 0.085],
        detail: [12, 8],
        color: ([, y]) => (y > 0.002 ? 0x9a7f3a : 0xd0a23c),
        part: PART.head,
      }),
      tools.sculpt({
        shape: ellipsoid([0, -0.002, -0.095], [0.006, 0.006, 0.075], 0.25),
        centre: [0, -0.002, -0.095],
        stretch: [0.006, 0.006, 0.075],
        detail: [8, 6],
        color: DARK,
        part: PART.head,
      }),
      ...[1, -1].flatMap((side) => heronLeg(side, tools)),
      ...tools.eyes([0.0225, 0.009, 0.026], 0.0055, undefined, 0xe3bb35),
    ]);
  }

  /* ---------- Seal ---------- */

  const SEAL_LAYOUT = {
    neckBase: [-0.34, -0.3],
    shoulder: [0, 0, 0],
    chest: { centre: [0, 0], radii: [1, 1, 1], fadeOut: [-2, -1] },
    necks: {
      rest: [-0.2, -0.26, -0.14, -0.02, -0.035, 0.21],
      stretched: [-0.2, -0.24, -0.16, 0.07, -0.05, 0.34],
      sunk: [-0.18, -0.26, -0.08, -0.17, 0.02, 0.03],
      diving: [-0.16, -0.16, 0.06, -0.16, 0.24, -0.36],
    },
  };

  /** Build a harbour seal: a round, dog-like head on a thick neck, with the body slung below the surface. */
  function sealGeometry() {
    const coat = (x, y, z, height) => {
      const spots = smoothstep(0.66, 0.8, mottle(x + 3, y * 1.2, z, 62));
      const pale = 1 - smoothstep(-0.09, 0.0, height);
      return mixColors(0x3d3932, 0xa0957f, spots * 0.45 + pale * 0.55);
    };
    const head = blend(
      0.055,
      ellipsoid([0, 0.005, 0], [0.105, 0.1, 0.12]),
      ellipsoid([0, -0.07, -0.02], [0.098, 0.09, 0.11]),
      ellipsoid([0, -0.028, 0.105], [0.056, 0.047, 0.066]),
      mirrored(ellipsoid([0.028, -0.036, 0.142], [0.034, 0.028, 0.032])),
      mirrored(ellipsoid([0.05, 0.05, 0.066], [0.024, 0.018, 0.026])),
    );
    const faceColor = ([x, y, z]) => {
      const isMask = z > 0.05 && y < 0.055;
      return coat(x, y, z, y - (isMask ? 0.075 : 0));
    };
    const whiskers = [1, -1].flatMap((side) =>
      [-0.022, -0.036, -0.05].map((y, i) =>
        sculpt({
          shape: ellipsoid([side * 0.072, y - 0.008, 0.148 - i * 0.008], [0.045, 0.0016, 0.0016]),
          centre: [side * 0.072, y - 0.008, 0.148 - i * 0.008],
          stretch: [0.045, 0.0016, 0.0016],
          detail: [4, 4],
          color: 0xb9ae98,
          part: PART.head,
        }),
      ),
    );
    return assemble([
      sculpt({
        shape: blend(
          0.15,
          ellipsoid([0, -0.32, -0.62], [0.23, 0.21, 0.5]),
          ellipsoid([0, -0.33, -1.12], [0.12, 0.1, 0.34]),
        ),
        centre: [0, -0.32, -0.72],
        stretch: [0.22, 0.2, 0.68],
        detail: [18, 14],
        color: ([x, y, z]) => coat(x, y, z, y + 0.35),
      }),
      ...[1, -1].map((side) =>
        sculpt({
          shape: ellipsoid([side * 0.09, -0.33, -1.48], [0.07, 0.022, 0.15]),
          centre: [side * 0.09, -0.33, -1.48],
          stretch: [0.07, 0.022, 0.15],
          detail: [8, 8],
          color: 0x26231f,
        }),
      ),
      threadNeck(
        16,
        18,
        (t) => lerp(0.225, 0.112, smoothstep(0.1, 1.05, t)),
        (t, x, y) => coat(x, y, t * 0.6, y * 0.5 - 0.01),
      ),
      sculpt({
        shape: head,
        centre: [0, -0.02, 0.02],
        stretch: [0.1, 0.1, 0.15],
        detail: [30, 26],
        color: faceColor,
        part: PART.head,
      }),
      sculpt({
        shape: ellipsoid([0, -0.004, 0.161], [0.022, 0.014, 0.018]),
        centre: [0, -0.004, 0.161],
        stretch: [0.022, 0.014, 0.018],
        detail: [8, 8],
        color: 0x080707,
        part: PART.head,
      }),
      ...eyes([0.06, 0.024, 0.09], 0.022, [8, 12]),
      ...whiskers,
    ]);
  }

  /* ---------- Posing ---------- */

  const POSE_GLSL = /* glsl */ `
    attribute vec2 limb; // part, then distance along the neck or side of the wing
    attribute vec4 neckBend; // middle two points of the neck's curve, as z, y
    attribute vec4 headPose; // end of the neck as z, y, then the head's tilt up and its turn to port
    attribute vec3 wingPose; // how far spread, angle of the inner wing, angle of the outer wing
    attribute float legSwing; // how far the legs are turned forwards about the origin from straight down
    uniform vec2 neckBase;
    uniform vec3 shoulder;
    uniform float elbow;
    uniform vec3 chestRadii;
    uniform vec2 chestCentre, chestFade; // the neck takes on the chest's shading at its base, to hide the join

    vec2 turnBy(vec2 v, float angle) {
      float c = cos(angle), s = sin(angle);
      return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
    }

    void poseLimb(inout vec3 p, inout vec3 n) {
      if (limb.x < 0.5) return;
      if (limb.x < 1.5) {
        float t = limb.y, u = 1.0 - t;
        vec2 centre = u * u * u * neckBase + 3.0 * u * u * t * neckBend.xy + 3.0 * u * t * t * neckBend.zw + t * t * t * headPose.xy;
        vec2 along = normalize(u * u * (neckBend.xy - neckBase) + 2.0 * u * t * (neckBend.zw - neckBend.xy) + t * t * (headPose.xy - neckBend.zw));
        p = vec3(p.x, centre.y + p.y * along.x, centre.x - p.y * along.y);
        n = vec3(n.x, n.y * along.x, -n.y * along.y);
        n = normalize(mix(normalize((p - vec3(0.0, chestCentre.yx)) / (chestRadii * chestRadii)), n, smoothstep(chestFade.x, chestFade.y, t)));
      } else if (limb.x < 2.5) {
        p.zy = turnBy(p.zy, headPose.z);
        n.zy = turnBy(n.zy, headPose.z);
        p.zx = turnBy(p.zx, headPose.w);
        n.zx = turnBy(n.zx, headPose.w);
        p.zy += headPose.xy;
      } else if (limb.x < 3.5) {
        vec3 anchor = vec3(sign(p.x) * shoulder.x * 0.5, shoulder.y * 0.6, shoulder.z);
        p = mix(p, anchor, smoothstep(0.0, 0.6, wingPose.x));
      } else if (limb.x > 4.5) {
        p.zy = turnBy(p.zy, legSwing);
        n.zy = turnBy(n.zy, legSwing);
      } else {
        float reach = max(abs(p.x) - shoulder.x, 0.0) * wingPose.x;
        float inner = min(reach, elbow), outer = reach - inner;
        float bend = reach < elbow ? wingPose.y : wingPose.z;
        vec2 offset = vec2(cos(wingPose.y), sin(wingPose.y)) * inner + vec2(cos(wingPose.z), sin(wingPose.z)) * outer;
        float chord = smoothstep(0.0, 0.5, wingPose.x);
        n.xy = vec2(-sin(bend) * limb.y, cos(bend)) * n.y;
        p = vec3(limb.y * (shoulder.x * mix(0.5, 1.0, chord) + offset.x), mix(shoulder.y * 0.6, p.y, chord) + offset.y, mix(shoulder.z, p.z, chord));
      }
    }`;

  /** Make a material bend necks, turn heads and beat wings as each instance asks. */
  function poseWith(material, uniforms) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${POSE_GLSL}`)
        .replace(
          "#include <beginnormal_vertex>",
          "#include <beginnormal_vertex>\nvec3 posedPosition = position;\nposeLimb(posedPosition, objectNormal);",
        )
        .replace(
          "#include <begin_vertex>",
          material.isMeshDepthMaterial
            ? "#include <begin_vertex>\nvec3 unusedNormal = vec3(0.0, 1.0, 0.0);\nposeLimb(transformed, unusedNormal);"
            : "vec3 transformed = posedPosition;",
        );
    };
    return material;
  }

  /**
   * Create a drawable crowd of one kind of animal.
   * @returns {{mesh: THREE.InstancedMesh, layout: object, neckBend: Float32Array, headPose: Float32Array, wingPose: Float32Array, legSwing: Float32Array, commit: Function}}
   *   The mesh; where its joints are; the pose of each instance, to be written before drawing; and commit(count), which
   *   shows the first so many instances.
   */
  function createHerd(geometry, layout, capacity, surface) {
    const uniforms = {
      neckBase: { value: new THREE.Vector2(...layout.neckBase) },
      shoulder: { value: new THREE.Vector3(...layout.shoulder) },
      chestCentre: { value: new THREE.Vector2(...layout.chest.centre) },
      chestRadii: { value: new THREE.Vector3(...layout.chest.radii) },
      chestFade: { value: new THREE.Vector2(...layout.chest.fadeOut) },
      elbow: { value: (layout.wingSpan ?? 1) * 0.42 },
    };
    const pose = Object.fromEntries(
      Object.entries({ neckBend: 4, headPose: 4, wingPose: 3, legSwing: 1 }).map(([name, size]) => {
        const attribute = new THREE.InstancedBufferAttribute(
          new Float32Array(capacity * size),
          size,
        ).setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute(name, attribute);
        return [name, attribute];
      }),
    );
    const material = poseWith(
      new THREE.MeshStandardMaterial({ vertexColors: true, ...surface }),
      uniforms,
    );
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.customDepthMaterial = poseWith(
      new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
      uniforms,
    );
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;

    /** Send the first so many instances to the graphics card, or hide the mesh if there are none. */
    function commit(count) {
      mesh.count = count;
      mesh.visible = count > 0;
      if (!count) return;
      mesh.instanceMatrix.needsUpdate = true;
      for (const attribute of Object.values(pose)) attribute.needsUpdate = true;
    }

    return {
      mesh,
      layout,
      commit,
      neckBend: pose.neckBend.array,
      headPose: pose.headPose.array,
      wingPose: pose.wingPose.array,
      legSwing: pose.legSwing.array,
    };
  }

  /** Write the curve of an animal's neck, blended from named poses, and the turn of its head. */
  function writeNeck(herd, slot, blends, tilt, turn) {
    const { necks } = herd.layout;
    for (let i = 0; i < 6; i++) {
      let value = necks.rest[i];
      for (const name in blends) value = lerp(value, necks[name][i], blends[name]);
      if (i < 4) herd.neckBend[slot * 4 + i] = value;
      else herd.headPose[slot * 4 + i - 4] = value;
    }
    herd.headPose[slot * 4 + 2] = tilt;
    herd.headPose[slot * 4 + 3] = turn;
  }

  /**
   * Tell whether a bird is large enough in the picture to draw in full detail, keeping what it has if it is borderline.
   * @param {THREE.PerspectiveCamera} camera The camera in use.
   * @param {{height: number, distance: number, isDetailed: boolean}} bird Its height and distance from the camera, in metres,
   *   and whether it was in full detail when last drawn.
   * @returns {boolean} Whether to use the first of its two herds.
   */
  function needsDetail(camera, { height, distance, isDetailed }) {
    const share = (height * camera.projectionMatrix.elements[5]) / (2 * Math.max(distance, 0.1));
    return share > (isDetailed ? FULL_DETAIL.until : FULL_DETAIL.from);
  }

  /* ---------- Ripples ---------- */

  /**
   * Create the rings that spread over the water from animals, each a patch that follows the waves.
   * @returns {{mesh: THREE.Mesh, spread: Function, update: Function}} spread({x, z, time, radius, seconds, strength, chop})
   *   starts a ring, reusing the oldest if need be; update(time) moves them all on.
   */
  function createRipples() {
    const geometry = new THREE.InstancedBufferGeometry();
    const patch = new THREE.PlaneGeometry(2, 2, 4, 4).rotateX(-Math.PI / 2);
    geometry.setIndex(patch.index);
    geometry.setAttribute("position", patch.attributes.position);
    const origins = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RIPPLES * 4), 4);
    const styles = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RIPPLES * 3), 3);
    for (const attribute of [origins, styles]) attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("origin", origins);
    geometry.setAttribute("style", styles);
    geometry.instanceCount = 0;
    const waves = WAVES.map(
      ({ x, z, speed, height }) =>
        `h += sin(p.x * ${x.toFixed(3)} + p.y * ${z.toFixed(3)} + time * ${speed.toFixed(3)}) * ${height.toFixed(4)};`,
    ).join("\n");
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 origin; // x, z, start time, final radius
        attribute vec3 style; // seconds it lasts, strength, chop
        uniform float time;
        varying vec2 vOffset, vTowardsEye;
        varying float vAge, vRadius, vStrength;
        #include <fog_pars_vertex>
        float waveHeight(vec2 p) { float h = 0.0; ${waves} return h; }
        void main() {
          vAge = (time - origin.z) / style.x;
          vRadius = origin.w;
          vStrength = style.y;
          vOffset = position.xz * vRadius;
          vec2 p = origin.xy + vOffset;
          vTowardsEye = normalize(cameraPosition.xz - origin.xy + 0.001);
          vec4 mvPosition = viewMatrix * vec4(p.x, waveHeight(p) * style.z + 0.015, p.y, 1.0);
          gl_Position = vAge >= 0.0 && vAge < 1.0 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vOffset, vTowardsEye;
        varying float vAge, vRadius, vStrength;
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          float r = length(vOffset);
          float front = vRadius * (0.08 + 0.8 * (1.0 - (1.0 - vAge) * (1.0 - vAge)));
          float width = 0.05 + front * 0.2;
          float behind = (r - front) / width;
          float ring = cos(behind * 5.2) * exp(-behind * behind * 0.8);
          vec2 outward = vOffset / max(r, 0.01);
          float facing = dot(outward, vTowardsEye);
          float broken = 0.7 + 0.3 * sin(vOffset.x * 7.0 + sin(vOffset.y * 5.0) * 2.0) * sin(vOffset.y * 6.0 + 1.0);
          float alpha = abs(ring) * (0.06 + 0.94 * abs(facing)) * broken * vStrength * (1.0 - vAge) * (1.0 - smoothstep(0.9, 1.0, r / vRadius));
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(fogColor * (ring * facing < 0.0 ? 1.1 : 0.04), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.visible = false;
    let next = 0;
    let lastEnd = -Infinity;

    /** Start a ring of ripples, replacing the oldest once all are in use. */
    function spread({ x, z, time, radius, seconds, strength, chop }) {
      origins.setXYZW(next, x, z, time, radius);
      styles.setXYZ(next, seconds, strength, chop);
      origins.needsUpdate = styles.needsUpdate = true;
      next = (next + 1) % MAX_RIPPLES;
      geometry.instanceCount = Math.min(MAX_RIPPLES, geometry.instanceCount + 1);
      lastEnd = Math.max(lastEnd, time + seconds);
    }

    /** Move the ripples on to a time, and hide them once the last has faded. */
    function update(time) {
      material.uniforms.time.value = time;
      mesh.visible = time < lastEnd;
    }

    return { mesh, spread, update };
  }

  /**
   * Create a crowd of one kind of bird at two levels of detail.
   * @returns {object[]} The herd for close up, then the herd for a distance, which casts no shadows.
   */
  function createFlockModels(geometryFor, layout, capacity, surface) {
    const [near, far] = [1, DISTANT_FINENESS].map((fineness) =>
      createHerd(geometryFor(fineness), layout, capacity, surface),
    );
    far.mesh.castShadow = false;
    return [near, far];
  }

  const swanLayout = { ...SWAN_LAYOUT, wingSpan: 0.98 };
  const duckLayout = { ...DUCK_LAYOUT, wingSpan: 0.38 };

  return {
    createSwans: (capacity) =>
      createFlockModels(swanGeometry, swanLayout, capacity, { roughness: 0.75 }),
    createDrakes: (capacity) =>
      createFlockModels((fineness) => duckGeometry(DRAKE, fineness), duckLayout, capacity, {
        roughness: 0.6,
      }),
    createHens: (capacity) =>
      createFlockModels((fineness) => duckGeometry(HEN, fineness), duckLayout, capacity, {
        roughness: 0.75,
      }),
    createHerons: (capacity) =>
      createFlockModels(heronGeometry, HERON_LAYOUT, capacity, { roughness: 0.8 }),
    createSeal: () => createHerd(sealGeometry(), SEAL_LAYOUT, 1, { roughness: 0.24 }),
    createRipples,
    writeNeck,
    needsDetail,
  };
};
