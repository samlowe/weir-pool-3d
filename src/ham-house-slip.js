/*
 * The quay and slipway by Ham House's car park, after two photographs: one along the bank from upstream, and one from the quay looking
 * back. A long platform of worn concrete slabs lies along the river, with a thick kerb round its edge that has broken in one place, and
 * dark timber before its faces. Between it and the bank old setts, half under mud, go down upstream from the grass, past the end of the
 * quay and into the water, where paddlers launch. OpenStreetMap only marks where the slipway is. Its sizes are judged from the
 * photographs, and the bank is about a metre higher here than there, as the ground of the whole river is level.
 */
WeirPool.hamHouseSlip = (() => {
  const { util, world, shapedBanks } = WeirPool;
  const { seededRandom, lerp, smoothstep, boxAt, rodBetween, canvasTexture, mergeParts } = util;
  const { layOver, heightOn, patchiness, createMesh } = shapedBanks;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  const { quay: QUAY, foot: FOOT } = WeirPool.HAM_HOUSE_SLIP;
  /** The water's edge here as mapped. */
  const EDGE = [
    [81.4, -1739.7],
    [126.2, -1742.3],
    [164.3, -1744.9],
  ];
  /** The ground that this shapes, by x, and by metres inland of the water's edge as mapped. */
  const PATCH = { from: 107.6, to: 134.2, out: -8.4, back: 7, cell: 0.28 };
  const TOP = GROUND + 0.03;
  /** Height of the setts by x, along the quay's landward edge. */
  const RAMP = [
    [FOOT.x - 6, TIDAL - 1],
    [FOOT.x, TIDAL],
    [QUAY.from, TIDAL + 1.18],
    [122, TIDAL + 1.4],
    [QUAY.to - 0.6, TIDAL + 1.4],
    [QUAY.to + 2.2, TIDAL - 1],
  ];
  /** How far the ground behind the quay rises for each metre inland, and how far the setts' outer edge drops for each metre out. */
  const [RISE, FALL] = [0.21, 0.55];
  /** The bank to either side, as [metres inland of the water's edge, height], and how far it stands back behind the quay. */
  const BANK = [
    [-2, TIDAL - 1.1],
    [-0.4, TIDAL + 0.1],
    [0.6, TIDAL + 1.5],
    [1.55, GROUND - 0.06],
    [2, TOP],
  ];
  const SET_BACK = 4.4;
  const SLAB_TOP = TIDAL + 1.46;
  const KERB = { width: 0.78, height: 0.38, step: 0.34, stepHeight: 0.15, breakAt: 123.4 };
  /** How far the platform's core stands back from the faces of the kerb, so that the two do not flicker through each other. */
  const CORE_INSET = 0.06;
  const CONCRETE = 0xb4ab98;
  const TIMBER = [0x332c25, 0x3d352c, 0x2a2520];
  const COLORS = {
    grass: ["#5f7436", "#6d8040"],
    worn: ["#74704a", "#7f7a55"],
    mud: ["#6a5f4d", "#7b705c"],
    strip: ["#b9b2a0", "#a9a18d"],
    foot: ["#a89f88", "#8f866f"],
    bank: ["#4f5538", "#5f5a42"],
  };
  const WET = new THREE.Color(0x4c4a3c);

  const edgeAt = (x) => heightOn(EDGE, x);

  /** Find the height of the setts and the ground they join, from x and metres inland of the water's edge. */
  function rampHeight(x, inland, z) {
    const outerEdge = x < QUAY.from ? FOOT.outer : QUAY.near - 0.5;
    const past = Math.max(0, outerEdge - z);
    return heightOn(RAMP, x) + Math.max(0, inland) * RISE - past * FALL;
  }

  /** Find the height of the ground about the slipway. */
  function heightAt(x, z) {
    const inland = z - edgeAt(x);
    const setBack = SET_BACK * (smoothstep(112, 118.6, x) - smoothstep(127.5, 132.6, x));
    return Math.min(TOP, Math.max(rampHeight(x, inland, z), heightOn(BANK, inland - setBack)));
  }

  /** Tell what the ground is made of at a place: "setts", or a key of COLORS. */
  function surfaceAt(x, z) {
    const inland = z - edgeAt(x);
    const height = heightAt(x, z);
    const rough = patchiness(x, z, 1.6);
    const stripAt = 0.3 + (x - 110.4) * 0.215;
    const isByStrip = x > 109.8 && x < 119.8;
    if (height > GROUND - 0.12 - rough * 0.2) return "grass";
    if (x < QUAY.from && height > rampHeight(x, inland, z) + 0.04) return "bank";
    if (isByStrip && Math.abs(inland - stripAt) < 0.42) return "strip";
    if (isByStrip && inland < stripAt) return x < FOOT.x + 0.6 + rough * 1.6 ? "foot" : "setts";
    if (x >= 119.8 && x < 128 + rough * 3 && inland < 1.2 + rough * 2.4) return "setts";
    if (x < 119.8 && inland < stripAt + 3 && height > heightOn(RAMP, x) + 0.9) return "bank";
    if (x > 130.4 && height < GROUND - 0.5) return "bank";
    return height > GROUND - 0.55 * rough - 0.25 ? "worn" : "mud";
  }

  /** Choose a piece of ground's colour, darker where the river keeps it wet. */
  function colorAt(x, z, random) {
    const surface = surfaceAt(x, z);
    const isSetts = surface === "setts";
    const [low, high] = COLORS[surface] ?? ["#ffffff", "#e4dcc9"];
    const color = new THREE.Color(low).lerp(new THREE.Color(high), random());
    if (isSetts && patchiness(x, z, 2.3) > 0.66) color.lerp(new THREE.Color(0x6a5f4d), 0.55);
    return color.lerp(WET, (1 - smoothstep(-0.05, 0.3, heightAt(x, z))) * 0.7);
  }

  /** Paint a tile of rows of worn setts of uneven widths in dark mud, which lies over some of them. */
  function paintSetts(context, width, height) {
    const random = seededRandom(1672);
    context.fillStyle = "#5a5041";
    context.fillRect(0, 0, width, height);
    const [rows, across] = [26, 18];
    for (let row = 0; row < rows; row++) {
      const cuts = Array.from({ length: across }, (_, i) => (i + random() * 0.45) / across);
      const shift = random();
      for (const [i, cut] of cuts.entries()) {
        const size = ((cuts[i + 1] ?? cuts[0] + 1) - cut) * width - 5;
        const [shade, buried] = [148 + random() * 52, random() < 0.1 ? 0.25 : 0.95];
        context.fillStyle = `rgba(${shade},${shade * 0.93},${shade * 0.78},${buried})`;
        const left = ((cut + shift) % 1) * width;
        for (const x of [left, left - width]) {
          context.beginPath();
          context.roundRect(x, ((row + 0.12) / rows) * height, size, (height / rows) * 0.76, 5);
          context.fill();
        }
      }
    }
    speckle(context, random, [900, 3], ["60,52,40", "205,196,170"]);
  }

  /** Paint a tile of worn concrete, pitted and stained. */
  function paintConcrete(context, width, height) {
    const random = seededRandom(1690);
    context.fillStyle = "#b8ad93";
    context.fillRect(0, 0, width, height);
    speckle(context, random, [2600, 5], ["150,138,112", "205,195,170", "128,116,94"]);
    for (let i = 0; i < 70; i++) {
      context.fillStyle = `rgba(82,70,54,${0.35 + random() * 0.4})`;
      context.beginPath();
      context.ellipse(
        lerp(14, width - 14, random()),
        lerp(14, height - 14, random()),
        2 + random() * 9,
        2 + random() * 4,
        random() * 3,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
  }

  /** Scatter so many small marks up to a size over a tile, in colours given as red, green and blue. */
  function speckle(context, random, [count, size], colors) {
    const { canvas } = context;
    for (let i = 0; i < count; i++) {
      context.fillStyle = `rgba(${colors[Math.floor(random() * colors.length)]},${random() * 0.4})`;
      context.fillRect(
        random() * canvas.width,
        random() * canvas.height,
        1 + random() * size,
        1 + random() * size,
      );
    }
  }

  /** Lay the ground about the slipway, in one mesh for the setts and one for the rest. */
  function groundMeshes() {
    const random = seededRandom(1610);
    const steps = (from, to) =>
      Array.from(
        { length: Math.ceil((to - from) / PATCH.cell) + 1 },
        (_, i) => from + i * PATCH.cell,
      );
    const xs = steps(PATCH.from, PATCH.to);
    const outs = steps(PATCH.out, PATCH.back);
    const rows = xs.map((x) =>
      outs.map((out) => {
        const z = edgeAt(x) + out;
        const height = heightAt(x, z);
        const rough = height < TOP - 0.01 ? (random() - 0.5) * 0.035 : 0;
        return [x, height + rough, z];
      }),
    );
    const colors = xs.map((x) =>
      outs.map((out) => colorAt(x + PATCH.cell / 2, edgeAt(x) + out + PATCH.cell / 2, random)),
    );
    const isSetts = (row, column) =>
      surfaceAt(xs[row] + PATCH.cell / 2, edgeAt(xs[row]) + outs[column] + PATCH.cell / 2) ===
      "setts";
    const lay = (isWanted, size) =>
      layOver(rows, (row, column) => (isWanted(row, column) ? colors[row][column] : null), size);
    return [
      createMesh(
        lay((row, column) => !isSetts(row, column)),
        { roughness: 0.92 },
      ),
      createMesh(lay(isSetts, 3), {
        roughness: 0.8,
        map: canvasTexture(512, 512, paintSetts, { repeat: true }),
        ...WeirPool.surfaceEffects.settingsFor("brick"),
      }),
    ];
  }

  /** Outline the painted ground that gives way to it, where it is lower than that, as [x, z] pairs. */
  function outlineLowGround() {
    const count = 46;
    const [from, to] = [PATCH.from + 0.1, PATCH.to - 0.1];
    const inland = Array.from({ length: count + 1 }, (_, i) => {
      const x = lerp(from, to, i / count);
      let back = 0;
      while (back < PATCH.back && heightAt(x, edgeAt(x) + back) < TOP - 0.005) back += 0.1;
      return [x, edgeAt(x) + Math.min(back, PATCH.back - 0.2)];
    });
    return [[to, edgeAt(to) - 1], [from, edgeAt(from) - 1], ...inland];
  }

  /** Extrude an outline of [z, height] pairs along the river between two places. */
  function alongRiver(outline, from, to) {
    const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(-z, y)));
    return new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false })
      .rotateY(Math.PI / 2)
      .translate(from, 0, 0);
  }

  /** Extrude an outline of [x, height] pairs across the quay between two places. */
  function acrossQuay(outline, from, to) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    return new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false }).translate(
      0,
      0,
      from,
    );
  }

  /** Lay the platform's worn top, whose landward edge is ragged, and its broken edge down to the setts. */
  function slabMesh() {
    const random = seededRandom(1693);
    const count = 34;
    const rows = Array.from({ length: count + 1 }, (_, i) => {
      const x = lerp(QUAY.from + 0.1, QUAY.to, i / count);
      const ragged = QUAY.near + (random() - 0.35) * 0.45;
      return [QUAY.far + 0.2, lerp(QUAY.far, ragged, 0.55), ragged, ragged + 0.05].map(
        (z, column) => [x, column === 3 ? SLAB_TOP - 0.4 : SLAB_TOP, z],
      );
    });
    const shades = rows.map(() => new THREE.Color(0xffffff).multiplyScalar(0.9 + random() * 0.1));
    return createMesh(
      layOver(rows, (row, column) => (column === 2 ? 0x8f8674 : shades[row]), 4),
      {
        map: canvasTexture(512, 512, paintConcrete, { repeat: true }),
        roughness: 0.9,
        ...WeirPool.surfaceEffects.settingsFor("concrete"),
      },
    );
  }

  /** Draw a dark, uneven joint across the slabs between two places. */
  function jointPart([ax, az], [bx, bz], random) {
    const count = 9;
    const [dx, dz] = [bx - ax, bz - az];
    const length = Math.hypot(dx, dz);
    const rows = Array.from({ length: count + 1 }, (_, i) => {
      const share = i / count;
      const [middle, half] = [(random() - 0.5) * 0.1, 0.02 + random() * 0.045];
      return [middle - half, middle + half].map((aside) => [
        ax + dx * share - (dz / length) * aside,
        SLAB_TOP + 0.008,
        az + dz * share + (dx / length) * aside,
      ]);
    });
    return { geometry: layOver(rows, () => 0xffffff), color: 0x4d4435 };
  }

  /** Raise the kerb round the platform with the step inside it, broken and shifted at one place, and draw the slabs' joints. */
  function kerbParts() {
    const random = seededRandom(1694);
    const { width, height, step, stepHeight, breakAt } = KERB;
    const top = SLAB_TOP + height;
    /** Outline a kerb across its length, from its outer face, with worn top edges. */
    const kerbFrom = (outer, inward, low = 0) =>
      [
        [0, SLAB_TOP - 0.5],
        [0, top - 0.1 - low],
        [0.09, top - low],
        [width - 0.05, top - low],
        [width, top - 0.07 - low],
        [width, SLAB_TOP - 0.5],
      ].map(([across, y]) => [outer + inward * across, y]);
    const stepFrom = (outer, inward) =>
      [
        [width - 0.02, SLAB_TOP - 0.2],
        [width - 0.02, SLAB_TOP + stepHeight],
        [width + step, SLAB_TOP + stepHeight - 0.03],
        [width + step, SLAB_TOP - 0.2],
      ].map(([across, y]) => [outer + inward * across, y]);
    const reversed = (outline) => outline.toReversed();
    const [face, end] = [QUAY.far, QUAY.from];
    const innerEnd = QUAY.near - 0.7;
    const mossAlong = (from, to, z, y) => ({
      geometry: boxAt(to - from, 0.03, 0.12, (from + to) / 2, y, z + 0.09),
      color: 0x6b7048,
    });
    const joints = [120.8, 123.3, 126.1, 129.2].map((x) =>
      jointPart(
        [x + random() * 0.2, QUAY.near + 0.1],
        [x - random() * 0.2, face + width + step],
        random,
      ),
    );
    return [
      { geometry: alongRiver(reversed(kerbFrom(face, 1)), end, breakAt), color: CONCRETE },
      {
        geometry: alongRiver(reversed(kerbFrom(face - 0.13, 1, 0.07)), breakAt + 0.16, QUAY.to),
        color: 0xada38e,
      },
      { geometry: acrossQuay(kerbFrom(end, 1), face + 0.1, innerEnd), color: CONCRETE },
      {
        geometry: alongRiver(reversed(stepFrom(face, 1)), end + width, breakAt - 0.1),
        color: 0xc2b697,
      },
      {
        geometry: alongRiver(reversed(stepFrom(face - 0.1, 1)), breakAt + 0.3, QUAY.to),
        color: 0xb9ad8f,
      },
      {
        geometry: acrossQuay(stepFrom(end, 1), face + width + step, innerEnd - 0.2),
        color: 0xc2b697,
      },
      mossAlong(end + 0.1, breakAt, face - 0.02, top - 0.03),
      mossAlong(breakAt + 0.2, QUAY.to, face - 0.15, top - 0.1),
      ...joints,
      jointPart(
        [end + width + step, face + width + step + 0.06],
        [QUAY.to, face + width + step + 0.02],
        random,
      ),
    ];
  }

  /** Close the platform's faces down to the river bed, with dark boards before those towards the river and upstream. */
  function faceParts() {
    const random = seededRandom(1695);
    const [low, high] = [TIDAL - 1.4, SLAB_TOP - 0.02];
    const [length, depth] = [QUAY.to - QUAY.from, QUAY.near - QUAY.far];
    const middle = (low + high) / 2;
    const timber = (geometry) => ({
      geometry,
      color: TIMBER[Math.floor(random() * TIMBER.length)],
    });
    const boards = [];
    for (let along = 0.14; along < length; along += 0.29) {
      const tall = high - 0.12 + random() * 0.08;
      boards.push(
        boxAt(0.25, tall - low, 0.08, QUAY.from + along, (tall + low) / 2, QUAY.far - 0.05),
      );
    }
    for (let out = 0.14; out < depth - 0.4; out += 0.29) {
      const tall = high - 0.12 + random() * 0.08;
      boards.push(
        boxAt(0.08, tall - low, 0.25, QUAY.from - 0.05, (tall + low) / 2, QUAY.far + out),
      );
    }
    return [
      {
        geometry: boxAt(
          length - CORE_INSET * 2,
          high - low,
          depth - CORE_INSET,
          QUAY.from + length / 2,
          middle - 0.03,
          QUAY.far + (depth + CORE_INSET) / 2,
        ),
        color: 0x57513f,
      },
      ...boards.map(timber),
      ...[
        [QUAY.from - 0.1, QUAY.far - 0.1],
        [QUAY.from + 5.1, QUAY.far - 0.13],
        [QUAY.from + 10, QUAY.far - 0.13],
        [QUAY.to, QUAY.far - 0.1],
      ].map(([x, z]) => timber(rodBetween([x, low, z], [x, high + 0.12, z], 0.11, 7))),
    ];
  }

  /** Leave puddles on the setts along the platform's edge, as [x, z, half their length, half their width]. */
  function puddleMesh() {
    const random = seededRandom(1696);
    const parts = [
      [121.2, -1745.05, 1.1, 0.26],
      [124.3, -1744.75, 1.7, 0.42],
      [127, -1744.2, 0.8, 0.3],
      [122.6, -1743.7, 0.5, 0.22],
    ].map(([x, z, long, wide]) => {
      const outline = Array.from({ length: 16 }, (_, i) => {
        const [angle, reach] = [(i / 16) * Math.PI * 2, 0.72 + random() * 0.4];
        return new THREE.Vector2(Math.cos(angle) * long * reach, Math.sin(angle) * wide * reach);
      });
      const pitch = Math.atan2(heightAt(x + long, z) - heightAt(x - long, z), long * 2);
      return {
        geometry: new THREE.ShapeGeometry(new THREE.Shape(outline))
          .rotateX(-Math.PI / 2)
          .rotateZ(pitch)
          .translate(x, heightAt(x, z) + 0.03, z),
        color: 0x6f6c62,
      };
    });
    return createMesh(mergeParts(parts), { roughness: 0.75 });
  }

  /** Turn parts modelled about the origin with +Z ahead to face along an angle, and stand them at a place. */
  const standParts = (parts, { x, z, y = GROUND, angle = 0 }) =>
    parts.map(({ geometry, color }) => ({
      geometry: geometry.rotateY(angle).translate(x, y, z),
      color,
    }));

  /** Shape a paddleboard lying flat, by its length and colours. */
  function boardParts(length, color, pad) {
    const outline = Array.from({ length: 18 }, (_, i) => {
      const turn = (i / 18) * Math.PI * 2;
      return new THREE.Vector2(
        Math.sign(Math.cos(turn)) * Math.abs(Math.cos(turn)) ** 0.8 * 0.39,
        (Math.sin(turn) * length) / 2,
      );
    });
    const slab = (share, thick, rise) =>
      new THREE.ExtrudeGeometry(
        new THREE.Shape(outline.map((point) => point.clone().multiplyScalar(share))),
        { depth: thick, bevelEnabled: false },
      )
        .rotateX(-Math.PI / 2)
        .translate(0, rise, 0);
    return [
      { geometry: slab(1, 0.12, 0.02), color: 0xf1f0ea },
      { geometry: slab(0.97, 0.02, 0.13), color },
      { geometry: boxAt(0.52, 0.012, length * 0.42, 0, 0.157, -length * 0.08), color: pad },
    ];
  }

  /** Shape an empty sit-on kayak, by its colour, with its paddle across it. */
  function kayakParts(color) {
    const hull = new THREE.SphereGeometry(1, 12, 8).scale(0.37, 0.19, 1.55).translate(0, 0.19, 0);
    const { position } = hull.attributes;
    for (let i = 0; i < position.count; i++) {
      const rise = Math.abs(position.getZ(i) / 1.55) ** 3 * 0.14;
      position.setY(i, Math.min(position.getY(i), 0.3) + rise);
    }
    hull.computeVertexNormals();
    return [
      { geometry: hull, color },
      { geometry: boxAt(0.4, 0.03, 0.42, 0, 0.31, -0.3), color: 0x2a2e33 },
      { geometry: boxAt(0.4, 0.26, 0.05, 0, 0.42, -0.52), color: 0x2a2e33 },
      { geometry: boxAt(0.26, 0.015, 0.7, 0, 0.305, 0.3), color: 0x3a3f45 },
      { geometry: rodBetween([-0.95, 0.37, 0.1], [0.95, 0.37, 0.25], 0.016, 5), color: 0x23272c },
      ...[-1, 1].map((side) => ({
        geometry: boxAt(0.36, 0.02, 0.15, side * 1.02, 0.37, 0.175 + side * 0.08),
        color: 0xf0d23c,
      })),
    ];
  }

  /** Leave a kayak and two boards on the grass at the top of the setts for whoever comes to paddle, which are made up. */
  const craftParts = () => [
    ...standParts(kayakParts(0x3f9a4b), { x: 128.4, z: -1735, angle: 1.45, y: TOP }),
    ...standParts(boardParts(3.2, 0x2f8fc4, 0x2f3a44), { x: 132, z: -1735.8, angle: 1.7, y: TOP }),
    ...standParts(boardParts(3.1, 0xf08a3c, 0x44403c), {
      x: 131.6,
      z: -1734.7,
      angle: 1.6,
      y: TOP,
    }),
  ];

  return {
    standParts,
    heightAt,
    PATCH,
    outlineLowGround,
    /** List what is built of plain parts, to merge. */
    listParts: () => [...kerbParts(), ...faceParts(), ...craftParts()],
    /** Build the ground, the platform's top and the puddles, which have materials of their own. */
    buildGround: () => [...groundMeshes(), slabMesh(), puddleMesh()],
  };
})();
