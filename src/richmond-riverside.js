/* Richmond Riverside below the bridge. Frontages, moorings and planting are estimated from river-level photographs. */
WeirPool.reachDesigns["richmond-riverside"] = (() => {
  const reach = WeirPool.reaches.find("richmond-riverside");
  if (!reach) return undefined;
  const { util, world } = WeirPool;
  const { ground } = world.LEVELS;
  const quay = [
    [922, -3092],
    [886, -3131],
    [840, -3180],
    [806, -3199],
    [792, -3204],
    [733, -3241],
    [658, -3278],
  ];
  const { walk, listParts } = WeirPool.richmondLock;
  const decks = WeirPool.richmondCrossings.all.map(({ plot }) => plot);
  const towpath = [
    [658, -3278],
    [540, -3335.7],
    [489.4, -3366.2],
    [414.9, -3423],
    [280, -3581],
    [200, -3661],
  ];
  const clear = [...quay, [677, -3326], [833, -3245], [956, -3125]];

  const cholmondeley = WeirPool.richmondCholmondeley;
  const asgillGarden = [
    [528, -3372],
    [541, -3362],
    [566, -3362],
    [575, -3398],
    [540, -3402],
  ];
  /** The open ground between Cholmondeley Walk and Asgill House, which leaves the house in view from the river. */
  const asgillOutlook = [
    [520, -3362],
    [584, -3362],
    [586, -3332],
    [530, -3354],
  ];
  const gazeboGarden = [
    [730, -3306],
    [742, -3290],
    [752, -3296],
    [740, -3312],
  ];

  /** Leave out what is built by hand, and the mapped houses that would stand in the hand-built frontage or a bridge's approach. */
  function describeBuildings(buildings) {
    const isTaken = ([x, z]) =>
      (x > 650 && util.distanceToPolyline(x, z, quay) < 48) ||
      util.pointInPolygon(x, z, clear) ||
      decks.some((outline) => util.pointInPolygon(x, z, outline));
    return buildings.filter(
      ({ id, points }) =>
        !cholmondeley.builtIds.has(id) &&
        !WeirPool.richmondBackChannel.replacedBuildings.has(id) &&
        !util.toPoints(points).some(isTaken),
    );
  }

  /** Build Richmond Riverside's frontage across the promenade a section at a time so background streaming can yield. */
  function* buildFront() {
    const kit = WeirPool.createBuildingKit({ name: "richmond-riverside", seed: 3057 });
    const { COLOR, surfaces, addMass, addBar, addOpening, addSlopedRoof, addChimney } = kit;
    const bridge = kit.createFrame([840, -3180], [46, 49]);
    const pier = kit.createFrame([840, -3180], [107, 61]);

    /** Set a white-silled sash into a wall, by the middle of it, its foot and its size. */
    function silled(wall, [middle, foot, width, height]) {
      addOpening(wall, "sash", [middle - width / 2, foot, width, height]);
      addBar(
        wall,
        [middle - width / 2 - 0.12, middle + width / 2 + 0.12],
        [foot - 0.12, foot],
        [0, 0.18],
        COLOR.white,
      );
    }

    /** Fill a window box or hanging basket with greenery and a few flowers. */
    function flowers(wall, x, y) {
      kit.addTopiary(wall.at(x, y, 0.3), 0.34, COLOR.box);
      for (const dx of [-0.2, 0.2]) kit.addTopiary(wall.at(x + dx, y, 0.52), 0.13, 0xa93752);
    }

    /** Fix the gilded ram on its white shield to the band below the top floor. */
    function ramCrest(wall) {
      const shield = [
        [4.9, 9.97],
        [5.45, 9.77],
        [6.55, 9.77],
        [7.1, 9.97],
        [7.1, 11.43],
        [4.9, 11.43],
      ];
      kit.clad(wall, shield, surfaces.render, COLOR.offWhite, 0.2);
      const body = [
        [5.6, 10.46],
        [5.5, 10.81],
        [5.73, 10.98],
        [6.35, 10.91],
        [6.48, 10.69],
        [6.37, 10.46],
      ];
      kit.clad(wall, body, surfaces.plain, COLOR.gold, 0.24);
      for (const x of [5.68, 6.29])
        addBar(wall, [x, x + 0.09], [10.2, 10.55], [0.2, 0.25], COLOR.gold);
      addBar(wall, [5.27, 5.6], [10.85, 11.15], [0.2, 0.25], COLOR.gold);
      addBar(wall, [5.29, 6.71], [10.13, 10.21], [0.2, 0.25], COLOR.gold);
    }

    /** The front to the river: red lettering over the ram, sashes, and a front door up a flight of steps. */
    function riverFront(wall) {
      for (const x of [3, 6, 9.2]) silled(wall, [x, 7, 1.35, 2.75]);
      for (const x of [6, 9.2]) silled(wall, [x, 11.15, 1.2, 1.2]);
      silled(wall, [2.2, 3.3, 1.5, 2.3]);
      addBar(wall, [0, 12], [10, 11.04], [0, 0.14], COLOR.white);
      addBar(wall, [0, 12], [6.34, 6.54], [0, 0.19], COLOR.offWhite);
      for (const x of [0.25, 7.6])
        addBar(wall, [x, x + 0.1], [6.5, 12.45], [0, 0.2], COLOR.charcoal);
      addMass(pier, [-90.05, -77.95, 14.82, 15.1], [12.45, 13.66], surfaces.render, COLOR.white);
      const fascia = kit.createWall(pier, [-90, 14.76], [-78, 14.76]);
      kit.addSign(fascia, [0.6, 12.52, 10.8, 1.08], "THE WHITE CROSS", {
        board: "#f4f1e8",
        ink: "#b51f24",
        font: "bold SIZE Georgia",
      });
      ramCrest(wall);

      addOpening(wall, "doors", [5.2, 3.16, 1.6, 2.6]);
      addBar(wall, [4.95, 7.05], [5.82, 6.06], [0, 0.34], COLOR.offWhite);
      addMass(pier, [-85, -83, 13.7, 15], [2, 3.16], surfaces.render, COLOR.white, COLOR.paving);
      kit.addRailing(
        pier,
        [
          [-83, 15],
          [-83, 13.7],
          [-85, 13.7],
        ],
        3.16,
        COLOR.black,
      );
      for (let i = 0; i < 6; i++) {
        const u = -87.1 + i * 0.35;
        const y = 2 + ((i + 1) * 1.16) / 7;
        addMass(pier, [u, u + 0.35, 13.7, 15], [2, y], surfaces.render, COLOR.paving);
      }
      kit.addBrace(
        kit.createWall(pier, [-87.1, 13.72], [-85, 13.72]),
        [0, 3.16],
        [2.1, 4.16],
        COLOR.black,
        0.08,
      );

      const bay = [
        [-82.4, 15],
        [-81.6, 14.1],
        [-79.2, 14.1],
        [-78.4, 15],
      ];
      for (let i = 0; i < 3; i++) {
        const face = kit.createWall(pier, bay[i], bay[i + 1]);
        kit.cladStrip(face, [2, 6.35], surfaces.render, COLOR.white);
        addOpening(face, "sash", [0.12, 3.3, face.length - 0.24, 2.3]);
      }
      kit.addDeck(pier, bay, 6.35, COLOR.slate);
      for (const x of [0.9, 3.6, 4.6, 7.4]) flowers(wall, x, 4.9);
    }

    /** The side to the beer garden: paired arched sashes, the brewery's black board and two white bays. */
    function terraceSide(wall) {
      for (const u of [2, 5.5, 9]) {
        silled(wall, [u, 7, 1.4, 2.75]);
        for (const x of [u - 0.64, u + 0.64]) {
          kit.clad(wall, kit.archOf(x, 11.05, 1.06, 1.75), surfaces.brick, 0x624530, 0.03);
          addOpening(wall, "sash", [x - 0.45, 11.08, 0.9, 1.46], 0.06);
        }
        silled(wall, [u, 3.5, 1.45, 2.2]);
      }
      addBar(wall, [0, wall.length], [10, 11.04], [0, 0.14], COLOR.white);
      addBar(wall, [0, wall.length], [6.34, 6.54], [0, 0.19], COLOR.offWhite);
      const board = kit.createWall(pier, [-90.22, 26], [-90.22, 15]);
      const look = { board: "#202121", ink: "#fffae7", font: "bold SIZE sans-serif" };
      kit.addSign(board, [2, 10.1, 7, 0.8], "THE WHITE CROSS", look);
      for (const x of [0.5, 9.2])
        kit.addSign(board, [x, 10.3, 1.3, 0.4], "YOUNG'S", { ...look, board: "#643933" });
    }

    /** The beer garden on its white wall upstream of the pub, with tables and parasols. */
    function beerGarden() {
      const patio = { at: (u, y, v) => pier.at(u, y + 3, v) };
      addMass(pier, [-100, -90, 9.6, 27], [-0.1, 3], surfaces.render, COLOR.white, COLOR.paving);
      addMass(pier, [-100, -90, 9.5, 9.9], [2.9, 3.1], surfaces.render, COLOR.stone);
      kit.addRailing(
        pier,
        [
          [-100, 9.7],
          [-90.1, 9.7],
          [-90.1, 15],
        ],
        3.1,
        COLOR.black,
      );
      for (const u of [-97.6, -94.4, -92]) kit.addPicnicTable(patio, [u, 11.4], COLOR.timber);
      for (const u of [-96, -92.6]) kit.addPicnicTable(patio, [u, 14.6], COLOR.timber);
      kit.addParasol(patio, [-96.5, 13], 0x1b2326);
      kit.addParasol(patio, [-92.4, 12.8], 0xe8e2d2);
      for (const u of [-99, -96, -93])
        kit.addTopiary(pier.at(u, 3.8, 20), 1.2 + (u % 2) * 0.2, COLOR.box);
    }

    /** The arched boat stores upstream of the beer garden, under a balustraded garden terrace. */
    function boatArches() {
      const front = kit.createWall(pier, [-121, 9.6], [-100, 9.6]);
      addMass(pier, [-121, -100, 9.6, 24], [-0.1, 4], surfaces.render, 0xa8976f, 0x6f8446);
      for (let i = 0; i < 10; i++) {
        const x = 1.05 + i * 2.1;
        kit.clad(front, kit.archOf(x, 0, 1.86, 3.2), surfaces.render, COLOR.stone, 0.03);
        kit.clad(front, kit.archOf(x, 0, 1.56, 3), surfaces.timber, 0x8a735a, 0.06);
        addBar(front, [x - 0.02, x + 0.02], [0, 2.9], [0.06, 0.09], COLOR.charcoal);
        addBar(front, [x - 0.78, x + 0.78], [2.16, 2.24], [0.06, 0.1], COLOR.stone);
      }
      addBar(front, [-0.1, 21.1], [3.6, 4.05], [0, 0.3], COLOR.stone);
      balustrade(-121, -100, 9.6, 4.05, 7, pier);
      for (let u = -119.5; u < -100.5; u += 2.4) {
        const size = 0.8 + ((u * 7) % 3) * 0.14;
        kit.addTopiary(pier.at(u, 4.6, 12 + ((u * 3) % 2)), size, COLOR.box);
      }
    }

    /** The tall yellow-brick house behind the garden, with its long first-floor balcony and many chimney pots. */
    function tallHouse() {
      const rect = [-108, -91, 30, 42];
      const brick = 0xa68a5c;
      addMass(pier, rect, [-0.2, 5.6], surfaces.render, COLOR.white);
      addMass(pier, rect, [5.6, 16], surfaces.brick, brick);
      addSlopedRoof(pier, rect, { eaves: 16.5, crown: 18.4, inset: 3, color: COLOR.slate });
      const { front } = kit.wallsOf(pier, rect);
      for (let i = 0; i < 9; i++) {
        const x = ((i + 0.5) * front.length) / 9;
        silled(front, [x, 6.2, 1, 2.9]);
        silled(front, [x, 10, 0.95, 2.3]);
        silled(front, [x, 13.3, 0.9, 1.7]);
        addBar(front, [x - 0.65, x + 0.65], [12.4, 12.62], [0, 0.14], COLOR.white);
        silled(front, [x, 2.8, 1, 2]);
      }
      addBar(front, [-0.2, front.length + 0.2], [15.6, 16.5], [0, 0.35], COLOR.offWhite);
      addBar(front, [0, front.length], [5.4, 5.62], [0, 1], COLOR.offWhite);
      kit.addRailing(
        pier,
        [
          [-108, 29.05],
          [-91, 29.05],
        ],
        5.62,
        0xbfd3d2,
      );
      for (const u of [-106, -99, -93])
        addChimney(pier, [u, u + 2.4, 36, 37.2], [15.6, 19.6], {
          pots: 6,
          color: brick,
          potColor: COLOR.tile,
        });
    }

    /** The narrower house behind the pub and the white-bayed villa at the far end of the terrace. */
    function backHouses() {
      for (const [from, to, inland, eaves, paint] of [
        [-91, -82, 29, 14.8, 0x8f7550],
        [-121, -110, 31, 10.4, 0xb49a6a],
      ]) {
        const rect = [from, to, inland, inland + 11];
        addMass(pier, rect, [-0.2, eaves], surfaces.brick, paint);
        addSlopedRoof(pier, rect, { eaves, crown: eaves + 2.6, inset: 3.4, color: COLOR.slate });
        const { front } = kit.wallsOf(pier, rect);
        addBar(front, [-0.2, front.length + 0.2], [eaves - 0.3, eaves], [0, 0.3], COLOR.offWhite);
        for (let i = 0; i < 3; i++) {
          const x = ((i + 0.5) * front.length) / 3;
          for (let foot = 2.8; foot < eaves - 2.4; foot += 3.4) silled(front, [x, foot, 1.1, 2.2]);
        }
        addChimney(pier, [from + 0.6, from + 1.8, inland + 5, inland + 6.2], [eaves, eaves + 4], {
          pots: 4,
          color: paint,
          potColor: COLOR.tile,
        });
      }
      for (const mid of [-118, -113]) {
        const plan = [
          [mid - 1.9, 31],
          [mid - 1.1, 29.9],
          [mid + 1.1, 29.9],
          [mid + 1.9, 31],
        ];
        for (let i = 0; i < 3; i++) {
          const face = kit.createWall(pier, plan[i], plan[i + 1]);
          kit.cladStrip(face, [-0.2, 7.2], surfaces.render, COLOR.white);
          addOpening(face, "sash", [0.2, 4.5, face.length - 0.4, 2.1]);
        }
        kit.addDeck(pier, plan, 7.2, COLOR.stone);
        kit.addRailing(pier, plan, 7.2, COLOR.white, 0.8);
      }
    }

    /** Both street elevations share the same masonry, chimney stacks and parapet. */
    function whiteCross() {
      const rect = [-90, -78, 15, 26];
      const brick = 0x8a7048;
      const { front, left, right, back } = kit.wallsOf(pier, rect);
      addMass(pier, rect, [1.95, 6.5], surfaces.render, COLOR.white);
      addMass(pier, rect, [6.5, 13.58], surfaces.brick, brick);
      addSlopedRoof(pier, rect, { eaves: 13.58, crown: 16, inset: 4.6, color: COLOR.slate });
      for (const wall of [right, back]) {
        for (const u of [2, wall.length / 2, wall.length - 2]) {
          silled(wall, [u, 7, 1.28, 2.75]);
          silled(wall, [u, 11.1, 1.2, 1.36]);
        }
        addBar(wall, [0, wall.length], [6.34, 6.54], [0, 0.19], COLOR.offWhite);
        addBar(wall, [0, wall.length], [10, 11.04], [0, 0.14], COLOR.white);
      }
      for (const u of [-87.6, -79.2])
        addChimney(pier, [u, u + 1.1, 16.6, 18.35], [13.4, 17.4], {
          pots: 3,
          color: brick,
          potColor: COLOR.tile,
        });
      addMass(pier, [-78, -74, 16, 22], [2, 5.4], surfaces.render, COLOR.white);
      riverFront(front);
      terraceSide(left);
      beerGarden();
      boatArches();
      tallHouse();
      backHouses();
    }

    /** Project the cream corner bays and lantern above the terrace nearest the bridge. */
    function cornerBays() {
      for (const u of [84.3, 92]) {
        const bay = [u - 2.8, u + 2.8, 17.7, 20.1];
        const { front, left, right } = kit.wallsOf(bridge, bay);
        addMass(bridge, bay, [2, 15.7], surfaces.render, 0xeadbb1);
        for (const wall of [front, left, right]) {
          const count = wall === front ? 3 : 1;
          for (let row = 0; row < 4; row++) {
            const y = 2 + row * 3.4;
            for (let i = 0; i < count; i++) {
              const centre = ((i + 0.5) * wall.length) / count;
              addOpening(wall, "sash", [centre - 0.64, y + 0.48, 1.28, 2.34]);
            }
            addBar(wall, [0, wall.length], [y + 3.2, y + 3.42], [0, 0.17], COLOR.offWhite);
          }
        }
        addSlopedRoof(bridge, bay, { eaves: 15.7, crown: 17.6, inset: 1, color: COLOR.slate });
      }
      const tower = [90.45, 93.55, 20, 23.1];
      addMass(bridge, tower, [15.6, 20.6], surfaces.render, 0xf1e0bb);
      for (const wall of Object.values(kit.wallsOf(bridge, tower))) {
        addOpening(wall, "arch", [0.72, 17.7, 1.66, 2.55]);
        addBar(wall, [-0.14, 3.24], [20.45, 20.73], [0, 0.22], COLOR.white);
      }
      addSlopedRoof(bridge, tower, { eaves: 20.73, crown: 21.95, inset: 1.5, color: COLOR.slate });
    }

    /** The two houses between the pub and the white hall share a tiled roofline. */
    function neighbours() {
      const buff = 0xbba37d;
      for (const [from, to, surface, paint] of [
        [-62, -52, surfaces.brick, 0x896e54],
        [-52, -41, surfaces.render, buff],
      ]) {
        const rect = [from, to, 18, 30];
        addMass(pier, rect, [1.95, 12.2], surface, paint);
        addSlopedRoof(pier, rect, { eaves: 12.2, crown: 15.2, inset: 2.8, color: COLOR.tile });
        const wall = kit.wallsOf(pier, rect).front;
        addBar(wall, [0, wall.length], [11.92, 12.12], [0, 0.19], COLOR.charcoal);
        addBar(wall, [0, 0.1], [2, 12], [0, 0.12], COLOR.charcoal);
      }
      const brick = kit.createWall(pier, [-62, 18], [-52, 18]);
      for (const u of [1.7, 5, 8.3]) {
        for (const y of [2.8, 6.05, 9.42]) {
          const door = u === 5 && y === 2.8;
          addOpening(brick, door ? "doors" : "sash", [
            u - 0.74,
            door ? 2 : y,
            1.48,
            door ? 2.92 : 2.12,
          ]);
          addBar(
            brick,
            [u - 0.87, u + 0.87],
            [y + 2.12, y + 2.32],
            [0, 0.1],
            door ? COLOR.white : COLOR.brownBrick,
          );
        }
      }
      addChimney(pier, [-52.5, -51.6, 21, 22.3], [12, 16], {
        pots: 2,
        color: COLOR.brownBrick,
        potColor: COLOR.tile,
      });

      /** Splay the side windows of the full-height bay and the smaller projecting oriel. */
      function bay(mid, half, projection, low, high) {
        const plan = [
          [mid - half, 18],
          [mid - half * 0.54, 18 - projection],
          [mid + half * 0.54, 18 - projection],
          [mid + half, 18],
        ];
        for (let i = 0; i < 3; i++) {
          const wall = kit.createWall(pier, plan[i], plan[i + 1]);
          kit.cladStrip(wall, [low, high], surfaces.render, buff);
          const width = Math.min(1.56, wall.length * 0.73);
          for (const y of [2.8, 6.05, 9.42]) {
            if (y < low) continue;
            const door = y === 2.8 && i === 1;
            addOpening(wall, door ? "doors" : "sash", [
              (wall.length - width) / 2,
              door ? 2 : y,
              width,
              door ? 2.95 : 2.1,
            ]);
            addBar(wall, [0, wall.length], [y + 2.26, y + 2.36], [0, 0.06], COLOR.stone);
          }
          addBar(wall, [0, wall.length], [high - 0.13, high], [0, 0.09], COLOR.charcoal);
        }
        kit.addDeck(pier, plan, high, COLOR.slate);
        if (low > 2) kit.addDeck(pier, plan, low, COLOR.timber);
      }
      bay(-48.9, 3, 1.38, 2, 12.2);
      bay(-43.3, 1.38, 0.83, 5.42, 11.96);
      const lower = kit.createWall(pier, [-45.9, 18], [-41, 18]);
      addOpening(lower, "casement", [0.74, 2.65, 3.38, 2.1]);
      for (const mid of [-49.66, -48.14, -43.3]) {
        const rect = [mid - 0.74, mid + 0.74, 18.12, 20.5];
        addMass(pier, rect, [12.2, 13.82], surfaces.render, COLOR.white);
        const face = kit.wallsOf(pier, rect).front;
        addOpening(face, "dormer", [0.1, 12.25, 1.28, 1.48]);
        kit.clad(
          face,
          [
            [0, 13.82],
            [1.48, 13.82],
            [0.74, 14.51],
          ],
          surfaces.render,
          COLOR.white,
        );
        for (const u of [0, 1.48]) {
          kit.addBrace(face, [u, 13.82], [0.74, 14.51], COLOR.charcoal);
          kit.addPanel(
            surfaces.roof,
            [
              face.at(u, 13.82, 0.05),
              face.at(0.74, 14.51, 0.05),
              face.at(0.74, 14.51, -2.4),
              face.at(u, 13.82, -2.4),
            ],
            [
              [0, 0],
              [1, 0],
              [1, 2.45],
              [0, 2.45],
            ],
            COLOR.tile,
          );
        }
      }
    }

    /** Four tall fanlights, a recessed upper gallery and a café on the paved apron. */
    function riversideHall() {
      const base = [-41, -20, 18, 30];
      const upper = [-41, -20, 19.6, 30];
      addMass(pier, base, [1.95, 11.4], surfaces.render, COLOR.white);
      addMass(pier, upper, [11.4, 14.6], surfaces.render, COLOR.offWhite);
      addSlopedRoof(pier, upper, { eaves: 14.6, crown: 16.5, inset: 4, color: COLOR.slate });
      const wall = kit.wallsOf(pier, base).front;
      const gallery = kit.wallsOf(pier, upper).front;
      for (const x of [4.5, 8.5, 12.5, 16.5]) {
        kit.clad(wall, kit.archOf(x, 2, 2.7, 3.49), surfaces.plain, 0x243334, 0.03);
        kit.clad(wall, kit.archOf(x, 5.96, 2.94, 4.92), surfaces.render, COLOR.stone, 0.02);
        kit.clad(wall, kit.archOf(x, 6.12, 2.56, 4.44), surfaces.plain, 0x273946, 0.04);
        for (const dx of [-0.86, 0, 0.86])
          kit.addBrace(
            wall,
            [x, 9.28],
            [x + dx, 9.28 + Math.sqrt(1.28 ** 2 - dx ** 2)],
            COLOR.white,
            0.08,
          );
        addBar(wall, [x - 1.36, x + 1.36], [9.19, 9.35], [0, 0.18], COLOR.white);
        for (const dx of [-0.61, 0.61])
          addOpening(wall, "sash", [x + dx - 0.56, 6.37, 1.12, 2.75], 0.06, 0x878d98);
      }
      for (let i = 0; i < 6; i++) {
        const x = 1.75 + 3.5 * i;
        kit.clad(gallery, kit.archOf(x, 11.5, 2.46, 2.53), surfaces.plain, 0x65717a, 0.04);
      }
      for (const x of [0.25, 2.5, 6.5, 10.5, 14.5, 18.5, 20.75]) {
        addBar(wall, [x - 0.18, x + 0.18], [5.75, 11.18], [0, 0.25], COLOR.offWhite);
        addBar(wall, [x - 0.25, x + 0.25], [10.79, 11.16], [0, 0.36], COLOR.white);
        addBar(wall, [x - 0.21, x + 0.21], [11.4, 12.35], [0, 0.4], COLOR.white);
      }
      for (const y of [5.77, 11.42, 12.46])
        addBar(wall, [0, 21], [y - 0.2, y], [0, 0.48], COLOR.white);
      kit.addRailing(
        pier,
        [
          [-41, 17.82],
          [-20, 17.82],
        ],
        11.4,
        COLOR.stone,
        0.9,
      );
      const cupola = [-31.7, -29.3, 23, 25.4];
      addMass(pier, cupola, [16, 18.45], surfaces.render, COLOR.white);
      for (const face of Object.values(kit.wallsOf(pier, cupola)))
        kit.clad(face, kit.archOf(1.2, 16.65, 1.24, 1.56), surfaces.plain, COLOR.charcoal, 0.03);
      addSlopedRoof(pier, cupola, { eaves: 18.45, crown: 19.48, inset: 1.15, color: COLOR.slate });
      addMass(pier, [-30.57, -30.43, 24.13, 24.27], [19.44, 20.26], surfaces.plain, COLOR.gold);
      const patio = { at: (u, y, v) => pier.at(u, y + 2, v) };
      kit.addParasol(patio, [-28.5, 16], 0xaf3035);
      for (const u of [-48, -44.5, -40, -36.5, -27, -23.5]) {
        addMass(patio, [u - 0.46, u + 0.46, 12.64, 13.56], [0.71, 0.8], surfaces.timber, 0xc49863);
        addMass(patio, [u - 0.09, u + 0.09, 13, 13.2], [0, 0.71], surfaces.plain, COLOR.black);
        for (const v of [12.05, 14.15]) {
          addMass(
            patio,
            [u - 0.23, u + 0.23, v - 0.23, v + 0.23],
            [0.4, 0.46],
            surfaces.plain,
            COLOR.charcoal,
          );
          for (const dx of [-0.19, 0.19])
            addMass(
              patio,
              [u + dx - 0.03, u + dx + 0.03, v - 0.04, v + 0.04],
              [0, 0.42],
              surfaces.plain,
              COLOR.black,
            );
          const back = v < 13 ? v - 0.23 : v + 0.23;
          addMass(
            patio,
            [u - 0.22, u + 0.22, back - 0.03, back + 0.03],
            [0.44, 0.91],
            surfaces.plain,
            COLOR.charcoal,
          );
        }
      }
    }

    /** Raise a louvred lantern with a ribbed lead cap and a ball finial. */
    function lantern(u, v, floor, scale) {
      const frame = { at: (x, y, z) => bridge.at(u + x * scale, floor + y * scale, v + z * scale) };
      const rect = [-1, 1, -1, 1];
      addMass(frame, rect, [-0.3, 2.55], surfaces.render, COLOR.stone);
      for (const wall of Object.values(kit.wallsOf(frame, rect))) {
        kit.clad(wall, kit.archOf(1, 0.28, 1.38, 2.04), surfaces.plain, COLOR.charcoal, 0.04);
        for (let i = 0; i < 9; i++)
          addBar(wall, [0.36, 1.64], [0.36 + i * 0.16, 0.4 + i * 0.16], [0.04, 0.09], COLOR.slate);
      }
      addMass(frame, [-1.17, 1.17, -1.17, 1.17], [2.5, 2.68], surfaces.render, COLOR.offWhite);
      const outline = [
        [1.15, 2.68],
        [0.72, 3.09],
        [0.58, 3.34],
        [0.64, 3.6],
        [0.48, 3.98],
        [0.09, 4.35],
        [0.19, 4.54],
        [0.08, 4.7],
      ];
      const point = (i, [r, h]) =>
        frame.at(r * Math.cos((i * Math.PI) / 6), h, r * Math.sin((i * Math.PI) / 6));
      for (let j = 1; j < outline.length; j++) {
        const a = outline[j - 1],
          b = outline[j];
        for (let i = 0; i < 12; i++)
          kit.addPanel(
            surfaces.plain,
            [point(i, a), point(i, b), point(i + 1, b), point(i + 1, a)],
            [
              [0, 0],
              [0, 1],
              [1, 1],
              [1, 0],
            ],
            j > 5 ? 0xd7ae53 : i % 2 ? 0x77818b : 0x65717c,
          );
      }
    }

    /** A stone balustrade with square piers and a continuous cap. */
    function balustrade(from, to, v, y, sections, frame = bridge) {
      const wall = kit.createWall(frame, [from, v], [to, v]);
      const step = wall.length / sections;
      addBar(wall, [0, wall.length], [y + 0.95, y + 1.08], [-0.17, 0.17], COLOR.offWhite);
      for (let i = 0; i <= sections; i++) {
        const x = i * step;
        addBar(wall, [x - 0.19, x + 0.19], [y, y + 1.1], [-0.2, 0.2], COLOR.stone);
        if (i === sections) break;
        for (let j = 1; j < 10; j++) {
          const at = x + (j * step) / 10;
          addBar(wall, [at - 0.063, at + 0.063], [y, y + 0.96], [-0.07, 0.07], COLOR.offWhite);
        }
      }
    }

    /** Gabled gateway between the tiled brick range and the projecting cream bays. */
    function gateway() {
      const wall = kit.createWall(bridge, [75, 18.9], [81, 18.9]);
      addMass(bridge, [75, 81, 18.9, 20.1], [2, 16.3], surfaces.render, 0xf1e3c8);
      kit.clad(
        wall,
        [
          [0, 16.3],
          [6, 16.3],
          [3, 18.3],
        ],
        surfaces.render,
        0xf1e3c8,
      );
      for (const x of [0, 6]) kit.addBrace(wall, [x, 16.3], [3, 18.3], COLOR.slate, 0.18);
      kit.clad(wall, kit.archOf(3, 2, 3, 4.14), surfaces.plain, 0x373330, 0.04);
      for (const x of [1.31, 4.69])
        addBar(wall, [x - 0.16, x + 0.16], [2, 5.1], [0, 0.34], COLOR.stone);
      for (const y of [7.15, 11.8]) {
        kit.clad(wall, kit.archOf(3, y, 1.32, 3.43), surfaces.plain, 0x485661, 0.03);
        addOpening(wall, "sash", [2.34, y, 1.32, 2.77], 0.06);
        for (const x of [1.57, 4.43]) addOpening(wall, "sash", [x - 0.35, y, 0.7, 2.4]);
        addBar(wall, [0.81, 5.19], [y - 0.13, y], [0, 0.2], COLOR.stone);
      }
      lantern(74, 24.6, 15, 0.78);
      lantern(83.6, 24.6, 18.4, 0.7);
    }

    /** The club terrace sits on four archways opening onto the lower walk. */
    function boatStore() {
      const front = kit.createWall(bridge, [94, 5], [114, 5]);
      addMass(bridge, [94, 114, 5, 15], [-0.12, 3.94], surfaces.render, COLOR.offWhite);
      for (const x of [2.5, 7.5, 12.5, 17.5]) {
        const shut = x === 7.5 || x === 12.5;
        kit.clad(front, kit.archOf(x, 0, 4.44, 3.63), surfaces.render, COLOR.stone, 0.03);
        kit.clad(
          front,
          kit.archOf(x, 0, 4.07, 3.42),
          surfaces.plain,
          shut ? 0x28483f : 0x252824,
          0.06,
        );
        if (shut) {
          addBar(front, [x - 0.04, x + 0.04], [0, 3.4], [0.06, 0.1], COLOR.charcoal);
          for (const y of [0.5, 1.93])
            addBar(front, [x - 2, x + 2], [y, y + 0.09], [0.06, 0.12], 0x456254);
        }
      }
      addBar(front, [-0.15, 20.15], [3.71, 3.96], [0, 0.31], COLOR.white);
      balustrade(94, 114, 5, 3.94, 5);
      const terrace = { at: (x, y, v) => bridge.at(x, y + 3.94, v) };
      for (const x of [96, 100, 104, 108, 112]) {
        addMass(terrace, [x - 1.54, x + 1.54, 5.38, 6], [0, 0.84], surfaces.timber, COLOR.timber);
        for (let i = -2; i <= 2; i++)
          kit.addTopiary(terrace.at(x + i * 0.58, 0.8, 5.7), 0.4, COLOR.box);
        kit.addPicnicTable(terrace, [x, 9.5], COLOR.timber);
        if (x % 8 === 0) kit.addParasol(terrace, [x, 10.7], 0xd4c8af);
      }
      for (let i = 0; i < 23; i++)
        addMass(
          bridge,
          [114, 116.4, 5 + i * 0.36, 5 + (i + 1) * 0.36],
          [-0.1, ((i + 1) * 3.94) / 23],
          surfaces.plain,
          COLOR.paving,
        );
      addMass(bridge, [114, 116.4, 13.28, 15], [-0.1, 3.94], surfaces.render, COLOR.paving);
    }

    /** Set out the window bays, stone dressings and roof along one section of the street. */
    function house(frame, start, width, inland, floors, paint, style) {
      const end = start + width;
      const eaves = 2 + floors * 3.4;
      const rect = [start, end, inland, inland + 12];
      const wall = kit.wallsOf(frame, rect).front;
      const stone = style === "stucco";
      addMass(frame, rect, [-0.2, eaves], stone ? surfaces.render : surfaces.brick, paint);
      addSlopedRoof(frame, rect, {
        eaves,
        crown: eaves + 2.8,
        inset: 2.4,
        color: style === "tile" ? COLOR.tile : COLOR.slate,
      });
      addChimney(frame, [start + 1, start + 1.8, inland + 5, inland + 7], [eaves, eaves + 4], {
        pots: 3,
        color: paint,
        potColor: COLOR.tile,
      });
      const shop = style === "shop";
      const bays = shop ? 11 : style === "tile" ? 5 : Math.round(width / 3.35);
      for (let row = 0; row < floors; row++) {
        const foot = 2 + row * 3.4;
        const glazed = shop && !row;
        if (glazed) {
          addBar(wall, [0, width], [foot, foot + 3.4], [0, 0.16], 0xe6daca);
          for (const u of [3.3, 9.4, 16, 22.6, 28.7]) {
            kit.clad(wall, kit.archOf(u, foot, 4.26, 3.18), surfaces.plain, 0x354442, 0.18);
            addOpening(wall, "glazing", [u - 1.94, foot, 3.88, 2.52], 0.21);
          }
          balustrade(start, end, inland - 0.41, foot + 3.4, 8);
        }
        for (let bay = 0; bay < bays; bay++) {
          const u = ((bay + 0.5) * width) / bays;
          if (!glazed) {
            if (shop && bay === 5 && row === 2)
              kit.clad(
                wall,
                kit.archOf(u, foot + 0.48, 1.55, 2.88),
                surfaces.plain,
                0x39414a,
                0.03,
              );
            else if (shop)
              addBar(wall, [u - 0.92, u + 0.92], [foot + 2.83, foot + 3.12], [0, 0.1], 0xbf7045);
            addOpening(wall, "sash", [u - 0.775, foot + 0.48, 1.55, 2.35], 0.05);
            addBar(wall, [u - 0.95, u + 0.95], [foot + 0.3, foot + 0.47], [0, 0.24], COLOR.white);
          }
          const dormerBay = shop ? [1, 2, 3, 7, 8, 9].includes(bay) : bay % 2 === 0;
          if (!row && dormerBay) {
            const dormer = [start + u - 0.85, start + u + 0.85, inland + 0.18, inland + 3];
            const face = kit.wallsOf(frame, dormer).front;
            addMass(frame, dormer, [eaves + 0.05, eaves + 2.18], surfaces.render, COLOR.stone);
            addOpening(face, "dormer", [0.2, eaves + 0.54, 1.3, 1.53]);
            kit.clad(
              face,
              [
                [0, eaves + 2.18],
                [1.7, eaves + 2.18],
                [0.85, eaves + 2.76],
              ],
              surfaces.render,
              COLOR.offWhite,
            );
            addSlopedRoof(frame, dormer, {
              eaves: eaves + 2.18,
              crown: eaves + 2.75,
              inset: 0.82,
              color: COLOR.slate,
            });
          }
        }
        if (stone || !row)
          addBar(wall, [0, width], [foot + 3.23, foot + 3.4], [0, 0.27], COLOR.stone);
      }
      addBar(wall, [-0.15, width + 0.15], [eaves - 0.28, eaves + 0.12], [0, 0.4], COLOR.offWhite);
      if (shop) {
        addBar(wall, [width * 0.42, width * 0.58], [4.35, 4.58], [0, 2.1], 0xb83727);
        addBar(wall, [width * 0.42, width * 0.58], [4.04, 4.36], [2, 2.12], 0xab2823);
        for (const u of [0.25, (width * 4) / 11, (width * 7) / 11, width - 0.25])
          addBar(wall, [u - 0.23, u + 0.23], [5.4, eaves], [0, 0.2], COLOR.stone);
        kit.clad(
          wall,
          [
            [11, eaves],
            [21, eaves],
            [16, eaves + 2.6],
          ],
          surfaces.render,
          COLOR.stone,
          0.23,
        );
        kit.clad(
          wall,
          [
            [12.3, eaves + 0.25],
            [19.7, eaves + 0.25],
            [16, eaves + 2.12],
          ],
          surfaces.brick,
          paint,
          0.26,
        );
        const circle = Array.from({ length: 16 }, (_, i) => {
          const angle = (i * Math.PI) / 8;
          return [16 + 0.46 * Math.cos(angle), eaves + 0.94 + 0.46 * Math.sin(angle)];
        });
        kit.clad(wall, circle, surfaces.plain, COLOR.charcoal, 0.3);
        balustrade(start + 4, end - 4, inland + 3, eaves + 2.8, 6);
        lantern(start + width / 2, inland + 5, eaves + 2.8, 1);
        const patio = { at: (u, y, v) => frame.at(u, y + 2, v) };
        for (const u of [36, 54]) {
          kit.addPicnicTable(patio, [u, 17.9], COLOR.timber);
          kit.addParasol(patio, [u, 19], 0xb2382d);
        }
      }
    }

    house(bridge, 75, 21, 20, 4, 0xeadbb1, "stucco");
    cornerBays();
    gateway();
    boatStore();
    yield;
    house(bridge, 62, 13, 21, 3, 0xab6449, "tile");
    house(bridge, 30, 32, 22, 4, 0xb16b4f, "shop");
    house(bridge, 19, 11, 23, 3, 0xe5ce9c, "stucco");
    riversideHall();
    yield;
    neighbours();
    whiteCross();
    house(pier, -139, 17, 29, 2, 0xb28e69);
    const gardens = kit.createFrame([703, -3082], [-1, -0.72]);
    house(gardens, -55, 32, 5, 4, 0x9d5440);
    house(gardens, -20, 25, 9, 3, 0xd1ac79);
    yield;

    /** Seat small groups along the grass edges and leave the cross paths and stairs open. */
    function lawnVisitors() {
      const random = util.seededRandom(1891);
      const parts = [];
      const pick = (colors) => colors[Math.floor(random() * colors.length)];
      const shirts = [0xa54339, 0xf4e2be, 0x3b536a, 0x78969f, 0x857f55, 0x34383b, 0xb4678a];
      for (const [start, end] of [
        [17, 42],
        [50, 71],
        [78, 87],
      ]) {
        for (let tier = 0; tier < 3; tier++) {
          const y = ((tier + 1) * 2) / 3;
          const v = 5 + tier * 3;
          for (
            let group = start + 0.6 + random() * 2.4;
            group < end - 2;
            group += 6 + random() * 4
          ) {
            const count = 2 + Math.floor(random() * 2);
            for (let i = 0; i < count; i++) {
              const u = group + i * 0.78;
              const angle = (i ? -1 : 1) * random() * 0.55;
              const c = Math.cos(angle),
                s = Math.sin(angle);
              const lean = random() * 0.21 - 0.12;
              const at = (x, h, z) => bridge.at(u + x * c + z * s, y + h, v + 0.09 + x * s - z * c);
              const shirt = pick(shirts);
              const legs = pick([0x303846, 0x537396, 0x6a6155]);
              const skin = pick([0xc88d6e, 0xeac2a2, 0x86553e, 0xb57751]);
              const limb = (a, b, r, color, tip = r) =>
                parts.push({ geometry: util.rodBetween(a, b, r, 6, tip), color });
              limb(at(0, 0.06, 0), at(0, 0.59, lean), 0.15, shirt, 0.2);
              const head = at(0, 0.77, lean + 0.03);
              parts.push({
                geometry: new THREE.SphereGeometry(0.115, 7, 5)
                  .scale(1, 1.21, 1)
                  .translate(...head),
                color: skin,
              });
              parts.push({
                geometry: new THREE.SphereGeometry(0.123, 7, 3, 0, 2 * Math.PI, 1.37)
                  .scale(1, 1.2, 1)
                  .translate(...head),
                color: pick([0x352a26, 0x614133, 0xb59862, 0x423a38]),
              });
              for (const side of [-1, 1]) {
                const x = side * 0.105;
                const knee = at(x * 1.3, 0.07, 0.42);
                const ankle = at(x * 1.4, -0.36, 0.53);
                limb(at(x, 0.09, 0), knee, 0.089, legs);
                limb(knee, ankle, 0.064, legs);
                limb(ankle, at(x * 1.4, -0.39, 0.69), 0.064, COLOR.charcoal);
                const elbow = at(x * 2, 0.29, 0.13);
                limb(at(x * 1.65, 0.55, lean), elbow, 0.062, shirt);
                limb(elbow, at(x, 0.18, 0.37), 0.045, skin);
              }
            }
          }
        }
      }
      const people = new THREE.Mesh(
        util.mergeParts(parts),
        new THREE.MeshStandardMaterial({ vertexColors: true }),
      );
      people.name = "richmond-lawn-visitors";
      people.castShadow = people.receiveShadow = true;
      kit.group.add(people);
    }

    /** Recess the stairs through each terrace so the railings stop at their landings. */
    function promenade(frame, from, to, stairs, tiers) {
      const top = tiers ? 14 : 10;
      addMass(frame, [from, to, top, 25], [-0.2, 2], surfaces.brick, 0x837864, COLOR.paving);
      let left = from;
      for (const right of [...stairs, to]) {
        for (let tier = 0; tier < tiers; tier++) {
          const front = 5 + tier * 3;
          const height = (2 * (tier + 1)) / tiers;
          addMass(
            frame,
            [left, right, front, front + 3],
            [-0.1, height],
            surfaces.brick,
            0x80735f,
            0x799549,
          );
          addMass(
            frame,
            [left, right, front + 1.92, front + 3],
            [height, height + 0.025],
            surfaces.plain,
            COLOR.paving,
          );
          if (right - left > 10 && tier === 0) {
            const x = left + 2;
            for (const u of [x, x + 1.55])
              addMass(
                frame,
                [u, u + 0.1, front + 1, front + 1.48],
                [height, height + 0.46],
                surfaces.plain,
                COLOR.black,
              );
            addMass(
              frame,
              [x - 0.18, x + 1.82, front + 1, front + 1.5],
              [height + 0.45, height + 0.54],
              surfaces.timber,
              COLOR.timber,
            );
            addMass(
              frame,
              [x - 0.18, x + 1.82, front + 1.44, front + 1.52],
              [height + 0.54, height + 0.95],
              surfaces.timber,
              COLOR.timber,
            );
          }
        }
        // The boat arches, the beer garden and the pub's forecourt take the place of the railing.
        const runs = frame === pier && left < -95 && right > -78 ? [[-78, right]] : [[left, right]];
        for (const [start, end] of runs)
          kit.addRailing(
            frame,
            [
              [start, top],
              [end, top],
            ],
            2,
            COLOR.black,
          );
        if (right === to) break;
        for (let step = 0; step < 12; step++) {
          const offset = tiers ? 3 * Math.floor(step / 4) + 0.48 * (step % 4) : (step * 5) / 12;
          const depth = tiers ? (step % 4 === 3 ? 1.56 : 0.48) : 5 / 12;
          addMass(
            frame,
            [right, right + 4, 5 + offset, 5 + offset + depth],
            [-0.1, (step + 1) / 6],
            surfaces.plain,
            COLOR.paving,
          );
        }
        left = right + 4;
      }
    }
    promenade(bridge, 0, 94, [10, 44, 73, 89], 3);
    yield;
    lawnVisitors();
    yield;
    promenade(pier, -119, 0, [-75, -33], 0);
    yield;
    const villas = kit.createFrame([679, -3128], [-1, -0.55]);
    for (const [i, from] of [0, 16, 36, 51, 73, 95, 112, 130].entries()) {
      const eaves = 6.5 + (i % 3);
      const front = 5 + (i % 2) * 3;
      kit.addGabledRange(villas, {
        from,
        width: 11,
        front,
        depth: front + 13,
        eaves,
        ridge: eaves + 3.7,
        surface: i % 2 ? surfaces.render : surfaces.brick,
        color: i % 2 ? 0xe0d5c3 : 0x995946,
        roof: i % 3 ? COLOR.slate : COLOR.tile,
      });
      const face = kit.createWall(villas, [from, front], [from + 11, front]);
      for (const u of [1, 4.4, 7.8]) {
        for (const y of [0.55, 3.85]) addOpening(face, "casement", [u, y, 2.2, 1.9]);
      }
      addOpening(face, "sash", [4.8, eaves + 0.1, 1.4, 1.9]);
    }
    yield;
    WeirPool.richmondLock.twickenhamDetails(kit);
    yield;
    WeirPool.richmondApproaches.build(kit);
    yield;
    cholmondeley.build(kit);
    yield;
    WeirPool.richmondBackChannel.build(kit);
    yield;
    kit.addMeshes();
    yield kit.group;
  }

  /** Tall crowns on the island, with the lower willows hanging over the moorings. */
  function trees() {
    return [
      ["willow", 620, -3232, 7, 13],
      ["shrub", 624, -3231, 4.5, 9],
      ["shrub", 617, -3233, 5, 8],
      ["willow", 556, -3271, 6, 12],
      ["shrub", 553, -3271, 4.5, 8],
      ["shrub", 559, -3270, 4, 9],
      ["willow", 799, -3103, 12, 17],
      ["oak", 783, -3113, 19, 19],
      ["ash", 768, -3127, 17, 16],
      ["willow", 753, -3138, 13, 17],
      ["oak", 736, -3146, 20, 18],
      ["willow", 717, -3161, 14, 15],
      ["oak", 841, -3196, 16, 15],
      ["ash", 854, -3184, 17, 17],
      ["oak", 865, -3173, 15, 15],
      ["ash", 785, -3221, 9, 8],
      ["oak", 797, -3262, 19, 16],
      ["cedar", 760, -3285, 22, 17],
      ["willow", 438, -3281, 12, 13],
      ["ash", 455, -3268, 17, 13],
      ["willow", 476, -3256, 13, 15],
      ["willow", 505, -3236, 11, 13],
      ["oak", 531, -3213, 18, 16],
      ["willow", 556, -3192, 12, 13],
    ].map(([species, x, z, height, breadth]) =>
      WeirPool.eelPieGreenery.grow([species, x, z, height, breadth, ground - 0.1]),
    );
  }

  /** St Helena Pier, with a sloping gangway down to the floating landing. */
  function pierParts() {
    const parts = [];
    const [gangway, landing] = WeirPool.riversideMoorings.pier;
    for (const stage of [gangway, landing]) {
      const frame = util.frameBetween(...stage.line);
      const rise = stage === gangway ? ground - 0.8 : 0;
      const pitch = Math.atan2(rise, frame.length);
      const length = Math.hypot(frame.length, rise);
      const height = (s) => 0.8 + rise * (1 - s / frame.length);
      const deck = new THREE.BoxGeometry(stage.half * 2, 0.35, length)
        .rotateX(pitch)
        .rotateY(frame.angle)
        .translate(...frame.at(0, height(frame.length / 2) - 0.175, frame.length / 2));
      parts.push({ geometry: deck, color: 0x86725b });
      if (stage === landing) {
        const hull = new THREE.BoxGeometry(stage.half * 2 + 0.1, 0.8, length)
          .rotateY(frame.angle)
          .translate(...frame.at(0, 0.2, frame.length / 2));
        parts.push({ geometry: hull, color: 0x23262b });
      }
      for (const side of [-1, 1]) {
        const at = (s, h) => frame.at(side * stage.half, height(s) + h, s);
        for (let i = 0; i <= 8; i++) {
          const s = (i * frame.length) / 8;
          if (stage === landing && i % 4 === 0) {
            parts.push({
              geometry: util.rodBetween(at(s, -1.1), at(s, 2.1), 0.17),
              color: 0x372f29,
            });
          }
          parts.push({ geometry: util.rodBetween(at(s, 0), at(s, 1), 0.055), color: 0xdedfd2 });
        }
        for (const h of [0.5, 1])
          parts.push({
            geometry: util.rodBetween(at(0, h), at(frame.length, h), 0.055),
            color: 0xdedfd2,
          });
      }
    }
    return parts;
  }

  /** Tall ashes behind the Middlesex walk. */
  function hedges() {
    const random = util.seededRandom(374);
    const plants = [];
    for (let along = 30; along < 255; along += 15) {
      const { x, z } = WeirPool.moorings.besideLine(walk, along, -10, 0.2);
      plants.push(WeirPool.eelPieGreenery.grow(["ash", x, z, 12 + random() * 5, 12]));
    }
    return plants;
  }

  /** Lay the shingle below the White Cross, sloping from the foot of the quay down into the water, with larger stones on it. */
  function shingleParts() {
    const { shingle, shingleEdge } = WeirPool.riversideMoorings;
    const edge = shingleEdge();
    const random = util.seededRandom(1780);
    const parts = [];
    for (let i = 1; i < shingle.quay.length; i++) {
      const [a, b, c, d] = [
        [shingle.quay[i - 1], 0.75],
        [shingle.quay[i], 0.75],
        [edge[i], -0.25],
        [edge[i - 1], -0.25],
      ].map(([[x, z], y]) => [x, y, z]);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3),
      );
      geometry.computeVertexNormals();
      parts.push({ geometry, color: 0x7d705c });
      for (let n = 0; n < 70; n++) {
        const [along, out] = [random(), random() * 0.8];
        const mix = (k) => {
          const near = a[k] + (b[k] - a[k]) * along;
          return near + (d[k] + (c[k] - d[k]) * along - near) * out;
        };
        parts.push({
          geometry: new THREE.IcosahedronGeometry(0.08 + random() * 0.14, 0).translate(
            mix(0),
            mix(1),
            mix(2),
          ),
          color: [0x93866f, 0x655a49, 0xa79b84][n % 3],
        });
      }
    }
    return parts;
  }

  /** Run a railed gangway from the side of each houseboat that lies near enough to the bank up to the top of it. */
  function gangwayParts() {
    const { water } = reach.map;
    const bank = water.slice(1).map((to, i) => [water[i], to]);
    return WeirPool.riversideMoorings.houseboats
      .filter((boat) => boat.isHome)
      .flatMap((boat) => {
        let nearest = { distance: Infinity };
        for (const [from, to] of bank) {
          const span = util.frameBetween(from, to);
          const reached = (boat.x - from[0]) * span.dirX + (boat.z - from[1]) * span.dirZ;
          const [x, , z] = span.at(0, 0, util.clamp(reached, 0, span.length));
          const distance = Math.hypot(x - boat.x, z - boat.z);
          if (distance < nearest.distance) nearest = { distance, x, z };
        }
        const half = (boat.beam ?? WeirPool.houseboats.BEAMS[boat.kind]) / 2;
        if (nearest.distance > half + 7) return [];
        const towards = [
          (nearest.x - boat.x) / nearest.distance,
          (nearest.z - boat.z) / nearest.distance,
        ];
        const at = (distance, y) => [
          boat.x + towards[0] * distance,
          y,
          boat.z + towards[1] * distance,
        ];
        const [foot, top] = [at(half - 0.2, 0.7), at(nearest.distance + 0.8, ground + 0.05)];
        const across = [-towards[1] * 0.45, towards[0] * 0.45];
        const beside = ([x, y, z], side, up) => [
          x + across[0] * side,
          y + up,
          z + across[1] * side,
        ];
        const rod = (from, to, radius, color) => ({
          geometry: util.rodBetween(from, to, radius),
          color,
        });
        return [
          ...[-0.6, 0, 0.6].map((side) =>
            rod(beside(foot, side, 0), beside(top, side, 0), 0.17, 0x8a765c),
          ),
          ...[-1, 1].flatMap((side) => [
            rod(beside(foot, side, 0.95), beside(top, side, 0.95), 0.04, 0xd8d8d0),
            rod(beside(foot, side, 0), beside(foot, side, 0.95), 0.04, 0xd8d8d0),
            rod(beside(top, side, 0), beside(top, side, 0.95), 0.04, 0xd8d8d0),
          ]),
        ];
      });
  }

  /** Iron lamp standards along the lower walk. */
  function lamps(line, positions, out) {
    return positions.flatMap((along) => {
      const { x, z } = WeirPool.moorings.besideLine(line, along, out, 0.2);
      const at = (height) => [x, ground + height, z];
      return [
        { geometry: util.rodBetween(at(0), at(4), 0.1), color: 0x24292b },
        { geometry: util.rodBetween(at(4), at(4.7), 0.22, 4, 0.38), color: 0xffedc4 },
        { geometry: util.rodBetween(at(4.7), at(5), 0.48, 4, 0.04), color: 0x24292b },
      ];
    });
  }

  /** Whether the Surrey edge is the towpath's earth bank, from level with the lock up to the planted bank at Asgill House. */
  const isTowpathBank = (x) => x > 285 && x <= 485;

  return {
    seed: 1812,
    pieceAt: (x) => (x > 730 ? 0 : x > 520 ? 1 : x > 315 ? 2 : 3),
    isWalledAt: (i, x, z) =>
      util.distanceToPolyline(x, z, walk) < 4 ||
      (i > reach.map.cuts.find((cut) => cut.direction === "downstream").edge &&
        !cholmondeley.isPlantedBank(x) &&
        !isTowpathBank(x)),
    isWallBuiltAt: () => false,
    isIslandWalledAt: () => false,
    isIslandWallBuiltAt: () => false,
    fitIsland: (outline) => outline,
    isLakeWalledAt: () => false,
    lakeLevel: 1.9,
    fitLake: (outline) => outline,
    isStubWalledAt: () => false,
    isBuiltUp: (x, z) => z < 0.6 * x - 3660,
    groundCuts: [],
    keepClear: [clear, asgillGarden, asgillOutlook, gazeboGarden, ...decks],
    isInTheWay: ({ x, z }) =>
      WeirPool.richmondBackChannel.isInTheWay({ x, z }) ||
      util.distanceToPolyline(x, z, towpath) < 9 ||
      util.distanceToPolyline(x, z, walk) < 8 ||
      util.distanceToPolyline(x, z, cholmondeley.walk) < 6 ||
      decks.some((outline) => util.pointInPolygon(x, z, outline)),
    describeCover: ({ area, line }) => [
      area(asgillGarden, "#63893f"),
      area(
        [
          [541, -3386],
          [556, -3378],
          [561, -3388],
          [546, -3396],
        ],
        "#c4b598",
      ),
      line(
        [
          [551, -3390],
          [562, -3412],
        ],
        "#c4b598",
        3,
        "butt",
      ),
      line(quay, "#b8ae9a", 17, "butt"),
      line(towpath.slice(2, 4), "#c7baa3", 7, "butt"),
      line(cholmondeley.walk, "#c4b598", 3.4, "butt"),
      line(
        [
          [425, -3430],
          [288, -3589],
          [208, -3669],
        ],
        "#d1c6ad",
        4,
        "butt",
      ),
      line(walk, "#b8ada0", 12, "butt"),
    ],
    describeBuildings,
    listPlants: () => [],
    listOvergrowth: () => [
      ...trees(),
      ...hedges(),
      ...cholmondeley.listPlants(),
      ...WeirPool.richmondApproaches.listPlants(),
      ...WeirPool.richmondBackChannel.listPlants(),
    ],
    moorBoats: () => [
      ...WeirPool.cruisers.moor(WeirPool.riversideMoorings.boats),
      ...WeirPool.peggyJean.moor(),
      WeirPool.houseboats.moor(WeirPool.riversideMoorings.houseboats),
    ],
    buildLandmarks: buildFront,
    listParts: () => [
      ...WeirPool.richmondBoathouses.riversideParts(),
      ...lamps(quay, [9, 29, 49, 69, 89, 109, 141, 165, 190, 215, 241], 3),
      ...lamps(cholmondeley.walk, [30, 75, 120, 165, 210], 2.4),
      ...pierParts(),
      ...shingleParts(),
      ...gangwayParts(),
      ...listParts(),
      ...WeirPool.richmondBackChannel.listParts(),
    ],
    promenade: clear,
  };
})();
