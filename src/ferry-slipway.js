/* The public slipway at the end of Ferry Road, and the low scrubby foreshore it crosses beside the footbridge. */
WeirPool.createFerrySlipway = () => {
  const { world, util } = WeirPool;
  const { LEVELS, FERRY_SLIP, ferryForeshore, ferrySlipPosition, ferryForeshoreHeight } = world;
  const {
    mergeParts,
    boxAt,
    rodBetween,
    canvasTexture,
    seededRandom,
    lerp,
    clamp,
    toPoints,
    pointInPolygon,
    closestOnPolyline,
    walkPolyline,
  } = util;

  const COLORS = {
    kerb: 0x6f6a5a,
    weed: 0x4a4b34,
    timber: 0x3d3a35,
    decking: 0x8b8271,
    table: 0xa98a60,
    rail: 0x1f4b9b,
    board: 0x3d6f8f,
    coping: 0xa59c8b,
    white: 0xdfe2dd,
  };
  const AREA = { minX: -190, minZ: -8, width: 66, depth: 46 };
  const CELL = 0.5;
  /** How far the surface runs on beneath the level ground and past the kerb. */
  const OVERLAP = 1;
  const FOOTPATH_WIDTH = 1.7;
  /** Metres down the slip at which the sound concrete is cut off, then the broken strip below it. */
  const SLAB_END = 11;
  const BROKEN_END = 13;

  const random = seededRandom(83);
  const group = new THREE.Group();
  const boundary = [...ferryForeshore, ferryForeshore[0]];
  const slipLine = FERRY_SLIP.centre.map(([x, z]) => [x, z]);
  const footpaths = MAP_DATA.paths
    .filter(({ road }) => !road)
    .map(({ points }) => toPoints(points))
    .filter((path) => path.some(([x, z]) => closestOnPolyline(x, z, boundary).distance < 3));
  const pubLawn = [
    [-166, 27.5],
    [-158, 23.5],
    [-146, 22.5],
    [-140, 25],
    [-133, 27],
    [-133, 32],
    [-150, 32],
    [-158, 30],
  ];
  const PICNIC_TABLES = [
    [-157.6, 26.6, 0.4],
    [-147.6, 28.6, -0.5],
  ];

  /** Add one mesh that casts and receives shadows. */
  function addMesh(name, geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `ferry-slipway-${name}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }

  /** Paint the foreshore from above: rough grass, mud by the kerb, the road's end, footpaths and the worn slip. */
  function createSurfaceTexture() {
    const scale = 15;
    return canvasTexture(AREA.width * scale, AREA.depth * scale, (context, w, h) => {
      context.setTransform(scale, 0, 0, scale, -AREA.minX * scale, -AREA.minZ * scale);
      context.lineCap = context.lineJoin = "round";
      const trace = (points) => {
        context.beginPath();
        for (const [x, z] of points) context.lineTo(x, z);
      };
      const stroke = (points, color, metres) => {
        context.strokeStyle = color;
        context.lineWidth = metres;
        trace(points);
        context.stroke();
      };
      const speckle = (count, colors, size, place) => {
        for (let i = 0; i < count; i++) {
          const [x, z] = place();
          context.fillStyle = colors[i % colors.length];
          context.beginPath();
          context.ellipse(
            x,
            z,
            size * (0.4 + random()),
            size * (0.3 + random() * 0.6),
            random() * 3,
            0,
            7,
          );
          context.fill();
        }
      };
      const anywhere = () => [AREA.minX + random() * AREA.width, AREA.minZ + random() * AREA.depth];
      context.fillStyle = "#5c6b39";
      context.fillRect(AREA.minX, AREA.minZ, AREA.width, AREA.depth);
      context.globalAlpha = 0.3;
      speckle(900, ["#73803f", "#4a582d", "#7d7a4c", "#66793b"], 0.8, anywhere);
      context.globalAlpha = 1;
      context.fillStyle = "#6d8442";
      context.filter = `blur(${scale * 0.6}px)`;
      trace(pubLawn);
      context.fill();
      stroke(FERRY_SLIP.shore, "#62583f", 2.2);
      stroke(
        FERRY_SLIP.inland.map(([x, z]) => [x, z]),
        "#6d8442",
        1.6,
      );
      context.filter = "none";
      for (const path of footpaths) {
        stroke(path, "#8f8567", FOOTPATH_WIDTH + 0.5);
        stroke(path, "#aa9d80", FOOTPATH_WIDTH);
      }
      const roads = MAP_DATA.paths.filter(({ road }) => road).map(({ points }) => toPoints(points));
      for (const road of roads)
        if (
          road.some(([x, z]) => Math.hypot(x + 175.6, z - 27.5) < 1) &&
          !road.some(([x]) => x > -160)
        )
          stroke(road, "#74736f", 5.5);
      stroke([[-175.6, 27.5], slipLine[0]], "#74736f", 5);
      paintSlip(context, speckle);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalAlpha = 0.06;
      for (let i = 0; i < 3500; i++) {
        context.fillStyle = i % 2 ? "#000" : "#fff";
        context.fillRect(random() * w, random() * h, 3, 3);
      }
      context.globalAlpha = 1;
    });
  }

  /** Find the point on the slip's centre line at a distance down it, with the unit direction downhill. */
  function slipPoint(along) {
    let travelled = 0;
    for (let i = 1; i < slipLine.length; i++) {
      const [[ax, az], [bx, bz]] = [slipLine[i - 1], slipLine[i]];
      const run = Math.hypot(bx - ax, bz - az);
      if (along <= travelled + run || i === slipLine.length - 1) {
        const t = (along - travelled) / run;
        return {
          x: lerp(ax, bx, t),
          z: lerp(az, bz, t),
          dirX: (bx - ax) / run,
          dirZ: (bz - az) / run,
        };
      }
      travelled += run;
    }
    return null;
  }

  /** Convert metres down the slip and a share of its half width into a map position; positive is the bridge side. */
  function acrossSlip(along, share) {
    const { x, z, dirX, dirZ } = slipPoint(along);
    const reach = share * ferrySlipPosition(x, z).halfWidth;
    return [x - dirZ * reach, z + dirX * reach];
  }

  /** Paint the slip: a pale slab with a square-cut end, broken concrete, brown gravel with a stony edge, then wet mud. */
  function paintSlip(context, speckle) {
    const { length } = ferrySlipPosition(...slipLine[0]);
    const fillBetween = (from, to, left, right, color) => {
      const stops = Array.from({ length: 13 }, (_, i) => lerp(from, to, i / 12));
      context.fillStyle = color;
      context.beginPath();
      for (const along of stops) context.lineTo(...acrossSlip(along, left));
      for (const along of stops.reverse()) context.lineTo(...acrossSlip(along, right));
      context.fill();
    };
    const within =
      (from, to, left = -1, right = 1) =>
      () =>
        acrossSlip(lerp(from, to, random()), lerp(left, right, random()));
    fillBetween(BROKEN_END - 1, length, -1.05, 1.05, "#998a70");
    speckle(900, ["#a89a80", "#857559", "#b0a48b", "#8d7d62"], 0.12, within(BROKEN_END, 21));
    for (let step = 0; step < 12; step++)
      fillBetween(17 + step * 0.35, length, -1.1, 1.1, "rgba(120,117,108,0.2)");
    fillBetween(BROKEN_END - 0.4, 21, 0.72, 1.12, "#a39a86");
    speckle(
      260,
      ["#bdb5a2", "#857b67", "#cbc4b2", "#746b57"],
      0.16,
      within(BROKEN_END - 0.4, 21.5, 0.7, 1.15),
    );
    speckle(110, ["#b1a792", "#8a8069"], 0.17, within(BROKEN_END, 18, -1.12, -0.9));
    fillBetween(SLAB_END - 0.1, BROKEN_END, -1, 1, "#a89f8c");
    speckle(120, ["#c3bba9", "#8b806b", "#6f6450"], 0.2, within(SLAB_END + 0.1, BROKEN_END + 0.3));
    fillBetween(-0.2, SLAB_END, -1.02, 1.02, "#bdb4a1");
    context.globalAlpha = 0.25;
    speckle(200, ["#d3cbb9", "#a2977f"], 0.4, within(0, SLAB_END, -0.9, 0.9));
    context.globalAlpha = 1;
    fillBetween(2, 8.6, 0.05, 0.5, "#cfc8b8");
    for (const [from, to] of [
      [8.6, 8.66],
      [4.2, 4.26],
      [SLAB_END, SLAB_END + 0.14],
    ])
      fillBetween(from, to, -1, 1, "#6f6655");
    fillBetween(0, SLAB_END, 0.49, 0.51, "#8f8674");
  }

  /** Mesh the foreshore as one unbroken height field that passes beneath the kerb, walls and level ground around it. */
  function addSurface() {
    const [columns, rows] = [AREA.width / CELL, AREA.depth / CELL];
    const nodes = Array.from({ length: (rows + 1) * (columns + 1) }, (_, i) => [
      AREA.minX + (i % (columns + 1)) * CELL,
      AREA.minZ + Math.floor(i / (columns + 1)) * CELL,
    ]);
    const isWanted = nodes.map(([x, z]) => {
      const slip = ferrySlipPosition(x, z);
      return (
        pointInPolygon(x, z, ferryForeshore) ||
        closestOnPolyline(x, z, boundary).distance < OVERLAP ||
        slip.distance < slip.halfWidth + OVERLAP
      );
    });
    const [positions, uvs, indices, places] = [[], [], [], new Map()];
    const place = (i) => {
      if (!places.has(i)) {
        const [x, z] = nodes[i];
        places.set(i, places.size);
        positions.push(x, ferryForeshoreHeight(x, z), z);
        uvs.push((x - AREA.minX) / AREA.width, 1 - (z - AREA.minZ) / AREA.depth);
      }
      return places.get(i);
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const a = r * (columns + 1) + c;
        const corners = [a, a + 1, a + columns + 1, a + columns + 2];
        if (!corners.some((i) => isWanted[i])) continue;
        const [nw, ne, sw, se] = corners.map(place);
        indices.push(nw, sw, ne, ne, sw, se);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    addMesh(
      "surface",
      geometry,
      new THREE.MeshStandardMaterial({
        map: createSurfaceTexture(),
        roughness: 1,
        envMapIntensity: 0.4,
      }),
    );
  }

  /** Lay the low kerb along the water, leaving the slip's mouth open. */
  function addKerb(parts) {
    const { shore, kerbHeight } = FERRY_SLIP;
    const spacing = 1.2;
    for (const { x, z, angle } of shore
      .slice(1)
      .flatMap((end, i) => walkPolyline([shore[i], end], spacing, spacing / 2))) {
      const slip = ferrySlipPosition(x, z);
      if (slip.distance < slip.halfWidth + 0.5) continue;
      const top = kerbHeight + 0.04 + random() * 0.08;
      parts.push({
        geometry: boxAt(0.5, top - 0.3, spacing + 0.02, x, (top + 0.3) / 2, z, angle),
        color: new THREE.Color(COLORS.kerb).multiplyScalar(0.85 + random() * 0.25),
      });
      parts.push({
        geometry: boxAt(0.54, 1.6, spacing + 0.1, x, -0.48, z, angle),
        color: COLORS.weed,
      });
    }
    for (const [x, z] of shore.slice(1, -1)) {
      const slip = ferrySlipPosition(x, z);
      if (slip.distance > slip.halfWidth + 0.5)
        parts.push({
          geometry: new THREE.CylinderGeometry(0.33, 0.33, 2, 10).translate(
            x,
            kerbHeight - 0.84,
            z,
          ),
          color: COLORS.kerb,
        });
    }
  }

  /** Stand thin dark piles in the water either side of the slip's foot, and one by the tower. */
  function addPiles(parts) {
    for (const [x, z, top] of [
      [-150.9, 7, 2.9],
      [-158.6, 3.8, 2.6],
      [-146.7, 8.9, 2.2],
    ]) {
      parts.push({
        geometry: new THREE.CylinderGeometry(0.13, 0.15, top + 1.6, 7).translate(
          x,
          (top - 1.6) / 2,
          z,
        ),
        color: COLORS.timber,
      });
    }
  }

  /** Turn the blue railing across the head of the slip from the foot of the bridge's ramp. */
  function addSlipHeadRail(parts) {
    const ends = [1.2, -1.05]
      .map((share) => acrossSlip(-0.4, share))
      .map(([x, z]) => [x, ferryForeshoreHeight(x, z), z]);
    for (const [x, y, z] of ends)
      parts.push({ geometry: boxAt(0.14, 1.5, 0.14, x, y + 0.55, z), color: COLORS.rail });
    for (const rise of [0.55, 1.1])
      parts.push({
        geometry: rodBetween(...ends.map(([x, y, z]) => [x, y + rise, z]), 0.045, 5),
        color: COLORS.rail,
      });
  }

  /** Put up the blue noticeboard on two posts, facing the river upstream of the tower. */
  function addNoticeboard(parts) {
    const [x, z, angle] = [-148, 19.4, 2.5];
    const y = ferryForeshoreHeight(x, z);
    parts.push({ geometry: boxAt(2.3, 0.85, 0.08, x, y + 1.75, z, angle), color: COLORS.board });
    for (const side of [-0.85, 0.85])
      parts.push({
        geometry: boxAt(
          0.12,
          2.3,
          0.12,
          x + Math.cos(angle) * side,
          y + 0.95,
          z - Math.sin(angle) * side,
          angle,
        ),
        color: COLORS.timber,
      });
  }

  /** Set a picnic table on the pub's grass. */
  function addPicnicTable(parts, x, z, angle) {
    const y = ferryForeshoreHeight(x, z);
    const box = (width, height, depth, along, rise, out) => {
      parts.push({
        geometry: boxAt(width, height, depth, along, rise, out).rotateY(angle).translate(x, y, z),
        color: COLORS.table,
      });
    };
    box(1.9, 0.06, 0.75, 0, 0.74, 0);
    for (const side of [-0.72, 0.72]) box(1.9, 0.05, 0.27, 0, 0.45, side);
    for (const end of [-0.7, 0.7]) {
      box(0.08, 0.08, 1.6, end, 0.38, 0);
      for (const lean of [-0.3, 0.3]) box(0.08, 0.95, 0.09, end, 0.3, lean);
    }
  }

  /** Hang the white-railed gangway from its timber landing over the kerb and down to the pontoon. */
  function addGangway(parts) {
    const { x, z } = FERRY_SLIP.gangwayLanding;
    const angle = Math.atan2(-0.531, 0.847);
    parts.push({
      geometry: boxAt(1.9, 0.12, 2.2, x, LEVELS.ground - 0.02, z, angle),
      color: COLORS.decking,
    });
    for (const [across, along] of [
      [-0.8, -0.9],
      [0.8, -0.9],
    ]) {
      const [px, pz] = [
        x + Math.cos(angle) * across + Math.sin(angle) * along,
        z - Math.sin(angle) * across + Math.cos(angle) * along,
      ];
      parts.push({
        geometry: boxAt(0.16, 1.4, 0.16, px, LEVELS.ground - 0.75, pz, angle),
        color: COLORS.timber,
      });
    }
    const [top, foot] = [
      [-142.7, LEVELS.ground + 0.08, 23],
      [-139, 0.72, 17.1],
    ];
    const beside = ([px, y, pz], across, rise) => [
      px + Math.cos(angle) * across,
      y + rise,
      pz - Math.sin(angle) * across,
    ];
    for (const across of [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5])
      parts.push({
        geometry: rodBetween(beside(top, across, -0.08), beside(foot, across, -0.08), 0.13, 4),
        color: COLORS.decking,
      });
    const bays = 6;
    for (const side of [-0.66, 0.66]) {
      const railPoint = (bay, rise) =>
        beside(
          top.map((value, axis) => lerp(value, foot[axis], bay / bays)),
          side,
          rise,
        );
      for (const [rise, radius] of [
        [0, 0.07],
        [0.55, 0.025],
        [1.08, 0.045],
      ])
        parts.push({
          geometry: rodBetween(railPoint(0, rise), railPoint(bays, rise), radius, 5),
          color: COLORS.white,
        });
      for (let bay = 0; bay <= bays; bay++)
        parts.push({
          geometry: rodBetween(railPoint(bay, 0), railPoint(bay, 1.08), 0.035, 4),
          color: COLORS.white,
        });
    }
  }

  /** Build the low brick walls that hold back the higher ground inland, wherever the slope stops short of it. */
  function addRetainingWalls(parts) {
    const { inland } = FERRY_SLIP;
    const walls = [];
    const isLow = ([, , height]) => height < LEVELS.ground - 0.05;
    const TILE = 1.8;
    inland.slice(1).forEach((end, i) => {
      const start = inland[i];
      if (!isLow(start) && !isLow(end)) return;
      const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
      const [x, z, angle] = [
        (start[0] + end[0]) / 2,
        (start[1] + end[1]) / 2,
        Math.atan2(end[0] - start[0], end[1] - start[1]),
      ];
      const height = 3.8;
      const geometry = new THREE.BoxGeometry(0.36, height, length);
      const { uv } = geometry.attributes;
      for (let k = 0; k < uv.count; k++)
        uv.setXY(k, (uv.getX(k) * length) / TILE, (uv.getY(k) * height) / TILE);
      walls.push({ geometry: geometry.rotateY(angle).translate(x, LEVELS.ground - height / 2, z) });
      parts.push({
        geometry: boxAt(0.46, 0.14, length + 0.3, x, LEVELS.ground + 0.05, z, angle),
        color: COLORS.coping,
      });
    });
    const brick = canvasTexture(
      256,
      256,
      (context) => {
        context.fillStyle = "#8d8678";
        context.fillRect(0, 0, 256, 256);
        for (let row = 0; row < 24; row++) {
          for (let column = 0; column < 9; column++) {
            const shade = 0.75 + random() * 0.35;
            context.fillStyle = `rgb(${128 * shade},${106 * shade},${88 * shade})`;
            context.fillRect(column * 32 - (row % 2) * 16 + 1, row * 10.667 + 1, 30, 8.8);
          }
        }
      },
      { repeat: true },
    );
    addMesh(
      "walls",
      mergeParts(walls),
      new THREE.MeshStandardMaterial({
        map: brick,
        roughness: 0.95,
        envMapIntensity: 0.5,
        ...WeirPool.surfaceEffects.settingsFor("paleJointedBrick"),
      }),
    );
  }

  /** Paint two foliage tiles side by side: a leafy bramble spray, and long grass blades. */
  function createScrubTexture() {
    const tile = 256;
    return canvasTexture(tile * 2, tile, (context) => {
      for (let i = 0; i < 420; i++) {
        const angle = random() * 6.28;
        const radius = Math.pow(random(), 0.6) * tile * (0.36 + 0.07 * Math.sin(angle * 5));
        const shade = 0.6 + random() * 0.45;
        context.fillStyle = `rgb(${230 * shade},${238 * shade},${205 * shade})`;
        context.beginPath();
        context.ellipse(
          tile / 2 + Math.cos(angle) * radius,
          tile / 2 + Math.sin(angle) * radius,
          5 + random() * 7,
          3 + random() * 3,
          random() * 6,
          0,
          7,
        );
        context.fill();
      }
      for (let i = 0; i < 70; i++) {
        const [x, height, shade] = [
          tile * (1.15 + random() * 0.7),
          tile * (0.4 + random() * 0.55),
          0.6 + random() * 0.45,
        ];
        context.strokeStyle = `rgb(${240 * shade},${238 * shade},${195 * shade})`;
        context.lineWidth = 3 + random() * 3;
        context.beginPath();
        context.moveTo(x, tile);
        context.quadraticCurveTo(
          x,
          tile - height * 0.6,
          clamp(x + (random() - 0.5) * 90, tile + 6, tile * 2 - 6),
          tile - height,
        );
        context.stroke();
      }
    });
  }

  /** Build a plant one unit across from crossed cards that sample one tile of the scrub texture. */
  function plantGeometry(tile, tilts) {
    const cards = tilts.map((tilt, i) => {
      const geometry = new THREE.PlaneGeometry(1.2, 1);
      const { uv } = geometry.attributes;
      for (let k = 0; k < 4; k++) uv.setX(k, (tile + 0.01 + uv.getX(k) * 0.98) / 2);
      geometry
        .translate(0, 0.42, 0)
        .rotateX(tilt)
        .rotateY((i / tilts.length) * Math.PI * (tile ? 1 : 2));
      for (let k = 0; k < 4; k++)
        geometry.attributes.normal.setXYZ(
          k,
          geometry.attributes.position.getX(k) * 0.6,
          1,
          geometry.attributes.position.getZ(k) * 0.6,
        );
      return { geometry };
    });
    const merged = mergeParts(cards);
    merged.deleteAttribute("color");
    return merged;
  }

  /** The Anglers' boards, noses uphill and tails hanging over the kerb beside the gangway. */
  const boards = [
    {
      x: -144.95,
      z: 19.63,
      yaw: -0.53,
      pitch: 0.41,
      board: 0x2860aa,
      pad: 0x203e72,
      stripe: 0xff912c,
    },
    {
      x: -143.77,
      z: 20.03,
      yaw: -0.34,
      pitch: 0.59,
      board: 0xf4f2ed,
      pad: 0x409cd5,
      stripe: 0xe44531,
    },
  ];

  /** Lay the inflatables across the camber of the bank, with contrasting tail stripes and grab handles. */
  function addBoards(parts) {
    for (const { x, z, yaw, pitch, board, pad, stripe } of boards) {
      const placement = new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(-pitch, yaw, 0.21, "YXZ"))
        .setPosition(x, ferryForeshoreHeight(x, z) + 0.065, z);
      const pieces = WeirPool.paddleboard.parts({ board, pad, rail: 0xf5f3ec });
      for (const tail of [-0.91, -0.81, -0.71])
        pieces.push({ geometry: boxAt(0.56, 0.004, 0.046, 0, 0.096, tail), color: stripe });
      pieces.push({ geometry: boxAt(0.04, 0.026, 0.19, 0, 0.106, 0), color: 0x24272b });
      for (const { geometry, color } of pieces)
        parts.push({ geometry: geometry.applyMatrix4(placement), color });
    }
  }

  /** Tell whether scrub may grow at a place, given its radius: off the slip, paths, lawn and built things. */
  function isScrubby(x, z, radius) {
    const slip = ferrySlipPosition(x, z);
    return (
      pointInPolygon(x, z, ferryForeshore) &&
      closestOnPolyline(x, z, boundary).distance > radius * 0.55 &&
      slip.distance > slip.halfWidth + 0.35 + radius * 0.6 &&
      footpaths.every(
        (path) => closestOnPolyline(x, z, path).distance > FOOTPATH_WIDTH / 2 + radius * 0.7,
      ) &&
      !pointInPolygon(x, z, pubLawn) &&
      closestOnPolyline(x, z, [[-200.6, 38.8], [-175.6, 27.5], slipLine[0]]).distance >
        3 + radius &&
      Math.hypot(x - FERRY_SLIP.bridgeFoot[0], z - FERRY_SLIP.bridgeFoot[1]) > 3 &&
      closestOnPolyline(x, z, [
        [-142.8, 23.2],
        [-138.9, 17],
      ]).distance >
        1.1 + radius * 0.5
    );
  }

  /** Cover both sides of the slip in rough scrub and long grass, with a hedge below the car park wall. */
  function addScrub() {
    const plants = { bramble: [], grass: [] };
    for (let x = AREA.minX; x < AREA.minX + AREA.width; x += 0.85) {
      for (let z = AREA.minZ; z < AREA.minZ + AREA.depth; z += 0.85) {
        const [px, pz] = [x + random() * 0.8, z + random() * 0.8];
        const thicket =
          Math.sin(px * 0.45 + 1) * Math.cos(pz * 0.5) + Math.sin(px * 0.9 - pz * 0.7) * 0.5;
        const isGrass = random() < 0.62 - 0.45 * thicket;
        const size = isGrass ? 0.45 + random() * 0.65 : 0.7 + random() * (0.6 + 0.4 * thicket);
        if (thicket < -0.45 && random() < 0.55) continue;
        if (!isScrubby(px, pz, size / 2)) continue;
        const shade = random();
        const underBoard = boards.some(({ x, z, yaw }) => {
          const dx = px - x,
            dz = pz - z;
          return (
            Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < 0.4 + size * 0.45 &&
            Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < 1.55 + size * 0.45
          );
        });
        if (!underBoard) plants[isGrass ? "grass" : "bramble"].push({ x: px, z: pz, size, shade });
      }
    }
    for (const { x, z } of walkPolyline(
      [
        [-181.2, 14.4],
        [-174.6, 19.7],
      ],
      0.6,
    )) {
      for (let layer = 0; layer < 2; layer++)
        plants.bramble.push({
          x: x + random() * 0.6,
          z: z - 0.1 - random() * 0.5,
          size: 1.35 + random() * 0.35,
          shade: random() * 0.4,
        });
    }
    const material = new THREE.MeshStandardMaterial({
      map: createScrubTexture(),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.95,
      envMapIntensity: 0.6,
    });
    material.onBeforeCompile = (shader) => {
      const bothSidesLit = THREE.ShaderChunk.normal_fragment_begin.replace(
        "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;",
        "float faceDirection = 1.0;",
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        bothSidesLit,
      );
    };
    const models = {
      bramble: plantGeometry(0, [-0.75, -0.55, -0.8, -0.6, -0.7]),
      grass: plantGeometry(1, [0, 0, 0]),
    };
    const color = new THREE.Color();
    for (const [name, members] of Object.entries(plants)) {
      const mesh = new THREE.InstancedMesh(models[name], material, members.length);
      members.forEach(({ x, z, size, shade }, i) => {
        const matrix = new THREE.Matrix4()
          .makeRotationY(random() * 6.28)
          .scale(new THREE.Vector3(size, size * 0.85, size))
          .setPosition(x, ferryForeshoreHeight(x, z) - 0.05, z);
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(
          i,
          name === "grass"
            ? color.setHSL(lerp(0.15, 0.25, shade), 0.38, lerp(0.42, 0.3, shade))
            : color.setHSL(lerp(0.27, 0.19, shade), 0.36, 0.22 + random() * 0.12),
        );
      });
      mesh.name = `ferry-slipway-${name}`;
      mesh.castShadow = name === "bramble";
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  const solids = [];
  addSurface();
  addKerb(solids);
  addPiles(solids);
  addSlipHeadRail(solids);
  addNoticeboard(solids);
  addGangway(solids);
  addBoards(solids);
  for (const table of PICNIC_TABLES) addPicnicTable(solids, ...table);
  addRetainingWalls(solids);
  addMesh(
    "solids",
    mergeParts(solids),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      ...WeirPool.surfaceEffects.settingsFor("plain"),
    }),
  );
  addScrub();
  return group;
};
