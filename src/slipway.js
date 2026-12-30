/*
 * The lifeboat station's slipway, with its launch tractor, trailer and driver.
 * The tractor faces the river with the trailer coupled to its nose, so that it pushes the trailer down into the water.
 * Rig axes: origin on the concrete under the tractor's rear axle, +Z down the slip (tractor forward), +X tractor's left, +Y out of the slope.
 */
WeirPool.createSlipway = () => {
  const {
    canvasTexture,
    mergeParts,
    boxAt,
    rodBetween,
    seededRandom,
    lerp,
    smoothstep,
    clamp,
    wrapAngle,
  } = WeirPool.util;
  const { LEVELS, SLIPWAY } = WeirPool.world;
  const {
    SLIP_LENGTH,
    REAR_AXLE_ALONG,
    PUSH_COUPLING,
    TRAILER,
    HOOPS,
    CRADLE,
    leadingZ,
    slipPoint,
    rampHeight,
  } = WeirPool.launchRig;

  const COLORS = {
    blue: 0x2a6fd4,
    black: 0x141517,
    softBlack: 0x1f2124,
    tyre: 0x222120,
    engine: 0x292b2d,
    rim: 0xa9a799,
    galvanised: 0x93999a,
    seat: 0x8b9094,
    redHook: 0xd0341c,
    amber: 0xff8a12,
    white: 0xffffff,
    concrete: 0xc9c5b8,
    algae: 0x4a5233,
  };
  const DEGREES = Math.PI / 180;
  const HALF_WIDTH = SLIPWAY.width / 2;
  const WATERLINE = (SLIP_LENGTH * SLIPWAY.topHeight) / (SLIPWAY.topHeight - SLIPWAY.bottomHeight);

  /** Metres within which the driver waves to the lifeboat. */
  const WAVE_DISTANCE = 70;

  /** Artwork regions in the shared texture as [x, y, width, height] pixels. The rest of it is white. */
  const ATLAS_SIZE = 1024;
  const ARTWORK = {
    flag: [8, 8, 420, 280],
    stripe: [8, 300, 640, 180],
    grille: [8, 500, 300, 400],
    lamp: [330, 500, 200, 400],
    plate: [560, 630, 300, 80],
    mesh: [560, 730, 400, 240],
  };
  const PLAIN_UV = [0.985, 0.985];
  const EDGE_INSET = 6;

  const random = seededRandom(51);
  const atlas = canvasTexture(ATLAS_SIZE, ATLAS_SIZE, drawAtlas);
  const textured = { vertexColors: true, map: atlas, side: THREE.DoubleSide };
  const paint = new THREE.MeshPhysicalMaterial({
    ...textured,
    roughness: 0.38,
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.7,
  });
  const matte = new THREE.MeshStandardMaterial({
    ...textured,
    roughness: 0.85,
    envMapIntensity: 0.75,
  });
  const metal = new THREE.MeshStandardMaterial({ ...textured, roughness: 0.48, metalness: 0.55 });
  const beaconMaterial = new THREE.MeshStandardMaterial({
    color: 0x0c3fd0,
    emissive: 0x2f7bff,
    roughness: 0.2,
    transparent: true,
    opacity: 0.92,
  });

  /** How far the rig has rolled from where it is parked, in metres, which turns its wheels. */
  const rolled = { value: 0 };
  const wheelShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  for (const material of [paint, matte, metal, wheelShadow]) material.onBeforeCompile = turnWheels;

  const group = new THREE.Group();
  const downhill = new THREE.Vector3();
  const parked = new THREE.Vector3();
  const rig = createRig();
  const paintParts = [];
  const matteParts = [];
  const metalParts = [];

  /* ---------- Placement ---------- */

  /** Create the tilted frame in which the vehicles stand on flat ground, parked on the slip. */
  function createRig() {
    const frame = new THREE.Group();
    const origin = new THREE.Vector3(...slipPoint(REAR_AXLE_ALONG, 0, rampHeight(REAR_AXLE_ALONG)));
    parked.copy(origin);
    downhill
      .set(...slipPoint(REAR_AXLE_ALONG + 1, 0, rampHeight(REAR_AXLE_ALONG + 1)))
      .sub(origin)
      .normalize();
    const left = new THREE.Vector3(...slipPoint(REAR_AXLE_ALONG, 1, origin.y))
      .sub(origin)
      .normalize();
    const outward = new THREE.Vector3().crossVectors(downhill, left);
    frame.position.copy(origin);
    frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, outward, downhill));
    group.add(frame);
    return frame;
  }

  /**
   * Make a material turn the wheels as the rig rolls, so that all of it stays in the same few meshes. Each vertex of a wheel
   * carries the height and position of its axle and one over its radius; the third number is 0 for everything else.
   */
  function turnWheels(shader) {
    shader.uniforms.rolled = rolled;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec3 axle;
        uniform float rolled;
        vec3 turnedOnAxle(vec3 v) {
          float turn = rolled * axle.z, s = sin(turn), c = cos(turn);
          return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        if (rolled != 0.0) objectNormal = turnedOnAxle(objectNormal);`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        if (rolled != 0.0) transformed = turnedOnAxle(transformed - vec3(0.0, axle.xy)) + vec3(0.0, axle.xy);`,
      );
  }

  /* ---------- Artwork ---------- */

  /** Paint every marking into one white texture, so it can sit on parts of any colour. */
  function drawAtlas(context, width, height) {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    const painters = {
      flag: drawHouseFlag,
      stripe: drawModelStripe,
      grille: drawGrille,
      lamp: drawHeadlamp,
      plate: drawPlate,
      mesh: drawWinchGuard,
    };
    for (const [name, draw] of Object.entries(painters)) {
      const [x, y, w, h] = ARTWORK[name];
      context.save();
      context.translate(x, y);
      context.beginPath();
      context.rect(0, 0, w, h);
      context.clip();
      draw(context, w, h);
      context.restore();
    }
  }

  /** Draw the house flag: white, a red cross edged in blue, red initials and a gold anchor and crown. */
  function drawHouseFlag(context, width, height) {
    const bar = height * 0.24;
    for (const [color, thickness] of [
      ["#0f2f80", bar * 1.35],
      ["#cf0f26", bar],
    ]) {
      context.fillStyle = color;
      context.fillRect(0, height / 2 - thickness / 2, width, thickness);
      context.fillRect(width / 2 - thickness / 2, 0, thickness, height);
    }
    context.fillStyle = "#cf0f26";
    context.font = `700 ${height * 0.33}px Arial, Helvetica, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    [
      ["R", 0.19, 0.18],
      ["N", 0.81, 0.18],
      ["L", 0.19, 0.84],
      ["I", 0.81, 0.84],
    ].forEach(([letter, x, y]) => context.fillText(letter, width * x, height * y));
    context.strokeStyle = context.fillStyle = "#f2c230";
    context.lineWidth = height * 0.035;
    context.beginPath();
    context.moveTo(width / 2, height * 0.4);
    context.lineTo(width / 2, height * 0.68);
    context.arc(width / 2, height * 0.56, height * 0.12, Math.PI / 2, Math.PI * 0.05, true);
    context.moveTo(width / 2, height * 0.68);
    context.arc(width / 2, height * 0.56, height * 0.12, Math.PI / 2, Math.PI * 0.95);
    context.stroke();
    context.fillRect(width * 0.455, height * 0.3, width * 0.09, height * 0.09);
  }

  /** Draw the maker's name and model over a tapering yellow swoosh, on bonnet blue. */
  function drawModelStripe(context, width, height) {
    context.fillStyle = `#${COLORS.blue.toString(16).padStart(6, "0")}`;
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#f3b51b";
    context.beginPath();
    context.moveTo(0, height * 0.1);
    context.quadraticCurveTo(width * 0.6, height * 0.2, width, height * 0.95);
    context.lineTo(width * 0.8, height * 0.95);
    context.quadraticCurveTo(width * 0.5, height * 0.38, 0, height * 0.1);
    context.fill();
    context.fillStyle = "#dfe6ee";
    context.font = `italic 700 ${height * 0.24}px Arial, Helvetica, sans-serif`;
    context.fillText("NEW HOLLAND", width * 0.02, height * 0.72);
    context.font = `italic 700 ${height * 0.2}px Arial, Helvetica, sans-serif`;
    context.fillText("TC45", width * 0.02, height * 0.95);
  }

  /** Draw the black radiator grille with its upright ribs. */
  function drawGrille(context, width, height) {
    context.fillStyle = "#17191b";
    context.fillRect(0, 0, width, height);
    for (let i = 0; i < 9; i++) {
      const x = ((i + 0.5) / 9) * width;
      const shine = context.createLinearGradient(x - 16, 0, x + 16, 0);
      shine.addColorStop(0, "#08090a");
      shine.addColorStop(0.5, "#3b3f43");
      shine.addColorStop(1, "#08090a");
      context.fillStyle = shine;
      context.fillRect(x - 14, height * 0.04, 28, height * 0.92);
    }
  }

  /** Draw a tall headlamp: a small round lamp above a large faceted reflector. */
  function drawHeadlamp(context, width, height) {
    const backing = context.createLinearGradient(0, 0, 0, height);
    backing.addColorStop(0, "#8f999e");
    backing.addColorStop(1, "#e4eaec");
    context.fillStyle = backing;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "#4a5054";
    context.lineWidth = 12;
    context.strokeRect(0, 0, width, height);
    for (const [y, radius] of [
      [0.27, 0.3],
      [0.7, 0.4],
    ]) {
      const glow = context.createRadialGradient(
        width / 2,
        height * y,
        4,
        width / 2,
        height * y,
        width * radius,
      );
      glow.addColorStop(0, "#ffffff");
      glow.addColorStop(0.55, "#c4cdd1");
      glow.addColorStop(1, "#5d666b");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(width / 2, height * y, width * radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** Draw the wire mesh guard that covers the winch drum. */
  function drawWinchGuard(context, width, height) {
    context.fillStyle = "#24272a";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#a3a9ab";
    for (let x = 0; x < width; x += 25) context.fillRect(x, 0, 7, height);
    for (let y = 0; y < height; y += 40) context.fillRect(0, y, width, 9);
  }

  /** Draw the tractor's yellow fleet number plate. */
  function drawPlate(context, width, height) {
    context.fillStyle = "#f4d21c";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#111";
    context.font = `700 ${height * 0.85}px Arial, Helvetica, sans-serif`;
    context.textAlign = "center";
    context.fillText("TA62", width / 2, height * 0.8);
  }

  /* ---------- Geometry helpers ---------- */

  /**
   * Merge parts for the shared materials.
   * @param {Array<{geometry: THREE.BufferGeometry, color: number, art?: string, shade?: Function,
   *   axle?: {y: number, z: number, radius: number}}>} parts Each may show a region of artwork, have its colour varied by a
   *   shade function given x, y, z and a THREE.Color to change, or turn on an axle as the rig rolls.
   */
  function compose(parts) {
    const flat = parts.map((part) => ({
      ...part,
      geometry: part.geometry.index ? part.geometry.toNonIndexed() : part.geometry,
    }));
    for (const { geometry, art } of flat) mapToAtlas(geometry, art);
    const merged = mergeParts(flat);
    const axles = new Float32Array(merged.attributes.position.count * 3);
    let start = 0;
    for (const { geometry, color, shade, axle } of flat) {
      const { count } = geometry.attributes.position;
      if (shade) shadeVertices(merged, start, count, color, shade);
      if (axle)
        for (let i = start; i < start + count; i++)
          axles.set([axle.y, axle.z, 1 / axle.radius], i * 3);
      start += count;
    }
    merged.setAttribute("axle", new THREE.BufferAttribute(axles, 3));
    return merged;
  }

  /** Point a geometry's texture coordinates at a region of artwork, or at plain white. */
  function mapToAtlas(geometry, art) {
    const { position, uv } = geometry.attributes;
    const mapped = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      if (art) {
        const [x, y, width, height] = ARTWORK[art];
        mapped[i * 2] = (x + lerp(EDGE_INSET, width - EDGE_INSET, uv.getX(i))) / ATLAS_SIZE;
        mapped[i * 2 + 1] =
          1 - (y + lerp(EDGE_INSET, height - EDGE_INSET, 1 - uv.getY(i))) / ATLAS_SIZE;
      } else mapped.set(PLAIN_UV, i * 2);
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(mapped, 2));
  }

  /** Recolour a run of vertices with a shade function. */
  function shadeVertices(geometry, start, count, base, shade) {
    const { position, color } = geometry.attributes;
    const tint = new THREE.Color();
    for (let i = start; i < start + count; i++) {
      shade(position.getX(i), position.getY(i), position.getZ(i), tint.set(base));
      color.setXYZ(i, tint.r, tint.g, tint.b);
    }
  }

  /** Attach a mesh that casts and receives shadows. */
  function addMesh(geometry, material, parent = rig) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /**
   * Build a smooth grid surface from a function of u and v, each running 0 to 1.
   * @param {Function} pointAt Returns [x, y, z] for u and v; the surface faces the cross product of its u and v directions.
   * @param {boolean} [isClosed] Whether the u direction meets itself, to hide the join.
   */
  function surface(uSteps, vSteps, pointAt, isClosed = false) {
    const geometry = new THREE.PlaneGeometry(1, 1, uSteps, vSteps);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, ...pointAt(uv.getX(i), uv.getY(i)));
    geometry.computeVertexNormals();
    if (isClosed) joinSeam(geometry, uSteps, vSteps);
    return geometry;
  }

  /** Average the normals where a surface meets itself. */
  function joinSeam(geometry, uSteps, vSteps) {
    const { normal } = geometry.attributes;
    const first = new THREE.Vector3();
    const second = new THREE.Vector3();
    for (let row = 0; row <= vSteps; row++) {
      const a = row * (uSteps + 1);
      const b = a + uSteps;
      first.fromBufferAttribute(normal, a).add(second.fromBufferAttribute(normal, b)).normalize();
      normal.setXYZ(a, first.x, first.y, first.z);
      normal.setXYZ(b, first.x, first.y, first.z);
    }
  }

  /** Create an ellipsoid. */
  const blob = (rx, ry, rz, x, y, z, across = 10, down = 7) =>
    new THREE.SphereGeometry(1, across, down).scale(rx, ry, rz).translate(x, y, z);

  /** Create a softly squared-off block. */
  function pillow(rx, ry, rz, x, y, z, across = 10, down = 6) {
    const geometry = new THREE.SphereGeometry(1, across, down);
    const { position } = geometry.attributes;
    const square = (value) => Math.sign(value) * Math.sqrt(Math.abs(value));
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
   * @param {object} [options] Sides, steps, the span of the path to cover, an extra radius to grow by, and how deeply cloth creases.
   */
  function sweep(
    points,
    radii,
    { sides = 9, steps = 12, span = [0, 1], grow = 0, crease = 0 } = {},
  ) {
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
    const pointAt = (u, v) => {
      const t = lerp(...span, v);
      const turn = u * 2 * Math.PI;
      const tangent = curve.getTangentAt(t);
      const across = new THREE.Vector3().crossVectors(tangent, reference).normalize();
      const other = new THREE.Vector3().crossVectors(tangent, across);
      const place = t * (radii.length - 1);
      const index = Math.min(Math.floor(place), radii.length - 2);
      const fold = 1 + crease * Math.sin(t * 34 + Math.sin(turn + t * 5) * 1.6);
      const radius = lerp(radii[index], radii[index + 1], place - index) * fold + grow;
      return curve
        .getPointAt(t)
        .addScaledVector(across, Math.cos(turn) * radius)
        .addScaledVector(other, Math.sin(turn) * radius)
        .toArray();
    };
    return surface(sides, steps, pointAt, true);
  }

  /** Create a bent pipe or strap of even thickness through some points. */
  const cord = (points, radius, steps = 14, sides = 6) =>
    sweep(points, [radius, radius], { sides, steps });

  /** Join straight pipes through a list of points, with rounded elbows. */
  function pipe(points, radius, color) {
    const parts = points
      .slice(1)
      .map((point, i) => ({ geometry: rodBetween(points[i], point, radius, 7), color }));
    for (const point of points.slice(1, -1))
      parts.push({ geometry: blob(radius, radius, radius, ...point, 6, 4), color });
    return parts;
  }

  /** Spin a profile of [radius, offset] pairs round a wheel's axle, which lies along X. */
  const wheelLathe = (profile, segments = 22) =>
    new THREE.LatheGeometry(
      profile.map(([radius, offset]) => new THREE.Vector2(radius, offset)),
      segments,
    ).rotateZ(-Math.PI / 2);

  /* ---------- Slipway ---------- */

  /** Paint the ramp along its whole length: dry concrete, tyre marks, then the wet and weedy band by the water. */
  function createRampTexture() {
    return canvasTexture(512, 2048, (context, width, height) => {
      const at = (along) => (along / SLIP_LENGTH) * height;
      const tones = context.createLinearGradient(0, 0, 0, height);
      const bands = [
        [0, "#aaa699"],
        [WATERLINE - 5, "#a09c8e"],
        [WATERLINE - 3.2, "#7d7b6e"],
        [WATERLINE - 1.7, "#5d5e50"],
        [WATERLINE - 0.7, "#434a30"],
        [WATERLINE + 0.8, "#333a25"],
        [SLIP_LENGTH, "#23291c"],
      ];
      for (const [along, color] of bands) tones.addColorStop(along / SLIP_LENGTH, color);
      context.fillStyle = tones;
      context.fillRect(0, 0, width, height);
      for (let i = 0; i < 5200; i++) {
        context.fillStyle = `rgba(${random() < 0.55 ? "32,32,24" : "225,220,205"},${random() * 0.13})`;
        context.fillRect(random() * width, random() * height, 2 + random() * 12, 2 + random() * 5);
      }
      for (const offset of [-0.68, 0.68]) {
        const marks = context.createLinearGradient(0, 0, 0, height);
        marks.addColorStop(0, "rgba(44,42,36,0.12)");
        marks.addColorStop(0.6, "rgba(44,42,36,0.2)");
        marks.addColorStop(1, "rgba(44,42,36,0)");
        context.fillStyle = marks;
        context.fillRect(width / 2 + (offset / SLIPWAY.width) * width - 17, 0, 34, height);
      }
      for (let along = 0.12; along < SLIP_LENGTH; along += 0.24) {
        context.fillStyle = "rgba(20,20,16,0.2)";
        context.fillRect(0, at(along), width, 4);
        context.fillStyle = "rgba(255,252,240,0.1)";
        context.fillRect(0, at(along) + 4, width, 3);
      }
      context.fillStyle = "rgba(18,18,14,0.6)";
      for (let along = 4; along < SLIP_LENGTH; along += 4) context.fillRect(0, at(along), width, 5);
      context.fillRect(width / 2 - 1, 0, 3, height);
      for (let i = 0; i < 900; i++) {
        const along = WATERLINE - 1 + (random() + random() - 1) * 1.7;
        context.fillStyle = `rgba(${70 + random() * 30},${88 + random() * 30},${34 + random() * 14},${random() * 0.4})`;
        context.fillRect(random() * width, at(along), 2 + random() * 9, 3 + random() * 14);
      }
    });
  }

  /** Paint how rough the ramp is: dull when dry, with a sheen where the river keeps it wet. */
  const createRampRoughness = () =>
    canvasTexture(
      4,
      256,
      (context, width, height) => {
        const sheen = context.createLinearGradient(0, 0, 0, height);
        sheen.addColorStop(0, "#f4f4f4");
        sheen.addColorStop((WATERLINE - 3.6) / SLIP_LENGTH, "#eaeaea");
        sheen.addColorStop((WATERLINE - 1.4) / SLIP_LENGTH, "#6a6a6a");
        sheen.addColorStop(1, "#505050");
        context.fillStyle = sheen;
        context.fillRect(0, 0, width, height);
      },
      { color: false },
    );

  /** Paint a tiling patch of weathered concrete, two metres square. */
  const createConcreteTexture = () =>
    canvasTexture(
      256,
      256,
      (context, width, height) => {
        context.fillStyle = "#d5d3cb";
        context.fillRect(0, 0, width, height);
        for (let i = 0; i < 1500; i++) {
          context.fillStyle = `rgba(${random() < 0.6 ? "60,58,48" : "255,255,250"},${random() * 0.07})`;
          context.fillRect(random() * width, random() * height, 1 + random() * 9, 1 + random() * 6);
        }
        context.fillStyle = "rgba(40,38,30,0.35)";
        context.fillRect(0, 0, width, 2);
        context.fillRect(0, 0, 2, height);
      },
      { repeat: true },
    );

  /** Set a grid geometry's texture coordinates in units of two-metre concrete tiles. */
  function tileConcrete(geometry, coordinatesAt) {
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, ...coordinatesAt(uv.getX(i), uv.getY(i)).map((metres) => metres / 2));
    return geometry;
  }

  /**
   * Build one wall beside the ramp: a retaining wall beside the bank, stepping down to a kerb where the river opens out.
   * @param {number} side 1 or -1 for the positive or negative side across the slip.
   * @param {number} bankEnd Metres down the slip at which the bank on that side stops.
   */
  function sideWallParts(side, bankEnd) {
    const [inner, outer] = [side * (HALF_WIDTH - 0.14), side * (HALF_WIDTH + 0.46)];
    const bottom = SLIPWAY.bottomHeight - 0.5;
    const sections = [
      { from: -0.3, to: bankEnd, topAt: () => LEVELS.ground + 0.13 },
      { from: bankEnd, to: SLIP_LENGTH, topAt: (along) => rampHeight(along) + 0.2 },
    ];
    return sections.flatMap(({ from, to, topAt }) => {
      const steps = Math.ceil((to - from) / 3);
      const face = (across, rows) =>
        tileConcrete(
          surface(steps, rows, (u, v) => {
            const along = lerp(from, to, u);
            return slipPoint(along, across, lerp(bottom, topAt(along), v));
          }),
          (u, v) => [lerp(from, to, u), lerp(bottom, topAt(from), v)],
        );
      const cap = tileConcrete(
        surface(steps, 1, (u, v) => {
          const along = lerp(from, to, u);
          return slipPoint(along, lerp(inner, outer, v), topAt(along));
        }),
        (u, v) => [lerp(from, to, u), v * 0.6],
      );
      const end = tileConcrete(
        surface(1, 8, (u, v) => slipPoint(to, lerp(inner, outer, u), lerp(bottom, topAt(to), v))),
        (u, v) => [u * 0.6, v * 3],
      );
      return [face(inner, 8), face(outer, 8), cap, end].map((geometry) => ({
        geometry,
        color: COLORS.concrete,
      }));
    });
  }

  /** Lay the level apron from the head of the slip across the yard to the boathouse doors. */
  function apronPart() {
    const yard = 11.9;
    const geometry = surface(6, 8, (u, v) =>
      slipPoint(
        -v * yard,
        lerp(-1, 1, u) * lerp(HALF_WIDTH + 0.46, 5.4, smoothstep(0, 0.6, v)),
        LEVELS.ground + 0.03,
      ),
    );
    return {
      geometry: tileConcrete(geometry, (u, v) => [u * 8, v * yard]),
      color: COLORS.concrete,
    };
  }

  /** Darken concrete and turn it green towards the waterline. */
  function weatherConcrete(geometry) {
    const algae = new THREE.Color(COLORS.algae);
    shadeVertices(
      geometry,
      0,
      geometry.attributes.position.count,
      COLORS.concrete,
      (x, y, z, color) => {
        const damp = 1 - smoothstep(0.1, 1.5, y);
        color
          .multiplyScalar(lerp(0.92, 0.6, damp))
          .lerp(algae, 0.85 * (1 - smoothstep(0.05, 1, y)));
      },
    );
    return geometry;
  }

  /** Carry the ramp on under water, below its walls, for the trailer's wheels when it is pushed right in. */
  function toePart() {
    const geometry = surface(4, 2, (u, v) => {
      const along = SLIP_LENGTH + (1 - v) * SLIPWAY.toe;
      return slipPoint(along, lerp(HALF_WIDTH, -HALF_WIDTH, u), rampHeight(along));
    });
    return {
      geometry: tileConcrete(geometry, (u, v) => [u * SLIPWAY.width, v * SLIPWAY.toe]),
      color: COLORS.concrete,
    };
  }

  /** Build the ramp, its walls and the apron. */
  function addSlip() {
    const ribs = canvasTexture(
      4,
      64,
      (context, width, height) => {
        context.fillStyle = "#fff";
        context.fillRect(0, 0, width, height);
        context.fillStyle = "#000";
        context.fillRect(0, height * 0.4, width, height * 0.18);
      },
      { repeat: true, color: false },
    );
    ribs.repeat.set(1, SLIP_LENGTH / 0.24);
    const ramp = surface(2, 24, (u, v) => {
      const along = (1 - v) * SLIP_LENGTH;
      return slipPoint(along, lerp(-HALF_WIDTH, HALF_WIDTH, 1 - u), rampHeight(along));
    });
    const wet = new THREE.MeshStandardMaterial({
      map: createRampTexture(),
      roughnessMap: createRampRoughness(),
      bumpMap: ribs,
      bumpScale: 0.35,
      envMapIntensity: 0.6,
      side: THREE.DoubleSide,
    });
    addMesh(ramp, wet, group);
    const concrete = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: createConcreteTexture(),
      ...WeirPool.surfaceEffects.settingsFor("concrete"),
      roughness: 0.92,
      envMapIntensity: 0.5,
      side: THREE.DoubleSide,
    });
    addMesh(
      weatherConcrete(
        mergeParts([...sideWallParts(-1, 21.4), ...sideWallParts(1, 26.4), apronPart(), toePart()]),
      ),
      concrete,
      group,
    );
  }

  /* ---------- Tractor ---------- */

  const BONNET = { rear: 0.6, front: 2.32, base: 0.8, corner: 0.42 };

  /** Height of the bonnet's ridge, sloping down towards the nose. */
  const bonnetRidge = (z) =>
    1.5 - 0.25 * Math.pow(clamp((z - BONNET.rear) / (BONNET.front - BONNET.rear), 0, 1), 1.6);

  /** Half the bonnet's width at a distance along the tractor. */
  const bonnetHalfWidth = (z) => lerp(0.29, 0.345, smoothstep(BONNET.rear, 1.9, z));

  /** How much of the bonnet's width remains at a fraction of its height, giving rounded shoulders. */
  const shoulderAt = (height) => Math.pow(Math.max(0, 1 - Math.pow(height, 3.4)), 1 / 3.4);

  /** Find a point on the bonnet's nose, given -1 to 1 across it and 0 to 1 up it. */
  function nosePoint(across, height, lift = 0) {
    const roundness = 1 - Math.pow(Math.max(0, 1 - Math.pow(Math.abs(across), 2.6)), 1 / 2.6);
    const z = BONNET.front - 0.05 * height - 0.27 * Math.pow(height, 5) - BONNET.corner * roundness;
    const y = lerp(BONNET.base, bonnetRidge(z), height);
    return [
      across * bonnetHalfWidth(z) * shoulderAt(height) + across * lift,
      y + lift * height * height,
      z + lift * (1 - roundness * 0.6),
    ];
  }

  /** Find a point on the bonnet's side: 1 for left or -1 for right, at a distance along and a fraction of its height. */
  function flankPoint(side, z, height, lift = 0) {
    return [
      side * (bonnetHalfWidth(z) * shoulderAt(height) + lift),
      lerp(BONNET.base, bonnetRidge(z), height) + lift * height * height,
      z,
    ];
  }

  /** Lay a patch on the nose, its half width varying from the bottom to the top edge. */
  const nosePatch = (from, to, [bottom, top], lift, steps = 6) =>
    surface(steps, steps, (u, v) => nosePoint(lerp(from(v), to(v), u), lerp(bottom, top, v), lift));

  /** Wrap the blue bonnet round flanks and nose in one skin. */
  function bonnetSkin() {
    return surface(40, 14, (u, v) => {
      const height = Math.sqrt(Math.sin((v * Math.PI) / 2));
      const turn = u * 2 - 1;
      if (Math.abs(turn) < 0.5) return nosePoint(Math.sin(turn * Math.PI), height);
      const side = Math.sign(turn);
      const corner = nosePoint(side, height)[2];
      return flankPoint(side, lerp(corner, BONNET.rear, (Math.abs(turn) - 0.5) * 2), height);
    });
  }

  /** Build the bonnet with its grille, headlamps, vents, badge, flag and model stripe. */
  function addBonnet() {
    const decal = surface(8, 6, (u, v) => {
      const z = lerp(1.88, 1.52, v);
      const x = lerp(-0.23, 0.23, u);
      const width = Math.abs(x) / bonnetHalfWidth(z);
      return flankPoint(
        Math.sign(x) || 1,
        z,
        Math.pow(1 - Math.pow(width, 3.4), 1 / 3.4),
        0.004,
      ).map((value, axis) => (axis === 0 ? x : value));
    });
    paintParts.push(
      { geometry: bonnetSkin(), color: COLORS.blue },
      { geometry: decal, color: COLORS.white, art: "flag" },
      {
        geometry: nosePatch(
          (v) => -lerp(0.4, 0.6, v),
          (v) => lerp(0.4, 0.6, v),
          [0.1, 0.7],
          0.008,
        ),
        color: COLORS.white,
        art: "grille",
      },
      {
        geometry: nosePatch(
          () => -0.2,
          () => 0.2,
          [0.735, 0.785],
          0.012,
          4,
        ),
        color: COLORS.white,
        art: "plate",
      },
      { geometry: blob(0.05, 0.042, 0.014, ...nosePoint(0, 0.86, 0.006), 14, 8), color: 0xc9ced0 },
      { geometry: pillow(0.21, 0.13, 0.17, 0, 1.44, 0.63), color: COLORS.blue },
    );
    for (const side of [1, -1]) {
      const outer = (v) => side * lerp(0.93, 0.985, v);
      const inner = (v) => side * lerp(0.5, 0.72, v);
      paintParts.push({
        geometry:
          side > 0
            ? nosePatch(inner, outer, [0.06, 0.72], 0.007)
            : nosePatch(outer, inner, [0.06, 0.72], 0.007),
        color: COLORS.white,
        art: "lamp",
      });
      const vent = surface(6, 6, (u, v) =>
        flankPoint(
          side,
          lerp(1.5, 1.83, u) - v * 0.06 + (1 - u) * (1 - v) * 0.08,
          lerp(0.22, 0.8, v),
          0.006,
        ),
      );
      paintParts.push({ geometry: vent, color: COLORS.black });
      const stripe = surface(10, 5, (u, v) =>
        flankPoint(
          side,
          side > 0 ? lerp(1.4, 0.72, u) : lerp(0.72, 1.4, u),
          lerp(0.2, 0.7, v),
          0.005,
        ),
      );
      paintParts.push({ geometry: stripe, color: COLORS.white, art: "stripe" });
    }
  }

  /**
   * Build a treaded wheel standing on the ground.
   * @param {object} wheel Tyre radius and width, rim radius, lug count, and position across and along the rig.
   */
  function addWheel({ radius, width, rimRadius, lugs, x, z }) {
    const side = Math.sign(x);
    const lugHeight = radius * 0.062;
    const carcass = radius - lugHeight;
    const half = width / 2;
    const axle = { y: radius - 0.008, z, radius };
    const place = (geometry) => geometry.translate(x, axle.y, z);
    const tyre = [
      [rimRadius, -half * 0.72],
      [rimRadius * 1.14, -half * 0.98],
      [carcass * 0.9, -half],
      [carcass * 0.985, -half * 0.8],
      [carcass, 0],
      [carcass * 0.985, half * 0.8],
      [carcass * 0.9, half],
      [rimRadius * 1.14, half * 0.98],
      [rimRadius, half * 0.72],
    ];
    const mud = new THREE.Color(0x5a4c39);
    const muddy = (px, py, pz, color) =>
      color.lerp(mud, 0.3 * smoothstep(0.75, 1, Math.hypot(py - radius, pz - z) / radius));
    matteParts.push({ geometry: place(wheelLathe(tyre)), color: COLORS.tyre, shade: muddy, axle });
    for (let i = 0; i < lugs * 2; i++) {
      const hand = i % 2 ? 1 : -1;
      const lug = new THREE.BoxGeometry(half * 1.12, lugHeight * 2, radius * 0.075)
        .rotateY(hand * 0.62)
        .translate(hand * half * 0.47, carcass, 0);
      matteParts.push({
        geometry: place(lug.rotateX((i / (lugs * 2)) * Math.PI * 2)),
        color: COLORS.tyre,
        shade: muddy,
        axle,
      });
    }
    const dish = [
      [rimRadius * 1.04, half * 0.76],
      [rimRadius * 0.97, half * 0.78],
      [rimRadius * 0.9, half * 0.45],
      [rimRadius * 0.62, half * 0.3],
      [rimRadius * 0.55, half * 0.42],
      [rimRadius * 0.26, half * 0.42],
      [rimRadius * 0.22, half * 0.62],
      [0.001, half * 0.62],
    ];
    paintParts.push({
      geometry: place(wheelLathe(dish.map(([r, offset]) => [r, offset * side]))),
      color: COLORS.rim,
      axle,
    });
    paintParts.push({
      geometry: place(
        new THREE.CylinderGeometry(rimRadius, rimRadius, width * 0.2, 20).rotateZ(Math.PI / 2),
      ),
      color: 0x77766f,
      axle,
    });
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * Math.PI * 2;
      const bolt = new THREE.CylinderGeometry(rimRadius * 0.05, rimRadius * 0.05, 0.025, 6).rotateZ(
        Math.PI / 2,
      );
      metalParts.push({
        geometry: place(
          bolt.translate(
            side * half * 0.44,
            Math.cos(turn) * rimRadius * 0.41,
            Math.sin(turn) * rimRadius * 0.41,
          ),
        ),
        color: 0x8a8a84,
        axle,
      });
    }
  }

  const REAR_WHEEL = { radius: 0.66, width: 0.36, rimRadius: 0.36, lugs: 17, z: 0 };
  const FRONT_WHEEL = { radius: 0.44, width: 0.25, rimRadius: 0.24, lugs: 14, z: 1.8 };
  const FENDER_TOP = 1.42;

  /** Arch a blue mudguard over a rear wheel, with a skirt down its inner side. */
  function addMudguard(side) {
    const axle = REAR_WHEEL.radius;
    const reach = FENDER_TOP - axle;
    const pointAt = (u, x, radius) => {
      const turn = lerp(4, 158, u) * DEGREES;
      return [side * x, axle + Math.sin(turn) * radius, Math.cos(turn) * radius];
    };
    const arch = surface(18, 5, (u, v) =>
      pointAt(u, lerp(0.42, 0.88, v), reach - 0.045 * Math.pow(Math.abs(v * 2 - 1), 5)),
    );
    const lip = surface(18, 1, (u, v) => pointAt(u, 0.88, reach - 0.045 - v * 0.05));
    const skirt = surface(18, 2, (u, v) => {
      const [x, y, z] = pointAt(u, 0.42, reach - 0.045);
      return [x, lerp(y, Math.min(y, 0.62), v), z];
    });
    for (const geometry of [arch, lip, skirt]) paintParts.push({ geometry, color: COLORS.blue });
    paintParts.push({
      geometry: boxAt(0.12, 0.08, 0.03, side * 0.72, 1.08, -0.69),
      color: 0xc51a14,
    });
  }

  /** Build the engine, gearbox, axles, footplates and rear drawbar. */
  function addChassis() {
    matteParts.push(
      { geometry: boxAt(0.36, 0.34, 1.7, 0, 0.62, 1.38), color: COLORS.engine },
      { geometry: boxAt(0.56, 0.14, 1.5, 0, 0.78, 1.42), color: COLORS.black },
      { geometry: pillow(0.3, 0.12, 0.16, 0, 0.76, 2.16), color: COLORS.black },
      { geometry: boxAt(0.42, 0.5, 1.0, 0, 0.68, 0.05), color: COLORS.engine },
      { geometry: rodBetween([-0.6, 0.66, 0], [0.6, 0.66, 0], 0.11, 12), color: COLORS.engine },
      {
        geometry: rodBetween([-0.55, 0.44, 1.8], [0.55, 0.44, 1.8], 0.065, 10),
        color: COLORS.engine,
      },
      { geometry: pillow(0.13, 0.12, 0.14, 0, 0.45, 1.8), color: COLORS.engine },
      { geometry: boxAt(0.46, 0.66, 0.2, 0, 1.08, 0.66), color: COLORS.black },
      { geometry: boxAt(1.16, 0.035, 0.62, 0, 0.62, 0.46), color: COLORS.softBlack },
    );
    for (const side of [1, -1]) {
      metalParts.push(
        ...pipe(
          [
            [side * 0.54, 0.6, 0.72],
            [side * 0.64, 0.34, 0.7],
            [side * 0.64, 0.34, 0.42],
            [side * 0.54, 0.6, 0.4],
          ],
          0.018,
          COLORS.galvanised,
        ),
      );
      matteParts.push(
        {
          geometry: rodBetween([side * 0.13, 0.52, 1.0], [side * 0.5, 0.46, 1.74], 0.022, 6),
          color: COLORS.black,
        },
        {
          geometry: rodBetween([side * 0.24, 0.5, -0.4], [side * 0.3, 0.42, -0.86], 0.025, 6),
          color: COLORS.black,
        },
      );
    }
    metalParts.push(
      { geometry: boxAt(0.12, 0.05, 0.62, 0, 0.4, -0.66), color: 0x6d7173 },
      {
        geometry: rodBetween([0, 0.32, -0.94], [0, 0.54, -0.94], 0.022, 8),
        color: COLORS.galvanised,
      },
    );
  }

  /** Fit the recovery winch on its galvanised frame ahead of the grille. */
  function addWinch() {
    const drumZ = 2.62;
    for (const side of [1, -1]) {
      metalParts.push({
        geometry: boxAt(0.02, 0.36, 0.4, side * 0.27, 0.62, drumZ - 0.04),
        color: COLORS.galvanised,
      });
      metalParts.push({
        geometry: boxAt(0.05, 0.08, 0.5, side * 0.2, 0.56, 2.3),
        color: COLORS.galvanised,
      });
    }
    const cage = surface(12, 4, (u, v) => {
      const turn = lerp(-20, 200, v) * DEGREES;
      return [lerp(-0.25, 0.25, u), 0.74 + Math.sin(turn) * 0.13, drumZ + Math.cos(turn) * 0.13];
    });
    metalParts.push(
      { geometry: rodBetween([-0.26, 0.74, drumZ], [0.26, 0.74, drumZ], 0.1, 14), color: 0x55595b },
      { geometry: cage, color: COLORS.white, art: "mesh" },
      { geometry: boxAt(0.56, 0.16, 0.02, 0, 0.5, drumZ + 0.16), color: COLORS.galvanised },
    );
    matteParts.push(
      {
        geometry: rodBetween([-0.2, 0.6, drumZ + 0.2], [0.2, 0.6, drumZ + 0.2], 0.028, 8),
        color: COLORS.black,
      },
      { geometry: pillow(0.07, 0.11, 0.12, -0.36, 0.72, drumZ), color: COLORS.black },
    );
    paintParts.push({
      geometry: cord(
        [
          [0, 0.57, drumZ + 0.21],
          [0.045, 0.5, drumZ + 0.22],
          [0.02, 0.42, drumZ + 0.22],
          [-0.04, 0.46, drumZ + 0.22],
        ],
        0.017,
        10,
      ),
      color: COLORS.redHook,
    });
  }

  const STEERING = {
    centre: new THREE.Vector3(0, 1.55, 0.39),
    radius: 0.19,
    axis: new THREE.Vector3(0, 0.78, -0.62).normalize(),
  };

  /** Find a point on the steering wheel's rim, turning from the driver's side towards their left. */
  function steeringRim(turn, lift = 0) {
    const nearSide = new THREE.Vector3(0, STEERING.axis.z, -STEERING.axis.y);
    const leftSide = new THREE.Vector3(1, 0, 0);
    return STEERING.centre
      .clone()
      .addScaledVector(nearSide, Math.cos(turn) * STEERING.radius)
      .addScaledVector(leftSide, Math.sin(turn) * STEERING.radius)
      .addScaledVector(STEERING.axis, lift)
      .toArray();
  }

  /** Fit the seat, steering wheel and lever. */
  function addDrivingPosition() {
    const facing = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      STEERING.axis,
    );
    const hub = STEERING.centre.clone().addScaledVector(STEERING.axis, -0.03).toArray();
    matteParts.push(
      {
        geometry: new THREE.TorusGeometry(STEERING.radius, 0.014, 7, 30)
          .applyQuaternion(facing)
          .translate(...STEERING.centre.toArray()),
        color: COLORS.black,
      },
      { geometry: blob(0.045, 0.03, 0.045, ...hub), color: COLORS.black },
      { geometry: rodBetween(hub, [0, 1.36, 0.56], 0.026, 8), color: COLORS.black },
      { geometry: pillow(0.23, 0.06, 0.23, 0, 0.99, -0.06), color: COLORS.seat },
      { geometry: pillow(0.22, 0.25, 0.055, 0, 1.29, -0.35), color: COLORS.seat },
      { geometry: boxAt(0.3, 0.12, 0.3, 0, 0.89, -0.08), color: COLORS.black },
      {
        geometry: rodBetween([-0.3, 0.95, 0.12], [-0.34, 1.22, 0.2], 0.01, 6),
        color: COLORS.black,
      },
      { geometry: blob(0.022, 0.03, 0.022, -0.34, 1.23, 0.2, 8, 6), color: 0xc8a013 },
    );
    for (const turn of [0.6, 2.7, 4.7])
      matteParts.push({
        geometry: rodBetween(hub, steeringRim(turn), 0.009, 5),
        color: COLORS.black,
      });
  }

  /** Fit the roll bar behind the seat, with its lamps, and the mirror. */
  function addRollBar() {
    const bar = [
      [0.52, 0.8, -0.5],
      [0.53, 1.5, -0.54],
      [0.52, 2.2, -0.62],
      [0.4, 2.42, -0.645],
      [0, 2.45, -0.65],
      [-0.4, 2.42, -0.645],
      [-0.52, 2.2, -0.62],
      [-0.53, 1.5, -0.54],
      [-0.52, 0.8, -0.5],
    ];
    paintParts.push({ geometry: cord(bar, 0.034, 28, 7), color: COLORS.black });
    for (const side of [1, -1]) {
      matteParts.push({
        geometry: boxAt(0.18, 0.04, 0.05, side * 0.6, 1.98, -0.58),
        color: COLORS.black,
      });
      paintParts.push(
        { geometry: boxAt(0.09, 0.07, 0.05, side * 0.66, 1.925, -0.58), color: COLORS.amber },
        { geometry: boxAt(0.09, 0.07, 0.05, side * 0.66, 1.85, -0.58), color: 0xe8ecec },
      );
    }
    matteParts.push(
      {
        geometry: rodBetween([-0.68, 1.96, -0.58], [-0.68, 2.1, -0.58], 0.05, 10),
        color: COLORS.black,
      },
      {
        geometry: cord(
          [
            [-0.27, 1.38, 0.68],
            [-0.42, 1.55, 0.8],
            [-0.52, 1.72, 0.8],
          ],
          0.011,
          8,
        ),
        color: COLORS.black,
      },
      { geometry: pillow(0.075, 0.12, 0.02, -0.56, 1.78, 0.79), color: COLORS.black },
    );
  }

  /** Mount the blue beacon beside the roll bar. */
  function addBeacon() {
    const mesh = addMesh(
      new THREE.CylinderGeometry(0.052, 0.062, 0.13, 14).translate(-0.68, 2.165, -0.58),
      beaconMaterial,
    );
    mesh.castShadow = false;
  }

  /** Fit the push bar that runs under the winch to the trailer's coupling. */
  function addPushBar() {
    const back = 2.0;
    metalParts.push(
      {
        geometry: boxAt(0.12, 0.08, PUSH_COUPLING - back, 0, 0.4, (PUSH_COUPLING + back) / 2),
        color: 0x6d7173,
      },
      {
        geometry: rodBetween([0, 0.32, PUSH_COUPLING], [0, 0.54, PUSH_COUPLING], 0.022, 8),
        color: COLORS.galvanised,
      },
    );
  }

  /** Build the whole launch tractor. */
  function addTractor() {
    addBonnet();
    addChassis();
    addWinch();
    addPushBar();
    addDrivingPosition();
    addRollBar();
    addBeacon();
    for (const side of [1, -1]) {
      addWheel({ ...REAR_WHEEL, x: side * 0.68 });
      addWheel({ ...FRONT_WHEEL, x: side * 0.6 });
      addMudguard(side);
    }
  }

  /* ---------- Trailer ---------- */

  /** Build the trailer and turn it end for end, so that its coupling meets the tractor's push bar. */
  function addPushedTrailer() {
    const partLists = [paintParts, matteParts, metalParts];
    const tractorCounts = partLists.map((parts) => parts.length);
    addTrailer();
    partLists.forEach((parts, i) => {
      for (const { geometry } of parts.slice(tractorCounts[i]))
        geometry.rotateY(Math.PI).translate(0, 0, leadingZ(0));
    });
  }

  /** Add a square galvanised beam to the trailer. */
  const addBeam = (...box) =>
    metalParts.push({ geometry: boxAt(...box), color: COLORS.galvanised });

  /** Build the galvanised launching trailer, with its padded cradle and side hoops. */
  function addTrailer() {
    const { hitch, shoulder, tail, rail, half, axle } = TRAILER;
    const [middle, length] = [(shoulder + tail) / 2, shoulder - tail];
    metalParts.push(
      { geometry: blob(0.07, 0.05, 0.1, 0, 0.46, hitch), color: 0x7f8486 },
      {
        geometry: rodBetween([0, 0.46, hitch], [0, rail, shoulder - 0.1], 0.045, 8),
        color: COLORS.galvanised,
      },
      {
        geometry: rodBetween([-0.86, 0.33, axle], [0.86, 0.33, axle], 0.035, 8),
        color: COLORS.galvanised,
      },
    );
    for (const z of [shoulder, -2.85, -3.7, -4.6, -5.4, tail + 0.06])
      addBeam(half * 2, 0.07, 0.06, 0, rail - 0.02, z);
    addBeam(0.08, 0.09, length, 0, rail - 0.05, middle);
    for (const side of [1, -1]) {
      addBeam(0.07, 0.1, length, side * half, rail, middle);
      addBeam(0.06, 0.16, 0.5, side * half, rail - 0.12, axle);
      metalParts.push({
        geometry: rodBetween(
          [side * 0.04, 0.47, hitch - 0.2],
          [side * half, rail, shoulder],
          0.036,
          7,
        ),
        color: COLORS.galvanised,
      });
      paintParts.push({
        geometry: boxAt(0.2, 0.09, 0.03, side * 0.5, rail - 0.02, tail - 0.01),
        color: 0xb5160f,
      });
      addBunk(side);
      addSideHoops(side);
      addTrailerWheel(side);
    }
    for (const z of [-3.25, -4.2, -5.0, -5.8])
      matteParts.push({
        geometry: wheelLathe(
          [
            [0.03, -0.12],
            [0.062, -0.11],
            [0.04, 0],
            [0.062, 0.11],
            [0.03, 0.12],
          ],
          12,
        ).translate(0, rail + 0.06, z),
        color: COLORS.black,
      });
    addJockeyWheel();
    addWinchPost();
  }

  /** Lay a padded runner for the hull, dipping at the river end so that the boat slides on. */
  function addBunk(side) {
    const { rail, shoulder, tail } = TRAILER;
    const square = (value) => Math.sign(value) * Math.sqrt(Math.abs(value));
    const runner = surface(10, 5, (u, v) => {
      const turn = u * Math.PI * 2;
      const dip = 0.05 * smoothstep(0.86, 1, 1 - v);
      return [
        side * 0.42 + square(Math.cos(turn)) * 0.07,
        rail + 0.09 - dip + square(Math.sin(turn)) * 0.035,
        lerp(tail + 0.05, shoulder + 0.05, v),
      ];
    });
    matteParts.push({ geometry: runner, color: COLORS.softBlack });
  }

  /** Bend the tall pipe hoops that steady the boat's tubes, joined by a rail. */
  function addSideHoops(side) {
    const { rail, half, hoop, hoopRadius, hoopTop } = TRAILER;
    const corner = 0.1;
    for (const [from, to] of HOOPS) {
      const path = [
        [half, rail, from],
        [hoop - corner, rail, from],
        [hoop, rail + corner, from],
        [hoop, hoopTop - corner, from],
        [hoop, hoopTop, from - corner],
        [hoop, hoopTop, to + corner],
        [hoop, hoopTop - corner, to],
        [hoop, rail + corner, to],
        [hoop - corner, rail, to],
        [half, rail, to],
      ];
      metalParts.push(
        ...pipe(
          path.map(([x, y, z]) => [side * x, y, z]),
          hoopRadius,
          COLORS.galvanised,
        ),
      );
    }
    metalParts.push(
      ...pipe(
        [
          [side * hoop, 0.86, HOOPS[0][1]],
          [side * hoop, 0.86, HOOPS[1][0]],
        ],
        0.02,
        COLORS.galvanised,
      ),
    );
  }

  /** Fit a road tyre, galvanised wheel and mudguard to one end of the trailer's axle. */
  function addTrailerWheel(side) {
    const axle = { y: 0.325, z: leadingZ(TRAILER.axle), radius: 0.332 };
    const place = (geometry) => geometry.translate(side * 0.87, axle.y, TRAILER.axle);
    const guard = surface(12, 2, (u, v) => {
      const turn = lerp(12, 168, u) * DEGREES;
      return [side * lerp(-0.13, 0.13, v), Math.sin(turn) * 0.4, Math.cos(turn) * 0.4];
    });
    matteParts.push({
      geometry: place(
        wheelLathe([
          [0.19, -0.075],
          [0.27, -0.092],
          [0.32, -0.075],
          [0.332, -0.03],
          [0.332, 0.03],
          [0.32, 0.075],
          [0.27, 0.092],
          [0.19, 0.075],
        ]),
      ),
      color: COLORS.tyre,
      axle,
    });
    metalParts.push(
      { geometry: place(guard), color: COLORS.galvanised },
      {
        geometry: place(
          wheelLathe(
            [
              [0.2, 0.074],
              [0.185, 0.078],
              [0.17, 0.03],
              [0.1, 0.05],
              [0.055, 0.05],
              [0.05, 0.085],
              [0.001, 0.085],
            ].map(([r, offset]) => [r, offset * side]),
            20,
          ),
        ),
        color: COLORS.galvanised,
        axle,
      },
      {
        geometry: place(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 18).rotateZ(Math.PI / 2)),
        color: 0x6d7173,
        axle,
      },
    );
    addBeam(0.18, 0.05, 0.05, side * 0.68, 0.7, TRAILER.axle);
    addBeam(0.04, 0.2, 0.05, side * 0.61, 0.62, TRAILER.axle);
  }

  /** Fit the small steadying wheel beside the drawbar. */
  function addJockeyWheel() {
    metalParts.push(
      ...pipe(
        [
          [0.24, 0.12, -1.35],
          [0.24, 0.95, -1.35],
          [0.24, 0.95, -1.18],
        ],
        0.024,
        COLORS.galvanised,
      ),
    );
    matteParts.push({
      geometry: wheelLathe(
        [
          [0.02, -0.035],
          [0.1, -0.035],
          [0.11, 0],
          [0.1, 0.035],
          [0.02, 0.035],
        ],
        14,
      ).translate(0.24, 0.108, -1.35),
      color: COLORS.black,
      axle: { y: 0.108, z: leadingZ(-1.35), radius: 0.11 },
    });
  }

  /** Stand the hand winch and padded stop at the tractor end of the trailer. */
  function addWinchPost() {
    const { rail, shoulder } = TRAILER;
    const z = shoulder + 0.32;
    metalParts.push(
      { geometry: boxAt(0.1, 0.62, 0.08, 0, rail + 0.32, z), color: COLORS.galvanised },
      {
        geometry: rodBetween([0, rail + 0.45, z], [0, rail, z + 0.42], 0.025, 7),
        color: COLORS.galvanised,
      },
      {
        geometry: rodBetween([-0.07, rail + 0.5, z + 0.12], [0.07, rail + 0.5, z + 0.12], 0.07, 12),
        color: 0x84898b,
      },
      {
        geometry: rodBetween([0.07, rail + 0.5, z + 0.12], [0.14, rail + 0.5, z + 0.12], 0.012, 6),
        color: COLORS.galvanised,
      },
      {
        geometry: rodBetween([0.14, rail + 0.5, z + 0.12], [0.14, rail + 0.68, z + 0.2], 0.012, 6),
        color: COLORS.galvanised,
      },
    );
    matteParts.push({
      geometry: pillow(0.16, 0.06, 0.05, 0, rail + 0.6, z - 0.08),
      color: COLORS.black,
    });
  }

  /** The hull's underside over the padded runners, as metres off the centre line and height above the boat's origin. */
  const HULL_OVER_PADS = [
    [0.35, -0.078],
    [0.42, -0.056],
    [0.49, -0.018],
  ];

  /** Stand shaped pads on the trailer's runners to fit the hull, seen only while the boat is on them. */
  function addHullPads() {
    const [from, to] = [CRADLE.z - 0.2, CRADLE.z + 1.4];
    const foot = TRAILER.rail + 0.1;
    const parts = [1, -1].flatMap((side) => {
      const shape = new THREE.Shape([
        new THREE.Vector2(side * 0.49, foot),
        new THREE.Vector2(side * 0.35, foot),
        ...HULL_OVER_PADS.map(([x, y]) => new THREE.Vector2(side * x, CRADLE.y + y)),
      ]);
      return [from, (from + to) / 2 + 0.1].map((start) => ({
        geometry: new THREE.ExtrudeGeometry(shape, {
          depth: (to - from) / 2 - 0.1,
          bevelEnabled: false,
        }).translate(0, 0, start),
        color: COLORS.softBlack,
      }));
    });
    const pads = addMesh(compose(parts), matte);
    pads.visible = false;
    return pads;
  }

  /* ---------- People ---------- */

  const { createPerson, POSES, ANKLE_HEIGHT } = WeirPool.people;
  const FOOTPLATE = 0.638;
  const DRIVER_HIPS = [0, 1.14, -0.07];

  /** How the driver's left hand moves, relative to their hips: at rest on the mudguard, or raised to wave. */
  const LEFT_HAND = {
    resting: [0.58, 0.33, 0.03],
    waving: [0.44, 0.74, 0.16],
    swing: [0.08, 0, 0.01],
    driving: steeringRim(0.95, 0.01).map((value, axis) => value - DRIVER_HIPS[axis]),
  };

  /** How the driver looks about at work, in degrees: over the boat on the way in, and over their left shoulder on the way back. */
  const LOOKOUT = { sweep: 16, seconds: 9, down: -4, behind: [118, -6], twist: 42 };

  /**
   * Seat the driver at the wheel, looking ahead over the trailer to the river.
   * @returns {object} The figure, with the turn in degrees their head favours and how far either side it can go.
   */
  function addDriver() {
    const relative = (point) => point.map((value, axis) => value - DRIVER_HIPS[axis]);
    const grip = -0.8;
    const [before, after] = [steeringRim(grip - 0.1), steeringRim(grip + 0.1)];
    const ankle = FOOTPLATE + ANKLE_HEIGHT - DRIVER_HIPS[1];
    const neck = { middle: 0, reach: 70 };
    const figure = createPerson({
      pose: {
        ...POSES.seatedAtWheel,
        look: [neck.middle, 0],
        hands: {
          left: { at: LEFT_HAND.waving, bar: [1, 0, 0], elbow: [0.5, -0.6, -0.4], isOpen: true },
          right: {
            at: relative(steeringRim(grip)),
            bar: after.map((value, axis) => value - before[axis]),
          },
        },
        feet: { left: { at: [0.24, ankle, 0.5] }, right: { at: [-0.24, ankle, 0.5] } },
      },
      kit: { skin: "#d9a07e", hair: "#5a4030", facialHair: "stubble" },
    });
    figure.person.position.set(...DRIVER_HIPS);
    rig.add(figure.person);
    return { ...figure, neck, look: null };
  }

  addSlip();
  addTractor();
  addPushedTrailer();
  const driver = addDriver();
  for (const [parts, material] of [
    [paintParts, paint],
    [matteParts, matte],
    [metalParts, metal],
  ])
    addMesh(compose(parts), material).customDepthMaterial = wheelShadow;
  const hullPads = addHullPads();
  group.updateMatrixWorld(true);

  const sighting = new THREE.Vector3();
  let waving = null;
  /** How far the driver has taken up driving, minding the way and looking behind, from 0 to 1. */
  const attention = { driving: 0, minding: 0, reversing: 0 };

  /** Move a value smoothly towards a target, or straight there on the first frame. */
  const ease = (current, target, rate, dt) =>
    current === null ? target : THREE.MathUtils.damp(current, target, rate, dt);

  /** Turn the driver's head after the lifeboat as far as their neck allows, returning the turn and tilt from their resting look. */
  function watchBoat(boat, dt) {
    const { person, neck, look } = driver;
    person.worldToLocal(sighting.set(boat.x, boat.y + 0.8, boat.z));
    const bearing = wrapAngle(Math.atan2(sighting.x, sighting.z) - neck.middle * DEGREES) / DEGREES;
    const rise = Math.atan2(sighting.y - 0.68, Math.hypot(sighting.x, sighting.z)) / DEGREES;
    const wanted = [clamp(bearing, -neck.reach, neck.reach), clamp(rise, -20, 15)];
    driver.look = wanted.map((target, axis) => ease(look && look[axis], target, 3.5, dt));
    return driver.look;
  }

  /** Place the driver's left hand: on the mudguard, or raised and waving while the lifeboat is close by. */
  function placeLeftHand(boat, time, dt) {
    const distance = Math.hypot(boat.x - rig.position.x, boat.z - rig.position.z);
    waving = ease(waving, distance < WAVE_DISTANCE ? 1 : 0, 3, dt);
    const raised = smoothstep(0, 1, waving);
    const swing = Math.sin(time * 6.5) * raised;
    return LEFT_HAND.resting.map(
      (value, axis) => lerp(value, LEFT_HAND.waving[axis], raised) + LEFT_HAND.swing[axis] * swing,
    );
  }

  /** Stand the tractor and trailer as far down the slip as the launch has taken them. */
  function moveRig(launch) {
    hullPads.visible = launch.isCarrying();
    if (rolled.value === launch.travel()) return;
    rolled.value = launch.travel();
    rig.position.copy(parked).addScaledVector(downhill, rolled.value);
    rig.updateMatrixWorld(true);
  }

  /** Find how the driver sits: following the lifeboat, or minding the way ahead or behind with both hands on the wheel. */
  function driverShift(time, dt, boat, launch) {
    const isReversing = launch.isRunning() && !launch.holdsBoat();
    const ease = (name, isWanted) =>
      (attention[name] = THREE.MathUtils.damp(attention[name], isWanted ? 1 : 0, 3.5, dt));
    const driving = ease("driving", launch.isRunning());
    const reversing = ease("reversing", isReversing);
    const minding = ease("minding", launch.isCarrying() || isReversing);
    const ahead = [Math.sin((time * 2 * Math.PI) / LOOKOUT.seconds) * LOOKOUT.sweep, LOOKOUT.down];
    const work = ahead.map((angle, axis) => lerp(angle, LOOKOUT.behind[axis], reversing));
    const left = placeLeftHand(boat, time, dt);
    return {
      look: watchBoat(boat, dt).map((angle, axis) => lerp(angle, work[axis], minding)),
      twist: LOOKOUT.twist * reversing,
      hands: { left: left.map((value, axis) => lerp(value, LEFT_HAND.driving[axis], driving)) },
    };
  }

  /**
   * Move the tractor and trailer with the launch, and animate the driver and beacon.
   * @param {number} time Seconds since the start.
   * @param {number} dt Seconds since the last frame.
   * @param {{x: number, y: number, z: number}} boat The lifeboat's position.
   * @param {object} launch The launch, from createLaunch.
   */
  function update(time, dt, boat, launch) {
    moveRig(launch);
    driver.flex(driverShift(time, dt, boat, launch));
    const beat = (time * 1.6) % 1;
    beaconMaterial.emissiveIntensity = beat < 0.12 || (beat > 0.22 && beat < 0.34) ? 5 : 0.15;
  }

  return { group, update };
};
