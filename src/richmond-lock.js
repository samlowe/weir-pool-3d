/* Crossings below the Flowerpots. Dimensions follow Historic England 1393016 and 1253011
 * and the PLA chamber dimensions. Ironwork and banks are interpreted from the river views. */
WeirPool.richmondLock = (() => {
  const { util, richmondCrossings: crossings } = WeirPool;
  const stone = 0xb4ac98;
  const bronze = 0x524a3c;
  const cream = 0xede6cf;
  const timber = 0x694830;
  const green = 0x546e60;
  const iron = 0x303f43;
  const ground = WeirPool.world.LEVELS.ground;

  /** Height of the lower edge of a footbridge rib, from spring to crown and back. */
  const lockSoffit = (u) => 3.6 + 3.9 * (1 - u * u);

  const { deck: roadDeck } = crossings.all.find(({ kind }) => kind === "road");
  const roadSoffit = (u) => roadDeck - 2 - 4.5 * u * u;

  /** Add Twickenham's concrete finishes to the riverside material batches, in bridge metres. */
  function twickenhamDetails(kit) {
    const { frame, supports, width } = crossings.all.find(({ kind }) => kind === "road");
    const half = width / 2;
    const { addPanel, surfaces, clad, addBar } = kit;
    const random = util.seededRandom(1933);
    const concrete = 0xc6b496;
    const patina = 0x60847a;
    const at = (s, t, y) => frame.at(t, y, s);
    const local = { at: (s, y, v) => at(s, -v, y) };

    /** Follow the same 24 chords as the structural arch, with darker concrete inside. */
    function lining(start, end) {
      const section = (i) => [util.lerp(start, end, i / 24), roadSoffit(i / 12 - 1)];
      const tones = [concrete, 0x908471, 0x736a5d, 0x908471, concrete];
      const bands = [-half, -half + 0.55, -half + 2.6, half - 2.6, half - 0.55, half];
      for (let i = 0; i < 24; i++) {
        const [a, low] = section(i);
        const [b, high] = section(i + 1);
        for (let j = 1; j < bands.length; j++) {
          const t = bands[j - 1];
          const u = bands[j];
          addPanel(
            surfaces.render,
            [
              at(a, t, low - 0.025),
              at(b, t, high - 0.025),
              at(b, u, high - 0.025),
              at(a, u, low - 0.025),
            ],
            [
              [a, t],
              [b, t],
              [b, u],
              [a, u],
            ],
            tones[j - 1],
          );
        }
        for (const side of [-1, 1]) {
          const wall = kit.createWall(local, [a, -side * half], [b, -side * half]);
          const span = b - a;
          const shade = random() > 0.8 ? 0xbca989 : concrete;
          clad(
            wall,
            [
              [0, low],
              [span, high],
              [span, roadDeck - 0.49],
              [0, roadDeck - 0.49],
            ],
            surfaces.render,
            shade,
            side * 0.025,
          );
          clad(
            wall,
            [
              [0, low - 0.025],
              [span, high - 0.025],
              [span, high + 0.37],
              [0, low + 0.37],
            ],
            surfaces.render,
            0xb29d80,
            side * 0.06,
          );
        }
      }
    }

    /** Ribbed waterline and sloping cutwater nose, inside the existing pier footprint. */
    function cutwater(s, side) {
      const end = half + 1.94;
      const face = (x, t, y) => at(s + x, side * t, y);
      for (const sign of [-1, 1]) {
        const x = sign * 1.8;
        for (let i = 0; i < 24; i++) {
          const point = (k, y) => {
            const u = k / 24;
            const out = x * (1 - u) + sign * (k % 2 ? 0.055 : 0);
            return face(out, half + 1.94 * u, y);
          };
          const top = (k) => 2.96 - (1.68 * k) / 24;
          addPanel(
            surfaces.render,
            [point(i, -0.6), point(i + 1, -0.6), point(i + 1, top(i + 1)), point(i, top(i))],
            [
              [i / 9, 0],
              [(i + 1) / 9, 0],
              [(i + 1) / 9, top(i + 1)],
              [i / 9, top(i)],
            ],
            i % 2 ? 0x524d40 : 0x393831,
          );
        }
        addPanel(
          surfaces.render,
          [face(x, half, 2.96), face(0, end, 1.28), face(0, half, 4.08)],
          [
            [0, 0],
            [1.8, 2.8],
            [1.8, 0],
          ],
          0xa89578,
        );
        addPanel(
          surfaces.plain,
          [face(x, half + 0.04, 2.96), face(0, half + 0.04, 4.08), face(x, half + 0.04, 4.08)],
          [
            [0, 0],
            [1.8, 1.12],
            [0, 1.12],
          ],
          0x84755e,
        );
      }
      const wall = kit.createWall(
        local,
        [s - side * 2, -side * half],
        [s + side * 2, -side * half],
      );
      const outline = [
        [1.3, 4.04],
        [2.7, 4.04],
        [2.54, 7.3],
        [2, 8.06],
        [1.46, 7.3],
      ];
      clad(wall, outline, surfaces.plain, bronze, 0.09);
      clad(
        wall,
        [
          [1.42, 4.16],
          [2.58, 4.16],
          [2.43, 7.26],
          [2, 7.89],
          [1.57, 7.26],
        ],
        surfaces.plain,
        0x302d28,
        0.12,
      );
      addBar(wall, [1.96, 2.04], [8, 9.03], [0.03, 0.14], bronze);
    }

    for (let i = 1; i < supports.length; i++) lining(supports[i - 1], supports[i]);
    for (const side of [-1, 1]) {
      const wall = kit.createWall(local, [-side * 46, -side * half], [side * 46, -side * half]);
      addBar(wall, [0, 92], [8.92, 9.18], [0, 0.27], 0x978369);
      addBar(wall, [0, 92], [9.15, 9.27], [0, 0.35], 0xcab998);
      for (const s of supports.slice(1, -1)) {
        cutwater(s, side);
        const centre = 46 + side * s - Math.sign(side * s) * 5.2;
        kit.addSign(wall, [centre - 3.12, 8.13, 6.24, 0.64], "TWICKENHAM BRIDGE", {
          board: "#c6b496",
          ink: "#564123",
          font: "bold SIZE Georgia",
        });
      }
      for (let i = 0; i < wall.length * 4; i++) {
        const x = i / 4;
        addBar(wall, [x, x + 0.04], [roadDeck, roadDeck + 1.08], [0, 0.06], patina);
      }
    }
  }

  /** Build each bridge in the same axes as its collision outlines. */
  function crossingParts({ frame, width, supports, kind, deck }) {
    const rail = kind === "rail";
    const lock = kind === "lock";
    const road = kind === "road";
    const half = width / 2;
    const parts = [];
    const at = (s, t, y) => frame.at(t, y, s);
    const block = (s, t, y, length, breadth, height, color) =>
      parts.push({ geometry: util.framedBox(frame, breadth, height, length, t, y, s), color });
    const rod = (a, b, radius, color, sides = 8, tip = radius) =>
      parts.push({ geometry: util.rodBetween(a, b, radius, sides, tip), color });

    /** Extrude a profile drawn along the bridge, centred on the specified offset upstream. */
    function profile(shape, mid, t, breadth, color) {
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: breadth, bevelEnabled: false })
        .translate(0, 0, -breadth / 2)
        .rotateY(frame.angle - Math.PI / 2)
        .translate(...at(mid, t, 0));
      parts.push({ geometry, color });
    }

    /** Four flanged arch ribs tied together beneath each railway span. */
    function railwaySpan(mid, length) {
      const paint = 0xb3b069;
      const flange = 0xd0c882;
      const shadow = 0x666940;
      const spacing = length / 24;
      const ribs = [-3.9, -1, 1, 3.9];
      const beamFoot = deck - 1.16;
      const foot = (i) => beamFoot - 0.84 - 4 * (i / 12) ** 2;

      /** Sweep a web or flange along the same chords so their edges coincide. */
      function strip(bottom, top, breadth, color) {
        const shape = new THREE.Shape();
        shape.moveTo(-length / 2, foot(-12) + bottom);
        for (let i = -11; i <= 12; i++) shape.lineTo(i * spacing, foot(i) + bottom);
        for (let i = 12; i >= -12; i--) shape.lineTo(i * spacing, foot(i) + top);
        for (const t of ribs) profile(shape, mid, t, breadth, color);
      }
      strip(0.05, 0.79, 0.28, paint);
      strip(0, 0.065, 0.55, flange);
      strip(0.78, 0.84, 0.55, flange);

      // The small cream arches have open centres through to the next rib.
      const cap = new THREE.Shape();
      const radius = (spacing - 0.16) / 2;
      cap.moveTo(-radius, beamFoot + 0.01);
      cap.lineTo(-radius, beamFoot - 0.63);
      for (let i = 1; i <= 10; i++) {
        const angle = (i * Math.PI) / 10;
        cap.lineTo(-radius * Math.cos(angle), beamFoot - 0.63 + 0.51 * Math.sin(angle));
      }
      cap.lineTo(radius, beamFoot + 0.01);
      for (const t of ribs) {
        block(mid, t, beamFoot + 0.25, length, 0.42, 0.5, paint);
        for (let i = -11; i <= 11; i++) {
          const s = mid + i * spacing;
          const base = foot(i) + 0.78;
          block(s, t, (base + beamFoot) / 2, 0.16, 0.28, beamFoot - base, cream);
          block(s, t, foot(i) + 0.42, 0.075, 0.51, 0.76, shadow);
          block(s, t, beamFoot + 0.23, 0.085, 0.55, 0.46, shadow);
          if (i < 11 && Math.abs(i + 0.5) > 4) profile(cap, s + spacing / 2, t, 0.28, cream);
        }
      }

      for (let i = -10; i <= 10; i += 2) {
        const s = mid + i * spacing;
        block(s, 0, beamFoot + 0.2, 0.24, width, 0.42, iron);
        block(s, 0, foot(i) + 0.32, 0.17, 7.8, 0.2, shadow);
        if (i === 10) continue;
        for (const t of [-3.9, 3.9]) {
          rod(
            at(s, t, foot(i) + 0.34),
            at(s + 2 * spacing, -t, foot(i + 2) + 0.34),
            0.082,
            shadow,
            4,
          );
          if (Math.abs(i + 1) >= 5)
            rod(at(s, t, foot(i) + 0.38), at(s, -t, beamFoot + 0.2), 0.074, iron, 4);
        }
      }

      // Batch the small heads in a single mesh per span.
      const heads = [];
      for (const side of [-1, 1]) {
        const t = side * 4.05;
        for (let i = -11; i < 11; i++) {
          for (let j = 0; j < 6; j++) {
            const u = (j + 0.5) / 6;
            const s = mid + (i + u) * spacing;
            for (const h of [0.14, 0.7]) {
              const y = util.lerp(foot(i), foot(i + 1), u) + h;
              const corners = [
                [0, 0.032],
                [-0.032, 0],
                [0, -0.032],
                [0.032, 0],
              ];
              for (const k of [0, 1, 2, 0, 2, 3]) {
                const [x, dy] = corners[k];
                heads.push(...at(s + x * side, t, y + dy));
              }
            }
          }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(heads, 3));
      geometry.computeVertexNormals();
      parts.push({ geometry, color: shadow });
    }

    /** Rounded masonry pier courses, darkened below the high-water mark. */
    function railwayPier(s) {
      for (const [low, high, radius, color] of [
        [-1, 0.61, 1.8, 0x36392d],
        [0.61, 1.45, 1.8, 0x46443b],
        [1.45, 1.86, 1.8, 0x6a6153],
        [1.86, 2.28, 1.8, 0x796a5c],
        [2.28, 2.72, 1.8, 0x857967],
        [2.72, 2.89, 1.9, 0x524c41],
        [2.89, 3.08, 1.96, stone],
        [3.08, 3.84, 1.68, 0x998f7a],
      ]) {
        block(s, 0, (low + high) / 2, radius * 2, width, high - low, color);
        for (const t of [-half, half]) rod(at(s, t, low), at(s, t, high), radius, color, 16);
      }
      for (const t of [-half, half]) {
        rod(at(s, t, 3.84), at(s, t, 4.14), 1.68, stone, 16, 1.45);
        block(s, t, 6.6, 1.82, 0.94, 5.12, 0x8c735b);
        block(s, t, deck + 0.2, 2.05, 1.16, 0.42, stone);
      }
    }

    /** Solid spandrels on the road bridge and open ribs on the lock footways. */
    function arch(mid, length, t, breadth) {
      const soffit = lock ? lockSoffit : roadSoffit;
      const shape = new THREE.Shape();
      shape.moveTo(-length / 2, soffit(-1));
      for (let i = 1; i <= 24; i++) {
        const u = i / 12 - 1;
        shape.lineTo((u * length) / 2, soffit(u));
      }
      for (let i = 24; i >= 0; i--) {
        const u = i / 12 - 1;
        shape.lineTo((u * length) / 2, road ? deck - 0.5 : soffit(u) + 0.5);
      }
      profile(shape, mid, t, breadth, road ? stone : cream);
      if (road) return;
      for (let i = -11; i <= 11; i++) {
        const foot = soffit(i / 12) + 0.39;
        const s = mid + (i * length) / 24;
        block(s, t, (foot + deck) / 2, 0.19, breadth, deck - foot, cream);
        if (Math.abs(i) > 5) block(s, t, deck - 0.68, 0.44, breadth, 0.35, cream);
      }
    }

    /** Lanterns on the lock parapet and street lights on the road deck. */
    function light(s, t) {
      const top = deck + (lock ? 2.9 : 4.6);
      rod(at(s, t, deck), at(s, t, top), 0.085, iron);
      if (lock) {
        rod(at(s, t, top - 0.34), at(s, t, top), 0.09, bronze, 8, 0.21);
        const globe = new THREE.SphereGeometry(0.32, 10, 7).translate(...at(s, t, top + 0.29));
        parts.push({ geometry: globe, color: 0xfff2cf });
        rod(at(s, t, top + 0.26), at(s, t, top + 0.32), 0.34, iron, 10);
        rod(at(s, t, top + 0.59), at(s, t, top + 0.86), 0.11, iron, 8, 0.01);
      } else {
        block(s, t - Math.sign(t) * 0.65, top, 0.23, 1.5, 0.15, iron);
      }
    }

    for (let i = 1; i < supports.length; i++) {
      const length = supports[i] - supports[i - 1];
      const mid = supports[i] - length / 2;
      if (road) arch(mid, length, 0, width);
      if (rail) railwaySpan(mid, length);
      if (lock) {
        for (const t of [-2.2, 2.2]) arch(mid, length, t, 1.5);
        if (i > 1 && i < supports.length - 1)
          block(mid, 0, deck - 0.9, length, 1.8, 1.55, 0x4c5c56);
        for (const side of [-1, 1]) {
          const t = side * 3.1;
          block(mid, t, deck + 0.64, 1.04, 0.48, 1.33, 0x92ad98);
          block(mid, t, deck + 1.35, 1.26, 0.6, 0.16, cream);
        }
      }
    }
    const extent = lock ? 65 : WeirPool.richmondApproaches.riverEnd;
    if (!lock) block(0, 0, deck - 0.39, extent * 2, width, 0.7, rail ? iron : 0x787670);
    for (const s of supports.slice(1, -1)) {
      if (road) {
        block(s, 0, 1, 3.6, width, 4.1, 0x49463c);
        block(s, 0, 3.51, 3.6, width, 1.1, 0x857964);
        continue;
      }
      if (rail) {
        railwayPier(s);
        continue;
      }
      const base = 0x675347;
      block(s, 0, 1.35, 3.6, width, 5, base);
      for (const t of [-half, half]) {
        rod(at(s, t, -1), at(s, t, 3.7), 1.8, base, 14);
        rod(at(s, t, 3.7), at(s, t, 4), 1.92, stone, 14);
        block(s, t, 6.65, 1.75, 0.85, 5.55, 0x98a697);
        block(s, t, deck + 0.3, 2, 1.2, 0.35, cream);
      }
      block(s, 0, 6.4, 2.2, width, 5.3, 0x859684);
    }
    if (lock) {
      for (const s of [supports[0], supports.at(-1)]) {
        const from = Math.abs(s) - 1;
        const middle = (Math.sign(s) * (from + extent)) / 2;
        block(middle, 0, deck / 2 - 0.5, extent - from, width, deck + 1, stone);
      }
    }
    for (const t of [-half, half]) {
      if (lock) block(0, t * 0.72, deck - 0.25, 130, 2, 0.5, 0xb3b9a2);
      block(0, t, deck - 0.23, extent * 2, 0.4, 0.6, rail ? 0xaea58e : lock ? 0xe2bb7b : stone);
      if (rail) {
        block(0, t, deck - 0.49, extent * 2, 0.58, 0.12, cream);
        for (const h of [0.38, 0.76, 1.13]) block(0, t, deck + h, extent * 2, 0.054, 0.054, stone);
      } else {
        for (const h of [0.45, 1.08])
          block(0, t, deck + h, extent * 2, 0.1, 0.1, lock ? cream : green);
      }
      for (let s = -extent; s <= extent; s += lock ? 0.85 : 1.8)
        block(s, t, deck + 0.54, 0.085, 0.1, 1.1, lock ? cream : iron);
      if (road) {
        for (const s of supports) light(s, t * 0.81);
        for (let s = -45; s <= 45; s += 15) {
          rod(at(s, t, deck), at(s, t, deck + 2.8), 0.115, 0x527568, 8, 0.07);
          rod(at(s, t, deck + 2.8), at(s, t, deck + 3.22), 0.105, 0xd7d4bd, 8, 0.17);
          rod(at(s, t, deck + 3.22), at(s, t, deck + 3.29), 0.19, iron);
        }
      }
      if (lock)
        for (let i = 1; i < supports.length; i++) light((supports[i - 1] + supports[i]) / 2, t);
    }
    if (!lock) return parts;

    lockDetails({ at, block, rod, deck, supports, frame, half, parts });

    // The 7.9 m chamber lies between the inner faces of two four-metre-wide walkways.
    for (const s of crossings.walls) {
      block(s, 0, 0.65, 4, 88, 3.7, 0x463f36);
      block(s, 0, 2.51, 4.2, 88, 0.25, stone);
      for (let t = -41; t <= 42; t += 7) {
        block(s, t, 2.83, 0.38, 0.38, 0.5, iron);
        block(s, t, 3.08, 0.55, 0.55, 0.15, cream);
      }
    }
    for (const t of crossings.piles) {
      block(51, t, 1.72, 0.51, 0.51, 5.2, timber);
      block(51, t, 4.35, 0.6, 0.6, 0.16, iron);
      rod(at(51, t, 3.25), at(56, t, 1), 0.23, timber, 4);
      block(51, t, 3.25, 0.58, 0.58, 0.24, iron);
    }
    for (const [s, t, size] of [
      [39, 23, 3.5],
      [62, 14, 8],
    ]) {
      const floor = s === 39 ? 2.63 : ground;
      block(s, t, floor + 1.6, size, size, 3.2, s === 39 ? green : 0x9f6850);
      for (let i = -1; i <= 1; i++)
        block(s + i * size * 0.29, t + size / 2, floor + 1.85, size * 0.2, 0.1, 1.35, 0x374e56);
      if (s === 39) {
        for (const side of [-1, 1]) {
          const edge = s + (side * size) / 2;
          for (const offset of [-1, 0, 1]) {
            block(edge, t + offset, floor + 1.86, 0.09, 0.88, 1.48, cream);
            block(edge + side * 0.06, t + offset, floor + 1.86, 0.07, 0.74, 1.31, 0x344952);
          }
        }
      }
      block(s, t, floor + 3.22, size + 0.45, size + 0.45, 0.24, cream);
      const roof = new THREE.CylinderGeometry(0.15, size * 0.8, 1.7, 4)
        .rotateY(frame.angle + Math.PI / 4)
        .translate(...at(s, t, floor + 4.15));
      parts.push({ geometry: roof, color: 0x465456 });
    }
    return parts;
  }

  /** Detail the cast iron, gate hardware and bank buildings seen from the upstream pool. */
  function lockDetails({ at, block, rod, deck, supports, frame, half, parts }) {
    const sage = 0x86a69c;
    const ochre = 0xd5ae67;
    const brick = 0xa45e42;
    const glass = 0x2c4249;
    const coping = 0xd8cdb5;

    /** The opposite bank has a long brick frontage below a flat cornice and a rising stair. */
    function westLodge() {
      block(-60, 8.5, ground + 1.86, 12, 9, 3.72, brick);
      block(-60, 8.5, ground + 0.29, 12.3, 9.3, 0.58, stone);
      block(-60, 8.5, ground + 3.8, 12.6, 9.6, 0.32, coping);
      block(-60, 8.5, ground + 4.02, 12.1, 9.1, 0.14, iron);
      for (const s of [-64.5, -62.25, -60, -57.75, -55.5]) {
        const door = s === -62.25;
        block(s, 13.04, ground + (door ? 1.35 : 1.88), 1.43, 0.15, door ? 2.7 : 1.84, cream);
        block(s, 13.14, ground + (door ? 1.3 : 1.88), 1.12, 0.09, door ? 2.58 : 1.54, glass);
        block(s, 13.2, ground + 2.1, 1.14, 0.045, 0.07, coping);
      }
      for (const s of [-65.4, -54.6]) {
        block(s, 6, ground + 4.45, 0.78, 0.88, 1.6, brick);
        block(s, 6, ground + 5.25, 0.97, 1.08, 0.2, coping);
      }
      const rise = (deck - ground) / 36;
      for (let i = 0; i < 36; i++) {
        const h = (i + 1) * rise;
        block(-67.5, 15.65 - i * 0.36, ground + h / 2, 2.8, 0.37, h, stone);
      }
      block(-66, 2, deck - 0.2, 6, 2.2, 0.4, stone);
      for (const s of [-68.85, -66.15]) {
        for (let i = 0; i <= 36; i += 3) {
          const t = 16 - i * 0.36;
          const y = ground + i * rise;
          rod(at(s, t, y), at(s, t, y + 1), 0.045, sage);
        }
        rod(at(s, 16, ground + 1), at(s, 3.04, deck + 1), 0.067, cream);
      }
    }

    /** Twin lines of posts and slack chains border the chamber and leave the hut clear. */
    function chamberEdges() {
      for (const s of [37.22, 52.68]) {
        for (let i = 0; i <= 10; i++) {
          const t = 5 + i * 3.8;
          rod(at(s, t, 2.63), at(s, t, 3.63), 0.045, cream);
          if (!i) continue;
          const middle = at(s, t - 1.9, 3.2);
          for (const end of [t - 3.8, t]) rod(middle, at(s, end, 3.55), 0.023, iron, 5);
        }
        block(s, 0, 0.32, 0.56, 88, 0.61, 0x35382b);
      }
      for (const s of [40.3, 49.6]) {
        block(s, 38, 3.36, 0.57, 0.68, 1.47, ochre);
        block(s, 38, 4.18, 0.62, 0.74, 0.2, iron);
        rod(at(s, 38, 4.26), at(s, 38, 4.96), 0.07, iron);
        rod(at(s - 0.34, 38, 4.96), at(s + 0.34, 38, 4.96), 0.065, iron);
      }
      for (const s of [38, 39]) {
        rod(at(s, 44.12, 0), at(s, 44.12, 3.38), 0.055, ochre);
        rod(at(s, 44.12, 3.38), at(s, 43.46, 3.38), 0.055, ochre);
        rod(at(s, 43.46, 3.38), at(s, 43.46, 2.64), 0.055, ochre);
      }
      for (let i = 0; i < 9; i++) {
        const h = 0.28 + i * 0.31;
        rod(at(38, 44.12, h), at(39, 44.12, h), 0.036, ochre);
      }
      // The back of the notice board on the chamber nose, supported by timber uprights.
      for (const s of [37.55, 39.45]) block(s, 43.5, 4.33, 0.24, 0.25, 3.4, timber);
      block(38.5, 43.68, 5.64, 2.56, 0.16, 1.05, iron);
      for (const t of [12, 31]) {
        const s = 52;
        rod(at(s, t, 2.63), at(s, t, 7.15), 0.072, green);
        for (let j = 0; j < 8; j++) {
          const hook = (i) =>
            at(
              s - 0.68 + 0.68 * Math.cos((i * Math.PI) / 8),
              t,
              7.15 + 0.68 * Math.sin((i * Math.PI) / 8),
            );
          rod(hook(j), hook(j + 1), 0.047, green);
        }
        rod(at(s - 1.36, t, 6.8), at(s - 1.36, t, 7.16), 0.33, green, 10, 0.09);
        rod(at(s - 1.36, t, 6.62), at(s - 1.36, t, 6.8), 0.12, cream, 8, 0.23);
      }
    }

    /** Paired bronze lanterns, coloured ribs and high cross-bracing between the two footways. */
    function ironwork() {
      for (let i = 1; i < supports.length; i++) {
        const a = supports[i - 1];
        const length = supports[i] - a;
        const mid = a + length / 2;
        for (const side of [-1, 1]) {
          const t = 2.98 * side;
          const edge = (j) => {
            const u = j / 12 - 1;
            return at(mid + (u * length) / 2, t, lockSoffit(u) + 0.05);
          };
          for (let j = 0; j < 24; j++) rod(edge(j), edge(j + 1), 0.105, green, 5);
          for (const dx of [-0.22, 0.22]) {
            const s = mid + dx;
            block(s, side * 3.44, deck - 0.25, 0.39, 0.38, 0.53, bronze);
            block(s, side * 3.65, deck - 0.25, 0.27, 0.08, 0.34, 0xffc589);
          }
          for (let j = 0; j < 4; j++) {
            const s = mid + (j - 1.5) * 2.8;
            rod(at(s, side * 1.5, 7.58), at(s + 1.4, -side * 1.5, 7.35), 0.066, bronze);
          }
        }
      }
      for (const s of supports.slice(1, -1)) {
        for (const t of [-half, half]) {
          rod(at(s, t, 0.08), at(s, t, 0.81), 1.82, 0x484936, 14);
          rod(at(s, t, 3.97), at(s, t, 4.92), 1.91, stone, 14, 1.03);
          for (const edge of [-1, 1])
            block(s + edge * 0.84, t * 1.15, 6.43, 0.25, 0.32, 3.62, coping);
          for (const y of [5.1, 5.88, 6.66, 7.44])
            block(s, t * 1.1, y, 1.98, 0.52, 0.035, 0x968d7b);
        }
      }
    }

    /** Three brick drainage arches below the lodge terrace on the Middlesex side. */
    function terrace() {
      const brickwork = 0x754f40;
      block(-60, 14.35, 2.46, 13.5, 1.9, 0.48, brickwork);
      block(-60, 14.35, 2.73, 13.7, 2.1, 0.15, coping);
      for (const s of [-64.5, -60, -55.5]) {
        block(s, 15.31, 0.56, 4.5, 0.2, 3.4, brickwork);
        const opening = new THREE.Shape();
        opening.moveTo(-1.72, -0.45);
        opening.lineTo(-1.72, 0.85);
        opening.bezierCurveTo(-1.72, 2.5, 1.72, 2.5, 1.72, 0.85);
        opening.lineTo(1.72, -0.45);
        const geometry = new THREE.ExtrudeGeometry(opening, { depth: 0.05, bevelEnabled: false })
          .rotateY(frame.angle - Math.PI / 2)
          .translate(...at(s, 15.42, 0));
        parts.push({ geometry, color: 0x231f1e });
        for (const edge of [-1, 1]) block(s + edge * 1.98, 15.4, 0.6, 0.53, 0.4, 3.38, brickwork);
      }
      for (let i = 0; i <= 12; i++) {
        const s = -66.6 + i * 1.1;
        rod(at(s, 15.28, 2.8), at(s, 15.28, 3.82), 0.04, cream);
      }
      for (const h of [3.25, 3.82]) block(-60, 15.28, h, 13.3, 0.07, 0.07, cream);
    }

    /** The boat rollers: a low hump just clear of the water, with steps up its middle and a divider along one side. */
    function boatRollers() {
      const { slip } = crossings;
      const [crest, foot, thickness] = [0.45, -0.45, 0.4];
      const middle = (slip.from + slip.to) / 2;
      const run = (slip.to - slip.from) / 2;
      const surface = (t) => util.lerp(crest, foot, Math.abs(t - middle) / run);
      const tilt = Math.atan2(crest - foot, run);
      for (const side of [-1, 1]) {
        const slope = new THREE.BoxGeometry(Math.hypot(run, crest - foot), thickness, slip.width)
          .rotateZ(-side * tilt)
          .rotateY(frame.angle - Math.PI)
          .translate(...at(slip.s, middle + (side * run) / 2, (crest + foot - thickness) / 2));
        parts.push({ geometry: slope, color: 0xa99c80 });
      }
      const edge = slip.width / 2;
      for (let t = slip.from + 0.5; t < slip.to; t += 1) {
        const y = surface(t);
        for (const [from, to] of [
          [-edge + 0.6, -0.8],
          [0.8, edge - 1.4],
        ])
          rod(at(slip.s + from, t, y + 0.03), at(slip.s + to, t, y + 0.03), 0.09, iron, 8);
        block(slip.s, t, (y + 0.1 + foot) / 2, 1.05, 1, y + 0.1 - foot, stone);
      }
      block(-35.15, middle, -0.05, 1.14, 13, 1.1, 0x745945);
      block(-35.15, middle, 0.56, 1.28, 13, 0.12, stone);
    }

    /** The floating landing across from the rollers, and the machinery housings above the piers. */
    function waterside() {
      const { landing } = crossings;
      const length = landing.to - landing.from;
      const mid = (landing.from + landing.to) / 2;
      block(landing.s, mid, 0.19, landing.width, length, 0.56, timber);
      block(landing.s, mid, 0.51, landing.width, length, 0.11, 0xc18a5e);
      for (let t = landing.from + 1; t < landing.to; t += 4) {
        block(landing.s - landing.width / 2, t, 0.26, 0.21, 0.36, 0.72, iron);
        block(landing.s + 0.8, t, 0.66, 0.18, 0.24, 0.2, bronze);
      }
      for (const s of supports.slice(1, -1)) {
        block(s, 0, deck + 0.13, 2.6, 6.35, 0.26, stone);
        block(s, 0, deck + 0.54, 1.83, 3.4, 0.65, sage);
        block(s, 0, deck + 0.91, 2.04, 3.56, 0.16, cream);
      }
    }

    /** Wall chains, rubbing timbers and diagonal bracing on both pairs of gates. */
    function chamberFixtures() {
      for (const side of [-1, 1]) {
        const face = 44.95 + side * 3.95;
        const edge = face - side * 0.14;
        block(face, 0, 0.41, 0.1, 76, 0.85, 0x43482d);
        for (let t = -35; t <= 35; t += 5) {
          block(edge, t, 1.04, 0.3, 0.42, 3.14, 0x4f4d34);
          block(edge, t, 2.51, 0.34, 0.5, 0.34, iron);
          const link = edge - side * 0.2;
          rod(at(link, t, 2.37), at(link, t + 0.12, -0.13), 0.034, bronze, 5);
          rod(at(link, t, 2.37), at(edge, t, 2.37), 0.06, bronze);
          const post = face + side * 0.34;
          rod(at(post, t, 2.63), at(post, t, 3.51), 0.04, cream);
          if (t > -35) {
            const sag = at(post, t - 2.5, 3.05);
            for (const end of [t - 5, t]) rod(at(post, end, 3.48), sag, 0.022, iron, 5);
          }
        }
      }
      for (const { hinge, mitre } of crossings.gates) {
        const leaf = util.frameBetween(hinge, mitre);
        const { length, at: local } = leaf;
        /** Place the gate timbers and rails along each leaf. */
        const beam = (y, width, height, color) =>
          parts.push({
            geometry: util.framedBox(leaf, width, height, length, 0, y, length / 2),
            color,
          });
        const tarred = 0x242a29;
        const white = 0xf6f4e5;
        beam(-0.47, 0.62, 1.18, tarred);
        beam(0.17, 0.72, 0.22, 0x85765b);
        beam(2.44, 0.78, 0.22, tarred);
        beam(2.58, 1.05, 0.09, 0x948876);
        rod(local(0, -0.5, 0), local(0, 2.67, 0), 0.26, iron);
        for (let i = 0; i <= 7; i++) {
          const along = 0.1 + (i * (length - 0.2)) / 7;
          parts.push({
            geometry: util.framedBox(
              leaf,
              0.48,
              2.14,
              i === 0 || i === 7 ? 0.2 : 0.13,
              0,
              1.31,
              along,
            ),
            color: tarred,
          });
        }
        for (const side of [-1, 1]) {
          const face = side * 0.29;
          rod(local(face, 2.35, 0.92), local(face, 0.23, length - 0.8), 0.15, tarred, 4);
          const rail = side * 0.46;
          for (const y of [2.92, 3.25, 3.61])
            rod(local(rail, y, 0.1), local(rail, y, length - 0.1), 0.032, white);
          for (let i = 0; i <= 6; i++) {
            const along = 0.1 + (i * (length - 0.2)) / 6;
            rod(local(rail, 2.6, along), local(rail, 3.61, along), 0.033, white);
          }
        }
      }
      for (const t of [11, 23, 35]) {
        const ring = new THREE.TorusGeometry(0.32, 0.085, 5, 14)
          .rotateY(frame.angle)
          .translate(...at(40.52, t, 3.12));
        parts.push({ geometry: ring, color: 0xe35c25 });
      }
    }

    /** Rounded machinery covers on the piers and a green cabin above the Richmond abutment. */
    function machinery() {
      for (const s of supports.slice(1, -1)) {
        for (const t of [-0.82, 0.82]) {
          rod(at(s - 1.14, t, deck + 0.69), at(s + 1.14, t, deck + 0.69), 0.68, 0x979fa7, 12);
          for (const dx of [-0.84, 0.84])
            rod(at(s + dx, t, deck + 0.69), at(s + dx + 0.08, t, deck + 0.69), 0.71, iron, 12);
        }
      }
      block(59, 0, deck + 1.42, 7, 5.4, 2.84, sage);
      block(59, 0, deck + 2.93, 7.85, 6.2, 0.23, green);
      for (const side of [-1, 1]) {
        for (let i = -2; i <= 2; i++)
          block(59 + i * 1.25, side * 2.72, deck + 1.7, 1.06, 0.11, 1.36, glass);
        for (const t of [-1.65, 0, 1.65])
          block(59 + side * 3.52, t, deck + 1.7, 0.11, 1.38, 1.36, glass);
      }
      rod(at(61, 1.6, deck + 3), at(61, 1.6, deck + 6.3), 0.044, cream);
      for (const t of [11, 13, 15, 17]) block(57.94, t, ground + 1.8, 0.16, 1.28, 2.1, glass);
    }

    chamberFixtures();
    machinery();
    boatRollers();
    waterside();
    ironwork();
    terrace();
    westLodge();
    chamberEdges();
    for (const side of [-1, 1]) {
      const t = side * 3.23;
      block(0, t, deck - 0.41, 130, 0.13, 0.14, sage);
      block(0, t, deck + 0.14, 130, 0.11, 0.12, ochre);
      block(0, t, deck + 0.68, 130, 0.09, 0.08, cream);
      for (let j = 0; j < 152; j++) {
        const s = -65 + (j + 0.5) * 0.85;
        for (const sign of [-1, 1])
          rod(
            at(s - 0.33, t, deck + 0.41 - sign * 0.24),
            at(s + 0.33, t, deck + 0.41 + sign * 0.24),
            0.036,
            cream,
            4,
          );
      }
      for (const s of supports) {
        block(s, t, deck + 0.69, 0.57, 0.42, 1.38, sage);
        block(s, t, deck + 1.39, 0.71, 0.57, 0.14, cream);
        if (Math.abs(s) > 40) continue;
        block(s, t, 6.25, 2.04, 0.33, 4.58, cream);
        block(s, t + side * 0.18, 6.28, 1.32, 0.09, 3.71, 0xc5c2ac);
        for (const y of [4.25, 8.25, 8.58]) block(s, t, y, 2.36, 0.62, 0.17, coping);
      }
    }
  }

  /** White posts and twin chains on the Ranelagh Drive side. */
  const walk = [
    [366, -3347],
    [239, -3462],
    [156, -3545],
  ];
  function railings() {
    const parts = [];
    for (let i = 1; i < walk.length; i++) {
      const line = util.frameBetween(walk[i - 1], walk[i]);
      const count = Math.ceil(line.length / 3);
      const at = (s, h) => line.at(-1.3, ground + h, s);
      for (let j = 0; j < count; j++) {
        const start = (line.length * j) / count;
        const end = (line.length * (j + 1)) / count;
        parts.push({
          geometry: util.rodBetween(at(start, 0), at(start, 1.12), 0.064),
          color: cream,
        });
        parts.push({
          geometry: new THREE.SphereGeometry(0.105, 6, 4).translate(...at(start, 1.17)),
          color: cream,
        });
        for (const h of [0.52, 1.02]) {
          const mid = at((start + end) / 2, h - 0.055);
          for (const s of [start, end])
            parts.push({ geometry: util.rodBetween(at(s, h), mid, 0.035, 5), color: cream });
        }
      }
    }
    return parts;
  }

  return {
    walk,
    twickenhamDetails,
    listParts: () => [...crossings.all.flatMap(crossingParts), ...railings()],
  };
})();
