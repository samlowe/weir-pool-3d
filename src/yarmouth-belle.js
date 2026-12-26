/* The passenger boat Yarmouth Belle, 25 m by 6 m. Local axes: +Z forward, +X port, +Y up, waterline at Y = 0. */

/**
 * Create the Yarmouth Belle with her helmsman and passengers. Her funnel is a dummy, as on the real boat, and her
 * paddle wheels are for show: they turn with her way through the water but do not drive her.
 * @returns {{root: THREE.Group, animate: Function}} The model, and animate({ time, dt, speed }), which flies the bow flag
 *   and turns the paddle wheels.
 */
WeirPool.createYarmouthBelle = () => {
  const { canvasTexture, mergeParts, boxAt, rodBetween, seededRandom, lerp, smoothstep, clamp } =
    WeirPool.util;

  const COLORS = {
    white: 0xf4f4f0,
    roof: 0xdcdeda,
    buoyWhite: 0xcfccc0,
    blue: 0x0b3fb0,
    red: 0xa3141c,
    bootTop: 0x8e1418,
    slotRed: 0x540a10,
    deck: 0x8b8a83,
    varnish: 0xb25f28,
    honey: 0xcf8f3a,
    darkWood: 0x4c2a18,
    bench: 0x2c2422,
    black: 0x18191b,
    brass: 0xb9974f,
    steel: 0xb7bcbe,
    orange: 0xf0561c,
    paneDark: 0x1c2426,
  };

  const BOW_Z = 12.5;
  const STERN_Z = -12.5;
  const STERN_CURVE_Z = -8;
  const HALF_BEAM = 2.15;
  const SALOON = { front: 2.65, aft: -10.75, sill: 2, windowTop: 2.83, eaves: 2.95, roof: 3.08 };
  const SHELTER_FRONT = -11.25;
  const WALL_HALF_WIDTH = 2.02;
  const PADDLE = {
    z: 0.7,
    baseY: 1.2,
    radius: 1.65,
    outer: 2.94,
    wheelRadius: 1.13,
    hubRise: 0.27,
    arms: 14,
    response: 1.6,
  };
  const RAIL_AFT = 2.8;
  const RAIL_FORE = 10.7;
  const RAIL_HEIGHTS = [0.3, 0.58, 0.86];
  const HANDRAIL_HEIGHT = 1.08;
  const SIDES = [-1, 1];

  /** Artwork regions in the shared texture as [x, y, width, height] pixels. The rest of it is white. */
  const ATLAS_SIZE = 1024;
  const ARTWORK = {
    arch: [8, 8, 1008, 516],
    board: [8, 536, 760, 112],
    planks: [8, 660, 340, 340],
    emblem: [370, 664, 200, 220],
    flag: [590, 664, 300, 190],
  };
  const PLAIN_UV = [0.96, 0.96];
  const ARCH_SPAN = [PADDLE.radius * 2, PADDLE.radius];

  const parts = [];
  const panes = [];

  /* ---------- Artwork ---------- */

  /** Paint all lettering, planking and emblems into one white texture, so that they can share a material. */
  function drawAtlas(context, size) {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, size, size);
    const painters = {
      arch: drawArch,
      board: drawNameBoard,
      planks: drawPlanks,
      emblem: drawEmblem,
      flag: drawFlag,
    };
    for (const [name, paint] of Object.entries(painters)) {
      const [x, y, width, height] = ARTWORK[name];
      context.save();
      context.translate(x, y);
      context.beginPath();
      context.rect(0, 0, width, height);
      context.clip();
      paint(context, width, height);
      context.restore();
    }
  }

  /** Letter the name round the top of a paddle box, inside a fine red line. */
  function drawArch(context, width, height) {
    const scale = width / ARCH_SPAN[0];
    context.translate(width / 2, height);
    context.strokeStyle = "#a3141c";
    context.lineWidth = 0.035 * scale;
    context.beginPath();
    context.arc(0, 0, (PADDLE.radius - 0.02) * scale, Math.PI, 0);
    context.stroke();
    context.fillStyle = "#24468c";
    context.font = `700 ${0.19 * scale}px Georgia, "Times New Roman", serif`;
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    const letters = [..."YARMOUTH BELLE"];
    const spread = 1.22;
    letters.forEach((letter, i) => {
      context.save();
      context.rotate((i / (letters.length - 1) - 0.5) * spread);
      context.fillText(letter, 0, -1.42 * scale);
      context.restore();
    });
  }

  /** Letter the varnished name board in gold with a dark shadow, its initials larger. */
  function drawNameBoard(context, width, height) {
    context.fillStyle = "#a2611f";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "rgba(70,30,5,0.22)";
    for (let line = 0; line < 7; line++) context.fillRect(0, 9 + line * 15, width, 2);
    context.textBaseline = "alphabetic";
    context.textAlign = "left";
    const runs = [
      ["Y", 92],
      ["ARMOUTH ", 70],
      [" B", 92],
      ["ELLE", 70],
    ];
    const setFont = (size) => (context.font = `700 ${size}px Georgia, "Times New Roman", serif`);
    const widths = runs.map(([text, size]) => {
      setFont(size);
      return context.measureText(text).width;
    });
    const total = widths.reduce((sum, value) => sum + value, 0);
    context.translate(width * 0.04, height * 0.8);
    context.scale((width * 0.92) / total, 1);
    let x = 0;
    runs.forEach(([text, size], i) => {
      setFont(size);
      context.fillStyle = "#2c1405";
      context.fillText(text, x + 4, 4);
      context.fillStyle = "#f3cf62";
      context.fillText(text, x, 0);
      x += widths[i];
    });
  }

  /** Paint upright varnished boards in pale tones, to be tinted by the timber they cover. */
  function drawPlanks(context, width, height) {
    const random = seededRandom(1892);
    const boards = 12;
    for (let board = 0; board < boards; board++) {
      const tone = 200 + random() * 55;
      const left = (board * width) / boards;
      context.fillStyle = `rgb(${tone},${tone * 0.97},${tone * 0.92})`;
      context.fillRect(left, 0, width / boards + 1, height);
      context.fillStyle = "rgba(60,25,0,0.1)";
      for (let grain = 0; grain < 5; grain++)
        context.fillRect(left + random() * (width / boards), 0, 1.5, height);
      context.fillStyle = "rgba(30,10,0,0.55)";
      context.fillRect(left, 0, 2.5, height);
    }
  }

  /** Paint the red slab-shaped badge carried on each side of the funnel. */
  function drawEmblem(context, width, height) {
    const block = (x, y, w, h) => context.fillRect(x * width, y * height, w * width, h * height);
    context.fillStyle = "#c3161c";
    block(0.06, 0.06, 0.88, 0.24);
    block(0.36, 0.28, 0.28, 0.46);
    block(0.12, 0.7, 0.76, 0.24);
  }

  /** Paint a plain dark blue flag with a pale border. */
  function drawFlag(context, width, height) {
    context.fillStyle = "#e9e6da";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#12275e";
    context.fillRect(width * 0.04, height * 0.07, width * 0.92, height * 0.86);
  }

  /* ---------- Shapes ---------- */

  /**
   * Point a geometry's texture coordinates at a region of artwork, or at plain white.
   * @param {THREE.BufferGeometry} geometry Geometry with coordinates from 0 to 1.
   * @param {string} [art] The region's name.
   * @param {number} [share] How much of the region's width to use, so that planks stay a sensible size.
   */
  function mapToAtlas(geometry, art, share = 1) {
    const { position, uv } = geometry.attributes;
    const mapped = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      if (art) {
        const [x, y, width, height] = ARTWORK[art];
        mapped[i * 2] = (x + uv.getX(i) * share * width) / ATLAS_SIZE;
        mapped[i * 2 + 1] = 1 - (y + (1 - uv.getY(i)) * height) / ATLAS_SIZE;
      } else mapped.set(PLAIN_UV, i * 2);
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(mapped, 2));
  }

  /** Add an opaque part, optionally showing artwork tinted by its colour. */
  function add(geometry, color, art, share) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    mapToAtlas(flat, art, share);
    parts.push({ geometry: flat, color });
  }

  /** Build a grid surface from a function of u and v, facing the cross product of its u and v directions. */
  function surface(uSteps, vSteps, pointAt) {
    const geometry = new THREE.PlaneGeometry(1, 1, uSteps, vSteps);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, ...pointAt(uv.getX(i), uv.getY(i)));
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Run a round moulding or rail through a list of points. */
  function tube(points, radius, sides = 5) {
    const path = points.map((point) => new THREE.Vector3(...point));
    const up = new THREE.Vector3(0, 1, 0);
    const rings = path.map((point, i) => {
      const along = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]);
      const across = along.normalize().cross(up).normalize();
      return { point, across };
    });
    return surface(sides, points.length - 1, (u, v) => {
      const { point, across } = rings[Math.round(v * (rings.length - 1))];
      const angle = u * Math.PI * 2;
      return [
        point.x + across.x * Math.cos(angle) * radius,
        point.y - Math.sin(angle) * radius,
        point.z + across.z * Math.cos(angle) * radius,
      ];
    });
  }

  /** Stand a wall or beam between two [x, z] points on the plan. */
  function wallBetween([x0, z0], [x1, z1], [low, high], thickness) {
    return boxAt(
      thickness,
      high - low,
      Math.hypot(x1 - x0, z1 - z0),
      (x0 + x1) / 2,
      (low + high) / 2,
      (z0 + z1) / 2,
      Math.atan2(x1 - x0, z1 - z0),
    );
  }

  /** Extrude a plan of [x, z] points between two heights. */
  function slab(outline, low, high) {
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    return new THREE.ExtrudeGeometry(shape, { depth: high - low, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, low, 0);
  }

  /** Make a disc facing outwards from a side of the boat, or forwards for side 0. */
  function disc(radius, x, y, z, side, segments = 14) {
    return new THREE.CircleGeometry(radius, segments)
      .rotateY((side * Math.PI) / 2)
      .translate(x, y, z);
  }

  /* ---------- Hull ---------- */

  /** Height of the deck, sweeping up to the bow and slightly to the stern. */
  function deckY(z) {
    const forward = Math.max(0, (z - 1) / (BOW_Z - 1));
    const aft = Math.max(0, (-z - 2) / 10.5);
    return 1.15 + 0.6 * forward ** 1.7 + 0.13 * aft ** 2;
  }

  /** Half the width of the hull at deck level: a long fine bow and a rounded stern. */
  function deckHalf(z) {
    const bow = clamp((z - 3) / (BOW_Z - 3), 0, 1);
    const stern = clamp((STERN_CURVE_Z - z) / (STERN_CURVE_Z - STERN_Z), 0, 1);
    return lerp(0.03, HALF_BEAM, (1 - bow ** 2.3) ** 0.9) * (1 - stern ** 2.6) ** (1 / 2.6);
  }

  /** Lowest point of the hull, rising out of the water under the overhanging stern. */
  const keelY = (z) => -0.6 + 1.6 * Math.max(0, (-7.5 - z) / 5) ** 1.25;

  /** Half the width of the hull at a height. */
  function hullHalf(z, y) {
    const rise = clamp((y - keelY(z)) / (deckY(z) - keelY(z)), 0, 1);
    const midship = Math.sqrt(1 - (1 - rise) ** 6);
    const bow = rise ** 0.38;
    const counter = Math.sqrt(1 - (1 - rise) ** 2.4);
    const towardsBow = smoothstep(3, 12, z);
    const towardsStern = smoothstep(-6, -11, z);
    return deckHalf(z) * lerp(lerp(midship, bow, towardsBow), counter, towardsStern);
  }

  const bootTopY = (z) => 0.18 + 0.14 * smoothstep(2, 12, z);
  const bandFootY = (z) => deckY(z) - 0.07;
  const bulwarkTopY = (z) => deckY(z) + 0.42 * smoothstep(8, 12.2, z);

  /** Turn 0 to 1 into a position from stern to bow, closely spaced round the stern. */
  function stationZ(t) {
    const sternShare = 0.3;
    if (t >= sternShare) return lerp(STERN_CURVE_Z, BOW_Z, (t - sternShare) / (1 - sternShare));
    return (
      STERN_CURVE_Z - (STERN_CURVE_Z - STERN_Z) * Math.sin(((1 - t / sternShare) * Math.PI) / 2)
    );
  }

  /** Where the red boot top runs out under the stern, so that a station can fall exactly there. */
  const BOOT_END_Z = -7.5 - 5 * ((bootTopY(STERN_CURVE_Z) + 0.6) / 1.6) ** (1 / 1.25);
  const STATIONS = Array.from({ length: 31 }, (_, i) => stationZ(i / 30));
  const nearest = STATIONS.reduce(
    (best, z, i) => (Math.abs(z - BOOT_END_Z) < Math.abs(STATIONS[best] - BOOT_END_Z) ? i : best),
    0,
  );
  STATIONS[nearest] = BOOT_END_Z;
  const stationAt = (t) => STATIONS[Math.round(t * (STATIONS.length - 1))];

  /** Follow the hull's side at a height, as points from one z to another. */
  function hullLine(side, yAt, from, to, steps, out = 0) {
    return Array.from({ length: steps + 1 }, (_, i) => {
      const z = lerp(from, to, i / steps);
      return [side * (hullHalf(z, yAt(z)) + out), yAt(z), z];
    });
  }

  /** Plate one side of the hull between two height lines. */
  function addHullStrip(side, lowAt, highAt, rows, color) {
    add(
      surface(STATIONS.length - 1, rows, (u, v) => {
        const z = stationAt(side > 0 ? 1 - u : u);
        const low = Math.max(keelY(z), lowAt(z));
        const y = lerp(low, Math.max(low, highAt(z)), v);
        return [side * hullHalf(z, y), y, z];
      }),
      color,
    );
  }

  /** Build the hull, its mouldings, the deck and the openings in its sides. */
  function addHull() {
    for (const side of SIDES) {
      addHullStrip(side, keelY, bootTopY, 4, COLORS.bootTop);
      addHullStrip(side, bootTopY, bandFootY, 5, COLORS.white);
      addHullStrip(side, bandFootY, bulwarkTopY, 1, COLORS.blue);
      const rim = STATIONS.map((z) => [side * deckHalf(z), bulwarkTopY(z), z]);
      rim.unshift([-side * 0.06, bulwarkTopY(STERN_Z), STERN_Z]);
      add(tube(rim, 0.05, 6), COLORS.blue);
      const mouldingY = (z) => 0.62 + 0.38 * smoothstep(-2, 13, z) ** 1.3;
      add(tube(hullLine(side, mouldingY, 6.85, 12.46, 10), 0.035, 6), COLORS.white);
      for (const z of [6.2, 5.35, 4.5, 3.65, 2.8, -1.35, -2.55]) addHullWindow(side, z);
      for (const z of [-4.3, -5.1]) {
        const x = side * hullHalf(z, 0.72);
        add(disc(0.15, x + side * 0.02, 0.72, z, side), COLORS.white);
        add(disc(0.1, x + side * 0.03, 0.72, z, side), COLORS.paneDark);
      }
      add(
        new THREE.CircleGeometry(0.1, 12)
          .scale(1.9, 0.65, 1)
          .rotateY(side * 1.2)
          .translate(side * (deckHalf(11.2) + 0.03), bulwarkTopY(11.2) - 0.17, 11.2),
        COLORS.steel,
      );
    }
    add(
      surface(2, STATIONS.length - 1, (u, v) => {
        const z = stationAt(1 - v);
        return [(u * 2 - 1) * (deckHalf(z) - 0.01), deckY(z), z];
      }),
      COLORS.deck,
    );
    const stemTop = bulwarkTopY(BOW_Z);
    const stemBand = bandFootY(BOW_Z);
    for (const [low, high, color] of [
      [-0.6, bootTopY(BOW_Z), COLORS.bootTop],
      [bootTopY(BOW_Z), stemBand, COLORS.white],
      [stemBand, stemTop + 0.06, COLORS.blue],
    ])
      add(boxAt(0.09, high - low, 0.09, 0, (low + high) / 2, BOW_Z - 0.02), color);
  }

  /** Set a framed window into the hull, following its curve. */
  function addHullWindow(side, z) {
    for (const [halfLength, low, high, out, color] of [
      [0.33, 0.52, 0.95, 0.012, COLORS.brass],
      [0.28, 0.57, 0.9, 0.022, COLORS.paneDark],
    ])
      add(
        surface(2, 1, (u, v) => {
          const at = z - side * (u * 2 - 1) * halfLength;
          const y = lerp(low, high, v);
          return [side * (hullHalf(at, y) + out), y, at];
        }),
        color,
      );
  }

  /* ---------- Paddle boxes ---------- */

  /** Outline one rounded slot in a paddle box face, radiating at an angle. */
  function slotPath(angle) {
    const inner = 0.44;
    const outer = lerp(1.14, 0.97, Math.sin(angle));
    const [innerHalf, outerHalf] = [0.04, 0.115];
    const points = [
      [inner, -innerHalf],
      ...Array.from({ length: 6 }, (_, i) => {
        const turn = (i / 5 - 0.5) * Math.PI;
        return [outer + Math.cos(turn) * outerHalf, Math.sin(turn) * outerHalf];
      }),
      [inner, innerHalf],
    ].map(
      ([along, across]) =>
        new THREE.Vector2(
          along * Math.cos(angle) - across * Math.sin(angle),
          PADDLE.hubRise + along * Math.sin(angle) + across * Math.cos(angle),
        ),
    );
    return new THREE.Path(points);
  }

  /** Cut the slotted face of a paddle box, split into its lettered front and its red edges. */
  function paddleFace() {
    const shape = new THREE.Shape();
    shape.moveTo(PADDLE.radius, 0);
    shape.absarc(0, 0, PADDLE.radius, 0, Math.PI, false);
    shape.closePath();
    const slots = 10;
    for (let i = 0; i < slots; i++)
      shape.holes.push(slotPath(lerp(0.09, Math.PI - 0.09, i / (slots - 1))));
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.07,
      bevelEnabled: false,
      curveSegments: 28,
    });
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, position.getX(i) / ARCH_SPAN[0] + 0.5, position.getY(i) / ARCH_SPAN[1]);
    const pick = (material) => {
      const chosen = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes)) {
        const values = geometry.groups
          .filter(({ materialIndex }) => materialIndex === material)
          .flatMap(({ start, count }) =>
            Array.from(
              attribute.array.slice(
                start * attribute.itemSize,
                (start + count) * attribute.itemSize,
              ),
            ),
          );
        chosen.setAttribute(name, new THREE.Float32BufferAttribute(values, attribute.itemSize));
      }
      return chosen;
    };
    return { front: pick(0), edges: pick(1) };
  }

  /** Build a paddle box: a white drum, dark red inside, with a slotted, lettered face, standing on the sponson. */
  function addPaddleBox(side) {
    const { z, baseY, radius, outer } = PADDLE;
    const { front, edges } = paddleFace();
    const place = (geometry, x) =>
      geometry.rotateY((side * Math.PI) / 2).translate(side * x, baseY, z);
    add(place(front, outer - 0.07), COLORS.white, "arch");
    add(place(edges, outer - 0.07), COLORS.red);
    add(place(new THREE.CircleGeometry(radius - 0.05, 24, 0, Math.PI), 2.27), COLORS.slotRed);
    const drum = (drumRadius, from, to) =>
      surface(20, 1, (u, v) => {
        const angle = (side > 0 ? u : 1 - u) * Math.PI;
        return [
          side * lerp(from, to, v),
          baseY + Math.sin(angle) * drumRadius,
          z - Math.cos(angle) * drumRadius,
        ];
      });
    add(drum(radius - 0.03, outer - 0.03, 1.98), COLORS.white);
    add(drum(radius - 0.06, outer - 0.08, 2.27), COLORS.slotRed);
    add(boxAt(0.1, 0.2, radius * 2 + 0.2, side * (outer - 0.01), baseY + 0.1, z), COLORS.white);
    add(
      rodBetween(
        [side * outer, baseY + PADDLE.hubRise, z],
        [side * (outer + 0.05), baseY + PADDLE.hubRise, z],
        0.07,
        10,
      ),
      COLORS.red,
    );
    for (const end of [-1, 1])
      add(
        boxAt(0.86, 0.36, 0.1, side * 2.46, baseY + 0.18, z + end * (radius + 0.01)),
        COLORS.blue,
      );
  }

  /**
   * Build a whole paddle wheel, centred on its axle. The floats show under the paddle box and through its slots.
   * @param {number} side 1 for port or -1 for starboard.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function paddleWheelParts(side) {
    const { arms, wheelRadius } = PADDLE;
    const rimAt = (x, angle, radius) => [
      side * x,
      -Math.sin(angle) * radius,
      Math.cos(angle) * radius,
    ];
    const armAngles = Array.from({ length: arms }, (_, i) => (i / arms) * Math.PI * 2);
    const geometries = [rodBetween([side * 2.28, 0, 0], [side * 2.82, 0, 0], 0.1, 8)];
    for (const [x, lean] of [
      [2.36, 0.16],
      [2.76, -0.16],
    ]) {
      for (const angle of armAngles)
        geometries.push(
          rodBetween(rimAt(x, angle, 0.08), rimAt(x, angle + lean, wheelRadius), 0.028, 4),
        );
      for (const radius of [0.62, wheelRadius - 0.04])
        geometries.push(
          new THREE.TorusGeometry(radius, 0.026, 4, 24)
            .rotateY(Math.PI / 2)
            .translate(side * x, 0, 0),
        );
    }
    for (const angle of armAngles)
      geometries.push(
        new THREE.BoxGeometry(0.46, 0.2, 0.03)
          .rotateX(angle + Math.PI / 2)
          .translate(...rimAt(2.56, angle, wheelRadius - 0.12)),
      );
    return geometries.map((geometry) => {
      mapToAtlas(geometry);
      return { geometry, color: COLORS.red };
    });
  }

  /** Frame the sponson that carries a paddle box, in blue timber standing off the hull. */
  function addSponson(side) {
    const { z, baseY, radius, outer } = PADDLE;
    const [aft, fore] = [z - radius - 0.75, z + radius + 0.75];
    const deckPlan = [
      [2, aft - 1],
      [outer, aft],
      [outer, fore],
      [2, fore + 1],
    ].map(([x, at]) => [side * x, at]);
    const opening = [z - radius + 0.1, z + radius - 0.1];
    for (const [from, to] of [
      [0, opening[0]],
      [opening[1], 3],
    ]) {
      const plan = from
        ? [[side * 2, from], [side * outer, from], deckPlan[2], deckPlan[3]]
        : [deckPlan[0], deckPlan[1], [side * outer, to], [side * 2, to]];
      add(slab(side > 0 ? plan : plan.reverse(), baseY - 0.11, baseY), COLORS.deck);
    }
    const lowerY = [0.26, 0.38];
    const lowerPlan = [
      [hullHalf(aft - 1.5, 0.32), aft - 1.5],
      [outer - 0.06, aft],
      [outer - 0.06, fore],
      [hullHalf(fore + 2.9, 0.32), fore + 2.9],
    ].map(([x, at]) => [side * x, at]);
    for (let i = 1; i < deckPlan.length; i++) {
      add(
        wallBetween(deckPlan[i - 1], deckPlan[i], [baseY - 0.13, baseY + 0.02], 0.1),
        COLORS.blue,
      );
      add(wallBetween(lowerPlan[i - 1], lowerPlan[i], lowerY, 0.13), COLORS.blue);
    }
    for (const at of [aft + 0.05, aft + 0.62, fore - 0.62, fore - 0.05]) {
      add(
        rodBetween(
          [side * (outer - 0.06), 0.3, at],
          [side * (outer - 0.04), baseY - 0.1, at],
          0.06,
          6,
        ),
        COLORS.blue,
      );
      add(boxAt(0.8, 0.09, 0.09, side * 2.5, 0.32, at), COLORS.blue);
    }
  }

  /* ---------- Saloon ---------- */

  /** Half the width of the deckhouse walls, just inside the edge of the deck. */
  const wallHalf = (z) => Math.min(WALL_HALF_WIDTH, deckHalf(z) - 0.12);

  /** Glaze an upright opening between two [x, z] points. */
  const addPane = (from, to, heights) =>
    panes.push({ geometry: wallBetween(from, to, heights, 0.012) });

  /** Outline the saloon roof, which overhangs the walls and rounds the stern. */
  function roofPlan(overhang) {
    const stations = Array.from({ length: 9 }, (_, i) => stationZ(0.02 + (i / 8) * 0.28));
    const edge = [...stations, SALOON.front + overhang].map((z) => [wallHalf(z) + overhang, z]);
    return [...edge, ...edge.map(([x, z]) => [-x, z]).reverse()];
  }

  /** Build one side of the saloon: panelled below, with wide windows between white pillars above. */
  function addSaloonSide(side) {
    const { front, aft, sill, windowTop, eaves } = SALOON;
    const at = (z, out = 0) => [side * (wallHalf(z) + out), z];
    const bays = [
      [-10.45, -9.3],
      [-9.02, -7.87],
      [-7.6, -6.45],
      [-6.18, -5.03],
      [-4.76, -3.61],
      [-3.34, -2.19],
    ];
    const stations = [aft, ...bays.map(([, to], i) => (to + (bays[i + 1]?.[0] ?? -2)) / 2), front];
    for (let i = 1; i < stations.length; i++) {
      const [from, to] = [at(stations[i - 1]), at(stations[i])];
      add(wallBetween(from, to, [1.1, sill], 0.06), COLORS.white);
      add(wallBetween(from, to, [windowTop, eaves + 0.02], 0.06), COLORS.white);
      add(
        wallBetween(
          at(stations[i - 1], 0.03),
          at(stations[i], 0.03),
          [sill - 0.02, sill + 0.03],
          0.07,
        ),
        COLORS.varnish,
      );
    }
    const pillars = [
      [aft, bays[0][0]],
      ...bays.map(([, to], i) => [to, bays[i + 1]?.[0] ?? -2]),
      [2.5, front],
    ];
    for (const [from, to] of pillars)
      add(wallBetween(at(from), at(to), [sill, windowTop], 0.08), COLORS.white);
    for (const [from, to] of [...bays, [-1.15, 2.5]]) addPane(at(from), at(to), [sill, windowTop]);

    const door = [-2, -1.15];
    for (const z of [door[0] + 0.05, (door[0] + door[1]) / 2, door[1] - 0.05])
      add(wallBetween(at(z - 0.05), at(z + 0.05), [sill, windowTop], 0.09), COLORS.varnish);
    addPane(at(door[0]), at(door[1]), [sill, windowTop]);

    for (let slat = 0; slat < 4; slat++)
      add(
        boxAt(0.05, 0.05, 1.3, side * (WALL_HALF_WIDTH + 0.05), 1.3 + slat * 0.19, -1.85),
        COLORS.roof,
      );
    for (const z of [-2.5, -1.2])
      add(boxAt(0.05, 0.78, 0.05, side * (WALL_HALF_WIDTH + 0.06), 1.58, z), COLORS.white);

    for (const z of [-9.9, -8.45, -7.05, -5.6, -4.2])
      addLifebuoy([side * (wallHalf(z) + 0.09), deckY(z) + 0.42, z], side);
  }

  /** Build the glazed shelter that follows the curve of the stern. */
  function addSternShelter() {
    const { sill, windowTop, eaves } = SALOON;
    const steps = 5;
    const quarter = Array.from({ length: steps }, (_, i) => {
      const z = lerp(SHELTER_FRONT, -12.2, i / (steps - 1));
      return [wallHalf(z), z];
    });
    const outline = [...quarter, ...quarter.map(([x, z]) => [-x, z]).reverse()];
    for (let i = 1; i < outline.length; i++) {
      const [from, to] = [outline[i - 1], outline[i]];
      add(wallBetween(from, to, [1.2, sill], 0.05), COLORS.white);
      add(wallBetween(from, to, [windowTop, eaves + 0.02], 0.05), COLORS.white);
      add(wallBetween(from, to, [sill - 0.02, sill + 0.04], 0.09), COLORS.white);
      addPane(from, to, [sill, windowTop]);
    }
    for (const i of [0, 2, 4, 5, 7, 9]) {
      const [x, z] = outline[i];
      add(rodBetween([x, 1.2, z], [x, eaves, z], 0.04, 6), COLORS.white);
    }
  }

  /** Close the front of the saloon with varnished boards, and a glazed door on each side of the wheelhouse. */
  function addSaloonFront() {
    const { front, eaves } = SALOON;
    add(
      wallBetween([-WALL_HALF_WIDTH, front], [WALL_HALF_WIDTH, front], [1.1, eaves], 0.06),
      COLORS.varnish,
      "planks",
    );
    for (const side of SIDES) {
      add(boxAt(0.6, 1.62, 0.04, side * 1.5, 2, front + 0.04), COLORS.darkWood);
      add(boxAt(0.44, 0.85, 0.03, side * 1.5, 2.3, front + 0.055), COLORS.paneDark);
      add(
        boxAt(
          0.14,
          eaves - 1.1,
          0.12,
          side * (WALL_HALF_WIDTH - 0.04),
          (eaves + 1.1) / 2,
          front + 0.02,
        ),
        COLORS.white,
      );
    }
  }

  /** Lay the flat roof with everything stowed on it. */
  function addRoof() {
    const { eaves, roof } = SALOON;
    add(slab(roofPlan(0.13), eaves, roof - 0.03), COLORS.white);
    add(slab(roofPlan(0.09), roof - 0.03, roof), COLORS.roof);
    for (const side of SIDES) {
      for (const z of [-3.4, -5.9, -8.4]) addBuoyantRaft(side * 1.25, roof + 0.13, z, 2.35, 0.95);
      for (const z of [-4.5, -7.6]) addBuoyantRaft(side * 1.2, roof + 0.31, z, 1.5, 0.7);
      addLiferaftCanister(side * 0.55, roof + 0.31, -11.1);
    }
    add(boxAt(0.7, 0.16, 0.5, 0.9, roof + 0.08, 0.1), COLORS.black);
    add(boxAt(0.5, 0.12, 0.7, -0.8, roof + 0.06, -0.6), COLORS.black);
    add(boxAt(0.9, 0.1, 1.2, 0, roof + 0.05, -6), COLORS.white);
  }

  /** Lay an orange buoyant apparatus flat: a padded rectangular ring with white bands and a slatted middle. */
  function addBuoyantRaft(x, y, z, length, width) {
    const [halfWidth, halfLength, padding] = [width / 2, length / 2, 0.11];
    for (const end of SIDES) {
      const rim = x + end * (halfWidth - padding);
      const tail = z + end * (halfLength - padding);
      add(
        rodBetween([rim, y, z - halfLength], [rim, y, z + halfLength], padding, 8),
        COLORS.orange,
      );
      add(
        rodBetween([x - halfWidth, y, tail], [x + halfWidth, y, tail], padding, 8),
        COLORS.orange,
      );
      for (const share of [-0.28, 0.28])
        add(
          rodBetween(
            [rim, y, z + share * length - 0.06],
            [rim, y, z + share * length + 0.06],
            padding + 0.008,
            8,
          ),
          COLORS.white,
        );
    }
    for (const share of [-0.25, 0, 0.25])
      add(boxAt(width - padding * 2, 0.03, 0.14, x, y - 0.03, z + share * length), COLORS.orange);
  }

  /** Strap down a white liferaft canister. */
  function addLiferaftCanister(x, y, z) {
    add(
      new THREE.CapsuleGeometry(0.27, 0.68, 3, 12).rotateX(Math.PI / 2).translate(x, y, z),
      COLORS.white,
    );
    for (const offset of [-0.25, 0, 0.25])
      add(
        rodBetween([x, y, z + offset - 0.02], [x, y, z + offset + 0.02], 0.282, 12),
        COLORS.steel,
      );
    for (const offset of [-0.3, 0.3])
      add(boxAt(0.5, 0.1, 0.08, x, y - 0.27, z + offset), COLORS.white);
  }

  /** Furnish the saloon with rows of seat backs that show above the sills. */
  function addSaloonSeats() {
    for (const z of [-9.4, -7.9, -6.4, -4.9, -3.4])
      for (const side of SIDES) {
        const y = deckY(z);
        add(boxAt(1.05, 0.95, 0.07, side * 1.25, y + 0.48, z), COLORS.darkWood);
        add(boxAt(1.05, 0.08, 0.45, side * 1.25, y + 0.43, z + 0.25), COLORS.darkWood);
      }
  }

  /* ---------- Wheelhouse, cabin and funnel ---------- */

  const WHEELHOUSE_PLAN = [
    [0.98, 2.7],
    [0.98, 3.5],
    [0.58, 4],
    [-0.58, 4],
    [-0.98, 3.5],
    [-0.98, 2.7],
  ];

  /** Build the varnished wheelhouse, windowed all round. */
  function addWheelhouse() {
    const [floor, sill, head, eaves] = [1.1, 2.72, 3.36, 3.5];
    const outline = [...WHEELHOUSE_PLAN, WHEELHOUSE_PLAN[0]];
    for (let i = 1; i < outline.length; i++) {
      const [from, to] = [outline[i - 1], outline[i]];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      add(
        wallBetween(from, to, [floor, sill], 0.06),
        COLORS.honey,
        "planks",
        Math.min(1, length / 1.25),
      );
      add(wallBetween(from, to, [sill - 0.03, sill + 0.05], 0.1), COLORS.varnish);
      add(wallBetween(from, to, [head, eaves], 0.08), COLORS.varnish);
      addPane(from, to, [sill, head]);
      const mullions = Math.max(1, Math.round(length / 0.6));
      for (let post = 0; post < mullions; post++) {
        const [x, z] = [
          lerp(from[0], to[0], post / mullions),
          lerp(from[1], to[1], post / mullions),
        ];
        add(rodBetween([x, sill, z], [x, head, z], 0.05, 6), COLORS.varnish);
      }
    }
    const widen = (amount) =>
      WHEELHOUSE_PLAN.map(([x, z]) => [x + Math.sign(x) * amount, z + (z < 3 ? -amount : amount)]);
    const plan = (amount) => widen(amount).reverse();
    add(slab(plan(0.16), eaves, eaves + 0.05), COLORS.darkWood);
    add(slab(plan(0.1), eaves + 0.05, eaves + 0.1), COLORS.white);
    const top = eaves + 0.1;
    add(rodBetween([-0.8, top + 0.07, 3.75], [0.8, top + 0.07, 3.75], 0.07, 8), COLORS.blue);
    for (const [x, radius] of [
      [0.62, 0.13],
      [-0.5, 0.09],
      [-0.2, 0.09],
    ]) {
      add(
        rodBetween([x, top + 0.14, 3.72], [x, top + 0.14, 3.98], radius * 0.5, 10, radius),
        COLORS.white,
      );
      add(disc(radius * 0.85, x, top + 0.14, 3.985, 0), COLORS.steel);
      add(rodBetween([x, top, 3.78], [x, top + 0.14, 3.78], 0.025, 5), COLORS.steel);
    }
    add(rodBetween([0.75, top, 3.2], [0.75, top + 1.1, 3.2], 0.012, 4, 0.006), COLORS.white);
    add(disc(0.14, 0.02, 2.45, 4.036, 0), COLORS.brass);
    for (const side of SIDES) {
      add(boxAt(0.02, 0.42, 0.3, side * 1.018, 2.2, 3.22), COLORS.brass);
      add(boxAt(0.02, 1.62, 0.05, side * 1.018, 1.9, 2.98), COLORS.darkWood);
    }
    add(
      new THREE.TorusGeometry(0.28, 0.02, 5, 16).rotateX(-0.25).translate(0, 2.66, 3.66),
      COLORS.darkWood,
    );
  }

  /** Build the low companionway cabin in front of the wheelhouse, with brass portholes and blue lockers. */
  function addLowCabin() {
    const [half, aft, fore, floor, top] = [0.78, 4.03, 5.85, 1.12, 2.22];
    const corners = [
      [half, aft],
      [half, fore],
      [-half, fore],
      [-half, aft],
    ];
    for (let i = 1; i < corners.length; i++)
      add(wallBetween(corners[i - 1], corners[i], [floor, top], 0.06), COLORS.varnish, "planks", 1);
    const roofHalf = half + 0.09;
    const camber = (x) => 0.12 * (1 - (x / roofHalf) ** 2);
    const roofPoint = (u, z) => {
      const x = (u * 2 - 1) * roofHalf;
      return [x, top + 0.07 + camber(x), z];
    };
    add(
      surface(8, 1, (u, v) => roofPoint(u, lerp(fore + 0.1, aft, v))),
      COLORS.darkWood,
    );
    add(
      surface(8, 1, (u, v) => {
        const [x, y, z] = roofPoint(u, fore + 0.1);
        return [x, lerp(top - 0.02, y, v), z];
      }),
      COLORS.varnish,
    );
    for (const side of SIDES) {
      add(
        boxAt(
          0.05,
          0.1,
          fore - aft + 0.1,
          side * (roofHalf - 0.02),
          top + 0.03,
          (fore + aft) / 2 + 0.05,
        ),
        COLORS.varnish,
      );
      add(boxAt(0.06, 0.04, 0.85, side * (roofHalf - 0.02), top + 0.1, aft + 0.45), COLORS.blue);
      for (const z of [4.65, 5.35]) {
        add(disc(0.14, side * (half + 0.035), 1.93, z, side), COLORS.brass);
        add(disc(0.1, side * (half + 0.045), 1.93, z, side), COLORS.paneDark);
      }
      const x = side * 0.42;
      add(disc(0.14, x, 1.93, fore + 0.035, 0), COLORS.brass);
      add(disc(0.1, x, 1.93, fore + 0.045, 0), COLORS.paneDark);
      add(boxAt(0.36, 0.5, 2.1, side * 1.02, deckY(4) + 0.22, 3.95), COLORS.blue);
    }
  }

  /** Raise the raked white funnel, with blue bands, a red badge on each side, and stays to the wheelhouse. */
  function addFunnel() {
    const foot = new THREE.Vector3(0, SALOON.roof - 0.05, 2.05);
    const head = new THREE.Vector3(0, 4.85, 1.68);
    const at = (share) => foot.clone().lerp(head, share).toArray();
    const radius = 0.29;
    const band = (from, to, grow, color) =>
      add(rodBetween(at(from), at(to), radius + grow, 18), color);
    band(0, 0.99, 0, COLORS.white);
    band(0, 0.17, 0.008, COLORS.blue);
    band(0.6, 0.625, 0.008, COLORS.blue);
    band(0.965, 1, 0.012, COLORS.blue);
    const tilt = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      head.clone().sub(foot).normalize(),
    );
    const cap = new THREE.CircleGeometry(radius - 0.03, 16)
      .rotateX(-Math.PI / 2)
      .applyQuaternion(tilt);
    add(cap.translate(...at(1.004)), COLORS.black);
    for (const side of SIDES)
      add(
        new THREE.CylinderGeometry(
          radius + 0.012,
          radius + 0.012,
          0.46,
          8,
          1,
          true,
          (side * Math.PI) / 2 - 0.85,
          1.7,
        )
          .applyQuaternion(tilt)
          .translate(...at(0.795)),
        COLORS.white,
        "emblem",
      );
    for (const side of SIDES)
      add(rodBetween(at(0.62), [side * 0.8, 3.6, 2.85], 0.009, 3), COLORS.steel);
  }

  /* ---------- Foredeck ---------- */

  /** Hang a blue and white lifebuoy flat against a side of the boat. */
  function addLifebuoy([x, y, z], side) {
    for (let quarter = 0; quarter < 4; quarter++)
      add(
        new THREE.TorusGeometry(0.27, 0.07, 6, 4, Math.PI / 2)
          .rotateZ((quarter - 0.5) * (Math.PI / 2))
          .scale(1, 1, 0.7)
          .rotateY((side * Math.PI) / 2)
          .translate(x, y, z),
        quarter % 2 ? COLORS.buoyWhite : COLORS.blue,
      );
  }

  /** Fence the foredeck with white rails under a varnished handrail, carrying the name boards. */
  function addRailings() {
    const posts = 9;
    const edgeAt = (side, z, height) => [side * (deckHalf(z) - 0.07), deckY(z) + height, z];
    const line = (side, height) =>
      Array.from({ length: posts }, (_, i) =>
        edgeAt(side, lerp(RAIL_AFT, RAIL_FORE, i / (posts - 1)), height),
      );
    for (const side of SIDES) {
      for (const [x, y, z] of line(side, 0))
        add(rodBetween([x, y, z], [x, y + HANDRAIL_HEIGHT, z], 0.026, 5), COLORS.white);
      for (const height of RAIL_HEIGHTS) add(tube(line(side, height), 0.017, 4), COLORS.white);
      add(tube(line(side, HANDRAIL_HEIGHT), 0.032, 6), COLORS.darkWood);
      addNameBoard(side, edgeAt(side, 8.05, 0.72), edgeAt(side, 5.95, 0.72));
      const [x, y, z] = edgeAt(side, 4.85, 0.66);
      addLifebuoy([x + side * 0.08, y, z], side);
    }
    for (const height of [...RAIL_HEIGHTS, HANDRAIL_HEIGHT])
      add(
        rodBetween(edgeAt(-1, RAIL_FORE, height), edgeAt(1, RAIL_FORE, height), 0.02, 5),
        height === HANDRAIL_HEIGHT ? COLORS.darkWood : COLORS.white,
      );
  }

  /** Fix a lettered name board outside the rails between two points, reading from its left as seen from the water. */
  function addNameBoard(side, fore, aft) {
    const out = 0.045;
    const [left, right] = side > 0 ? [fore, aft] : [aft, fore];
    const halfHeight = 0.155;
    const boardAt = (offset) => (u, v) => [
      lerp(left[0], right[0], u) + side * offset,
      lerp(left[1], right[1], u) + (v * 2 - 1) * halfHeight,
      lerp(left[2], right[2], u),
    ];
    add(surface(1, 1, boardAt(out)), 0xffffff, "board");
    const inner = boardAt(out - 0.012);
    add(
      surface(1, 1, (u, v) => inner(1 - u, v)),
      COLORS.varnish,
    );
  }

  /** Build a slatted bench along the X axis, then turn and place it. */
  function addBench(x, z, length, facing) {
    const y = deckY(z);
    const place = (geometry) => geometry.rotateY(facing).translate(x, y, z);
    for (const depth of [-0.14, 0, 0.14])
      add(place(boxAt(length, 0.03, 0.11, 0, 0.45, depth)), COLORS.bench);
    for (const height of [0.65, 0.8])
      add(place(boxAt(length, 0.11, 0.03, 0, height, -0.24)), COLORS.varnish);
    for (const end of SIDES) {
      const at = end * (length / 2 - 0.12);
      add(place(boxAt(0.04, 0.88, 0.04, at, 0.44, -0.21)), COLORS.black);
      add(place(boxAt(0.04, 0.44, 0.04, at, 0.22, 0.17)), COLORS.black);
    }
  }

  /** Stand a white ventilator cowl with a red throat, facing forwards. */
  function addCowl(x, z, height = 0.42) {
    const y = deckY(z);
    add(rodBetween([x, y, z], [x, y + height, z], 0.09, 8), COLORS.white);
    add(
      rodBetween([x, y + height, z - 0.1], [x, y + height, z + 0.14], 0.13, 12, 0.19),
      COLORS.white,
    );
    add(new THREE.SphereGeometry(0.14, 8, 5).translate(x, y + height, z - 0.07), COLORS.white);
    add(disc(0.165, x, y + height, z + 0.146, 0), COLORS.red);
  }

  /** Fit out the bow: davit, cowls, bollards and flagstaff. */
  function addBowFittings() {
    for (const [x, z] of [
      [0.72, 10.1],
      [-0.72, 10.1],
      [1.42, 4.35],
      [-1.42, 4.35],
    ])
      addCowl(x, z);
    const davitY = deckY(11.1);
    add(boxAt(0.1, 1.05, 0.1, 0, davitY + 0.52, 11.1), COLORS.blue);
    add(boxAt(0.09, 0.09, 1.15, 0, davitY + 1.05, 10.75), COLORS.blue);
    add(rodBetween([0, davitY + 0.62, 11.05], [0, davitY + 1.02, 10.7], 0.035, 5), COLORS.red);
    add(rodBetween([-0.2, davitY + 0.2, 11.3], [0.2, davitY + 0.2, 11.3], 0.12, 10), COLORS.steel);
    add(rodBetween([0, deckY(11.85), 11.85], FLAGSTAFF_HEAD, 0.028, 6, 0.018), COLORS.white);
    for (const side of SIDES) {
      const z = -11.95;
      add(
        rodBetween([side * 1.15, deckY(z), z], [side * 1.15, deckY(z) + 0.2, z], 0.05, 6),
        COLORS.blue,
      );
    }
    for (const [x, z, length, facing] of BENCHES) addBench(x, z, length, facing);
  }

  const FLAGSTAFF_HEAD = [0, 3.75, 11.8];

  /** Foredeck benches as [x, z, length, the way sitters face as a turn from forwards towards port]. */
  const BENCHES = [
    [0.62, 6.55, 1.1, 0],
    [-0.62, 6.55, 1.1, 0],
    [0.56, 7.7, 1, 0],
    [-0.56, 7.7, 1, 0],
    [0, 8.85, 1.4, 0],
  ];

  /* ---------- People ---------- */

  /**
   * Add a simple clothed figure, light enough for a crowd: about 500 triangles against 10,000 for one from people.js.
   * @param {{at: number[], facing: number, isSeated: boolean, skin: number, hair: number, top: number, legs: number,
   *   reach: number}} figure Where the hips are above the deck, the turn from forwards towards port, clothing colours, and
   *   how far the hands are held out in front.
   */
  function addFigure({ at, facing, isSeated, skin, hair, top, legs, reach = 0.3 }) {
    const place = (geometry, color) => add(geometry.rotateY(facing).translate(...at), color);
    place(
      new THREE.CapsuleGeometry(0.14, 0.3, 2, 8).scale(1.25, 1, 0.8).translate(0, 0.27, 0),
      top,
    );
    place(rodBetween([0, 0.5, 0], [0, 0.62, 0.015], 0.05, 6), skin);
    place(new THREE.SphereGeometry(0.1, 8, 6).scale(0.86, 1.18, 1).translate(0, 0.7, 0.02), skin);
    place(
      new THREE.SphereGeometry(0.115, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56)
        .scale(0.9, 1.1, 1)
        .rotateX(-0.72)
        .translate(0, 0.715, 0.005),
      hair,
    );
    place(boxAt(0.022, 0.04, 0.03, 0, 0.69, 0.12), skin);
    for (const side of SIDES) {
      place(new THREE.PlaneGeometry(0.022, 0.014).translate(side * 0.034, 0.715, 0.119), 0x1d1512);
      const elbow = [side * 0.225, 0.2, 0.03];
      place(rodBetween([side * 0.155, 0.45, 0], elbow, 0.052, 6, 0.045), top);
      place(rodBetween(elbow, [side * 0.12, 0.16 + reach * 0.3, reach], 0.042, 6, 0.034), skin);
      const knee = isSeated ? [side * 0.11, 0.03, 0.42] : [side * 0.1, -0.42, 0.02];
      const ankle = isSeated ? [side * 0.11, -0.4, 0.4] : [side * 0.1, -0.84, 0];
      place(rodBetween([side * 0.09, 0.02, 0], knee, 0.085, 6, 0.062), legs);
      place(rodBetween(knee, ankle, 0.06, 6, 0.045), legs);
      place(boxAt(0.09, 0.07, 0.24, ankle[0], ankle[1] - 0.03, ankle[2] + 0.06), 0x2a2523);
    }
  }

  /** Put the helmsman in the wheelhouse and scatter passengers about the foredeck and saloon. */
  function addPeople() {
    const random = seededRandom(25);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const passenger = () => ({
      skin: pick([0xd9a583, 0xc98d69, 0x8d5a3c, 0x5f3b28, 0xe2b596]),
      hair: pick([0x2a1d16, 0x5b3a22, 0x9a7a4c, 0xb9b4ac, 0x17120f]),
      top: pick([0x3c6e8f, 0xb8483a, 0xe6e1d3, 0x4f7a4a, 0xd9a93c, 0x5d4a73, 0x24344f]),
      legs: pick([0x26304a, 0x3a3a3c, 0xa8987a, 0x4b5a6a]),
      reach: 0.24 + random() * 0.1,
    });
    addFigure({
      at: [0, 2.42, 3.3],
      facing: 0,
      isSeated: false,
      skin: 0xd09a78,
      hair: 0xb9b4ac,
      top: 0xf0f0ec,
      legs: 0x1d2436,
      reach: 0.34,
    });
    const seated = [
      [0.85, 6.55, 0],
      [0.38, 6.55, 0],
      [-0.62, 6.55, 0.2],
      [-0.8, 7.7, 0],
      [-0.33, 7.7, 0],
      [0.25, 8.85, -0.3],
      [1.45, -9.15, 0],
      [-1.4, -9.15, 0],
      [1.5, -6.15, 0.4],
      [1, -6.15, 0],
      [-1.5, -6.15, -0.3],
      [-1.45, -4.65, 0],
      [1.4, -3.15, 0.3],
    ];
    for (const [x, z, facing] of seated)
      addFigure({ at: [x, deckY(z) + 0.55, z], facing, isSeated: true, ...passenger() });
    for (const [x, z, facing] of [
      [1.3, 7.6, 1.3],
      [-1.55, 1.7, -1.5],
      [0.1, -11.7, 2.9],
    ])
      addFigure({ at: [x, deckY(z) + 0.91, z], facing, isSeated: false, ...passenger() });
  }

  /* ---------- Assembly ---------- */

  /** Attach a named mesh that receives shadows, and casts them unless told otherwise. */
  function addMesh(name, geometry, material, isCastingShadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `yarmouth-belle-${name}`;
    mesh.castShadow = isCastingShadow;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }

  /** Hoist the flag, streaming aft from the bow staff. */
  function addFlag() {
    const geometry = new THREE.PlaneGeometry(0.62, 0.38, 10, 2)
      .translate(0.31, 0, 0)
      .rotateY(Math.PI / 2);
    mapToAtlas(geometry, "flag");
    WeirPool.util.keepShape(geometry);
    const cloth = addMesh("flag", geometry, clothMaterial);
    cloth.position.set(FLAGSTAFF_HEAD[0], FLAGSTAFF_HEAD[1] - 0.22, FLAGSTAFF_HEAD[2]);
    return cloth;
  }

  /** Hang both paddle wheels on their shared axle line, as one mesh that turns about it. */
  function addPaddleWheels() {
    const wheels = addMesh(
      "paddle-wheels",
      mergeParts(SIDES.flatMap(paddleWheelParts)),
      paintMaterial,
    );
    wheels.position.set(0, PADDLE.baseY, PADDLE.z);
    return wheels;
  }

  const root = new THREE.Group();
  root.name = "yarmouth-belle";
  const atlas = canvasTexture(ATLAS_SIZE, ATLAS_SIZE, drawAtlas);
  const paintMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: atlas,
    roughness: 0.5,
    envMapIntensity: 0.75,
    side: THREE.DoubleSide,
  });
  const clothMaterial = new THREE.MeshStandardMaterial({
    map: atlas,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x2b3a3e,
    roughness: 0.06,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });

  addHull();
  for (const side of SIDES) {
    addSponson(side);
    addPaddleBox(side);
    addSaloonSide(side);
  }
  addSternShelter();
  addSaloonFront();
  addRoof();
  addSaloonSeats();
  addWheelhouse();
  addLowCabin();
  addFunnel();
  addRailings();
  addBowFittings();
  addPeople();
  addMesh("body", mergeParts(parts), paintMaterial);
  addMesh("glass", mergeParts(panes), glassMaterial, false);
  const paddleWheels = addPaddleWheels();
  const flag = addFlag();
  let flutter = 0;
  let paddleSpeed = 0;

  /** Turn the paddle wheels to suit her speed, gathering and losing way smoothly. A negative speed turns them astern. */
  function turnPaddleWheels(dt, speed) {
    paddleSpeed = THREE.MathUtils.damp(paddleSpeed, speed, PADDLE.response, dt);
    const turn = (paddleSpeed / PADDLE.wheelRadius) * dt;
    paddleWheels.rotation.x = (paddleWheels.rotation.x + turn) % (Math.PI * 2);
  }

  /**
   * Fly the flag and turn the paddle wheels; everything else on the boat is fixed.
   * @param {{time: number, dt: number, speed: number}} motion Seconds since the start and since the last frame, and
   *   metres per second through the water, negative when going astern.
   */
  function animate({ dt, speed }) {
    turnPaddleWheels(dt, speed);
    flutter += dt * (4 + Math.abs(speed) * 1.6);
    const { position } = flag.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const fromStaff = -position.getZ(i);
      position.setX(i, Math.sin(fromStaff * 11 - flutter) * fromStaff * 0.17);
    }
    position.needsUpdate = true;
    flag.geometry.computeVertexNormals();
  }

  return { root, animate };
};
