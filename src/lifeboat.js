/* The D class (IB1) inshore lifeboat model. Local axes: +Z forward, +X port, +Y up, waterline at Y = 0. */
WeirPool.createLifeboat = () => {
  const { canvasTexture, mergeParts, boxAt, rodBetween, lerp, smoothstep, clamp } = WeirPool.util;

  const COLORS = {
    orange: 0xff5104,
    fabric: 0xfb4c04,
    hatch: 0xff7a08,
    transom: 0xff8a10,
    black: 0x121315,
    softBlack: 0x1c1d20,
    grey: 0xa3a9ac,
    steel: 0xc2c7c9,
    reflective: 0xd6dbdc,
    deck: 0x2b2d30,
    wood: 0xc08a4e,
    rope: 0xe9e4d6,
    white: 0xffffff,
  };
  const TUBE_RADIUS = 0.235;
  const CONE_LENGTH = 0.8;
  const DEGREES = Math.PI / 180;
  const OPERATIONAL_NUMBER = "D-785";

  /** Artwork regions in the shared texture as [x, y, width, height] pixels. The rest of it is white. */
  const ATLAS_SIZE = 1024;
  const ARTWORK = {
    rnli: [8, 8, 640, 190],
    number: [8, 208, 500, 130],
    lifeboats: [8, 350, 420, 100],
    flag: [530, 214, 320, 200],
    console: [8, 512, 500, 500],
    cowl: [530, 512, 440, 240],
  };
  const PLAIN_UV = [0.985, 0.985];

  const atlas = canvasTexture(ATLAS_SIZE, ATLAS_SIZE, drawAtlas);
  const glossy = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    map: atlas,
    roughness: 0.46,
    clearcoat: 0.22,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.6,
    side: THREE.DoubleSide,
  });
  const matte = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: atlas,
    roughness: 0.84,
    envMapIntensity: 0.75,
    side: THREE.DoubleSide,
  });

  const root = new THREE.Group();
  const tubeCurve = createTubeCurve();
  const tubeLength = tubeCurve.getLength();
  const bowDistance = tubeLength / 2;
  const glossyParts = [];
  const matteParts = [];

  /* ---------- Artwork ---------- */

  /** Paint every marking into one white texture, so lettering can sit on parts of any colour. */
  function drawAtlas(context, width, height) {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    const painters = {
      rnli: (w, h) => drawSpacedLetters(context, "RNLI", w, h, 1.15),
      number: (w, h) => drawSpacedLetters(context, OPERATIONAL_NUMBER, w, h, 1.15),
      lifeboats: (w, h) => drawSpacedLetters(context, "Lifeboats", w, h, 0.9),
      flag: (w, h) => drawHouseFlag(context, w, h),
      console: (w, h) => drawConsole(context, w, h),
      cowl: (w, h) => drawCowlBadge(context, w, h),
    };
    for (const [name, paint] of Object.entries(painters)) {
      const [x, y, w, h] = ARTWORK[name];
      context.save();
      context.translate(x, y);
      context.beginPath();
      context.rect(0, 0, w, h);
      context.clip();
      paint(w, h);
      context.restore();
    }
  }

  /** Draw widely spaced block letters filling a region. */
  function drawSpacedLetters(context, text, width, height, size) {
    context.fillStyle = "#0c0d0f";
    context.font = `700 ${height * size}px Arial, Helvetica, sans-serif`;
    context.textBaseline = "alphabetic";
    context.textAlign = "left";
    const widths = [...text].map((letter) => context.measureText(letter).width);
    const total = widths.reduce((sum, w) => sum + w, 0);
    const squeeze = Math.min(1, (width * 0.98) / total);
    const gap = Math.max(0, (width * 0.98 - total) / (text.length - 1));
    context.scale(squeeze, 1);
    let x = (width * 0.01) / squeeze;
    [...text].forEach((letter, i) => {
      context.fillText(letter, x, height * 0.92);
      x += widths[i] + gap;
    });
  }

  /** Draw a simplified house flag: white, with a red cross edged in blue and a gold emblem. */
  function drawHouseFlag(context, width, height) {
    const bar = height * 0.2;
    for (const [color, thickness] of [
      ["#0f2f80", bar * 1.75],
      ["#cf0f26", bar],
    ]) {
      context.fillStyle = color;
      context.fillRect(0, height / 2 - thickness / 2, width, thickness);
      context.fillRect(width / 2 - thickness / 2, 0, thickness, height);
    }
    context.fillStyle = "#f2c230";
    context.beginPath();
    context.arc(width / 2, height / 2, bar * 0.34, 0, Math.PI * 2);
    context.fill();
  }

  /** Paint the console: radio, chart screen, compass, switches and first aid locker. */
  function drawConsole(context, width, height) {
    const block = (color, x, y, w, h) => {
      context.fillStyle = color;
      context.fillRect(width * x, height * y, width * w, height * h);
    };
    const dial = (color, x, y, radius) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(width * x, height * y, width * radius, 0, Math.PI * 2);
      context.fill();
    };
    block("#17191b", 0, 0, 1, 1);
    block("#2a2d30", 0.22, 0.06, 0.56, 0.22);
    block("#0a3850", 0.27, 0.09, 0.32, 0.16);
    context.strokeStyle = "#66d6ff";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(width * 0.28, height * 0.22);
    context.lineTo(width * 0.41, height * 0.15);
    context.lineTo(width * 0.58, height * 0.12);
    context.stroke();
    dial("#7a7f83", 0.69, 0.13, 0.035);
    dial("#7a7f83", 0.69, 0.22, 0.035);
    block("#8f9598", 0.24, 0.34, 0.52, 0.13);
    for (let i = 0; i < 5; i++) dial(i === 4 ? "#d22016" : "#25282b", 0.3 + i * 0.1, 0.405, 0.028);
    dial("#dfe3e3", 0.13, 0.42, 0.06);
    dial("#1b1d20", 0.13, 0.42, 0.045);
    dial("#dfe3e3", 0.87, 0.42, 0.06);
    dial("#c11b1b", 0.87, 0.42, 0.02);
    block("#0a8a4c", 0.4, 0.56, 0.2, 0.13);
    block("#ffffff", 0.485, 0.575, 0.03, 0.1);
    block("#ffffff", 0.45, 0.61, 0.1, 0.03);
    block("#0b0c0d", 0.1, 0.76, 0.8, 0.012);
  }

  /** Paint the outboard's 50 hp badge above a red flash. */
  function drawCowlBadge(context, width, height) {
    context.fillStyle = "#17181a";
    context.textBaseline = "alphabetic";
    context.font = `italic 700 ${height * 0.5}px Arial, Helvetica, sans-serif`;
    context.fillText("50", width * 0.12, height * 0.48);
    context.font = `italic 700 ${height * 0.24}px Arial, Helvetica, sans-serif`;
    context.fillText("hp", width * 0.46, height * 0.48);
    context.fillStyle = "#c81624";
    context.beginPath();
    context.moveTo(width * 0.04, height * 0.76);
    context.quadraticCurveTo(width * 0.55, height * 0.74, width * 0.97, height * 0.42);
    context.quadraticCurveTo(width * 0.62, height * 0.94, width * 0.04, height * 0.76);
    context.fill();
  }

  /* ---------- Geometry helpers ---------- */

  /**
   * Merge parts for the shared materials.
   * @param {Array<{geometry: THREE.BufferGeometry, color: number, art?: string}>} parts Each may show a
   *   region of artwork, tinted by its colour.
   */
  function compose(parts) {
    const flat = parts.map((part) => ({
      ...part,
      geometry: part.geometry.index ? part.geometry.toNonIndexed() : part.geometry,
    }));
    for (const { geometry, art } of flat) mapToAtlas(geometry, art);
    return mergeParts(flat);
  }

  /** Point a geometry's texture coordinates at a region of artwork, or at plain white. */
  function mapToAtlas(geometry, art) {
    const { position, uv } = geometry.attributes;
    const mapped = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      if (art) {
        const [x, y, width, height] = ARTWORK[art];
        mapped[i * 2] = (x + uv.getX(i) * width) / ATLAS_SIZE;
        mapped[i * 2 + 1] = 1 - (y + (1 - uv.getY(i)) * height) / ATLAS_SIZE;
      } else mapped.set(PLAIN_UV, i * 2);
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(mapped, 2));
  }

  /** Attach a mesh that casts and receives shadows. */
  function addMesh(geometry, material, parent = root) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /**
   * Build a smooth grid surface from a function of u and v, each running 0 to 1.
   * @param {Function} pointAt Returns [x, y, z] for u and v; the surface faces the cross product of its u and v directions.
   * @param {string} [seam] "u" or "v" when that direction closes on itself, to hide the join.
   */
  function surface(uSteps, vSteps, pointAt, seam) {
    const geometry = new THREE.PlaneGeometry(1, 1, uSteps, vSteps);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, ...pointAt(uv.getX(i), uv.getY(i)));
    geometry.computeVertexNormals();
    if (seam) joinSeam(geometry, uSteps, vSteps, seam);
    return geometry;
  }

  /** Average the normals where a surface meets itself. */
  function joinSeam(geometry, uSteps, vSteps, seam) {
    const { normal } = geometry.attributes;
    const row = uSteps + 1;
    const pairs =
      seam === "u"
        ? Array.from({ length: vSteps + 1 }, (_, j) => [j * row, j * row + uSteps])
        : Array.from({ length: row }, (_, i) => [i, vSteps * row + i]);
    const first = new THREE.Vector3();
    const second = new THREE.Vector3();
    for (const [a, b] of pairs) {
      first.fromBufferAttribute(normal, a).add(second.fromBufferAttribute(normal, b)).normalize();
      normal.setXYZ(a, first.x, first.y, first.z);
      normal.setXYZ(b, first.x, first.y, first.z);
    }
  }

  /** Create an ellipsoid. */
  const blob = (rx, ry, rz, x, y, z, across = 10, down = 7) =>
    new THREE.SphereGeometry(1, across, down).scale(rx, ry, rz).translate(x, y, z);

  /** Create a softly squared-off block, for bags and boots. */
  function pillow(rx, ry, rz, x, y, z) {
    const geometry = new THREE.SphereGeometry(1, 12, 8);
    const { position } = geometry.attributes;
    const square = (value) => Math.sign(value) * Math.pow(Math.abs(value), 0.5);
    for (let i = 0; i < position.count; i++)
      position.setXYZ(
        i,
        square(position.getX(i)) * rx,
        square(position.getY(i)) * ry,
        square(position.getZ(i)) * rz,
      );
    geometry.computeVertexNormals();
    return geometry.translate(x, y, z);
  }

  /**
   * Sweep a round section of varying radius along a smooth path.
   * @param {number[][]} points Path to follow.
   * @param {number[]} radii Radius at even intervals along the path.
   * @param {object} [options] Sides, steps, the span of the path to cover, and an extra radius to grow by.
   */
  function sweep(points, radii, { sides = 8, steps = 8, span = [0, 1], grow = 0 } = {}) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      false,
      "centripetal",
    );
    const chord = new THREE.Vector3(...points[points.length - 1]).sub(
      new THREE.Vector3(...points[0]),
    );
    const sizes = chord.toArray().map(Math.abs);
    const reference = new THREE.Vector3().setComponent(sizes.indexOf(Math.min(...sizes)), 1);
    return surface(
      sides,
      steps,
      (u, v) => {
        const t = lerp(...span, v);
        const tangent = curve.getTangentAt(t);
        const across = new THREE.Vector3().crossVectors(tangent, reference).normalize();
        const other = new THREE.Vector3().crossVectors(tangent, across);
        const place = t * (radii.length - 1);
        const index = Math.min(Math.floor(place), radii.length - 2);
        const radius = lerp(radii[index], radii[index + 1], place - index) + grow;
        return curve
          .getPointAt(t)
          .addScaledVector(across, Math.cos(u * 2 * Math.PI) * radius)
          .addScaledVector(other, Math.sin(u * 2 * Math.PI) * radius)
          .toArray();
      },
      "u",
    );
  }

  /** Create a line of even thickness through some points. */
  const cord = (points, radius, steps = 10) => sweep(points, [radius, radius], { sides: 5, steps });

  /* ---------- Inflatable tubes ---------- */

  /** Build the centre line of the inflatable tube, from port stern around the blunt bow to starboard stern. */
  function createTubeCurve() {
    const port = [
      [0.735, 0.33, -2.5],
      [0.76, 0.3, -1.75],
      [0.765, 0.285, -0.6],
      [0.765, 0.3, 0.4],
      [0.76, 0.335, 1.05],
      [0.722, 0.4, 1.52],
      [0.59, 0.485, 1.95],
      [0.33, 0.55, 2.185],
    ];
    const starboard = port.map(([x, y, z]) => [-x, y, z]).reverse();
    const points = [...port, [0, 0.572, 2.265], ...starboard].map((p) => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    curve.arcLengthDivisions = 600;
    return curve;
  }

  /** Tube radius at a distance along the tube, narrowing into the conical stern ends. */
  function tubeRadius(distance) {
    const fromEnd = Math.min(distance, tubeLength - distance);
    return fromEnd > CONE_LENGTH
      ? TUBE_RADIUS
      : lerp(0.024, TUBE_RADIUS, Math.pow(clamp(fromEnd / CONE_LENGTH, 0, 1), 0.8));
  }

  /**
   * Find a point on the tube's skin.
   * @param {number} distance Metres along the tube from the port stern tip.
   * @param {number} angle Degrees around the tube: 0 faces outboard, 90 faces up.
   * @param {number} lift Metres to raise the point off the skin.
   * @returns {number[]} The point as [x, y, z].
   */
  function tubePoint(distance, angle, lift = 0) {
    const t = clamp(distance / tubeLength, 0, 1);
    const tangent = tubeCurve.getTangentAt(t);
    const outward = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    const upward = new THREE.Vector3().crossVectors(tangent, outward);
    const reach = tubeRadius(distance) + lift;
    return tubeCurve
      .getPointAt(t)
      .addScaledVector(outward, Math.cos(angle * DEGREES) * reach)
      .addScaledVector(upward, Math.sin(angle * DEGREES) * reach)
      .toArray();
  }

  /** Find the distance along the port tube at which it reaches a fore-and-aft position. */
  function portDistanceAt(z) {
    let low = 0;
    let high = bowDistance;
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (tubeCurve.getPointAt(middle / tubeLength).z < z) low = middle;
      else high = middle;
    }
    return low;
  }

  /** Convert a distance from the stern tip on one side (1 port, -1 starboard) to a distance along the whole tube. */
  const onSide = (side, distance) => (side > 0 ? distance : tubeLength - distance);

  /** Build a patch of the tube's skin, raised by a fixed lift or by a function of the position across it. */
  function tubePatch(
    from,
    to,
    angleFrom,
    angleTo,
    lift = 0,
    alongSteps = 12,
    aroundSteps = 6,
    seam = undefined,
  ) {
    const [low, high] = from < to ? [from, to] : [to, from];
    const liftAt = typeof lift === "function" ? lift : () => lift;
    return surface(
      alongSteps,
      aroundSteps,
      (u, v) => tubePoint(lerp(high, low, u), lerp(angleFrom, angleTo, v), liftAt(v)),
      seam,
    );
  }

  /** Build an oval patch bonded to the tube, domed slightly so its edge meets the skin. */
  function ovalPatch(distance, angle, halfLength, halfHeight, squareness = 1) {
    const halfAngle = halfHeight / TUBE_RADIUS / DEGREES;
    const round = (value) => Math.sign(value) * Math.pow(Math.abs(value), squareness);
    return surface(
      18,
      3,
      (u, v) => {
        const reach = 1 - v;
        const turn = u * 2 * Math.PI;
        const lift = 0.012 * Math.min(1, (1 - reach) * 4) + 0.0005;
        return tubePoint(
          distance - round(Math.cos(turn)) * halfLength * reach,
          angle + round(Math.sin(turn)) * halfAngle * reach,
          lift,
        );
      },
      "u",
    );
  }

  /** Build a rounded black grab handle: an oval patch with a moulded grip standing proud of it. */
  function addHandle(distance, angle, halfLength = 0.12) {
    const grip = [
      [-0.72, 0.004],
      [-0.5, 0.034],
      [0, 0.042],
      [0.5, 0.034],
      [0.72, 0.004],
    ].map(([along, lift]) => tubePoint(distance + along * halfLength, angle + 1, lift));
    glossyParts.push({
      geometry: ovalPatch(distance, angle, halfLength, 0.05, 0.62),
      color: COLORS.black,
    });
    glossyParts.push({
      geometry: sweep(grip, [0.016, 0.019, 0.019, 0.016], { sides: 8, steps: 10 }),
      color: COLORS.softBlack,
    });
  }

  /** Hang a black lifeline in a shallow swag between two round patches. */
  function addLifeline(side, from, to) {
    const points = [0, 0.04, 0.2, 0.5, 0.8, 0.96, 1].map((t) =>
      tubePoint(
        onSide(side, lerp(from, to, t)),
        33 - 4 * 9 * t * (1 - t),
        t === 0 || t === 1 ? 0.008 : 0.024,
      ),
    );
    for (const end of [from, to])
      glossyParts.push({
        geometry: ovalPatch(onSide(side, end), 33, 0.05, 0.05),
        color: COLORS.black,
      });
    glossyParts.push({ geometry: cord(points, 0.0125, 20), color: COLORS.softBlack });
  }

  /** Build the tubes with their rubbing strake, seams, patches, handles, lifelines and lettering. */
  function addTubes() {
    const strakeProfile = (v) => [0, 0.014, 0.014, 0.03, 0.03, 0.014, 0.014, 0][Math.round(v * 7)];
    glossyParts.push(
      { geometry: tubePatch(0, tubeLength, -180, 180, 0, 104, 20, "v"), color: COLORS.orange },
      {
        geometry: tubePatch(0.42, tubeLength - 0.42, -16, 11, strakeProfile, 72, 7),
        color: COLORS.black,
      },
      {
        geometry: tubePatch(
          bowDistance - 0.24,
          bowDistance + 0.24,
          60,
          108,
          (v) => (v === 0 || v === 1 ? 0.001 : 0.009),
          12,
          6,
        ),
        color: COLORS.black,
      },
      { geometry: ovalPatch(bowDistance, -52, 0.17, 0.085, 0.8), color: COLORS.black },
    );
    for (const side of [1, -1]) {
      const at = (distance) => onSide(side, distance);
      const bowPatch = at(bowDistance - 0.42);
      for (const seam of [1.95, 3.42, 4.35])
        glossyParts.push({
          geometry: tubePatch(at(seam), at(seam + 0.03), -180, 180, 0.0025, 1, 22, "v"),
          color: 0xee4600,
        });
      glossyParts.push(
        {
          geometry: tubePatch(at(0.76), at(0.8), -180, 180, 0.004, 1, 22, "v"),
          color: COLORS.reflective,
        },
        { geometry: blob(0.03, 0.03, 0.035, ...tubePoint(at(0), 0, -0.02)), color: COLORS.black },
        { geometry: tubePatch(at(3.62), at(4.3), 62, 69, 0.005, 12, 2), color: COLORS.reflective },
        { geometry: ovalPatch(bowPatch, -49, 0.115, 0.115), color: COLORS.black },
        { geometry: ovalPatch(at(3.2), 42, 0.058, 0.058), color: COLORS.black },
        {
          geometry: tubePatch(at(3.76), at(4.38), 15, 59, 0.005, 16, 8),
          color: COLORS.orange,
          art: "rnli",
        },
        {
          geometry: tubePatch(at(0.88), at(1.32), 41, 69, 0.005, 8, 6),
          color: COLORS.orange,
          art: "number",
        },
        {
          geometry: tubePatch(at(1.82), at(2.22), 37, 58, 0.005, 8, 5),
          color: COLORS.orange,
          art: "lifeboats",
        },
        {
          geometry: tubePatch(at(1.95), at(2.09), 59, 80, 0.007, 4, 4),
          color: COLORS.white,
          art: "flag",
        },
      );
      for (const distance of [0.6, 1.52, 2.62, 3.52]) addHandle(at(distance), 31);
      addHandle(at(0.36), 88, 0.1);
      addLifeline(side, 0.84, 1.34);
      addLifeline(side, 1.72, 2.4);
      addOar(at);
    }
    addBowRopes();
  }

  /** Lash an oar along the top of the tube, its blade held in a black sleeve. */
  function addOar(at) {
    const along = (distance, lift = 0.032) => tubePoint(at(distance), 99, lift);
    const [x, y, z] = along(0.98, 0.03);
    matteParts.push(
      { geometry: cord([along(1.05), along(1.8), along(2.95)], 0.019), color: COLORS.wood },
      { geometry: blob(0.075, 0.013, 0.24, x, y, z), color: COLORS.wood },
      {
        geometry: sweep([along(2.72), along(2.98)], [0.036, 0.042], { steps: 2 }),
        color: COLORS.black,
      },
      { geometry: blob(0.042, 0.042, 0.02, ...along(2.98)), color: COLORS.black },
      { geometry: tubePatch(at(0.92), at(1.12), 74, 124, 0.045, 3, 5), color: COLORS.black },
    );
    for (const strap of [1.55, 2.2])
      matteParts.push({
        geometry: sweep([along(strap), along(strap + 0.07)], [0.026, 0.026], { steps: 2 }),
        color: COLORS.black,
      });
  }

  /** Rig the steel fairlead, grab line and painter at the bow. */
  function addBowRopes() {
    const point = (across, angle, lift) => tubePoint(bowDistance + across, angle, lift);
    const [, fairleadY, fairleadZ] = point(0, 66, 0.012);
    glossyParts.push(
      {
        geometry: new THREE.BoxGeometry(0.13, 0.014, 0.06)
          .rotateX(0.42)
          .translate(0, fairleadY, fairleadZ),
        color: COLORS.steel,
      },
      {
        geometry: cord(
          [
            [-0.05, fairleadY, fairleadZ],
            [-0.045, fairleadY + 0.03, fairleadZ + 0.02],
            [0.045, fairleadY + 0.03, fairleadZ + 0.02],
            [0.05, fairleadY, fairleadZ],
          ],
          0.009,
        ),
        color: COLORS.steel,
      },
    );
    const grabLine = [
      point(-0.42, -49, 0.012),
      point(-0.36, -52, 0.04),
      point(-0.18, -58, 0.05),
      point(0, -60, 0.055),
      point(0.18, -58, 0.05),
      point(0.36, -52, 0.04),
      point(0.42, -49, 0.012),
    ];
    const painter = [
      [0, fairleadY + 0.024, fairleadZ + 0.012],
      point(-0.06, 55, 0.02),
      point(-0.18, 35, 0.02),
      point(-0.28, 5, 0.045),
      point(-0.22, -30, 0.03),
      point(-0.04, -56, 0.06),
    ];
    matteParts.push(
      { geometry: cord(grabLine, 0.011, 24), color: COLORS.rope },
      { geometry: cord(painter, 0.011, 28), color: COLORS.rope },
    );
    for (const across of [-0.42, 0.42])
      matteParts.push({
        geometry: blob(0.022, 0.022, 0.022, ...point(across, -49, 0.018), 8, 6),
        color: COLORS.rope,
      });
  }

  /* ---------- Hull, deck and fittings ---------- */

  /** Build the soft V hull with its black keel and chafing strips, closing against the underside of the tubes. */
  function addHull() {
    const keelHeight = (z) => lerp(-0.2, 0.36, Math.pow(smoothstep(0.1, 2.5, z), 1.35));
    const transomDistance = portDistanceAt(-1.72);
    const section = (across, v, drop = 0) => {
      const distance = lerp(transomDistance, bowDistance - 0.02, v);
      const [x, y, z] = tubePoint(distance, -112);
      const keel = Math.min(keelHeight(z), y);
      return [across * x, lerp(keel, y, Math.pow(Math.abs(across), 1.15)) - drop, z];
    };
    const strip = (from, to, drop, color) =>
      glossyParts.push({
        geometry: surface(6, 30, (u, v) => section(lerp(from, to, u), v, drop)),
        color,
      });
    strip(-1, -0.2, 0, COLORS.orange);
    strip(0.2, 1, 0, COLORS.orange);
    strip(-0.24, 0.24, 0.012, COLORS.black);
    for (const side of [1, -1]) strip(side * 0.52, side * 0.66, 0.008, COLORS.black);

    const deck = surface(2, 12, (u, v) => {
      const z = lerp(-1.74, 1.7, v);
      const [x] = tubeCurve.getPointAt(portDistanceAt(z) / tubeLength).toArray();
      return [lerp(1, -1, u) * (x - 0.06), 0.13 + smoothstep(0.8, 1.7, z) * 0.12, z];
    });
    matteParts.push({ geometry: deck, color: COLORS.deck });
  }

  /** Fit the transom, stowed gear, fuel bag and aerials. */
  function addFittings() {
    glossyParts.push(
      { geometry: boxAt(1.2, 0.42, 0.05, 0, 0.28, -1.72), color: COLORS.transom },
      { geometry: boxAt(0.4, 0.13, 0.06, 0, 0.53, -1.72), color: COLORS.transom },
      { geometry: boxAt(0.3, 0.2, 0.02, 0, 0.47, -1.685), color: COLORS.grey },
      { geometry: boxAt(0.36, 0.26, 0.02, 0, 0.42, -1.755), color: COLORS.grey },
    );
    matteParts.push(
      { geometry: pillow(0.17, 0.13, 0.24, 0.4, 0.28, -1.38), color: COLORS.softBlack },
      { geometry: boxAt(0.05, 0.27, 0.49, 0.4, 0.285, -1.38), color: 0x3a3d41 },
      {
        geometry: cord(
          [
            [0.4, 0.4, -1.5],
            [0.25, 0.5, -1.6],
            [0.12, 0.62, -1.72],
            [0.06, 0.68, -1.85],
          ],
          0.013,
        ),
        color: COLORS.black,
      },
      { geometry: pillow(0.14, 0.09, 0.2, -0.38, 0.22, -1.45), color: COLORS.softBlack },
      { geometry: pillow(0.11, 0.08, 0.16, 0.06, 0.21, -0.42), color: 0xe08a00 },
      { geometry: boxAt(0.225, 0.02, 0.04, 0.06, 0.295, -0.42), color: COLORS.black },
    );
    for (const side of [1, -1]) {
      glossyParts.push({
        geometry: new THREE.CapsuleGeometry(0.075, 1.35, 3, 10)
          .rotateX(Math.PI / 2)
          .translate(side * 0.5, 0.2, -0.2),
        color: COLORS.orange,
      });
      for (const z of [-0.7, -0.2, 0.3])
        glossyParts.push({
          geometry: new THREE.CylinderGeometry(0.079, 0.079, 0.04, 14)
            .rotateX(Math.PI / 2)
            .translate(side * 0.5, 0.2, z),
          color: COLORS.black,
        });
      glossyParts.push({
        geometry: cord(
          [
            [side * 0.4, 0.34, -1.68],
            [side * 0.4, 0.38, -1.645],
            [side * 0.4, 0.24, -1.645],
            [side * 0.4, 0.28, -1.68],
          ],
          0.012,
        ),
        color: COLORS.black,
      });
      matteParts.push(
        {
          geometry: rodBetween([side * 0.5, 0.42, -1.68], [side * 0.5, 0.56, -1.69], 0.02, 8),
          color: COLORS.steel,
        },
        {
          geometry: rodBetween(
            [side * 0.5, 0.5, -1.69],
            [side * 0.55, 1.98, -1.83],
            0.012,
            6,
            0.007,
          ),
          color: 0xf4f4f1,
        },
        {
          geometry: new THREE.CylinderGeometry(0.02, 0.014, 0.05, 8).translate(
            side * 0.55,
            1.99,
            -1.831,
          ),
          color: COLORS.black,
        },
      );
    }
  }

  /* ---------- Dodger and console ---------- */

  const HATCH_FRONT = [0.21, 0.845, 1.76];
  const HATCH_AFT = [0.18, 0.99, 0.84];
  const COVER_AFT_Z = 0.42;

  /** Find where the dodger meets the top of the port tube, given a distance along it. */
  const coverEdge = (distance) => tubePoint(distance, 94, 0.004);

  /**
   * Stretch a taut panel between a run of the port tube and a straight edge of the hatch, sagging slightly in the middle.
   * @param {number[]} distances Start and end along the tube.
   * @param {number[][]} edge Start and end points on the hatch, which may be the same.
   * @param {number} side 1 for port, -1 for the mirrored starboard panel.
   */
  function coverPanel(distances, edge, side) {
    return surface(10, 6, (u, v) => {
      const across = side > 0 ? 1 - u : u;
      const low = coverEdge(lerp(...distances, across));
      const high = edge[0].map((value, axis) => lerp(value, edge[1][axis], across));
      const [x, y, z] = low.map((value, axis) => lerp(value, high[axis], v));
      const ruck =
        Math.sin(across * 23 + v * 5) * 0.005 * Math.sin(v * Math.PI) * Math.sin(across * Math.PI);
      return [side * x, y - Math.sin(v * Math.PI) ** 2 * 0.022 + ruck, z];
    });
  }

  /** Build the faceted fabric dodger: a flat top sloping up to the console, with taut panels down to the tubes. */
  function addDodger() {
    const mirror = ([x, y, z], side) => [side * x, y, z];
    const shoulder = bowDistance - 0.3;
    const corner = portDistanceAt(1.62);
    const quarter = portDistanceAt(0.98);
    const aft = portDistanceAt(COVER_AFT_Z);
    const top = surface(2, 4, (u, v) => {
      const [x, y, z] = HATCH_FRONT.map((value, axis) => lerp(value, HATCH_AFT[axis], 1 - v));
      return [x * lerp(1, -1, 1 - u), y, z];
    });
    matteParts.push({ geometry: top, color: COLORS.fabric });
    for (const side of [1, -1]) {
      const frontMiddle = [0, HATCH_FRONT[1], HATCH_FRONT[2]];
      const panels = [
        [
          [bowDistance, shoulder],
          [frontMiddle, HATCH_FRONT],
        ],
        [
          [shoulder, corner],
          [HATCH_FRONT, HATCH_FRONT],
        ],
        [
          [corner, quarter],
          [HATCH_FRONT, HATCH_AFT],
        ],
        [
          [quarter, aft],
          [HATCH_AFT, HATCH_AFT],
        ],
      ];
      for (const [distances, edge] of panels)
        matteParts.push({ geometry: coverPanel(distances, edge, side), color: COLORS.fabric });
      matteParts.push({
        geometry: tubePatch(
          onSide(side, aft - 0.05),
          onSide(side, bowDistance - 0.2),
          72,
          91,
          (v) => (v === 0 || v === 1 ? 0 : 0.012),
          28,
          5,
        ),
        color: COLORS.black,
      });

      const hatchAft = mirror([HATCH_AFT[0], HATCH_AFT[1] + 0.004, HATCH_AFT[2]], side);
      const lashing = [
        hatchAft,
        mirror(coverEdge(quarter - 0.05), side),
        tubePoint(onSide(side, 3.2), 42, 0.02),
      ];
      lashing.splice(
        1,
        0,
        lashing[0].map(
          (value, axis) => lerp(value, lashing[1][axis], 0.5) + (axis === 1 ? 0.002 : 0),
        ),
      );
      lashing[2][1] += 0.016;
      matteParts.push(
        { geometry: cord(lashing, 0.013, 18), color: COLORS.black },
        { geometry: cord([mirror(HATCH_FRONT, side), hatchAft], 0.009, 4), color: COLORS.black },
        { geometry: cord([hatchAft, mirror(coverEdge(aft), side)], 0.018, 8), color: COLORS.black },
      );
    }
    matteParts.push({
      geometry: cord([mirror(HATCH_AFT, 1), mirror(HATCH_AFT, -1)], 0.018, 3),
      color: COLORS.black,
    });
    addHatch();
    addConsole();
  }

  /** Set the flat hatch panel on top of the dodger. */
  function addHatch() {
    const rise = HATCH_AFT[1] - HATCH_FRONT[1];
    const run = HATCH_FRONT[2] - HATCH_AFT[2];
    const place = (geometry, along, lift) =>
      geometry
        .translate(0, lift, 0)
        .rotateX(Math.atan2(rise, run))
        .translate(
          0,
          lerp(HATCH_AFT[1], HATCH_FRONT[1], along),
          lerp(HATCH_AFT[2], HATCH_FRONT[2], along),
        );
    matteParts.push(
      {
        geometry: place(new THREE.BoxGeometry(0.36, 0.016, 0.62), 0.42, 0.006),
        color: COLORS.black,
      },
      {
        geometry: place(new THREE.BoxGeometry(0.325, 0.02, 0.585), 0.42, 0.014),
        color: COLORS.hatch,
      },
      {
        geometry: place(new THREE.BoxGeometry(0.09, 0.004, 0.05), 0.3, 0.026),
        color: COLORS.steel,
      },
    );
    for (const x of [-0.1, 0.1])
      matteParts.push(
        {
          geometry: place(new THREE.BoxGeometry(0.05, 0.008, 0.07), 0.74, 0.024),
          color: COLORS.steel,
        },
        {
          geometry: place(new THREE.BoxGeometry(0.03, 0.02, 0.03).translate(x, 0, 0), 0.12, 0.03),
          color: COLORS.black,
        },
      );
  }

  /** Close the back of the dodger with the peaked black console and its dark side cheeks. */
  function addConsole() {
    const top = [HATCH_AFT[0] - 0.005, HATCH_AFT[1] - 0.012, HATCH_AFT[2] - 0.004];
    const foot = [0.36, 0.13, 0.6];
    const face = surface(2, 4, (u, v) => {
      const [x, y, z] = foot.map((value, axis) => lerp(value, top[axis], v));
      return [lerp(x, -x, u), y, z];
    });
    matteParts.push({ geometry: face, color: COLORS.white, art: "console" });
    const outer = coverEdge(portDistanceAt(COVER_AFT_Z));
    const outerFoot = [0.62, 0.13, 0.46];
    for (const side of [1, -1]) {
      const cheek = surface(4, 6, (u, v) => {
        const inner = foot.map((value, axis) => lerp(value, top[axis], v));
        const outside = outerFoot.map((value, axis) =>
          lerp(value, outer[axis], Math.min(1, v * 1.6)),
        );
        const meeting =
          v < 0.625
            ? outside
            : outer.map((value, axis) => lerp(value, top[axis], (v - 0.625) / 0.375));
        return inner.map((value, axis) => lerp(value, meeting[axis], u) * (axis === 0 ? side : 1));
      });
      matteParts.push({ geometry: cheek, color: COLORS.softBlack });
      matteParts.push({
        geometry: cord(
          [foot, top].map(([x, y, z]) => [side * x, y, z - 0.004]),
          0.014,
          3,
        ),
        color: COLORS.fabric,
      });
    }
    glossyParts.push({
      geometry: cord(
        [
          [0.1, 0.935, 0.81],
          [0.09, 0.925, 0.73],
          [-0.09, 0.925, 0.73],
          [-0.1, 0.935, 0.81],
        ],
        0.013,
      ),
      color: COLORS.black,
    });
  }

  /* ---------- Outboard ---------- */

  const TILLER_GRIP = new THREE.Vector3(-0.1, 0.2, 0.6);

  /** Build the steerable outboard, pivoting about the transom. */
  function addOutboard() {
    const engine = new THREE.Group();
    engine.position.set(0, 0.55, -1.84);
    const cowlShape = new THREE.Shape();
    cowlShape.moveTo(-0.25, 0);
    cowlShape.lineTo(0.2, 0);
    cowlShape.lineTo(0.215, 0.2);
    cowlShape.quadraticCurveTo(0.21, 0.29, 0.13, 0.3);
    cowlShape.lineTo(-0.2, 0.33);
    cowlShape.quadraticCurveTo(-0.29, 0.32, -0.29, 0.22);
    cowlShape.lineTo(-0.25, 0);
    const cowl = new THREE.ExtrudeGeometry(cowlShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelSize: 0.035,
      bevelThickness: 0.045,
      bevelSegments: 3,
      curveSegments: 5,
    });
    cowl
      .translate(0, 0, -0.1)
      .rotateY(-Math.PI / 2)
      .scale(1, 0.88, 1)
      .translate(0, 0.19, -0.17);
    const leg = surface(
      14,
      5,
      (u, v) => {
        const turn = -u * 2 * Math.PI;
        const [y, halfWidth, halfLength, z] = [
          [-0.92, 0.028, 0.11, -0.19],
          [-0.7, 0.036, 0.13, -0.19],
          [-0.45, 0.05, 0.12, -0.17],
          [-0.2, 0.068, 0.13, -0.16],
          [0, 0.1, 0.17, -0.16],
          [0.1, 0.13, 0.22, -0.17],
        ][Math.round(v * 5)];
        return [Math.cos(turn) * halfWidth, y, z + Math.sin(turn) * halfLength];
      },
      "u",
    );
    const parts = [
      { geometry: cowl, color: COLORS.grey },
      { geometry: pillow(0.15, 0.07, 0.26, 0, 0.125, -0.19), color: COLORS.black },
      { geometry: boxAt(0.297, 0.012, 0.47, 0, 0.235, -0.19), color: 0xb01420 },
      { geometry: leg, color: COLORS.black },
      { geometry: pillow(0.11, 0.012, 0.2, 0, -0.66, -0.25), color: COLORS.black },
      { geometry: blob(0.05, 0.055, 0.2, 0, -0.88, -0.2), color: COLORS.black },
      { geometry: blob(0.012, 0.14, 0.09, 0, -0.98, -0.22), color: COLORS.black },
      { geometry: boxAt(0.2, 0.3, 0.05, 0, -0.08, 0.03), color: COLORS.black },
      { geometry: boxAt(0.05, 0.1, 0.12, 0.08, 0.05, 0.08), color: 0x3a3d40 },
      {
        geometry: sweep(
          [
            [0, 0.12, 0.02],
            [-0.03, 0.17, 0.2],
            [-0.085, 0.193, 0.5],
          ],
          [0.032, 0.026, 0.02],
        ),
        color: COLORS.black,
      },
      {
        geometry: sweep(
          [
            [-0.08, 0.19, 0.47],
            [-0.115, 0.205, 0.68],
          ],
          [0.024, 0.027],
          { steps: 3 },
        ),
        color: 0x303336,
      },
      { geometry: blob(0.026, 0.026, 0.012, -0.115, 0.205, 0.68), color: 0x303336 },
    ];
    for (const side of [1, -1])
      parts.push({
        geometry: new THREE.PlaneGeometry(0.37, 0.2)
          .rotateY((side * Math.PI) / 2)
          .translate(side * 0.1485, 0.345, -0.18),
        color: COLORS.grey,
        art: "cowl",
      });
    parts.push({
      geometry: new THREE.PlaneGeometry(0.2, 0.06)
        .rotateY(Math.PI)
        .rotateX(0.18)
        .translate(0, 0.33, -0.492),
      color: COLORS.grey,
      art: "rnli",
    });
    addMesh(compose(parts), glossy, engine);

    const propeller = new THREE.Group();
    propeller.position.set(0, -0.88, -0.41);
    const blades = [0, 1, 2].map((i) => ({
      geometry: blob(0.045, 0.085, 0.012, 0, 0, 0, 8, 5)
        .rotateY(0.5)
        .translate(0, 0.08, 0)
        .rotateZ((i * Math.PI * 2) / 3),
      color: 0x3b3e41,
    }));
    addMesh(
      compose([
        ...blades,
        { geometry: blob(0.035, 0.035, 0.06, 0, 0, 0, 8, 6), color: COLORS.black },
      ]),
      glossy,
      propeller,
    );
    engine.add(propeller);
    root.add(engine);
    return { engine, propeller };
  }

  /** Fly the house flag from the starboard aerial; its cloth is animated each frame. */
  function addFlag() {
    const geometry = new THREE.PlaneGeometry(0.4, 0.26, 12, 4).translate(-0.2, 0, 0);
    mapToAtlas(geometry, "flag");
    geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(
        new Float32Array(geometry.attributes.position.count * 3).fill(1),
        3,
      ),
    );
    WeirPool.util.keepShape(geometry);
    const cloth = addMesh(geometry, matte);
    cloth.position.set(-0.546, 1.82, -1.83);
    cloth.rotation.y = -Math.PI / 2;
    return { cloth, rest: geometry.attributes.position.array.slice() };
  }

  /* ---------- Crew ---------- */

  /**
   * Seat the helm on the starboard tube with a hand on the tiller, and kneel two crew behind the console.
   * @returns {object[]} Each crew member's person, head and flex, with the hips' position in the boat and a glance pattern.
   */
  function addCrew() {
    const gripAt = (hips, point, bar, elbow) => ({
      at: point.map((value, axis) => value - hips[axis]),
      bar,
      elbow,
    });
    const dodgerEdge = [0.6, -0.44, -0.42];
    const helm = [-0.57, 0.585, -0.95];
    const port = [0.31, 0.45, 0.02];
    const starboard = [-0.31, 0.5, 0.14];
    const tiller = TILLER_GRIP.clone()
      .add(new THREE.Vector3(0, 0.55, -1.84))
      .toArray();
    const members = [
      {
        hips: helm,
        kit: { skin: "#c98a68", hair: "#4a3222", facialHair: "beard" },
        pose: {
          pitch: 17,
          curve: 17,
          twist: 20,
          sway: 4,
          hunch: 0.03,
          look: [3, -3],
          hands: {
            left: gripAt(helm, tiller, [-0.17, 0.08, 1], [1, -0.35, -0.5]),
            right: gripAt(helm, [-0.722, 0.552, -0.63], [0, 0, 1], [-1, 0.1, -0.5]),
          },
          feet: {
            left: { at: [0.42, -0.36, 0.2], knee: [0.3, 0.5, 1], toes: [0.5, 0, 1] },
            right: { at: [0.2, -0.36, 0.46], knee: [-0.2, 0.5, 1], toes: [0.1, 0, 1] },
          },
        },
      },
      {
        hips: port,
        kit: { skin: "#d8a180", hair: "#7a4a26", facialHair: "stubble" },
        pose: {
          pitch: 20,
          curve: 17,
          twist: -7,
          sway: 3,
          hunch: 0.045,
          look: [-4, -2],
          hands: {
            left: gripAt(port, [0.5, 0.765, 0.615], dodgerEdge, [1, -0.5, -0.4]),
            right: gripAt(port, [0.05, 0.925, 0.73], [1, 0, 0], [-0.5, -1, -0.2]),
          },
          feet: {
            left: { at: [0.17, -0.21, -0.1], knee: [0.3, -0.3, 1], toes: [0.1, -0.35, -1] },
            right: { at: [-0.14, -0.21, -0.06], knee: [-0.25, -0.3, 1], toes: [0, -0.35, -1] },
          },
        },
      },
      {
        hips: starboard,
        kit: { skin: "#7d4d33", hair: "#1d1512" },
        pose: {
          pitch: 25,
          curve: 13,
          twist: 12,
          sway: -4,
          hunch: 0.035,
          look: [9, -4],
          hands: {
            left: gripAt(starboard, [-0.05, 0.925, 0.73], [1, 0, 0], [0.4, -1, -0.2]),
            right: gripAt(starboard, [-0.722, 0.565, 0.42], [0, 0, 1], [-1, -0.2, -0.4]),
          },
          feet: {
            left: { at: [0.13, -0.26, -0.12], knee: [0.2, -0.3, 1], toes: [0, -0.35, -1] },
            right: { at: [-0.12, -0.275, 0.2], knee: [-0.5, 0.4, 1], toes: [-0.2, 0, 1] },
          },
        },
      },
    ];
    return members.map(({ hips, kit, pose }, i) => {
      const { person, head, flex } = WeirPool.people.createPerson({ pose, kit });
      person.position.set(...hips);
      root.add(person);
      return { person, head, flex, hips, seed: i * 2.3 };
    });
  }

  addTubes();
  addHull();
  addFittings();
  addDodger();
  addMesh(compose(glossyParts), glossy);
  addMesh(compose(matteParts), matte);
  const { engine, propeller } = addOutboard();
  const flag = addFlag();
  const crew = addCrew();
  const tillerGrip = new THREE.Vector3();
  const ride = { lift: 0, liftSpeed: 0, lastHeight: null, lastSpeed: 0, roll: 0, turn: 0 };

  /** Track how hard the boat is bouncing and turning, as a sprung body would feel it. */
  function feelRide(motion, dt) {
    const height = motion.y ?? 0;
    const speed =
      dt > 0 && ride.lastHeight !== null ? (height - ride.lastHeight) / dt : ride.lastSpeed;
    const jolt = clamp(speed - ride.lastSpeed, -0.8, 0.8);
    Object.assign(ride, { lastHeight: height, lastSpeed: speed });
    ride.liftSpeed += jolt * 0.55 - (ride.lift * 90 + ride.liftSpeed * 11) * dt;
    ride.lift = clamp(ride.lift + ride.liftSpeed * dt, -0.03, 0.06);
    ride.roll = THREE.MathUtils.damp(ride.roll, motion.roll, 5, dt);
    ride.turn = THREE.MathUtils.damp(ride.turn, motion.steering, 4, dt);
  }

  /** An occasional look aside: nothing for most of a cycle, then a smooth turn out and back. */
  function glanceAt(time, seed) {
    const cycle = (time / 7 + seed) % 1;
    const direction = Math.floor(time / 7 + seed) % 2 ? 1 : -1;
    return direction * smoothstep(0.62, 0.68, cycle) * (1 - smoothstep(0.84, 0.92, cycle));
  }

  /** Brace the crew: sinking on jolts, leaning into turns with level heads, and the helm's hand staying on the tiller. */
  function braceCrew(motion, time) {
    engine.updateMatrix();
    tillerGrip.copy(TILLER_GRIP).applyMatrix4(engine.matrix);
    const effort = Math.min(1, motion.speed / 8);
    crew.forEach(({ flex, hips, seed }, i) => {
      const isHelm = i === 0;
      const sway =
        Math.sin(time * 1.7 + seed) * 0.8 + Math.sin(time * 6.3 + seed * 3) * 0.5 * effort;
      const rollDegrees = THREE.MathUtils.radToDeg(ride.roll);
      flex({
        pitch: ride.lift * 130 + sway,
        roll: clamp(ride.turn * (isHelm ? 3 : 9) + rollDegrees * 0.5, -14, 14) + sway * 0.5,
        twist: ride.turn * (isHelm ? -13 : 4),
        drop: ride.lift,
        look: [
          ride.turn * 20 + glanceAt(time, seed) * 32,
          clamp(THREE.MathUtils.radToDeg(motion.pitch) * 0.7, -10, 10),
        ],
        level: clamp(rollDegrees * 0.8, -14, 14),
        hands: isHelm
          ? { left: tillerGrip.toArray().map((value, axis) => value - hips[axis]) }
          : undefined,
      });
    });
  }

  /**
   * Animate the outboard, flag and crew to match the boat's motion.
   * @param {object} motion Steering (-1 to 1, positive to port), throttle, speed, height (y), roll, pitch, and how far the
   *   engine is tilted up in radians (engineTilt), when it does not run.
   * @param {number} time Seconds since the start.
   * @param {number} dt Seconds since the last frame.
   */
  function animate(motion, time, dt) {
    engine.rotation.y = THREE.MathUtils.damp(engine.rotation.y, -motion.steering * 0.3, 10, dt);
    engine.rotation.x = motion.engineTilt;
    if (!motion.engineTilt) propeller.rotation.z += (motion.throttle * 60 + 4) * dt;
    const { position } = flag.cloth.geometry.attributes;
    const flap = 5 + motion.speed * 1.6;
    for (let i = 0; i < position.count; i++) {
      const x = flag.rest[i * 3];
      position.setZ(i, Math.sin(x * 16 + time * flap) * -x * 0.16);
    }
    position.needsUpdate = true;
    flag.cloth.geometry.computeVertexNormals();
    feelRide(motion, dt);
    braceCrew(motion, time);
  }

  return { root, crew, animate };
};
