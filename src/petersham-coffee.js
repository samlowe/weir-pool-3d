/* The Mobile Landlords at the Petersham Lodge Woods towpath junction. */
WeirPool.petershamCoffee = (() => {
  const { util, world, eelPieGreenery, figures } = WeirPool;
  const { boxAt, rodBetween, canvasTexture, seededRandom } = util;
  const { ground } = world.LEVELS;
  const JUNCTION = [888.3, -2000.2];
  const ANGLE = Math.atan2(14.3, 19.3);
  const VAN = [-3.18, 5.85, -0.13];
  const TRAILER = [-6.01, 6.45, -0.03];
  const C = {
    white: 0xf1f2eb,
    silver: 0xaeb5b6,
    steel: 0xced4d5,
    rubber: 0x242728,
    dark: 0x343437,
    glass: 0x26363b,
    red: 0xb82528,
    amber: 0xe89736,
    green: 0x3b6451,
    cream: 0xbfb18b,
    wood: 0x775a43,
    oak: 0xb58d60,
  };

  /** Convert downstream / inland offsets at the mapped fork to world X/Z. */
  const at = (x, z) => [
    JUNCTION[0] + x * Math.cos(ANGLE) + z * Math.sin(ANGLE),
    JUNCTION[1] - x * Math.sin(ANGLE) + z * Math.cos(ANGLE),
  ];
  const apron = [
    [-11.3, 2.1],
    [-8.9, 0.95],
    [-3.2, 1.08],
    [-0.7, 1.2],
    [-0.95, 3.4],
    [-1.5, 8.35],
    [-3.6, 9.5],
    [-7.5, 9.55],
    [-10.2, 7.8],
    [-11.5, 4.4],
  ].map(([x, z]) => at(x, z));

  /** Build meshes with shared finishes; the reach batches them with its other static scenery. */
  function workshop() {
    const materials = new Map();
    /** Make a model assembly whose position is in the coffee stop's local axes. */
    function assembly(name, x = 0, z = 0, angle = 0) {
      const group = new THREE.Group();
      group.name = name;
      group.position.set(x, 0, z);
      group.rotation.y = angle;
      /** Fit a mesh with a flat colour or a custom finish, optionally without a cast shadow. */
      function mesh(geometry, finish, casts = true) {
        if (typeof finish === "number") {
          if (!materials.has(finish))
            materials.set(
              finish,
              new THREE.MeshStandardMaterial({ color: finish, roughness: 0.76 }),
            );
          finish = materials.get(finish);
        }
        const part = new THREE.Mesh(geometry, finish);
        part.castShadow = casts;
        part.receiveShadow = true;
        group.add(part);
        return part;
      }
      /** Fit a centred rectangular part. */
      const box = (w, h, d, x, y, z, color) => mesh(boxAt(w, h, d, x, y, z), color);
      /** Fit a tapered or constant-width rod. */
      const rod = (a, b, r, color) => mesh(rodBetween(a, b, r, 8), color);
      /** Fit an upright cylinder. */
      const drum = (r, h, x, y, z, color) =>
        mesh(new THREE.CylinderGeometry(r, r, h, 16).translate(x, y, z), color);
      /** Fit a painted plate, with its front initially facing local +Z. */
      const plate = (w, h, x, y, z, turn, draw, pitch = 0) =>
        mesh(
          new THREE.PlaneGeometry(w, h).rotateX(pitch).rotateY(turn).translate(x, y, z),
          new THREE.MeshStandardMaterial({ map: canvasTexture(256, 256, draw), roughness: 0.83 }),
          false,
        );
      return { group, mesh, box, rod, drum, plate };
    }
    return assembly;
  }

  /** Extrude a longitudinal [ahead, height] profile across a vehicle's width. */
  function body(profile, width, bevel = 0) {
    return new THREE.ExtrudeGeometry(
      new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y))),
      {
        depth: width - bevel * 2,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
      },
    )
      .rotateY(-Math.PI / 2)
      .translate(width / 2 - bevel, 0, 0);
  }

  /** Fit a rubber tyre, recessed wheel disc, silver spokes and centre cap. */
  function wheel({ mesh, rod }, x, z, r, side, hub = C.steel) {
    const y = r - 0.009;
    /** Align a wheel section across the axle. */
    const disk = (atX, radius, width, color) =>
      mesh(
        new THREE.CylinderGeometry(radius, radius, width, 24)
          .rotateZ(Math.PI / 2)
          .translate(atX, y, z),
        color,
      );
    disk(x, r, 0.207, C.rubber);
    disk(x + side * 0.105, r * 0.69, 0.012, hub);
    disk(x + side * 0.114, r * 0.54, 0.014, 0x56595a);
    const outside = x + side * 0.13;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      rod(
        [outside, y, z],
        [outside, y + r * 0.58 * Math.cos(a), z + r * 0.58 * Math.sin(a)],
        0.014,
        hub,
      );
    }
    disk(outside, r * 0.19, 0.032, hub);
  }

  /** Draw a line of hand-lettered or printed type. */
  function text(ctx, label, x, y, font, color, align = "center") {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(label, x, y);
  }

  /** Paint the side cabinet's cream-and-green coffee emblem and printed drinks list. */
  function sideMenu(ctx) {
    ctx.fillStyle = "#d9dcda";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "#828c88";
    ctx.strokeRect(3, 3, 250, 250);
    ctx.beginPath();
    ctx.moveTo(135, 4);
    ctx.lineTo(135, 252);
    ctx.stroke();
    ctx.fillStyle = "#eeede0";
    ctx.beginPath();
    ctx.arc(68, 110, 49, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#436447";
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.fillStyle = side < 0 ? "#41664a" : "#5a8a50";
      ctx.beginPath();
      ctx.ellipse(68 + side * 11, 100, 8, 19, side * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, "MOBILE", 68, 132, "bold 14px Georgia", "#304b3c");
    text(ctx, "LANDLORDS", 68, 145, "bold 10px Georgia", "#304b3c");
    text(ctx, "COFFEE BAR", 195, 51, "bold 14px sans-serif", "#324b3b");
    ["Espresso", "Flat white", "Cappuccino", "Hot chocolate", "Tea & cakes"].forEach((label, i) => {
      text(ctx, label, 148, 82 + i * 25, "12px sans-serif", "#394039", "left");
    });
  }

  /** The white van cab, sloped glazing, wheel arches and road fittings. */
  function buildCab(van) {
    const { box, mesh, rod } = van;
    const profile = [
      [0.68, 0.5],
      [1.58, 0.48],
      [1.67, 0.68],
      [1.86, 0.81],
      [2.13, 0.84],
      [2.38, 0.69],
      [2.45, 0.49],
      [2.72, 0.54],
      [2.77, 0.89],
      [2.64, 1.15],
      [2.31, 1.27],
      [1.64, 1.94],
      [1.29, 2.03],
      [0.69, 1.99],
    ];
    mesh(body(profile, 1.78, 0.035), C.white);
    const glass = [
      [0.84, 1.23],
      [2.17, 1.23],
      [1.57, 1.84],
      [1.3, 1.91],
      [0.84, 1.88],
    ];
    for (const side of [-1, 1]) {
      mesh(body(glass, 0.02).translate(side * 0.9, 0, 0), C.glass);
      box(0.025, 0.61, 0.067, side * 0.915, 1.53, 1.49, C.dark);
      box(0.035, 0.113, 1.21, side * 0.897, 0.81, 1.29, C.dark);
      box(0.037, 0.068, 0.122, side * 0.92, 1.14, 0.98, C.dark);
      rod([side * 0.87, 1.31, 2.02], [side * 1.05, 1.4, 2.02], 0.025, C.dark);
      box(0.13, 0.19, 0.12, side * 1.075, 1.445, 2.02, C.dark);
      box(0.4, 0.143, 0.079, side * 0.621, 1.011, 2.704, C.steel);
      box(0.095, 0.105, 0.084, side * 0.783, 1.023, 2.71, C.amber);
      wheel(van, side * 0.818, 2.022, 0.35, side);
    }
    const screen = new THREE.BoxGeometry(1.57, 0.83, 0.024)
      .rotateX(-0.786)
      .translate(0, 1.6, 1.995);
    mesh(screen, C.glass);
    rod([-0.69, 1.335, 2.273], [-0.13, 1.389, 2.22], 0.013, C.dark);
    rod([0.06, 1.335, 2.273], [0.6, 1.389, 2.22], 0.013, C.dark);
    box(1.74, 0.18, 0.13, 0, 0.6, 2.74, C.dark);
    box(0.76, 0.17, 0.061, 0, 0.995, 2.715, C.dark);
    for (const y of [0.95, 1.0, 1.05]) box(0.69, 0.012, 0.012, 0, y, 2.749, 0x5c5d5b);
    box(0.35, 0.087, 0.01, 0, 0.707, 2.809, C.white);
  }

  /** The tall aluminium box, left open at the rear rather than painted onto a solid face. */
  function buildBox(van) {
    const { box, mesh, rod, plate } = van;
    box(1.68, 0.2, 4.93, 0, 0.44, 0.12, C.dark);
    box(1.99, 0.12, 3.19, 0, 2.99, -0.865, C.silver);
    box(1.85, 2.39, 0.095, 0, 1.771, 0.678, C.silver);
    for (const side of [-1, 1]) {
      mesh(
        body(
          [
            [-2.47, 0.56],
            [-1.98, 0.56],
            [-1.92, 0.7],
            [-1.75, 0.81],
            [-1.53, 0.84],
            [-1.34, 0.74],
            [-1.23, 0.56],
            [0.71, 0.56],
            [0.71, 2.98],
            [-2.47, 2.98],
          ],
          0.085,
        ).translate(side * 0.95, 0, 0),
        C.silver,
      );
      box(0.034, 2.16, 0.38, side * 0.999, 1.76, -2.19, 0x3c3633);
      box(0.039, 0.09, 3.11, side * 1.001, 2.89, -0.85, 0x4c4039);
      box(0.042, 0.095, 3.17, side * 0.993, 2.984, -0.87, C.steel);
      box(0.093, 2.33, 0.075, side * 0.964, 1.756, -2.45, C.steel);
      box(0.039, 2.33, 0.075, side * 0.999, 1.756, 0.678, C.steel);
      box(0.09, 0.07, 1.73, side * 0.96, 0.595, -0.21, C.steel);
      box(0.046, 1.11, 1.65, side * 1.004, 2.172, -0.58, 0x777f7f);
      plate(1.58, 1.03, side * 1.03, 2.172, -0.58, (side * Math.PI) / 2, sideMenu);
      box(0.044, 0.64, 0.73, side * 1.002, 1.06, 0.012, 0x878e8c);
      box(0.047, 0.565, 0.65, side * 1.014, 1.06, 0.012, C.silver);
      box(0.042, 0.09, 0.05, side * 1.049, 1.24, -0.215, C.dark);
      wheel(van, side * 0.889, -1.61, 0.37, side);
    }
    box(1.83, 0.78, 0.09, 0, 0.969, -2.44, C.silver);
    box(1.99, 0.138, 0.19, 0, 0.544, -2.47, C.dark);
    box(1.97, 0.09, 0.105, 0, 2.919, -2.452, C.steel);
    box(1.62, 0.082, 0.012, 0, 2.85, -2.509, 0x423630);
    box(1.84, 0.125, 0.055, 0, 1.319, -2.511, C.white);
    plate(1.21, 0.103, 0, 1.32, -2.543, Math.PI, (ctx) => {
      ctx.fillStyle = "#eeeee6";
      ctx.fillRect(0, 0, 256, 256);
      text(ctx, "the mobile coffee bar", 128, 188, "bold 25px Georgia", "#35443d");
    });
    box(0.43, 0.092, 0.025, 0, 0.793, -2.502, 0xd2ae4d);
    for (const side of [-1, 1]) {
      box(0.156, 0.357, 0.039, side * 0.83, 0.844, -2.508, C.dark);
      box(0.112, 0.194, 0.046, side * 0.83, 0.826, -2.53, C.red);
      box(0.112, 0.082, 0.044, side * 0.83, 0.971, -2.529, C.amber);
      box(0.112, 0.036, 0.043, side * 0.83, 0.704, -2.529, 0xe4ded0);
      rod([side * 0.874, 2.39, -2.433], [side * 0.874, 2.65, -3.43], 0.018, C.dark);
    }
    mesh(
      new THREE.BoxGeometry(1.94, 0.057, 1.35).rotateX(-0.143).translate(0, 2.715, -3.115),
      C.silver,
    );
    for (const x of [-0.72, 0.72]) {
      rod([x, 2.78, -2.51], [x, 2.598, -3.747], 0.014, C.steel);
    }
    rod([-0.93, 2.62, -3.783], [0.93, 2.62, -3.783], 0.023, C.steel);
  }

  /** Fit a service counter, shelves, two-group machine, grinder and supplies inside the rear hatch. */
  function buildCounter({ box, drum, rod, mesh }) {
    box(1.84, 0.082, 0.92, 0, 1.367, -2.106, C.steel);
    box(1.85, 1.47, 0.08, 0, 2.12, -1.188, 0x493e35);
    box(1.69, 0.057, 0.36, 0, 2.254, -1.45, C.wood);
    box(1.33, 0.026, 0.037, 0, 2.793, -2.249, 0xffe5ba);
    box(1.06, 0.092, 0.45, -0.14, 1.459, -2.205, C.steel);
    box(1.05, 0.371, 0.285, -0.14, 1.679, -2.084, C.silver);
    box(1.1, 0.09, 0.419, -0.14, 1.878, -2.151, C.dark);
    box(1.1, 0.032, 0.433, -0.14, 1.937, -2.151, C.steel);
    for (const side of [-1, 1]) {
      const x = -0.14 + side * 0.49;
      box(0.075, 0.391, 0.389, x, 1.683, -2.162, C.steel);
      rod([x, 1.83, -2.38], [x + side * 0.052, 1.63, -2.45], 0.012, C.steel);
    }
    for (const x of [-0.38, 0.08]) {
      drum(0.063, 0.061, x, 1.796, -2.305, C.steel);
      rod([x, 1.793, -2.3], [x + 0.14, 1.766, -2.48], 0.023, C.dark);
      drum(0.021, 0.041, x, 1.745, -2.31, C.steel);
      for (let i = 0; i < 3; i++)
        box(0.024, 0.018, 0.008, x + (i - 1) * 0.039, 1.878, -2.365, C.steel);
    }
    for (let i = 0; i < 11; i++) box(0.91, 0.006, 0.009, -0.14, 1.508, -2.44 + i * 0.013, 0x555961);
    box(0.213, 0.273, 0.233, 0.585, 1.55, -2.094, C.dark);
    mesh(
      new THREE.CylinderGeometry(0.112, 0.068, 0.195, 16).translate(0.585, 1.78, -2.094),
      0x715a42,
    );
    drum(0.115, 0.029, 0.585, 1.889, -2.094, C.dark);
    for (let i = 0; i < 7; i++) {
      const x = -0.62 + i * 0.18;
      const y = 2.35 + (i % 3) * 0.036;
      drum(0.067, (y - 2.282) * 2, x, y, -1.489, i % 2 ? 0xc6ae83 : 0xe2d4b8);
      drum(0.07, 0.018, x, y * 2 - 2.28, -1.489, C.dark);
    }
    for (const x of [-0.5, -0.34, -0.18]) drum(0.047, 0.074, x, 1.991, -2.14, C.white);
  }

  /** Shape the curved horsebox roof and fit its panel work, tandem wheels and tow hitch. */
  function buildTrailer(trailer) {
    const { box, mesh, rod, drum } = trailer;
    const roof = [
      [-1.84, 1.68],
      [-1.83, 2.22],
      [-1.74, 2.53],
      [-1.57, 2.72],
      [-1.35, 2.8],
      [1.15, 2.8],
      [1.46, 2.73],
      [1.66, 2.55],
      [1.79, 2.26],
      [1.81, 1.68],
    ];
    mesh(body(roof, 1.86, 0.033), C.green);
    box(1.8, 1.15, 3.58, 0, 1.075, -0.025, C.wood);
    box(1.86, 0.14, 3.67, 0, 0.512, -0.025, C.cream);
    box(1.85, 1.16, 0.102, 0, 1.075, -1.795, C.green);
    box(1.82, 0.36, 0.075, 0, 1.538, 1.775, C.green);
    for (const side of [-1, 1]) {
      const x = side * 0.94;
      for (const y of [1.66, 1.75, 2.02]) box(0.032, 0.039, 3.64, x, y, -0.028, C.cream);
      for (const z of [-1.79, 1.75]) box(0.045, 1.65, 0.058, x, 1.4, z, C.cream);
      for (const z of [-0.62, 0.62]) box(0.026, 1.08, 0.032, x, 2.245, z, 0x63816a);
      for (const y of [0.76, 0.97, 1.18, 1.39])
        box(0.011, 0.012, 2.73, side * 0.904, y, 0.44, 0x574432);
      box(0.052, 1.08, 0.72, x, 1.083, -1.356, C.cream);
      box(0.044, 0.99, 0.634, side * 0.974, 1.083, -1.356, C.green);
      box(0.028, 0.038, 0.08, side * 1.001, 1.1, -1.099, C.steel);
      box(0.027, 0.118, 0.125, x, 2.31, -1.43, C.dark);
      box(0.28, 0.111, 1.63, side * 0.944, 0.692, 0.298, 0x483c33);
      for (const z of [-0.118, 0.719]) wheel(trailer, side * 0.964, z, 0.302, side, 0xaf9b6d);
      box(0.131, 0.122, 0.05, side * 0.796, 0.687, -1.86, C.red);
      rod([side * 0.68, 0.45, 1.69], [0, 0.383, 2.56], 0.043, C.dark);
      for (let i = 1; i < roof.length; i++) {
        const [z0, y0] = roof[i - 1];
        const [z1, y1] = roof[i];
        rod([side * 0.928, y0, z0], [side * 0.928, y1, z1], 0.021, C.cream);
      }
    }
    box(0.12, 0.092, 0.22, 0, 0.39, 2.57, C.steel);
    rod([0.09, 0.05, 2.28], [0.09, 0.52, 2.28], 0.026, C.steel);
    drum(0.102, 0.052, 0.09, 0.031, 2.28, C.dark);
  }

  /** Paint the freestanding slate with chalk lettering and a directional arrow. */
  function chalk(ctx) {
    ctx.fillStyle = "#252b2a";
    ctx.fillRect(0, 0, 256, 256);
    const random = seededRandom(2001);
    ctx.fillStyle = "#ffffff13";
    for (let i = 0; i < 480; i++)
      ctx.fillRect(random() * 256, random() * 256, 2 + random() * 11, 1);
    text(ctx, "Coffee Stop", 128, 50, "italic bold 34px Georgia", "#eedcc3");
    text(ctx, "HOT CHOCOLATE", 128, 86, "bold 21px sans-serif", "#b9cad5");
    text(ctx, "←  FRESH COFFEE", 128, 133, "bold 24px sans-serif", "#c7dbc5");
    text(ctx, "CAKES & COLD DRINKS", 128, 188, "bold 18px sans-serif", "#daaea9");
    text(ctx, "THE MOBILE LANDLORDS", 128, 229, "bold 13px sans-serif", "#e4ddca");
  }

  /** Make the leaning A-board, with its sign facing out to the towpath. */
  function buildSign({ box, rod, plate, mesh }) {
    for (const x of [-0.34, 0.34]) {
      rod([x, 0.005, -0.28], [x, 1.143, 0], 0.033, C.oak);
      rod([x, 0.005, 0.29], [x, 1.143, 0], 0.031, C.oak);
      rod([x, 0.35, -0.185], [x, 0.35, 0.186], 0.012, C.dark);
    }
    box(0.73, 0.068, 0.059, 0, 1.103, -0.022, C.oak);
    box(0.73, 0.067, 0.054, 0, 0.235, -0.219, C.oak);
    mesh(
      new THREE.BoxGeometry(0.655, 0.85, 0.032).rotateX(0.234).translate(0, 0.666, -0.12),
      C.dark,
    );
    plate(0.629, 0.824, 0, 0.67, -0.14, Math.PI, chalk, -0.234);
  }

  /** Hang alternating triangular fabric pennants from a sagging line by the hatch. */
  function buildBunting({ mesh, rod }) {
    const from = [-1.8, 1.55, 3.63];
    const [x, z, angle] = VAN;
    const to = [
      x + 0.93 * Math.cos(angle) - 3.783 * Math.sin(angle),
      2.62,
      z - 0.93 * Math.sin(angle) - 3.783 * Math.cos(angle),
    ];
    rod([from[0], 0, from[2]], from, 0.036, C.wood);
    const finish = [0xb03e36, 0xf0e4cf, 0x74927a].map(
      (color) =>
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.93,
          side: THREE.DoubleSide,
        }),
    );
    /** Sample the free-hanging cord, with bunting spread to the side towards the van. */
    const along = (t) => [
      util.lerp(from[0], to[0], t),
      util.lerp(from[1], to[1], t) - 0.46 * t * (1 - t),
      util.lerp(from[2], to[2], t),
    ];
    for (let i = 0; i < 8; i++) rod(along(i / 8), along((i + 1) / 8), 0.007, C.wood);
    for (let i = 0; i < 6; i++) {
      const a = along((i + 0.3) / 6.3),
        b = along((i + 0.94) / 6.3);
      const corner = [(a[0] + b[0]) / 2 + 0.045, (a[1] + b[1]) / 2 - 0.208, (a[2] + b[2]) / 2];
      const flag = new THREE.BufferGeometry();
      flag.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...corner], 3));
      flag.computeVertexNormals();
      mesh(flag, finish[i % finish.length]);
    }
  }

  /** Put a lightweight café table, paper cups and two folding chairs on the gravel. */
  function buildTable({ box, rod, drum }, cloth = false) {
    box(1.14, 0.058, 0.71, 0, 0.744, 0, cloth ? 0xb5ac90 : 0x909d87);
    for (const side of [-1, 1]) {
      if (cloth) box(1.13, 0.24, 0.018, 0, 0.649, side * 0.35, 0xb5ac90);
      for (const x of [-0.43, 0.43])
        rod([x * 1.16, 0.02, side * 0.311], [x, 0.72, side * 0.267], 0.022, C.steel);
      const x = side * 0.87,
        z = side * 0.14;
      box(0.34, 0.036, 0.36, x, 0.443, z, 0x9ca6a0);
      for (const ahead of [-0.14, 0.14]) {
        rod(
          [x + side * 0.188, 0.015, z + ahead],
          [x - side * 0.13, 0.46, z + ahead],
          0.016,
          C.steel,
        );
        rod(
          [x - side * 0.183, 0.015, z + ahead],
          [x + side * 0.195, 0.82, z + ahead],
          0.017,
          C.steel,
        );
      }
      box(0.034, 0.14, 0.341, x + side * 0.18, 0.743, z, 0xa7afad);
      drum(0.043, 0.091, side * 0.26, 0.816, z, 0xe2d7bd);
      drum(0.049, 0.014, side * 0.26, 0.867, z, C.dark);
    }
  }

  /** Pose customers and a barista, then bake the rig for the static scenery batch. */
  function buildPeople(parent, van) {
    const rig = figures.createRig();
    const people = [
      {
        at: [0.67, 0.45, -1.67],
        turn: Math.PI - 0.42,
        barista: true,
        look: { top: 0x8b9992, bottoms: 0x373f3f, hair: 0x322722, skin: 0x9f6a49 },
      },
      {
        at: [-3.45, 0, 1.91],
        turn: 0.54,
        look: { top: 0x3d535b, bottoms: 0x353944, hair: 0x998677 },
      },
      {
        at: [-7.19, 0, 3.36],
        turn: -1.35,
        look: { top: 0x965542, bottoms: 0x4e4c45, hair: 0x4e392f, hasPonytail: true },
      },
    ].map(({ at: xyz, turn, barista, look }) => {
      const base = new THREE.Matrix4().makeRotationY(turn).setPosition(...xyz);
      if (barista) base.premultiply(van.matrix);
      return {
        ...figures.addFigure(rig, { base, look: { ...look, hasOpenHands: true } }),
        barista,
      };
    });
    const skinned = rig.finish(20);
    for (const { pose, solve, barista } of people) {
      pose.hips.set(0.018, 0.924, 0);
      pose.turn = -0.14;
      pose.feet.forEach((foot, i) => {
        const side = i ? -1 : 1;
        foot.ankle.set(side * 0.109, figures.BODY.ankle, side * 0.055);
        foot.knee.set(side * 0.18, 0.1, 1);
      });
      pose.hands.forEach((hand, i) => {
        const side = i ? -1 : 1;
        hand.grip.set(side * 0.24, barista ? 1.0 : 0.82, barista ? 0.34 : 0.08);
        hand.elbow.set(side * 0.58, -0.15, -0.6);
        figures.hangHand(hand, i);
      });
      solve();
    }
    const {
      geometry,
      skeleton: { boneMatrices },
    } = skinned;
    const bones = Array.from({ length: boneMatrices.length / 16 }, (_, i) =>
      new THREE.Matrix4().fromArray(boneMatrices, i * 16),
    );
    const { position, normal, skinIndex, skinWeight } = geometry.attributes;
    const [p, n, vertex, tangent] = Array.from({ length: 4 }, () => new THREE.Vector3());
    const indices = new THREE.Vector4(),
      weights = new THREE.Vector4();
    for (let i = 0; i < position.count; i++) {
      indices.fromBufferAttribute(skinIndex, i);
      weights.fromBufferAttribute(skinWeight, i);
      p.set(0, 0, 0);
      n.set(0, 0, 0);
      for (let j = 0; j < 4; j++) {
        const weight = weights.getComponent(j),
          bone = bones[indices.getComponent(j)];
        if (weight === 0) continue;
        p.addScaledVector(vertex.fromBufferAttribute(position, i).applyMatrix4(bone), weight);
        n.addScaledVector(tangent.fromBufferAttribute(normal, i).transformDirection(bone), weight);
      }
      n.normalize();
      position.setXYZ(i, p.x, p.y, p.z);
      normal.setXYZ(i, n.x, n.y, n.z);
    }
    geometry.deleteAttribute("skinIndex");
    geometry.deleteAttribute("skinWeight");
    geometry.boundingSphere = null;
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }

  /** Scatter a few embedded stones and patches of leaf litter on the painted gravel apron. */
  function buildGravel({ mesh }) {
    const random = seededRandom(84731);
    for (let i = 0; i < 110; i++) {
      const x = -1.23 - random() * 9.8,
        z = 1.28 + random() * 8.03;
      if (!util.pointInPolygon(...at(x, z), apron)) continue;
      const r = 0.012 + random() * 0.044;
      const grain = new THREE.DodecahedronGeometry(r, 0)
        .scale(1.62, 0.25, 0.61)
        .rotateY(random() * Math.PI)
        .translate(x, 0.002, z);
      mesh(grain, [0x72685a, 0x928473, 0x514a41, 0x8a6d51][i % 4], false);
    }
  }

  /**
   * Populate the mapped coffee stop with static vehicle, furniture and people meshes.
   * @returns {THREE.Group} Stop at the woodland junction, standing on the Petersham ground plane.
   */
  function buildLandmark() {
    const make = workshop();
    const site = make("mobile-landlords-coffee-stop");
    site.group.position.set(JUNCTION[0], ground, JUNCTION[1]);
    site.group.rotation.y = ANGLE;
    const van = make("silver-coffee-van", ...VAN);
    const trailer = make("green-horsebox", ...TRAILER);
    const sign = make("coffee-chalkboard", -4.82, 1.91, 0.17);
    const tables = [make("cafe-table", -8.01, 5.75, 0.3), make("cafe-table", -9.28, 3.33, -0.19)];
    buildCab(van);
    buildBox(van);
    buildCounter(van);
    buildTrailer(trailer);
    buildSign(sign);
    buildBunting(site);
    buildGravel(site);
    tables.forEach((table, i) => buildTable(table, i === 1));
    site.group.add(van.group, trailer.group, sign.group, ...tables.map(({ group }) => group));
    van.group.updateMatrix();
    buildPeople(site.group, van.group);
    return site.group;
  }

  /**
   * Reinstate the woodland edge above and behind the cleared footprint, leaving the spur and towpath open.
   * @returns {object[]} Planting descriptions in world coordinates.
   */
  function listPlants() {
    return [
      ["oak", -10.65, 8.46, 13.3, 10.6],
      ["ash", -6.39, 11.47, 14.2, 10.1],
      ["oak", -3.08, 10.32, 11.7, 9.3],
      ["ash", 2.57, 5.98, 13.05, 9.5],
      ["shrub", -10.97, 6.96, 1.36, 2.32],
      ["shrub", -9.67, 8.35, 1.46, 2.93],
      ["shrub", -7.37, 9.66, 1.32, 2.3],
      ["shrub", -4.8, 9.68, 1.62, 2.5],
      ["shrub", -3.14, 9.55, 1.12, 1.65],
      ["shrub", 1.92, 4.61, 0.89, 1.54],
    ].map(([species, x, z, h, b]) => eelPieGreenery.grow([species, ...at(x, z), h, b]));
  }

  return { apron, buildLandmark, listPlants };
})();
