/*
 * The riverside houses on the Twickenham bank between Radnor House School and Thames Eyot, with their gardens, walls and boats. The
 * order, look and spacing are from one photograph stitched from a picture all round, taken from the Ham bank; sizes and places are from
 * OpenStreetMap where it has the house. Two of the houses are not mapped and one is mapped but its look was matched by spacing alone, as
 * is said beside each. Only the sides that the river sees are detailed.
 */
WeirPool.radnorCrossDeep = (() => {
  const { world, util, planting } = WeirPool;
  const { boxAt, rodBetween, seededRandom } = util;
  const { ground: GROUND } = world.LEVELS;

  /** Metres that the houses stand above the road, at the top of their gardens. */
  const TERRACE = 1.6;

  /** Houses mapped in this reach that are built here, by their ids in OpenStreetMap. */
  const REBUILT_IDS = [813719212, 813726267, 961403215, 961403216, 961403217, 961403218];

  /** Storeys that put an ordinary house wholly under the ground, so that it is not seen but the looks of the rest stay as they are. */
  const SUNK = { levels: -2 };

  /**
   * The gardens from upstream to downstream: at each place the foot of the lawn near the river, its top before the houses, and the back
   * of the level ground that they stand on, as [x, z], with the share of the full height that it rises to there.
   */
  const GARDENS = [
    { foot: [-750, -1366], top: [-763.5, -1368], back: [-770, -1371], rise: 0 },
    { foot: [-747, -1371.5], top: [-761, -1370.5], back: [-768.5, -1374], rise: 1 },
    { foot: [-735.8, -1394], top: [-751.5, -1390], back: [-763, -1394], rise: 1 },
    { foot: [-735, -1401], top: [-747, -1403.5], back: [-758, -1408], rise: 1 },
    { foot: [-722, -1425.5], top: [-742.5, -1422], back: [-753, -1425], rise: 1 },
    { foot: [-717.5, -1432], top: [-737, -1436], back: [-748, -1440], rise: 1 },
    { foot: [-714.5, -1441], top: [-731.5, -1452], back: [-742, -1455], rise: 1 },
    { foot: [-701, -1464], top: [-725, -1468], back: [-736, -1471.5], rise: 1 },
    { foot: [-694, -1476], top: [-719.5, -1486], back: [-731, -1489], rise: 1 },
    { foot: [-687, -1484.5], top: [-714.5, -1500], back: [-727, -1506], rise: 1 },
    { foot: [-677, -1499], top: [-710, -1512], back: [-722, -1518], rise: 1 },
    { foot: [-688, -1513], top: [-703, -1527.5], back: [-714, -1533], rise: 1 },
    { foot: [-694, -1521], top: [-700, -1531.5], back: [-711, -1537.5], rise: 0 },
  ];

  /** The ground of the frontage within this reach, where nothing that is not planted by hand grows. */
  const BUILT_OVER = [
    [-770, -1369],
    [-744.5, -1369],
    [-731, -1396],
    [-712, -1428],
    [-711, -1441],
    [-688, -1477],
    [-672.5, -1499.9],
    [-737, -1499.9],
    [-752, -1440],
    [-764, -1406],
    [-774, -1378],
  ];
  planting.buildOver(BUILT_OVER);

  /** The river's edge from the end of the overgrown stretch by the school to the brick landing, in parts, with the river on the right. */
  const EDGES = {
    besideSchool: [
      [-744.6, -1369.5],
      [-731.6, -1395.5],
    ],
    concrete: [
      [-733.3, -1397.8],
      [-728.4, -1407.2],
    ],
    lowBank: [
      [-728.4, -1407.2],
      [-719.2, -1425.1],
      [-716.3, -1425.6],
      [-712.9, -1436.6],
    ],
    scrub: [
      [-712.1, -1439.8],
      [-696.9, -1466],
    ],
    landing: [
      [-696.9, -1466],
      [-692.1, -1474.3],
    ],
    lawn: [
      [-688.9, -1479.8],
      [-685.6, -1481.6],
      [-672.5, -1500],
    ],
  };

  /** Where the rail along that lawn meets the pavilion of src/eel-pie-embankment.js. */
  const LAWN_RAIL_END = [-673.9, -1498];

  const PAINT = {
    white: 0xf3f2ec,
    cream: 0xe6e4da,
    paleGrey: 0xdfe2e0,
    frame: 0xeef2f1,
    glass: 0x4b5a63,
    darkGlass: 0x333d44,
    paleGlass: 0x93aaaf,
    conservatory: 0xa9c4c0,
    blind: 0xb9bdb8,
    brownBrick: 0x7f5d4e,
    redBrick: 0x8f6150,
    sideBrick: 0x7d6153,
    landingBrick: 0x93684f,
    redTile: 0xc4694a,
    brownTile: 0x855c4c,
    darkTile: 0x6b5149,
    greyTile: 0x8a928b,
    lead: 0x5c6163,
    lawn: 0xb6cf6c,
    rough: 0xa6b266,
    concrete: 0xbdb8a8,
    rail: 0xe4e6e1,
    timber: 0x7c6a52,
    dark: 0x2a2c2d,
  };

  /**
   * Build the houses, their gardens and their river walls into a kit that is shared with others, so that they are drawn together.
   * @param {object} kit From createBuildingKit, before its meshes are added.
   */
  function addTo(kit) {
    const { surfaces, createFrame, createWall, wallsOf, addPanel, addMass, addBar } = kit;
    const { addPatch, addSlopedRoof, addChimney, archOf, clad, cladStrip } = kit;
    const { brick, render, roof, plain, foliage } = surfaces;

    /** Frame a house that stands at the top of its garden by the two ends of its front, upstream first. */
    function frameHouse([ax, az], [bx, bz]) {
      const { at } = createFrame([ax, az], [bx - ax, bz - az]);
      return { at: (u, y, v) => at(u, y + TERRACE, v) };
    }

    /** Raise walls from under the garden to their eaves, with a flat top. */
    const addWalls = (frame, rect, eaves, surface, color, top = color) =>
      addMass(frame, rect, [-TERRACE - 0.2, eaves], surface, color, top);

    /**
     * Fix a framed window to a wall.
     * @param {object} wall From createWall.
     * @param {number[]} place Its left edge, foot, width and height in metres.
     * @param {number[]} panes How many across and up.
     * @param {{frame: number, glass: number, edge: number}} [look] Colours, and the width of the frame about the glass.
     */
    function addWindow(
      wall,
      [from, foot, width, height],
      [across, up],
      { frame = PAINT.white, glass = PAINT.glass, edge = 0.1 } = {},
    ) {
      addPatch(
        wall,
        [from - edge, foot - edge, width + edge * 2, height + edge * 2],
        plain,
        frame,
        0.06,
      );
      addPatch(wall, [from, foot, width, height], plain, glass, 0.11);
      const bar = 0.07;
      for (let i = 1; i < across; i++)
        addPatch(
          wall,
          [from + (width * i) / across - bar / 2, foot, bar, height],
          plain,
          frame,
          0.16,
        );
      for (let i = 1; i < up; i++)
        addPatch(wall, [from, foot + (height * i) / up - bar / 2, width, bar], plain, frame, 0.16);
    }

    /** Fix a window or doorway with a round head to a wall, by its middle, foot, width and height. */
    function addArch(wall, [middle, foot, width, height], frame, glass) {
      clad(wall, archOf(middle, foot, width + 0.3, height + 0.15), plain, frame, 0.06);
      clad(wall, archOf(middle, foot, width, height), plain, glass, 0.11);
    }

    /** Run a strip of plain colour along a whole wall, standing a little out from it. */
    const addBand = (wall, [low, high], color, out = 0.12) =>
      addBar(wall, [-out, wall.length + out], [low, high], [0, out], color);

    /** Raise a roof with a level ridge along the front and hipped or upright ends. */
    function addRidgedRoof(
      frame,
      [u0, u1, v0, v1],
      { eaves, ridge, hips, color, end = color, reach = 0.35 },
    ) {
      const middle = (v0 + v1) / 2;
      const [left, right] = [u0 + hips, u1 - hips];
      const rise = Math.hypot(ridge - eaves, middle - v0);
      const [outer, inner] = [
        [u0 - reach, u1 + reach],
        [left, right],
      ];
      for (const v of [v0 - reach, v1 + reach])
        addPanel(
          roof,
          [
            frame.at(outer[0], eaves, v),
            frame.at(outer[1], eaves, v),
            frame.at(inner[1], ridge, middle),
            frame.at(inner[0], ridge, middle),
          ],
          [
            [outer[0], 0],
            [outer[1], 0],
            [inner[1], rise],
            [inner[0], rise],
          ],
          color,
        );
      for (const [foot, crest] of [
        [outer[0], left],
        [outer[1], right],
      ])
        addPanel(
          hips ? roof : brick,
          [
            frame.at(foot, eaves, v0 - reach),
            frame.at(foot, eaves, v1 + reach),
            frame.at(crest, ridge, middle),
          ],
          [
            [v0, 0],
            [v1, 0],
            [middle, rise],
          ],
          end,
        );
    }

    /**
     * Stand a gable in a front, its face on the wall below and its little roof running back into the one behind.
     * @param {object} frame The house's.
     * @param {number[]} span Its [from, to] across and the depth that its face is at.
     * @param {number[]} heights Of its foot, eaves and apex.
     * @param {{surface: object, color: number, tile: number, depth: number}} look What it is made of, and how far back it runs.
     * @returns {object} Its face as a wall, for windows.
     */
    function addGable(frame, [from, to, front], [foot, eaves, apex], look) {
      const { surface, color, tile, depth } = look;
      const middle = (from + to) / 2;
      const face = createWall(frame, [from, front], [to, front]);
      clad(
        face,
        [
          [0, foot],
          [face.length, foot],
          [face.length, eaves],
          [face.length / 2, apex],
          [0, eaves],
        ],
        surface,
        color,
      );
      for (const [side, u] of [
        [-1, from],
        [1, to],
      ]) {
        const cheek = [
          [u, foot, front],
          [u, foot, front + depth],
          [u, eaves, front + depth],
          [u, eaves, front],
        ];
        addPanel(
          surface,
          cheek.map((corner) => frame.at(...corner)),
          cheek.map(([, y, v]) => [v, y]),
          color,
        );
        const slope = [
          [u + side * 0.25, eaves - 0.1, front - 0.25],
          [middle, apex + 0.08, front - 0.25],
          [middle, apex + 0.08, front + depth],
          [u + side * 0.25, eaves - 0.1, front + depth],
        ];
        addPanel(
          roof,
          slope.map((corner) => frame.at(...corner)),
          slope.map(([across, , v]) => [v, across]),
          tile,
        );
        addPanel(
          plain,
          [
            [u + side * 0.25, eaves - 0.28, front - 0.26],
            [middle, apex - 0.14, front - 0.26],
            [middle, apex + 0.1, front - 0.26],
            [u + side * 0.25, eaves - 0.06, front - 0.26],
          ].map((corner) => frame.at(...corner)),
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ],
          PAINT.white,
        );
      }
      return face;
    }

    /**
     * Glaze a box all over in tall panes between pale bars, as a conservatory is.
     * @param {object} frame The house's.
     * @param {number[]} rect Its [u0, u1, v0, v1].
     * @param {number[]} heights Of its foot and its eaves.
     * @param {{pane: number, glass: number, rails: number[], top: number}} look The width of a pane, the colours of the glass and roof,
     *   and the heights of the bars across.
     */
    function addGlassBox(frame, rect, [foot, eaves], { pane, glass, rails, top }) {
      addMass(frame, rect, [foot, eaves], plain, glass, top);
      const { front, left, right } = wallsOf(frame, rect);
      for (const wall of [front, left, right]) {
        const count = Math.max(1, Math.round(wall.length / pane));
        for (let i = 0; i <= count; i++) {
          const s = (wall.length * i) / count;
          addBar(wall, [s - 0.05, s + 0.05], [foot, eaves], [0, 0.07], PAINT.frame);
        }
        for (const y of [foot + 0.08, ...rails, eaves])
          addBar(wall, [0, wall.length], [y - 0.07, y + 0.07], [0, 0.08], PAINT.frame);
      }
    }

    /** Put up an open railing of two bars on posts along [u, v] points at a height. */
    function addRails(frame, line, y, color, height = 1) {
      line.slice(1).forEach((end, i) => {
        const wall = createWall(frame, line[i], end);
        for (const level of [height, height * 0.55])
          addBar(
            wall,
            [0, wall.length],
            [y + level - 0.035, y + level + 0.035],
            [-0.03, 0.03],
            color,
          );
        const posts = Math.max(1, Math.round(wall.length / 1.8));
        for (let post = 0; post <= posts; post++) {
          const s = (wall.length * post) / posts;
          addBar(wall, [s - 0.035, s + 0.035], [y, y + height], [-0.035, 0.035], color);
        }
      });
    }

    /** Build the low white modern house beside the school: glazed below, with a terrace, and white panels and glass above. It is not mapped. */
    function addWhiteModernHouse() {
      const frame = frameHouse([-765.2, -1370.8], [-760.8, -1378.2]);
      const [width, depth] = [8.6, 9];
      addWalls(frame, [0, width, 0, depth], 5.9, render, PAINT.white, PAINT.lead);
      const { front, left } = wallsOf(frame, [0, width, 0, depth]);
      addBand(front, [5.65, 6.05], PAINT.lead, 0.35);
      addBand(left, [5.65, 6.05], PAINT.lead, 0.35);
      addWindow(front, [0.4, 3.4, 2.2, 1.9], [2, 1], { glass: PAINT.paleGlass });
      addWindow(front, [3.5, 3.1, 1.9, 2.3], [2, 1], { glass: PAINT.darkGlass });
      addWindow(front, [6.1, 3.4, 2.2, 1.9], [3, 1], { glass: PAINT.paleGlass });
      addGlassBox(frame, [-0.6, width + 0.9, -2.2, 0.1], [0, 2.7], {
        pane: 1.05,
        glass: PAINT.paleGlass,
        rails: [2.1],
        top: PAINT.paleGrey,
      });
      addMass(frame, [-1.4, width + 1, -5, -2.2], [-1.2, 0.08], plain, PAINT.cream);
      addRails(
        frame,
        [
          [-1.4, -2.2],
          [-1.4, -5],
          [width + 1, -5],
        ],
        0.08,
        PAINT.rail,
        0.95,
      );
    }

    /** Build the long white house under red tiles, with two dark arches below a pair of gables, and a wing with a dormer. It is not mapped. */
    function addArcadeHouse() {
      const frame = frameHouse([-759.6, -1379.8], [-753.4, -1398.9]);
      const [split, width, depth] = [7, 20, 9.5];
      addWalls(frame, [0, split, 0.8, depth], 4.9, render, PAINT.white);
      addWalls(frame, [split, width, 0, depth], 4.7, render, PAINT.white);
      addRidgedRoof(frame, [0, split + 1.5, 0.8, depth], {
        eaves: 4.9,
        ridge: 8.4,
        hips: 1.2,
        color: PAINT.brownTile,
      });
      addRidgedRoof(frame, [split, width, 0, depth], {
        eaves: 4.7,
        ridge: 8.7,
        hips: 3.2,
        color: PAINT.redTile,
      });
      const dormer = addGlassBoxDormer(frame, [2, 5, 2.3], [5.9, 7.2]);
      addWindow(dormer, [0.25, 6.15, 2.5, 0.8], [3, 1]);
      const { front: wing } = wallsOf(frame, [0, split, 0.8, depth]);
      addWindow(wing, [0.5, 3, 5.9, 1.4], [6, 1], { glass: PAINT.paleGlass });
      addWindow(wing, [0.8, 0.3, 5.4, 2.1], [5, 1], { glass: PAINT.paleGlass });
      for (const [from, to] of [
        [7.4, 10.8],
        [12, 15.4],
      ]) {
        const face = addGable(frame, [from, to, -0.5], [-0.5, 4.8, 6.6], {
          surface: render,
          color: PAINT.white,
          tile: PAINT.redTile,
          depth: 4,
        });
        addWindow(face, [0.8, 3.5, 1.8, 1.3], [2, 1]);
        addArch(face, [1.7, 0, 2.1, 2.7], PAINT.cream, PAINT.dark);
      }
      const roundGable = createWall(frame, [16.6, -0.3], [19.8, -0.3]);
      clad(roundGable, archOf(1.6, -0.5, 3.2, 6.8), render, PAINT.white);
      addMass(frame, [16.6, 19.8, -0.29, 1], [-0.5, 4.6], render, PAINT.white);
      addWindow(roundGable, [1, 3.4, 1.2, 1.5], [2, 1]);
      addWindow(roundGable, [0.7, 0.2, 1.8, 2.1], [2, 1]);
      addChimney(frame, [6.6, 7.5, 4.4, 5.4], [6.5, 9.6], {
        pots: 2,
        color: PAINT.brownBrick,
        potColor: PAINT.redTile,
      });
    }

    /** Stand a flat-topped white dormer on a roof, and return its face as a wall. */
    function addGlassBoxDormer(frame, [from, to, front], [foot, top]) {
      addMass(frame, [from, to, front, front + 2.6], [foot, top], plain, PAINT.white, PAINT.lead);
      return createWall(frame, [from, front], [to, front]);
    }

    /**
     * Build the white house under grey tiles with a conservatory. It has the only outline mapped here of its width, but that this is the
     * one it belongs to is judged from spacing.
     */
    function addGreyRoofedHouse() {
      const frame = frameHouse([-752, -1402.8], [-749.4, -1416.9]);
      const [width, depth] = [14, 11.2];
      addWalls(frame, [0, width, 0.6, depth], 5.1, render, PAINT.white);
      addRidgedRoof(frame, [0, width, 0.6, depth], {
        eaves: 5.1,
        ridge: 7.8,
        hips: 4,
        color: PAINT.greyTile,
        reach: 0.55,
      });
      const { front } = wallsOf(frame, [0, width, 0.6, depth]);
      for (const [from, across] of [
        [0.8, 3],
        [5, 4],
        [10.2, 3],
      ])
        addWindow(front, [from, 3.2, across * 0.85, 1.3], [across, 1]);
      addGlassBox(frame, [-1.6, 8.6, -2.6, 0.6], [0, 2.7], {
        pane: 0.9,
        glass: PAINT.conservatory,
        rails: [2],
        top: 0xc6d6d2,
      });
      addWindow(front, [9.6, 0.2, 3.4, 2.1], [4, 1]);
      const wall = createWall(frame, [-1, -9], [7, -9]);
      addBar(wall, [0, wall.length], [-TERRACE, 0], [-0.25, 0], PAINT.concrete, render);
    }

    /** Build the small white house: a plain block beside a gabled part with a tall white chimney. It is not mapped. */
    function addSmallWhiteHouse() {
      const frame = frameHouse([-747, -1420.4], [-743.6, -1428.9]);
      addWalls(frame, [0, 4, 0, 8], 4.7, render, PAINT.white);
      addRidgedRoof(frame, [0, 4, 0, 8], {
        eaves: 4.7,
        ridge: 6.5,
        hips: 1.9,
        color: PAINT.greyTile,
      });
      addWalls(frame, [4, 9.1, 1.6, 8.5], 4.6, render, PAINT.white);
      addRidgedRoof(frame, [3.6, 9.1, 1.6, 8.5], {
        eaves: 4.6,
        ridge: 7.3,
        hips: 1,
        color: PAINT.brownTile,
      });
      const block = createWall(frame, [0, 0], [4, 0]);
      for (const foot of [0.4, 3]) addWindow(block, [1.1, foot, 1.9, 1.2], [2, 1]);
      const range = createWall(frame, [4, 1.6], [9.1, 1.6]);
      addWindow(range, [1.6, 2.9, 2.6, 1.2], [3, 1]);
      addWindow(range, [0.7, 0.1, 3.6, 2.1], [4, 1], { glass: PAINT.darkGlass });
      addBar(range, [0, range.length], [2.3, 2.5], [0, 1.1], PAINT.lead);
      const look = { color: PAINT.white, potColor: PAINT.redTile, surface: render };
      addChimney(frame, [4.3, 5.3, 3, 3.9], [4, 8.9], { pots: 2, ...look });
      addChimney(frame, [0.3, 1, 5, 6], [4, 8], { pots: 2, ...look, color: PAINT.brownBrick });
    }

    /**
     * Build one of the two brick houses with steep tiled roofs: brick to the first floor, then slopes on all sides with brick dormers in
     * them, about a middle part that stands forward for its whole height.
     * @param {object} frame The house's.
     * @param {number} width Metres across its front.
     * @param {{isGabled: boolean, bay: string}} look Whether the middle ends in a gable instead of a hipped top, and the side that its white
     *   bay is on.
     */
    function addTileHungHouse(frame, width, { isGabled }) {
      const depth = 10.5;
      const middle = width / 2;
      const eaves = 4.9;
      addWalls(frame, [0, width, 0, depth], eaves, brick, PAINT.brownBrick);
      addSlopedRoof(frame, [0, width, 0, depth], {
        eaves,
        crown: 9,
        inset: 2.1,
        color: PAINT.darkTile,
      });
      const { front } = wallsOf(frame, [0, width, 0, depth]);
      const centre = [middle - 2.1, middle + 2.1, -0.6];
      const look = {
        surface: brick,
        color: PAINT.brownBrick,
        tile: PAINT.darkTile,
        depth: 4,
      };
      const face = isGabled
        ? addGable(frame, centre, [-0.5, 7.4, 9.7], look)
        : createWall(frame, [centre[0], centre[2]], [centre[1], centre[2]]);
      if (!isGabled) {
        const rect = [centre[0], centre[1], centre[2], 4];
        addMass(frame, rect, [-0.5, 8.6], brick, PAINT.brownBrick, PAINT.darkTile);
        addSlopedRoof(frame, rect, { eaves: 8.6, crown: 9.5, inset: 1.6, color: PAINT.darkTile });
      }
      addWindow(face, isGabled ? [1.1, 5.9, 2, 1.2] : [0.95, 5.8, 2.3, 2.1], [3, 2]);
      addWindow(face, [1.1, 3.1, 2, 1.2], [3, 1]);
      addWindow(face, [1, 0.5, 2.2, 1.4], [3, 1]);
      for (const from of [1, width - 3.3]) {
        const dormer = addTileDormer(frame, [from + 0.2, from + 2.1], [5.4, 7.5]);
        addWindow(dormer, [0.25, 6, 1.4, 1.1], [2, 1]);
        addWindow(front, [from, 3, 2.3, 1.25], [3, 1]);
      }
      addWhiteBay(frame, [0.6, 3.6]);
      addWindow(front, [width - 3.4, 0.4, 2.4, 1.6], [3, 1]);
      addChimney(
        frame,
        [isGabled ? width - 1 : 0.1, isGabled ? width - 0.1 : 1, 4, 5.4],
        [4, 10.6],
        {
          pots: 2,
          color: PAINT.brownBrick,
          potColor: PAINT.redTile,
        },
      );
    }

    /** Stand a brick dormer with a sloping top on a steep roof, and return its face as a wall. */
    function addTileDormer(frame, [from, to], [foot, top]) {
      const front = 0.35;
      addMass(frame, [from, to, front, 2.6], [foot, top], brick, PAINT.brownBrick, PAINT.darkTile);
      const lip = createWall(frame, [from, front], [to, front]);
      addBar(lip, [-0.15, lip.length + 0.15], [top - 0.05, top + 0.12], [-2, 0.2], PAINT.darkTile);
      return lip;
    }

    /** Build a white ground-floor bay with dark windows out from a front. */
    function addWhiteBay(frame, [from, to]) {
      const rect = [from, to, -1.3, 0];
      addMass(frame, rect, [-0.8, 2.35], plain, PAINT.white, PAINT.lead);
      const { front } = wallsOf(frame, rect);
      addWindow(front, [0.25, 0.8, to - from - 0.5, 1.2], [4, 1], { glass: PAINT.darkGlass });
    }

    /** Build the two brick houses. The one downstream is mapped, and the other has its shape but for the top of its middle. */
    function addTileHungHouses() {
      addTileHungHouse(frameHouse([-742.4, -1432.6], [-738.8, -1444.4]), 12.3, { isGabled: false });
      addTileHungHouse(frameHouse([-736.6, -1449.9], [-734.1, -1462.6]), 12.9, { isGabled: true });
    }

    /**
     * Build the pair of tall pale modern houses, glazed on every floor between a middle wall and two ends that stand above the roof, with
     * a bowed tower of glass and white steel out from the middle, which is on the map.
     */
    function addGlassTowerHouses() {
      const frame = frameHouse([-730.5, -1463.9], [-726.9, -1474.6]);
      const [width, depth, height, middle] = [11.3, 14, 9.7, 5.65];
      const rect = [0, width, 0, depth];
      addWalls(frame, rect, height, brick, PAINT.sideBrick, PAINT.lead);
      const { front } = wallsOf(frame, rect);
      cladStrip(front, [-TERRACE, height], render, PAINT.paleGrey, 0.03);
      for (const s of [0.18, middle, width - 0.18])
        addBar(front, [s - 0.18, s + 0.18], [-TERRACE, height + 0.75], [-1.2, 0.5], PAINT.paleGrey);
      for (const y of [2.55, 5.1, 7.5])
        addBar(front, [0, width], [y - 0.12, y + 0.12], [0, 0.55], PAINT.white);
      addBar(front, [0, width], [height - 0.15, height + 0.2], [0, 0.4], PAINT.white);
      for (const side of [0, 1]) {
        const at = (from, across) => (side ? width - from - across : from);
        addWindow(front, [at(0.6, 4.7), 7.75, 4.7, 1.5], [6, 1], { glass: PAINT.paleGlass });
        addWindow(front, [at(0.9, 1.4), 5.6, 1.4, 1.4], [2, 1]);
        addWindow(front, [at(2.9, 2.3), 5.35, 2.3, 1.95], [3, 1], { glass: PAINT.paleGlass });
        addWindow(front, [at(0.5, 2.6), 2.85, 2.6, 1.95], [3, 2], { glass: PAINT.glass });
        addWindow(front, [at(0.5, 2.6), 0.1, 2.6, 2.2], [3, 2], { glass: PAINT.glass });
      }
      addRails(
        frame,
        [
          [0.4, -0.5],
          [width - 0.4, -0.5],
        ],
        7.6,
        PAINT.rail,
        0.7,
      );
      addGlassTower(frame, middle);
    }

    /** Build the bowed tower of white steel and pale glass, as five faces, with a taller post on its downstream side. */
    function addGlassTower(frame, middle) {
      const [foot, top] = [-1, 6.1];
      const plan = [
        [-2.5, 0],
        [-2.2, -1.5],
        [-0.9, -2.5],
        [0.9, -2.5],
        [2.2, -1.5],
        [2.5, 0],
      ].map(([u, v]) => [middle + u, v]);
      plan.slice(1).forEach((end, i) => {
        const wall = createWall(frame, plan[i], end);
        cladStrip(wall, [foot, top], plain, i % 2 ? PAINT.paleGlass : 0xaebfc3);
        const panes = wall.length > 1.7 ? 2 : 1;
        for (let pane = 0; pane <= panes; pane++) {
          const s = (wall.length * pane) / panes;
          addBar(wall, [s - 0.06, s + 0.06], [foot, top + 0.2], [-0.04, 0.09], PAINT.frame);
        }
        for (const y of [0, 1.25, 2.55, 3.8, 5.1, top])
          addBar(wall, [0, wall.length], [y - 0.06, y + 0.06], [0, 0.1], PAINT.frame);
      });
      kit.addDeck(frame, plan, top + 0.05, PAINT.paleGrey);
      const post = createWall(frame, [middle + 2.35, -2.8], [middle + 2.65, -2.8]);
      addBar(post, [0, 0.3], [-TERRACE, top + 0.6], [0, 0.3], PAINT.frame);
    }

    /** Build one of the tall brick pair's canted white bays, from its left end across the front, with windows on three floors. */
    function addStackedBay(frame, [from, to]) {
      const [foot, top, out, cant] = [2.7, 9.9, 1.15, 0.85];
      const plan = [
        [from, 0],
        [from + cant, -out],
        [to - cant, -out],
        [to, 0],
      ];
      plan.slice(1).forEach((end, i) => {
        const wall = createWall(frame, plan[i], end);
        cladStrip(wall, [foot, top], plain, PAINT.white);
        const isFront = i === 1;
        const margin = isFront ? 0.14 : 0.2;
        for (const y of [3.35, 5.75, 8.1])
          addWindow(
            wall,
            [margin, y, wall.length - margin * 2, y > 8 ? 1.25 : 1.6],
            isFront ? [2, 2] : [1, 2],
            { edge: 0.04 },
          );
        for (const y of [5.3, 7.7, top])
          addBar(wall, [0, wall.length], [y - 0.09, y + 0.09], [0, 0.12], PAINT.cream);
      });
      kit.addDeck(frame, plan, top + 0.05, PAINT.lead);
    }

    /** Build the pair of tall brick houses, whose two stacks of white bays are on the map, over a white ground floor with arched openings. */
    function addBayedHouses() {
      const frame = frameHouse([-728.1, -1479.3], [-724.1, -1489.5]);
      const [width, depth, height] = [11, 9, 10.6];
      const rect = [0, width, 0, depth];
      addWalls(frame, rect, height, brick, PAINT.redBrick, PAINT.lead);
      const { front } = wallsOf(frame, rect);
      addBand(front, [height - 0.12, height + 0.12], PAINT.cream, 0.1);
      const lower = [-0.05, width + 0.05, -1.25, 0];
      addMass(frame, lower, [-TERRACE, 2.55], render, PAINT.white, PAINT.lead);
      const { front: ground } = wallsOf(frame, lower);
      addBand(ground, [2.45, 2.65], PAINT.cream, 0.12);
      for (const s of [0.6, 1.9, 3.2]) addWindow(ground, [s, 0.2, 0.95, 1.8], [1, 2]);
      addWindow(ground, [4.5, 0, 1, 2.1], [2, 3], { glass: PAINT.darkGlass });
      addArch(ground, [6.9, 0, 1.3, 2.1], PAINT.cream, PAINT.darkGlass);
      addArch(ground, [9.5, 0.5, 1.6, 1.6], PAINT.cream, PAINT.glass);
      addRails(
        frame,
        [
          [0.1, -1.15],
          [width - 0.1, -1.15],
        ],
        2.6,
        0x3b3f40,
        0.9,
      );
      for (const span of [
        [0.35, 3.75],
        [7.25, 10.65],
      ])
        addStackedBay(frame, span);
      for (const from of [4.15, 5.75]) {
        addWindow(front, [from, 2.75, 1.1, 2], [2, 2], { glass: PAINT.darkGlass });
        addWindow(front, [from + 0.15, 6, 0.8, 1.2], [1, 2]);
        addWindow(front, [from + 0.15, 8.3, 0.8, 1], [1, 2]);
      }
      const look = { pots: 3, color: PAINT.redBrick, potColor: PAINT.redTile };
      for (const u of [0, width - 0.75])
        addChimney(frame, [u, u + 0.75, 3, 4.8], [height, height + 1.7], look);
    }

    /** Give a front of Cross Deep its tall sashes, each with a white surround and a pale sill. */
    function addSashes(wall, middles, foot, [width, height], up) {
      for (const middle of middles) {
        addWindow(wall, [middle - width / 2, foot, width, height], [2, up], { edge: 0.17 });
        addPatch(
          wall,
          [middle - width / 2 - 0.25, foot - 0.32, width + 0.5, 0.15],
          plain,
          PAINT.cream,
          0.12,
        );
      }
    }

    /** Build one of Cross Deep's two-storey wings with its bowed end, whose [u, v] plan is from the map, and sashes beside that at metres along it. */
    function addCrossDeepWing(frame, rect, bow, middles) {
      const eaves = 8.1;
      addWalls(frame, rect, eaves, brick, PAINT.redBrick, PAINT.lead);
      const { front, left, right } = wallsOf(frame, rect);
      for (const wall of [front, left, right])
        addBar(wall, [-0.08, wall.length + 0.08], [7.55, 7.75], [0, 0.12], PAINT.cream);
      const [foot, sash, upper] = [0.5, [0.95, 2.1], [0.95, 1.9]];
      for (const [wall, at] of [
        [front, middles],
        [left, [2, 5.6]],
        [right, [2, 5.6]],
      ]) {
        addSashes(wall, at, foot, sash, 3);
        addSashes(wall, at, 4.3, upper, 3);
      }
      bow.slice(1).forEach((end, i) => {
        const wall = createWall(frame, bow[i], end);
        cladStrip(wall, [-TERRACE, eaves], brick, PAINT.redBrick);
        addBar(wall, [0, wall.length], [7.55, 7.75], [0, 0.12], PAINT.cream);
        if (wall.length < 1.3) return;
        addSashes(wall, [wall.length / 2], foot, sash, 3);
        addSashes(wall, [wall.length / 2], 4.3, upper, 3);
      });
      kit.addDeck(frame, bow, eaves, PAINT.lead);
    }

    /**
     * Build Cross Deep: a Georgian brick block of five bays and three floors behind a parapet, with its white doorway and a chimney at
     * each end, between lower wings with a bow each, all to its mapped outline.
     */
    function addCrossDeep() {
      const frame = frameHouse([-721.4, -1505.5], [-716.4, -1515.4]);
      const [width, depth, height] = [11.1, 10, 9.6];
      const rect = [0, width, 0, depth];
      addWalls(frame, rect, height, brick, PAINT.brownBrick, PAINT.lead);
      addSlopedRoof(frame, [0.5, width - 0.5, 0.6, depth - 0.5], {
        eaves: height - 0.4,
        crown: height + 1.5,
        inset: 3,
        color: PAINT.darkTile,
      });
      const { front } = wallsOf(frame, rect);
      addBand(front, [height - 0.12, height + 0.06], PAINT.cream, 0.12);
      addBand(front, [8.65, 8.8], PAINT.brownBrick, 0.08);
      const bays = [0, 1, 2, 3, 4].map((bay) => 1.25 + bay * 2.15);
      addSashes(front, bays, 6.8, [1.05, 1.35], 2);
      addSashes(front, bays, 3.55, [1.05, 2.3], 3);
      addSashes(
        front,
        bays.filter((_, bay) => bay !== 2),
        0.6,
        [1.05, 1.9],
        3,
      );
      const [, , door] = bays;
      addPatch(front, [door - 0.95, 0, 1.9, 2.75], plain, PAINT.white, 0.08);
      addBar(front, [door - 1.15, door + 1.15], [2.75, 3.05], [0, 0.45], PAINT.white);
      addPatch(front, [door - 0.5, 0.05, 1, 2.3], plain, PAINT.glass, 0.13);
      for (const s of [door - 0.85, door + 0.65])
        addBar(front, [s, s + 0.2], [0, 2.75], [0.08, 0.35], PAINT.white);
      addMass(frame, [door - 1.3, door + 1.3, -1.2, 0], [-0.5, 0.05], plain, PAINT.concrete);
      const look = { pots: 3, color: PAINT.brownBrick, potColor: PAINT.redTile };
      for (const u of [-0.1, width - 0.8])
        addChimney(frame, [u, u + 0.9, 3.2, 5], [height - 1, height + 2.4], look);
      addCrossDeepWing(
        frame,
        [-12.1, -0.1, 0.6, 8.4],
        [
          [-6.1, 0.6],
          [-5.6, -0.9],
          [-3.9, -1.9],
          [-2.1, -1.7],
          [-0.6, -0.5],
          [-0.1, 0.6],
        ],
        [1.5, 4.3],
      );
      addCrossDeepWing(
        frame,
        [width + 0.1, width + 16.2, 0.6, 8.4],
        [
          [width + 0.1, 0.6],
          [width + 0.8, -0.8],
          [width + 2.4, -1.8],
          [width + 4.1, -1.6],
          [width + 5.4, -0.4],
          [width + 5.9, 0.6],
        ],
        [7.8, 10.6, 13.6],
      );
    }

    /** Slope the lawns up from the river to the level ground that the houses stand on, and close them at the back. */
    function addGardens() {
      const heightAt = (rise) => GROUND + TERRACE * rise;
      const rows = GARDENS.map(({ foot, top, back, rise }) => [
        [foot[0], GROUND - 0.02, foot[1]],
        [top[0], heightAt(rise) + 0.02, top[1]],
        [back[0], heightAt(rise) + 0.02, back[1]],
        [back[0], GROUND - 0.1, back[1]],
      ]);
      rows.slice(1).forEach((row, i) => {
        const color = i > 7 ? PAINT.lawn : PAINT.rough;
        row.slice(1).forEach((corner, j) => {
          const quad = [rows[i][j], row[j], corner, rows[i][j + 1]].map((point) => point.slice());
          for (const [a, b, c] of [
            [0, 1, 2],
            [0, 2, 3],
          ]) {
            const triangle = [quad[a], quad[c], quad[b]];
            addPanel(
              foliage,
              triangle,
              triangle.map(([x, , z]) => [x * 2.3, z * 2.3]),
              color,
            );
          }
        });
      });
      const crest = [
        [
          [-759.4, -1400.3],
          [-752.8, -1402.4],
        ],
        [
          [-752, -1417.4],
          [-749, -1420],
        ],
        [
          [-744.4, -1429.4],
          [-743, -1432.3],
        ],
        [
          [-739.6, -1444.9],
          [-737.6, -1449.5],
        ],
        [
          [-735, -1462.8],
          [-732, -1463.8],
        ],
        [
          [-728.6, -1475.2],
          [-729.4, -1478.8],
        ],
        [
          [-725.4, -1489.8],
          [-727, -1494.2],
        ],
      ];
      for (const [from, to] of crest) {
        const frame = frameHouse(from, to);
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const wall = createWall(frame, [0, 0.5], [length, 0.5]);
        addBar(wall, [0, length], [-TERRACE, 2], [-0.24, 0], PAINT.redBrick, brick);
      }
    }

    /** Treat a stretch of the river's edge as a wall whose outside is the river, from its two ends with the river on the right. */
    const riverWall = ([ax, az], [bx, bz]) => {
      const frame = createFrame([ax, az], [bx - ax, bz - az]);
      return createWall(frame, [0, 0], [Math.hypot(bx - ax, bz - az), 0]);
    };

    /** Face the river's edge with pale concrete, and with the red brick landing that has a gap at the head of the mapped gangway. */
    function addRiverWalls() {
      const concrete = riverWall(...EDGES.concrete);
      addBar(concrete, [0, concrete.length], [-3.2, 0.12], [-0.3, 0.14], PAINT.concrete, render);
      const landing = riverWall(...EDGES.landing);
      const [gate, width] = [0.75, 1.6];
      addBar(landing, [0, landing.length], [-2.2, 0.12], [-0.3, 0.16], PAINT.landingBrick, brick);
      for (const span of [
        [0, gate],
        [gate + width, landing.length],
      ]) {
        addBar(landing, span, [0.12, 1.15], [-0.25, 0.1], PAINT.landingBrick, brick);
        addBar(landing, span, [1.15, 1.27], [-0.3, 0.15], PAINT.concrete);
      }
      for (const s of [gate - 0.3, gate + width + 0.25, landing.length - 0.25])
        addBar(landing, [s - 0.25, s + 0.25], [0.1, 1.6], [-0.33, 0.18], PAINT.landingBrick, brick);
      addBar(
        landing,
        [gate + width + 0.4, landing.length - 0.4],
        [-0.4, 0.05],
        [-3.5, 0],
        PAINT.concrete,
      );
    }

    /** Fence the long lawn before Cross Deep: a white rail on the river wall as far as the pavilion, and dark railings across the grass. */
    function addLawnFences() {
      const flat = createFrame([0, 0], [1, 0]);
      const onMap = ([x, z]) => [x, -z];
      addRails(
        flat,
        [...EDGES.lawn.slice(0, -1), LAWN_RAIL_END].map(([x, z]) => onMap([x - 0.45, z - 0.2])),
        0.05,
        PAINT.rail,
        0.85,
      );
      const across = [
        [-705.5, -1489],
        [-698.5, -1503.5],
      ].map(onMap);
      addRails(flat, across, 0.75, 0x4a5552, 1.05);
    }

    addWhiteModernHouse();
    addArcadeHouse();
    addGreyRoofedHouse();
    addSmallWhiteHouse();
    addTileHungHouses();
    addGlassTowerHouses();
    addBayedHouses();
    addCrossDeep();
    addGardens();
    addRiverWalls();
    addLawnFences();
  }

  /** Find the height of the garden at the top of its slope, as metres above the river. */
  const HOUSE_LEVEL = GROUND + TERRACE;

  /** The trees and large shrubs that stand out in the photograph, as kind, [x, z], height, breadth, foot and colour. */
  function listTrees() {
    const TINT = {
      cypress: [0.32, 0.36, 0.13],
      evergreen: [0.3, 0.34, 0.17],
      sallow: [0.165, 0.6, 0.45],
      leaf: [0.24, 0.4, 0.31],
      olive: [0.2, 0.32, 0.29],
    };
    return [
      ["poplar", -741.5, -1418.6, 12.2, 11, HOUSE_LEVEL - 0.5, TINT.cypress],
      ["poplar", -740.6, -1431.2, 8.6, 7.5, HOUSE_LEVEL - 0.5, TINT.cypress],
      ["poplar", -735.6, -1447.3, 9.4, 7.5, HOUSE_LEVEL - 0.5, TINT.cypress],
      ["ash", -743, -1447, 12, 6.5, HOUSE_LEVEL, TINT.leaf],
      ["pine", -753.5, -1431, 13.5, 7, GROUND, TINT.evergreen],
      ["oak", -727.4, -1491.8, 22, 25, HOUSE_LEVEL, TINT.leaf],
      ["willow", -720.8, -1423.4, 5.4, 6, GROUND - 0.6, TINT.sallow],
      ["ash", -723, -1450.5, 4.8, 4.2, GROUND + 0.6, TINT.olive],
      ["ash", -711.5, -1472.5, 4.4, 3.4, GROUND + 0.6, TINT.evergreen],
      ["ash", -700.5, -1518.5, 8.5, 7.5, GROUND + 1, TINT.olive],
      ["oak", -695.5, -1526.5, 9.5, 9, GROUND, TINT.evergreen],
      ["ash", -703, -1482.5, 5.2, 4.6, GROUND + 0.4, TINT.olive],
    ].map(([species, x, z, height, breadth, y, tint]) => ({
      species,
      x,
      z,
      height,
      breadth,
      y,
      tint,
      staysGreen: true,
    }));
  }

  /** The planting along the river and up the gardens, in rows that each follow a line with the river on its right. */
  const ROWS = [
    [EDGES.besideSchool, { every: 0.9, aside: [-1.6, 0.4], foot: [1.7, 2.5], height: [1, 1.8] }],
    [EDGES.lowBank, { every: 0.55, aside: [-1.8, 0.3], foot: [1.3, 2.4], height: [1.1, 2] }],
    [EDGES.scrub, { every: 0.3, aside: [-2.4, 0.35], foot: [1, 2.5], height: [1.2, 2.6] }],
    [EDGES.scrub, { every: 0.6, aside: [-0, 0.45], foot: [0.3, 1], height: [0.9, 1.4] }],
    [EDGES.scrub, { every: 0.5, aside: [-11, -3], foot: [2.7, 3.2], height: [1.2, 2.8] }],
    [EDGES.lowBank, { every: 0.8, aside: [-13, -3], foot: [2.7, 3.1], height: [0.9, 2.1] }],
    [EDGES.besideSchool, { every: 0.8, aside: [-11, -4], foot: [2.7, 3.2], height: [0.8, 1.7] }],
    [EDGES.landing, { every: 0.5, aside: [-14, -4], foot: [2.8, 3.4], height: [1.2, 2.4] }],
    [EDGES.lawn, { every: 1.6, aside: [-26, -23], foot: [4, 4.2], height: [0.7, 1.2] }],
  ];

  /** List everything planted by hand along the frontage. */
  function listPlants() {
    const random = seededRandom(1736);
    return [
      ...listTrees(),
      ...ROWS.flatMap(([line, row]) =>
        planting.plantRow(line, random, { species: "shrub", ...row }),
      ),
    ];
  }

  /** Build the timber leaning on the scrubby bank and the notice board on the river wall. */
  function listParts() {
    const slip = [
      [-708.3, -1446.4],
      [-706.6, -1445.4],
    ];
    const [[headX, headZ], [footX, footZ]] = slip;
    return [
      {
        geometry: rodBetween([headX, GROUND + 0.2, headZ], [footX, 0.1, footZ], 0.16, 6),
        color: PAINT.timber,
      },
      {
        geometry: boxAt(0.5, 0.5, 0.05, -683.5, GROUND + 1.2, -1484.9, 0.6),
        color: PAINT.white,
      },
    ];
  }

  return { REBUILT_IDS, SUNK, addTo, listPlants, listParts };
})();
