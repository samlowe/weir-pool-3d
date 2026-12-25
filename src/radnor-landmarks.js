/*
 * The buildings that stand out along the reach past Strawberry Vale: the two garden
 * buildings of Radnor Gardens, and the sheds of Swan Island and the yard beside it. Their footprints are from OpenStreetMap. What
 * each was modelled on, and what was guessed, is said beside it.
 */
WeirPool.radnorLandmarks = (() => {
  /** Ids in OpenStreetMap of the buildings that are built here instead of being extruded with the ordinary ones. */
  const IDS = [
    161643291, 285220728, 285220729, 285220730, 555454165, 555454167, 952955323, 952955326,
  ];

  /**
   * Build them all.
   * @returns {THREE.Group} The buildings, with one mesh for each material.
   */
  function build() {
    const kit = WeirPool.createBuildingKit({ name: "radnor-landmarks", seed: 1845 });
    const { COLOR, surfaces, createFrame, createWall, wallsOf, clad, addPanel, addDeck } = kit;
    const { addMass, addBar, addOpening, addRailing, addParapet, addGabledRange, addBrace } = kit;
    const SCHOOL_BRICK = 0xac6243;
    const DARK = 0x23272a;
    const [CREAM, PALE_GREEN, ROLLER_DOOR] = [0xe9e2bd, 0xb9d08c, 0x6f7c74];
    const [HOARDING_BLUE, SHED_ROOF_BLUE] = [0x2f5fae, 0x56bfe6];

    /** List the corners of an upright shape with a round head on a wall, by its middle, foot, width and height. */
    function archOf(middle, foot, width, height) {
      const radius = width / 2;
      const crown = Array.from({ length: 9 }, (_, i) => {
        const angle = (i / 8) * Math.PI;
        return [
          middle + Math.cos(angle) * radius,
          foot + height - radius + Math.sin(angle) * radius,
        ];
      });
      return [[middle - radius, foot], [middle + radius, foot], ...crown];
    }

    /** Raise four slopes from one level rectangle to a smaller one above it. */
    function addTaper(frame, [low, lowY], [high, highY], color) {
      const cornersOf = ([u0, u1, v0, v1], y) =>
        [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ].map(([u, v]) => frame.at(u, y, v));
      const [foot, head] = [cornersOf(low, lowY), cornersOf(high, highY)];
      foot.forEach((corner, i) => {
        const next = (i + 1) % 4;
        const width = i % 2 ? low[3] - low[2] : low[1] - low[0];
        addPanel(
          surfaces.roof,
          [corner, foot[next], head[next], head[i]],
          [
            [0, 0],
            [width, 0],
            [width * 0.8, highY - lowY],
            [width * 0.2, highY - lowY],
          ],
          color,
        );
      });
    }

    /** Run walls round a list of [u, v] corners, taken from left to right along the front and then round the back. */
    const wallsRound = (frame, corners) =>
      corners.map((corner, i) => createWall(frame, corner, corners[(i + 1) % corners.length]));

    /** Roof a list of [u, v] corners with slopes that rise to a point. */
    function addPointedRoof(frame, corners, eaves, [u, v], top, color) {
      for (const { length, at } of wallsRound(frame, corners))
        addPanel(
          surfaces.roof,
          [at(0, eaves), at(length, eaves), frame.at(u, top, v)],
          [
            [0, 0],
            [length, 0],
            [length / 2, 3],
          ],
          color,
        );
    }

    /** Clad a whole wall from one height to another. */
    const cladStrip = (wall, [low, high], surface, color, out = 0) =>
      clad(
        wall,
        [
          [0, low],
          [wall.length, low],
          [wall.length, high],
          [0, high],
        ],
        surface,
        color,
        out,
      );

    /**
     * Hang a cusped arch between two posts, as a strip from the eaves down to a scalloped edge.
     * @param {object} wall From createWall, its ends at the posts.
     * @param {number[]} heights Of the springing, the crown of the arch and the eaves.
     */
    function addScallops(wall, [spring, crown, eaves]) {
      const steps = 12;
      const edge = Array.from({ length: steps + 1 }, (_, i) => {
        const across = Math.abs((i / steps) * 2 - 1);
        const cusp = 0.12 * Math.abs(Math.sin(across * Math.PI * 1.5));
        const rise = (crown - spring) * Math.sqrt(1 - across ** 2);
        return [(i / steps) * wall.length, spring + rise - cusp];
      });
      for (let i = 1; i <= steps; i++) {
        const [[s0, y0], [s1, y1]] = [edge[i - 1], edge[i]];
        clad(
          wall,
          [
            [s0, y0],
            [s1, y1],
            [s1, eaves],
            [s0, eaves],
          ],
          surfaces.plain,
          COLOR.white,
        );
      }
    }

    /** Build the brick garden wall behind the summerhouse, with its doorway. */
    function addGardenWall(frame) {
      const wall = createWall(frame, [-9.6, 0], [9.3, 0]);
      const [doorway, height] = [[2.6, 4], 2.7];
      for (const [span, foot] of [
        [[0, doorway[0]], -0.3],
        [[doorway[1], wall.length], -0.3],
        [doorway, 2.15],
      ])
        addBar(wall, span, [foot, height], [-0.4, 0], COLOR.brownBrick, surfaces.brick);
      addBar(wall, [0, wall.length], [height, height + 0.1], [-0.46, 0.06], COLOR.stone);
    }

    /**
     * Build the Gothick summerhouse and the garden wall that it backs on to, after a photograph in the council's management plan: a
     * white room behind an arcade of cusped arches, under a many-sided slate roof.
     */
    function addSummerhouse() {
      const frame = createFrame([-868.05, -1131.6], [4.3, 0.4]);
      const outline = [
        [-2.3, 0],
        [-3.2, -2.4],
        [-2.2, -4.3],
        [0, -5.1],
        [2.2, -4.3],
        [3.2, -2.4],
        [2.3, 0],
      ];
      const middle = -1.9;
      const eaves = 3.1;
      const scaled = (share) => outline.map(([u, v]) => [u * share, middle + (v - middle) * share]);
      addDeck(frame, scaled(1.04), 0.14, COLOR.stone);
      for (const wall of wallsRound(frame, outline).slice(0, -1)) {
        addScallops(wall, [2.1, 2.75, eaves]);
        addBar(wall, [-0.07, 0.07], [0, 2.4], [-0.07, 0.07], COLOR.white);
        addBar(wall, [0, wall.length], [eaves - 0.08, eaves + 0.04], [0, 0.14], COLOR.white);
      }
      for (const wall of wallsRound(frame, scaled(0.66)).slice(0, -1)) {
        const { length } = wall;
        cladStrip(wall, [0.1, eaves], surfaces.plain, COLOR.white);
        clad(wall, archOf(length / 2, 0.55, length * 0.5, 1.9), surfaces.plain, DARK, 0.03);
        for (const share of [0.38, 0.5, 0.62])
          addBrace(wall, [length * share, 0.55], [length * share, 2.3], COLOR.white, 0.05);
      }
      addPointedRoof(frame, scaled(1.12), eaves, [0, -1.6], 5, 0x74747a);
      addMass(frame, [-0.07, 0.07, -1.67, -1.53], [4.8, 5.7], surfaces.plain, COLOR.white);
      addGardenWall(frame);
    }

    /**
     * Build the bath house, long called the gazebo, after a photograph in the same plan: white stucco, with an arched opening between
     * corner piers that end in small pinnacles, and a low slate roof.
     */
    function addBathHouse() {
      const frame = createFrame([-862.3, -1140.6], [4.8, 3.7]);
      const outline = [
        [0, 0],
        [6.1, 0],
        [6.2, 2.4],
        [4.4, 4],
        [1.6, 3.9],
        [0.2, 2.4],
      ];
      const height = 3.3;
      const walls = wallsRound(frame, outline);
      walls.forEach((wall, i) => {
        cladStrip(wall, [-0.2, height], surfaces.render, COLOR.white);
        addBar(wall, [0, wall.length], [height - 0.2, height], [0, 0.12], COLOR.white);
        addBar(wall, [-0.22, 0.22], [0, height + 0.15], [-0.22, 0.22], COLOR.white);
        const [u, v] = outline[i];
        const base = [u - 0.24, u + 0.24, v - 0.24, v + 0.24];
        addTaper(frame, [base, height + 0.15], [[u, u, v, v], height + 0.7], COLOR.white);
      });
      const [front, , , rear] = walls;
      for (const wall of [front, rear]) {
        const middle = wall.length / 2;
        clad(wall, archOf(middle, 0, 1.6, 2.6), surfaces.plain, COLOR.offWhite, 0.04);
        clad(wall, archOf(middle, 0, 1.25, 2.4), surfaces.plain, DARK, 0.07);
      }
      addPointedRoof(frame, outline, height, [3.1, 2], height + 0.6, 0x55555b);
    }

    /** Raise a boarded shed by the map position of one corner of its gable end, the way along that end, and its sizes. */
    function addShed(corner, right, { from = 0, width, front = 0, depth, ...look }) {
      const frame = createFrame(corner, right);
      addGabledRange(frame, { from, width, front, depth, surface: surfaces.timber, ...look });
      return wallsOf(frame, [from, from + width, front, depth]);
    }

    /** Lay a rooflight on a slope, by its middle and the angle that the roof climbs at across the frame. */
    function addRooflight(frame, [u, y, v], tilt) {
      const [half, rise] = [0.7, 0.7 * Math.tan(tilt)];
      const corners = [
        [u - half, y - rise, v - 0.45],
        [u + half, y + rise, v - 0.45],
        [u + half, y + rise, v + 0.45],
        [u - half, y - rise, v + 0.45],
      ];
      addPanel(
        surfaces.plain,
        corners.map((corner) => frame.at(...corner)),
        corners.map(([across, , along]) => [across, along]),
        0x8b9a94,
      );
    }

    /** Cover a gabled shed's roof tiles with ribbed metal sheet, given the shape that the shed was raised with. */
    function addSheetRoof(
      frame,
      { from = 0, width, front = 0, depth, eaves, ridge },
      color,
      ribColor,
    ) {
      const [half, reach, verge, lift] = [width / 2, 0.57, 0.47, 0.34];
      const drop = eaves - (reach * (ridge - eaves)) / half;
      for (const side of [-1, 1]) {
        const foot = from + half + side * (half + reach);
        const strip = ([v0, v1], raised, tint) => {
          const corners = [
            [foot, drop + raised, v0],
            [from + half, ridge + raised, v0],
            [from + half, ridge + raised, v1],
            [foot, drop + raised, v1],
          ];
          addPanel(
            surfaces.plain,
            corners.map((corner) => frame.at(...corner)),
            corners.map(([u, , v]) => [u, v]),
            tint,
          );
        };
        strip([front - verge, depth + verge], lift, color);
        for (let v = front; v < depth; v += 0.9) strip([v, v + 0.1], lift + 0.025, ribColor);
      }
    }

    /** Build the white shed at the downstream end of the yard, with a bright blue roof and three rooflights. */
    function addBoatShed() {
      const frame = createFrame([-773.6, -1057.5], [-13.3, 5.6]);
      const slope = (8.2 - 5.6) / 7.2;
      for (const v of [3.4, 6.6, 9.8])
        addRooflight(frame, [10.6, 8.2 - 3.4 * slope + 0.41, v], -Math.atan(slope));
      const shape = { width: 14.4, depth: 13.2, eaves: 5.6, ridge: 8.2 };
      const { front, back, left, right } = addShed([-773.6, -1057.5], [-13.3, 5.6], {
        ...shape,
        color: COLOR.white,
        roof: SHED_ROOF_BLUE,
      });
      addSheetRoof(frame, shape, SHED_ROOF_BLUE, 0x47a9cf);
      for (const wall of [front, back])
        addBar(wall, [4.6, 9.8], [0, 4.6], [0, 0.06], HOARDING_BLUE, surfaces.timber);
      for (const s of [1.2, 11]) addOpening(front, "ribbon", [s, 3.4, 2.4, 1.1]);
      for (const wall of [left, right])
        for (const s of [1.5, 5.4, 9.3]) addOpening(wall, "ribbon", [s, 3.3, 2.6, 1.2]);
    }

    /** Fix a balcony on blue posts along a wall, the posts reaching the eaves. */
    function addBalcony(wall, floor, eaves) {
      const out = 1.3;
      const edge = [out - 0.12, out];
      const along = [0, wall.length];
      addBar(wall, along, [floor - 0.2, floor], [0, out], HOARDING_BLUE);
      addBar(wall, along, [eaves - 0.2, eaves], edge, HOARDING_BLUE);
      addBar(wall, along, [floor + 0.95, floor + 1.05], edge, HOARDING_BLUE);
      const bays = Math.round(wall.length / 2.6);
      for (let i = 0; i <= bays; i++) {
        const s = Math.min(wall.length - 0.12, (i * wall.length) / bays);
        addBar(wall, [s, s + 0.12], [0, eaves], edge, HOARDING_BLUE);
      }
    }

    /**
     * Build the biggest shed on Swan Island, whose long cream roof with rooflights covers two buildings on the map. The upstream part is
     * a pale green workshop, open at its gable end, and the rest is white with blue balconies. All are after a photograph from the air.
     */
    function addIslandSheds() {
      const [corner, along] = [
        [-774.8, -1035.5],
        [-10, 5.3],
      ];
      const shape = { eaves: 5.4, ridge: 7.6, roof: CREAM };
      const offices = addShed(corner, along, {
        ...shape,
        width: 11,
        depth: 17.3,
        color: COLOR.white,
      });
      addBalcony(offices.right, 2.9, 5.2);
      for (const wall of [offices.right, offices.front, offices.left])
        for (let s = 1.2; s + 2 < wall.length; s += 3.4)
          for (const y of [0.9, 3.5]) addOpening(wall, "casement", [s, y, 1.6, 1.1]);
      const workshop = addShed(corner, along, {
        ...shape,
        width: 11,
        front: 17.3,
        depth: 31.4,
        color: PALE_GREEN,
      });
      const { back, right } = workshop;
      addBar(back, [2.2, 8.2], [0, 4.7], [0, 0.06], DARK);
      addBar(back, [2, 8.4], [4.7, 4.95], [0, 0.14], COLOR.offWhite);
      addBar(right, [7.4, 12.6], [0, 4.3], [0, 0.06], ROLLER_DOOR);
      for (const wall of [back, right])
        for (let s = 0.3; s < wall.length; s += 0.6)
          if (wall === back ? s < 2 || s > 8.4 : s < 7.2 || s > 12.7)
            addBar(wall, [s, s + 0.07], [0, 5.2], [0, 0.035], 0x9fb77c);
      const frame = createFrame(corner, along);
      const rise = Math.atan2(shape.ridge - shape.eaves, 5.4);
      const whole = { ...shape, width: 11, depth: 31.4 };
      addSheetRoof(frame, whole, CREAM, 0xd6cfa9);
      for (let v = 6; v < 30; v += 5.2)
        for (const side of [-1, 1]) {
          const u = 5.5 + side * 2.7;
          const middle = shape.eaves + ((shape.ridge - shape.eaves) * 2.7) / 5.4 + 0.41;
          addRooflight(frame, [u, middle, v], rise * -side);
        }
    }

    /** Build the two sheds of the yard over the bridge, whose white roofs are in the aerial photograph. */
    function addYardSheds() {
      const roof = COLOR.white;
      const sheds = [
        [
          [-815.3, -1042.8],
          [-0.7, -12.9],
          { width: 12.9, depth: 18.4, eaves: 5.5, ridge: 7, color: COLOR.offWhite, roof },
        ],
        [
          [-808.5, -1022.6],
          [-0.7, -17.4],
          { width: 17.4, depth: 20.6, eaves: 4.6, ridge: 6.4, color: COLOR.concrete, roof },
        ],
      ].map((shed) => addShed(...shed));
      for (const { front, right } of sheds) {
        addOpening(front, "glazing", [front.length / 2 - 2.4, 0, 4.8, 3.6]);
        for (const s of [2, 8, 14]) addOpening(right, "ribbon", [s, 2.6, 3, 1.1]);
      }
    }

    WeirPool.addRadnorSchool(kit, { archOf, addTaper, wallsRound, cladStrip, addPointedRoof });
    addSummerhouse();
    addBathHouse();
    addBoatShed();
    addIslandSheds();
    addYardSheds();
    kit.addMeshes();
    kit.group.name = "radnor-landmarks";
    return kit.group;
  }

  return { IDS, build };
})();
